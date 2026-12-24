# GitHub prep — Drive79 integrator repo + Drive80 outputs

Snapshot 2026-12-23 22:10 UTC. Target: `mayekarmahesh89-collab/ram-ram-daakiya` (public), branch `main`.
Ratin approval on record: push everything bulk, batched, no per-file popups. **This lane did NOT push** — another agent is pushing now from `hidden_files/github-push-20261223/` (19 batches staged, 14 batches confirmed in push-log at snapshot: batch01 + exit-0 through batch14). This report is the follow-up delta after that push lands.

## ⚠️ Moving target — freeze before pushing the delta
- Integrator repo `hidden_files/drive79/integrator/repo` was still being written during this scan (newest file mtime 22:09:39 GMT, files changing minute to minute). Re-run the repo-vs-stage hash diff at integrator freeze; counts below will drift.
- Drive80 spawned ~22:08 GMT mid-scan (SUCCESSOR.md, lanes G/I/J/P, tester, kept-assets, recount) and is also still landing. Same re-diff rule.
- No git/package/script was run inside the repo (execution-risk flag on first listing; plain file reads only), so local HEAD/clean state is **unverified here** — integrator to confirm.

## Inventory — Drive79 integrator repo
- 421 files, 25,437,632 bytes total (excl. `.git`).
- By top dir: `.gitignore/` 1 files/292 B, `README.md/` 1 files/1,175 B, `docs/` 21 files/330,956 B, `err.txt/` 1 files/0 B, `game/` 77 files/12,204,177 B, `gta32/` 2 files/24,843 B, `rebuild/` 291 files/12,594,859 B, `second-team/` 14 files/200,446 B, `tools/` 13 files/80,884 B.
- Text (UTF-8): 332 files / 17,128,777 B — but that includes generated/vendor `game/index.html` (9,744,400 B) + `game/assets/three.min.js` (865,452 B). Pushable source text excl. those two: 330 files / 6,518,925 B.
- Binary/non-UTF-8: 89 files / 8,308,855 B (70 .webp, 18 .glb, 1 .png) — full list in Appendix A.

## What the in-flight push already covers (do not re-push)
- Stage `github-push-20261223/stage`: 459 UTF-8 files / 14,020,460 B in 19 batches (~620–900 KB each; bundle parts one per batch). Contents: Drive75 repo text, docs/drive72–79 lane PLAN/PATCH/REPORT, asset process scripts, `docs/GITHUB-PUSH-2026-12-23.md`, `releases/drive75-bundle-parts/` (panel-drive75.html 5,944,404 B split into 10 parts ≤700,000 B + README with sha256/reconstruct).
- Its manifest excluded 91 files / 18,918,707 B: the 89 binaries above + `game/index.html` + `game/assets/three.min.js`.

## Delta that still needs pushing after the in-flight push
Repo-vs-stage hash diff at snapshot: **22 new text files** (133,580 B, Appendix B) + **48 differing files** (2,947,554 B repo-side, Appendix C) = 70 files.
- **CREDITS trap:** `rebuild/public/CREDITS.md` differs because the *stage* copy is newer (Mint CC0 truck/pickup credit overlay; repo copy lacks those 7 lines, adds none). Do NOT push the repo copy over it — merge the credit into the integrator repo first, then push.
- So the follow-up push is **69 files / 3,073,717 B** (delta minus CREDITS), grouped below. This is the Drive78+79 integration landing in source (new drive78/79 tests, gtaControls, haveli2, vehicles/main/assets/hud/audio/theme changes…).
- Also not in stage, from Drive79 lanes: `laneC-shots/` + `laneQ-tester/` capture scripts/manifests/logs (text, ~330 KB) and 1 frame (png/jpg, binary-excluded). Push text under `docs/drive79/laneC-shots/` + `docs/drive79/laneQ-tester/` if 'everything' is literal; logs optional.
- Snapshot push cannot delete: files deleted locally since earlier pushes remain on GitHub. No deletion list was produced (needs git, not run here).

### Proposed follow-up batches (≤900 KB each, proven size from in-flight push)
- Batch F1: 3 files / 899,874 B — `rebuild/src/main.ts`, `rebuild/src/sim/trace.test.ts`, `rebuild/tools/lamp-harness.mjs`
- Batch F2: 3 files / 898,627 B — `rebuild/src/sim/vehicles.ts`, `rebuild/src/world/animals.ts`, `rebuild/src/world/testLoop.ts`
- Batch F3: 17 files / 899,897 B — `rebuild/index.html`, `rebuild/src/camera/chase.ts`, `rebuild/src/sim/obstacle.test.ts`, `rebuild/src/sim/obstacle.ts`, `rebuild/src/sim/suspension.ts`, `rebuild/src/sim/truckTorque.test.ts`, `rebuild/src/ui/audio.ts`, `rebuild/src/ui/hud.test.ts`, `rebuild/src/ui/tyreScratch.ts`, `rebuild/src/world/assets.ts`, `rebuild/src/world/carryPose.ts`, `rebuild/src/world/heroActions.ts`, `rebuild/src/world/heroGait.test.ts`, `rebuild/src/world/heroGait.ts`, `rebuild/src/world/horseRide.test.ts`, `rebuild/src/world/horseRide.ts`, `rebuild/src/world/personAnim.test.ts`
- Batch F4: 46 files / 375,319 B — `rebuild/package.json`, `rebuild/src/camera/drive78Camera.test.ts`, `rebuild/src/camera/views.ts`, `rebuild/src/sim/brakeFadeGears.test.ts`, `rebuild/src/sim/drift79.test.ts`, `rebuild/src/sim/drive68Truck.test.ts`, `rebuild/src/sim/drive69Speed.test.ts`, `rebuild/src/sim/drive69Truck.test.ts`, `rebuild/src/sim/drive70TapPedal.test.ts`, `rebuild/src/sim/drive71CanalReverse.test.ts`, `rebuild/src/sim/drive72Porch.test.ts`, `rebuild/src/sim/drive72Speed.test.ts`, `rebuild/src/sim/drive78BikeTurnIn.test.ts`, `rebuild/src/sim/drive78PorchEnvelope.test.ts`, `rebuild/src/sim/drive78Steering.test.ts`, `rebuild/src/sim/drive79Accel.test.ts`, `rebuild/src/sim/drive79Collision.test.ts`, `rebuild/src/sim/drive79Gear1.test.ts`, `rebuild/src/sim/drive79Rocks.test.ts`, `rebuild/src/sim/drive79Suspension.test.ts`, `rebuild/src/sim/props70.test.ts`, `rebuild/src/sim/props71.test.ts`, `rebuild/src/sim/rockBump.test.ts`, `rebuild/src/sim/rockBump.ts`, `rebuild/src/sim/truckThrill.test.ts`, `rebuild/src/ui/drive78TyreEngineAudio.test.ts`, `rebuild/src/ui/exhaustProfiles.ts`, `rebuild/src/ui/gtaControls.test.ts`, `rebuild/src/ui/gtaControls.ts`, `rebuild/src/ui/hud.ts`, `rebuild/src/ui/trafficAudio.ts`, `rebuild/src/world/drive75Seed.test.ts`, `rebuild/src/world/drive78CarrySeated.test.ts`, `rebuild/src/world/drive78Lane11.test.ts`, `rebuild/src/world/drive79Bridge.test.ts`, `rebuild/src/world/drive79LaneH.test.ts`, `rebuild/src/world/drive79Tacoma.test.ts`, `rebuild/src/world/haveli2.test.ts`, `rebuild/src/world/haveli2.ts`, `rebuild/src/world/haveliWiring.test.ts`, `rebuild/src/world/heroActions.test.ts`, `rebuild/src/world/perfCull.test.ts`, `rebuild/src/world/perfCull.ts`, `rebuild/src/world/theme.test.ts`, `rebuild/src/world/theme.ts`, `rebuild/tools/regression-guard.test.mjs`

Connector ceiling per snapshot is 2,000 files / 16 MiB UTF-8, so this delta *could* go as one snapshot; ~900 KB batches are the proven approval-payload size and keep each approval meaningful. Either way: batched, no per-file popups, per Ratin.

## Secret scan (text files, values never printed)
- Patterns: GitHub/OpenAI/AWS tokens, private-key headers, Bearer tokens, assigned api_key/secret/password/token, credentialed URLs, `.env` files, emails.
- Integrator repo: 332 text files scanned — **clean** except 1 email-pattern hit in `game/index.html` line 9947 (generated bundle, excluded from push anyway). No tokens/keys/passwords/.env.
- In-flight stage: 459 files — clean except 5 email-pattern hits in `docs/assets/mint-truck-rusty/process.py` (lines 66/133/161) and `docs/assets/haryana-bus/process.py` (70/76), already in batch01. Pusher: eyeball those lines; if a personal email, it is now on the public repo and needs a follow-up scrub commit (history rewrite is a separate decision for Ratin).
- Drive79 lane text (333 files): clean, zero hits. Drive80 non-repo text (20 files at snapshot): clean except 3 email-pattern hits in `kept-assets/glb_inspect.py:17` and `kept-assets/evidence/mint-truck-page.html` — recommend excluding that captured third-party page from the push entirely.

## Binaries excluded by connector limits
Snapshot push is UTF-8-text-only: no binaries, deletions, history, modes or symlinks. Excluded from the integrator repo (Appendix A):
- `game/assets/approved` — 70 files / 1,532,346 B
- `game/assets/models3d` — 1 files / 24,228 B
- `rebuild/public` — 17 files / 6,669,460 B
- `second-team/shots` — 1 files / 82,821 B
- Plus text-but-excluded: `game/index.html` 9,744,400 B (generated bundle; older version already on GitHub) and `game/assets/three.min.js` 865,452 B (vendor; already on GitHub).
- Consequence to state plainly to Ratin: GitHub will NOT contain the .glb models or .webp art — a clone cannot run the full game from GitHub alone. Options if he wants true 'everything': (a) real git push from a local checkout (binaries fine, needs a credential route he approves — never a PAT in chat), (b) GitHub Release assets for a models/art zip, (c) base64/text-split like the bundle parts (ugly, ~+33%). Prep lane recommends (a) or (b); do not silently text-split 8.3 MB of models.

## Bundle split plan (Drive79/80 panel bundle)
- No Drive79 bundle exists yet (Drive80 tester confirms latest is panel-drive75.html, 5,944,404 B, already split/pushing as 10 parts). When the integrator bundles Drive79/80:
  1. Freeze bundle, record size + sha256, label `DriveNN+walkfix`.
  2. Split into `releases/driveNN-bundle-parts/part-01.txt…` at ≤700,000 B/part (proven: Drive75 parts pushed clean, one part per batch; part-01 can ride with a docs batch). At ~5.9–6.5 MB expect 9–10 parts → 9–10 batches.
  3. Include `README.md` in that dir: bundle name, exact bytes, sha256, `cat part-*.txt > panel-driveNN.html` reconstruct line, part count.
  4. Secret-scan the bundle text before splitting (Drive75-era bundle had the 1 email hit above — check whether it persists).
  5. Do not push `game/index.html` (9.7 MB old bundle) whole or split — superseded by the DriveNN bundle parts.
- Same split recipe applies to any single text file >900 KB in future deltas (largest delta file now: `rebuild/src/main.ts` 518,424 B — fits whole).

## Drive80 outputs — what will need pushing
At snapshot Drive80 had only just spawned; expected pushable outputs, by the SUCCESSOR.md lane structure:
- Text, push under `docs/drive80/…`: `SUCCESSOR.md` (16,413 B, exists), `STATE.md` (to be maintained), `tester/REPORT.md` (3,612 B, exists), `recount/REPORT.md` (12,609 B, exists), each lane's `PLAN.md`/`PATCH.diff`/`REPORT.md` (lanes G-small, I-tacoma, J-truckpaint, P-punch + any added), integrator report + bundle-parts README.
- Source delta: whatever Drive80 integration changes in the integrator repo — re-diff against stage/GitHub head at freeze, batch ≤900 KB as above. Watch the CREDITS merge and package.json test-chain merges.
- Kept-assets: text only (`MANIFEST.md`/`CREDITS.md`/`manifest.json`/`inspect.py`/`glb_inspect.py`, evidence JSON) under `docs/assets/kept-assets/`; GLBs (rusty Thar/truck/pickup/bus ~3.9 MB, originals ~10.6 MB), renders/thumbs/contact-sheet are binary-excluded (Appendix A rules); exclude `evidence/mint-truck-page.html` (third-party capture, email hits) and `__pycache__/*.pyc`.
- Never push nested lane repo/scratch copies (each Drive80 lane carries a full ~25 MB duplicate repo) — PLAN/PATCH/REPORT only, same as drive72–79 staging.
- Screenshots/shots (png/jpg): binary-excluded; push manifests/logs text only, or Release-asset zip if Ratin wants frames on GitHub.

## Appendix A — binaries excluded (integrator repo, full list)
- 35,314 B `game/assets/approved/auto-rickshaw.webp`
- 48,248 B `game/assets/approved/baraat-tractor.webp`
- 39,048 B `game/assets/approved/bicycle.webp`
- 12,034 B `game/assets/approved/bullock-cart-world.webp`
- 35,210 B `game/assets/approved/bullock-cart.webp`
- 22,476 B `game/assets/approved/canal.webp`
- 42,218 B `game/assets/approved/chaupal.webp`
- 10,798 B `game/assets/approved/courier-back-torso.webp`
- 15,492 B `game/assets/approved/courier-back.webp`
- 11,374 B `game/assets/approved/courier-front-torso.webp`
- 16,032 B `game/assets/approved/courier-front.webp`
- 10,162 B `game/assets/approved/courier-idle-torso.webp`
- 14,218 B `game/assets/approved/courier-idle.webp`
- 10,698 B `game/assets/approved/courier-idle2-torso.webp`
- 15,268 B `game/assets/approved/courier-idle2.webp`
- 15,836 B `game/assets/approved/courier-run-torso.webp`
- 20,040 B `game/assets/approved/courier-run.webp`
- 9,290 B `game/assets/approved/courier-side-torso.webp`
- 14,148 B `game/assets/approved/courier-side.webp`
- 14,292 B `game/assets/approved/courier-turn-torso.webp`
- 19,278 B `game/assets/approved/courier-turn.webp`
- 11,116 B `game/assets/approved/courier-walk-torso.webp`
- 16,828 B `game/assets/approved/courier-walk.webp`
- 17,074 B `game/assets/approved/dairy-woman.webp`
- 21,812 B `game/assets/approved/dairy.webp`
- 6,488 B `game/assets/approved/delivery-bike.webp`
- 18,436 B `game/assets/approved/dhaba-owner.webp`
- 28,674 B `game/assets/approved/dhaba.webp`
- 10,054 B `game/assets/approved/dirt-gali.webp`
- 19,046 B `game/assets/approved/elder.webp`
- 12,966 B `game/assets/approved/farmer-cycle-torso.webp`
- 32,116 B `game/assets/approved/farmer-cycle.webp`
- 21,740 B `game/assets/approved/farmhouse.webp`
- 21,414 B `game/assets/approved/footbridge.webp`
- 23,820 B `game/assets/approved/ford.webp`
- 11,244 B `game/assets/approved/groom-torso.webp`
- 19,270 B `game/assets/approved/groom.webp`
- 48,226 B `game/assets/approved/haveli.webp`
- 19,326 B `game/assets/approved/herder.webp`
- 18,758 B `game/assets/approved/home-flat.webp`
- 35,010 B `game/assets/approved/home-tiled.webp`
- 21,750 B `game/assets/approved/kachcha-house.webp`
- 24,134 B `game/assets/approved/kirana.webp`
- 22,894 B `game/assets/approved/kite-child.webp`
- 20,022 B `game/assets/approved/mango-tree.webp`
- 43,404 B `game/assets/approved/milk-cart.webp`
- 21,940 B `game/assets/approved/mustard-field.webp`
- 26,248 B `game/assets/approved/natural-cluster.webp`
- 24,718 B `game/assets/approved/neem-tree.webp`
- 21,870 B `game/assets/approved/peepal-tree.webp`
- 22,010 B `game/assets/approved/pond.webp`
- 19,796 B `game/assets/approved/post-office.webp`
- 18,236 B `game/assets/approved/priest.webp`
- 30,908 B `game/assets/approved/props-cluster.webp`
- 21,952 B `game/assets/approved/ring-junction.webp`
- 23,328 B `game/assets/approved/road-curve.webp`
- 17,010 B `game/assets/approved/school-girl.webp`
- 21,956 B `game/assets/approved/school.webp`
- 26,004 B `game/assets/approved/scooter.webp`
- 16,098 B `game/assets/approved/temple.webp`
- 33,400 B `game/assets/approved/tractor-front.webp`
- 34,032 B `game/assets/approved/tractor-side.webp`
- 10,646 B `game/assets/approved/tractor-small.webp`
- 33,044 B `game/assets/approved/trolley.webp`
- 19,560 B `game/assets/approved/tubewell.webp`
- 25,064 B `game/assets/approved/vehicle-bridge.webp`
- 17,202 B `game/assets/approved/water-tank.webp`
- 30,164 B `game/assets/approved/wedding-house.webp`
- 22,908 B `game/assets/approved/wheat-field.webp`
- 17,156 B `game/assets/approved/woman-salwar.webp`
- 24,228 B `game/assets/models3d/gate0_spike.glb`
- 222,252 B `rebuild/public/assets/auto.glb`
- 402,152 B `rebuild/public/assets/bike.glb`
- 197,460 B `rebuild/public/assets/cycle.glb`
- 427,948 B `rebuild/public/assets/dakghar.glb`
- 1,037,656 B `rebuild/public/assets/hero.glb`
- 293,956 B `rebuild/public/assets/house-a.glb`
- 469,548 B `rebuild/public/assets/lorry.glb`
- 452,064 B `rebuild/public/assets/npc-dadi.glb`
- 344,756 B `rebuild/public/assets/npc-farmer.glb`
- 459,952 B `rebuild/public/assets/npc-postman.glb`
- 417,356 B `rebuild/public/assets/npc-shopkeeper.glb`
- 450,036 B `rebuild/public/assets/npc-woman.glb`
- 376,044 B `rebuild/public/assets/pickup.glb`
- 215,624 B `rebuild/public/assets/scooter.glb`
- 336,576 B `rebuild/public/assets/sedan.glb`
- 333,636 B `rebuild/public/assets/tractor.glb`
- 232,444 B `rebuild/public/assets/truck.glb`
- 82,821 B `second-team/shots/11-hud-harness.png`

## Appendix B — new text files vs stage (push)
- 11,540 B `rebuild/src/camera/drive78Camera.test.ts`
- 5,615 B `rebuild/src/sim/drift79.test.ts`
- 7,608 B `rebuild/src/sim/drive71CanalReverse.test.ts`
- 4,879 B `rebuild/src/sim/drive78BikeTurnIn.test.ts`
- 3,880 B `rebuild/src/sim/drive78PorchEnvelope.test.ts`
- 3,922 B `rebuild/src/sim/drive78Steering.test.ts`
- 5,439 B `rebuild/src/sim/drive79Accel.test.ts`
- 8,733 B `rebuild/src/sim/drive79Collision.test.ts`
- 4,369 B `rebuild/src/sim/drive79Gear1.test.ts`
- 5,457 B `rebuild/src/sim/drive79Rocks.test.ts`
- 7,850 B `rebuild/src/sim/drive79Suspension.test.ts`
- 7,386 B `rebuild/src/ui/drive78TyreEngineAudio.test.ts`
- 4,936 B `rebuild/src/ui/gtaControls.test.ts`
- 3,491 B `rebuild/src/ui/gtaControls.ts`
- 4,787 B `rebuild/src/world/drive78CarrySeated.test.ts`
- 5,956 B `rebuild/src/world/drive78Lane11.test.ts`
- 7,062 B `rebuild/src/world/drive79Bridge.test.ts`
- 6,159 B `rebuild/src/world/drive79LaneH.test.ts`
- 3,733 B `rebuild/src/world/drive79Tacoma.test.ts`
- 6,799 B `rebuild/src/world/haveli2.test.ts`
- 11,810 B `rebuild/src/world/haveli2.ts`
- 2,169 B `rebuild/src/world/haveliWiring.test.ts`

## Appendix C — differing files vs stage (push repo version, except CREDITS)
- repo 28,191 B vs stage 27,248 B `rebuild/index.html`
- repo 10,643 B vs stage 9,307 B `rebuild/package.json`
- repo 7,417 B vs stage 7,918 B `rebuild/public/CREDITS.md`  ← DO NOT PUSH repo copy, see CREDITS trap
- repo 97,914 B vs stage 91,824 B `rebuild/src/camera/chase.ts`
- repo 13,709 B vs stage 13,186 B `rebuild/src/camera/views.ts`
- repo 518,424 B vs stage 512,084 B `rebuild/src/main.ts`
- repo 11,340 B vs stage 11,269 B `rebuild/src/sim/brakeFadeGears.test.ts`
- repo 6,989 B vs stage 6,760 B `rebuild/src/sim/drive68Truck.test.ts`
- repo 6,214 B vs stage 6,214 B `rebuild/src/sim/drive69Speed.test.ts`
- repo 9,255 B vs stage 9,147 B `rebuild/src/sim/drive69Truck.test.ts`
- repo 2,946 B vs stage 2,933 B `rebuild/src/sim/drive70TapPedal.test.ts`
- repo 15,157 B vs stage 14,160 B `rebuild/src/sim/drive72Porch.test.ts`
- repo 6,560 B vs stage 6,329 B `rebuild/src/sim/drive72Speed.test.ts`
- repo 23,702 B vs stage 23,581 B `rebuild/src/sim/obstacle.test.ts`
- repo 26,164 B vs stage 23,769 B `rebuild/src/sim/obstacle.ts`
- repo 6,630 B vs stage 6,597 B `rebuild/src/sim/props70.test.ts`
- repo 5,691 B vs stage 5,546 B `rebuild/src/sim/props71.test.ts`
- repo 8,436 B vs stage 8,116 B `rebuild/src/sim/rockBump.test.ts`
- repo 10,692 B vs stage 9,692 B `rebuild/src/sim/rockBump.ts`
- repo 47,128 B vs stage 40,814 B `rebuild/src/sim/suspension.ts`
- repo 378,649 B vs stage 378,461 B `rebuild/src/sim/trace.test.ts`
- repo 5,835 B vs stage 5,812 B `rebuild/src/sim/truckThrill.test.ts`
- repo 11,887 B vs stage 11,784 B `rebuild/src/sim/truckTorque.test.ts`
- repo 378,014 B vs stage 362,362 B `rebuild/src/sim/vehicles.ts`
- repo 117,878 B vs stage 117,797 B `rebuild/src/ui/audio.ts`
- repo 17,801 B vs stage 16,405 B `rebuild/src/ui/exhaustProfiles.ts`
- repo 28,116 B vs stage 24,982 B `rebuild/src/ui/hud.test.ts`
- repo 9,924 B vs stage 8,892 B `rebuild/src/ui/hud.ts`
- repo 17,208 B vs stage 17,098 B `rebuild/src/ui/trafficAudio.ts`
- repo 33,747 B vs stage 32,389 B `rebuild/src/ui/tyreScratch.ts`
- repo 219,564 B vs stage 217,853 B `rebuild/src/world/animals.ts`
- repo 233,128 B vs stage 225,329 B `rebuild/src/world/assets.ts`
- repo 19,382 B vs stage 18,877 B `rebuild/src/world/carryPose.ts`
- repo 3,348 B vs stage 3,348 B `rebuild/src/world/drive75Seed.test.ts`
- repo 16,462 B vs stage 15,053 B `rebuild/src/world/heroActions.test.ts`
- repo 20,521 B vs stage 19,943 B `rebuild/src/world/heroActions.ts`
- repo 33,243 B vs stage 32,606 B `rebuild/src/world/heroGait.test.ts`
- repo 60,308 B vs stage 59,291 B `rebuild/src/world/heroGait.ts`
- repo 45,005 B vs stage 42,652 B `rebuild/src/world/horseRide.test.ts`
- repo 26,336 B vs stage 25,860 B `rebuild/src/world/horseRide.ts`
- repo 10,754 B vs stage 9,767 B `rebuild/src/world/perfCull.test.ts`
- repo 15,973 B vs stage 14,389 B `rebuild/src/world/perfCull.ts`
- repo 47,247 B vs stage 46,704 B `rebuild/src/world/personAnim.test.ts`
- repo 301,049 B vs stage 298,981 B `rebuild/src/world/testLoop.ts`
- repo 10,228 B vs stage 7,410 B `rebuild/src/world/theme.test.ts`
- repo 12,127 B vs stage 10,800 B `rebuild/src/world/theme.ts`
- repo 2,801 B vs stage 2,675 B `rebuild/tools/lamp-harness.mjs`
- repo 7,817 B vs stage 7,817 B `rebuild/tools/regression-guard.test.mjs`
