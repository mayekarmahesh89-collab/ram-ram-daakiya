# Drive82 lane05 — perf census / draw reduction (2026-12-23 23:12 GMT)

Gate0 UNPASSED until Ratin drives real Chrome; nothing here is FPS/feel
evidence. No panel/GitHub/label. Integrator tree read-only, no repo code
executed (own GLB/manifest data parsing only); no execution-risk flag
fired in this lane. Base NOT frozen (lane18 owns freeze facts): tree as
read 23:04–23:12 GMT, package.json mtime 22:18, assets.ts 22:18,
testLoop.ts 22:13, main.ts 22:26 — re-run census at freeze.

## Worst first

1. **Law bust is ~2×, and shadows-ON makes it worse, not marginal.**
   Law ≤150 draws / ≤350k tris main+shadow. Last measured frame
   (Drive75 bundle, tester manifest, patches aa-off/shadow512/**shadow-off**):
   tacoma-seeded-front **246 draws / 315,639 tris**, hud-spawn-mounted
   211/293,588, tacoma-lights 182, hero-jump 165, sedan 164 — 5/9 >150
   draws with no shadow pass at all. Modelled shadows-ON (world shadow
   18 draws/61,516 tris at spawn per Drive78 census + fleet casters
   inside the 44 m half-extent shadow frustum, frustum-dependent):
   tacoma-front **~281–316 draws / ~406–476k tris**, hud-spawn
   ~246–281 / ~384–454k. Both caps bust; tris headroom is gone once
   shadows are on. Modelled range, not a measurement — shadows-ON
   re-shoot of these poses at low load is owed (tester/integrator).
2. **The census residual is fiction since the fleet seeded.** perfCull
   adds a Drive59 residual of 54 draws/67,876 tris for ALL non-world
   (hero/vehicles/NPCs/animals/FX). One-of-each seeded fleet (13 types,
   PARKED_SEED) at near tier alone models **131 main draws / 171,452
   tris**; at spawn 9 seeded vehicles sit <55 m (near tier, full
   detail): **101 main draws / 117,538 tris upper bound** before world
   (64 main draws at spawn198, Drive78), hero (7 prims), NPCs (~1 each
   post-merge), animals (5), birds (7), dakghar (13), traffic duplicates
   and the player's own gaadi. That, not world geometry, is the 246.
   Any "136 draws at spawn, inside law" quote (Drive78 estimate) must
   stop being used: it is world + stale residual.
3. **No gate could catch this.** `tools/perf-census.mjs` (41 poses,
   main+shadow split, top/shadowTop attribution — method is sound) is
   world-only, not in the 165-cmd chain, and imports `esbuild`, which
   is not in devDependencies (typescript+vite only); it resolves today
   only via vite's hoisted transitive (@esbuild 0.25.12 in lock,
   node_modules present). `perfCull.test.ts` asserts analytic constants
   incl. the stale residual. Code caps in vram.ts (130/300k) are
   stricter than the law (150/350k) and already bust on estimates —
   integrator/Ratin should name which cap governs; this lane used law.
4. **New kept vehicles are draw-cheap, tri-expensive.** bus/thar/ptruck/
   rpickup: **5 draws each** (single Material_0 atlas, merge-excluded
   as mapped) but **19,022–19,482 tris each**, body prim alone
   13,628–17,528. Two near spawn (thar 38 m, rpickup 43 m) = 38.5k tris
   main + ~same again in shadow. Far proxy (>70 m) already collapses
   each to 1 mapped group, decimated. Source decimation to ~8k would
   save ~11k tris/vehicle/pass but is a visual change — picture-first,
   not done here. >10-draw rule: none of the four trips it; the
   >10-draw vehicles are pickup (~20 runtime, 30 raw), sedan 19,
   lorry 19, bike 13, tractor 12, cycle ~10.
5. **Raw GLB table misleads without runtime merges.** All-21-once raw:
   293 draws / 208,613 tris / 10,620,804 B. NPC postman/dadi/woman are
   49/37/34 raw prims but mergeSkinned → 1 draw each (farmer/shopkeeper
   already 2 raw); pickup 30 raw → ~20 (lamp merge −6, rim merge −4);
   cycle 14 → ~10; sedan/lorry/bike raw = runtime (19/19/13,
   DIGIBOY_BUDGET). Houses instanced (house-a 4 prims/set); dakghar
   13 draws, cull:'never', at spawn — a real, mergeable cost.
   Full table: `glb-census.json` (own parser, rerunnable).

## Attribution (spawn / tacoma-front, modelled upper bounds)

Near fleet at spawn cam (−16.2,54): cycle 3.3 m/10, scooter 11.3/4,
pickup 13.5/~20, bike 17.6/13, lorry 23.1/19, auto 28.4/6, sedan
37.0/19, thar 38.4/5, rpickup 43.1/5 = 101 draws/117.5k tris;
tractor/truck/ptruck/bus are proxy-tier (>70 m, ~1–3 draws each).
Tacoma cam: 8 near = 96 draws/98.5k tris. Frustum culling cuts some
of this per heading; traffic (sedan/bike/tractor/lorry duplicates)
and player gaadi add back. Detail tiers engage too late to help the
spawn cluster: farDetail >55 m, detail+proxy >70 m, whole-cull
>170 m — everything seeded near spawn pays full price in the first
frame Ratin sees. Shadow casters: detail/farDetail already no-cast;
core prims all cast (sedan/lorry ~8 shadow draws each, pickup ~10,
single-atlas 5 each).

## PATCH.diff — safe ratchet gate (apply-checked, not applied)

`tools/perf-gate.mjs` + `tools/perf-gate.test.mjs` + package.json
chain append (165→167 cmds; integrator hand-merges package.json per
SUCCESSOR §5, apply with `--exclude=rebuild/package.json` then append
the two commands once). Dependency-free (node:fs only): per-GLB
draw/tri ceilings = today's measured raw values, uncensused/missing
GLB fails, fleet near model pinned at 131, law bust printed every
run. It ratchets — it does **not** pass the law, and says so. Lower
ceilings in the commit that lands a measured reduction; never raise
silently. Verified in scratch: gate PASS (ratchet) rc0 on current
assets, self-test PASS (21/21, fleet pin, uncensused/missing fail),
`git apply --check` clean against integrator rebuild tree.
No merge/LOD runtime patch shipped: every candidate below changes
what Ratin sees at 25–55 m and cannot be verified headless-under-load
by this lane; shipping it unverified repeats the claimed-vs-seen
failure. Specs with modelled deltas instead:

## Draw-reduction spec (ranked, for integrator + Ratin A/B shots)

1. **Parked-only earlier proxy** (biggest safe lever): proxy tier
   70 m → 35 m for parked instances only (wheels/doors static anyway;
   player/traffic keep 70 m so spin/steer never freeze visibly).
   Spawn model: sedan/thar/rpickup swap to proxy ≈ **−25 main draws,
   −15 shadow draws, −30–45k tris/pass** (decimated). Needs
   vehicleMesh to know parked-vs-traffic (main.ts:1014 caller) +
   perfCull pin updates (55/70 constants are test-pinned — explicit
   accept) + before/after shots at 35–55 m for Ratin.
2. **Parked detail/farDetail earlier**: farDetail 55→30 m, detail
   70→40 m, parked only. Pickup/sedan/lorry/bike detail prims are
   lamps/glass/mirrors/rims — sub-pixel parked at 40 m, but lamp
   state on a parked gaadi Ratin walks to must pop back by 40 m.
3. **Dakghar merge**: 13 flat-material prims → mergeSameMaterial-style
   bands ≈ 4–5 draws (**−8 main, −8 shadow** at spawn, cull never).
   Static building, no moving parts; verify sign/notice-board prims
   (textured?) keep their draws and look.
4. **Static-prim merge for sedan/lorry/bike**: mergeSameMaterial is
   same-parent only; static_* prims across static parents could band
   together (doors/steer excluded). Modelled −3–5 draws each near.
5. **Single-atlas tri decimation** (bus/thar/ptruck/rpickup body
   13.6–17.5k → ~8k): −11k tris/vehicle/pass near; picture-first
   visual QA, licence-safe re-export. Draws unchanged.
6. World tris (props-core-mid 39,756 main+shadow, trees-leafCards
   20,024 at spawn, Drive78) only after fleet: splitting props-core
   was already tried and rejected (+5 draws).

## Census method / gate at freeze (integrator, in order)

1. Declare esbuild as devDep matching lock (0.25.12) or replace the
   census bundling — do not rely on hoisting. Add perf-census to
   chain or run it as a named freeze step with output committed.
2. Replace residualD59 with a measured residual: renderer.info
   draws/tris shadows-ON at tacoma-front, hud-spawn, sedan poses
   (tester, low load) minus world census at matched poses; or extend
   census entry to instantiate fleet/NPC/hero. Until then every
   full-frame number is labelled modelled.
3. Pass bar: **every** pose ≤150/≤350k main+shadow, worst pose named
   with top/shadowTop contributors; >10-draw vehicle = merge/proxy
   work, per SUCCESSOR §3.5. Ratchet gate (this patch) stays until
   the law passes, then ceilings become law-derived.

## Files
PLAN.md, glb-census.py/.json, attribution.py/.txt, perf-gate.mjs,
perf-gate.test.mjs, PATCH.diff (3 files, apply-check clean), REPORT.md.
Unverified: shadows-ON frame counts (modelled), proxy decimated tri
counts, pickup/cycle runtime draws (comment-derived ~20/~10),
real-Chrome FPS (Gate0, Ratin's drive).
