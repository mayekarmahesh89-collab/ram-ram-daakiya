# Drive78 lane02 — bike turn-in transient — REPORT (worst-first)

Gate0 UNPASSED. Headless != feel. Opus NOT run. No panel/GitHub/
purchases/label bump. Base Drive75 f62b966, unmodified.

## Worst first
1. **Tester 33.7m not reproduced in sim.** Drive76 tester protocol
   (injected 39.7kmh pucca at curve anchor, W+A 1.0 sim-s, arc =
   chord/|dHeading|) replicated sim-only on f62b966 gives arc
   R20.1m, climb to 44.6, lat .688 — not 33.7 / 44 / .649. Warm-
   pedal variant: R22.8, climb to 46.0, lat .687. Settled W R@40
   = 18.9 matches the tester steady trace exactly, so the sim
   ceiling agrees; the in-game first-second widening carries
   main-side factors (per-tyre surface split / grade / load /
   resolveWorld at the anchor) the sim probe does not see. This
   lane fixes the sim transient and pins materially under BOTH
   33.7 and the measured sim base; integrator/tester should
   re-run the in-game shot to see how much carries over. If the
   in-game arc stays >> sim, the remaining gap is main-side,
   not vehicles.ts steering.
2. **Sustained full-lock W climb resumes.** Trim is deliberately
   transient-only (decays with press age) to keep settled spot
   pins bit-identical; after ~2s of held W+A speed climb and
   radius growth return to Drive73 behaviour (arc R@4s 23.9 ->
   ~24 warm). Long-curve power-on widening is unchanged.
3. **Tap heading grew ~8%.** 100ms A tap @40 W: heading 2.92 ->
   3.16deg (feedforward acts during the tap). Trace tap/duty
   gates all pass, but it is a real feel change to judge in game.
4. Coast turn-in also tightened (half-strength feedforward):
   warm coast arc 16.8 -> 16.2, lat@1s .737 -> .754, lean pegs
   at .64 cap sooner. Beta stays <=2.4 in probes.

## Diagnosis (measured, sim, pucca)
Steer ramp is NOT the main loss (steer .85 @0.1s, .98 @0.2s).
Losses: (a) speed climb 39.7->46.0 in 1s warm W+A widens
R=v^2/(lat g) while yaw builds; (b) lat under power .687 vs
.76 coast settled (rear ellipse + load transfer); (c) stacked
yaw/lean/ay lags in first 0.25s (arc R27.5 over 0-0.25s).

## Fix (rebuild/src/sim/vehicles.ts, bike-only)
- Press-age state `bikeTurnT` (fresh press/sign-flip resets,
  release parks).
- Lat-g feedforward: Drive73 delta floor x(1+.22 e^-t/.55),
  ceiling x(1+.13 e^-t/.55), full under power / half coast,
  fades out 46-54kmh (flip guard + highway honesty settled).
- Throttle trim: at deep lock (|steer| .5-.9 gate) with lat
  working (|ayPrev| 3.0-5.2 gate), 24-64kmh, drive demand
  blended toward 1.30 m/s2 by e^-t/.9 — friction-circle
  reserve during turn-in only. Straight/partial-lock/drift/
  handbrake untouched; analog .5 arc bit-identical (36.0).
- Settled: press age >~2s => Drive73 bit-identical. (First
  attempt had a sustained half-trim: steering-loose pucca spot
  bike50 R27.5->26.6 FAIL; made fully transient, spot restored,
  no pin waived or edited.)

## Before -> after (sim)
| protocol | arc R 1s | end kmh | lat@1s |
|---|---|---|---|
| injected W+A 39.7 | 20.1 -> 18.4 | 44.6 -> 43.1 | .688 -> .723 |
| injected coast 2nd s | 23.9 -> 21.7 | 42.2 -> 40.7 | .680 -> .684 |
| warm W+A 39.7 | 22.8 -> 20.9 | 46.0 -> 44.6 | .687 -> .721 |
| warm W+A 35 | 19.6 -> 17.9 | 42.4 -> 40.8 | .680 -> .707 |
| warm W+A 45 | 26.1 -> 24.8 | 49.4 -> 48.3 | .716 -> .753 |
| warm coast 39.7 | 16.8 -> 16.2 | 35.3 -> 35.2 | .737 -> .754 |
Beta max <=1.2 in W+A probes; analog .5 unchanged.

## Tests
- New `src/sim/drive78BikeTurnIn.test.ts` (9 checks, registered
  once in package.json): injected arc <=19.5 (tester 33.7, base
  20.1), warm arc <=21.5 (base 22.8), climb/lat/beta bounds,
  @35/@45 arcs, coast, analog no-twitch, settled bands. PASS.
- Existing, unwaived: drive73BikeLatG PASS, steering-lock PASS,
  steering-power PASS, steering-margin PASS, steering-loose
  PASS (after transient-only trim fix), curvePhysics PASS,
  trace PASS (709 checks, GATE0 TRACE PASS).
- `tsc --noEmit` PASS.
- Full npm test not run (targeted only, per lane brief).
