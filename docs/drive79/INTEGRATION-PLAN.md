# Drive79 integration plan — integrator prep (READ-ONLY audit)

Snapshot 2026-12-23 21:17 GMT. Base verified: `drive75/repo` HEAD
`f62b966c6e155048d3c8bf526ad34d066743f4fd`, clean. Method: `git apply
--check` of every patch against base + sequential-apply simulation in a
throwaway `/tmp` clone (`--exclude=rebuild/package.json`, see §4). No code
changed. Lanes were still landing during the audit (K 21:16, M PATCH
21:17; A/I/Q still running) — re-check those three before integrating.
Gate0 UNPASSED; headless != feel/FPS/sound; Opus 5.5 NOT run.

## 1. Inventory — apply-clean vs base f62b966 (alone)

| Patch | Clean? | Files | Note |
|---|---|---|---|
| drive76/canal | ✅ | package, drive71CanalReverse.test, vehicles | superseded by 78/01 |
| drive77/hud | ✅ | index.html, hud.ts/.test, main | superseded by 78/01 |
| 78/lane01 canal+HUD | ✅ | 7 (union of above) | **apply this, not 76+77** |
| 78/lane02 bike turn-in | ✅ | package, new test, vehicles | |
| 78/lane03 camera | ✅ | package, chase, new test, main | laneD verified PASS as-is |
| 78/lane04 accel/gears | ✅ alone | package, views, new test, vehicles | ❌ vs 02/A (see §3) |
| 78/lane05 steering cliff | ✅ | package, new test, vehicles | |
| 78/lane06 porch envelope | ✅ | package, new test, rockBump | pair with K |
| 78/lane07 walk/jump | ❌ garbage | heroGait, main, assets, test | bare `@@`, untested — superseded by 79/E, PARK |
| 78/lane08 carry/seated | ✅ | package, carryPose, new test | |
| 78/lane09 animals/horse | ✅ | animals, horseRide(.test) | prereq for 79/H |
| 78/lane10 porch caps .85/.65R | ✅ alone | drive72Porch.test, obstacle | ❌ vs 79/K — superseded by K |
| 78/lane11 sedan/bike trim | ✅ | package, assets, new test | prereq for 79/H |
| 78/lane12 tyre/engine audio | ✅ | package, audio, exhaustProfiles, trafficAudio, tyreScratch, test | |
| 78/lane13 haveli2 spec | ✅ | package, haveli2(.test), haveliWiring.test | zero runtime, optional |
| 78/lane14 tester baseline | — | shots only, no patch | by design |
| 78/lane15 theme grade | ✅ | testLoop, theme(.test) | |
| 78/lane16 perf census | ✅ | perfCull(.test) | zero runtime, optional, stale after visuals |
| 79/laneA accel | ⚠️ NO PATCH | dirty scratch repo only (8 files: vehicles, chase, views, 4 tests, package + untracked drive79Accel.test) | still running 21:17, no REPORT |
| 79/laneB audit | — | REPORT only | audited 78 pre-04/14; its order superseded by this plan where §3 conflicts |
| 79/laneC shots | — | capture + 1 frame | by design |
| 79/laneD camera verify | — | REPORT only, PASS on 78/03 | |
| 79/laneE walk/jump | ✅ | main, assets, heroActions(.test), heroGait(.test), personAnim.test | re-implements 78/07 properly |
| 79/laneF bridge wall | ✅ | testLoop, package, new drive79Bridge.test | untested by lane (execution-risk); integrator runs tests |
| 79/laneG small/NPC stature | ❌ corrupt @line102 | npcGait(.test), assets, main, roadProps(.test), testLoop | hand-authored, untested — PARK, regenerate |
| 79/laneH cars+horse | ❌ vs base, ✅ stacked | package, main, animals, assets, new test, horseRide.test, lamp-harness | **requires 78/09+11 first** (by design); verified OK after them |
| 79/laneI tacoma | ⚠️ NO PATCH | scratch rebuild copy only | still running, no REPORT |
| 79/laneJ truck paint | ❌ not a git patch | truckPaint.ts + textures + integration.patch (2-line manual hook in assets vehicleMesh) | hand-apply + screenshot gate; untested |
| 79/laneL drift (`laneL.patch`) | ✅ | vehicles ONLY | ⚠️ `drift79.test.ts` NOT in patch (untracked in scratch), no package entry — integrator must copy test + add chain entry. Trace: 4 FAIL pre-tweak, w27b pickup pin rebase to ≤0.9s requested, full trace not re-run |
| 79/laneM gear1 | ✅ (landed 21:17) | package, drive70TapPedal.test, new drive79Gear1.test, truckTorque.test, vehicles | trace 710 PASS alone |
| 79/laneN rocks | ✅ | obstacle(.test), rockBump.test, props70.test, testLoop, new drive79Rocks.test | no tsc in lane |
| 79/laneO GTA controls | ✅ | gtaControls(.test) new, main | no package entry for its test — add by hand; lane did not apply-check/full-test |
| 79/laneP punch | ❌ vs base | punch(.test) new, assets, main | 1-line-context generated hunks, assets:11 fails; unapplied/untested — PARK, hand-apply |
| 79/laneQ tester | ⚠️ NO PATCH | capture script, shots/ empty | still running |

Sequential simulation (package.json excluded) confirmed OK in one tree:
78/01, 08, 09, 06, 10, 05, 02, 11, 15, 12, 03, 13, 16, then 79/L, N, F,
E, O, H — all applied. Failures in sequence: 78/04 (after 02), 79/G
(corrupt), 79/P (fails even alone).

## 2. Missing / incomplete lanes

- **79/A accel** — no PATCH/REPORT; work exists only as dirty scratch
  repo, probe still updating 21:17. Do not integrate from dirty tree.
- **79/I tacoma, 79/Q tester** — started 21:13, no patch/report/shots yet.
- **79/G, 79/P** — patches broken (above); **79/J** — manual hook only.
- **79/L** — test file + chain entry missing from patch.
- **78/07** — parked sketch, superseded by 79/E. **78/14** — baseline only.
- No lane ran full `npm test` on a combined tree; integrator owes the ONE
  full run + tsc + bundle + worst-first screenshots.

## 3. Conflicts / overlaps (verified by pairwise apply trials)

### package.json — 12 patches rewrite the same `"test"` line
76, 78/01,02,03,04,05,06,08,11,12,13, 79/F,H,K,M. Guaranteed textual
conflict from the 2nd patch. **Apply all with package.json excluded,
hand-merge chain once** (§5). Additions are disjoint, none removes.

### Accel cluster A / L / M (+ 78/04, 78/02) — the hard one
All edit `vehicles.ts`; A also `views.ts` (same @@95/107 as 78/04) + chase.
- **A ❌ M both orders** (A vehicles @@331–379 vs M @@334 launch bite).
- **A ❌ 78/04 both orders** (same gearAccel tables + views hunks) —
  A is the newer superset attempt; never apply both.
- **A ❌ 78/02 both orders** (A @@493/788 vs 02 @@497/788 bike feedforward).
- **78/04 ❌ 78/02 both orders** (04 @@3000 vs 02 @@3004) — laneB audit
  missed this (04 landed after B). One of them must be hand-merged.
- **L ✅ with A, M, 04, 01, 05, 02** textually (drift hunks @@326,
  3409+ disjoint). Semantic: L's slip tax ∝ drive feed (pedal^.55);
  if A re-grades pedal exponent, re-check L counter-hold bleed numbers.
- **M ✅ with L, 04, 01, 05, 02.** Semantic: M's LAUNCH_BITE multiplies
  gearAccel[0]; if A raises it, re-check pickup peak ≤3.9 trace pin
  (M alone: 3.87) + launch paint gate. M already rebased truck peak
  pin 3.0→3.2 and 0–60 anchors — accept explicitly, don't waive silently.
- **Recommendation:** integrate **02 + M + L now** (all clean together,
  M/L trace-checked); **park 78/04 and 79/A** as ONE hand-merge lane
  after A lands its PATCH/REPORT — it must rebase gearAccel/views over
  02+M and re-run trace (04 alone already had to revert pickup/tractor
  gains to keep trace pins; A retunes drive68/69Truck, drive72Speed,
  truckTorque pins — combined pin set needs one owner).

### Collision cluster K / F / N (+ 78/10, 78/06)
- **K ✅ F ✅ N in any order** (verified K>F>N and F>N>K): K = obstacle
  stepCap/baad, F = testLoop bridge abutments, N = obstacle stone law +
  testLoop stones. Disjoint hunks, as K's report claimed.
- **K ❌ 78/10 both orders** — same obstacle stepCap hunks + same
  drive72Porch.test. K (.82R/.68R + baad crash-through, newer, answers
  Ratin's porch verdict directly) **supersedes 10 (.85R/.65R)**; apply K,
  park 10. Cap difference .82 vs .85 is Ratin's feel call in Chrome.
- **06 ✅ with K/F/N** (rockBump enveloping lift is what K's newly
  mountable porch climb rides — probe pickup-rear veranda climb combined;
  neither lane pinned it under both).
- Semantic: N makes small stones steppable/scrub while K raises step
  caps — combined rock/porch/bridge drive is one Chrome check; F removes
  buried abutment OBBs (traffic/parked resolveBodyWorld also affected).

### main.ts / assets.ts / testLoop.ts (visual + wiring lanes)
- main: 78/01, 03; 79/E, G(parked), H, O, P(parked) — E/O/H/01/03 all
  applied sequentially OK. P's 1-line hunks fail regardless.
- assets: 78/11, 79/E, H (+G/P/J parked/manual) — sequential OK;
  H @@728/968/1001 sits on 11's treatVehicle changes (stacked, intended).
  J's hook goes in vehicleMesh after treatVehicle — hand-apply after H,
  verify mergeSameMaterial doesn't eat decals, screenshot both sides+rear.
- testLoop: 78/15, 79/F, N (+G parked) — sequential OK.
- animals/horseRide.test: 78/09 then 79/H — intended stack, OK.
- 78/13 haveliWiring guard asserts main/testLoop/animals don't import
  haveli2 — no integrating lane does; guard stays green. 78/16 census
  measured on base: integrate last or park; numbers stale after 11/15/H.

## 4. Recommended integration order (clean base clone of f62b966)

Apply every patch with `--exclude=rebuild/package.json`; commit per phase
so a regression isolates to one phase.

1. **Anchor:** 78/01 (canal+HUD; do NOT also apply 76/canal, 77/hud).
2. **Isolated bank:** 78/08, 78/09, 78/12 (audio; ear check owed).
3. **Collision:** 78/06 → 79/K (park 78/10) → 79/F → 79/N.
   Probe: pickup/truck rear-first porch mount, bridge both ways,
   baad fence, rock field. Run drive72Porch, drive79Collision,
   drive79Bridge, drive79Rocks, obstacle, rockBump, suspension.
4. **Vehicles:** 78/05 → 78/02 → 79/M → 79/L (+ copy drift79.test.ts).
   Park 78/04 + 79/A for the hand-merge lane (§3). Run steering suite,
   drive73BikeLatG, drive79Gear1, drift79, burnout, trace (expect L's
   w27b pickup rebase decision; name it, don't waive silently).
5. **Visuals/character:** 78/11 → 78/15 → 79/H (needs 09+11) → 79/E →
   79/O (+ chain entry for gtaControls.test). Screenshot checkpoint
   worst-first: sedan/bike separation, Tacoma lamps, plaster darkness,
   jump apex/landing, W+A+Space drift.
6. **Camera last (runtime):** 78/03. Eyeball tryHouse/glide wiring
   (its test replicates main wiring, won't catch drift); bridge +
   haveli-exit frames.
7. **Optional records:** 78/13, 78/16 last, or park both (zero runtime).
8. **Hand-merge package.json** (§5), `tsc --noEmit`, ONE full
   `npm test`, bundle, label bump, panel install, tester screenshots,
   Ratin real-Chrome drive. Parked, not in this integration:
   78/04, 78/07, 78/10, 79/A (until PATCH lands), G, I, J, P, Q.

## 5. package.json hand-merge

Base chain = 142 cmds. New entries, each exactly once (156 total for the
order above): drive71CanalReverse (01), drive78BikeTurnIn (02),
drive78Camera (03), drive78Steering (05), drive78PorchEnvelope (06),
drive78CarrySeated (08), drive78Lane11 (11), drive78TyreEngineAudio
(12), haveli2 + haveliWiring (13), drive79Bridge (F), drive79LaneH (H;
its patch also re-adds drive78Lane11 — dedupe), drive79Collision (K),
drive79Gear1 (M), plus hand-added drift79 (L) and gtaControls (O) =
**158**. If 13/16 parked: 156. Future: +drive78Accel (04) / +drive79Accel
(A) only via the hand-merge lane, never both blindly.

## 6. Decisions owed (don't smuggle into integration)

Accel hand-merge owner + trace pin rebases (04/A/L/M); porch cap .82R
(K) vs .85R (10) feel; 78/08 glass opacity .20→.11 + 3 pins; 78/05
scooter steering pin; 78/13 haveli Phase-B D1–D5; Quaternius animals;
G/P/J revival as tested lanes; A/I/Q completion.
