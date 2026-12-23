# Drive73 lane02 — BIKE LAT-G STEERING: REPORT

Base aac9c27. Scratch: hidden_files/drive73/lane02-bike/repo
(shared clone, detached). PLAN.md written before code. No panel/GitHub.

## What changed (rebuild/src/sim/vehicles.ts, bike-gated)
1. Lat-g demand clamp: authored full-lock demand is clamped between
   bounds derived from the existing grip cap deltaLimEff —
   floor 0.95x deltaLimEff (lifts the 30-42kmh sag to near the grip
   limit), ceiling 1.45x with a dip to 0.88x at 45kmh (authored
   demand slide-flipped the rear there), ceiling lifted +0.45 on
   loose surfaces (pucca flip guard only). Blended in log-space
   26-36kmh (geometric radius, no shelf); excluded reverse /
   handbrake / latched drift. Non-bike bit-identical.
2. Bike driveSat (power-on allowance) speed gate 42-58 -> 30-46kmh,
   so W+A/D at village speed gets the alpha allowance.
3. Bike leanMax .55 -> .64rad (was pegged at atan(.61g) from 20kmh;
   .64 = atan(.75g), matches working lat).
radiusFull stays 30 (low-speed blend anchor; superseded >26kmh).

## Measured (steady held-speed, pucca, full lock; baseline -> now)
coast:  R30 11.2->10.6  R35 16.6->13.2  R40 18.2->16.5 (lat .69->.76,
        beta 0.9->1.2)  R45 20.1/beta12.4 FLIP -> 21.6/beta1.5 honest
        R50 26.6->26.6  R60 37.7->37.7  R66 43.2->43.4  R96 107.1 same
W-held: R35 22.5->15.5  R40 26.6->18.9 (lat .47->.66)
        R45 30.4->23.4  R50 31.0->27.5  W/coast@40 1.46->1.15
need-lock W for R44.5: @40 .470->.280  @50 .598->.473  @60/.64 same
B28 shelf (trace method): grip1 maxStep 57%->50%, grip.82 50%->50%
        (gate <=60% NOT relaxed; lane test gates <=55%)
analog monotonic @30/40/50/60; half/full@40 1.67
loose bit-identical: kachcha R40 25.3, grass 35.5, patri 35.1
trail-brake@40, handbrake drift@40 identical to baseline
lean@40 .55 pegged -> .640

## Tests
- NEW drive73BikeLatG.test.ts (22 checks) PASS, registered in
  package.json test chain.
- steering-lock/power/margin/loose PASS (loose: one spot updated
  bike50 W 30.9->27.5, it asserted the old wide radius; comment in
  file), curvePhysics PASS, drive72Physics PASS, burnout PASS.
- trace.test.ts PASS (exit 0, GATE0 TRACE PASS; B28 bike maxStep 50% both grips, gate unrelaxed).

## Known residuals (not this lane / pre-existing)
- Bike full-lock slide-flip @25kmh coast (beta12.3, lat.77) is
  pre-existing baseline, below the 26-36 blend; untouched.
- Coast R45 widens 20.1->21.6 vs baseline because baseline number
  was a slide, not a grip turn; lat .74 beta1.5 now.
- Feel unverified: headless steady-state only; Ratin Chrome verdict
  still the gate. kb tap-duty at 35-45 will need less duty for the
  same curve (need-lock fell); shelf/kb gates in trace cover it.
