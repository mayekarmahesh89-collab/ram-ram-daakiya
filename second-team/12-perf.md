# Specialist 12 — Performance / FPS proof plan + draw calls

Scope: plan + audit only. **No main/index edits made.** Audited
`game/index.html` (identical md5 in repo and ts-spaces copy, 8.4 MB,
`window.__RRD_BUILD="r32-2026-12-17+84b6abd121b8"` — note build string lags
git HEAD r35 `4013123`; stamp must be fixed before any proof run is quoted,
otherwise reports can't be tied to a commit).

## 1. What already exists (don't rebuild it)

The live Batch-1 scene (default route, ~L11281+) already has a serious
harness — the FEEL panel (`?debug=feel`, F9 / `` ` ``, FEEL TEST button):

- **Honest FPS**: uncapped rAF deltas (`frame(ts)`, ~L16380), *not* the
  50 ms-clamped physics dt. 2 s warmup after load excluded, hidden/unloaded
  frames excluded and counted, >1 s deltas excluded and counted.
- **Right statistics**: frame-ms p50/p95/p99/mean/max, FPS p50, **true
  5%/1% lows** (mean fps of slowest 5%/1% of frames — not percentile fps),
  frames >33 ms / >50 ms, refresh-rate estimate (mode of 0.5 ms buckets),
  per-mode split (foot / driving / dialogue), provisional flag <600 samples.
- **Draw calls**: `renderer.info.render.calls` + triangles sampled every
  rendered frame into a window; report carries instantaneous + window
  p50/p95/max, geometries, textures, program count. Gate: window p95 ≤ 220
  (≥60 samples else `null` = unknown).
- **Validity labelling**: GPU renderer string via
  `WEBGL_debug_renderer_info`; SwiftShader/llvmpipe/headless/webdriver ⇒
  "INVALID real FPS" (draws/tris/sim still valid); masked renderer
  (Firefox/Safari) ⇒ "UNVERIFIED". `__feelReport().fpsMeasured` is `null`
  unless `fpsValid` — good, keep that contract everywhere.
- **Export**: Copy report JSON (`rrd-feel-report/2`: build, assets ok n/26,
  device, frame, render, live vehicle, brake, test strip, guided test) +
  `window.__feelReport()`, `__feelDebug.resetFrames()`, `__b1` hooks.
- **Guided live test** already states the gates: true 5% low ≥ 30,
  draws window p95 ≤ 220, fpsValidity = REAL GPU.

Legacy scene (`?scene=legacy`) has its own older FEEL/autorun harness —
**never quote legacy numbers for the live game.**

## 2. Draw-call state (from code + history, not a fresh measurement)

- r31 commit message: "perf draws 190->121" (opening). r30 opening was
  169. The in-code gate note still says "opening baseline ~169, worst vista
  ~216-222 (r18)" — **stale**; the 220 gate is now loose enough to hide a
  regression back to r30 levels. Re-baseline (below), then tighten.
- Why draws fell — keep these, they're the load-bearing optimisations:
  - `mergeStatic()` (~L12812): GLB statics merged by material state
    (colour baked to vertex colours, map repeat baked into UVs),
    ground/road planes merged keeping shared material, tagged props merged.
  - `addInkMerged()`: static ink hulls baked into **one** mesh per root
    (per-prim hulls would add ~70 draws); ink skipped for tiny parts
    (<0.80 m env / <0.35 m vehicle diag) and glass/leaf/wire/wheel/face.
  - Ink LOD: hulls off beyond 30 m (on <34 m hysteresis), checked every
    20 frames (~L16454).
  - Instancing: trees (trunk/canopy/blobs), tufts (900 + near-field),
    bridge deck/rails, static contact blobs = 1 draw, cones, hedges/stones
    (legacy), tyre lugs.
  - No shadow maps (`shadowMap.enabled=false`, contact blobs instead) —
    a whole render pass saved; do not re-enable without a perf budget.
  - `world.matrixAutoUpdate=false`, merged/instanced meshes frozen.
- Known draw/tris risks to watch in proof:
  - Merged statics span the village ⇒ frustum culling can't drop them;
    draws stay flat but **triangles** are always submitted. Watch
    `trianglesWindow.p95`, not just calls.
  - `frustumCulled=false` on village-spanning tufts, drift particles,
    skid mesh — necessary, but they draw in every vista.
  - Transparent overdraw: contact blobs, canal/pond water, glass
    (opacity 0.55), HUD DOM. Fill-rate, not draws, is the likely mobile
    bottleneck at pixelRatio 1.35.
  - Renderer: `antialias:true` always; pixelRatio fixed
    `min(dpr, coarse?1.35:1.75)` — **no adaptive resolution in the live
    scene** (legacy had dynamic PR 0.55–1.2; it was not ported). A weak
    phone gets no relief valve. This is the #1 perf gap.
  - Per-frame CPU: all NPC mixers + loopback mixers update every frame
    (loopbacks only *hidden* >75 m, mixer still runs), canal/pond water,
    camera collision, prompt/speedo/marker DOM, drift FX. Physics is
    120 Hz substeps — at low FPS that's more substeps per frame exactly
    when the device is struggling; check CPU vs GPU bound via frame-ms
    p95 in driving vs dialogue mode split.
  - FEEL panel itself: refreshes 4×/s and re-serialises report JSON every
    2 s while open — proof runs with panel open carry that overhead;
    state it, or capture via `__feelReport()` with panel closed.
  - Sample arrays cap 1800 with `shift()` per frame once full — trivial,
    but the window is only ~30 s @60 fps; longer runs silently become
    "last 30 s". Fine if the protocol says so.

## 3. Proof protocol (the deliverable Ratin can trust)

### 3.1 Rules (non-negotiable)
1. **Real GPU only for FPS.** Report must show `fpsValidity` = REAL GPU
   and a named renderer string. SwiftShader/headless numbers may be
   quoted for draws/tris/programs/memory only, labelled as such.
2. **Build stamp = git commit** being tested (fix `__RRD_BUILD` first).
3. Panel state, viewport, DPR, applied pixelRatio, canvas buffer size
   recorded per run (already in report JSON — paste the whole JSON,
   not a screenshot of one number).
4. ≥600 samples per scenario (10 s @60), target 1800; 3 repeats,
   quote **median run**, worst frame shown, not hidden.
5. Reset window between scenarios (`Reset FPS window` /
   `__feelDebug.resetFrames()`), first 2 s auto-excluded.
6. Thermal honesty on phones: note cold vs after-10-min; a throttled
   run is a result, not a failure to hide.

### 3.2 Scenario matrix (worst-first)
| # | Scenario | Why it's the stress case | Capture |
|---|----------|--------------------------|---------|
| S1 | Opening spawn, slow 360° pan | Baseline draws; compare vs r31's 121 | draws p50/p95/max, tris p95 |
| S2 | Chaupal + Dakghar vista (densest props/NPCs/ink) | Worst static vista; old r18 peak 216–222 | draws p95 = gate candidate |
| S3 | Dialogue two-shot close-up | Ink thickness up, cast detail, typewriter DOM | frame p95, mode=dialogue |
| S4 | Canal bridge crossing on foot + wading | Water shader, rails, reflections/overdraw | frame p95, >33 ms count |
| S5 | Fields/ring-road vista, long sightline | Merged-static tris + tufts + fog far plane 450 | tris p95, draws max |
| S6 | Pickup/truck top speed, main road | Streaming of vistas, camera, physics substeps | 5%/1% lows, mode=driving |
| S7 | Drift (Space) + dust/skid FX, tractor on dirt | Particles, skid mesh, slip physics | worst frame, >50 ms count |
| S8 | Mobile portrait, HUD full stack, touch drive | Fill-rate + DOM at coarse pointer, PR 1.35 | all of the above, coarse=true |
| S9 | Enter/exit transition + vehicle picker spam | Transition anim + IK + possible hitches | worst frame during transition |

### 3.3 Devices (minimum set)
- Ratin's Windows Chrome (his playtest machine — the one that counts).
- One Android phone (coarse pointer path, PR cap 1.35).
- iPhone Safari if available — expect masked renderer ⇒ FPS
  "UNVERIFIED" by design; still record draws/frame-ms as indicative.
- Headless SwiftShader in CI/VM: **draw-call regression only**,
  same camera poses each build, fail if p95 draws rise >10%.

### 3.4 Gates (proposed, to confirm after re-baseline)
- Draws: opening p95 ≤ 140, worst vista (S2/S5) p95 ≤ 190 — i.e.
  tighten 220 once S1/S2 are re-measured on current build; thereafter
  gate = baseline +10%, enforced headless per build.
- FPS (real GPU): p50 ≥ 55 on desktop, true 5% low ≥ 30 everywhere,
  1% low ≥ 24, zero frames >50 ms in S1–S5 (S7/S9 may have ≤2, named).
- Triangles window p95: record baseline S5; gate = baseline +15%.
- Programs/geometries/textures: record; any jump = new material/texture
  leak until explained.
- Assets 26/26 ok in every report (a missing asset invalidates draws).

### 3.5 Evidence pack per release
One folder: `report-<scenario>-<device>.json` × matrix, one FEEL-panel
screenshot per scenario (timestamped), one 10 s screen recording of S6/S7
showing motion + panel, and a 5-line summary table (scenario, draws p95,
tris p95, fps p50/5%low/1%low, validity). Worst scenario first.

## 4. Optimisation backlog (plan only — integrator picks, in this order)

1. **Adaptive pixel ratio** (port legacy logic, with hysteresis):
   drop PR stepwise (×0.8, floor ~0.7 coarse / 0.85 desktop) when
   20-frame avg >28 ms, recover when <13 ms; log changes into report
   (`dynLog` existed in legacy). Biggest mobile win, zero art change.
   Proof: S8 before/after, PR trace in JSON.
2. **Deterministic perf poses for headless regression**: add
   `?perf=<scenario>` hooks (teleport + camera yaw per S1/S2/S5, reset,
   wait, dump `__feelReport()`) so draw regression is caught without a
   human. Legacy `__feelScenario` is the pattern; Batch-1 has none.
3. **NPC/loopback mixer culling**: skip `mixer.update` beyond ~60 m
   (keep root visible logic); measure CPU via mode-split p95.
4. **Antialias conditional**: `antialias: !COARSE` or PR-dependent —
   MSAA at PR 1.35 on tile GPUs is fill-expensive; A/B in S8, judge
   edges in screenshot, not just ms.
5. **Ink LOD tighten on coarse**: 30 m → 22 m coarse-pointer only;
   verify dialogue close-up unaffected (S3 screenshot).
6. **Texture anisotropy**: 8 desktop / 2 coarse already; audit any
   1024+ textures on small props before touching quality.
7. Only if tris p95 still binds: split merged statics into 2–4 spatial
   chunks to restore frustum culling (draws +~10, tris submitted down
   sharply in S5). Measure first — do not pre-optimise.

## 5. What is NOT proven today

- No real-device FPS number exists yet for r31/r32+ (all internal runs
  SwiftShader — draws/tris valid, FPS invalid). Until §3 runs on
  Ratin's Chrome + a phone, every FPS claim is unverified.
- Draw gate 220 is stale-loose; current opening ~121 (r31 commit) has
  not been re-measured across the S1–S9 matrix on the current build.
- Driving feel at speed (S6/S7) has sim-strip numbers only; live
  frame-time under drift/particles is unmeasured.
