# Lane16 perf/bundle audit — PLAN (2026-12-23)
Base f62b966 drive75/repo read-only. Work only lane16/. Clone --shared, symlink node_modules (rebuild/).
Master Plan law: <=150 draw calls, <=350k tris (at spawn / steady frame).
Measure: (1) bundle/dist sizes, GLB count+sizes, JS bundle; (2) static scene census in source:
mesh creation sites, instancing vs individual meshes, materials, lights, shadows;
(3) existing perfCull/vram/material-census tests + any runtime counters (renderer.info hooks);
(4) if headless run possible, renderer.info.render calls/tris at spawn — SwiftShader FPS INVALID, counts still valid as scene graph facts.
Find worst offender (draws or tris or bytes). Fix ONLY if safe+tested (merge/cull/instance, no visual change, targeted tests+tsc green); else report-only measured table worst-first.
Run: perfCull / vram / material-census targeted tests + tsc. Scratch commit, PATCH.diff (may be report-only/empty), REPORT.md worst-first.
NO panel/GitHub/purchases/label. Gate0 UNPASSED. Opus NOT run.
