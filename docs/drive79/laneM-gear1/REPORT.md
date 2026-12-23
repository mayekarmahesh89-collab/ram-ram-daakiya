# Lane M — first-gear bite (Drive79, base f62b966)

Ratin: "first gear start too slow 3-4 sec basic sound, not how car
should be" (+ torque feel missing).

## Diagnosis (measured, probe-before.txt)
Motion bite was NOT delayed: a>0.5 m/s² in 30–50 ms, pedal 0.98 by
0.5 s, S-stop→W identical. The 3–4 s feel was:
1. **Sound/pitch flat through all of 1st**: clutch flare was capped
   `0.42·redline × (0.3+0.7·kmh/12)` — at standstill 30% of that.
   rpm@0.5 s: truck 832 (idle 600), tractor 757 (650), lorry 971
   (700), auto 1341 (950), pickup 1478 (800); rpmFrac@1 s only
   0.10–0.30 fleet. Engine idled while the car pulled; pitch only
   arrived near the 1→2 shift (2.1–4.35 s). Exhaust fundamental at
   launch ~42–52 Hz (auto 12 Hz) = basic/flat.
2. **Launch torque on the curve floor**: torqueCurve(0)=0.82 petrol,
   converter mult only 1.05 at full pedal — weakest shove first,
   opposite of clutch/converter multiplication. Genuinely slow
   starters: auto 0–20 3.58 s, lorry 3.17, scooter 2.78, tractor
   0–10 2.10 s.

## Fix (vehicles.ts only + gate test)
- `LAUNCH_BITE` table: per-class bite torque gain + bite/stall rpm
  fraction. Gain: auto .22, tractor/lorry .18, truck/scooter .16,
  sedan .14, bike .12, pickup .08 (peak pin ≤3.9 headroom), cycle 0.
  Applied in 1st only, scaled by filtered pedal (jerk-safe, part
  throttle grades), fading to 0 by 60% of 1st top (scooter 18 kmh).
  Mid-gear pull/shift points/top speed untouched — laneA accel owns
  gearAccel tables, no overlap; laneL drift (handbrake beta) untouched.
- Flare: revs jump straight to bite point (biteFrac .40–.52 of
  redline, part-throttle scaled .40+.60·thr), rising slightly until
  in-gear rpm overtakes (max(), monotonic, dip 0 rpm measured).
  Scooter: centrifugal-clutch engagement term +.22·thr fading by
  20 kmh. Audio needs no change: exhaustVoicePlan is load+rpmFrac
  driven, so pitch/filter/noise bark arrives with the flare.

## Numbers (full W, tarmac; probe-after.txt)
| id | rpm@.5s before→after | frac@1s | 0–10 | 0–20 | peak a |
|---|---|---|---|---|---|
| pickup | 1478→2362 | .30→.39 | .95→.92 | 1.77→1.72 | 3.74→3.87 (pin ≤3.9) |
| sedan | 1555→2761 | .27→.43 | 1.03→.95 | 1.90→1.80 | 3.36→3.58 |
| bike | 2501→3715 | .27→.34 | .98→.92 | 1.78→1.70 | 3.58→3.79 |
| truck | 832→1333 | .29→.40 | 1.12→1.03 | 2.42→2.35 | 2.94→3.13 |
| lorry | 971→1564 | .25→.37 | 1.48→1.40 | 3.17→3.08 | 2.26→2.32 |
| auto | 1341→2242 | .15→.37 | 1.85→1.63 | 3.58→3.35 | 1.71→1.88 |
| tractor | 757→1156 | .10→.34 | 2.10→2.00 | 5.00→4.90 | 1.47→1.61 |
| scooter | 2963→4112 | .29→.45 | 1.42→1.30 | 2.78→2.63 | 2.26→2.51 |

Launch voice (exhaustVoicePlan @.5 s full load): fundamental
pickup 49→79 Hz, truck 42→67, sedan 52→92, auto 12→19; filter
+21–23%. Part throttle thr.5: frac@1 s .23–.29 (graded below full
.34–.45), 0–20 still improved. Jerk launch ≤31 (bike, unchanged).

## Coordination / integrator notes
- If laneA raises gearAccel[0], bite multiplies it: re-check pickup
  peak ≤3.9 trace pin + launch paint gate after merge.
- Scooter rpm eases 4133@1 s→3996@2 s (clutch lock → variator);
  intentional, ~140 rpm.
- Gate0/sound feel still Ratin-in-Chrome only; headless numbers above.

## Tests
- New `src/sim/drive79Gear1.test.ts` (in test chain): flare frac,
  0–20 vs f62b966, no dip, peak pin, part-throttle grading, voice
  fundamental/filter. ALL PASS.
- Targeted regression rc=0: trace 710 PASS (pickup 1->2 recovery
  divisor scoped 1.45 after bite shifted shift phase, jerk 22->19;
  fleet-wide broke slalom rms), burnout, truckThrill, drive68/69Truck,
  drive69Speed, canalTorque, water-escape, stall, exhaust, audio,
  exhaustProfiles, drive72Physics/Speed, drive70TapPedal,
  brakeFadeGears, truckTorque; tsc clean.
- Pins rebased with justification: truck peak 3.0->3.2 (now 3.13,
  still < sedan 3.58/pickup 3.87), 0-60 anchors truck 9.62->9.55,
  sedan 7.22->7.13 (plain launch intentionally faster). Burnout
  launch gap restored by launchT bite boost, pin unchanged.
