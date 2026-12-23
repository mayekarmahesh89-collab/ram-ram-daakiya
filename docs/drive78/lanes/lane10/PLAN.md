# Drive78 lane10 — houses enterable / porch (Ram Ram Daakiya)
Base f62b966 in drive75/repo (read-only). Work only in drive78/lanes/lane10/.
Ratin: enter EVERY house not one; houses act as walls for vehicles (rear tyres onto porch);
open doors; ladders to roofs. Gate0 UNPASSED, headless != feel, Opus NOT run.

## Audit plan
1. Clone --shared base, symlink node_modules (find where).
2. Grep houseEnter/stepUp/porch/colliders/door/ladder/roof; list every house
   definition (id, pos, door gap, interior, porch step height, collider boxes).
3. Classify enterable vs not (door collider gap + interior floor + step-up reach).
4. Vehicle porch collision forward AND reverse: trace collider/step logic for
   front vs rear axle — can rear tyres climb porch step in reverse? Forward?
5. Run targeted existing tests (houseEnter/stepUp/porch/colliders) + tsc pins unwaived.

## Fix plan (worst gap, smallest true fix)
- Prefer: make another house enterable (door gap in colliders + step) OR fix
  porch climb so rear tyres mount in reverse (and forward) if that's the wall bug.
- Add/extend tests proving before-fail -> after-pass. No panel/GitHub/purchases/label.
- Scratch commit in lane clone, PATCH.diff vs f62b966, REPORT.md worst-first
  with enterable count before/after, exact test/tsc output.
