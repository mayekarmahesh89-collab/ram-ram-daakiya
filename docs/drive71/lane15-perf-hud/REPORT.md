# Drive71 lane15-perf-hud — deferred init + bund AABB cull + credits lane

Scratch only; shared repo/panel never edited (base status clean
throughout). Base 3063467 (Drive70). Gate0 UNPASSED; SwiftShader
FPS invalid — no FPS claimed. Opus 5.5 NOT run.

## 1. Init yield: DOMContentLoaded no longer waits for init (bundle.mjs)

Panel bundle is 5,930,923 B. Before: the inline classic script
assigned the ~4.4MB GLB base64 map and ran main.ts top-level
world build synchronously at parse time, so DCL could not fire
until init finished — panel audit 15s DCL timeout on slow CPUs.
Now the script only registers a starter: GLB map + game IIFE sit
inside `start()` (once-guarded), scheduled on DOMContentLoaded
plus a paint yield (double rAF, 120ms timeout race so a hidden/
throttled tab still boots); `readyState!=='loading'` branch
covers hosts injecting after DCL. Static loading card paints
before init blocks the thread. Semantics preserved: classic
script (no module/eval/blob), strict IIFE, undefined `this`,
zero-fetch guard first, GLB map assigned before game reads it.
Bundler self-asserts the wrapper in output.

Measured (built panel.html, Node vm + stub DOM): inline scripts
2,362 / 750 / 5,902,737 B; deferred script compile ~419ms,
guard+starter top-level exec ~397ms (parse-dominated; execution
itself trivial); DCL listener registered, `__GLB_B64` unset
pre-DCL; after firing DCL + timers, 17 GLBs assigned and game
init attempted (stopped only by stub DOM). Honest bound: the
5.9MB script still *parses* before DCL (~0.4s here) — what moved
past DCL is GLB assignment + all init execution. Dev/vite module
path unchanged (module defer still waits for main.ts execution);
panel is the audited surface.

## 2. Perf: AABB frustum test for distance-culled meshes (testLoop.ts)

Census (tools/perf-census.mjs, 41 poses, world main+shadow).
Distance-culled meshes (bunds/tracks/banks/interiors, none cast)
were submitted whenever their bounding *sphere* touched the
frustum; bund spheres are field-sized (r=hypot(w,d)/2+2), so at
bridge-e-h270 a whole 13,864-tri field submitted with its AABB
wholly off-screen. Now `visible = distOn && AABB∩frustum`
(caster guard mirrors Drive68 AABB registry); hysteresis state
moved to `dc.on` — reading it back from `mesh.visible` would
corrupt near/far thresholds once visible carries the frustum
result. AABB test is conservative: no pixel can change.

| pose | before draws/tris | after draws/tris |
|---|---|---|
| spawn198 | 82 / 231,034 | 82 / 231,034 |
| worst-tris (bridge-e-h270) | 82 / 252,524 | **81 / 238,660** |
| worst-draws (spawn-h180) | 85 / 235,275 | 85 / 235,275 |
| mean (41) | 68.5 / 195,612 | **68.3 / 194,982** |

5 poses improve, 0 worsen; resident unchanged 111 / 462,102.
Full-frame estimate (world + D59 residual 54 / 67,876):
worst-tris 135 draws / 306,536 tris; worst-draws 139 draws.
Law ≤150 / ≤350k: PASS, margin ≥11 draws / 43k tris.

Rejected lever, measured: shadow-only static casters
(props-core-mid 19,878 tris submitted to main pass at poses
where its AABB is off-camera but in the shadow box) cannot be
layer-split — three r170 WebGLShadowMap tests object layers
against the *main* camera, so a shadow-only layer would vanish
from the shadow pass too. Leaf-card shadow (10,012 tris at
spawn) left alone: canopy shadow would disappear entirely.

## 3. HUD occlusion: coarse-landscape credits under thumb clusters (index.html)

Tall coarse landscape: credits summary bottom:86, but steer top
is 14+76=90 and pedal row top 14+80=94; #touch (z6, later in
DOM) painted over the summary's bottom 4–8px and ate that strip
of its tap target. Now bottom:96, aligning with the Drive49
short-landscape lane. Portrait/short lanes untouched. Not
screenshot-verified (SwiftShader invalid); geometry asserted
in hud.test. BUILD_LABEL untouched (integrator bumps to
Drive71+walkfix in hud.ts, one line, per Drive70 guard).

## Tests

- bundle-defer.test (new, wired into npm test): 8 PASS
- hud.test: 179 PASS (173 + 6 credits-lane checks)
- perfCull.test: 55 PASS (51 + 4 AABB-wiring checks)
- dead-code-gate PASS (208 files); regression-guard PASS;
  credits-gate PASS; dom.test PASS
- vite build + bundle.mjs: OK, 5,930,923 B, budget OK
- `npm run build` tsc step fails on 4 pre-existing errors at
  HEAD in untouched files (drive70Speed.test node:fs/process,
  drive70TapPedal.test anchor, horseRide.test horseBodyBob) —
  none in this lane's files; integrator may want those fixed.
- PATCH.diff `git apply --check` vs pristine 3063467 archive: OK
- Files: bundle.mjs, index.html, package.json,
  src/world/testLoop.ts, src/ui/hud.test.ts,
  src/world/perfCull.test.ts, tools/bundle-defer.test.mjs (7)

## Next levers (not taken)

- Chunked init yield inside start() (buildWorld phases) so the
  loading card can animate / progress during the seconds-long
  sync build; needs main.ts phase split.
- Instanced pools (leafCards/crops/trees) submit shadow-keep
  instances to the main pass too — splitting main/shadow counts
  needs a second InstancedMesh sharing buffers.
- ground-outer 12-chunk merge still trades +tris for −draws;
  tris margin is now the larger one, re-evaluate if draws bind.
