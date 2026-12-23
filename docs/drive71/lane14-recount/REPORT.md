# Drive71 lane14 — recount audit (denominator 64, gates 0/8)

Report-only, local only. Shared repo NOT edited. Nothing
downloaded/purchased/pushed. No multiplayer. **Opus 5.5 has NOT run.**
Headless ≠ feel/FPS/sound/touch; **Gate0 UNPASSED** until Ratin drives
in real Chrome. Sources: `drive70/lane14-recount-assets/REPORT.md`,
`integrate-all/STATUS.md` tail (ends at Drive69 bundle ~13:40 GMT —
stale re Drive70; git log is the source), repo
`hidden_files/drive35/integrator/repo` read directly.

## Anchor verified 2026-12-23 ~13:44 GMT

- Task anchor `3063467` ("Drive70 lane16-perf-hud + label
  Drive70+walkfix single BUILD_LABEL source + wire Drive70 tests")
  is present; HEAD has since moved **one commit** to `ac19bd4`
  ("Drive70 integrator: regression guard BUILD_LABEL single source",
  1 file: `tools/regression-guard.test.mjs`). Working tree clean.
- **Single BUILD_LABEL verified:** exactly one definition,
  `rebuild/src/ui/hud.ts:19` `export const BUILD_LABEL =
  'Drive70+walkfix';`. `main.ts:100` imports it, `main.ts:8535`
  passes `buildLabel: BUILD_LABEL` (no literal); regression guard
  asserts both plus no literal in main and hud.test fixture uses
  BUILD_LABEL. The stale-HUD-label failure of Drive65/66 is now
  structurally guarded — a real fix, but inside an existing item,
  not a boundary crossing.
- Drive70 integrated: lanes 01–12, 15, 16 (commits `a3f9cac`..
  `3063467`); lane13-tester report-only (shot the Drive67 bundle —
  nothing newer existed), lane14 report-only. Drive69's 5 patch
  lanes also integrated (`b7c310e`..`52677a7` incl. pin fixes).
- **No Drive70 bundle yet** in `integrate-all/` (latest HTML is
  `ram-ram-gate0-drive69.html`); panel version/load UNCONFIRMED.
  Do not claim Drive70 is playable in-panel until bundle + verbatim
  install + label check are reported.

## A. Recount — unchanged for the 8th consecutive drive (63–70)

**Built 33.0/64 = 52%. Proven headless 24.5/64 = 38%. Gates 0/8.**
Scoring law unchanged (1/.5/0; proven = test/guard/probe in the
`npm test` chain or measured number, criterion headless-provable).
Drive69+70 integration crossed no boundary vs drive70/lane14 —
exactly as that report predicted ("on track for 8 if the queue
doesn't change"). All Drive70 lanes were feel/fix lanes inside
existing .5s (walkrun, horse, animals, steering, truck, houses,
canal, camera, speedfeel, props, seating, crops, audio, perf-hud);
none was an evidence lane for #5, #64 or #59. New tests wired
(drive70TapPedal/Camera/Speed/CanalBank, props70, seatingDrive70)
strengthen existing .5s, they do not complete any criterion.

Gaps re-verified at HEAD `ac19bd4`, unchanged from drive70/lane14:

- **#64** `tools/surface-gate.mjs` still exactly 4 regex bans (25
  lines), skips `world/height.ts` and all tests; unseen second
  tables still present (`ui/tyreScratch.ts:151` `SURFACE`,
  `world/seats.ts:54` `CHARPAI_SURFACE`).
- **#5** `tools/material-census.mjs`: `PEOPLE` = hero + 5 NPCs only;
  `VEHICLES` = 6 (cycle/scooter/tractor/auto/pickup/truck) — sedan,
  lorry, bike seated rows still missing; 11 of 17 shipped GLBs
  still uncensused. GLB count still **17** (nothing downloaded).
- **#59** no photosensitivity flash-rate/luminance audit script
  exists (only a fog-rate cap comment in `main.ts:2503`).
- **#14** `tools/capture-drive43.mjs:126` still carries the brittle
  literal `shadow512` anchor; no 5-stills + 60s loop + worst-frame
  kit archived. Screenshots still owed worst-first.
- Stricter range stands: 32.0–33.0 built (#32 animals built-1
  fragile — clay form; #52 modules .5 generous — `main.ts` now
  8,689 lines, grew). 9 built-zeros unchanged: #12 FPS, #14 capture
  kit, #15 pitch, #18 Ring2, #19 no-dead-cell, #23 named routes,
  #29 P2 vehicles, #37 P2 people, #48 weather. Never quote
  any-presence 55/64 = 86%.

**Queue-shape change (first in 8 drives):** Drive71 as spawned
includes `lane01-evidence` and `lane13-tester` alongside the feel
lanes (02/04/05/06/07/08/09/10/11/15/16). If lane01-evidence is
scoped to the win conditions below, Drive71 is the first drive
that can move the headline. This lane's job is to hold it to them.

## B. Ranked boundary queue (distance order, win conditions)

1. **#64 proven .5→1** — widen surface-gate bans to any
   surface-keyed / grip-roll-drag table / re-derived rect list
   outside `world/height.ts` with explicit allowlist + reasons;
   positive assert physics consumers import `surfaceAt`/`SURFACES`
   from `world/height.ts`; planted-mirror self-test must exit 1;
   archive grep audit. **+0.5 proven → 25.0/64 = 39%.** Near-zero
   risk, no gameplay change, no Ratin decision. Drive71
   lane01-evidence, first.
2. **#5 proven .5→1** — same lane: census all 17 GLBs with
   directory-vs-table completeness assert, add sedan/lorry/bike
   seated rows, same white-risk law, named per-material pale
   exemptions only, `--json` archived with bundle sha. May surface
   real white-risk materials — fix base colours, do not weaken
   thresholds. **#5+#64: +1.0 proven → 25.5/64 = 40%**, first
   headline movement since Drive62.
3. **#59 built+proven .5→1** — photosensitivity flash-rate/
   luminance audit script + touch-crowding frame; no audit script
   exists at HEAD.
4. **#14 built+proven 0→.5** — regex-generic anchor into
   `tools/capture-drive43.mjs`, run on the Drive70 bundle once it
   exists: 5 stills + 60s loop + worst frame archived. Unblocks
   #6/#3/#13 and every gate conversation. Drive71 lane13-tester
   owns the kit definition, not just frames.
5. **#6 proven 0→.5** — scripted 8-angle×distance house matrix on
   the #14 harness; 14/14 dwellings enterable, matrix is only gap.
6. **#10 proven .5→1** — archive per-class ford/canal table (fwd+rev,
   dwell, stuck-by-design classes named; Drive68/69/70 canal work
   included) + ford capture from #14 run.
7. **#23 built+proven 0→.5** — name 8 routes over existing ~1.60km
   tracks, par times from mission best-times, tapri board + test.
8. **#28 built .5→1** — Digiboy decision (§C2); Ratin pick pending.
9. **#11 proven 0→.5** — cut spawn draws/tris, then real
   renderer.info worst frame. Highest Gate0 value of any single
   crossing.
10. **#25 .5→1** 8-angle cull build-fail (with #6); **#38 .5→1**
    birds 7→≤3 draws (test currently pins the failure); **#3 .5→1**
    FK probe + screenshot matrix; **#57 .5→1** paired with #11 only.

Not close, do not promise: #12 (Ratin's Chrome), #52 refactor,
#18/#19/#29/#37, #35, #48, #60 licence screenshots, any realism
crossing (walk/animals — §C picks pending Ratin).

## C. Asset decisions pending Ratin — nothing downloaded

GLB count 17 and `CREDITS.md` (both copies) confirm: only the 3
already-integrated Digiboy vehicles are in; no Quaternius horse/bull,
no further Digiboy vehicles. Team must not download on silence. On
any pick: download in his Chrome, licence screenshot (#60),
structure/seating verification, dust/rust pass to the Yadro anchor,
in-scene screenshot vs anchor, then integrate.

### C1. Quaternius CC0 horse + bull — shown 2026-12-22, NO ANSWER

Picture shown 2026-12-22 07:54 GMT; no answer yet. Current
horse/cow/buffalo are procedural clay (Ratin: "shit" 2026-12-22);
#32 built-1 fragile, #34 horse .5/.5 — form realism is the ceiling
no tuning lane crosses; behaviour (herd, flee, gallop, jump) exists
and would retarget. Caveat: no buffalo in the pick — bull stands in
for buffalo, labelled interim bull; clean low-poly needs dust/rust
recolour, judged in-scene. **Exact decision needed:** (a) yes —
horse+bull, bull-as-interim-buffalo accepted; (b) horse only;
(c) no — keep procedural / find another source. Re-show the picture;
do not re-ask without it. (Note: existing NPC GLBs are already
Quaternius derivatives per CREDITS.md — that is separate and already
credited; the pending pick is only horse+bull.)

### C2. Digiboy Calicut CC BY 4.0 — 3 in, 9 pictured, pick pending

In game + credited: sedan (Kerala taxi), lorry (mini truck), bike
(motorcycle) — "Calicut 3D Pack by Digiboy (digiboy.in), CC BY 4.0".
Pack = 12 vehicles, GLB, metres, +Z forward, embedded textures,
3 LODs, separate wheels/doors. Author caveat: textures "partly
AI-assisted" — flag before pick. Source:
https://www.digiboy.in/campaigns/calicut-3d-models
Pictures (full pack pictured in drive70/lane14 §B2; re-show before
asking): hatchback 22,176 tris (missing #28 P1 class), police jeep
24,272 (repaint civilian Haryana), private bus 42,742, KSRTC bus
48,474 (repaint Haryana Roadways), SUV 20,588, lorry 22,002; lower
priority auto-rickshaw 12,400 / scooter 12,352 / ambulance 27,138.
**Exact decision needed:** which of hatchback / jeep / private bus /
KSRTC bus / SUV / lorry (if any) to download. Recommended minimum:
**hatchback + jeep + one bus** completes #28 P1 (built .5→1);
proven stays .5 until seating proof + Chrome. Bus tris are the #11
budget risk — use LODs. Until he picks, #28 stays .5/.5.

## D. Bottom line

**52% built (33/64), 38% proven headless (24.5/64), gates 0/8,
Gate0 unpassed**, HEAD `ac19bd4` (anchor `3063467` + 1 guard
commit), label `Drive70+walkfix` single-sourced and guarded —
headline unchanged 8th consecutive drive because Drive69/70 queues
contained no evidence lane. Drive71 lane01-evidence is the first
queue that can break it: hold it to **#64 then #5** (+1.0 proven →
40%), then #59, then the #14 kit (lane13-tester) unlocking #6/#10.
Drive70 bundle/panel install still owed before any playable claim.
Two Ratin decisions unlock realism/content crossings — Quaternius
horse+bull (shown 2026-12-22, unanswered) and Digiboy
hatchback/jeep/bus — pictures re-shown with the exact choices in §C;
nothing downloaded on silence.
