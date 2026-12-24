# Drive86 lane DRIVING — report

Base: `1d63808` (Drive85 integrator), clone `--shared` at `lane-driving/repo`.
Deliverables: `PATCH.diff` (5 files, +239/−18) + this report. No panel, no GitHub.
**Gate0 UNPASSED. Headless numbers ≠ feel — Ratin in real Chrome decides. Opus NOT run.**

## Worst first (audit of base, launch-to-speed full W, pucca)

1. **Drift yaw accelerated as speed bled** (Ratin: "keeps circling, weight/speed/pressure govern").
   Held W+A+Space from 50 km/h: sedan yaw 28°/s @46 km/h → **76°/s @16, radius 26 m → 3.3 m**;
   thar pk 77, pickup 69, rpickup ~68. Cause: flat 1.25 rad/s "donut" yaw cap engaging under
   32 km/h. Beta was capped ~13° for every vehicle (bus = bike).
2. **Launch torque was a linear ramp** (drastic yet gear1 slow, no torque feel): pickup
   a@0.1 s **1.19** → a@0.3 s 3.07 → peak **3.73** @0.7 s — dead, surge, sag. Fleet-wide
   a@0.1 s ≈ ⅓ of a@0.3 s. Gear1 lasted 2.0–4.3 s (auto 4.28, bus 3.20) with
   rpmFrac@0.5 s only .31–.40 — gear1 sounded basic its whole life.
3. **Small truck (lorry) slow**: 0–40 6.70 s, 0–60 11.13 s — behind scooter (5.83) despite
   being the mini-truck; big truck 5.45.
4. Already OK on base (verified, not re-fixed): W+A+Space entry (betaPk 12–13.4°, onset
   <0.65 s, GTA map in `ui/gtaControls.ts`), release-Space exit (beta <2.5° @1 s), release-all
   straighten (dh 4–8°/3 s), counter-hold bleed, screech silent-in-grip/loud-in-drift,
   alphaRear 14–26° in drift (marks input), 80 km/h cue streak .120/vignette .107,
   tractor heavy vs scooter twitchy ordering (yaw 34 vs 56, suspHz 1.1 vs 2.0).

## Fix (minimal, gated)

- **Concave bite-then-build torque slew** (`vehicles.ts`): gear1 + <28 km/h + full W +
  firm surface only; slew ×1.85 at zero build → ×0.62 at full build. Plus gear1 launch
  pedal tau .16→.10 (scooter .20→.13) in the same gated context — cruise feather/kickdown
  guards bit-identical. Mud/water gated out (feather in clay).
- **Fast-car peak trim via LAUNCH_BITE gain** (pickup .08→.02, sedan .14→.08, bike .12→.06,
  thar/rpickup .10→.04). `gearAccel[0]` itself is johad-matrix-pinned: −5% made sedan bog
  and thar escape, both wrong — measured, reverted.
- **Bite flare up**: `biteFrac` +.04–.06 fleet (tractor kept) so gear1 revs/sound arrive.
- **Lorry mid-gears up** [1.90, 1.88→1.89, 1.72→1.82, 1.38→1.46, 1.08]; 1st johad cap kept,
  monotonic kept.
- **Drift yaw ceiling speed/weight-graded**: donut allowance `.86 + .14·smooth01(9,5,|vx|)`
  (tops 1.00, was flat 1.25), wheelbase-scaled as before. Counter-hold/initiation untouched.

## Numbers (base → after)

| vehicle | a@0.1 s | peak a | 0–20 s | rpmFrac@0.5 s |
|---|---|---|---|---|
| pickup | 1.19→**1.47** | 3.73→**3.62** | 1.75→1.75 | .35→.43 |
| sedan | .91→**1.22** | 3.48→**3.37** | 1.88→1.88 | .40→.47 |
| bike | 1.04→**1.38** | 3.55→**3.44** | 1.82→1.82 | .31→.39 |
| thar | .95→**1.24** | 3.24→**3.14** | 2.00→2.00 | .34→.42 |
| truck | .93→**1.22** | 2.93→2.93 | 2.50→2.47 | .36→.42 |
| lorry | .80→**.98** | 2.17→2.17 | 3.20→3.17 | .34→.41 |
| auto | .81→.92 | 1.78→1.78 | 3.53→3.50 | .35→.42 |
| bus | .71→.89 | 1.73→1.73 | 3.93→3.90 | .34→.40 |
| tractor | .78→.87 | 1.53→1.54 | 4.98→4.95 | .33→.33 |

- Lorry 0–40 **6.70→6.57**, 0–60 **11.13→10.73** (beats auto 9.23 / bus 9.42 on 0–40 by >2 s).
- Held-drift late yaw (t>3 s, from 50): sedan **76→67**, thar **77→66**, pickup **69→62**,
  bus 43, truck 57; settled donut is a slow circle, exits unchanged (all re-proven in test).
- Jerk: bite jerk (first .25 s) rises to ≤13.8 (pickup) — brief clutch engagement;
  surge jerk (.25–2 s) 0.8–10.7, well under old caps. `drive79Accel` metric split
  bite/surge with old surge caps verbatim; bite bounded ≤15.

## Test / gate changes (explicit, integrator may veto)

- New `src/sim/drive86Driving.test.ts` (registered in `package.json` chain): gear1 bite/
  peak/0–20/flare vs hardcoded base, W+A+Space entry + late-yaw caps + both exits +
  counter-hold bleed, tractor/scooter/lorry per-vehicle, screech + 80 cue. **ALL PASS.**
- `drive79Accel.test.ts`: jerk split bite/surge (see above).
- `trace.test.ts`: donut beta gate 7→5 documented — beta 5.5 @ yaw 63°/s/18 km/h sustained
  donut (heading 593°, kmh gates unchanged) vs old beta≥7 bought with 69°/s pirouette.

## Verification (targeted only, RAM-tight)

PASS: drive86Driving, **trace (744 PASS, GATE0 TRACE PASS)**, drive79Accel, drive79Gear1,
drift79, drive81Drift, burnout, gtaControls (205), water-escape, canalTorque, canalTraverse,
gate0-water-brake, truckThrill/Torque/TapGear, drive68/69Truck, drive69/72Speed,
drive70TapPedal, steering-lock/power/margin/loose, drive78Steering, pickup-yaw-lag,
pickup-curve-recovery, curvePhysics, brakeFadeGears, exhaust, skidMarks, drive79Suspension,
drive78TyreEngineAudio. Full `npm test` NOT run (RAM); integrator to run full chain.

## Honest limits

- Held W+A+Space still settles into a donut (GTA behaviour, trace-pinned heading ≥540°/10 s);
  it is now slower/governed, not eliminated. If Ratin wants held-input to bleed to a stop
  instead, that is a design call against the donut gates.
- Beta settle in held drift is shallower (3–6°) — slide dies into a tight turn at crawl.
- Bite jerk up briefly; if Chrome feel reads "drastic" again, first dial is biteShape 1.85.
- 80-feels-80, screech, black marks: audited/proven at sim+cue level only; audio/visual
  in Chrome unverified. Suspension per-vehicle ordering proven; ride feel unverified.
