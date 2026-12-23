# Drive78 lane05 — steering/drift/braking
Base f62b966 (drive75/repo, read-only). Work only in this lane dir.
Ratin: steering/drift/braking imperfect, can't take turns staying on road at full steer; wants GTA W+S burnout + A/D donuts, spacebar drift.
Gate0 UNPASSED; headless != feel; Opus NOT run. No panel/GitHub/purchases/label.

1. Clone --shared base, symlink rebuild/node_modules.
2. Audit vehicles.ts: steering lock vs speed (maxSteer curve, steer rate, lat-g/yaw caps, grip/slip), drift (space/handbrake), burnout/donut (W+S), brake decel/distances. Read steering-*/burnout/curvePhysics/brakeFadeGears/drive72Physics/drive73BikeLatG/trace tests — pins unwaived (do not weaken).
3. Measure turning radius at 30/50/80 km/h per car (all vehicle kinds) BEFORE: scripted sim, full steer, steady yaw -> R=v/yawRate; also brake distance 80/50->0, burnout/donut yaw. Note worst cell (largest R / cannot hold a road-width curve, e.g. R needing >~0.5g or R huge vs lock geometry).
4. Fix worst cell minimally in sim (no waiving pins); re-measure after; check no cell regresses materially.
5. Add regression test drive78Steering.test.ts pinning fixed cell + burnout/donut/space-drift behaviour; wire into package.json test chain if convention allows.
6. Run targeted steering/burnout/brake/curve/trace tests + tsc. Scratch commit, PATCH.diff vs f62b966, REPORT.md worst-first with numbers.
