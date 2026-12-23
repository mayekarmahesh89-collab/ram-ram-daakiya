# Lane19 PLAN — bridge vehicle wall + white rocks
Base f62b966 (drive75/repo, read-only). Work only lane19/.
Ratin 2026-12-23 20:47: bridge has wall/stuck for vehicles, small white rocks still walls, collisions realistic.
Gate0 UNPASSED. Opus NOT run. No panel/GitHub/label.
1. Clone --shared base, symlink node_modules.
2. Audit: grep bridge/canal/rock/collider code; list bridge deck/edge/approach colliders, rock sizes vs step/scrub logic.
3. Measure: scripted trace — each vehicle type crossing bridge both ways (or collider geometry proof if no headless drive), rock obstacle by size (small/medium/large) speed loss/stop.
4. Fix worst measurable wall only (minimal diff): likely approach lip / deck edge collider / rock height threshold.
5. Tests: targeted colliders/rockBump/canal + tsc. Add regression test for fixed case.
6. Scratch commit in lane clone, PATCH.diff, REPORT.md worst-first.
