# Drive70 lane14 — recount audit + asset decision pack

Report-only, local only. Shared repo NOT edited. Nothing
downloaded/purchased/pushed. No multiplayer. Opus 5.5 has NOT run.
Headless ≠ feel/FPS/sound/touch; Gate0 UNPASSED until Ratin drives
in real Chrome.

Anchor verified 2026-12-23: repo `hidden_files/drive35/integrator/repo`
HEAD `efeb533` ("Drive68 integrator: ENTRY sedan mirror lane11
seat/lean") = label commit `bc205f0` Drive68+walkfix + 4 integrator
commits (`7e817ff` lamp harness, `5bdc239` canal switchback pin,
`eb03683` canalTraverse reverse-escape, `efeb533` sedan mirror).
HUD label `Drive68+walkfix` confirmed in `rebuild/src/main.ts:8454`,
`hud.test.ts`, `tools/regression-guard.test.mjs`. Drive69 patches are
scratch-only, none integrated. `integrate-all/STATUS.md` is stale
(last entry: Drive67 integration + Drive68 spawn) — git log + lane
reports are the source. Scoring law unchanged: 1/.5/0; proven =
test/guard/probe in `npm test` chain or measured number, criterion
headless-provable. Sources: drive69/lane12-recount (52% built 33/64,
38% proven 24.5/64, gates 0/8, unchanged 6 drives), drive68/lane16.

## A. Recount — still unchanged; Drive69/70 queue repeats the cause

**Built 33.0/64 = 52%. Proven headless 24.5/64 = 38%. Gates 0/8.**
Nothing at HEAD `efeb533` crosses a boundary vs drive69/lane12: the
4 post-label integrator commits are fixes/pins inside existing .5s
(canal reverse-escape strengthens #10's near-cross, does not archive
the per-class ford proof). Stricter range 32.0–33.0 built stands
(#32 animals built-1 fragile — clay form; #52 modules .5 generous —
`main.ts` still 8,607 lines). 9 built-zeros unchanged: #12 FPS,
#14 capture kit, #15 pitch, #18 Ring2, #19 no-dead-cell, #23 named
routes, #29 P2 vehicles, #37 P2 people, #48 weather. Never quote
any-presence 55/64 = 86%.

**Queue-shape finding (the actual blocker):** neither Drive69
(lanes 01–12: walkrun/animals/steering/truck/houses/horse/seating/
camera/speed/props/tester/recount) nor Drive70 so far (walkrun/
horse/animals/steering/truck/houses/canal/camera/props/seating/
crops/tester/audio/perf) contains an evidence lane for #5, #64 or
#59 — the three cheapest crossings, specified in full in
drive69/lane12 §B–C. If Drive69+70 integrate as queued, the headline
will be unchanged for the **8th consecutive drive** (63–70) despite
real fixes. This lane is report-only; the fix is one integrator
assignment, below. Drive69 lane11-tester did capture 4 frames
(spawn/idle/walk PASS, run FAIL slidePct 28 / plantW) — partial
evidence, not the #14 kit (no 60s loop, no worst-frame archive,
harness fix still scratch: HEAD `tools/capture-drive43.mjs` still
carries the brittle literal `shadow512` anchor).

### The single next fix that crosses a boundary

**One evidence lane: #64 proven .5→1 first (guaranteed), #5 proven
.5→1 in the same lane.** If literally one item: **#64** — near-zero
risk, hours, no gameplay change, no screenshots, no Ratin decision.
Verified gap at HEAD `efeb533`: `tools/surface-gate.mjs` is in the
`npm test` chain but is exactly 4 regexes, skips `world/height.ts`
and all tests; known unseen second tables (`ui/tyreScratch.ts:151`
`SURFACE` audio voice, `world/seats.ts:54` `CHARPAI_SURFACE`).
Win condition (drive69/lane12 §B, unchanged): (1) widen bans to any
surface-keyed table / grip-roll-drag table / re-derived rect list
outside `world/height.ts`, explicit allowlist with reasons;
(2) positive assert physics consumers import `surfaceAt`/`SURFACES`
from `world/height.ts`; (3) self-test: planted-mirror fixture must
exit 1; (4) archive grep audit with the drive. **+0.5 proven →
25.0/64 = 39%.**

**#5 in the same lane** (verified gap at HEAD): `tools/
material-census.mjs` in chain, but `PEOPLE` = hero + 5 NPCs only;
11 of 17 shipped GLBs uncensused (auto, bike, cycle, dakghar,
house-a, lorry, pickup, scooter, sedan, tractor, truck);
`VEHICLES` seated rows 6/9 (sedan/lorry/bike missing — the three
Digiboy vehicles). Win condition: census all 17 GLBs with
directory-vs-table completeness assert, add sedan/lorry/bike seated
rows, same white-risk law, named per-material pale exemptions only,
`--json` archived with bundle sha. Risk: may surface real white-risk
materials — fixing a base colour is still evidence-lane work; do
not weaken thresholds. **#5+#64 together: +1.0 proven → 25.5/64 =
40%**, the first headline movement since Drive62.

### Ranked queue for the integrator (distance order)

1. **#64 proven .5→1** — above. Assign now; do not wait for Drive71.
2. **#5 proven .5→1** — same lane as #64.
3. **#59 built+proven .5→1** — photosensitivity flash-rate/luminance
   audit script + touch-crowding frame; last named gap, no audit
   script exists at HEAD.
4. **#14 built+proven 0→.5** — lift lane15/drive69-tester regex-
   generic anchor into `tools/capture-drive43.mjs`, run on Drive68
   bundle in a load window: 5 stills + 60s loop + worst frame
   archived. Unblocks #6/#3/#13 and every gate conversation.
   Drive70 lane13-tester is the natural owner — task it with the
   kit definition, not just frames.
5. **#6 proven 0→.5** — scripted 8-angle×distance house matrix on
   the #14 harness; 14/14 dwellings enterable, matrix is only gap.
6. **#10 proven .5→1** — archive per-class ford/canal table (fwd+rev,
   dwell, stuck-by-design classes named; HEAD `eb03683` reverse-
   escape included) + ford capture from #14 run.
7. **#23 built+proven 0→.5** — name 8 routes over existing ~1.60km
   tracks, par times from mission best-times, tapri board + test.
8. **#28 built .5→1** — Digiboy decision (§B2); Ratin pick pending.
9. **#11 proven 0→.5** — cut ~7+ spawn draws / ~21k worst-pose tris
   (drive68 lane14 estimate), then real renderer.info worst frame.
   Highest Gate0 value of any single crossing.
10. **#25 .5→1** 8-angle cull build-fail (with #6); **#38 .5→1**
    birds 7→≤3 draws (test currently pins the failure); **#3 .5→1**
    FK probe + screenshot matrix; **#57 .5→1** paired with #11 only.

Not close, do not promise: #12 (Ratin's Chrome), #52 refactor,
#18/#19/#29/#37, #35, #48, #60 licence screenshots, any realism
crossing (walk/animals — §B picks pending Ratin, nothing downloaded).

## B. Asset decision pack — picture-first, exact pending decisions

Nothing below is downloaded. Both decisions are Ratin's; the team
must not download on silence. On any pick: download in his Chrome,
licence screenshot (#60), structure/seating verification, dust/rust
pass to the Yadro anchor, in-scene screenshot vs anchor, then
integrate.

### B1. Quaternius CC0 horse + bull — shown 2026-12-22, NO ANSWER

- **What:** Quaternius CC0 animated horse and bull (free, no credit
  legally required; credit anyway). Picture shown to Ratin
  2026-12-22 07:54 GMT; **no answer yet** (memory + drive64/66 lane
  reports: "Quaternius pick untouched / awaiting his pick").
- **Why it matters:** current horse/cow/buffalo are procedural clay —
  Ratin's verdict "shit" 2026-12-22; #32 built-1 fragile, #34 horse
  .5/.5, form realism is the ceiling no tuning lane can cross.
  Behaviour (herd, flee, gallop 60 km/h, jump) already exists and
  would retarget onto the rigged model.
- **Caveat to state with the picture:** there is no buffalo in the
  pick — the bull would stand in for buffalo, labelled interim bull
  in credits/HUD honesty, until/unless a real buffalo is found.
  Style is clean low-poly; needs dust/rust recolour to sit with the
  rusty anchor, judged in-scene before integration.
- **Exact decision needed from Ratin (one of):** (a) yes — download
  horse+bull, bull-as-interim-buffalo accepted; (b) horse only;
  (c) no — keep procedural / find another source. Until he answers,
  animals stay clay and #32/#34 do not move. Re-show the picture;
  do not re-ask without it.

### B2. Digiboy Calicut CC BY 4.0 — 3 already in, 9 pictured, pick pending

Already integrated + credited in `CREDITS.md` (both copies): sedan
(Kerala taxi), lorry (Kerala mini truck), bike (Kerala motorcycle)
— "Calicut 3D Pack by Digiboy (digiboy.in), CC BY 4.0". The pack is
**12 vehicles**, GLB, metres, +Z forward, textures embedded, 3 LODs
each, wheels/doors/hinges as separate parts (drivable without
surgery). Author caveat: textures "partly AI-assisted" — flag before
pick. Source: https://www.digiboy.in/campaigns/calicut-3d-models
Drive68 lane16 pictured the remaining nine (five new to Ratin:
hatchback, police jeep, private bus, KSRTC bus, SUV). Pictures first:

![City hatchback](https://www.digiboy.in/downloads/calicut-3d/thumbs/hatchback.webp)
- **City hatchback — 22,176 tris.** The #28 P1 hatchback, missing
  from fleet. https://www.digiboy.in/downloads/calicut-3d/thumbs/hatchback.webp

![Police jeep](https://www.digiboy.in/downloads/calicut-3d/thumbs/police-jeep.webp)
- **Police jeep — 24,272 tris.** #28 P1 jeep; repaint civilian
  Haryana (licence allows). https://www.digiboy.in/downloads/calicut-3d/thumbs/police-jeep.webp

![Private bus](https://www.digiboy.in/downloads/calicut-3d/thumbs/private-bus.webp)
- **Private bus — 42,742 tris.** #28 P1 bus class; LOD1/2 in
  traffic. https://www.digiboy.in/downloads/calicut-3d/thumbs/private-bus.webp

![KSRTC bus](https://www.digiboy.in/downloads/calicut-3d/thumbs/ksrtc-bus.webp)
- **KSRTC bus — 48,474 tris.** Repaint Haryana Roadways colours.
  https://www.digiboy.in/downloads/calicut-3d/thumbs/ksrtc-bus.webp

![Utility SUV](https://www.digiboy.in/downloads/calicut-3d/thumbs/suv.webp)
- **Utility SUV — 20,588 tris.** Bolero/Scorpio-class village SUV.
  https://www.digiboy.in/downloads/calicut-3d/thumbs/suv.webp

![Kerala taxi](https://www.digiboy.in/downloads/calicut-3d/thumbs/taxi.webp)
- **Kerala taxi (sedan) — 15,744 tris** — already in game as sedan;
  re-shown per picture-for-every-candidate rule.
  https://www.digiboy.in/downloads/calicut-3d/thumbs/taxi.webp

![Lorry](https://www.digiboy.in/downloads/calicut-3d/thumbs/lorry.webp)
- **Lorry — 22,002 tris** — pack lorry (in-game lorry.glb is the
  mini truck). https://www.digiboy.in/downloads/calicut-3d/thumbs/lorry.webp

![Mini truck](https://www.digiboy.in/downloads/calicut-3d/thumbs/mini-truck.webp)
- **Mini truck — 22,196 tris** — already in game as lorry.glb.
  https://www.digiboy.in/downloads/calicut-3d/thumbs/mini-truck.webp

![Commuter motorcycle](https://www.digiboy.in/downloads/calicut-3d/thumbs/motorcycle.webp)
- **Commuter motorcycle — 18,606 tris** — already in game as
  bike.glb (Splendor-class, #28 P1 bike).
  https://www.digiboy.in/downloads/calicut-3d/thumbs/motorcycle.webp

Also in pack, lower priority (fleet has auto+scooter): auto-rickshaw
12,400 / commuter scooter 12,352 / ambulance 27,138 tris.
Alternative bus lead (appendix, no extractable picture): Innerscene
CC0 state-transport bus 11m — only if Ratin wants to view it in its
viewer with us. Rejected, do not re-show: Mint CC0 fused meshes,
Kenney/Quaternius-cars/itch toy packs, Sketchfab 833k–2.6M-tri
jeeps, Vinish hero-weight, Paprika3d aggregator (drive68 lane16 §B3).

- **Exact decision needed from Ratin:** which of hatchback / jeep /
  private bus / KSRTC bus / SUV / lorry (if any) to download.
  Recommended minimum pick: **hatchback + jeep + one bus** — that
  completes #28 P1 vehicles (built .5→1) in one decision; proven
  stays .5 until seating proof + Chrome. Each added vehicle needs
  seating/hands proof (lane11 method) + rust pass + licence
  screenshot; bus tris are the #11 budget risk (use LODs).
- **Nothing downloaded.** Until he picks, #28 stays .5/.5.

## C. Bottom line

**52% built (33/64), 38% proven headless (24.5/64), gates 0/8,
Gate0 unpassed**, HEAD `efeb533` Drive68+walkfix — unchanged 6
drives, on track for 8 if the queue doesn't change. The single
next fix that crosses a boundary is not another feel lane: it is
one evidence lane doing **#64 then #5** (+1.0 proven → 40%), then
#59, then the #14 kit unlocking #6/#10. The two Ratin decisions
that unlock realism/content crossings — Quaternius horse+bull
(shown 2026-12-22, unanswered) and Digiboy hatchback/jeep/bus —
need the pictures re-shown with the exact choices in §B; nothing
downloaded on silence.
