# Drive72 lane11-perf — GLB payload out of JS parse + lane15 carry + credits/actions lane

Scratch only; panel NOT installed, integrator/GitHub untouched
(integrator status clean at end). Base 4c17247 (Drive70, panel
verbatim 5,930,022 B, audit domcontentloaded timeout).
**PATCH.diff vs 4c17247 SUPERSEDES Drive71 lane15** (its init-yield,
bund AABB cull and credits fix are carried verbatim inside, then
improved) — integrator: apply this INSTEAD of lane15, or expect
conflicts in bundle.mjs/index.html/testLoop.ts/package.json.
Gate0 UNPASSED; SwiftShader FPS invalid — no FPS claimed.
Opus 5.5 NOT run. BUILD_LABEL untouched (Drive70+walkfix x1 in
scratch bundle; integrator bumps).

## Load-path analysis (Drive70 bundle, offline census)
5,930,022 B total (gzip 3,780,746 B): GLB base64 script
4,365,395 B (73.6%, 17 GLBs; hero 935,372 B64 biggest, raw GLBs
6,669,460 B), game classic IIFE 1,536,716 B (25.9%), guard 750 B,
error surface 2,362 B, shell+CSS ~27 KB. Both big scripts were
classic scripts before </body>: parse 4.37 MB of string literals +
parse 1.54 MB JS + execute main.ts top level synchronously
(renderer L150, buildWorld L170, first rAF L8678) before
DOMContentLoaded could fire. Zero network involved — the audit
timeout is main-thread, not fetch.

## 1. Bundle/boot (bundle.mjs) — payload as JSON data block
Lane15 deferred execution past DCL but kept the 4.37 MB payload
inside the starter JS, so the JS parser still scanned it pre-DCL.
Now: guard script, then
`<script type="application/json" id="__GLB_JSON__">` payload
(browsers do not JS-parse data blocks), then the deferred starter.
start() (DCL + double-rAF paint yield, 120 ms throttled-tab race,
readyState fallback, once-guard) JSON.parse()s the payload,
assigns window.__GLB_B64 (assets.ts contract unchanged — its
PANEL flag reads __PANEL_BUNDLE__ from the guard), removes the
node (frees 4.4 MB DOM text), then runs the strict classic IIFE.
No module/eval/blob (panel CSP unknown; Drive46 module refusal).
Bundler self-asserts: exactly one data block, no `__GLB_B64={`
literal in JS, order guard<payload<game, payload breakout scan.

Proof (scratch vite build + bundle.mjs):
- Bundle 5,932,042 B (+2,020 vs Drive70: wrappers/comments),
  17 GLBs, budget OK, zero external refs, no type=module.
- Pre-DCL JS bytes: Drive70 sync 5,902,111 B executed/parsed
  pre-DCL; lane15 starter 5,902,737 B parsed pre-DCL; lane11
  starter **1,537,672 B** parsed pre-DCL (−74% vs lane15), and
  ZERO game/GLB execution pre-DCL (behavioural test below).
- GLB payload in data block byte-identical to Drive70 map
  (17/17 values equal).
- Cold Node vm compile+top-level, interleaved x5 on a contended
  VM (parallel lanes; absolute ms unreliable): medians old-sync
  pre-DCL work 707 ms (excl. init execution), lane15 448 ms,
  lane11 330 ms; lane11 < lane15 in 4/5 pairs. Earlier quieter
  run: lane15 compile 163–203 ms vs lane11 133–143 ms.
  JSON.parse of payload post-DCL: 30–63 ms quiet / 85–96 ms
  contended, behind the loading card — the honest boot cost
  traded for DCL; net boot ≈ unchanged, DCL strictly earlier.
- Behavioural vm harness (tools/bundle-defer.test.mjs, 45 PASS):
  guard blocks fetch/XHR/WebSocket (beacon fragment asserted);
  before DCL __GLB_B64 unset and game not run; after DCL+paint
  yield boots exactly once, GLB assigned before game, payload
  node removed; post-DCL injection boots; no-rAF timeout race
  boots; repeat DCL/race cannot double-boot.

## 2. Draws/tris (testLoop.ts, lane15 AABB cull carried)
Distance-culled meshes (bunds/tracks/banks/interiors) now also
AABB-frustum-test; hysteresis state on dc.on, never read back
from mesh.visible. Census (tools/perf-census.mjs, 41 poses,
world main+shadow; census-before/after.json in scratch):

| pose | before | after |
|---|---|---|
| spawn198 | 82 / 231,034 | 82 / 231,034 |
| worst-tris bridge-e-h270 | 82 / 252,524 | **81 / 238,660** |
| worst-draws spawn-h180 | 85 / 235,275 | 85 / 235,275 |
| mean (41) | 68.5 / 195,612 | **68.3 / 194,982** |

5 poses improve, 0 worsen; resident 111 / 462,102 unchanged.
Full-frame est. (world + D59 residual 54/67,876): worst-tris
135 draws / 306,536 tris — law ≤150/≤350k PASS.
Remaining waste audited, no further conservative cull taken:
props-core-mid 19,878 tris submitted to main in 5 poses with AABB
off-camera but in shadow box (layer-split impossible: three
r170 shadow map tests layers vs main camera — lane15 finding);
instanced pools (leafCards/crops/trees) submit shadow-keep
instances to main too; canal-water excluded (shader-displaced).
Next lever needs a visual trade (shadow distance/leaf cast) or
geometry split (+draws for −tris), not a free cull.

## 3. HUD occlusion (index.html)
Lane15 credits bottom:86→96 carried, plus new: bottom:96 is
also the .t-actions lane (right:14, up to 9 foot-context
buttons ×48 px + 8 gaps ≤14 px = 544 px, left edge W−558).
Credits left:8 cap 420 reached x=428, so in coarse landscape
below ~986 px wide the action row painted over the summary
(#touch z6, later DOM) and ate its tap. Credits now capped to
`min(420px, max(112px, 100vw−572px−insets))` — right edge
≤W−564, clear at 700/800/844/900/1024/1280 (asserted);
≥1024 px the 420 lane is unchanged; short-landscape 19vw lane
still overrides later. Not screenshot-verified (SwiftShader
invalid); geometry asserted in hud.test (189 PASS).
Residual, not fixed: fine-pointer prompt (bottom:16, centred,
content width) vs credits bottom-right can overlap at ~1024 px
if prompt text is wide — width is content-dependent, unproven;
needs a measured prompt-width bound before touching desktop.

## Tests
- bundle-defer.test: 45 PASS (structural + behavioural, wired
  into npm test via package.json)
- hud.test: 189 PASS; perfCull.test: 55 PASS
- dead-code-gate PASS (208 files); credits-gate PASS;
  regression-guard PASS; dom.test PASS
- vite build + bundle.mjs OK (above); tsc step not re-run
  (lane15 noted 4 pre-existing HEAD errors in untouched files)
- PATCH.diff (7 files: bundle.mjs, index.html, package.json,
  src/world/testLoop.ts, src/ui/hud.test.ts,
  src/world/perfCull.test.ts, tools/bundle-defer.test.mjs)
  git apply --check + apply vs pristine 4c17247 archive: OK,
  tests re-run green in the verify tree.

## Next levers (not taken)
- Chunked init inside start() (buildWorld phases) so loading
  card animates during sync build; needs main.ts phase split.
- Lazy per-GLB payload (Proxy/per-GLB blocks) to skip the
  30–96 ms JSON.parse if a boot profile shows it matters.
- base85 GLB encoding ≈ −273 KB vs base64; custom decode risk,
  budget headroom is 5,471 KiB — not worth it now.
- Panel audit re-run is the real DCL proof; headless/vm numbers
  here are proxies. Integrator: bundle, install verbatim, audit.
