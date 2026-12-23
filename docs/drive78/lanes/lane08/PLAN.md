# Drive78 lane08 pickup/carry+seated hero — PLAN
Base f62b966 drive75/repo (read-only). Work only lane08/.
Gate0 UNPASSED, headless != feel, Opus NOT run. No panel/GitHub/purchases/label/downloads.
Worst known: seated hero invisible/faint in vehicles; pickup objects judged bad (Ratin).
1. Clone --shared, symlink node_modules.
2. Audit seated visibility per vehicle: grep seated/seat/hero opacity/transparent/visible/scale/position, seats.test, seated.test, seatingDrive68-71, hero mount code in main/world.
3. Audit carry: pickup.test, pickupHandIk, carryPose/Wiring/Contact, hand IK targets, object attach offset/scale.
4. Measure worst cell numerically (opacity, scale, offset vs seat, occlusion by cab/body, hand-to-object distance) via existing pure modules / small node probe importing them.
5. Fix worst measurable cell only, minimal, preserving Drive20/walkfix. Add/extend test pinning it (seated/pickup/carry) + wire into package.json test chain once.
6. Targeted tests + tsc, pins unwaived. Scratch commit, PATCH.diff vs f62b966, REPORT.md worst-first.
