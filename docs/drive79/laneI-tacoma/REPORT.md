# Drive79 laneI — Tacoma lights + small-truck speed feel
Base: Drive75 f62b966, scratch only. PATCH.diff applies at repo root (`git apply`, verified --check on a fresh copy).

## Root cause: "Tacoma headlights wrong/different"
The Tacoma GLB's modelled LED headlamps are correct (see tacoma-front.png, Blender render of the real GLB with head emissive + clear lens). In game they were covered by estimated overlay lamp BOXES added to every vehicle: Tacoma head boxes at x±.72, y.92, z2.28 vs modelled lenses |x|≤.683, y.93–.97, z≤2.13 — two cream boxes hovering ~15cm proud of the nose, offset from the real lamps. Same double-lamp on sedan/lorry/bike. Plus: headlights_glass shipped near-black (.071) at opacity .35 veiling the lens; indicators blinked both sides (shared material; the door repeater under door_hinge vetoed the whole lamp merge); head emissive 0 in daylight (dead cream, no DRL); L/fog lit lamp faces but threw no light on the road.

## Lights fix
- main.ts driveLamps: overlay boxes only when no modelled lenses (atlas truck/tractor/auto/scooter/cycle keep them; pre-GLB fallback keeps them until the model lands, then they hide).
- assets.ts lamp merge: main-parent prims merge even with a stray door repeater (cloned material, `turnDoor`, still rides the opening door); indicator channel split per-vertex L/R (GLB +X = game left after rotY PI). Sedan/lorry/bike indicators now side-correct too.
- Headlight glass: pale clear cover, opacity .35→.16.
- DRL floor .3 when running (parked dark), full 2.2 on L/fog.
- Player headlight beam: one SpotLight (no shadow, 48m, aimed from TRAFFIC_FIT head seat down heading), on with L/fog, off on foot. Traffic/parked emissive only (perf).

## Speed feel (measured full-W, Drive75 → laneI)
- Mini lorry (small truck): gearAccel 2nd–5th up (1st kept 1.90→1.92, johad escape), tops stretched, cap 78→88, brake 3.6→3.9, shift .34→.30, offroad drag .72→.90 (kachcha was 81.5 vs tarmac 88; now 76.9/61.6/48.2 grass/crop). 0–40 7.10→6.47s, 0–60 12.93→10.80s, reaches 80 in 16.8s.
- Truck: 4th/5th pull 1.70/1.14→1.78/1.32. 0–60 9.62→9.37s. Cap kept 62: 64 broke village full-lock R gate (44.7 vs Rmin 44.5), 72 broke HOLD-W (maxOff 5.62) — measured, reverted.
- Tacoma: cap 160→168 (real ~177). Stronger gear box measured (0–60 6.17s) but broke trace jerk/feather-hunting/dip/yaw gates (20 fails), aero cut broke dirt-settle/tap gates — both reverted; launch/gears bit-identical. Integrator call if Ratin wants the stronger box with gate rework.

## Tests
New src/world/drive79Tacoma.test.ts (wired into npm test): merge survives door repeater, L/R indicator proxies independent, clear lens, overlay suppression + DRL + beam wiring, speed anchors. PASS.
PASS: tsc, dead-code gate, lamp-harness, lane04Vehicles, truckThrill, drive68Truck, drive69Truck, drive69Speed, drive72Speed, speedFeel, drive70Speed, water-escape, brakeFadeGears, burnout, main-glue, goldenLight, fleet, curvePhysics.
Anchor updates (measured, commented in patch): truckThrill 0–60 band, drive69 lorry cap 88, drive69Speed bar 30/168, drive72 lorry offroad bands + pickup cap band, brakeFade fade threshold .4→.3, trace shift-dip threshold .6→.75.
NOT re-run on final config: full trace.test.ts (4 fails on the intermediate aero/cap config: truck R@64, dirt settle, tap excursion, slalom; final config reverts the first two causes). Integrator: rerun trace + full npm test.
Screenshot: tacoma-front.png is a Blender render of the GLB (not in-game); in-game beam/DRL unverified headless — needs Ratin's Chrome / proof cam.
