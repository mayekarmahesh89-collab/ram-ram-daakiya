# Drive78 wave2 lane17 — first-gear torque / launch feel

Base: f62b966 (Drive75 repo, read-only). Work only in this lane dir.
Gate0 UNPASSED. Opus NOT run. No panel/GitHub/label.

## Ratin 20:47 (2026-12-23)
- Car acceleration "too drastic" yet first gear too slow: 3–4 s to basic
  speed/sound. Torque feel missing.
- Small truck (lorry) better but not fast/feeling enough.
Interpretation to verify by measurement: a(t) shape is wrong — weak/delayed
initial bite (pedal tau + torqueCurve low at frac≈0 + rpm tied to road speed
so sound onset lags), then a surge as torqueCurve peaks mid-1st / convBoost —
reads as slow-then-drastic. Fix = reshape launch torque curve (early bite,
smooth build, no mid-gear cliff), not simply raise peak gearAccel.

## Measure first (before any edit), per vehicle
All 9 ids, flat tarmac, full W from standstill, 60 Hz:
- 0–20, 0–40 km/h times; a(t) sampled 0/0.25/0.5/1/1.5/2/3 s; peak a + t_peak;
  jerk max in first 1 s.
- rpm + rpmFrac at same times; t to rpmFrac 0.35/0.5 (sound onset proxy —
  engine audio pitch follows rpmFrac; check ui audio mapping if cheap).
- gear at 20/40, 1->2 shift time/speed.
Worst-first table in REPORT.md.

## Fix candidates (smallest that moves numbers, in order)
1. torqueCurve low-frac floor for petrol/diesel (launch bite) with peak
   trimmed so peak a does not rise (drastic) — flatten, don't amplify.
2. Pedal tip-in tau for cars/lorry if a(0.25s) is pedal-bound.
3. rpm flare on launch (clutch/converter slip: rpm leads road speed in 1st
   under full throttle, decaying with speed) if rpm/sound onset lags a(t) —
   audio/HUD only if drive force already right; must not break stall/lug/
   shift logic that reads this.rpm.
4. gearAccel[0] only if 0–20 still slow after shaping; watch hierarchy
   pickup/sedan/bike < scooter < truck < lorry < auto ordering used by pins.

## Pins that must not break (run them)
- canalTorque, canalTraverse, drive70CanalBank, water-escape, gate0-water-brake
- burnout, truckTorque, truckThrill, drive68Truck, drive69Truck, truckTapGear
- trace.test.ts (full), drive69Speed, drive72Speed, drive72Physics,
  brakeFadeGears, stall
- Full npm test at end if time; report exact failures, compare vs base if any.

## Deliverables in lane dir
PLAN.md (this), clone repo/ (git clone --shared, node_modules symlinked),
measure script + before/after numbers, scratch commit in clone,
PATCH.diff (vs f62b966), REPORT.md worst-first. No panel/GitHub/label.
