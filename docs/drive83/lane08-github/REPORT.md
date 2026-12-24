# Drive83 lane08 — GitHub owner support REPORT (NO push)

Snapshot 2026-12-23 23:28–23:32 GMT, plain-read/hash only. Target
`mayekarmahesh89-collab/ram-ram-daakiya`, `main`. **This lane did not
push, install panel, change labels, or download anything.**
Gate0 UNPASSED.

## ⚠️ Worst first

1. **Batches 17–19 still NOT on GitHub; Drive75 bundle there is
   incomplete (parts 01–07) and cannot reconstruct
   `panel-drive75.html`.** Push-log untouched since
   2026-12-23 22:41:52 GMT (8,226 B): batches 01–16 confirmed, main
   `81d0d919111c52aee4b7f09d1feb4d4a7f8c4170`; batch 17
   `approval_expired` exit 3 ("The action was not performed", agent
   `d41bbe97…`); 18/19 never attempted. ~50 min of stall since the
   expiry, ~77m pusher idle at 23:26 — ownership, not payload, is
   the blocker.
2. **No ownership transfer exists in the files.** drive83 STATE.md +
   SUCCESSOR.md (§2 lane08, §3.3) say prep/checklist only unless
   parent transfers; searched 23:29, no transfer/closure recorded.
   `d41bbe97` is still nominal sole pusher. Parent must either wake
   it or record an explicit transfer in drive83/STATE.md — until
   then nobody else fires, or two pushers race `main`.
3. **Freeze base is already moving.** STATE snapshot `aecf6a8`
   (23:24, clean) was superseded by ≥`6a14a98` at this lane's 23:29
   read-only check. F-regen against aecf6a8 alone would miss later
   commits; integrator must declare a final freeze HEAD first.
4. **Binaries excluded — a GitHub clone cannot run the full game**
   (93 files / 12,260,199 B at aecf6a8, named in appendix). Snapshot
   also cannot propagate deletions. True "everything" needs the
   real-git/Release decision below.
5. **F1–F5 delta numbers remain stale** (lane13, 22:42, pre-Drive81/82
   reports + integrator movement). Regenerate at freeze; do not fire
   from those numbers.

## Payload verified intact (re-hashed 23:29, plain files)

| Batch | Files | Bytes | Headroom to 900,000 | Contents |
|---|---|---|---|---|
| 17 | 1 | 580,130 | 319,870 | `releases/drive75-bundle-parts/part-08.txt` |
| 18 | 1 | 686,956 | 213,044 | `releases/drive75-bundle-parts/part-09.txt` |
| 19 | 28 | 651,310 | 248,690 | `part-10.txt` 450,142 + 11× `second-team/*.md` + `second-team/camera-proof/{capture.mjs,eval-state.js}` + 12× `tools/**` + `docs/GITHUB-PUSH-2026-12-23.md` 2,659 |

Total 30 files / 1,918,396 B — identical to drive82 lane08.
Per-part sha256 (readback targets, unchanged):
- part-08 `b0e9661b4788fcc428222d074cbe4c97aeda7a9f8c9d7800eb2e8f386e80823e`
- part-09 `9169c83a1f6842f37a905b93e5a4c3090c308164d9aa33d74313202e1cac532e`
- part-10 `c8c5d124077652bf2ffb1810510ed19726149d9a798fb2ee2c9dce7d9763c4ea`

Parts 01–10 concat: 5,944,404 B, sha256
`cece543d4a25bff0e252b341dc0d7ecc7e92bbf39df9a728671c752895ad9161`
= parts README. All 28 batch-19 files present at drive82 sizes
(full sha256 list reproducible from `batch-19.nul` + stage; largest
after part-10: `second-team/10-traffic-npc-life.md` 17,844 B).
Secret scan re-run this lane on all 30 files (GitHub/OpenAI/AWS
token shapes, private-key headers, Bearer, assigned
api_key/secret/password/token, credentialed URLs, emails):
**0 hits each batch, all valid UTF-8.** No adjacent
`stage.muse-github-snapshot-sync.json` next to stage — owner must
locate its own sync record/provenance (push-log is fallback); an
unreadable existing record means stop/recover, never fabricate,
never treat head as base.

## Exact re-fire checklist 17→18→19 (sole owner only, sequential)

Pre-flight, read-only, in order:

- [ ] Parent records in drive83/STATE.md: `d41bbe97` resumed as sole
      pusher OR ownership explicitly transferred to the firing agent.
- [ ] `/opt/hatch/bin/github status`; `list-tools`, inspect
      `push_files` entry in full (snapshot-push procedure).
- [ ] `list_commits` on `main`: expect head
      `81d0d919111c52aee4b7f09d1feb4d4a7f8c4170`. If moved, STOP:
      `get_file_contents` part-08/09/10, compare sha256 above —
      already-landed batches are skipped by evidence, never blind
      re-push over another writer.
- [ ] Re-verify stage sizes/sha256 in table above (stage unedited
      since 21:58 staging).
- [ ] Approval-card handling: Ratin approved all batched (17:35
      "it's all approved just push it") — fire ONE batched card per
      batch, never per-file, and **watch each card until it resolves**
      before firing the next; batch 17 died of an unwatched card,
      not a refusal. Tell Ratin a card is coming if he must tap it;
      do not queue all three cards at once.

Fire batch 17, then readback, then 18, readback, then 19, readback.
Never parallel (head moves each time):

```text
/opt/hatch/bin/github push-files --owner mayekarmahesh89-collab \
  --repo ram-ram-daakiya --branch main \
  --message "Drive75 bundle part 08/10 (batch 17/19 resume)" \
  --source-dir /home/hatch/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/github-push-20261223/stage \
  --paths-file /home/hatch/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/github-push-20261223/batch-17.nul
```

Batch 18: `batch-18.nul`, message
`Drive75 bundle part 09/10 (batch 18/19 resume)`.
Batch 19: `batch-19.nul`, message
`Drive75 bundle part 10/10 + second-team/tools/push doc (batch 19/19 resume)`.

After **each** batch, before firing the next:

- [ ] Append provider result + `exit N batch NN` to
      `github-push-20261223/push-log.txt` in existing format; record
      full commit sha from provider result (not a later head lookup).
- [ ] Readback: `list_commits` head == that sha;
      `get_file_contents` the part file (17: part-08, 18: part-09,
      19: part-10 + `docs/GITHUB-PUSH-2026-12-23.md`), compare
      content/size/sha256 vs targets above. No readback = not
      pushed; never claim it.
- [ ] `approval_expired` again: action not performed — re-fire the
      **same** batch only, promptly, card watched; never skip ahead.
- [ ] Timeout/uncertain: inspect head + file existence before any
      retry (write may have succeeded); failed/uncertain writes
      never advance the sync record.
- [ ] Head moved by someone else mid-sequence: stop, reconcile,
      get explicit overwrite intent for the new state.

After batch 19 readback:

- [ ] Verify parts 01–10 all on GitHub (reconstruct 5,944,404 B,
      sha256 `cece543d…ad9161`).
- [ ] Update push-log + drive83/STATE.md: final main head vs local
      freeze head; report to Ratin with excluded binaries named.
- [ ] Only then F-regen (below).

## Freeze F-regen plan vs base aecf6a8 (delta since batch 16)

Starting point: `aecf6a88e10d397af61ec5a59dfda3580d972453`
(2026-12-23 23:24 GMT, "Drive79 bus exhaust…", tree 430 files /
29,491,830 B: 248× .ts 5,636,020 B, 35× .md, 22× .mjs, 16× .py,
6× .json, 3× .js 890,531 B, 2× .html 9,773,075 B, 2× .sh, plus
93 binaries below). HEAD already ≥`6a14a98` at 23:29, so:

1. Integrator declares final freeze HEAD + dirty state in STATE.md;
   F-delta is computed against that HEAD, with aecf6a8→freeze
   commits listed so nothing between snapshot and freeze is lost.
2. Export freeze tree read-only to a fresh stage dir (never the
   21:58 stage — batches 17–19 must stay byte-identical until
   landed). Path-map explicitly: 21:58 stage layout (459 files,
   incl. `docs/drive72/**`, bundle parts) ≠ integrator tree layout
   (430 files) — owner states the mapping rule before diffing;
   a naive name diff (122 tree-only / 151 stage-only at aecf6a8)
   is **not** the delta.
3. Delta since batch 16 = hash-diff (sha256 per file) of freeze
   export vs what batches 01–16 + landed 17–19 put on GitHub:
   new/changed UTF-8 text files only, plus a named deletion list
   (snapshot cannot delete — deletions stay on GitHub until
   real-git route; list them, don't hide them). Include Drive81/82/83
   lane docs + corrected CREDITS (bus/rpickup Mint slugs
   fingerprint-verified; paste before ship) if integrator rules
   they belong in repo.
4. Secret-scan plan: same pattern set as above over the exact F
   file set + any new bundle parts; counts + file:line + pattern
   class only, values never printed. Exclude outright:
   `kept-assets/evidence/mint-truck-page.html` (211,785 B third-party
   capture, email hits), lane scratch clones (incl. quarantined
   drive82 lane01 clone — discard, never push), `__pycache__`,
   `.muse-github-snapshot-sync.json*`, node_modules/dist, any
   `.env`. Open item: batch 01 already pushed
   `docs/assets/mint-truck-rusty/process.py` +
   `docs/assets/haryana-bus/process.py` with 5 email-pattern hits —
   owner eyeballs; if personal email it is public, scrub/history
   rewrite is a separate Ratin decision.
5. Greedy-batch F files ≤900,000 B each (bundle, if pushed, split
   ≤700 KB parts + README sha256/reconstruct, per SUCCESSOR §5.10);
   one batched approval card per batch, watched; sequential
   push + per-batch readback sha exactly as 17–19 checklist.
6. Report: pushed head vs local freeze head, batch count/files/
   bytes, deletion list, excluded binaries named (appendix,
   regenerated at freeze HEAD).

## Excluded binaries — named (aecf6a8 inventory, regenerate at freeze)

Connector snapshot is UTF-8 text only: no binaries, deletions,
history, modes, symlinks. At aecf6a8: **93 files / 12,260,199 B** =
22× `.glb` 10,645,032 B (bus 1,222,100 / ptruck 1,099,544 / hero
1,037,656 / thar 966,484 / rpickup 663,216 / lorry 469,548 /
npc-postman 459,952 / npc-dadi 452,064 / npc-woman 450,036 /
dakghar 427,948 / npc-shopkeeper 417,356 / bike 402,152 / pickup
376,044 / npc-farmer 344,756 / sedan 336,576 / tractor 333,636 /
house-a 293,956 / truck 232,444 / auto 222,252 / scooter 215,624 /
cycle 197,460 — source references them, models will NOT be on
GitHub), 70× `.webp` 1,532,346 B (`game/assets/approved/*`),
1× `.png` 82,821 B (`second-team/shots/11-hud-harness.png`).
Full 93-file list in appendix. Also excluded from any snapshot:
kept-assets originals, rusty GLBs, renders, lane screenshots/
bundles/scratch clones, generated bundle HTML, three.min.js vendor
(already on GitHub per batch-01 doc).

## Decision question for Ratin (ask once, plainly)

> GitHub currently gets text only — the 93 model/image files
> (12.26 MB) can't go through this connector, so a clone can't run
> the full game and deleted files can't be removed. Do you want
> (a) a real-git push from a local checkout using a credential route
> you approve (never a PAT pasted in chat), which puts everything
> including binaries + deletions up properly, (b) Release-asset zips
> for the binaries alongside the text snapshot, or (c) keep
> text-only snapshot and accept the clone can't run standalone?

Until answered: every report names the exclusion; building never
blocks on GitHub.

## Acceptance for this lane

Probe: push-log state + 30-file size/sha table + concat sha +
0-hit scan + aecf6a8 inventory, all above, reproducible plain-read.
Remaining acceptance is the sole owner's: three readback shas
(17, 18, 19) in push-log, head advancing from `81d0d919…`.
Until then: **17–19 not on GitHub, bundle incomplete, no transfer
recorded, Gate0 UNPASSED.**

## Appendix — all 93 excluded binaries at aecf6a8

- 1,222,100 B `rebuild/public/assets/bus.glb`
- 1,099,544 B `rebuild/public/assets/ptruck.glb`
- 1,037,656 B `rebuild/public/assets/hero.glb`
- 966,484 B `rebuild/public/assets/thar.glb`
- 663,216 B `rebuild/public/assets/rpickup.glb`
- 469,548 B `rebuild/public/assets/lorry.glb`
- 459,952 B `rebuild/public/assets/npc-postman.glb`
- 452,064 B `rebuild/public/assets/npc-dadi.glb`
- 450,036 B `rebuild/public/assets/npc-woman.glb`
- 427,948 B `rebuild/public/assets/dakghar.glb`
- 417,356 B `rebuild/public/assets/npc-shopkeeper.glb`
- 402,152 B `rebuild/public/assets/bike.glb`
- 376,044 B `rebuild/public/assets/pickup.glb`
- 344,756 B `rebuild/public/assets/npc-farmer.glb`
- 336,576 B `rebuild/public/assets/sedan.glb`
- 333,636 B `rebuild/public/assets/tractor.glb`
- 293,956 B `rebuild/public/assets/house-a.glb`
- 232,444 B `rebuild/public/assets/truck.glb`
- 222,252 B `rebuild/public/assets/auto.glb`
- 215,624 B `rebuild/public/assets/scooter.glb`
- 197,460 B `rebuild/public/assets/cycle.glb`
- 82,821 B `second-team/shots/11-hud-harness.png`
- 48,248 B `game/assets/approved/baraat-tractor.webp`
- 48,226 B `game/assets/approved/haveli.webp`
- 43,404 B `game/assets/approved/milk-cart.webp`
- 42,218 B `game/assets/approved/chaupal.webp`
- 39,048 B `game/assets/approved/bicycle.webp`
- 35,314 B `game/assets/approved/auto-rickshaw.webp`
- 35,210 B `game/assets/approved/bullock-cart.webp`
- 35,010 B `game/assets/approved/home-tiled.webp`
- 34,032 B `game/assets/approved/tractor-side.webp`
- 33,400 B `game/assets/approved/tractor-front.webp`
- 33,044 B `game/assets/approved/trolley.webp`
- 32,116 B `game/assets/approved/farmer-cycle.webp`
- 30,908 B `game/assets/approved/props-cluster.webp`
- 30,164 B `game/assets/approved/wedding-house.webp`
- 28,674 B `game/assets/approved/dhaba.webp`
- 26,248 B `game/assets/approved/natural-cluster.webp`
- 26,004 B `game/assets/approved/scooter.webp`
- 25,064 B `game/assets/approved/vehicle-bridge.webp`
- 24,718 B `game/assets/approved/neem-tree.webp`
- 24,228 B `game/assets/models3d/gate0_spike.glb`
- 24,134 B `game/assets/approved/kirana.webp`
- 23,820 B `game/assets/approved/ford.webp`
- 23,328 B `game/assets/approved/road-curve.webp`
- 22,908 B `game/assets/approved/wheat-field.webp`
- 22,894 B `game/assets/approved/kite-child.webp`
- 22,476 B `game/assets/approved/canal.webp`
- 22,010 B `game/assets/approved/pond.webp`
- 21,956 B `game/assets/approved/school.webp`
- 21,952 B `game/assets/approved/ring-junction.webp`
- 21,940 B `game/assets/approved/mustard-field.webp`
- 21,870 B `game/assets/approved/peepal-tree.webp`
- 21,812 B `game/assets/approved/dairy.webp`
- 21,750 B `game/assets/approved/kachcha-house.webp`
- 21,740 B `game/assets/approved/farmhouse.webp`
- 21,414 B `game/assets/approved/footbridge.webp`
- 20,040 B `game/assets/approved/courier-run.webp`
- 20,022 B `game/assets/approved/mango-tree.webp`
- 19,796 B `game/assets/approved/post-office.webp`
- 19,560 B `game/assets/approved/tubewell.webp`
- 19,326 B `game/assets/approved/herder.webp`
- 19,278 B `game/assets/approved/courier-turn.webp`
- 19,270 B `game/assets/approved/groom.webp`
- 19,046 B `game/assets/approved/elder.webp`
- 18,758 B `game/assets/approved/home-flat.webp`
- 18,436 B `game/assets/approved/dhaba-owner.webp`
- 18,236 B `game/assets/approved/priest.webp`
- 17,202 B `game/assets/approved/water-tank.webp`
- 17,156 B `game/assets/approved/woman-salwar.webp`
- 17,074 B `game/assets/approved/dairy-woman.webp`
- 17,010 B `game/assets/approved/school-girl.webp`
- 16,828 B `game/assets/approved/courier-walk.webp`
- 16,098 B `game/assets/approved/temple.webp`
- 16,032 B `game/assets/approved/courier-front.webp`
- 15,836 B `game/assets/approved/courier-run-torso.webp`
- 15,492 B `game/assets/approved/courier-back.webp`
- 15,268 B `game/assets/approved/courier-idle2.webp`
- 14,292 B `game/assets/approved/courier-turn-torso.webp`
- 14,218 B `game/assets/approved/courier-idle.webp`
- 14,148 B `game/assets/approved/courier-side.webp`
- 12,966 B `game/assets/approved/farmer-cycle-torso.webp`
- 12,034 B `game/assets/approved/bullock-cart-world.webp`
- 11,374 B `game/assets/approved/courier-front-torso.webp`
- 11,244 B `game/assets/approved/groom-torso.webp`
- 11,116 B `game/assets/approved/courier-walk-torso.webp`
- 10,798 B `game/assets/approved/courier-back-torso.webp`
- 10,698 B `game/assets/approved/courier-idle2-torso.webp`
- 10,646 B `game/assets/approved/tractor-small.webp`
- 10,162 B `game/assets/approved/courier-idle-torso.webp`
- 10,054 B `game/assets/approved/dirt-gali.webp`
- 9,290 B `game/assets/approved/courier-side-torso.webp`
- 6,488 B `game/assets/approved/delivery-bike.webp`

Total: 93 files / 12,260,199 B
