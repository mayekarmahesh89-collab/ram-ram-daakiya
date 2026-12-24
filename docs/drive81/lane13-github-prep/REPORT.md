# Drive81 lane13 — GitHub delta prep (NO push)

Snapshot 2026-12-23 ~22:42 GMT. Target `mayekarmahesh89-collab/ram-ram-daakiya`, branch `main`.
Ratin approval on record: everything on GitHub, batched, "it's all approved just push it", no per-file approvals.
**This lane did NOT push and did not duplicate push lane d41bbe97.** Plain-read only: push-log, stage/integrator listings + hash diff; no git/package/script run inside flagged clones.

## ⚠️ Worst first

1. **In-flight push is stalled at batch 17 — approval expired.** `github-push-20261223/push-log.txt` (mtime 22:41:52 GMT) ends: `Error: approval_expired … egress approval timed out … The action was not performed` + `exit 3 batch 17`. So despite Ratin's blanket approval, the connector approval card for batch 17 timed out unanswered. **Batches 17–19 are NOT on GitHub.** Parent/push lane must re-fire batch 17 (fresh approval card), then 18, 19 — batched, no per-file popups. Do not start the follow-up delta (F1–F5 below) until 17–19 land, or bundle-parts/README ordering gets confusing.
2. **Binaries still cannot go via connector snapshot** (UTF-8 text only; no binaries/deletions/history/modes). GitHub clone alone cannot run the full game — see excluded list. True "everything" needs Ratin-approved real git push from a local checkout (credential route he approves, never a PAT in chat) or Release-asset zips.
3. **Moving target:** integrator tree `drive79/integrator/repo` was still being written at scan (newest file `rebuild/src/world/entryPath.test.ts`, 22:40:26 GMT) and Drive81 lanes are still landing (no lane REPORT.md files yet at snapshot; only STATE.md + lane08 scratch clone, which must never be pushed). **Re-run repo-vs-stage hash diff at integrator freeze**; counts below will drift.
4. **Bus/rpickup licence slug still UNVERIFIED** (STATE.md): repo CREDITS credits bus + rusty pickup to Mint CC0 with generic `mint.gg` URL, no model slug. Pushing the credit text is fine; do not claim the slug verified.

## In-flight push — what is confirmed

Stage `github-push-20261223/stage`: 459 UTF-8 files / 14,020,460 B, 19 batches (`batches.json`).
Push-log confirms **batches 01–16** (batch01 commit sha line + `exit 0` for batches 02–16; latest main sha in log `81d0d919111c52aee4b7f09d1feb4d4a7f8c4170` at batch 16). One transient `connector authorization … Connection reset by peer` error appears before the batch 04 success — batch 04 then confirmed, no action needed.

Remaining staged, not pushed (1,918,396 B total):
- **Batch 17:** 1 file / 580,130 B — `releases/drive75-bundle-parts/part-08.txt` ← approval_expired, retry first
- **Batch 18:** 1 file / 686,956 B — `releases/drive75-bundle-parts/part-09.txt`
- **Batch 19:** 28 files / 651,310 B — `releases/drive75-bundle-parts/part-10.txt`, 13× `second-team/*.md` + camera-proof scripts, 12× `tools/**` (blender/cloth/sync), `docs/GITHUB-PUSH-2026-12-23.md`

Until 17–19 land, the Drive75 bundle parts on GitHub are incomplete (parts 01–07 only; part-01 rode in batch 10 with the parts README) and cannot reconstruct `panel-drive75.html`.

## Delta that remains after 17–19 (grew since Drive80 prep)

Drive80 prep (22:10) said 69 files / 3,073,717 B. Bus+kept integration (committed locally 22:26) + punch/truckPaint landing grew it. Repo-vs-stage hash diff at this snapshot: integrator repo 430 files / 29,489,773 B (excl. `.git`); 236 files identical to stage.

- **Repo text delta: 99 files / 3,630,731 B** (27 new + 72 differing), excluding `game/index.html` (9,744,400 B generated bundle, superseded) and `game/assets/three.min.js` (865,452 B vendor, already on GitHub). New since Drive80 prep include `rebuild/src/world/punch.ts` + `punch.test.ts`, `truckPaint.ts`, `drive80TruckPaint.test.ts`, `rebuild/src/sim/drive79Bus.test.ts`; differing now also covers collision/water/stall/roadProps/entryPath/fleet/seated/npcGait/views.test + tools (credits-gate, material-census, restore-glb-credits…).
- **Drive80/81 docs delta: 33 files / 329,781 B** selected for `docs/drive80/…` + `docs/drive81/STATE.md`: SUCCESSOR, github-prep REPORT, recount/tester REPORTs + tester manifest, lane G/I/J/P PATCH+REPORT (+ laneI shot manifest), kept-assets CREDITS/REPORT/glb_inspect.py/evidence inspect.txt + 14 evidence JSONs, Drive81 STATE. Drive81 lane PLAN/PATCH/REPORTs join this set when they land (F5 below has ~539 KB headroom).
- **Total follow-up: 132 files / 3,960,512 B in 5 batches ≤900 KB** (plan below).

### CREDITS trap — RESOLVED, safe to push repo copy now
Drive80 trap (stage `rebuild/public/CREDITS.md` newer than repo) no longer holds. Both repo copies (`rebuild/CREDITS.md`, `rebuild/public/CREDITS.md`) are now 8,416 B and are supersets: they add bus/thar/ptruck/rpickup Mint CC0 credits and still credit `pickup.glb` (Toyota Tacoma TRD, LagzDesign) and `truck.glb` (RUSTY TRUCK, randombug). Push repo copies in F5. Only caveat is worst-first #4 (bus/rpickup slug unverified).

## Batch plan F1–F5 (≤900,000 B each, after batches 17–19 land + freeze re-diff)

- **F1:** 4 files / 899,955 B — `rebuild/src/main.ts`, `rebuild/src/world/testLoop.ts`, `rebuild/src/world/heroGait.ts`, `rebuild/src/sim/water-escape.test.ts`
- **F2:** 8 files / 899,995 B — `rebuild/src/sim/vehicles.ts`, `rebuild/src/sim/trace.test.ts`, `rebuild/src/ui/audio.ts`, `rebuild/src/sim/water.test.ts`, 4× `docs/drive80/kept-assets/evidence/sketchfab-download-*.json`
- **F3:** 12 files / 899,990 B — `rebuild/src/world/assets.ts`, `rebuild/src/world/animals.ts`, `rebuild/src/camera/chase.ts`, `rebuild/src/world/seated.ts`, `docs/drive80/laneP-punch/PATCH.diff`, `docs/drive80/tester/shots/drive79-manifest.json`, `rebuild/src/sim/suspension.ts`, `rebuild/src/world/personAnim.test.ts`, `docs/drive80/laneJ-truckpaint/PATCH.diff`, `rebuild/tools/lamp-harness.mjs`, 2× sketchfab-download JSON
- **F4:** 46 files / 899,904 B — collision/horseRide.test/gate0-water-brake/water/tyreScratch/heroGait.test/npcGait/index.html/hud.test/obstacle/npcGait.test/entryPath/horseRide/obstacle.test, laneI+laneG PATCHes, punch/heroActions, github-prep REPORT, exhaustProfiles/carryPose/trafficAudio/stall/heroActions.test, SUCCESSOR, perfCull/drive72Porch.test/material-census/truckPaint/views/roadProps, recount REPORT, laneI manifest, theme/fleet/truckTorque.test/haveli2/drive78Camera.test/brakeFadeGears.test/credits-gate/package.json/perfCull.test/rockBump/canalTraverse/drive70TapPedal, 1× sketchfab-download JSON
- **F5:** 62 files / 360,668 B — remaining small source/tests/tools, both CREDITS.md, Drive80 lane REPORTs, kept-assets text + sketchfab-meta JSONs, tester REPORT, `docs/drive81/STATE.md` (+ Drive81 lane reports when landed)

Full per-file assignment was generated by greedy bin-packing at this snapshot; regenerate at freeze (integrator still moving). Connector ceiling (2,000 files / 16 MiB) would allow one snapshot, but ≤900 KB batches are the proven approval-payload size — keep batched per Ratin.

## Secret scan — done on delta, plan for freeze

Scanned all 99 repo-delta text files + 19 selected Drive80/81 docs (patterns: GitHub/OpenAI/AWS tokens, private-key headers, Bearer, assigned api_key/secret/password/token, credentialed URLs, emails; values never printed): **clean**. Sole hit is a false positive — `kept-assets/glb_inspect.py:17` matrix `@` operator matched the email pattern; no email present.
Carried over from Drive80 prep, still open: stage batch 01 already pushed `docs/assets/mint-truck-rusty/process.py` + `docs/assets/haryana-bus/process.py` with 5 email-pattern hits — pusher to eyeball those lines; if a personal email, it is on the public repo and needs a scrub commit (history rewrite = separate Ratin decision).
Freeze plan: re-run same patterns over the final F1–F5 file set + any new Drive81 reports + the Drive81 bundle text before splitting; exclude `kept-assets/evidence/mint-truck-page.html` (211,785 B third-party capture, email hits) from the push entirely; no `.env` files exist in the delta.

## Excluded binaries — honest list (connector cannot take them)

Integrator repo binaries: **93 files / 12,260,199 B** — 70× `.webp` art in `game/assets/approved/` (1,532,346 B), 22× `.glb` (10,645,032 B), 1× `second-team/shots/11-hud-harness.png` (82,821 B). Largest GLBs: `bus.glb` 1,222,100 B, `ptruck.glb` 1,099,544 B, `hero.glb` 1,037,656 B, `thar.glb` 966,484 B, `rpickup.glb` 663,216 B (bus/ptruck/thar/rpickup are the newly integrated kept assets — source text references them, models themselves will NOT be on GitHub).
Also excluded: kept-assets originals (4 GLBs / 10,564,968 B), rusty GLBs (4 / 3,949,628 B), renders/contact-sheet (11 / 2,542,703 B), Drive80 shots (tester 10 / 1,836,428 B, laneI 5 / 772,082 B, laneJ 8 / 968,445 B), `laneI-tacoma/scratch/panel-drive80-laneI.html` (5,954,996 B lane bundle — superseded; if a Drive81 bundle is wanted on GitHub use the Drive75 split recipe: ≤700,000 B parts + README with sha256/reconstruct line, one part per batch), all nested lane scratch/repo clones (incl. Drive81 lane08), `__pycache__`, and the mint-truck-page capture above.
Snapshot push also cannot delete: files deleted locally since earlier pushes remain on GitHub; no deletion list produced (needs git, not run in flagged clone — integrator to confirm HEAD/clean state and any deletions at freeze).

## Sequence for parent/push lane

1. Re-fire batch 17 → 18 → 19 (approval cards; Ratin blanket approval on record, cards still expire if unanswered — batch them promptly).
2. Integrator freeze (Drive80 G/I/J/P + Drive81 patches integrated, bundle labelled Drive81+walkfix) → re-run hash diff + secret scan → regenerate F-batches.
3. Push F1–F5 (+ bundle parts if Drive81 bundle split) batched ≤900 KB, readback main sha after each, log to push-log.
4. Tell Ratin plainly: text/source/docs/bundle-parts on GitHub; GLB/WebP/shots not, unless he approves real-git or Release-asset route.
