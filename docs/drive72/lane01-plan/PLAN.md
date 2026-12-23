# Drive72 Lane01 — PLAN + AUDIT (worst-first)

Date: 2026-12-23 ~17:15 GMT. Trigger: Ratin's Drive70 verdict 17:14 GMT —
driving/acceleration/jumping/camera glitches, bridge camera auto-changes,
bike looks bad, Tacoma gone, tractor vs house walls/porch rear tyres
unnatural, can't enter sedan (looks very shit), turning radius bike/sedan
bad, tyre-scratch sound bad, off-road very slow, 80 km/h doesn't feel 80,
wants a highly realistic physics core.

**Claude Opus 5.5 has NOT run.** This plan is Muse's, unratified under
Ratin's big-decision rule. The Rapier-vs-custom call (§7) is exactly the
kind of decision that rule covers; until Opus runs or Ratin waives it,
treat §7 as a recommendation, not a settled decision.

Sources read: Master Plan v2.0 PDF (Gate0 contract Table 2, gate law
Table 5, decisions D1–D7), `integrate-all/STATUS.md` (Drive64→71
checkpoints), repo `hidden_files/drive35/integrator/repo` HEAD `4c17247`
(Drive70), `rebuild/src/sim/vehicles.ts` (5,752 lines), `camera/chase.ts`
(1,315), `camera/views.ts`, `world/fleet.ts`, `world/entryPath.ts`,
`world/height.ts` SURFACES, `ui/tyreScratch.ts`, `world/jump.ts`,
`package.json`. Panel: Drive70 installed, audit capture timed out, load
unconfirmed headless — but Ratin drove it in real Chrome, so his verdict
supersedes every headless number below. Gate0 UNPASSED. Master Plan score
unchanged 8 drives: 52% built (33/64), 38% proven headless (24.5/64),
gates 0/8. Drive71 patches exist unintegrated (steering, camera, truck,
speed-audio, canal, houses, tester…) — Drive72 must not blindly stack on
them (§8, Phase 0).

---

## 1. Worst-first audit: each verdict item → root cause → evidence

### 1.1 Physics core feel (driving/acceleration) — ARCHITECTURAL, confirmed
`vehicles.ts` is a 5,752-line authored-table model: per-vehicle
`gearAccel[]` (m/s² per gear), `radiusFull`, `gripG`, Pacejka-lite
`sin(C·atan(...))` slip curves, ~40 calibration tables (DRIFT, OFFROAD,
PEDAL_EXP, PARAMS…). It has per-tyre slip angle (`wheelAlphaDeg`) and
120 Hz substeps, but drive force is an authored accel table, not
engine torque → gearbox → wheel angular velocity → longitudinal slip →
force. Consequences Ratin keeps reporting every drive: accel feel absent
or wrong per gear, burnout/donut bolted on as regimes, off-road speed set
by drag multipliers, turning radius set by `radiusFull` not geometry.
Every Drive59–70 "thrill" patch retuned tables; the verdict did not move.
That is the definition of an architectural ceiling. **This is item #1 and
it gates everything else.**

### 1.2 Turning radius bike/sedan — CONFIRMED in data
Kinematic Rmin = wheelbase/tan(steerDeg) is fine (sedan 3.14 m, bike
1.70 m), but cruise steering is capped by `radiusFull` (sedan 30, bike
30, pickup 31 — `deltaCruise = atan(wb/(.82·radiusFull))`). Those values
were authored so full lock roughly holds the R44.5 m village curve at
~66 km/h; at normal village speeds they make a 1.24 m-wheelbase bike and
a sedan turn like a bus. The cap must be a *lateral-g / stability* limit
that only bites near the grip limit, not a fixed radius floor at all
speeds. Same defect, lesser degree: auto 29, truck 28, lorry 27,
scooter/cycle 25. Tractor 20 is the only sane one. Drive71 lane04 also
found a Drive70-caused yaw cliff (loose-increment taper 54–68 km/h) —
steering has both a design defect and a fresh regression.

### 1.3 Can't enter sedan — CODE SAYS YES, GAME SAYS NO (repro first)
Sedan is fully wired: seed spot (34,52) in `fleet.ts` PARKED_SEED,
traffic initial roster, ENTRY socket with door hinge in `entryPath.ts`,
`pickEnterCandidate` single picker. So the failure is in the legality
chain at runtime: door-sector gate (`DOOR_SECTOR_HALF .55`, doorZ .02),
footprint-surface distance vs ENTER_REACH 2.3, LOS-blocked flag, occupant
claim (traffic sedan = hijack-only ≤15 km/h), or the refusal prompt not
being shown/prioritised so Ratin gets silence. Headless tests pass
because they test the picker, not the assembled scene. **No fix until an
instrumented repro logs which refusal fires** (Phase 0). Same matrix for
all 9 vehicles × both sides × parked/traffic — "drive every car" is a
standing order and currently unproven in the assembled build.

### 1.4 Tacoma gone — NOT DELETED, NOT FINDABLE (visibility defect)
`pickup.glb` (368 KB) is in `public/assets`, pickup is in FLEET_IDS,
seeded at (30,18) "sarson field track", SPECS maxKmh 160 (Master Plan D2
keeps 160). But: traffic initial four are sedan/bike/tractor/lorry;
pickup only enters traffic via rotation after hijacks; its parked spot
is off in a field track, not at the Dakghar where the player starts.
From Ratin's seat it is gone. Fix is staging/discoverability (hero
vehicle visible at spawn, guaranteed traffic presence), plus verify the
GLB actually loads in panel (fallback box would also read as "gone") and
PARKED_MAX=13 despawn never eats the seeded pickup. Do not re-download
or replace the Tacoma; restore its presence.

### 1.5 Bridge camera auto-changes + camera glitches — OCCLUSION SYSTEM
No code auto-switches view mode; what Ratin sees is chase-camera
occlusion pull-in: parapets (.88 m) + deck height step (bridge deck .105
vs canal bank crest .42, `chase.ts` ~L305) + pullInRate 16 / pullOutRate
6 asymmetry + inflated-boundary snap. Crossing a bridge, the lens
repeatedly pulls in/lifts/releases — reads as "camera auto-changes".
Drive71 lane08 already measured tree snap 4.37 m→0.235 m and
house-side minD 1.07→5.10 in a 37-scenario sweep, and lane04 found
Drive70 camera regressions (shake rollWall .069→.033, pull-out
3.11→18.61 m/s — the 3 trace FAILs). Camera needs one owner, one
continuity contract (max lens velocity/acceleration, no snap >X cm/frame
outside enter/exit), tested on bridge/house/tree routes — not more
per-obstacle patches.

### 1.6 Tractor vs house walls/porch, rear tyres unnatural — COLLIDER vs VISUAL
Buildings carry sub-OBB colliders (porch, veranda, chabutra in
`buildings.ts`); tractor rear tyre R .827 with axleR −.978 means the big
rear wheels are the contact patch, but collision/suspension sampling is
footprint/centre-based in places, so the rear tyre visually overlaps
porch/wall while the body is "stopped", or climbs/rolls unnaturally.
Master Plan law: visual = physics, zero penetration on the proof
triangle. Fix: per-tyre contact vs collider registry for large-tyre
vehicles (tractor first), porch/veranda OBBs audited against GLB
geometry, penetration probe extended to vehicle-vs-building at tyre
level. This is substrate work (Gate0 item), not tractor tuning.

### 1.7 Off-road very slow — STACKED MULTIPLIERS, confirmed
Surface table (`height.ts`): crop grip .60/roll 1.0, ploughed .58/1.1,
grass .72/.7, mud .45/1.25 — then per-vehicle OFFROAD drag (sedan 1.15,
bike 1.30, scooter 1.35, auto 1.25) multiplies rolling resistance again,
then authored gearAccel must pay for all of it. Truck/lorry were already
rescued this way (drag .82/.72) after "cannot enter farm" verdicts;
sedan/bike/scooter/auto still bog. Real off-road: slower and
traction-limited, not 40% top speed in a dry field. One resistance
model (rolling + grade + sinkage by surface and tyre), calibrated per
surface once, vehicle identity from tyres/drivetrain/mass — delete the
per-vehicle drag fudge.

### 1.8 80 km/h doesn't feel 80 — CUES EXIST, WORLD DOESN'T SELL IT
FOV/pullback/look-ahead, vignette, streaks, wind, rigid-view shake all
exist (`views.ts` speedCue: streak .077@80, .20@120). But the village is
~95×65 m core / ellipse loop: at 80 km/h you cross it in ~4 s, curves
cap at ~66, roadside density near the lens is low, and accel to 80 is
table-flat. Speed feel = optic flow (near-field objects), accel curve,
sound, and road length. Fix order: physics accel (§1.1) → near-field
roadside detail on the fast route → audio → only then more overlay cues.
Do NOT add more vignette/shake; that path is exhausted.

### 1.9 Tyre-scratch sound bad — PROCEDURAL CEILING + WRONG INPUTS
`tyreScratch.ts` is a thoughtful procedural voice (drift/burnout/
brakeLock modes × tarmac/dirt/mud), but it is fed by the authored
model's slip numbers, and procedural noise-band screech has a hard
realism ceiling. Ratin has flagged tyre sound repeatedly. Options in
order: (a) fix slip inputs via physics core, re-voice; (b) licence-safe
recorded tyre samples looped/crossfaded by slip×load×surface (picture/
licence-first rule applies to audio assets too; no purchase without
approval). Headless cannot judge this — ear gate in real Chrome only.

### 1.10 Bike looks bad; sedan looks very shit — ASSET/THEME, not tuning
Bike/sedan/lorry are Digiboy Calicut GLBs (Drive59/61, CC BY 4.0)
dropped into a rusty cohesive theme they don't match; tint tables in
`assets.ts` paper over it. Master Plan asset bar + Ratin's standing
rule: picture-first candidates, one cohesive rusty theme, 80–100% ready
assets. Fix: screenshot matrix of current bike/sedan in-game (worst
first), then either re-theme properly (materials/paint/dirt/wear to
match hero+tractor+pickup) or replace via picture-approved candidates.
No silent downloads. Quaternius horse+bull and Digiboy
hatchback+jeep+bus picks are still pending with Ratin — bundle the
decision ask, don't drip it.

### 1.11 Jumping glitches — TWO SYSTEMS, both suspect
On-foot: `jump.ts` is principled (apex .42 m, g 9.81, coyote/buffer,
mantle .42–1.30 m) but assembled-scene behaviour (support sampling,
step-up vs fall thresholds, landing on props/porch) is where glitches
live. Vehicle: airborne over bridge/bund crests has no real ballistic +
per-tyre landing model in an authored-accel sim — wheels don't have
angular velocity, so landing scrub/rebound is faked. Phase 0 repro must
separate hero-jump vs vehicle-jump; physics core (§7) fixes the second,
collider/support audit fixes the first.

### 1.12 Acceleration (again, separately) — TABLE FLATNESS
gearAccel tables + torqueCurve + PEDAL_EXP + shift-cut machinery produce
numbers that pass traces (truck 0–60 9.60 s, pickup ~7.25 s) but feel
dead: no wheelspin-to-hookup, no load-sensitive launch, gear identity
erased by caps. This is §1.1; do not schedule another "thrill" retune.

---

## 2. What NOT to polish (freeze list until Gate72-C passes, §4)

- No new vehicles, no map expansion, no new houses/haveli content
  (Master Plan: feel before breadth; Gate0 still unpassed).
- No quests/NPC/dialogue/mini-game work; no multiplayer; no purchases.
- No HUD/minimap/diary/settings polish; no crop-sway/theme micro-passes.
- No further gearAccel/radiusFull/thrill table retunes except the
  Phase-1 safety fixes (turning cap, sedan entry, Tacoma staging) that
  are needed to even test the new core.
- No screenshot-only "proof" of feel; no % movement claims without a
  gate crossing. Percentages have been flat 8 drives — report gates.
- Drive71 patches: integrate only what survives the Phase-0 audit
  (evidence/tester/camera-continuity), park the rest in scratch. Do not
  merge 16 lanes into a core that is about to be replaced.

## 3. Measurable targets per vehicle (the contract the new core must hit)

Targets are real-vehicle-anchored, village-scaled. R = full-lock turning
radius (steady state, tarmac). Brake = 60→0 m (or top→0 if top <60).
Off-road = dry crop field top speed + 0–30 km/h. Enter = E-press to
drivable, both sides, parked. All measured by instrumented trace AND
Ratin's Chrome drive; trace alone never passes a gate.

| Vehicle | Top km/h | 0–40 / 0–60 s | Brake m | R crawl | R @30 | R @50 | Off-road top / 0–30 | Enter s |
|---|---|---|---|---|---|---|---|---|
| Cycle | 32 | 0–25 ≤6.0 | ≤7 (25→0) | ≤1.8 | ≤4 | — | ≥20 / — | ≤0.95 |
| Scooter | 62 | ≤4.5 / ≤9.5 | ≤20 | ≤1.8 | ≤5 | ≤11 | ≥38 / ≤7 | ≤0.95 |
| Bike | 96 | ≤3.2 / ≤6.0 | ≤17 | ≤2.0 | ≤5 | ≤10 | ≥45 / ≤5.5 | ≤1.0 |
| Auto | 50 | ≤7.5 / — | ≤24 | ≤2.6 | ≤7 | ≤14 (@50) | ≥30 / ≤9 | ≤1.15 |
| Sedan | 132 | ≤3.6 / ≤6.8 | ≤16 | ≤3.6 | ≤8 | ≤15 | ≥55 / ≤6 | ≤1.25 |
| Pickup (Tacoma) | 160 (D2) | ≤3.4 / ≤6.2 | ≤17 | ≤3.8 | ≤9 | ≤16 | ≥70 / ≤5 | ≤1.35 |
| Lorry | 78 | ≤6.5 / ≤12 | ≤24 | ≤3.3 | ≤8 | ≤15 | ≥45 / ≤8 | ≤1.3 |
| Truck | 62* | ≤5.4 / ≤9.6 | ≤25 | ≤4.6 | ≤10 | ≤18 | ≥45 / ≤7.5 | ≤1.35 |
| Tractor | 34 | 0–25 ≤8 | ≤14 (34→0) | ≤3.4 | ≤7 (@30) | — | ≥28 / 0–25 ≤9 | ≤1.15 |
| Horse | 60 gallop | — | — | ≤3 | ≤6 | ≤12 | ≥50 gallop, jump fences | ≤1.2 |

\* Truck top 62 is a village-identity design call already in code;
raising it is Ratin's decision, not a physics fix. Flag, don't change.

Cross-vehicle laws (all must hold simultaneously — hierarchy is the feel):
0–40 order bike < pickup ≈ sedan < scooter < truck < lorry < auto;
braking order sedan < bike < pickup < scooter < lorry ≈ auto < truck;
off-road order tractor (relative) > pickup > bike > sedan > scooter;
no vehicle bogs below 25 km/h in a dry field at full throttle;
full-lock at 30 km/h never runs wider than R in table on tarmac;
countersteer recovers a kachcha drift to steady radius ≤0.7 s
(Master Plan Gate0); loaded vs empty pickup stopping distance differs
measurably; zero penetration vehicle-vs-building incl. tractor rear
tyres; camera lens snap ≤5 cm/frame outside enter/exit, bridge crossing
with zero view-mode-feel changes; 80 km/h on the fast route reads as 80
to Ratin (his call, not a metric).

## 4. Gates (Drive72-local, feeding Master Plan Gate0)

- **Gate72-A Repro:** every §1 item reproduced or refuted with logged
  evidence (refusal codes, camera lens trace on bridge, entry matrix
  9×2×2, Tacoma presence check, jump repro split hero/vehicle).
  No repro, no fix.
- **Gate72-B Core decision:** greybox spike (§7) judged against §3
  table on one test track (straight, R15/R30 curves, field, bridge,
  porch wall). Decision recorded with numbers; Opus/Ratin ratification
  noted honestly.
- **Gate72-C Physics slice:** new core drives pickup+sedan+bike+tractor
  in the real village hitting §3 rows; old core still available behind
  a flag for A/B. Ratin drives it in Chrome. **This is the Gate0
  candidate.** Fail twice on same axis → Master Plan §9.2 failure law:
  stop, post-mortem, change approach, don't retune.
- **Gate72-D Fleet:** all 9 + horse on new core, entry matrix green,
  Tacoma staged at spawn, camera continuity contract green on
  bridge/house/tree routes, tyre audio re-voiced on real slip.
- **Gate72-E Ship:** full test exit 0 (incl. the 3 trace FAILs resolved
  by fixing, not pin-widening), bundle zero-fetch, panel verbatim
  install verified size/sha/label, worst-first screenshots + 60 s uncut
  loop, Ratin verdict. Only then does Master Plan % move.

## 5. Sequenced plan (order is the point)

**Phase 0 — Freeze + repro (before any building).** Freeze feature work
per §2. Instrument: entry refusal logging, camera lens trace, per-tyre
contact/penetration probe, speed/accel logger. Run entry matrix,
bridge camera route, tractor-porch route, jump repros, Tacoma presence
audit. Audit Drive71 patches: keep evidence/tester/camera-continuity,
park physics-table patches. Resolve the 3 trace FAILs' ownership
(Drive70 steering yaw cliff + camera shake/pull-out per lane04) — they
are real defects, gates do not get relaxed.

**Phase 1 — Unblock testing (small, surgical).** Sedan entry fix from
Phase-0 refusal code; Tacoma staged visible at Dakghar + guaranteed in
traffic; turning-cap emergency fix (radiusFull → lat-g-based cap) so
bike/sedan are testable at all; bridge camera continuity clamp. These
are the only old-core changes allowed.

**Phase 2 — Physics core spike (§7).** Greybox, one track, 4 vehicles
(pickup/sedan/bike/tractor — covers RWD/FWD/lean/big-tyre). Both
candidates if timeboxed honestly; judge on §3 + Ratin feel, not traces.

**Phase 3 — Core build + migration.** Winning core behind flag;
collider registry + surfaceAt single source consumed by it (Master Plan
substrate law); per-tyre suspension/contact; drivetrain (torque curve,
gears, clutch/CVT, wheel angular velocity, longitudinal+lateral slip,
load transfer); surfaces as one resistance/grip model; water/mud
stall+escape preserved (canal torque behaviour is hard-won — regression
matrix from water-escape/canal tests must stay green).

**Phase 4 — Fleet + camera + audio.** Remaining vehicles + horse;
entry/seating IK re-verified per vehicle (side+rear screenshot matrix,
IK <1.5 cm, hover <0.5 cm — Master Plan); camera continuity contract;
tyre/exhaust audio on real slip/RPM; speed-feel via optic flow
(near-field roadside on fast route) before any overlay change.

**Phase 5 — Assets verdict.** Bike/sedan re-theme or picture-approved
replacement; bundle pending asset decisions (Quaternius, Digiboy
hatchback/jeep/bus) into one ask to Ratin with pictures. Licence
screenshots filed (Baloch, Tacoma CC-BY, Digiboy CC BY 4.0, tractor
credit cross-check still open).

**Phase 6 — Gate + ship.** Gate72-E. Then, and only then, resume Master
Plan phases A–H breadth.

## 6. 100% path (Master Plan v2, denominator 64)

Now: 33/64 built, 24.5/64 proven, 0/8 gates. The path is not 31 more
micro-lanes; it is: Gate0 pass (Drive72 Phases 0–4 = steering/braking/
drift/suspension/camera/colliders/character-contact contract, Table 2)
→ substrate phases A–D (colliders, surfaces, Blender pipeline, audio/
VFX) → world phases E–H (800 m world, cast/Shor-Izzat, campaign,
polish/mobile) each with its numeric contract + capture kit. Every
phase advance needs worst-frame video + Ratin's Chrome drive. Honest
estimate discipline: no date promises; report gate crossings and worst
flaw each drive. The single biggest % unlock is Gate0 — most ".5" items
are blocked behind feel proof, which is why 8 drives of patches moved
nothing.

## 7. Rapier vs custom — decision needed (recommendation, not settled)

**Option R — Rapier (WASM rigid-body) + custom raycast-vehicle layer.**
Pros: real rigid bodies, contacts, stacking, vehicle-vs-building,
airborne/landing, trailer/trolley articulation, props — the whole
§1.6/§1.11 class solved by a maintained engine; deterministic option;
frees the team from maintaining a 5,752-line bespoke integrator.
Cons: Rapier's vehicle controller still needs our tyre/drivetrain model
on top (it is not Forza in a box); WASM in a zero-fetch single-file
bundle must be proven (inline base64, size vs 11 MiB budget, panel CSP);
heightfield/collider migration from the current registry; perf on
no-GPU/Chrome at 120 Hz substeps with 9 vehicles + props; licence to
verify and file. Bundle-size/CSP proof is a Phase-2 spike deliverable,
not an assumption.

**Option C — Custom core v2 (rewrite, not retune).** Proper bicycle/
four-wheel model: wheel angular velocity, combined slip, load transfer,
drivetrain torque, per-tyre suspension raycasts against heightAt +
collider registry. Pros: no dependency, full control, fits zero-fetch
bundle, team knows the terrain/surface model. Cons: we own every bug
class Rapier already solved (contacts, stacking, articulation,
penetration resolution); high risk of rebuilding the same ceiling with
cleaner code; tractor-porch and vehicle-jump stay hard.

**Recommendation:** timeboxed spike both on the §4 Gate72-B track with
the same 4 vehicles and §3 targets; decide on measured feel + bundle/
perf proof. My prior: Rapier for bodies/contacts + our tyre/drivetrain
layer, because Ratin's worst items (walls/porch tyres, jumping, camera
occlusion knock-ons, props) are contact problems, while accel/turning/
off-road are tyre-model problems either way. **Opus 5.5 has NOT run on
this; Ratin/Opus ratification required before committing the fleet.**

## 8. Risks

- **Drive71 stacking:** 16 unintegrated lanes + Drive72 core work =
  merge chaos. Mitigation: Phase-0 audit, park physics patches.
- **Trace-test capture:** 7,039-line trace.test pins authored-table
  behaviour; new core will fail hundreds of pins. Mitigation: replace
  pins with §3 contract tests; never widen pins to go green.
- **Panel load unconfirmed:** audit capture times out; Ratin's Chrome is
  the only load proof. Mitigation: Drive71 lane15 bundle init-yield fix
  + verbatim size/sha/cmp every install.
- **WASM bundle/CSP** (if Rapier): spike must prove inline-WASM in the
  actual panel artifact, not just vite dev.
- **Feel regression while migrating:** flag + A/B old core until
  Gate72-C passes; rollback = flip flag, not revert archaeology.
- **Asset decisions pending Ratin** (Quaternius, Digiboy extras,
  bike/sedan replacement): one bundled picture-first ask.
- **Idle/integration gaps** (recurring): single integrator, patches
  integrated same drive or named unintegrated in STATUS, honest
  concurrent count. This lane is 1 agent, plan-only.
- **Scope creep back into breadth** before Gate0: §2 freeze list is law
  until Gate72-C.

## 9. First three actions for the coordinator

1. Phase 0 repro matrix + instrumentation (entry refusals, bridge camera
   trace, tractor-porch penetration, jump split, Tacoma presence).
2. Phase 1 surgical unblocks (sedan entry, Tacoma staging, turning cap,
   camera continuity clamp) — nothing else on the old core.
3. Phase 2 spike charter: greybox track + §3 targets + Rapier bundle/
   perf proof; put the Rapier-vs-custom decision to Opus/Ratin with
   spike numbers. Opus 5.5 has NOT run yet — state it every report.
