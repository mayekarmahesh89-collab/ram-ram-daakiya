# Drive72 lane07 — Drive71 integration prep (plan only, scratch/read-only)

Integrator repo / panel / GitHub NOT edited. Single integrator to execute
after this plan; GitHub agent separate.

## ⛔ Blocker: test-apply NOT done — explicit go-ahead needed

A system execution-risk check flagged the workspace content returned by
the first inventory command and prohibited running git / package-manager
commands inside it, applying patches, or running its tests without asking
first. So this report is **read-only analysis only**: lane REPORT.md /
PATCH.diff text, hunk ranges, and file-hash comparison against the
integrator tree. No `git apply --check`, no scratch test-apply, no
`npm test` was run by this lane. "Applies vs 4c17247" below is inferred
from (a) each lane's own apply-verification on pristine `3063467`, and
(b) which files actually changed between that base and HEAD — it is not
a fresh apply verification. **Parent/Ratin: please confirm go-ahead to
test-apply in a scratch copy and run the trace/targeted suites; that is
step 0 for the integrator.**

## Anchor

- Integrator: `hidden_files/drive35/integrator/repo`, HEAD
  `4c1724724230b4c72d217e90e7baebc208dc3430` (read from `.git/HEAD` +
  reflog tail). Chain: `3063467` Drive70 integrated → `ac19bd4`
  regression-guard BUILD_LABEL single source → `4c17247` "restore lane02
  saddle sync reverted by lane03 patch + tsc fixes".
- All 16 Drive71 lanes were based on `3063467`, scratch-only, repo-root
  `rebuild/...` patch paths (apply from repo root, `-p1`).
- Files changed `3063467 → 4c17247` that any Drive71 lane touches:
  **only `src/main.ts` and `src/world/animals.ts`** (the saddle-sync
  restore). Also changed, untouched by Drive71: `tools/regression-guard.test.mjs`,
  `src/camera/drive70Speed.test.ts`, `src/sim/drive70TapPedal.test.ts`
  (tsc fixes). `package.json` is byte-identical to the 3063467 base.
  → Every lane not touching main.ts/animals.ts should apply to 4c17247
  exactly as it applied to 3063467, modulo inter-lane conflicts below.

## Inventory (16 lanes)

| Lane | Patch files | Content | Vs HEAD 4c17247 | Action |
|---|---|---|---|---|
| 01-evidence | package.json, tools/surface-gate(.test).mjs, tools/material-census(.test).mjs | #64 surface audit + #5 census 17/17 GLBs, 9 seated | Clean (tools only) | **Integrate first. Proven 24.5→25.5/64** (see below) |
| 02-walkrun | heroFootplant.ts/.test, assets.ts | Stop-settle gather step, no freeze/glide | Clean | Integrate; heroFootplant already in chain |
| 03-horse-animals | main.ts, animals.ts, main-glue.test, horseRide.test | Saddle sync wiring + post-step correction | **Mostly already in HEAD** (4c17247 restored it) | **Hand-merge residual only** (below); do NOT apply patch as-is |
| 04-steering-drift | vehicles.ts, steering-loose.test, package.json | rearIntent lift-off hole + looseVillage yaw taper | Clean files, but **PATCH.diff stale** | Use regenerated patch (below) |
| 05-truck-gear | vehicles.ts, truckTapGear.test, drive71TruckGear.test, package.json | Kickdown drop .47→.30, lorry clay tradeoff | Clean (lane verified files unchanged at 4c17247) | Integrate after 04 |
| 06-houses | houseInterior.ts, houseEnter.test | Interior liner corner slits; 14/14 entry + overlap/vanish matrix | Clean | Integrate |
| 07-canal | vehicles.ts, drive71CanalReverse.test, package.json | Double grade feedforward fix + S-brake creep trap | Clean | Integrate after 05 |
| 08-camera | chase.ts, drive71Camera.test, package.json | Doorstep-only clearAt, endpoint-clear cap deferral, arc ease, severe-collapse slide, drag pitch cap | Clean | Integrate with trace fixes; likely fixes shake FAIL |
| 09-speed-audio | main.ts, audio.ts, hud.ts, tyreScratch.ts, drive71SpeedAudio.test, package.json | Speed-audio kind/rev wiring gaps | main.ts hunks @8013/8537 — no overlap with 4c17247 saddle lines | Integrate; offset-only |
| 10-props-suspension | obstacle.ts/.test, props69.test, props71.test, package.json | knockScrub/bulldoze pricing | Clean | Integrate |
| 11-seating | views.ts/.test, entryPath.ts, seatingDrive71.test, package.json | Passenger-side door hand across cab | Clean | Integrate |
| 12-crops-theme | main.ts, animals.ts, cropSway.ts/.test, testLoop.ts | Ambient actor capsule + grass gate | main @18/1432/7037+, animals @2363 — no overlap with saddle restore (@1045/2602/3488 region) | Integrate; offset-only |
| 13-tester | tools/capture-drive43.mjs | #14 capture-kit anchor hardening; frames 8/14, PARTIAL | Clean | Integrate patch; frames still owed, not proven |
| 14-recount | — report only | Recount audit, boundary queue, asset decisions pending Ratin | n/a | No patch; headline unchanged by itself |
| 15-perf-hud | bundle.mjs, index.html, testLoop.ts, hud.test, perfCull.test, bundle-defer.test, package.json | Deferred init, AABB cull, credits lane | Clean | Integrate; BUILD_LABEL untouched (integrator bumps) |
| 16-quests-npc | main.ts, npcGait.ts/.test, main-glue.test | Amro home-return soft-lock + carrier dialogue save | main @63/1543/7333 — no saddle overlap; verified apply-clean on ac19bd4 | Integrate |

## Conflict matrix

Textual (same file + overlapping/adjacent anchor):

1. **`package.json` test chain — 9-way same-line conflict**
   (lanes 01, 04, 05, 07, 08, 09, 10, 11, 15; all edit the one-line
   `"test"` script @6). Sequential apply fails after the first.
   Hand-merge once, keeping **every** insertion, removing none:
   `surface-gate.test.mjs`, `material-census.test.mjs` (01),
   `steering-loose.test.ts` (04 — was unwired pre-Drive71),
   `drive71TruckGear.test.ts` (05), `drive71CanalReverse.test.ts` (07),
   `drive71Camera.test.ts` (08), `drive71SpeedAudio.test.ts` (09),
   `props71.test.ts` (10), `seatingDrive71.test.ts` (11),
   `bundle-defer.test.mjs` (15). Lanes 02/03/06/12/16 need no wiring
   (heroFootplant/horseRide/houseEnter/cropSway/main-glue/npcGait
   already in chain — verified in HEAD package.json).
2. **`src/main-glue.test.ts` @600 — lanes 03 + 16** both append a guard
   block at the same anchor. Hand-merge both blocks; lane03's guard
   regex must be adapted (below).
3. **`src/sim/vehicles.ts` — lanes 04/05/07, no textual overlap**
   (04 regenerated @3785 rearIntent + @4399 looseVillage; 05
   @249/1584/1721/1765; 07 @1244/3687/3732) but **semantic interaction**:
   gear/kickdown × canal grade feedforward × drift/yaw all move trace
   numbers. Run trace + steering-* + truck* + canal* after each.
4. **`src/main.ts` — lanes 03/09/12/16, no mutual overlap**
   (03 @1241–8110 saddle; 09 @8013/8537; 12 @18/1432/7037–7081;
   16 @63/1543/7333). Only 03 collides with HEAD itself.
5. **`src/world/animals.ts` — 03 @1045/2602/3488 vs 12 @2363**: distinct.
6. **`src/world/testLoop.ts` — 12 @1544/2363/3002 vs 15
   @877/988/1093/2308/2538/5029**: distinct.
7. **Gate-vs-lane interaction**: lane01's surface-gate allowlist is
   exact (stale entry fails) and census asserts the GLB table exactly.
   Lanes 09 (tyreScratch), 12 (testLoop/animals), 03 (animals) touch
   allowlisted files — re-run lane01 gates **after** all merges, not
   just after lane01. Dead-code gate file count will move (208→209+)
   as new test files land; expect count-anchor updates, not failures
   to suppress.

## Lane04 stale PATCH.diff — regenerated

`drive71/lane04-steering-drift/PATCH.diff` (14:07, after its 13:52
REPORT) contains **only** the looseVillage yaw-cliff taper + overshoot
test. It does **not** contain the REPORT's headline fix — the
`rearIntent` off-throttle grading `.55 → .55 + .35·smooth01(.5,.9,|steer|)`
— nor the lift-off betaPk sweep test. The lane's `work/rebuild/` tree
contains both fixes; `verify/` (= fresh + stale patch) contains only
the taper, confirming the patch was generated from the wrong tree.

Regenerated combined patch (text diff, `fresh/` → `work/`, 3 files,
both vehicles hunks @3785 + @4399, both test sweeps, package wiring):
`hidden_files/drive72/lane07-drive71/lane04-regenerated-PATCH.diff`.
Not apply-verified (blocker above); integrator should regenerate via
git in scratch or apply this and diff against `work/rebuild/`.

## Lane03 residual hand-merge (vs 4c17247)

HEAD already contains: `horseBodyBob` export, `bodyBob` in rideStep
return, writeMatrices using it, ridePose.bodyBob plumbing, both
riderBob sites passing it, tack-fixed IK target. Lane03's patch would
re-add all of that with different comments → conflicts/duplicate export.
**Take only:**
- `animals.rideBodyBobNow(id)` method (rendered-phase bob), and
- the post-`animals.step()` hero-group dy correction in main.ts
  (clamped ±.15), and
- main-glue guards — but adapt: lane03's regex expects
  `ridePose.bodyBob); // Drive71` ×2; HEAD has the calls without that
  comment (one single-line). Rewrite guard to match HEAD text +
  `rideBodyBobNow`/`hero.group.position.y += dy` presence.
- horseRide.test hunk @774: check against HEAD (export now exists, so
  the crash it guarded is already fixed; keep only if it adds coverage).

## Trace 3 FAILs — real defects, do not relax gates

Identical on pristine 3063467 (lane01/05/07 logs): `706 PASS, 3 FAIL`.
Trace is 3rd in the `npm test` chain, so until these are fixed the
whole chain (incl. lane01's new gates) never runs end-to-end.

1. **Drive17 yaw cliff** — `80: grass 6.5` printed rounded; actual
   6.51% > 6.5 gate (Drive70 loose allowance re-opened it; pre-Drive70
   6.0%). **Fix = lane04 looseVillage taper** (loose increment tapers
   out 54→68 km/h; ≤54 and pucca bit-identical). Already in regenerated
   patch + gated in steering-loose.test. Verify trace line goes green
   with bound unchanged.
2. **Drive19 shake roll** — `openXZ=0.216 rollOpen=0.033 rollWall=0.033`,
   gate `rollWall > .05`. Diagnosis: base `clearAt` blanket 1.6 m
   segment skip blinds clearance to the wall 0.8 m behind the target,
   so the lens sits at full reach beyond/inside the wall box, shake
   clamp never binds, shakeK stays 1, roll never absorbs.
   **Lane08's doorstep-only skip is the intended fix** — verify
   rollWall > .05 after lane08 alone. If it still fails, the secondary
   defect is `shakeK = hypot(sx,sz)/rawXZ`: tangential slide along the
   wall masks the removed toward-component, so roll under-absorbs;
   fix shakeK to track removed toward-component (max constraint
   utilisation), not magnitude ratio. Do not lower the .05 bound.
3. **Drive19 pull-out pop** — `maxOut=18.61 m/s`, gate ≤3.4.
   Diagnosis: `effDist = max(effMin, dist*pullFrac)`; while blocked,
   `effMin = min(pullMin=1.2, allowedNow/cosPitch)` ≈ 0.89; the frame
   the wall vanishes, effMin jumps to 1.2 instantly — a ~0.31 m
   one-frame lens jump (0.31×60 ≈ 18.6 m/s), bypassing the
   pullOutSpeed=3.2 velocity cap on pullFrac. Lane08 does **not** fix
   this (its cap work is pull-in only). **Fix**: rate-limit effDist
   growth to `pullOutSpeed*dt` via a prevEffDist state (reset on
   snap/teleport/align); pull-in/hard-cap path stays instant so
   clearance guarantees are untouched. Add the regression to
   drive71Camera.test.ts; trace bound unchanged.

## Integration order (single integrator, commit per group)

0. **Scratch test-apply all patches vs 4c17247** (needs go-ahead above);
   confirm this report's apply inferences, esp. main.ts lanes 09/12/16.
1. **Lane01** (tools only) + package hand-merge skeleton. Standalone
   gates pass; headline proven 25.5/64 from here (once integrated).
2. **Trace group**: lane04-regenerated + lane08 + pull-out effDist fix.
   Gate: `trace.test.ts` 709/709-ish, 0 FAIL, bounds untouched;
   steering-loose, drive71Camera, chase, drive70Camera green.
3. **Vehicles**: lane05, then lane07; trace + truck/canal suites after each.
4. **Main-touching**: lane16, lane09, lane12, lane03-residual
   (hand-merge main-glue 03+16 here).
5. **Isolated**: lane02, lane06, lane10, lane11, lane13, lane15.
6. **Full `npm test` + tsc + build** (recheck the 4 pre-existing tsc
   errors lanes reported at 3063467 — 4c17247 fixed drive70Speed/
   tapPedal, so recount before attributing any to Drive71), lane01
   gates re-run last, dead-code count anchors updated.
7. Lane14 recount update; bundle + BUILD_LABEL bump + panel install by
   integrator; GitHub by separate agent. Screenshots worst-first owed
   (lane13 frames 09–14 still unshot; Drive70 bundle never shot).

## Headline / honesty

- If lane01 integrates as-is: **built 33/64 (52%), proven headless
  25.5/64 (40%), gates 0/8, Gate0 UNPASSED** — first proven movement
  since Drive62 (#64 +.5, #5 +.5). No other Drive71 lane crosses a
  boundary per lane14; lane13's capture hardening is partial (8/14
  frames), not #14 proven.
- Headless ≠ feel/FPS/sound/touch. Opus 5.5 NOT run. Animal/NPC/horse
  visual ceiling, HUD occlusion, haveli interior, seated-hero and
  run/pickup realism remain as previously recorded; Ratin's real-Chrome
  drive is still the gate.
