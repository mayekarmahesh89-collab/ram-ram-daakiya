# Drive72 lane11-perf — PLAN (written before patching)

Base: integrator HEAD 4c17247 (Drive70). Panel = Drive70 verbatim
5,930,022 B, audit domcontentloaded timeout. Drive71 lane15
(init-yield + bund AABB cull + credits lane) is UNINTEGRATED.
Scratch only: no panel install, no integrator/GitHub edits.
Gate0 UNPASSED; SwiftShader FPS invalid — no FPS claimed.
Opus 5.5 NOT run.

## Measured load path (Drive70 bundle, parsed offline)
- Total 5,930,022 B; gzip(9) of whole file 3,780,746 B.
- Inline scripts: error-surface 2,362 B; zero-fetch guard 750 B;
  GLB base64 map 4,365,395 B (73.6%, 17 GLBs, gzip->base64);
  game classic IIFE 1,536,716 B (25.9%). Shell+CSS ~27 KB.
- Biggest GLBs (base64): hero 935,372; tractor 347,952;
  pickup 318,244; bike 250,628; 4 NPCs ~186-233k each.
  Raw GLBs total 6,669,460 B.
- Both big scripts are classic scripts before </body>: browser must
  scan/parse 4.37 MB of string literals + parse 1.54 MB JS + execute
  main.ts top level synchronously (renderer L150, buildWorld L170,
  ... first rAF only at L8678) before DOMContentLoaded can fire.
  That is the audit timeout mechanism, not network (zero-fetch).

## Lane15 status / gap this lane closes
Lane15 defers EXECUTION past DCL (starter + double-rAF/120ms race)
but keeps the 4.37 MB GLB map INSIDE the JS as string literals, so
the JS parser still scans all of it before DCL (their own measure:
~0.4 s compile+top-level on this VM; slow panel CPUs worse).
Next step, still zero-fetch / no module / no eval / no blob:
move GLB payload out of JS entirely into a
<script type="application/json"> data block (browser does not
JS-parse data blocks), starter JSON.parse()s it inside start()
after DCL+paint, assigns window.__GLB_B64 (assets.ts contract
unchanged), removes the data node to free the 4.4 MB DOM text.
Game JS stays a deferred classic IIFE (lazy pre-parse of the
start() body; eval/blob/module rejected — panel CSP unknown,
Drive46 module refusal precedent).

## Patch scope (vs 4c17247; supersedes lane15 bundle/hud/testLoop
## hunks — integrator: apply THIS instead of lane15, or expect
## conflicts in bundle.mjs/index.html/testLoop.ts/package.json)
1. bundle.mjs: guard first; GLB JSON data block; deferred starter
   (once-guard, readyState fallback, paint yield + timeout race);
   bundler self-asserts wrapper + data block + order; zero-fetch
   shell assertion must still pass (data block has no src).
2. Carry lane15 testLoop AABB distance-cull + credits-lane HUD fix
   verbatim (measured census win, geometry-asserted) so dropping
   lane15 loses nothing.
3. Tests: bundle-defer.test extended — structural asserts PLUS a
   behavioural vm harness proving (a) top-level exec registers DCL
   and does NOT assign __GLB_B64 / run game, (b) after DCL the GLB
   map is assigned before game code, exactly once, (c) zero-fetch
   guard blocks fetch/XHR/WS/beacon, (d) parse+top-level time of
   new starter script vs old sync scripts measured on the real
   built bundle (faster DCL proxy), (e) JSON payload round-trips
   byte-identical GLB base64.
4. Draws/tris: re-run tools/perf-census.mjs before/after in
   scratch; only take a further cull if census shows a
   conservative (no-pixel-change) win; else report next lever.
5. HUD occlusion: geometric audit of index.html lanes at common
   viewports (touch clusters vs credits/prompt/minimap/hud-top);
   fix only proven overlaps, assert in hud.test.

## Rejected levers (record why)
- eval/new Function/blob-URL for game JS: panel CSP unknown;
  a blocked eval = blank game, worse than slow DCL.
- base85 GLB encoding (~-273 KB): custom decode loop + risk vs
  native atob; revisit only if size budget binds (headroom big).
- Chunked main.ts init: 8,690-line top level, cross-lane risk;
  needs its own lane with phase split.
- Brotli GLBs: DecompressionStream has no brotli in spec.

## Proof bar
PATCH.diff git-apply --check vs pristine 4c17247 archive;
vite build + bundle.mjs in scratch; bundle size + script census;
vm timing old-vs-new; hud/perfCull/bundle-defer tests; census
table. No panel install. Report worst remaining honestly.
