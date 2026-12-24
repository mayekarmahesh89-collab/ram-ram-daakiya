# Drive84 lane05 — perf finish (2026-12-23 ~23:42 GMT)

Gate0 UNPASSED until Ratin drives real Chrome; nothing here is FPS/feel
evidence. No panel/GitHub/label/downloads. Base aecf6a8 (Drive83 freeze
snapshot; patches vs aecf6a8 re-check at freeze, drive84 SUCCESSOR §2).

## Worst first

1. **Execution stopped by flag; PATCH not produced/executed this lane.**
   An execution-risk check fired on tool output from the Drive83 lane05
   repo tree. Per SUCCESSOR flag rule I stopped executing that content:
   no clone/checkout/apply/build/test/import, no git inside it, nothing
   copied out of it. Plain-read only (perfCull.ts/.test.ts, census logs,
   PLANs, drive82 REPORT). So: no PATCH.diff, no scratch commit, no
   targeted-test run from this lane. What exists for the integrator,
   post-clearance, is in §Patch below: the Drive82 ratchet-gate patch
   (already apply-clean vs aecf6a8 per Drive83 lane05, `--directory=rebuild`
   PASS — carried fact, not re-run here) plus the exact perfCull constant
   addition specified in PATCH-SPEC.md (new text, authored here, unapplied,
   untested). Parent/Ratin plain-words clearance for that specific content
   is the unblock; do not route around it.
2. **Computed full frame busts both caps by ~1.6–1.9× draws.** Drive83
   lane05 census (world = analytic submission census, main+shadow;
   fleet/buildings/hero = GLB prim data + code rules; NOT a booted
   renderer.info frame; excl. traffic/NPC/animals/birds/FX):
   - spawn198: **230 draws / 425,832 tris** (world 82/231,610 + fleet
     main 53/96,155 + fleet shadow 52/60,912 + dakghar-delta 23/9,316 +
     houses 6/10,935 + hero 14/16,904)
   - spawn-h180: **249 / 448,043** (world 85/235,851)
   - dakghar-h180: 237 / 446,620; bridge-e-h270: 129 / 397,680;
     spawn-h0: 160 / 271,569
   Law 150/350k and vram.ts code cap 130/300k both bust at every spawn
   heading except h0 tris. Cap conflict still unresolved — integrator/
   Ratin name the governing cap; this lane reports against both. Even
   world+buildings+hero alone = 125 draws at spawn198, before any vehicle.
3. **The perfCull residual constant is fiction and its tests pass on it.**
   perfCull.ts (plain-read at base) still carries `residualD59`
   54 draws/67,876 tris for ALL non-world, and WORLD_CENSUS_D78L16
   spawn estimate 136/298,910 "inside law" is world + that residual.
   Drive83 computed non-world at spawn198 = 230−82 = **148 draws /
   194,222 tris**; at h180 = 164 / 212,192. The residual understates
   draws by ~2.7×. Any "136 at spawn, inside law" quote must stop.
   Fix specified in PATCH-SPEC.md: add WORLD_CENSUS_D83L05 +
   computed-frame constants, assert the bust against both caps, mark
   residualD59 superseded (keep D68/D78 blocks as delivery evidence).
4. **No booted census, no A/B shots — gated, not skipped silently.**
   Newest bundle is drive75 (stale, pre-freeze), panel Drive70
   load-unconfirmed, and load1 was 4.40 at lane start (capture gate
   load1<2). Booted renderer.info census shadows-ON remains owed at
   freeze/bundle, poses: spawn198, spawn-h180, dakghar-h180,
   bridge-e-h270, tacoma-front, sedan; main+shadow split, top
   contributors named. Until then every full-frame number above is
   labelled computed, never measured.
5. **Shadow pass is a first-class cost, not a footnote.** World shadow
   at spawn198: 18 draws/61,516 tris; fleet shadow: 52 draws/60,912
   tris (core prims of every seeded vehicle within the 44 m shadow
   half-extent, frustum-independent). Fleet shadow alone is 35% of the
   law draw budget. Any reduction plan that only cuts main-pass draws
   misses half the fleet cost.

## Census (carried from Drive83 lane05, arithmetic re-checked from logs)

World resident 111 draws/462,678 tris. Worst world poses: draws
spawn-h180 85/235,851; tris bridge-e-h270 81/239,236. Spawn198 world
82/231,610 (main 64/170,094, shadow 18/61,516). Top spawn contributors:
props-core-mid 19,878×2 passes, props-core-s 13,420, crops-plants-sarson
12,066, crops-bunds-furrows-5 11,552, trees-leafCards 10,012×2.
Full 41-pose table: drive83/lane05-perf/census-world.log; computed-frame
derivation + exclusions: census-full.log/.py (proxy-tier tris = core
upper bound; pickup/cycle near draws = runtime merge table ~20/~10;
house placeholder boxes ≤6 draws not subtracted).

## Reduction spec (ranked; visual changes need Ratin A/B shots)

1. **Parked-only earlier proxy 70→35 m** (player/traffic keep 70 m).
   Drive82 model at spawn: ≈ −25 main draws, −15 shadow, −30–45k
   tris/pass. Needs parked-vs-traffic flag at vehicleMesh call site +
   perfCull tier-pin accept (55/70 constants are test-pinned).
2. **Parked shadow-cast cutoff**: parked core prims beyond ~35 m from
   hero stop casting (shadow box half-extent is 44 m; a parked gaadi's
   shadow at 35–44 m is edge-of-box). Modelled from census-full rows:
   sedan/lorry/bike/auto shadow draws at spawn = 8+8+6+4 = 26 of the
   52 fleet shadow draws sit at 22–40 m — upper bound saving if cutoff
   were 20 m; at 35 m only sedan (39.8 m, 8 draws/10,068 tris) drops.
   Spec only: shadow pop on approach must be shot A/B for Ratin.
3. **Parked detail/farDetail earlier**: farDetail 55→30 m, detail
   70→40 m, parked only (lamps/glass/mirrors sub-pixel parked at 40 m;
   must pop back before Ratin reaches the gaadi).
4. **Dakghar merge**: 13 prims, cull-never, at spawn; Drive83 found the
   naive merge spec wrong (atlas needed) — do not ship the Drive82
   13→4–5 estimate without the atlas work. Sedan static merge ≈ 0
   (Drive83). Both parked until someone does the atlas/band analysis.
5. **Single-atlas tri decimation** bus/thar/ptruck/rpickup body
   13.6–17.5k → ~8k tris: −11k tris/vehicle/pass near, draws unchanged,
   picture-first.
A/B shot list when bundle+load allow: spawn198 and spawn-h180,
before/after each of 1–3, worst-first, shadows ON, same poses as census.

## Patch (post-clearance, integrator)

- Ratchet gate: drive82/lane05-perf/PATCH.diff (perf-gate + self-test +
  package.json chain append; hand-merge package.json once, apply with
  package.json excluded then append the two commands). Drive83 lane05
  verified apply-clean vs aecf6a8 and gate PASS in its scratch — carried
  fact; re-verify at freeze, do not take this lane's word.
- perfCull constant: PATCH-SPEC.md in this dir — exact new constant
  block + test assertions, authored fresh here, **unapplied/untested**
  due to the flag. Apply vs aecf6a8, run perfCull targeted test only.
- No runtime LOD/proxy/shadow change in either patch: all are visual at
  25–55 m and need Ratin's A/B verdict first.

## Unverified
Booted renderer.info counts (computed only), proxy decimated tris,
pickup/cycle runtime draws, perfCull spec compile/test (flag), ratchet
gate re-run (flag; Drive83 result carried), real-Chrome FPS (Gate0).
Files: PLAN.md, REPORT.md, PATCH-SPEC.md. No PATCH.diff — see worst #1.
