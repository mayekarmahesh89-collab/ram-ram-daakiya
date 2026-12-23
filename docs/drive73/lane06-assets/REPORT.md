# Drive73 lane06 — ASSET DECISION PREP (picture-first)

2026-12-23. **Nothing downloaded, nothing purchased, no repo edits.**
Sources: drive64/lane16, drive68/lane16, drive70/lane14, drive71/lane14,
drive11-baloch/mixamo + walkfix/w4, architecture-proof renders (viewed),
web licence re-check 2026-12-23. Opus 5.5 has NOT run. Gate0 UNPASSED.

## ⚠️ Licence correction that changes two decisions
Quaternius is **no longer plain CC0 for new downloads**: licence changed
to QAL v1.0 (late Aug 2026) — commercial use free, no credit required,
**but assets themselves may not be resold/redistributed as assets**.
Older pack pages still show CC0. Consequence: putting a raw Quaternius
horse/bull GLB into the now-**public** GitHub repo is a redistribution
risk; it would need to ship only inside the built game/bundle, or stay
out of the public repo. Same class of trap: Mixamo (raw files may not
be redistributed). Digiboy CC BY 4.0 and Mint CC0 have no such problem.
Licence screenshot at download time is mandatory either way (#60).

## 1. Quaternius horse + bull — shown 2026-12-22, NO ANSWER
- Ultimate Animated Animal Pack: 12 animals, 12+ animations each,
  FBX/OBJ/glTF/Blend, rigged. Horse + bull included; **no buffalo** —
  bull stands in for buffalo, labelled interim bull.
- Current horse/cow/buffalo are procedural clay (Ratin: "shit"
  2026-12-22); verified visually this lane: drive70 horse-close frame
  is a clay quadruped, HUD occludes half the frame. Behaviour
  (herd/flee/gallop/jump) exists and would retarget.
- Style: clean low-poly, needs dust/rust recolour vs Yadro anchor,
  judged in-scene. Budget: low-poly class, not a tri risk.
- **Picture gap (honest):** no local copy of the 2026-12-22 preview
  was found in hidden_files, so this lane could NOT re-verify the
  picture shows horse+bull. Do not re-ask without re-showing it from
  the source page in Ratin's Chrome.
- **Exact choice for Ratin:** (a) yes horse+bull, bull-as-interim-
  buffalo accepted, QAL terms + keep raw GLB out of public repo;
  (b) horse only; (c) no — keep clay / find another source.

## 2. Digiboy Calicut — hatchback / jeep / bus (+SUV/lorry)
CC BY 4.0, one credit line, GLB metres, 3 LODs, separate
wheels/doors/hinges (drivable, no surgery). Sedan/lorry(mini-truck)/
bike already in game + credited. Author caveat: textures "partly
AI-assisted" — flag before pick. Preview URLs below are from the
source page, verified by drive64/68/70 lanes; subject = filename/alt
on source page (this lane did not re-download thumbnails).

![City hatchback](https://www.digiboy.in/downloads/calicut-3d/thumbs/hatchback.webp)
- **Hatchback 22,176 tris** — missing #28 P1 class.
![Police jeep](https://www.digiboy.in/downloads/calicut-3d/thumbs/police-jeep.webp)
- **Police jeep 24,272 tris** — #28 P1 jeep, repaint civilian Haryana.
![Private bus](https://www.digiboy.in/downloads/calicut-3d/thumbs/private-bus.webp)
- **Private bus 42,742 tris** — #28 P1 bus; heaviest, LOD1/2 in traffic.
![KSRTC bus](https://www.digiboy.in/downloads/calicut-3d/thumbs/ksrtc-bus.webp)
- **KSRTC bus 48,474 tris** — repaint Haryana Roadways; budget risk.
![Utility SUV](https://www.digiboy.in/downloads/calicut-3d/thumbs/suv.webp)
- **SUV 20,588 tris** — Bolero/Scorpio class, arguably replaces Tacoma role.
- Lorry 22,002 tris also available (in-game lorry is the mini truck).
Source: https://www.digiboy.in/campaigns/calicut-3d-models
- **Exact choice:** which of hatchback/jeep/private bus/KSRTC bus/
  SUV/lorry. **Recommended minimum: hatchback + jeep + private bus**
  (lighter than KSRTC) completes #28 P1 built .5→1; proven stays .5
  until seating/hands proof + Ratin drives in Chrome. Each needs
  rust pass + licence screenshot. Bus tris are the #11 budget risk.

## 3. Mixamo vs CMU (walk/run realism)
Current Walk_Loop is hand-authored procedural FK, 4 key poses mirrored,
zero velocity at 8 keys/cycle, no foot plant — tuning cannot fix it
(walkfix/w4). Hero rig: 22 bones, Mixamo-style names, no fingers.
- **Mixamo:** free with Adobe ID (needs Ratin's sign-in in his Chrome;
  upload-ready FBX already prepared in drive11-baloch/mixamo, never
  uploaded). Royalty-free commercial use, no credit required, **raw
  files may not be redistributed** (public-repo trap, as §1). Clean
  loopable in-place clips, auto-rigger option adds finger bones but
  breaks satchel/weights — recommended path is retarget clips onto
  existing 22-bone rig (proven world-delta method exists). No
  bicycle/riding clip expected.
- **CMU Mocap Database:** free for all uses incl. commercially sold
  products, may copy/modify/redistribute, **may not resell data even
  converted**; acknowledgement requested (mocap.cs.cmu.edu, NSF
  EIA-0196217). No account needed, raw BVH, per-subject skeletons,
  noisy hand/toe joints, no loop points — more cleanup/retarget work,
  but no sign-in and redistribution-safe for the public repo.
- **Exact choice:** (a) Mixamo — Ratin signs in once in Chrome, team
  downloads Walk/Run/Idle (+talk/carry), retargets; fastest quality;
  raw clips kept out of public repo. (b) CMU — no account, slower
  cleanup, repo-safe. Recommendation: **(a) Mixamo**, CMU fallback if
  sign-in is a blocker. Either way expect kurta/shawl weight repaint
  after first extremes render; grip finger-curl impossible on 22-bone
  rig regardless of clip.

## 4. Haveli: parametric (ours) vs Mint
- **Parametric/ours:** architecture-proof/haveli-rusty.png viewed this
  lane — picture DOES show a haveli: 2-storey facade, jali screens,
  chhatris, arched darwaza, forecourt with charpai/pots, rusty palette
  matching anchor. But clay/low-detail, and drive70 interior frame is
  sparse (rug, table, HUD occluding ~half). Enterable darwaza→hall
  already gated in tests (14/14 dwellings). Full darwaza→courtyard→
  stairs→rooms at master-plan level is unproven.
- **Mint "Indian Haveli Mansion":** CC0 1.0, 19,176 tris, 2.7 MB GLB,
  AI-generated (Mint Modeler), static single fused mesh, normalised
  ~1.9 m bounds (rescale ~8–10×), **closed shell — not enterable**,
  no courtyard/stairs/rooms. Collection page verified 2026-12-23:
  https://mint.gg/free-3d-models/collection/indian-cultural-architecture/realistic
  **Picture not visually verified this lane** (no direct preview URL
  extracted) — do not claim it looks like a Haryana haveli until shown.
- **Exact choice:** (a) parametric build (enterable, theme-matched,
  more work, clay risk) — recommended for the playable haveli;
  (b) Mint as non-enterable landmark/dressing only, after picture
  shown; (c) both: parametric playable + Mint distant dressing.
  Mint can never satisfy "character goes inside" alone.

## Decision sheet for Ratin (4 answers)
1. Animals: horse+bull / horse only / no. (Re-show picture first.)
2. Digiboy: hatchback+jeep+private bus (recommended) / other subset / none.
3. Mocap: Mixamo sign-in / CMU no-account.
4. Haveli: parametric / Mint dressing / both.
Nothing downloads on silence. On any pick: his Chrome, licence
screenshot, structure/seating verification, rust pass, in-scene
screenshot vs anchor, then integrate.
