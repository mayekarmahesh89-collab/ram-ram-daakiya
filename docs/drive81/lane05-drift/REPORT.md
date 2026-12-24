# Drive81 lane05 — drift / GTA controls verify

Base: integrator tree HEAD `df7a8610f5617ac303b2d928419406397f58cf16`
(shared clone in `repo/`, scratch commit `5e26e8a`; integrator tree
untouched — its dirty `canalTraverse.test.ts` was already there).
Gate0 UNPASSED until Ratin drives real Chrome; everything below is
headless sim evidence, not feel/FPS/sound. No panel/GitHub/label.
Probes: `probe.ts`/`probe-out.txt` (launch-to-50 entry, realistic
gear), `probe2.ts` (gear/load/speed stress), `probe4/5.ts` (heavy
classes). Patch: `PATCH.diff` (4 files, apply-checked + applied on
pristine `git archive df7a861` extract, main-glue re-run PASS there).

## Worst first

1. **Bus counter-hold flip (remaining, not fixed).** With the patch
   bus now drifts (below), catch-release is clean (dh2s −3°, yaw 0)
   and stop is 1.90s — but *sustained* full counter-steer + W +
   Space flips it into an opposite drift by ~3s (beta +11.8 →
   +3.4@2s → −10.2@5s, yaw −43°/s), and partial counter −.45
   flips too. Every other drift class sustains same-sign beta.
   Tried rearDrop .72 (kept, delays flip), capK/capQ truck-like
   (worse, reverted), blend/neutralK (no change, reverted).
   5.38m wheelbase vs counter-delta cap needs its own tuning lane;
   do not claim bus drift "done" to Ratin.
2. **Bus/ptruck did not drift at all at 50 km/h (fixed).**
   W+A+Space betaPk 0.9° both, identical to plain W+A (1.0/0.6°) —
   the kept-asset classes shipped with driftGain .15/.2, below the
   .25 latch threshold. At 30 km/h betaPk was 6.7°, so it read as
   "Space does nothing" exactly at road speed. Patch: driftGain
   bus .15→.28, ptruck .2→.30, rearDrop both →.72 (auto precedent:
   counter-hold flip). After: betaPk 11.9/12.3°, onset 0.08s,
   ptruck counter-hold 44→38 km/h beta +9.5 sustained.
3. **main-glue W+S FAIL was stale, now fixed — verified, not hidden.**
   Reproduced at base: `FAIL W+S (canonical, remap-safe) -> burnout
   input, cycle excluded` (drive80 laneP/G baseline claim confirmed
   on df7a861). Root cause: Drive79 laneO moved the GTA map to
   `ui/gtaControls.ts`; the pin kept grepping main.ts for deleted
   inline literals. The behaviour itself was never broken
   (gtaControls 205 checks PASS, burnout ALL PASS, probe W+S below).
   Patch re-points the pin at the real wiring (main calls
   `driveInputFromKeys(keys, lastSteerKey, onFoot, v.id)` +
   `gameKeyClaim`; gtaControls carries KeyW/KeyS/burnout/cycle
   exclusion). main-glue now **130 checks ok**.
4. **Thar counter-hold near-perpetual (fixed).** Bleed 0.6 km/h/5s
   at beta 10° (pickup 5.1, sedan 9.7). Scrub 1.8→2.1: bleed
   45→43 km/h, beta +9.2 held. (2.45 flipped the hold — rejected.)
   Lorry 1.8 and truck 2.7 km/h/5s are the next weakest; left,
   they do bleed and catch cleanly.
5. **Into-steer hold pirouette at crawl (remaining).** Holding
   W+A+Space 8s: sedan dh 432°, late yaw 72°/s at 14 km/h;
   pickup/rpickup/thar ~60–62°/s. Speed does bleed (50→14–16) and
   it is the intentional donut regime, but sedan late yaw is
   ~20°/s above its own W+S donut (47°/s). Yaw-ceiling donut
   exemption (vx<9) is the suspect; not tuned here — trace-pin
   risk (w27b family) needs the integrator's combined run.
6. **Tractor/cycle handbrake = turn, not drift (by design, named).**
   Tractor betaPk 2.3° at its 34 km/h launch top, cycle 4.5° and
   Space kills its speed 15→3 km/h. driftGain .15/.05. If Ratin
   expects GTA handbrake slide on tractor, that is a decision,
   not a bug found here.
7. **Gear-1-at-50 stress gains speed (probe artefact, bounded).**
   Forcing gear1 at 50 km/h, counter-hold *gains* (truck 48→52,
   thar 47→53) — slip tax is ∝ drive feed and gear-1 torque pays
   it. Real launch entry puts 50 km/h in gear3/4 and every class
   bleeds (table below); low-speed entry30 pickup gains 27→33 to
   a bounded equilibrium, beta ~10°. No unbounded circle found.
   Load governs correctly: pickup counter-hold 47→48 empty
   (gear1 stress) vs 46→41 @400kg, 45→37 @800kg.
8. **Pre-existing, not mine:** `steering-loose.test.ts` FAIL 4
   (truck/lorry/bus/ptruck kachcha cruise R44.5; bus `need=NaN`)
   — identical with patch stashed at base. Full trace / w27b
   pickup pin (0.85s vs ≤0.7 gate, recount decision) NOT re-run
   in this lane; patch does not touch catch decay, decision
   still owed explicitly by integrator/Ratin.

## Probe table (launch-to-50, W+A+Space via driveInputFromKeys)

Onset = t to |yaw|>10°/s. Catch = counter 0.5s lift → W straight.
Stop = S+Shift from drift to <5 km/h. Hold = counter-hold bleed/5s.

| id | betaPk (plain) | onset | catch dh2s | stop t/dh | counter bleed, beta |
|---|---|---|---|---|---|
| pickup | 13.0 (1.4) | .03 | −2° | 1.38s/5° | 5.1, +10.3 |
| sedan | 13.0 (1.3) | .03 | −2° | 1.38s/6° | 9.7, +11.5 |
| truck | 12.8 (1.4) | .07 | −4° | 1.78s/4° | 2.7, +13.1 |
| lorry | 13.0 (1.6) | .05 | −4° | 1.72s/5° | 1.8, +13.0 |
| auto | 13.3 (1.8) | .03 | −3° | 2.13s/5° | 9.1, +14.9 |
| bike | 13.4 (1.2) | .03 | −1° | 1.73s/9° | 7.0, +14.0 |
| scooter | 13.2 (1.3) | .03 | −2° | 1.72s/7° | 3.6, +13.4 |
| thar | 13.0 (0.6) | .05 | −2° | 1.40s/6° | 0.6→2, +9.2 |
| rpickup | 13.0 (1.1) | .05 | −2° | 1.42s/5° | 3.8, +9.6 |
| bus | 0.9→11.9 (1.0) | .08 | −3° | 1.90s/4° | flips ~3s (worst #1) |
| ptruck | 0.9→12.3 (0.6) | .08 | −3° | 1.82s/4° | 44→38, +9.5 |

Catch with W held (GTA catch): dh@1s −6..+4° all classes, end
beta ~0; holding counter lock a full 2s turns honestly
(dh −25..−32°, grip yaw, beta ~0) — catchable, not circling.
Truck/lorry straight-window metric 0.00s under W-catch (beta/yaw
thresholds never co-occur) though dh@1s −6/−5° and catch-release
dh2s −4° — window metric, not a circle.

## Burnout / donut (W+S keys, standstill, all 13 classes)

Every motorised class: burnout 1.00, held 0.8–1.0 km/h, dist
≤0.82m/3s, longSlip .96, spin 7–14 m/s; donut A/D symmetric
334° (tractor) to 702° (bike) per 12s, centre ≤2.78m; S-release
launch 6.9–15.9 km/h @1s, burnout→0. Cycle excluded correctly
(W+S reverses −2.9 km/h, donut inputs reverse-turn — expected).

## Tyre scratch tied to slip (params, not ears)

Gain: grip alpha3/beta2 = 0.000; drift alpha14/beta13 @43 =
0.238, @80 = 0.444, @20 = 0.127, beta0 = 0.039, load .3 = 0.163;
burnout = 0.500. Live pickup: entry 0 → drift 0.276
(alphaR 15.5, beta 12.3) → catch+1s 0.000 → straight 0.000.
Sound quality itself remains Ratin's ear in Chrome.

## Tests actually run (scratch, patched)

- NEW `drive81Drift.test.ts` (added to package.json chain after
  drift79; integrator hand-merge): **54 PASS** — onset/catch/
  stop/counter-bleed/burnout/donut/scratch per class above.
- PASS: main-glue (130, was FAIL at base), drift79 (17),
  gtaControls (205), burnout, tyreScratch, curvePhysics,
  skidMarks (33).
- FAIL pre-existing identical at base: steering-loose (4).
- NOT run: full `npm test`, trace.test.ts, tsc (no node_modules
  in lane; integrator chain owns these).
