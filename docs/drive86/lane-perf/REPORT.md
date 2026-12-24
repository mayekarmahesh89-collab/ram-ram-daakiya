# Drive86 lane PERF — far-proxy bug fix, shadow proxy, parked 35m tier
Base HEAD 1d63808 (Drive85 integrator), clone --shared to lane-perf/repo.
Gate0 UNPASSED until Ratin drives real Chrome. No panel/GitHub, no cap
raised, no gameplay asset removed. PATCH.diff (453 lines, 6 files) beside
this report; changes also staged in lane-perf/repo.

## Worst first
1. **Law still bust after this patch.** Spawn198 computed 230 draws /
   425,832 tris (D85, shadows ON, excl traffic/NPC/animals/FX) ->
   projected ~178 draws / <=~373k tris. Law 150/350k and code cap
   130/300k both still bust. Tester probe 231/316,912/VRAM 192.8MB vs
   96 cap: this lane cuts shadow+far cost and 1.32MB VRAM; it does
   NOT close VRAM (base pool + framebuffer dominate; honest-base
   planRender / texture programme still owed, cap decision Ratin's).
2. **ROOT BUG: far proxy never built for 7 of 13 vehicle types.**
   buildFarProxy shared source attributes; Digiboy/Mint GLBs ship
   normalized-uint16 TEXCOORD_0 beside float32 uv, mergeGeometries
   failed on uv array-type mismatch, function silently returned
   core:[] — sedan/lorry/bus/thar/ptruck/rpickup/tractor submitted
   full core prims at every distance to the 170m whole-cull.
   Measured in Node on real GLBs (treatVehicle+mergeSameMaterial+
   buildFarProxy): core=0/proxy=0 for all seven before fix.
3. **Visual A/B owed before integrator ships** (D85 P1): parked proxy
   at 35m (was 70), shadow silhouette from .22m-cell decimation,
   single-prim bodies (bus/rpickup) now proxy. Same materials/colours/
   theme; pop/silhouette chunkiness is Ratin's call in Chrome.
4. Booted renderer.info census still owed; spawn numbers below are
   ratio projections on the D85 computed census, not a re-measure.

## What changed
- assets.ts buildFarProxy: float-copy pos/normal/uv (getX denormalizes
  uint16 uv) so parts always merge; core<3 veto replaced by keep-test
  (far tris OR far draws OR shadow tris save) so single-prim bus/
  rpickup bodies proxy; far proxy no longer casts.
- Shadow proxy: decimated (.22m cell, ~2.5 shadow texels at 1024/88m)
  copy on SHADOW_PROXY_LAYER=1 is the SOLE vehicle caster at every
  distance; core/detail/farDetail/dressing castShadow stripped.
  Main camera stays layer 0 (never draws it); testLoop enables layer
  1 on sun.shadow.camera (three r170 WebGLShadowMap layers test
  verified in node_modules source). Contact-shadow discs unchanged,
  so tyre grounding read survives.
- Parked tier: vehicleMesh opts.parkedTier -> proxy/detail cull 35m,
  far-detail 30m (player/traffic keep 70/55). Wired for seeded parked,
  save-restored parked, staged opening cycle. Hijacked parked gaadi:
  chase cam <14m, core long before it moves.
- VRAM weld: soup bodies >20k verts mergeVertices once per source
  geometry, cache-shared across instances (bus+ptruck measured).
- perfCull.ts: PARKED_PROXY_CULL_M=35, PARKED_FAR_CULL_M=30,
  SHADOW_PROXY_LAYER=1, PERF_D86 measured constants. Caps untouched.
- New drive86Perf.test.ts registered in package.json test chain.

## Numbers (measured, Node, real GLBs, variant 0)
Shadow pass, one of each 13 types, before -> after:
  TOTAL 51 draws / 152,386 tris -> 24 draws / 21,059 tris
  (-53% draws, -86% tris)
  sedan 8/11,148 -> 2/1,286*   lorry 8/16,968 -> 2/1,242*
  bike 6/15,250 -> 2/396*      pickup 6/9,120 -> 2/1,649
  bus 1/17,265 -> 1/4,549      ptruck 2/18,952 -> 2/5,471
  thar 2/19,482 -> 2/4,035*    rpickup 1/18,054 -> 1/3,528
  tractor 2/10,236 -> 2/2,918* cycle 5/3,790 -> 2/180
  scooter 4/3,644 -> 2/494     auto 3/3,848 -> 2/798
  truck 3/4,629 -> 2/1,554     (* = proxy previously never built)
  Per-type after-tris measured at .16m shadow cell except bus/ptruck/
  TOTAL at shipped .22m — per-type figures are conservative upper
  bounds, TOTAL 24/21,059 is the shipped configuration.
Far main pass >70m (parked >35m): sedan core 8 draws -> proxy 2,
lorry 8->2, bus 1 core/17,265 tris -> proxy 1/14,954 tris, etc.
Weld VRAM: -1.32MB (bus 656KB + ptruck 691KB, shared cache).
Proxy+shadow geometry resident: added per instance (decimated,
small); shadow geometry is its own .22m decimation, not shared.

Spawn198 projection (labelled, D85 computed base 230/425,832,
fleet shadow 52/60,912, parked-35 main model -25 draws D85):
  shadow draws 52 x 24/51 ~= 24 (-28); shadow tris 60,912 x
  21,059/152,386 ~= 8,400 (-52,500); parked main -25 draws
  (tris unpriced in D85 model, excluded).
  => ~178 draws / <=~373k tris. Still bust; next levers per D85:
  dakghar atlas merge (23 draws), hero 14 draws, world props-core
  19,878 tris x2 passes, density decision.

## Tests (targeted only, RAM tight; no full npm/bundle)
- drive86Perf 7/7 PASS (uint16-uv regression, shadow layer contract,
  single-prim proxy, parked constants)
- perfCull 69/69, vram 36/36, vram-plan 19/19, perf-gate PASS ratchet
  (fleet134 unchanged), fleet 958/958, tyreWhite 120/120
- seatingDrive69 141/141, drive80TruckPaint 48/48 (both initially
  broke on the strict keep-test; relaxed to any-pass saving, re-green;
  base verified green before/after)
- tsc --noEmit clean.

## Unverified
Booted frame draws/tris/VRAM, shadow silhouette + 35m pop in Chrome,
traffic-role gaadis that become parked (spawn-role flag only),
dressing added after onLoaded by main (occupant/truck-art castShadow
default false, not stripped), FPS/feel (Gate0).
