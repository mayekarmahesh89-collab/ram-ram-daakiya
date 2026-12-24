# Drive85 lane PERF — census shadows-ON, fleet134/law150, cap options
2026-12-24 ~00:20 GMT. Gate0 UNPASSED until Ratin drives real Chrome;
nothing here is FPS/feel evidence. No panel/GitHub/label/downloads.
Base Drive84 HEAD 75b2835, bundle panel-drive84.html 9,684,606B
sha cb5d001f...affd, NOT panel-installed (drive85 SUCCESSOR).

## Worst first

1. **Booted census still NOT done — flag stopped execution this lane.**
   An execution-risk check fired on my first listing of the repo tree.
   I did not run/clone/apply/build/test/import anything from it, no git
   inside it, nothing copied out; plain-read only. So no booted
   renderer.info frame from panel-drive84.html, no PATCH.diff, no test
   run. Census below is COMPUTED: Drive83 lane05 analytic main+shadow
   (shadows ON) + Drive84 delta priced from plain-read code/reports.
   Parent/Ratin plain-words clearance for that specific content, or a
   tester lane already cleared, is the unblock for the booted census
   spec in §5. Do not route around the flag.
2. **Law 150/350k whole-frame is structurally bust at spawn, not close.**
   Computed Drive84 spawn198 ≈ **231–232 draws / ~425.8k tris**
   (main ~161–162, shadow 70); spawn-h180 ≈ **249–251 / ~448.0k**
   (main 179–181, shadow 70). Excl. traffic/NPC/animals/birds/FX, so a
   real frame is higher. Cut needed to law: spawn198 **−81 draws /
   −75,832 tris**; h180 **−99…−101 draws / −98,043 tris**. World+
   dakghar+houses+hero alone = 125 draws at spawn198 before any
   vehicle — even a zero-draw fleet leaves only 25 draws of law.
3. **fleet134 already eats the law by itself.** FLEET_NEAR_CEILING=134
   (perf-gate.mjs, Drive84: 131+3 cab-glass, accept owed) is the
   one-of-each 13-type near (<55m) MAIN-pass model, ~171,452 tris.
   134 main + its shadow core + world 82 + buildings/hero 43 cannot
   fit 150 main+shadow under any accounting. fleet134 is a ratchet
   ceiling, not a budget that coexists with law150 — say so wherever
   both numbers appear.
4. **perfCull still quotes the fiction.** Plain-read Drive84
   perfCull.ts ends at WORLD_CENSUS_D78L16: spawn estimate
   136/298,910 "inside law" = world 82 + residualD59 54/67,876 for
   ALL non-world. Computed non-world at spawn198 = 148 draws /
   194,222 tris (~2.7× residual draws). The Drive84 lane05
   PATCH-SPEC constant was never applied (integrator applied only
   the perf ratchet gate). Updated spec in PATCH-SPEC.md here.
5. **Shadow pass = 70 of 231 draws at spawn (30%).** World shadow
   18/61,516 + fleet shadow 52/60,912. Fleet shadow alone is 35% of
   the law draw budget. Any cap re-scope to "main only" hides real
   GPU work; any reduction plan cutting only main misses half the
   fleet cost.

## 1. Census (computed, shadows ON, main+shadow)

Drive83 lane05 base (aecf6a8) re-tied from census-full.log rows;
Drive84 delta: cab-glass split conserves tris, +1 main draw each
bus/ptruck/rpickup when visible near/far (glass detail-culled/proxy
behaviour at >70m unverified plain-read — hence ranges); bus door
panel +1 main draw, castShadow=false (drive82CabGlass.test.ts),
only if dressVehicle panel survives proxy tier (unverified).
Bridge/lamps/HUD/hero-vis/human/tints patches: no new-mesh evidence
plain-read, priced 0, named ±unknown. HUD is DOM, not GL draws.

| pose | main draws/tris | shadow draws/tris | total D84 |
|---|---|---|---|
| spawn198 | 160→161–162 / 303,404 | 70 / 122,428 | **231–232 / ~425,832** |
| spawn-h180 | 179→179–181 / 326,811 | 70 / 121,232 | **249–251 / ~448,043** |
| dakghar-h180 | 166→166–168 / 324,996 | 71 / 121,624 | **237–239 / ~446,620** |
| bridge-e-h270 | 117→118–119 / 349,938 | 12 / 47,742 | **130–131 / ~397,680** |
| spawn-h0 | 90 / 153,809 | 70 / 117,760 | **160 / 271,569** |
Spawn198 parts: world 82/231,610 (64+18) + fleet main 53/96,155 +
fleet shadow 52/60,912 + dakghar-delta 23/9,316 + houses 6/10,935 +
hero 14/16,904 = 230/425,832 at D83, +1 rpickup far glass (69.6m)
+0–1 bus door = 231–232. h180: sedan in frame main 69, bus+ptruck
proxy (glass/door +0–2). Bridge: ptruck far 69.3m +1, rpickup proxy
168.6m +0–1; bridge is the only pose inside law draws, still
+47,680 tris over law, hero excluded there (0/0 in census).
Exclusions (real frame higher): traffic, NPCs (merged ~1 main +
1 shadow each), animals, birds, FX/skid/dust, lamp overlays.
GLB raw ceilings (perf-gate): 21 GLBs, 296 draws / 208,613 tris
all-once raw (NPC 34–49 prims pre-merge inflates; runtime merged).

## 2. The three caps, reconciled

- **Law 150/350k** (Master Plan, perf-gate LAW, perfCull lawDraws):
  whole frame main+shadow. Bust everywhere above except bridge draws.
- **Code cap 130/300k** (vram.ts DRAW_CAP/TRI_CAP, assessPerfBudget):
  bust by ~101 draws / ~126k tris at spawn198. Stricter than law,
  already dead as a pass/fail; keep only as named HUD reference or
  retire it when the cap decision lands — two dead caps invite
  quoting whichever is convenient.
- **fleet134**: near-model main-only ratchet. Working as a ratchet
  (gate in chain, ceilings per GLB, uncensused GLB fails). It is
  currently the ONLY perf number actually enforced. Cab-glass +3
  raise is accept-owed, not signed.

## 3. Cap options (decision for Ratin/integrator, not this lane)

A. **Keep law150/350k whole-frame, fund the cut.** Needs −81 draws/
   −76k tris at spawn, −100/−98k at h180. Ranked stack (D82/D84
   modelled, overlaps named): parked-only proxy 70→35m ≈ −25 main
   −15 shadow; parked shadow-cast cutoff ~35m (subset of proxy
   saving at spawn — sedan 39.8m 8 shadow draws is the only >35m
   chunk; do not double-count); parked far/detail earlier
   (55→30, 70→40) few draws at spawn; dakghar atlas merge 23→?
   (naive merge spec was wrong, atlas work first); hero 14→merged
   ?; world props/crops merge programme. Honest sum of modelled
   items ≈ −45…−55 draws → ~180. **Still bust.** A alone needs a
   content-density decision (fewer seeded gaadis near spawn, or
   world/building merge programme), not tweaks. Visual A/B shots
   for Ratin before any proxy/shadow change ships.
B. **Re-scope law to main-pass only 150/350k.** Spawn198 main
   161–162/303k: bust draws by ~11, tris inside; h180 main
   179–181 bust by ~30. Closer, but hides 70 shadow draws/122k
   tris of real GPU cost — shadow pop/cost then has no budget at
   all. Reject as sole cap; usable only paired with a shadow cap
   (e.g. main ≤150 AND shadow ≤70 ratcheted down).
C. **Raise law to fit measured** (e.g. 260/470k). Makes the number
   pass by definition, zero evidence Ratin's Chrome holds FPS
   there (Gate0). Reject until booted census + his FPS verdict.
D. **District/pose-scoped law** (150 driving poses, spawn exception).
   Bridge already 130–131 draws but 397,680 tris — tris bust even
   where draws pass. Scoping draws only would still fail tris.
E. **RECOMMENDED: keep law150/350k named-bust as target + interim
   ratchet ceiling enforced in perf-gate.** Interim ceiling =
   computed worst pose rounded with exclusions named, e.g.
   spawn-h180 ≤251 draws / ≤448,043 tris excl. traffic/NPC/FX,
   fleet134 and per-GLB ceilings unchanged, no silent raises
   (cab-glass +3 needs its accept signed or paid back). Every
   reduction lowers the ceiling in the same commit. Re-decide
   A-vs-C only after §5 booted census + Ratin Chrome FPS. This is
   what the ratchet already does for GLBs; extend it to the frame
   constant in PATCH-SPEC.md so "136 inside law" can never be
   quoted again.

## 4. Reduction order if A/E funded (unchanged from D84, re-priced)
1. Parked proxy 70→35m (player/traffic keep 70) — biggest single
   modelled saving, A/B shots spawn198/h180 shadows ON.
2. Parked shadow cutoff + far/detail earlier — after 1, re-model
   (overlap), shadow-pop A/B.
3. Dakghar atlas merge; hero merge audit (14 draws).
4. Single-atlas tri decimation bus/thar/ptruck/rpickup body
   13.6–17.5k→~8k: tris only, picture-first.
5. World top tris: props-core-mid 19,878×2 passes, props-core-s
   13,420, sarson 12,066, bunds-furrows-5 11,552, leafCards
   10,012×2 — merge/decimate only with worst-first shots.

## 5. Booted census owed (exact spec, post-clearance)
Bundle panel-drive84.html verbatim, load1<2, shadows ON, steady
state after GLB load. Poses: spawn198, spawn-h180, dakghar-h180,
bridge-e-h270, spawn-h0, tacoma-front, sedan-front. Per pose:
renderer.info.render calls/triangles total; shadow cost by
shadows-OFF delta at same pose (info totals merge both passes);
top contributors if harness exposes per-mesh; NPC/traffic/FX
present-or-absent stated per pose. Replace computedFrame in
PATCH-SPEC constant with measured in a follow-up — never edit
computed numbers into "measured" ones.

## Patch
PATCH-SPEC.md in this dir: WORLD_CENSUS_D85PERF constant (D83
computed + D84 delta ranges as named fields) + test assertions,
authored fresh, **unapplied/untested** (flag, worst #1). No
runtime LOD/proxy/shadow change — all visual, need Ratin A/B.
Integrator: apply vs 75b2835 post-clearance, perfCull targeted
test only, then §5 booted census.

## Unverified
Booted renderer.info (computed only), cab-glass/door proxy-tier
draws (±2/pose), bridge/lamps mesh delta, proxy decimated tris,
NPC/traffic/FX frame cost, real-Chrome FPS (Gate0), cap decision.
Files: PLAN.md, REPORT.md, PATCH-SPEC.md. No PATCH.diff — flag.
