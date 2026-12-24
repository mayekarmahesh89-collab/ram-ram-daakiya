# Drive84 lane12 — human frames staging
Gate0 UNPASSED until Ratin drives real Chrome. No frames shot, no
panel/GitHub/label/downloads. Integrator tree untouched.
Base context: aecf6a8 snapshot lineage per drive84/SUCCESSOR.md;
human patch in flight is drive83 lane12 combined (lane07+12).

## Worst first
1. **Still no human frames — two gates closed, both named.**
   load1 5.45–6.72 during this lane (gate <2) and no frozen Drive84
   bundle exists (newest drive75 panel-drive75.html 5,944,404B,
   panel Drive70 load-unconfirmed). Deterministic freeze also still
   unwired in tree: followCam/heroProof (drive81 lane02) and the
   freeze hook below are integrator inputs, not yet integrated.
   Hook-vs-pagdi/satchel, guard-front, whiff fairness, jump trio,
   crouch sole/lintel all remain visually UNVERIFIED.
2. **Staging hook authored (the drive83 lane12 blocker).**
   `staging/humanStage.mjs` (pure, no deps) + typed facade
   `humanStage.ts`: freezePunch(kind,t=contactS)/freezeGuard/
   freezeJump(vy)/freezeCrouch(w)/stageNpc(distM)/clear, validated
   against drive82 PUNCH-CAPTURE-SPEC (contact .13/.17/.20/.22s,
   honest reach 1.05/1.10/0.95/1.00m, whiff 1.20m/connect 0.95m,
   jump vy +3.5/0/−3.5). NPC distance survives freeze changes so
   whiff/connect differ only in distance; snapshot exposes
   expectReact for asserts. Tests: `node staging/humanStage.test.mjs`
   = **28 PASS 0 FAIL** (23:41 GMT).
3. **Capture harness ready and refusal-proven.**
   `capture-human84.mjs`: 12 worst-first shots (hook side/front,
   guard front, jab/cross/body contact, whiff/connect pair, jump
   trio, crouch), CDP headless, per-shot asserts
   heroProof.inFrame && camDist<=3.6 && heroVisible && shadows &&
   staged-channel match, manifest.json with state dumps.
   Verified: syntax OK; missing bundle -> REFUSED rc5; dry-run on
   drive75 bundle -> loadGate CLOSED (6.18) rc5. Not yet run
   against a bundle with hooks — HOOK-MISSING refusal is coded but
   unexercised; front-cam yawOff=180 is an assumption the inFrame
   assert will catch (side −90 is drive81-proven).
4. **Flag note:** an early plain cat of drive83 lane12 content drew
   an execution-risk notice; that content was plain-read only
   (REPORT/PLAN), never run/applied/built/tested/copied. All code
   here is freshly authored. Integrator: same caution for
   quarantined trees named in drive84/SUCCESSOR.md.

## Integrator next (exact)
Wire per `INTEGRATOR-WIRING.md` (~30 lines main.ts + tick holds),
land drive81 lane02 + drive83 lane12 patch, freeze bundle, then at
load1<2:
`node hidden_files/drive84/lane12-human-frames/capture-human84.mjs --bundle <panel-drive84.html> --out hidden_files/drive84/lane12-human-frames/shots`
Judge worst-first: 01 hook vs pagdi/satchel, 03 guard reads-or-not,
07/08 whiff fairness. Feel/sound remain Ratin real-Chrome (Gate0).
