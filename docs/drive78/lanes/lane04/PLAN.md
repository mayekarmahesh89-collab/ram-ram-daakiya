# Drive78 lane04 — accel / gears / speed-feel

Base: f62b966 (drive75/repo, read-only). Work only in this lane dir.
Ratin verdict: acceleration not best / thrill missing, off-road slow,
80 km/h doesn't feel 80. Gate0 UNPASSED; headless != feel; Opus NOT run.
No panel/GitHub/purchases/label change.

## Audit first (measure, don't guess)
1. Clone --shared into lane04/repo, symlink rebuild/node_modules.
2. Baseline probe (scratch script, not shipped): every vehicle
   (pickup cycle tractor scooter auto truck sedan lorry bike)
   full-W on pucca: 0-40, 0-80 (or settled top + time-to-top-band),
   40-80, peak accel, accel@40/@80, shift count + total torque-cut
   time, gear at 40/80. Same on grass + kachcha (+crop for farm
   gaadis): 0-40, settled top. Part-throttle (0.5) 0-40 pucca/grass.
3. Camera speed-feel audit: speedFovGain / speedShakeAmp/Hz /
   effortShakeAmp / accelFovKick / accelDistKick (chase.ts),
   speedCue streak/vignette, rigidShake, shiftKick (views.ts),
   dustRoost (skidMarks) — values at 30/50/80/120, steps 50->80.
   Check wiring in main.ts (tested-but-unwired = not shipped).

## Candidate levers (only if numbers justify, smallest first)
- Mid/top gearAccel where 40-80 wheezes (NOT 1st gears: launch,
  canal/johad bog, burnout, hierarchy pins live there; lorry 1st
  1.90 is a canal pin). Keep gearAccel monotonic, tops/maxKmh
  untouched (HOLD-W/curve/kickdown pins), aero untouched (coast/
  top-settle identity).
- OFFROAD drag for small-wheel gaadis still crippled on grass/
  kachcha (auto/scooter/bike/sedan), never truck/lorry/tractor
  (farm/canal calibrated), ordering kachcha>grass>crop preserved,
  crop stays heavy.
- Shift feel: shiftS only where a cut is measurably long vs peers
  and jerk gates allow; else shiftKick camera envelope.
- 80-feel: FOV shoulder / shake / streak / accel surge steps
  50->80, town (<=35) calm, caps + reduced-motion intact.

## Pins (unwaived, run targeted)
canalTorque, canalTraverse, water-escape, drive65SuspensionCanal,
drive68CanalReverse, drive70CanalBank, truckThrill, drive68Truck,
drive69Truck, truckTorque, truckTapGear, trace, drive72Speed,
drive69Speed, speedFeel, drive70Speed, chase, brakeFadeGears,
burnout, steering-*. Any pin failure = revert that lever, report it.

## Deliver
New pinned test drive78Accel.test.ts (before/after bands per
vehicle, wired into package.json test chain), scratch commit,
PATCH.diff vs f62b966, REPORT.md worst-first with before/after
0-40/0-80 table + off-road tops + cue steps + pin results.
