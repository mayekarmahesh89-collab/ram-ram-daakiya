# Drive78 lane15 — NPC/theme cohesion (PLAN, written before code)
Base: f62b966 (Drive75) in drive75/repo, read-only. Work only here.
Ratin (verbatim themes): theme not matching rusty themes; other
characters high quality like main; houses same/white colours.
Gate0 UNPASSED; headless != feel; Opus NOT run. No downloads/panel/
GitHub/purchases/label.

## Audit plan (measure first, worst-first)
1. Palette/material census: every hex/Color/material construction in
   rebuild/src (main.ts + world/* + tools/material-census.mjs), split
   graded (themeGrade/themeMaterial/unify) vs raw. Rank outliers by
   linear luminance + saturation + count, esp. houses/buildings
   (same/white), vehicles/props, NPC cast colours.
2. NPC gait/look params: npcGait.ts laws + variant table + theme
   recipe vs hero anchor; check bounds (slide, cadence, arm/counter,
   fallback colours) — only touch if a measurable cell beats palette.
3. Pick ONE worst measurable cohesion cell, fix at palette/material
   level (no new draws/tris/textures/downloads), add/extend
   theme/material tests pinning it. Targeted tests + tsc only.
4. Scratch commit in lane clone, PATCH.diff vs f62b966, REPORT.md
   worst-first with census numbers, what remains unproven in Chrome.
