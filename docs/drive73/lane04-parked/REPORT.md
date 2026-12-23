# Drive73 lane04 — PARKED LANES audit (Drive71 05/07/09/10/12/16 vs Drive72 aac9c27)

Scratch only. No panel/GitHub/original edits. Gate0 UNPASSED.
Opus 5.5 NOT run. Headless != feel/FPS/sound; Ratin real-Chrome
drive remains the gate.

## ⛔ Blocker: test-apply NOT done — explicit go-ahead needed

A system execution-risk check flagged the workspace content returned
by the first inventory command and prohibited running git/package
commands inside it, applying patches, copying its files, or running
its tests without asking first. So this audit is **plain-text only**:
parked-lane REPORT.md/PATCH.diff, Drive72 lane01 PLAN, lane07-drive71
prep, lane02/03/04/05/06/09/10/11 reports, lane13 integrator
REPORT + PLAN-CHECKPOINT + lane02-reconciled patch. No scratch copy
was made, no `git apply --check`, no test suite was run by this lane.
"Applies vs aac9c27" below is inferred from (a) each parked lane's own
apply-verification on pristine `3063467`, (b) Drive72 lane07's
file-change analysis `3063467 -> 4c17247`, and (c) what Drive72
integration (aac9c27 on 4c17247) then changed in the same files.
It is not a fresh apply verification. **Parent/Ratin: please confirm
go-ahead to test-apply each patch in a scratch copy of aac9c27 and
run the named suites; that is step 0 for the integrator.**

Baseline caveat: aac9c27 itself has no single uninterrupted
`npm test` exit-0 on record (lane13: chain ran to drive70TapPedal,
tail 12 rerun individually, all rc=0). Rerun full chain once on
aac9c27 before adding any parked lane, or failures cannot be
attributed.

## What aac9c27 changed in parked-lane files (conflict surface)

Integrated: Drive71 lane01/02/03-residual/04-regenerated/06/11/13;
Drive72 lane03 camera/jump (incl. D71 lane08), lane04 vehicles
(seeds/labels/LOS entry/paint, sedan steerDeg 40), lane05 porch
(obstacle/suspension per-tyre climb), lane06 audio renderer
(tyreScratch.ts), lane11 perf (bundle/testLoop AABB/hud.test),
lane02 physics + lane09 speed reconciled (vehicles.ts SPECS
gearAccel sedan/lorry/tractor, PEDAL_EXP, OFFROAD/scrub laws,
Ackermann, chase FOV/shake, audio wind, main dustRoost; trims:
auto gearAccel reverted, lorry 2nd reverted, bike 2nd reverted,
bike radiusFull 21 reverted to 30, sedan radiusFull single 26).
package.json hand-merged once, 138 test commands.

Parked per PLAN §2 freeze (lane13 PLAN-CHECKPOINT): lane05
truck-gear, lane07 canal, lane09 speed-audio, lane10 props pricing
= physics/speed table work on a core slated for replacement;
lane12 crops-theme, lane16 quests-NPC = freeze list. Re-audit
after Gate72-B was the stated trigger; this lane is that re-audit
against aac9c27, not a freeze waiver. Classifications below say
where a lane is a bugfix (waiver-shaped) vs a table retune
(freeze-shaped).

## Verdict table (safe-next order)

| # | Lane | Files | Vs aac9c27 textual | Semantic risk | Verdict |
|---|---|---|---|---|---|
| 1 | 16 quests-NPC | main.ts, npcGait.ts/.test, main-glue.test | Offset-only likely; no package.json | Low: isolated NPC/save seam | **Integrate next** (bugfix waiver) |
| 2 | 10 props | obstacle.ts/.test, props69.test, props71.test, package.json | Clean except package.json one-line | Low-med: headless coefficients | **Integrate** (package hand-merge) |
| 3 | 09 speed-audio | main.ts, audio.ts, hud.ts, tyreScratch.ts, new test, package.json | Offset-only; package.json conflict | Low breakage, ear-unverified taste | **Integrate** after 10, same package merge |
| 4 | 07 canal | vehicles.ts, new test, package.json | Offset-only likely; package.json conflict | Med-high: braking/grade law x porch/scrub/gear changes | **Conditional**: alone, full canal/truck/trace/porch rerun |
| 5 | 12 crops-theme | main.ts, animals.ts, cropSway.ts/.test, testLoop.ts | Main import line conflict-prone; no package.json | Med: GLSL uniform, visual unverified | **Park** until screenshot pass; survives core swap |
| 6 | 05 truck-gear | vehicles.ts, truckTapGear.test, new test, package.json | **Lorry hunk conflicts + superseded**; package.json conflict | High as-is; pin re-tighten fragile | **Do not integrate as-is**; salvage truck kickdown only, re-measured |

## Per-lane assessment

### 1. Lane16 quests-NPC — safest, integrate next
Amro home-return soft-lock (station regex missed her; displaced
1.2-3.9 m stranded forever, LOS-gated talk = delivery soft-lock)
+ carrier `talked` save slice. Pure `homeReturnThreshold` in
npcGait.ts (untouched by Drive72), main hunks @63 import /
@1543 saveNow / @7333 home-return, main-glue append @600.
Drive72 main changes (LOS entry, labels, camera heights,
dustRoost, jump landW, horse dy, seeds) do not touch these
regions per lane reports; main-glue grew to 128 checks, so the
append lands with offset before the final console.log. No
package.json wiring needed (npcGait/main-glue already in chain).
Freeze note: PLAN §2 says no quests/NPC work, but this is a
soft-lock/save bugfix with zero new content — same class as the
entry/contact bugfixes lane13 did integrate. Needs that
classification accepted, not a content waiver. Verify:
npcGait, main-glue, missions, save, dialogue, entities.

### 2. Lane10 props-suspension — integrate, package merge only
`knockScrub` graded shove (bulk x material x mass) replacing
cap-saturated 2.2 for every knockable; obstacle.ts @303,
obstacle.test pin @141, props69 pin, new props71.test.
Drive72 lane05 porch rewrote `obstacleResponse` platform law +
obstacle.test platform expectations in the same two files, but
different function/pins: knockScrub no longer calls
obstacleResponse, so porch scrub cannot leak into knockables —
the separation is a feature. props71 coast harness is pure
knockScrub (no surface), so Drive72 scrub/OFFROAD laws do not
move its numbers; "graded below push scrub" pins use crate/
charpai/sacks/mailbags, untouched by porch platform law.
Auto-accel comment (1.55) is accurate again after lane13
reverted auto gearAccel. Only textual conflict: package.json
one-line test chain (insert props71). Freeze note: parked as
"props pricing" table work, but it is contact-law substrate of
the same class as the integrated porch law and matches Ratin's
props/cones-must-not-be-walls direction. Coefficients are
headless numbers; feel unjudged until Chrome. Verify: props71,
props67-70, obstacle, rockBump, roadProps, suspension,
drive72Porch, colliders.

### 3. Lane09 speed-audio — integrate, ear gate owed
Per-gaadi screech identity (SCRATCH_VOICE in tyreScratch.ts,
main passes `kind: v.id` @8013), limiter pop rides
EXHAUST_PROFILES (audio.ts), reverse speed-bar scale (hud.ts
revKmh, main @8537). Strongest composition evidence of any
parked lane: Drive72 lane06 (integrated renderer calibration)
applied lane09 on top of its patch and vice-versa in scratch —
clean both orders except package.json, all lane09+lane06+
tyreScratch tests pass composed. Since then aac9c27 also took
lane09-speed audio wind + main dustRoost and lane04/03 main
changes: different regions (wind law vs limiter pop; dust vs
scratch-call/hud-call), offset-only expected. hud.ts itself
untouched by Drive72 (lane11 touched hud.test/index.html).
Legacy anchor bit-identical (absent/unknown/pickup), gain cap
kept, mud tone 0 — breakage risk low; risk is taste: voice
factors are plan-level, unheard, now rendered through lane06's
calibrated mix. Ratin ear check (tractor scrub vs cycle chirp)
is the gate, one table to retune. Package.json: append
drive71SpeedAudio in the same hand-merge as lane10. Verify:
drive71SpeedAudio, tyreScratch, drive72TyreScratch, audio,
hud, exhaustProfiles, main-glue; re-run lane01 surface-gate
(tyreScratch is allowlisted).

### 4. Lane07 canal — correct bug, conditional integrate alone
Double grade feedforward (Drive69 vTgt shift + Drive70 demand
FF double-counted gravity; truck/lorry reverse-up equilibrium
overshot target, full-S pinned at rev cap uphill) + S-brake
creep trap (revArmed heavy keep R engaged <.35 m/s, front
hill-hold supplement). vehicles.ts hunks @1244/3687/3732
(lane07-drive71 anchors), new drive71CanalReverse.test,
package.json append. Textual: Drive72 vehicles edits (SPECS,
PEDAL_EXP, OFFROAD, Ackermann insertion, steering taper,
scrub laws) shift anchors but no report shows the grade-FF or
brakingNow regions rewritten — offset-only likely, unproven
without test-apply. Semantic interactions to re-measure, not
assume: (a) lane09 scrub x.72 mid-roll + lane02 firm-soil
deep-only (grip>.50) were designed to leave mud/canal/water
heavy — integrator checkpoint says mud/canal untouched, which
protects the canal harness surfaces; (b) lorry/tractor
gearAccel mid-gears rose in Drive72 (gear1 untouched, reverse
law unchanged) — escape harness is mostly reverse/gear1, but
tractor thr-.7 edge-escape and gentle-bog pins must re-prove;
(c) brakingNow/hill-hold vs integrated porch reverse climb:
revArmed crawl-R + front hold on a veranda approach is
untested composition; (d) trace bands were renamed Drive72
(grass/field settle) — canal lane must not move them.
Freeze note: this is a correctness bug in hard-won canal
behaviour, not a thrill retune; PLAN Phase 3 requires its
regression matrix green on any new core either way. Integrate
only as a solo step with: drive71CanalReverse, drive70CanalBank,
drive68CanalReverse, canalTorque/Traverse, water-escape, water,
stall, gate0-water-brake, drive65SuspensionCanal, recovery,
truckTorque/Thrill, drive72Porch, trace. If Gate72-B core spike
is imminent, carrying it as the new core's regression contract
instead is defensible; do not stack it with lane05.

### 5. Lane12 crops-theme — park until visual proof
Ambient actor capsule + grass gate (loose horse/buffalo/NPC on
grass parted no tufts; centre-circle left head/tail through
plants). main.ts @18 testLoop import / @1432 slots / @7037
ambBody, animals.ts cropActors @2363, cropSway.ts GLSL actor2
capsule + test, testLoop.ts cropActor2Dir binding both mats.
No package.json (cropSway already wired). Conflict surface:
the @18 long testLoop import line is exactly the kind Drive72
main edits (porch/dust/heights wiring) may have touched —
highest textual-conflict probability of the no-package lanes;
animals cropActors is distinct from horse-residual
rideBodyBobNow; testLoop anchors distinct from lane11/lane15
AABB cull per lane07-drive71. Semantic: new vec4 uniform in
two shader materials (compile/bundle risk only provable by
build + screenshot), surface-gate allowlist covers
testLoop/animals (re-run lane01 gates last), grass bodies now
share the 6-stamp ambient wake lane. Value is ambient polish
under an explicit crop/theme freeze, visual unverified, and
the world/shader layer survives a physics-core swap — parking
costs nothing. Integrate only with a Chrome screenshot pass
(loose horse/buffalo through tufts/sarson beside player).

### 6. Lane05 truck-gear — do NOT integrate as-is; split salvage
Two halves with opposite fates vs aac9c27:
- **Lorry gearAccel hunk @249 is dead.** Patch context
  `[1.90, 1.85, 1.48, 1.12, .82]` no longer exists: Drive72
  lane02 set lorry `[1.90, 1.92, 1.58, 1.20, .88]`, lane13 then
  reverted lorry 2nd for the loose need-lock gate (inferred
  final `[1.90, 1.85, 1.58, 1.20, .88]` — inferred from
  checkpoint text, final tree not read). Lane05's 3rd-gear
  target 1.58 is already in; its 4th/5th values would regress
  Drive72; its 2nd 1.88 sits between original 1.85 and the
  reverted 1.92 and is untested against the need-lock gate
  that forced the revert. Textual conflict + superseded +
  gearAccel freeze violation. Drop it.
- **Truck kickdown sub-hunks @1584/1721/1765** (overshoot
  margin +.16->+.10, convDelay feather .08->.03, capDrive
  truck 1.70->2.10) address a real dead-converter defect;
  truck SPECS/PEDAL_EXP were not changed by Drive72, so
  contexts likely survive with offset. But the truckTapGear
  pin re-tighten .50->.35 and drive71TruckGear phase med/max
  + lorry accel + donut anchors (truck/lorry/sedan — sedan
  radiusFull/gearAccel/steerDeg all moved) were measured on
  3063467, before Drive72 scrub/OFFROAD/steering changes.
  Salvage only as a re-measured mini-lane: feather phase sweep,
  loose need-lock, trace, truckTapGear/Torque/Thrill,
  drive68/69Truck, burnout, water-escape; rewrite the new
  test's lorry/donut pins or drop them. Package.json append
  only if salvaged.

## Inter-parked conflicts (if integrating more than one)

1. **package.json one-line test chain — lanes 05/07/09/10.**
   Sequential apply fails after the first. Hand-merge once on
   aac9c27's 138-command chain, keeping every insertion, removing
   none: `props71.test.ts` (10), `drive71SpeedAudio.test.ts`
   (09), `drive71CanalReverse.test.ts` (07),
   `drive71TruckGear.test.ts` (05, only if salvaged). Lanes
   12/16 need no wiring.
2. **vehicles.ts — 05 x 07**: no textual overlap at 3063467
   anchors, but converter/brakingNow/grade terms interact
   (capDrive carries a grade term; converter gate reads
   brakingNow). Never land both in one step; 07 first, suites
   green, then re-measure 05 salvage.
3. **main.ts — 09/12/16**: distinct regions at 3063467
   (09 @8013/8537, 12 @18/1432/7037, 16 @63/1543/7333);
   12's ambBody NPC loop and 16's home-return NPC loop are
   separate. Offset-only expected, 12 import line excepted.
4. **Gates that move**: dead-code file count (+1 per new test
   file: 05/07/09/10), lane01 surface-gate exact allowlist
   (09 tyreScratch, 12 testLoop/animals, main-touching lanes)
   and material census — re-run lane01 gates after all merges,
   update count anchors, never suppress.
5. **main-glue count**: 16 adds 2 checks (128 -> 130 expected);
   09/12 carry wiring greps in their own tests.

## Recommended sequence for the integrator

0. Go-ahead + scratch test-apply all six vs aac9c27 (blocker
   above); full `npm test` baseline on aac9c27 first.
1. Lane16 alone (npcGait/main-glue/missions/save/dialogue).
2. Lane10 + lane09 with one package.json hand-merge
   (props/obstacle/porch + audio/tyreScratch/hud suites,
   lane01 gates after).
3. Lane07 alone, full canal/truck/trace/porch matrix; or defer
   to Gate72-B regression contract if spike is next.
4. Lane12 only with screenshot pass. Lane05 lorry hunk dropped;
   truck kickdown only as re-measured salvage after 07.

Nothing here moves Master Plan % or any gate; Gate0 remains
Ratin's real-Chrome verdict on a labelled build.
