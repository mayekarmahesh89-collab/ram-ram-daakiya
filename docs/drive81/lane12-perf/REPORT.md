# Drive81 lane12 — perf / bundle / test-chain audit (2026-12-23 22:41 GMT)

Gate0 UNPASSED until Ratin drives in real Chrome. Headless FPS ≠ real
Chrome feel/FPS/sound. Recount stands: 52% built / 40% proven-conditional
/ 0-8 gates. Audit only: no integrator-tree writes, no code executed from
it (package.json/manifests plain-read + parsed as data by `census.py` in
this dir; filenames walked read-only), no panel/GitHub/label change.
Base recorded: integrator tree `drive79/integrator/repo/rebuild`,
package.json mtime 22:18 UTC, census 22:41:46 UTC — **moving target**
(integrator da179d2c active; src/sim + water.ts + entryPath.test.ts
mtimes 22:40). Re-run `census.py` at integration freeze. Raw: `census.json`.

## Worst first

1. **Draw law already broken on the last measured bundle, and the current
   tree is heavier.** Perf law ≤150 draws / ≤350k tris. Drive75 bundle
   tester manifest (9 frames, shadow-off patch, so these are not even
   main+shadow): draws 69–246, **5/9 frames >150** (tacoma-seeded-front
   246, hud-spawn 211, tacoma-lights 182, hero-jump 165, sedan 164);
   tris 144,594–315,639, 0/9 >350k but only 34k headroom at worst.
   Since then the tree gained bus/thar/rpickup/ptruck GLBs (21 GLBs,
   10,620,804 B raw vs Drive75's 17) plus punch/truck-paint — expect
   draws/tris/bundle/boot all worse, none re-measured. Note recount's
   #11 still cites the older 130-draw cap; either cap fails at 246.
2. **No recorded verification of the combined tree.** No full `npm test`,
   tsc, bundle, panel install or shots for Drive79+bus+kept+Drive80
   G/I/J/P content (recount). `dist/` absent in integrator tree at
   census. 40% proven stays conditional until one uninterrupted
   exit-0 chain exists on the frozen tree.
3. **No perf gate in the test chain.** `perfCull.test.ts` asserts analytic
   constants (Drive68 census: world spawn198 93 draws/224,821 tris,
   worst pose 99/249,445; +~54-draw/67.9k non-world residual ≈147/292.7k
   at spawn — 3 draws of headroom, pre-bus/thar). `tools/perf-census.mjs`
   (the real 41-pose Node census) is **not in the chain** and imports
   `esbuild`, which is not in devDependencies (typescript+vite only) —
   integrator must confirm it even runs in this tree before relying on it.
   Draw regressions land silently; tester manifest is the only frame
   evidence and it is Drive75, shadow-off, SwiftShader.
4. **Boot evidence is load-poisoned.** 128.3s boot, ~60× slow-mo,
   load1 peaked ~21 (tester). Says nothing about real Chrome, but also
   means capture runs during parallel lanes will keep missing frames
   (bridge-drive rank 2). Schedule captures at low load or accept misses.
5. **Chain is serial `&&` with no timeouts** — one hang (trace is cmd #3)
   blocks all 162 later cmds and looks like "still running". Integrator
   must tee output + record rc + wall time; a partial/targeted run must
   never be reported as the full chain.

## Test-chain census (22:41 UTC, package.json mtime 22:18)

- **165 commands = 160 test files + 5 gate/harness cmds**
  (credits-gate, lamp-harness, dead-code-gate, surface-gate,
  material-census). Recount counted 162 at 22:07; +3 since.
- **Duplicates: none. Orphans: none** (160 test files on disk in
  src/tools/scripts, all in chain). **In-chain-but-missing-on-disk: none.**
- Previously-missing entries now present exactly once, at chain tail:
  `drift79.test.ts`, `gtaControls.test.ts`, `punch.test.ts`,
  `drive79Bus.test.ts`, `drive80TruckPaint.test.ts` (preceded by
  haveli2/haveliWiring + drive79 Accel/Bridge/LaneH/Tacoma/Collision/
  Gear1/Rocks/Suspension). So punch/GTA/drift are no longer missing —
  but their presence proves registration only, not a green combined run.
- Order risks: regression-guard (label) is cmd #1 — label is still
  `Drive79+walkfix` in hud.ts + EXPECTED_LABEL; bump both + main.ts
  buildLabel together or cmd #1 fails instantly. Credits/dead-code run
  in both `test` and `build` (duplicated work, harmless). No Drive81
  lane tests exist yet — each landing lane must append its test once
  and re-census (expect 165+N, zero dup/orphan).
- `build` = credits-gate && dead-code-gate && tsc && vite build.
  No separate typecheck script; use `npx tsc --noEmit` explicitly.

## Draw/tri audit plan + numbers to beat

Existing numbers: tester table above (Drive75, shadow-off); perfCull
Drive68 analytic ~147 draws/292.7k tris spawn main+shadow estimate.
Plan for integrator on frozen tree, in order:
1. `node tools/perf-census.mjs perf-census-drive81.json` (fix/confirm
   esbuild first) — 41 poses, main+shadow split, worst pose named.
   Pass bar: world+residual ≤150/≤350k at **every** pose, not spawn only.
2. Re-shoot tester ranks with shadows ON (shipped config) + record
   `draws/tris` per frame; tacoma-front and spawn are the known worst.
   Any frame >150 draws = named regression vs Drive75's 246/211, with
   top-draw contributors (census `top`/`shadowTop` rows) attached.
3. Attribute the +4 GLBs (bus/thar/rpickup/ptruck): per-vehicle draw/tri
   delta; mergeSameMaterial/instancing or LOD if a single vehicle adds
   >10 draws. Animals are small (≤5 draws/≤17.4k tris in manifest) —
   not the problem; vehicles/houses/props are.
4. Only then consider cull-distance changes; perfCull constants and
   their test pins must move together with a fresh census, never by
   projection (the file itself warns projections stayed green while
   margin was eaten).

## Bundle zero-fetch checklist (bundle.mjs, plain-read)

- No `asset-manifest.json` → src-scan authority. At census: **21/21
  public GLBs referenced by literal `assets/<name>.glb`, 0 unreferenced,
  0 missing, 0 dynamic GLB paths** — bundle's loud-fail checks should
  pass on this axis. Re-check after any asset lane lands.
- Budget: hard 11 MiB default. Drive75 bundle was 5,944,404 B (17 GLBs,
  gzip+base64). 21 GLBs/10.62 MB raw now — record breakdown print
  (per-GLB raw/gzip/base64 + JS + shell + headroom); raising
  `--budget-mib` must be explicit in the report, never silent.
- Verify in output HTML: exactly one `__GLB_JSON__` data block, no
  `type="module"`, guard (`__PANEL_BUNDLE__`) before payload before
  `__GAME_CLASSIC_IIFE__`, deferred-past-DCL starter present, shell has
  no `<link>`/external src/href/CSS url() (bundler asserts; grep to
  confirm), three.js MIT footer present, label `Drive81+walkfix` ×1
  and previous label ×0, sha256 + byte size recorded.
- Runtime: load bundle with network blocked/devtools offline; zero
  fetch/XHR/WebSocket attempts, `loadErrors=[]`, heroLoaded true.
  A missing-GLB fallback box = fail, not a pass with a note.

## Integrator verification checklist (exact order)

Run in `hidden_files/drive79/integrator/repo/rebuild` on the frozen tree;
stop at first failure, fix, restart from step 3 (not from the failure):
1. `git -C .. status --short && git -C .. log --oneline -3` — record HEAD/dirty.
2. Bump label Drive79→Drive81+walkfix (hud.ts BUILD_LABEL,
   tools/regression-guard.test.mjs EXPECTED_LABEL, src/main.ts buildLabel).
3. `npx tsc --noEmit; echo rc=$?`
4. `time npm test 2>&1 | tee ../npm-test-drive81.log; echo rc=${PIPESTATUS[0]}`
   — one uninterrupted run; expect 165+N cmds, count PASS lines, name
   any rebase/waiver explicitly (L w27b pin, M peak, I anchors per recount).
5. `node tools/perf-census.mjs ../perf-census-drive81.json` (after
   confirming esbuild resolves) — worst pose vs 150/350k.
6. `npm run build; echo rc=$?` then
   `node bundle.mjs ../panel-drive81.html` — record size/sha256/breakdown.
7. Zero-fetch greps + offline load check (checklist above).
8. Panel install verbatim (byte-identical; sha before/after), load
   status honest (timeout ≠ pass), worst-first screenshots incl.
   bridge-drive + Tacoma lamps + hero walk/jump, headless FPS labelled.
9. GitHub batched push + secret scan + readback; excluded binaries named.
10. Report: HEAD, chain count/rc/wall, census worst pose, bundle
    size/sha, panel sha match, shots, worst flaw first. Gate0 still
    unpassed until Ratin drives in real Chrome.

## Files
- `census.py` (read-only, rerunnable at freeze), `census.json`, this REPORT.
