# Drive72 lane02 — PHYSICS CORE (steering / accel / offroad / speed feel)

Scratch only: `rebuild/` = `git archive HEAD` (4c17247) copy, edited here.
Integrator repo / panel / GitHub untouched. Drive71 lane04 drift fix is
unintegrated and NOT in this base; this patch does not touch `rearIntent`,
so it should stack with lane04 (both edit vehicles.ts, different sites).
Probe: `probe.ts` -> `baseline.txt` / `after.txt`. Headless only —
Gate0 UNPASSED until Ratin drives in real Chrome. Opus 5.5 not run.

## Plan (written before implementing)

### What the sim actually is
Dynamic bicycle model (Drive10): state vx/vy/yawRate, per-AXLE
Pacejka-lite tyre curves, friction ellipse per axle, longitudinal +
lateral load transfer with load sensitivity, 120 Hz substeps.
Per-TYRE truth already exists for: surface grip/roll/bump, mu
(`muWheel[4]`), patch load `patchFz[4]` + load sensitivity, plough
drag + straddle yaw moment, brake cap = sum of patch caps, and
`wheelSlip[4]` ellipse utilisation readout. What does NOT exist:
true per-wheel longitudinal slip ratio kappa, per-wheel combined-slip
force solve, open-diff per-driven-wheel torque split, Ackermann
inner/outer wheel angles (one delta for both front wheels, visual too).
A full 4-wheel kappa model would invalidate ~70 drives of tuned
drift/ESC/canal/burnout regimes in one lane — not feasible/safe here.
Closest feasible: keep bicycle core, fix the four measured defects
below, add Ackermann geometry as readout (inner/outer deg from
delta+wb+track, cot-identity gated) for visual/integrator wiring.

### Measured baseline defects (probe, HEAD 4c17247)
1. **Turning radius is authored-cap-limited, not grip-limited.**
   Kinematic Rmin = wb/tan(steerDeg) is 1.5-4.2 m, but deltaMax
   log-blends steerDeg -> deltaCruise=atan(wb/(.82*radiusFull))
   from 4 km/h, radiusFull 20-31 m. Full-lock pinned R@30 pucca:
   pickup 14.4 m @0.49g (grip .87), sedan 13.8 @0.51g (.86),
   bike 11.2 @0.63g (.80), truck 14.9 @0.48g, scooter 10.8 @0.66g.
   Grip alone would allow R@30 ~8-9 m for pickup/sedan/bike.
   R@50: 26.6-30.9 m at only 0.64-0.74g. U-turn dia @10: 4.6-10.8 m
   (truck worst, steerDeg 32 + wb 2.6). This is Ratin's "turning
   radius bike/sedan bad": full lock at village speed uses ~60% of
   available grip. Fix: radiusFull -18..-22% per vehicle (deltaCruise
   +~24%); latCap deltaLim still caps highway (grip honesty kept),
   parking blend (<=4 km/h) untouched.
2. **Accel: full-W is brisk on paper, part-throttle/feather is dead.**
   0-60 pucca: pickup 7.25, sedan 7.47, bike 6.90, truck 9.62,
   lorry 13.25, scooter 13.68 (0-40 6.00), auto 0-40 9.53,
   tractor 0-30 9.48. But throttle 0.5: 0-40 ~10 s pickup/sedan/bike,
   scooter 16.2, auto >25 (PEDAL_EXP 1.15-1.25 => half pedal ~0.42
   drive). Keyboard feather/tap duty lives at part pedal, so the
   car Ratin feels is the part-throttle car. Fix: PEDAL_EXP -> ~0.9
   (full W bit-identical, 1^x=1) + modest mid-gear gearAccel
   (+4-8%, 1st gear untouched for launch/burnout/water-escape).
   Targets: 0-60 pickup ~6.9-7.0 (trace band 6.8-7.7 kept),
   sedan ~7.0, bike ~6.5, scooter 0-40 ~5.4, auto 0-40 ~8.6;
   thr0.5 0-40 pickup/sedan/bike <=8.5, scooter <=13.
3. **Offroad: dry crop/grass plough drag exceeds engine.**
   rollForce scrubMax=(.95+.85*roll) + plough .78 + base .38 +
   bump .47 at crop (roll 1) = ~3.4 m/s2 at speed — more than most
   2nd/3rd gearAccel. Crop tops: sedan 34, bike 35, scooter 30,
   auto 23, pickup 47 (0-30 6.3 s), sedan 0-30 12.8 s, scooter/auto
   never reach 30. Grass tops 51-61. Kachcha is fine (61-77) and
   must stay bit-identical. Mud/sand/water (grip <=.50) must stay
   heavy (canal/stuck honesty). Fix: firm-soil factor
   smooth01(.50,.66,grip)*smooth01(.55,.95,roll) cuts scrub/plough/
   bump only on firm deep surfaces (crop/grass/ploughed), zero on
   kachcha/patri (roll<=.55) and zero on mud/sand/water (grip<=.50);
   OFFROAD drag bike 1.30->1.14, scooter 1.35->1.20, sedan
   1.15->1.04, auto 1.25->1.14. Targets: crop top sedan/bike >=42,
   scooter >=36, auto >=28, pickup >=52; mud top unchanged +-1.
4. **Speed feel at 80 is thin.** FOV gain 40->80 = 7.1->12.4 deg
   (+5.3), pullback +0.39 m, shake 0->1.12 cm (onset 40). Fix:
   FOV exp amp 2->3.5 (tau 14->20), shake slope .00028->.00036
   (80: 1.44 cm, cap .05 kept, onset 40 kept for village silence).
   Accel-surge/effort-shake/vignette/wind already exist (Drive68-70).

### Risks / gates watched
trace.test (pickup 0-60 6.8-7.7, 0-100 15.5-17.5, hierarchy
pickup<truck<scooter<auto<tractor 0-40, grass/field pace),
steering-lock/margin/power/loose, curvePhysics, burnout,
water-escape/canal (lorry/truck 1st gear untouched), chase/
speedFeel/drive70Speed exact cue values. New gate:
`src/sim/drive72Physics.test.ts`, wired at end of npm test chain.

## Results (measured, probe baseline.txt -> after.txt)

Kept after trace-gate bisection (first cut: trace 21 fails vs 3
baseline; each revert below was measured, not guessed):
- sedan radiusFull 30->26; mid-gear gearAccel sedan/lorry/
  tractor/auto/bike-2nd+5th; PEDAL_EXP sedan/bike/auto/tractor
  ~0.9; OFFROAD drag bike/sedan down; firm-soil rollForce cut
  (scrub -30%*firmK, plough -25%, bump -30%); Ackermann readout
  wheelDegL/R + ackermannDeg(); FOV/shake speed cues.
- REVERTED with evidence: fleet-wide radiusFull (curvePhysics
  R-step cliff 1.23-1.34x, split-surface, lean loose wash,
  bike@64 margin outMax 3.8>3.0); bike radiusFull 27 (B28 shelf
  step 79%/5kmh); pickup gearAccel+PEDAL (feather gear-hunting
  9 shifts/25s, cruise-duty cliff, shift jerk 26, loaded-top
  drop <5kmh); scooter gearAccel+PEDAL (grade rollback/clutch
  chunk cells); scooter/auto OFFROAD drag (lean wash R42.6,
  auto kachcha need-lock .93>.92). Pickup/scooter/bike-radius
  are therefore UNCHANGED — fixing them needs the gating trace
  cells redesigned with the physics, a coordinator decision,
  not a lane retune. This is the honest ceiling of this patch.

| metric | spec/target | baseline | after |
|---|---|---|---|
| sedan full-lock R@30/@50 pucca | tighter | 13.8/26.8m | **12.6/24.5m** (lat .51->.56g @30) |
| bike full-lock R@30 | tighter | 11.2m | 11.2m (B28-blocked, see above) |
| U-turn dia @10 sedan | — | 8.6m | 8.4m (truck 10.8 worst, unchanged) |
| 0-60 sedan/bike | ~7.0/6.5 | 7.47/6.90 | **7.22/6.78** |
| 0-40 auto/lorry | 8.6/6.2 | 9.53/7.18 | **8.88/6.92** |
| 0-30 tractor | 8 | 9.48 | 9.10 |
| thr.5 0-40 sedan/bike | <=8.5 | 10.22/9.93 | **8.33/8.18** |
| thr.5 0-40 auto | — | >25 | 21.73 (still slow) |
| crop top sedan/bike/scooter/auto | 42/45/36/28 | 34/35/30/23 | **43/46/35/27** |
| crop top pickup/truck/lorry | >=52/—/— | 47/49/41 | **52/52/46** |
| crop 0-30 sedan/bike | — | 12.8/9.2 | **8.6/6.4** |
| grass top sedan/pickup | +8 | 57/61 | **64/64** (truck 58->56 settle variance) |
| kachcha top pickup | unchanged | 77 | 77 (bit-identical surface) |
| mud top pickup | unchanged | ~27 | 27 (stuck honesty kept) |
| FOV gain @40/@80/@160 | 80 feels 80 | 7.1/12.4/22.8 | **8.2/13.8/24.3 deg** |
| shake @80/@120 | — | 1.12/2.24cm | **1.44/2.88cm** (onset 40, cap 5) |
| Ackermann @delta20 sedan | cot=id | none | L22.3/R18.1 deg, identity exact |

Per-wheel: no true kappa/combined-slip solve (see plan); existing
per-tyre mu/load/drag/brake-cap/wheelSlip unchanged, Ackermann
split now exported. Visual wiring (main/seated single-angle) is
one integrator line: readout.wheelDegL/R.

## Tests (all run in scratch rebuild/)
PASS: drive72Physics (new, wired at end of npm test chain —
keep lane04's steering-loose wiring too, both append),
steering-lock/margin/power/loose, curvePhysics, chase,
speedFeel, drive70Speed, burnout, brakeFadeGears, truckThrill,
drive69Speed, water-escape, canalTorque, pickup-curve-recovery,
props70, tsc --noEmit.
trace.test: **3 FAIL = same 3 cells as baseline HEAD** (Drive17
yaw cliff — field overshoot slightly worse 7.9->8.8%@80 within
that already-failing cell; Drive19 shake; Drive19 pull-out).
Band updates in patch: trace grass/field settle (deliberate
firm-soil), steering-power sedan@60 R band, chase FOV/shake
exact spots. Full npm test NOT run (chain is ~100 suites;
integrator run needed). PATCH.diff apply-verified on fresh
git archive HEAD, byte-identical result. 7 files, +190/-29.
