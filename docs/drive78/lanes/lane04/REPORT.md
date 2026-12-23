# Drive78 lane04 — accel / gears / speed-feel

Base f62b966, scratch commit 11c97b4, PATCH.diff vs base.
Gate0 UNPASSED. Headless numbers only — feel unverified until
Ratin drives in real Chrome. Opus NOT run. No panel/GitHub/
purchases/label change.

## Worst first

1. **Pickup (Tacoma) accel could not be improved in this lane.**
   Mid/top gears +7–12% measured 0–80 11.22→10.55s, 40–80
   7.15→6.48, a@80 1.22→1.38 — then trace pins, which sit
   exactly on base values, broke: kick-jolt rpmStep 1502→1471
   (≥1500), dirt settle 83.9→84.3 (≤84), slalom@40 rms
   1.14→1.24 (≤1.15), B31 loaded-top drop, curvePhysics
   ESC-grass t72. Every 3rd/4th-gear gain large enough to feel
   broke ≥1 pin; final pickup gearAccel is **bit-identical to
   base**. Integrator decision needed: re-band those five trace
   cells (they encode old accel, not safety) or accept pickup
   0–80 11.22s. Ratin's 20:47 verdict (first gear too slow,
   torque feel missing, Tacoma only slightly realistic) makes
   this the lane's main open item — launch gears were not
   touched anywhere (canal/burnout/hierarchy pins).
2. **Tractor gain reverted**: 3rd/4th +6–7% broke trace
   load-downshift (thr.55 6% no longer drops 3→2). Bit-identical.
3. Auto still cannot reach 40 on grass (top 36.9) and scooter
   grass top is 43.9 — better, still slow; small wheels in a
   field should be slow, but Ratin may still read it as crippled.
4. Cycle hold-W top 15.7 km/h is by design (tap-W sprint to 32);
   not changed, flagged so it isn't read as a bug.

## Before → after (full-W, pucca unless noted)

| gaadi | 0–40 | 0–60 | 0–80 | 40–80 / notes |
|---|---|---|---|---|
| pickup | 4.07→4.07 | 7.23→7.23 | 11.22→11.22 | reverted, see worst #1 |
| sedan | 4.20→4.20 | 7.20→7.07 | 11.20→**10.68** | 40–80 7.00→6.48, a@80 1.23→1.40 |
| bike | 3.93→3.93 | 6.87→6.87 | 11.07→**10.93** | trimmed by steering-margin/curve pins |
| scooter | 5.98→5.95 | 13.67→**12.63** | cap 62 | CVT taper fall .88→.80, shoulder .633→.68 |
| auto | 9.50→**8.98** | cap 50 | — | a@40 .68→.79, gears 2/3 +10/+15% |
| lorry | 7.08→6.87 | 12.92→**12.60** | cap 78 | 3rd +8%, 4th ~kept (kachcha band) |
| truck | 5.40→5.40 | 9.60→9.60 | cap 62 | untouched (anchors) |
| tractor/cycle | — | — | — | untouched/reverted |

Off-road (settled top / 0–40): auto kachcha 0–40 16.35→12.75
top 45.0→47.5, grass top 34.6→36.9; scooter grass 0–40
11.28→9.77 top 41.6→43.9, kachcha top 52.3→54.9; sedan grass
0–60 13.52→12.07, crop 0–40 16.37→14.53 top 45.4→47.7 (still
heavy); bike grass 0–60 15.12→13.78, crop 0–40 12.23→10.42;
lorry grass top 57.6→57.8, kachcha 0–40 8.03→7.72. OFFROAD
drag: auto 1.22→1.08, scooter 1.30→1.16, sedan 1.05→1.01,
bike 1.21→1.15 (mu +.02–.04); truck/lorry/tractor untouched.
All Drive72 surface bands kept (no band waived or widened).
Part-throttle .5 grass 0–40: sedan 18.33→14.67, bike
25.58→16.30, lorry never→28.05.

Gear feel: shiftS unchanged everywhere (truck .32→.29/.26 was
already pin-rejected in Drive68; lorry .34 kept). Shift-cut
totals to 80: pickup 1.08s/5 shifts, sedan .85/4, bike .67/4.
shiftKick camera envelope unchanged (pitch −.020/dip −.030
@.16s, wired in main.ts).

80-feel cues @80 (50→80 step): FOV gain 13.82° (+6.12, already
pinned, unchanged), shake 1.62cm, rigid shake 1.76cm, look-ahead
5.78m, pullback .78m, dust rate 18.6 (2× @40) — all unchanged;
**streak .101→.120** (55–120 shoulder bump, town 0, cap/steps
kept) and **vignette .095→.107** (exponent 1.3→1.20, /137;
160 anchor .446, 180−160 step .094 kept). Accel surge kick
+4.3°@3m/s² unchanged. All cues verified wired in main.ts
(speedCue overlay z5, chase.topKmh effort shake, dustRoost).

## Pins run (all unwaived)

PASS: trace (GATE0 TRACE PASS, base also PASS — 5 cells broke
mid-lane and were fixed by trimming/reverting, not re-banding),
canalTorque, canalTraverse, water-escape, drive65SuspensionCanal,
drive68CanalReverse, drive70CanalBank, truckThrill, drive68Truck,
drive69Truck, truckTorque, truckTapGear, drive72Speed,
drive72Physics, drive69Speed, brakeFadeGears, burnout,
curvePhysics, steering-lock/power/margin/loose, chase, views,
speedFeel, drive70Speed, tsc --noEmit, new drive78Accel
(14 checks, wired into package.json test chain).
Not run: full npm test suite (targeted pins above only).

## Files

- rebuild/src/sim/vehicles.ts — sedan/bike/auto/lorry gearAccel,
  scooter cvtTaper, OFFROAD drag/mu, Drive78 header comment.
- rebuild/src/camera/views.ts — speedCue streak/vignette.
- rebuild/src/sim/drive78Accel.test.ts — new pinned bands.
- rebuild/package.json — test chain + drive78Accel.
