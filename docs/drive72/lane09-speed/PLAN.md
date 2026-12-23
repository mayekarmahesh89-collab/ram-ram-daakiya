# Lane09 Drive72 SPEED FEEL + OFFROAD — plan (before measuring)
Ratin: offroad really slow, 80 km/h doesn't feel 80, acceleration no thrill.
Base: integrator HEAD 4c17247. Scratch only; no integrator/panel/GitHub edits.
Physics lane (lane02) owns core vehicle physics conceptually — this lane
must not fight it: prefer surface-drag identity (OFFROAD table / rollForce
shape), gear-surge shaping, and speed cues (FOV/shake/wind/dust/roadside)
over rewriting drive/steer/brake. Flag overlaps in REPORT for integrator.

1. MEASURE (before): every gaadi x surface {pucca,kharanja,kachcha,grass,
   crop,ploughed} full-W 60s: settled top, peak, 0-30/0-40/0-60, accel
   at 30/60/80, gear at top; coast-down drag decel at 30/60/80 per surface
   (drag+rolling, no throttle); part-throttle (0.5) top on kachcha/grass.
   Cues at 30/50/80/120/top: FOV gain, shake amp (speed+effort), look,
   pullback, vignette/streak, wind level. Gear surge: accel trace around
   each upshift (pre-dip, dip min, post) + jerk, pickup/sedan/truck/bike.
2. DIAGNOSE: which numbers actually contradict Ratin (top too low? accel
   sag mid-band? drag wall onset? cues saturating/flat at 80? dust/wind
   keyed absolute so offroad 40 feels like town 40?).
3. PATCH smallest set: candidates (a) OFFROAD drag/mu per gaadi,
   (b) rollForce scrub/plough shape for kachcha/grass (the surfaces you
   actually drive offroad on — crop/ploughed SHOULD stay heavy),
   (c) mid-gear torque / shift surge, (d) cue gains at 60-90 band +
   offroad dust/shake keyed to surface, not just kmh.
   Constraints: tarmac traces near-identical; HOLD-W curve, canal,
   water-escape, bog, brake-order gates must pass; truck farm entry,
   tractor field identity, cycle field crawl preserved in ordering.
4. VERIFY: same measure after; new drive72Speed test; run full npm test
   in scratch copy; report failures honestly (pre-existing 3 trace fails
   noted in memory: steering yaw cliff/stale, camera shake/pull-out).
