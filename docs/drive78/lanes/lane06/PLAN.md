# Drive78 lane06 — per-tyre suspension
Base f62b966 (Drive75 repo, read-only). Work only here. Gate0 UNPASSED, headless!=feel, Opus NOT run. No panel/GitHub/purchases/label.
Ratin: per-tyre individual suspension; small rocks must not stop tractor; rear tyres climb porch.
Ref: drive73/lane01-greybox/REPORT.md — Rapier suspension-raycast Fz/wheel, porch 0.18m pitch 5.4/7.5deg no wall-stop; custom planar cannot represent contacts; suspension debt: no bump stops/anti-roll.
Plan:
1. Clone --shared, symlink node_modules (rebuild).
2. Audit suspension.ts/stepUp/rockBump.ts + callers in vehicles.ts; note per-wheel vs axle/body averaging, travel limits, damping, step height gating.
3. Measure before: wheel travel + body pitch/roll over (a) small rock one wheel, (b) porch step rear wheels, (c) canal bank — via existing sim APIs in a probe script (scratch, not shipped) + existing tests.
4. Fix worst gap minimally, add/extend test pinning it (pins unwaived).
5. Run suspension/rockBump/porch/canal targeted tests + tsc. Scratch commit, PATCH.diff, REPORT.md worst-first.
