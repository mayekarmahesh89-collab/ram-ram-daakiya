# Lane07 walk/run/jump — PLAN (2026-12-23)
Base f62b966 drive75/repo read-only. Work only lane07.
1. Clone --shared, symlink node_modules.
2. Audit heroGait/footplant/jump/personAnim + clip selection callers; find Idle_Loop airborne, walk/run params (lean/arm/cadence-vs-speed/stop glide), walkfix preservation.
3. Fix: (a) jump air pose/clip (not Idle_Loop; tucked/extended pose or best available clip+procedural), (b) worst walk/run parameter with numeric justification.
4. Tests pin clip+params (heroGait/footplant/jump/personAnim targeted + tsc).
5. Scratch commit, PATCH.diff vs f62b966, REPORT.md worst-first, clay-ceiling note. No panel/GitHub/label/downloads. Gate0 UNPASSED, headless!=feel, Opus NOT run.
