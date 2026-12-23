# Drive78 lane05 — steering/drift/braking (base f62b966)
Gate0 UNPASSED. Headless != feel. Opus NOT run. No panel/GitHub/purchases/label.
Method: held-speed full-lock steady state (360 steps @60Hz, R=v/yaw), coast + W;
S/Shift/handbrake stops; Space drift; W+S donut. Pins unwaived (none edited).

## Worst first
1. **Bike coast full-lock cliff 66->67 km/h (FIXED):** R41.4 lat.820 -> R52.7
   lat.669 (+27% radius in 1 km/h); 68 R54.4, 70 R57.7, 72 R61.0, 75 R66.1.
   W-held was smooth (45.7->46.4->47.7) because driveBoost supplies alpha the
   lean .1 understeer allowance starves coast of; deltaLim kinematic angle
   ~1.5deg at 70. Fix: bike-only alpha bump +.0032 rad in deltaLim, gated
   66-68.5 in / 71-77 out. After: 67 R50.5 lat.699, 68 R48.2 lat.754,
   69 R48.6, 70 R49.7 lat.775, 71 R50.8, 72 R52.6 lat.775, 73 R55.5,
   75 R63.2; |beta|<=2.5, lat<=.78 (<grip .80). <=66 and >=80 bit-identical
   (66 R41.4, 80 R66.4, 96 R107.1). Residual: 66->67 still +22% because
   66 lat.820 is itself over grip (grip-R 42.8) — fantasy-tight side.
   Rejected: +.010 bump and +.004 from 64 slide-flip rear (beta -12);
   -15% deltaLim widens to R68.7@70. Loose @70 after: kachcha R75.7 beta-2.0,
   patri R98.6 beta-1.6, grass R85.8 beta-2.5 (no flip).
2. **Scooter coast top-speed delta-starved (NOT fixed — pin):** 62 R45.8
   lat.660 vs grip .76 (grip-R 40.0), W R37.5 lat.806. Lifting off widens
   radius 22%. steering-lock.test pins scooter62 R>R44.5 (brake-for-curve),
   so fixing needs a pin decision by integrator/Ratin, not a waiver here.
3. **Space drift widens path on every car:** @50 beta ~-13deg held, but R
   vs grip R: auto 38.3 vs 30.9, truck 33.3 vs 29.7, lorry 33.4 vs 29.9,
   scooter 33.5 vs 28.6, pickup 28.6 vs 27.6, sedan 26.7 vs 24.5. Drift
   rotates nose, does not tighten radius. Cycle/tractor ~no drift (by design).
4. **Braking weakest:** auto S 50->0 22.4m avg.44g (Shift 18.9m .52g);
   tractor 34->0 13.7m .33g; cycle 32->0 10.2m .39g. Handbrake straight
   only .24-.31g fleet-wide (hb cap by design; Space is drift, not stop).
5. **Donut slowest:** sedan 266deg/6s yaw47, lorry 278, auto 279 vs bike 340,
   pickup 319, truck 324 (all creep <0.6kmh, burnout 1.00; cycle none, pinned).

## Turning radius before (coast full lock; after = same except bike 67-76)
| id | top | R@30 lat | R@50 lat | R@80 lat | R@top lat | W R@50 |
|---|---|---|---|---|---|---|
| pickup | 160 | 14.4 .49 | 27.6 .71 | 55.1 .91 | 231 .87 | 27.2 |
| cycle | 32 | 13.5 .52 | — | — | 15.5 .52 | — |
| tractor | 34 | 16.5 .43 | — | — | 19.2 .47 | — |
| scooter | 62 | 10.8 .66 | 28.6 .69 | — | 45.8 .66 | 28.1 |
| auto | 50 | 13.1 .54 | 30.9 .64 | — | 30.9 .64 | 31.7 |
| truck | 62 | 14.9 .48 | 29.7 .66 | — | 42.2 .72 | 32.7 |
| sedan | 132 | 12.4 .57 | 24.5 .80 | 56.0 .90 | 167 .82 | 25.8 |
| lorry | 78 | 13.2 .54 | 29.9 .66 | — | 63.8 .75 | 32.0 |
| bike | 96 | 10.6 .66 | 26.6 .74 | 66.4 .76 | 107 .68 | 27.5 |
Lock needed for R44.5 village curve (W): @50 pickup .54 truck .61 lorry .59
auto .57 sedan .43 bike .47 scooter .46; @80 pickup/sedan/bike full lock
cannot (R55-66, lat .76-.91 — brake-for-curve, honest). Turn-in @50 heading
in 1s: truck/auto/lorry 21-22deg slowest, sedan 28, bike 26, pickup 25.

## Brake distances S / Shift (m)
pickup 50:12.8/11.6 80:31.5/28.6 · sedan 50:13.0/11.8 80:32.0/28.9 ·
bike 50:14.2/12.9 80:35.4/32.2 · scooter 50:14.8/13.3 62:22.2/20.0 ·
truck 50:17.3/14.6 62:26.3/22.2 · lorry 50:18.2/15.3 78:43.4/36.5 ·
auto 50:22.4/18.9 · tractor 34:13.7/11.6 · cycle 32:10.2/9.5.
Handbrake-straight @50: 32-43m (pickup 32.2, bike 41.5, scooter 42.6).

## Change + tests
- `rebuild/src/sim/vehicles.ts`: bike deltaLim alpha bump (above).
- `rebuild/src/sim/drive78Steering.test.ts` (new, wired into package.json
  test chain): cliff band, anchors, scooter pin spot, donut, Space drift,
  brake bands.
- PASS: drive78Steering, steering-lock, steering-power, steering-margin,
  steering-loose, drive73BikeLatG, burnout, brakeFadeGears, curvePhysics;
  `tsc --noEmit` OK. Full npm test / trace.test NOT run (targeted only).
