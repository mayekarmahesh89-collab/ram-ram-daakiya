# Drive80 recount/audit — Ram Ram Daakiya (Master Plan v2, denominator 64)

Snapshot 2026-12-23 ~22:07 GMT. Report-only, no code changed.
Sources: `drive79/INTEGRATION-PLAN.md` (21:17 snapshot),
`drive79/lane{A,B,D,E,F,G,H,I,J,K,L,M,N,O,P,R}/REPORT.md`,
laneC manifest + laneQ capture log, `integrate-all/STATUS.md`
(ends Drive71, 14:12 — stale for Drive72–79), plus the prior
recounts that define the 64 (`drive71/lane14`, `drive72/lane12`),
`drive72/lane13-integrator/REPORT.md`, `drive75/REPORT.md`, and a
plain file listing of `drive79/integrator/repo` (mtimes 22:06–22:08).
Gate0 UNPASSED; headless ≠ feel/FPS/sound; Opus 5.5 NOT run.

## Headline — Drive79 crosses no boundary; the 38% baseline was already stale

| Measure | Score | % |
|---|---|---|
| Built | **33.0 / 64** | **52%** (unchanged) |
| Proven headless | **25.5 / 64, conditional** | **40%** (see correction) |
| Gates | **0 / 8** | Gate0 unpassed |

**Baseline correction (not a Drive79 gain):** the quoted
24.5/64 = 38% predates Drive72. Drive72's integrator integrated
Drive71 lane01-evidence (#5 material census 17/17 GLBs + #64
surface-gate widened; both proven .5→1, +1.0) and lane06-houses,
and Drive75 then recorded one uninterrupted full `npm test` rc0
(142 cmds) on base `f62b966`. Under the standing scoring law
(proven = proof in the test chain, criterion headless-provable)
that earns **25.5/64 = 40% before Drive79 starts**. Anyone still
quoting 38% is quoting Drive70. #6 (house 8-angle matrix) is a
further +0.5 candidate from lane06's analytic matrix, but no
integrator explicitly accepted it as the #6 proof and no
screenshot matrix exists — **not claimed**; claiming it would
give 26.0/64 = 41%.

**Why "conditional":** the Drive79 integrator tree exists
(file presence + 162-cmd test chain, see below) but there is
**no integrator REPORT/STATUS, no recorded full `npm test`,
tsc, bundle, panel install, or worst-first screenshots for the
combined Drive79 tree** in the sources read. Until one full-chain
exit-0 run exists on that tree, 25.5 is frozen/conditional in
exactly the sense drive72/lane12 used — and Drive79 integrated
*more* than the plan recommended (A and I, below), so the
combined-tree risk is higher, not lower. Drive79 itself adds
**+0.0 built, +0.0 proven**: every lane lands inside an existing
.5 item whose remaining half is Ratin's Chrome verdict, a
screenshot/ear check, or an asset decision. That is not a
criticism of the lanes — several fix real, Ratin-reported defects
— but the denominator does not move for feel fixes inside .5s,
and pretending otherwise is how 52%/38% stayed flat and
uninformative for nine drives.

## What the integrator tree actually contains (vs the 21:17 plan)

Plan §4 recommended: 78/01,08,09,12,06, 79/K,F,N, 78/05,02,
79/M,L, 78/11,15, 79/H,E,O, 78/03, optional 78/13,16; parked
78/04,07,10 and 79/A,G,I,J,P,Q. File presence in
`drive79/integrator/repo/rebuild/src` (22:06–22:08 mtimes) +
test-chain tokens (162 cmds, each new test exactly once) show
the recommended set **plus three unplanned integrations**:

- **79/A accel** (`drive79Accel.test.ts` in tree + chain) —
  landed after the plan snapshot with PATCH+REPORT (trace 709
  PASS alone). Plan said park A + 78/04 as one hand-merge lane
  because A conflicts textually with M, 02 and 04. 78/04 is
  absent (`drive78Accel` ×0 — correct), but A+M+L+02+I now
  coexist in one `vehicles.ts` (latest mtime 22:08). Whether
  that merge preserved each lane's numbers is **unproven until
  the combined trace/full chain runs**: A's slew limit + pedal
  re-grade interacts with M's LAUNCH_BITE multiplier (pickup
  peak pin ≤3.9; M alone 3.87) and L's slip tax ∝ pedal^.55
  feed (L explicitly warned to re-check counter-hold bleed if
  A re-grades the exponent — A did).
- **79/I tacoma** (`drive79Tacoma.test.ts` in tree + chain) —
  also landed after the snapshot. Overlaps H (both fix the
  overlay-lamp duplication; I additionally splits indicators
  L/R, adds DRL + SpotLight beam, retunes lorry/truck/Tacoma
  speed). I did **not** re-run full trace on its final config
  (4 fails on an intermediate config, causes reverted) and
  rebased several anchors. Combined H+I lamp behaviour and
  I+A+M lorry/truck pace are unverified.
- **79/R suspension** (`drive79Suspension.test.ts` in tree +
  chain) — new lane after the plan; per-vehicle profiles,
  targeted PASS, no full npm/tsc/trace in lane (trace timed
  out, no FAIL seen). Low conflict surface (suspension.ts
  only), but its porch/rock/bridge pins assume K/N/F geometry.

Also present: 78/13 haveli2 + 78/16 perfCull (the plan's
"optional records" — zero runtime, census numbers stale after
11/15/H; integrating them earns nothing and #11 stays .5/0,
still over the 130-draw cap). Absent, correctly: G, J, P
(no `punch`/`truckPaint` tokens, no files), Q (no shots),
78/04, 78/10 (superseded by K), 78/07 (superseded by E).

## Lane-by-lane vs the 64 (integrated unless noted)

- **78/01 canal+HUD** (#10, #59): reverse-out + compact HUD.
  #10 stays .5/.5 — per-class ford table/capture still absent.
- **78/02+05 bike steering** (#1): turn-in + coast cliff.
  In-game arc (33.7m) never reproduced in sim; retest owed.
- **78/03 camera via laneD verify PASS** (#1/#3 adjacency —
  camera still has no denominator item): bridge flip + haveli
  exit fixed headless; main.ts wiring unpinned by any test
  (laneD: add a main-glue grep pin or the bug can return
  silently). Pacing-turnaround deflect remains worst case.
- **78/06+79/K porch/collision** (#8/#9): K's .82R/.68R caps
  supersede 78/10's .85R/.65R; pickup/truck rear-mount the
  .286 veranda, baad fence crash-through (visual doesn't
  splinter). Combined 06+K climb never pinned under both.
- **79/F bridge** (#8/#10): buried abutment OBB wall removed
  (all 9 vehicles blocked both bridges — a real invisible
  wall, now side stubs). Lane itself untested (execution-risk);
  evidence is a geometric probe model. Integrator test run owed.
- **79/N rocks** (#8): small stones never wall any vehicle,
  ~17 large boulders block light gaadi, white→rusty colour.
  No tsc/screenshot in lane; stones don't roll/kick visually.
- **79/A+M+L+I accel/gear1/drift/speed** (#1/#2/#30): shape,
  launch bite + flare pitch, catch-straighten + slip tax,
  lorry 0–60 12.93→10.80. All .5-internal; L still owes the
  w27b pickup pin rebase decision (0.85s vs ≤0.7s gate — that
  fast flick *was* Ratin's endless-circle complaint; rebase
  explicitly or fix, don't waive silently). #1's criterion
  (≤0.7s steady radius) is not met by L's own numbers.
- **79/E walk/jump** (#4): plant-lock IK through jumps (the
  jump glitch), mid-air dip, levitating-idle pose, mantle
  launch — all fixed headless. Ceiling stands: hero.glb has
  Idle/Walk/Run only, no jump/land clip, no finger bones.
- **79/O GTA controls** (#1): root cause was the focus guard
  eating Space after mouse clicks — W+A+Space now reaches the
  sim (205 simulated-key checks). Lane did not apply-check or
  full-test; real-keyboard ghosting on Ratin's board unproven.
- **78/08/09/11/12/15 + 79/H** (#3/#5/#27/#30/#32/#34):
  carry hands, animal flee/horse skate + trot/gallop bob,
  sedan/bike trim-as-rim bug, seat/glass dark cells, Tacoma
  double headlights (H and I both), plaster grade, tyre/
  exhaust audio. Screenshots + ear check owed for nearly all;
  horse/animals still procedural clay (#32 fragile built-1).
- **79/R suspension** (#2/#30): per-vehicle dive/roll/damper/
  travel identity; pickup = baseline exactly. Feel unjudged.

## Parked / broken lanes (named, not dropped)

- **G small/NPC stature — BROKEN, parked.** Hand-authored patch
  corrupt at line 102 (plan §1), untested (execution-risk);
  proof.png is an analytic diagram, not a screenshot. Content
  is sound (NPC height clones, dialogue aim 9.3cm over Sunita,
  prop freeze-lean/pirouette, party-hat cone) and maps to
  #35/#43/#51 — regenerate as a tested lane on the post-Drive79
  tree; do not hand-fix the corrupt hunk blind.
- **P punch — BROKEN vs base, parked.** 1-line-context hunks
  fail at assets:11; unapplied, no tsc, no screenshot; 58
  standalone checks pass. This is the only genuinely *new*
  capability in Drive79 (no punch existed; Q shove only) and
  the 64 has no honest home for it beyond #49–51 interactives
  (.5) — even integrated it likely moves nothing until Ratin
  judges the flow. Arm magnitudes not FK-measured; first
  screenshot pass must check fist height/elbow/hook clearance.
  Revive as hand-apply + screenshot lane.
- **J truck paint — MANUAL, parked.** Not a git patch:
  `truckPaint.ts` + textures + 2-line hook, uncompiled,
  untested (execution-risk), preview is a 2.5D render, not
  in-game. Original generated artwork, licence-clean. Lorry
  placement estimated from fallback dims; cab roundel unwired
  (door hinge). Maps to #27 variants. Integrator: copy, hook
  after H, tsc + census, screenshot both sides + rear
  (mirroring, z-fight, mergeSameMaterial eating decals).
- **I tacoma — INTEGRATED but unverified** (see above): trace
  not re-run on final config, anchor rebases to accept
  explicitly, beam/DRL unproven headless, overlaps H.
- **A accel — INTEGRATED against plan advice** (see above):
  the A/M/L/02/I combined pin set needs one owner and one
  combined trace run before any pace claim.
- **Q tester — INCOMPLETE.** Capture log shows Drive75 bundle
  boot stalling under load (load1 15.07 at 90s); shots/ holds
  manifests only, no frames. LaneC likewise: 1 frame captured
  (Tacoma spawn/HUD, eyeball pending), sedan shots CDP-timed
  out. **#14 capture kit stays 0/0** and worst-first Drive79
  screenshots are still owed — this remains the single biggest
  evidence debt, ahead of any % question.

## Decisions owed (do not smuggle into integration)

1. **Combined-tree verification first:** one full `npm test`
   exit-0 + tsc + bundle + panel verbatim + worst-first shots
   on the Drive79 integrator tree, with A/M/L/I interactions
   and L's w27b pin, M's peak/0–60 rebases, I's anchor rebases
   accepted explicitly. Until then: 52% / 40%-conditional / 0-8.
2. **Ratin's Chrome drive** (Gate0): accel shape vs launch
   bite, W+A+Space drift + catch, porch reverse-mount, bridge
   both ways, rocks, jump/mantle, camera bridge/haveli exit,
   Tacoma lamps/beam, sedan/bike look, plaster darkness,
   screech/exhaust ear check, suspension per vehicle. Porch
   cap .82R (K) vs .85R (78/10) is his feel call.
3. **Asset picks (unchanged, nothing downloaded):** Quaternius
   CC0 horse+bull (shown 2026-12-22, unanswered; bull as
   interim buffalo) for #32/#34; Digiboy hatchback+jeep+bus
   for #28 built .5→1. Re-show pictures with the choices.
   Also pending from earlier lanes: Scorpio/Bolero/Thar,
   better Bullet/dogs, Haryana/Rajasthan bus (2026-12-23
   asset review) — none in Drive79, none downloaded.
4. **Revival order for parked lanes:** G (regenerate, tested)
   and P (hand-apply + FK screenshot) before J (visual only);
   each as its own lane on the verified Drive79 tree.
5. **Small pin/feel calls:** 78/08 glass opacity .20→.11 +
   3 pins; 78/05 scooter steering pin; sedan/lorry porch
   earth-ramp vs kerb (K); cone slide cap (G); Tacoma
   stronger gear box with gate rework (I, measured then
   reverted); walk start responsiveness 3.4 (E, one constant).
6. **Strategic, still open:** physics architecture (custom
   arcade vs Rapier hybrid) and haveli Phase-B D1–D5 — both
   big calls under Ratin's rule; **Opus 5.5 has NOT run**, so
   neither is settled. #52 (main.ts split) and #11/#57
   (draw cap as build gate) remain the largest code debts;
   camera still deserves a denominator item or an explicit
   decision to keep scoring it inside #1.

## Bottom line

**Built 33.0/64 = 52%, proven headless 25.5/64 = 40%
conditional, gates 0/8, Gate0 unpassed.** Drive79 is a large,
well-aimed feel/fix drive — bridge wall, Space-eating focus
guard, jump IK drag, drift catch, launch pitch, porch mount,
white rocks, double headlights are all real Ratin-reported
defects with measured fixes — but it crosses no Master Plan
boundary, and its combined tree (now including A, I, R beyond
the plan) has no recorded full-chain verification, bundle,
panel install, or screenshots yet. The only headline movement
since the quoted 38% happened in Drive72/75 (#5+#64, +1.0
proven) and was never re-quoted. Next honest movement:
verify the combined tree, put it in front of Ratin, revive
G/P/J as tested lanes, and get his Quaternius/Digiboy picks —
in that order.
