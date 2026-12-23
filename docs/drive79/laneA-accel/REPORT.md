# Drive79 laneA — acceleration shape / torque feel

Base: Drive75 `f62b966`, scratch clone only (`laneA-accel/repo`). Integrator repo/panel untouched.
Ratin (2026-12-23): acceleration too drastic per car, yet 1st gear slow to basic
speed/sound, torque feel missing, small truck not fast/feeling enough, 80 km/h
does not feel like 80. **1st-gear speed/sound is laneM** — this lane keeps 1st
gear tops and (except pickup/sedan +3%) 1st gearAccel; it fixes the *shape*.

## Diagnosis (measured, full-W pucca, probe.ts)
Pace was already brisk (pickup 0–40 4.07s, sedan 4.20, bike 3.93); what read
"drastic" was shape: launch jerk 13–15 m/s³ fleet-wide (binary W stepped drive
torque), torque-curve peaks +18% over launch value (a second shove mid-gear
after every shift), PEDAL_EXP <1 giving most torque in the first third of
pedal travel, and camera accel-surge (+4.3° FOV, +0.72m pull at a=3) amplifying
every tip-in. Meanwhile lorry 0–60 12.92s and scooter 40–60 wheeze (0–60
13.67s) were genuinely slow, and small-wheel gaadis crawled offroad.

## Changes (PATCH.diff, 9 files)
- `sim/vehicles.ts` — **drive-torque slew limit**: drive torque may rise at
  most 6.5–11 m/s³ per vehicle at launch/town speed, speed-gated x3 by
  60 km/h so rolling kickdown keeps its jolt (16 on converter boost);
  falling drive
  (lift-off, shift cut) passes instantly. Pedal/avgPedal feather-kick guards
  untouched. Torque-curve peaks flattened (petrol/diesel 1.18→1.10, auto/lorry
  1.16→1.08, tractor 1.16→1.10) with ends raised. PEDAL_EXP toward 1
  (sedan .92→.94, auto .90→.94, lorry .88→.92, tractor .90→.92,
  pickup 1.15→1.0 part-throttle speed-holding; truck .84
  diesel bite kept). gearAccel: pickup 3.20/2.70/2.15/1.62/1.18→3.30/2.78/2.22/1.68/1.22, sedan
  2.90/2.45→3.00/2.52, bike 2nd 2.55→2.60 (1st kept), lorry 2nd–4th
  1.85/1.52/1.16→1.89/1.70/1.19 (4th trimmed back for steering-loose need-lock) (1st kept at 1.90 johad cap), auto 2nd/3rd
  1.22/.82→1.30/.90, truck trimmed 2.52→2.50 1st with mid gears up.
  Scooter CVT taper eased (40–60 pull). OFFROAD drag down auto/scooter/
  sedan/bike.
- `camera/chase.ts` — accel FOV kick gain 1.45→1.15 cap 4.3→3.6°, dist kick
  .24→.18. Steady-speed FOV untouched (80 still reads 80).
- `camera/views.ts` — speedCue 80 km/h shoulder: streak .101→.120, vignette
  .095→.107; caps/onset/town-clean unchanged.
- New `sim/drive79Accel.test.ts` (wired into package.json test chain);
  superseded bands in drive68Truck/drive69Truck/drive72Speed/truckTorque
  (peak caps added — the drastic verdict made peak a ceiling, pace pins kept).

## Numbers before → after (full-W pucca; probe-before.txt → probe-after.txt)
| id | 0–20 | 0–40 | 0–60 | 0–80 | peak m/s² | launch jerk m/s³ |
|---|---|---|---|---|---|---|
| pickup | 1.75→1.78 | 4.07→4.02 | 7.23→7.10 | 11.22→10.97 | 3.74→3.59 | 14.9→12.0 |
| sedan | 1.88→1.95 | 4.20→4.28 | 7.20→7.27 | 11.20→11.27 | 3.36→3.24 | 13.5→9.3 |
| bike | 1.77→1.87 | 3.93→4.08 | 6.87→7.07 | 11.07→11.28 | 3.58→3.34 | 13.9→10.9 |
| truck | 2.40→2.55 | 5.40→5.50 | 9.60→9.62 | – | 2.94→2.72 | 13.3→9.4 |
| lorry | 3.15→3.30 | 7.08→6.98 | 12.92→12.67 | – | 2.26→2.02 | 9.5→8.1 |
| auto | 3.57→3.75 | 9.50→9.48 | – | – | 1.71→1.59 | 8.2→8.0 |
| scooter | 2.77→2.78 | 5.98→5.97 | 13.67→12.63 | – | 2.26→2.27 | 11.7→9.6 |
| tractor | 4.98→5.07 | – | – | – | 1.47→1.39 | 7.4→7.9 |
| cycle | – | – | – | – | 1.41→1.41 | 10.0→10.0 |

Offroad tops (50s): auto kachcha 45.0→46.7, scooter grass 41.6→44.0, sedan
grass 66.2→67.0, bike kachcha 78.4→80.7, lorry kachcha 69.7→73.4, lorry crop
46.3→45.7. Part throttle meters now: sedan thr.5 0–40 8.33→8.83s (full 4.25).
Cues @80: streak .101→.120, vignette .095→.107, accelKick@2 2.90→2.30°.

## Honest residuals / integrator notes
- 0–20 is ~0.05–0.15s slower fleet-wide: that is the slew limit trading the
  first shove for build-up; 0–40/0–60 pace is kept or better except bike
  (+0.14s 0–40, peak −0.24). If Ratin still calls launch slow, laneM 1st-gear
  work is the lever, not removing the slew.
- Shift-cut jerk (falling torque) is unchanged by design (jerkAll truck 25.5, was 36.9);
  only tip-in rise is limited.
- Lorry grass equilibrium hunts ~58.6–61.1 km/h in 5th (first-touch 60 at
  27.3s vs 18.5s base, top50 59.0 vs 57.6) — pre-existing hunting, slightly
  later first-touch; drive72Speed band passes.
- Conflict risk: laneM (1st gear) and any lane touching PEDAL_EXP/torqueCurve/
  OFFROAD in vehicles.ts, chase.ts accel kick, views.ts speedCue.
- Gate0 UNPASSED; headless numbers only, feel unjudged until Ratin drives in
  real Chrome. Opus NOT run.

## Tests
- drive79Accel, drive68Truck, drive69Truck, truckTorque, truckTapGear,
  drive72Speed, drive69Speed, speedFeel, drive70Speed, chase, views, burnout,
  brakeFadeGears, curvePhysics, drive72Physics, canalTorque, canalTraverse,
  water-escape, drive65SuspensionCanal, drive68CanalReverse, drive70CanalBank,
  steering-lock/power/margin/loose: ALL PASS. tsc --noEmit clean.
- trace: GATE0 TRACE PASS, 709 PASS (final tree; an intermediate tree had
  4 marginal FAILs, fixed by pickup mid-gear restore, not band edits).
- Full `npm test`: NOT run (targeted suite above only).
