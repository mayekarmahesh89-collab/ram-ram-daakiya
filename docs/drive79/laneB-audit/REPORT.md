# Drive79 Lane B audit — Drive78 patches onto Drive75 f62b966 (worst first)

Read-only audit of all 14 completed Drive78 lane REPORT.md + PATCH.diff
file/hunk stat (lanes 01,02,03,05,06,07,08,09,10,11,12,13,15,16).
Lanes 04 and 14 have no REPORT.md/PATCH.diff (incomplete, excluded).
No repo execution in this lane. Gate0 UNPASSED; headless != feel/FPS/
sound; Opus 5.5 NOT run in any lane. No panel/GitHub/label here.

Totals: 14 patches, +2349/-192 lines. **No lane ran full `npm test`**
(all targeted + `tsc --noEmit`, except lane07: nothing run; lane16 also
build+bundle). Only lanes 01 and 02 ran `trace.test`. The integrator's
ONE full npm on the combined tree remains the real gate — several
physics lanes (05, 06, 10) never ran trace even alone.

## Verdict summary

| Lane | Subject | Verdict | Files | +/- |
|---|---|---|---|---|
| 01 | canal reverse + compact HUD (combined verify) | **READY — apply first** | 7 | +276/-58 |
| 02 | bike turn-in transient | READY (feel retest owed) | 3 | +155/-5 |
| 03 | camera bridge flip + haveli E-exit reframe | READY (highest runtime risk) | 4 | +382/-24 |
| 05 | bike coast steering cliff 66–77 km/h | READY | 3 | +93/-2 |
| 06 | porch corner-lift enveloping (suspension) | READY (pair with 10) | 3 | +97/-8 |
| 07 | walk/run/jump air pose + accel caps | **PARK — unapplied, untested** | 4 | +70/-25 |
| 08 | heavy-parcel hands in box; seated/glass audit | READY | 3 | +114/-4 |
| 09 | goat/dog flee into rider; horse crawl skate | READY | 3 | +60/-6 |
| 10 | porch step caps .85R/.65R (pickup/truck rear mount) | READY (pin retune — accept law) | 2 | +146/-31 |
| 11 | sedan/bike trim-as-rim bug + dark-cell fix | READY (screenshot owed) | 3 | +180/-1 |
| 12 | tyre screech village gain; exhaust AM/floor | READY (ear check owed) | 6 | +235/-12 |
| 13 | haveli courtyard Phase-A spec, unwired + guard | SAFE-OPTIONAL (zero runtime) | 4 | +396/-1 |
| 15 | plaster theme grade (haveli/interiors/props) | READY (screenshot owed) | 3 | +96/-14 |
| 16 | perf census record (code-cap bust named) | SAFE-OPTIONAL (zero runtime) | 2 | +49/-1 |
| 04, 14 | — | PARK — incomplete, no patch | — | — |

12 ready/safe, 1 park (07), 2 incomplete. Nothing else needs parking
on conflict grounds; the conflicts below are mechanical, not semantic
contradictions — with three semantic pairings to test combined.

## Conflicts (files touched overlap)

Only 4 files are touched by more than one lane:

### 1. `rebuild/package.json` — 9 lanes, guaranteed textual conflict
Lanes 01,02,03,05,06,08,11,12,13 each rewrite the same single-line
`"test"` chain (142 cmds → 143; lane13 → 144). Additions are disjoint
and none removes anything (verified by token diff):

- 01 `drive71CanalReverse`, 02 `drive78BikeTurnIn`, 03 `drive78Camera`,
  05 `drive78Steering`, 06 `drive78PorchEnvelope`,
  08 `drive78CarrySeated`, 11 `drive78Lane11`,
  12 `drive78TyreEngineAudio`, 13 `haveli2` + `haveliWiring`

Sequential `git apply` will conflict on that line from the second
patch on. **Integrator: apply every patch with package.json excluded,
then hand-merge the chain once: 142 + 10 = 152 cmds, each new test
exactly once, base order preserved.** Lanes 07,09,10,15,16 have no
package.json hunk (09/10/15/16 pin into existing test files).

### 2. `rebuild/src/sim/vehicles.ts` — lanes 01, 02, 05 (disjoint hunks)
- 01 canal: @@1280, @@3751, @@3796 (water/stall/reverse-climb)
- 02 bike turn-in: @@497, @@788, @@1165, @@3004, @@4612
- 05 bike deltaLim bump: @@4523 (89 lines above 02's @@4612)

No hunk overlap; expect clean apply with offsets. Semantic check:
02's feedforward fades out 46–54 km/h, 05's alpha bump is gated
66–77 km/h — speed bands are disjoint, and 01 is canal-only. Still,
combined bike behaviour was never tested: after 01+02+05 run
steering-lock/power/margin/loose + drive73BikeLatG + both new tests
+ trace together (05 alone never ran trace).

### 3. `rebuild/src/main.ts` — lanes 01, 03 (+07 parked)
- 01 HUD: @@1633, @@2762, @@2788, @@8609
- 03 camera: @@1242 (tryHouse), @@8332 (frameBody)
- 07: 4 hunks with bare `@@` (no line numbers — see Park)

01 vs 03 disjoint; both touch frameBody region but ~277 lines apart.
Expect clean apply. Lane03's test replicates main.ts interior-glide
wiring rather than importing it, so a wiring drift in integration
would not be caught by its test — integrator eyeball tryHouse +
glide look-blend after applying.

### 4. `rebuild/src/world/assets.ts` — lanes 07 (parked), 11
11: @@708/928/995/1047 (classify/trim/rim in treatVehicle). 07's
assets hunks are air-pose application (elbow/foot) — different
functions, but 07 is parked anyway, so no live conflict. When 07 is
revived it must be rebased over 11 and tested then.

All other files are single-lane. No two lanes edit the same test file
except via the package.json chain above.

## Semantic pairings (no textual conflict, test combined)

1. **06 + 10 porch pair.** 10 raises step caps so pickup/truck
   rear-first and tractor either-way mount the .286 veranda; 06's
   enveloping lift (`h·u^1.3`) is what those newly-enabled climbs
   will ride. Neither lane pinned pickup-rear veranda travel/hitVel
   under both changes. Apply together, run drive72Porch (10 retuned
   its pins) + drive78PorchEnvelope + obstacle + suspension +
   houseEnter, and probe that one climb.
2. **11 + 15 + 16 visuals/census.** 15 swaps 4 shared materials to
   MeshPhysicalMaterial (same draws claimed), 11 moves trim to the
   matte merge band (draws unchanged or fewer). 16's census record
   was measured on base — if 11 drops a draw, 16's record is stale
   (its test pins the record, so it still passes; it just stops
   describing the frame). Integrate 16 last, or park it; do not
   treat its numbers as post-integration truth without a re-census.
3. **13 guard vs 03/09/15.** Lane13's haveliWiring guard asserts
   main/testLoop/animals/dakghar do NOT import haveli2. Lanes 03
   (main), 09 (animals), 15 (testLoop) don't — guard stays green.
   But any future Phase-B wiring must delete/invert the guard in
   the same lane, per lane13. Dead-code gate: lane13 passed at 223
   files, lane12 at 221 — combined file count changes again;
   full npm's dead-code step is the check.

## Per-lane notes (worst residual first)

- **01 READY first.** Only lane verified as a combination: canal and
  HUD patches applied clean in sequence, zero file overlap between
  them, chain 142→143 script-verified, targeted 18/18 + tsc.
  Residuals inherited: lorry nose-in stall-roll, nose-out rollback
  1.1–3.2 m, scooter edge stall; HUD transient 248×190 @800×600,
  geometry NOT re-shot — integrator re-shoots in real bundle.
  Combined full npm not run.
- **02 READY, retest owed.** Sim arc R20.1→18.4 injected / 22.8→20.9
  warm, settled pins bit-identical, trace PASS. But tester 33.7 m
  in-game arc was NOT reproduced in sim (main-side factors) — if
  in-game arc stays >> sim after integration, remainder is main-side,
  not steering. Sustained full-lock climb resumes after ~2 s by
  design; tap heading +8% is a real feel change for Ratin.
- **03 READY, highest runtime risk.** Root-caused haveli E-exit
  top-down (inert alignTo on foot) and bridge slide lunge
  (0.275→0.145 m/frame); 8/8 new + targeted suite pass. Largest
  behavioural surface (chase + main), test replicates wiring,
  heading-wiggle deflect still flips 6/20 s (jump fixed, arc legit),
  entry framing unverified. Apply last among runtime lanes so a
  camera regression isolates cleanly.
- **05 READY.** Tiny gated fix, ≤66 and ≥80 km/h bit-identical,
  steering suite pass; trace/full npm not run. Scooter coast
  delta-starved deliberately NOT fixed (steering-lock pin
  R>R44.5) — needs integrator/Ratin pin decision, not a waiver.
  Drift-widens-path and weak auto/tractor/cycle braking documented,
  unchanged.
- **06 READY.** hitVel −21…−32%, bump-stop slam removed, endpoints
  unchanged. Trade-off: ~27 mm transient corner clip (enveloping)
  for Ratin to judge in Chrome. Canal-crest pickup 19 mm sink and
  load-signal compression flagged, not fixed (pin-sensitive).
- **07 PARK.** Execution-risk flag stopped the lane: patch is
  proposed only, unapplied, untested, no scratch commit, hunks lack
  line numbers (`@@` bare) so it will not `git apply` as-is. Audit
  itself is sound (idle-clip jump, accel vs step clock) and worth
  reviving as its own lane with approval: hand-apply on the
  post-Drive78 tree (rebased over 11's assets.ts + 01/03's main.ts),
  run heroGait/heroFootplant/jump/personAnim + tsc, screenshot
  apex/landing/start/stop. Do not fold into this integration.
- **08 READY.** Hands-in-box fixed (+1.7…+2.5 mm palm gap, was
  −32 mm heavy). Seated/glass audit only: DoubleSide veil .59 vs
  .36 intended; correct fix opacity .20→.11 needs 3 pin changes —
  integrator decision, do NOT slip it into this integration
  silently. New test pins the .59 bound meanwhile.
- **09 READY.** Flee-into-rider fixed (minD 0.03→1.12 m gallop),
  crawl skate −51%→−4.4%. No package.json hunk. Animals still
  procedural clay — look verdict unchanged, Quaternius still
  awaiting Ratin. Cow/buffalo vehicle overlap (latPass .41/.21)
  unchanged, integrator call.
- **10 READY, accept the law.** Only lane that retunes existing
  pins (drive72Porch encodes old .60R/.55R caps → .85R/.65R, none
  waived). Porch-mounting 1/9→3/9 vehicles; pickup/truck forward
  still kerb-block, sedan/lorry/small block both ways (pinned).
  Ratin judges whether .85R crawl climb reads natural or too easy,
  and whether nose-first porch is wanted.
- **11 READY.** Real root-cause bug (`trim` contains `rim`).
  Separation fixed within existing GLBs; trade-off: trim's ~10%
  chrome/mirror palette cell lost to uniform dusty trim. No Chrome
  screenshot — material numbers from GLB+code. Full-lock beta
  slide anomaly (sedan −13° @15) flagged for a physics lane.
- **12 READY.** Three measured defects fixed, ≥25 km/h drift and
  ≥16 km/h lock anchors bit-identical, dead-code pass. Sound is
  unverifiable headless: village screech, brake-lock howl, auto
  putt-putt, tractor lug all owed an ear check in real Chrome.
- **13 SAFE-OPTIONAL.** Phase-A spec unwired, zero runtime imports,
  shipped hall byte-identical; value is the Phase-B cost table +
  D1–D5 checklist, not player-facing. Integrate if Phase-B is
  plausibly next (guard then protects the spec); park if not —
  parking loses nothing at runtime. Phase-B itself is one atomic
  ~600–900-line lane across 6 files and must not start until
  Ratin answers D1–D5 (recommendations in lane13 REPORT).
- **15 READY.** Biggest theme cell fixed (haveli lime lum
  .688→.583, env .55→.18). No screenshot: if too dark, the one
  knob is `THEME_RECIPE.plaster` env .18→.25, do not un-grade.
  GLB-house 3+3 clone tints and NPC flat-colour gap remain.
- **16 SAFE-OPTIONAL.** Census record only, zero runtime; names
  the code-cap bust honestly (est. 136 draws/298,910 tris at spawn
  vs cap 130/300k, inside Master Plan law 150/350k). Integrate
  last (see pairing 2) or park; parking loses only the record.
  Rejected props-split experiment documented — do not retry blind.

## Recommended integration order onto f62b966

Apply with `rebuild/package.json` excluded from every patch; hand-merge
the test chain once at the end (152 cmds, each new test once).

1. **01** — verified combination, anchor (canal+HUD).
2. **08, 09** — isolated files, low risk, bank them.
3. **06 then 10** — porch pair; combined-climb probe + porch suite.
4. **05 then 02** — vehicles.ts bike pair (disjoint bands); then
   steering suite + drive73BikeLatG + trace. If in-game turn-in
   retest fails, 02 reverts alone leaving 05 intact.
5. **11, 15** — visual pair (assets.ts / testLoop+theme, disjoint);
   screenshot checkpoint worst-first (sedan/bike separation,
   haveli/interior darkness) before proceeding.
6. **12** — audio, isolated; ear check owed after bundle.
7. **03** — camera/main last among runtime lanes; eyeball tryHouse
   reframe + glide wiring; bridge/haveli-exit frames.
8. **13, 16** — optional records/spec last (dead-code + census
   staleness check), or park both with no runtime loss.
9. **Hand-merge package.json** (152 cmds), `tsc --noEmit`, then the
   ONE full `npm test`. Bundle, label bump, panel, screenshots and
   Ratin's real-Chrome drive (canal reverse-out, bike turn-in,
   porch climb, camera bridge/haveli exit, sedan/bike look, plaster
   darkness, village screech) are integrator steps after that.

Parked: **07** (revive as own tested lane), **04/14** (incomplete).
Decisions owed, not to be smuggled into integration: lane08 glass
opacity .11 + pins, lane05 scooter pin, lane10 forward-porch,
lane13 D1–D5, Quaternius animals (lane09).
