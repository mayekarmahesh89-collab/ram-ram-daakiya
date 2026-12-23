# Drive72 lane12 — RECOUNT/GATES vs Master Plan v2 (64 items) after Drive70 + Ratin verdict

Report-only, read-only except this lane folder. Shared repo/panel NOT
edited. No GitHub, no panel edits, nothing downloaded/purchased.
**Opus 5.5 has NOT run** — plainly, again; no big/strategic call in
this report is settled under Ratin's Opus rule.
Headless ≠ feel/FPS/sound/touch.

Sources: `integrate-all/STATUS.md` (ends 2026-12-23 14:12 GMT,
Drive71 partial — stale re panel/verdict after that),
`drive71/lane14-recount/REPORT.md`, `drive71/lane01-evidence/REPORT.md`,
plus drive71 lane04/06/08/13/15 reports for boundary checks, base item
table drive66/lane12 corrected drive67/lane16, repo HEAD read directly.
Ratin verdict as supplied to this lane: **Gate0 failed again in
effect — driving / camera / sedan / Tacoma.** No further verdict
detail was supplied; none is invented here. Tacoma = the pickup
(`pickup.glb`, "Toyota Tacoma TRD" per CREDITS.md).

## Anchor verified 2026-12-23 ~17:15 GMT

- Repo HEAD `4c17247` ("Drive70 integrator: restore lane02 saddle
  sync…"), label `Drive70+walkfix` single-sourced. **Drive71 patches
  are NOT integrated** — every Drive71 crossing below is scratch-only
  until an integrator lands it and the full chain goes green.
- Latest bundle in `integrate-all/` is
  `ram-ram-gate0-drive70.html` (5,930,022 B, sha256 `1be99fb6…`,
  zero-fetch). STATUS last verified panel = Drive69 verbatim, audit
  load FAILED/timeout; Drive70 panel install was still owed at
  14:12. This lane does not claim which build Ratin drove — only
  that his verdict, as supplied, fails Gate0 in effect again.
- **Full `npm test` is NOT green at Drive70 HEAD:** `trace.test`
  3 FAIL (yaw cliff, camera shake rollWall=rollOpen, pull-out
  18.61 m/s). Drive71 lane04 A/B root-caused all three as
  **Drive70-caused** (yaw cliff ← Drive70 lane04 steering; shake +
  pull-out ← Drive70 lane08 camera; real defects, do not relax the
  gates). Lane01's "pre-existing" meant pre-existing vs its own
  patch on base `3063467` (already Drive70) — not pre-Drive70.
  Both statements reconcile; the regression is Drive70's.

## Headline — denominator unchanged, gate failed again

| Measure | Score | % of 64 |
|---|---|---|
| Built | **33.0 / 64** (11 full + 44 partial + 9 zero) | **52%** |
| Proven headless | **24.5 / 64** (5 full + 39 half + 20 zero) — **frozen/conditional, see below** | **38%** |
| Gates | **0 / 8** | 0% |
| Gate0 | **UNPASSED — failed again in effect on Ratin's verdict** (driving/camera/sedan/Tacoma) | — |

Scoring law unchanged: 1/.5/0 per item; proven = test/guard/probe in
the `npm test` chain or a measured number, criterion
headless-provable. Stricter built range stands at 32.0–33.0
(#32 animals built-1 fragile — clay form; #52 modules .5 generous —
`main.ts` 8,689 lines at Drive70 and growing). Full-items-only built
is 11/64 = 17%. Never quote any-presence 55/64 = 86%.

**Why the verdict does not move the % — and why it still matters
more than the %:** every item the verdict touches was already scored
.5/.5, i.e. the denominator already said "half-built, half-proven,
feel unjudged." Ratin has now judged the feel: it fails. That
converts "unjudged" into "judged and rejected" inside #1 steering/
drift, #2 braking, #27/#28 fleet (Tacoma pickup, Digiboy sedan),
#30 per-vehicle identity — no boundary was crossed in either
direction, but no one may now describe those .5s as "awaiting
confirmation." They are confirmed insufficient. **Camera has no
denominator item at all** — a real blind spot in the 64: camera
quality hides inside #1/#3/#30/#59 adjacency and earns/loses
nothing. The trace shake/pull-out FAILs are the headless shadow of
exactly what Ratin felt; headless and his screen agree this time.

**Proven 24.5 is frozen, not re-earned at Drive70:** with
`trace.test` failing 3rd in the chain, the chain does not run
end-to-end, so "proven = in the chain" is currently stale for every
item whose proof sits downstream of trace. This lane does not
downgrade items one-by-one (no precedent, and most proofs pass
standalone), but the honest label until trace is fixed and one
full-chain exit-0 run exists is **24.5 conditional**. Drive70
shipped a driving/camera regression and the % did not move — proof
the headline is insensitive to exactly the thing Ratin judges.

Remaining to 100%: built missing **31.0 points** (44 partials × .5
= 22, plus 9 zeros); proven missing **39.5 points** (39 halfs × .5
= 19.5, plus 20 zeros). 9 built-zeros unchanged: #12 FPS, #14
capture kit, #15 pitch, #18 Ring2, #19 no-dead-cell, #23 named
routes, #29 P2 vehicles, #37 P2 people, #48 weather.

## Item table (B = built, P = proven headless, at Drive70 HEAD 4c17247)

### A. Gate0 contract — subtotal 7.0 / 5.0 of 12
| # | Item | B | P | Missing / verdict note |
|---|------|---|---|---|
| 1 | Steering/drift recovery ≤0.7s steady radius | .5 | .5 | Arcade, no Pacejka/drivetrain; **Ratin: driving fails**; trace yaw-cliff FAIL is Drive70-caused |
| 2 | Braking/weight transfer, loaded≠empty | .5 | .5 | 3-surface instrumented runs not archived; feel rejected with driving |
| 3 | Seated IK <1.5cm, all vehicles, side+rear matrix | .5 | .5 | Modelled ±35mm; FK probe + screenshot matrix absent; seated hero invisible in drive70 shots |
| 4 | Foot hover <0.5cm, stride phase-locked | .5 | .5 | Run airborne ~52% vs human 30–45%; walk/run realism unjudged-to-rejected |
| 5 | Zero untextured-white states, material census | 1 | .5 | Census covered 6/17 GLBs, seated 6/9 at HEAD; **lane01 fix scratch-only (§Next)** |
| 6 | Houses: zero overlap/vanish, 8-angle×distance matrix | .5 | 0 | 14/14 enterable; matrix absent at HEAD; **lane06 analytic matrix scratch-only** |
| 7 | Enterable Dakghar interior (+houses) | 1 | .5 | 14/14 dwellings; haveli interior screenshot FAIL (drive70 tester) |
| 8 | Penetration probe zero on proof triangle | .5 | .5 | Handpump/dung/haystack/poles still wall some classes |
| 9 | Step-up 0.35m bunds/steps, blocked on walls | 1 | 1 | — |
| 10 | Ford crossable per class, no invisible wall | .5 | .5 | Reverse-out exists since Drive68; per-class ford table/video not archived; canal scooter not stuck (drive70 shots) |
| 11 | Worst frame ≤300k tris / ≤130 avg draws | .5 | 0 | Full-frame estimate 135–139 draws / ~306k tris (lane15) — over cap; 81/238k is world-only, do not quote it as the frame |
| 12 | ≥60 FPS mid-tier desktop, real Chrome | 0 | 0 | Only Ratin's Chrome can prove; unmeasured |

### B. Opening, capture, pitch — 1.0 / 0.5 of 3
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 13 | Sixty-second opening, 5 beats, no popups | 1 | .5 | No uncut real-Chrome capture |
| 14 | Capture kit per gate (5 stills + 60s loop + worst frame) | 0 | 0 | Lane13 hardened the harness (scratch); 8/14 frames on Drive69 bundle, no kit archived |
| 15 | Public pitch / release page | 0 | 0 | Plan text only |

### C. World, map, off-road — 4.0 / 3.0 of 11
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 16 | Ring0 core 200×160 content density | .5 | .5 | 43 grandfathered density violations pinned |
| 17 | Ring1 fields/canal 450×450 | .5 | .5 | Content sparse |
| 18 | Ring2 district 800×800 | 0 | 0 | Comment only |
| 19 | No dead cell: landmark+secret per 100m chunk | 0 | 0 | Guard ≠ content |
| 20 | Diegetic edges (hills/canal/railway/toll/mustard) | .5 | 0 | Railway/toll/hills unverified |
| 21 | 1.83km twin-rut track network | .5 | .5 | ≈1.60km measured; twin-rut visual unproven |
| 22 | 11-surface grip table, canonical surfaceAt | .5 | .5 | 14 kinds; johad/rocky geography thin |
| 23 | 8 named routes + par times + tapri board | 0 | 0 | Mission best-times only |
| 24 | Undulation/terraces/camber, visual=physics furrow | .5 | .5 | Terraces/camber partial |
| 25 | House bounding audit / cull build-fail tooling | .5 | .5 | 8-angle cull build-fail absent |
| 26 | Haryana detail set (toka/kup/uple/bijuka/Sintex/…) | .5 | 0 | Full set unverified |

### D. Vehicles — 2.5 / 2.0 of 5
| # | Item | B | P | Missing / verdict note |
|---|------|---|---|---|
| 27 | P0: 6 existing + variants (paint/lamps) | 1 | .5 | **Tacoma (pickup) named in verdict** — presence ≠ feel |
| 28 | P1: hatchback, Splendor, jeep, Roadways bus | .5 | .5 | Sedan + bike in; hatchback/jeep/bus missing (Digiboy pick pending); **sedan named in verdict** |
| 29 | P2: tempo, e-rickshaw, bullock cart, cycle rickshaw, jugaad | 0 | 0 | Fleet 9/15 plan vehicles |
| 30 | Per-vehicle identity, enter/exit 0.85–1.35s, lamps, rubber tyres | .5 | .5 | Identity/feel rejected for sedan+Tacoma at minimum; enter/exit timing unproven |
| 31 | Parcel changes how vehicle drives (eggs/atta/hen) | .5 | .5 | Egg/hen specifics partial |

### E. Animals, people, birds — 4.5 / 3.5 of 9
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 32 | P0 animals: buffalo immovable, goats scatter, dogs chase | 1 | .5 | **Fragile 1:** behaviour met, form procedural clay (Ratin: "shit" 2026-12-22); Quaternius pick pending |
| 33 | P1 animals: hens every house, cows, peacocks at johad | .5 | .5 | Hens-at-every-house no |
| 34 | P2 animals: horses, wander web, johad bathing | .5 | .5 | Ride/gallop/jump sim; wander/bathing partial, model clay, HUD-occluded in shots |
| 35 | P0 people: 12 named cast, home-work-chaupal loops | .5 | .5 | 6 named cast = half of P0 |
| 36 | P1 people: 24 cast + grass/matka/doodh carriers | .5 | 0 | Cast far from 24 |
| 37 | P2 people: akhara, marbles/gilli-danda, card groups | 0 | 0 | Absent |
| 38 | P0 birds: sparrow/crow/pigeon, boids ≤3 draws | .5 | .5 | 7 instanced draws — test pins the failure |
| 39 | P1 birds: peacock display, egrets, kingfisher | .5 | .5 | Kingfisher absent |
| 40 | P2 birds: owl dusk, kite thermals, parakeet raids | .5 | 0 | Owl stub, kite absent |

### F. Alive-world systems — 5.5 / 3.5 of 11
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 41 | Shor/Izzat only currencies, NPC reactions keyed | 1 | 1 | — |
| 42 | Day cycle: dawn mist → dusk glow → owls/train | .5 | 0 | No full cycle |
| 43 | NPC routines, real paths, no statue-glide | .5 | .5 | Glide visual/unproven, cast half |
| 44 | Traffic: slow, horn-happy, stops for buffalo | .5 | .5 | Stop-for-buffalo unverified |
| 45 | Diegetic mini-games paying Izzat | .5 | 0 | Mini-game set unverified |
| 46 | Parcel ladder letter→absurd | .5 | .5 | Absurd end partial |
| 47 | One authored comedy beat per 5-min loop | .5 | 0 | No witnessed/captured loop |
| 48 | One weather system (loo dust OR pre-monsoon storm) | 0 | 0 | Crop wind ≠ weather; no credit by adjacency |
| 49 | P0 interactives: charpai sit, handpump, chai tapri, doors | .5 | .5 | Handpump audio-only, tapri partial |
| 50 | P1 interactives: letterbox, tubewell, toka, kirana, gates | .5 | 0 | Interactions partial/absent |
| 51 | P2 interactives: pots break, drums roll, parcel-stack | .5 | .5 | Named set partial; knocked visuals static |

### G. Machine, save, accessibility, licences — 6.0 / 5.0 of 9
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 52 | Modules ≤300 lines (split main.ts) | .5 | 0 | `main.ts` 8,689 lines — criterion failed, growing |
| 53 | Fixed 120Hz simulation step | 1 | 1 | — (trace FAILs are physics/camera values, not the step) |
| 54 | gltfpack/KTX2 compression | .5 | .5 | Gzip GLB bundle only; not gltfpack/KTX2 |
| 55 | Blender pipeline (4.2 LTS) | .5 | 0 | Not in repo; apt install may not survive VM |
| 56 | Dead-code gate fails bundle | 1 | 1 | — |
| 57 | Budget harness as hard build gate | .5 | .5 | Tris/draws/VRAM not build-blocking (would fail until #11 fixed) |
| 58 | Dak-diary save (parcels/people/vehicles/best times) | 1 | 1 | — |
| 59 | Accessibility: remap, sensitivity, subtitles, photosensitivity | .5 | .5 | Photosensitivity audit absent; HUD occlusion ~half frame in shots is the live readability debt |
| 60 | Licences/credits complete, screenshots | .5 | .5 | Licence screenshots owed |

### H. Water/stuck substrate — 2.5 / 2.0 of 4
| # | Item | B | P | Missing |
|---|------|---|---|---|
| 61 | Mud suction, per-tyre submersion, engine stall | .5 | .5 | Feel unjudged |
| 62 | Recovery: push / tractor tow / mission failure, escape contract | .5 | .5 | Push/failure partial |
| 63 | Collider registry single source, all solids | .5 | .5 | "All solids" still false |
| 64 | surfaceAt single source, no mirror | 1 | .5 | Gate was 4 regexes, blind to 9 second tables; **lane01 fix scratch-only** |

Subtotals B/P: A 7.0/5.0 · B 1.0/0.5 · C 4.0/3.0 · D 2.5/2.0 ·
E 4.5/3.5 · F 5.5/3.5 · G 6.0/5.0 · H 2.5/2.0.
**Total 33.0 built (52%), 24.5 proven headless conditional (38%),
gates 0/8, Gate0 failed again in effect.** Ninth consecutive drive
(63–71, counting Drive71 scratch) with no integrated boundary
crossing — Drive71 is the first queue containing crossings; they
are simply not integrated yet.

## What moves next (two different ladders — do not confuse them)

### Ladder 1: the % (evidence/integration, no Ratin decision needed)
1. **Integrate Drive71 lane01 (#64 + #5): +1.0 proven → 25.5/64 =
   40%.** Verified scratch: surface-gate 87 files, 9/9 second tables
   allowlisted with reasons, 8/8 planted mirrors caught, 12/12
   self-test; census 17/17 GLBs, seated 9/9, 51 rows, pickup lamp
   exemptions named. **Condition:** trace 3 FAIL fixed first or in
   the same integration, else the new gates never run end-to-end in
   `npm test` and the +1.0 is not earned under the scoring law.
2. **Integrate Drive71 lane06 (#6 proven 0→.5 candidate): +0.5 →
   26.0/64 = 41%.** 91-pair OBB separation (closest clear 2.50m),
   8-bearing raycast vanish audit, liner corner-slit bug found+fixed,
   +118 gated checks, houseEnter 446 PASS. This lane scores it .5
   not 1: distance pops remain by design (trim 90m, interior 45m)
   and no screenshot matrix exists. Integrator must explicitly
   accept the analytic matrix as the #6 proof or it stays 0.
3. **#59 .5→1** photosensitivity flash/luminance audit + touch
   frame. **#14 0→.5** finish the kit: lane13 hardening integrated
   + 5 stills/60s loop/worst frame archived on the current bundle
   (unlocks #3/#6/#10 evidence). **#10 .5→1** per-class ford table
   + capture. **#23 0→.5** name 8 routes. Then #25/#38 (birds
   7→≤3 draws)/#3 FK matrix/#57-with-#11.
4. **Ratin-decision crossings:** #28 built .5→1 (Digiboy hatchback
   + jeep + one bus, CC BY 4.0, picture-first, nothing downloaded);
   #32/#34 realism (Quaternius CC0 horse+bull, shown 2026-12-22,
   unanswered, bull-as-interim-buffalo caveat). Until he picks,
   both stay frozen — do not download on silence.

### Ladder 2: the gate (what Ratin actually judges)
1. **Fix the Drive70 regression, do not relax it:** lane04 steering
   fix exists in scratch but `PATCH.diff` is STALE (regenerate incl.
   rearIntent drift merge; wire the never-wired
   `steering-loose.test`); camera shake/pull-out fix belongs to the
   camera lane (lane08 sweep: tree snap 4.37→0.235m, house minD
   1.07→5.10 — scratch, feel unjudged, sandwich still clips).
2. **One full-chain `npm test` exit-0 run**, build, zero-fetch
   bundle, panel verbatim install with size/sha/label verified,
   worst-first screenshots of the same bundle. No playable claim
   before that sentence is true.
3. **Ratin re-drives in real Chrome** — driving, camera, sedan,
   Tacoma specifically, since those are the named failures. Gate0
   passes only there. Headless green is necessary, never sufficient.
4. Physics architecture is the open strategic question under #1/#2/
   #30 (custom arcade, no Pacejka/drivetrain, cap-wall speed feel).
   That is a big decision under Ratin's rule and **Opus 5.5 has NOT
   run** — this report does not settle it.

## 100% critical path (in dependency order)

1. **Stabilise (now):** integrate Drive71 (lane01 first, lane06,
   lane04-regenerated, lane08, lane13, lane15), trace green,
   bundle+panel verified, Ratin re-drive. Exit: Gate0 verdict on a
   known build; proven 25.5–26.0/64 honestly earned.
2. **Gate0 contract to 1 (#1–#12):** driving/camera feel slice
   judged by Ratin (incl. sedan/Tacoma identity, #30), seated FK
   matrix (#3), walk/run form (#4 — clip/asset decision), capture
   kit (#14) + house matrix (#6) + ford proof (#10), draws/tris
   under cap with real renderer.info (#11, then #57 build-blocking,
   #38 birds), FPS in his Chrome (#12). This phase alone is most of
   the remaining proven gap that matters.
3. **Asset realism:** Quaternius horse+bull decision (#32/#34),
   Digiboy hatchback/jeep/bus (#28), NPC cast 6→12→24 (#35/#36),
   licence screenshots for everything shipped (#60). Rust/dust
   cohesion judged in-scene per asset, picture-first.
4. **World breadth:** Ring2 800×800 (#18), no-dead-cell content
   (#19), named routes (#23), edges/detail census (#20/#26),
   P2 vehicles (#29) and P2 people (#37), weather system (#48).
   Map expansion only after master quality — Ratin's standing order.
5. **Alive systems:** day cycle (#42), mini-games (#45), comedy
   loop capture (#47), interactives P0–P2 completion (#49–#51),
   traffic/routines proof (#43/#44), birds P1/P2 (#39/#40).
6. **Machine:** split `main.ts` 8,689→≤300-line modules (#52 — a
   refactor programme, the single largest code debt), real
   gltfpack/KTX2 (#54), Blender pipeline in-repo (#55),
   accessibility incl. photosensitivity + HUD occlusion (#59).
7. **Gates 1–8 + pitch (#15):** each gate needs worst-first capture
   + Ratin's real-Chrome drive; no gate advances on headless proof.
   Note the definition shift at the top end: items whose criterion
   is feel/FPS/sound can never reach proven-1 headless — 100%
   proven requires Ratin-Chrome evidence as the proof standard for
   those items, not more scripts.

## Bottom line

**52% built (33/64), 38% proven headless conditional (24.5/64),
gates 0/8, Gate0 failed again in effect** on driving/camera/sedan/
Tacoma. The % is unchanged for the ninth drive because Drive71's
crossings (#5, #64, candidate #6) are still scratch and Drive70
regressed the trace chain — the headline now understates the
problem in one direction (feel judged and rejected inside .5s,
camera uncounted) and overstates it in the other (proven frozen
behind a red chain). Next honest movement: integrate lane01+lane06
with trace fixed (+1.5 proven → 41%), and separately fix the
steering/camera regression and put a verified bundle in front of
Ratin. **Opus 5.5 has NOT run.** Nothing downloaded; Quaternius and
Digiboy decisions still Ratin's, pictures to be re-shown with the
exact choices.
