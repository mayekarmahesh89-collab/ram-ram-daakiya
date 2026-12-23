# Lane22 Drive78 wave2 — Collisions realistic
Base: f62b966 in drive75/repo (read-only, do not modify)
Work dir: drive78/lanes/lane22/ only. Clone --shared, symlink node_modules.
Ratin 2026-12-23 20:47: "collisions everything realistic"

## Audit scope
1. Vehicle-vehicle momentum: mass ratio, restitution, friction/tangential, angular impulse/yaw/spin for offset hits, dead-stop cells (velocity killed vs transferred).
2. Vehicle-prop knockables: cones/props/small rocks — mass, knock velocity, spin, not acting as walls.
3. Crush/damage: deformation proxy, energy absorption vs bounce.

## Method
- Locate collision code (grep collision/impulse/restitution/momentum/knock/crush/damage).
- Headless numeric harness: offset hits at several offsets/speeds/mass ratios; measure delta-v, yaw rate, spin, KE before/after, momentum conservation.
- Identify worst dead-stop cell (e.g. head-on/offset where attacker stops dead / target doesn't move / no yaw).
- Fix minimally in lane clone only; add/extend targeted tests.
- Run targeted crush/collision/obstacle tests + tsc; pins unwaived (no skip/only/xfail added).
- Scratch commit in lane clone; export PATCH.diff; REPORT.md worst-first with numbers.
- NO panel/GitHub/label. Gate0 UNPASSED. Opus NOT run.

## Deliverables
PLAN.md (this), PATCH.diff, REPORT.md, scratch commit hash.
