# Drive80 successor brief — Ram Ram, Daakiya!

Written 2026-12-23 ~22:07 GMT (successor-plan lane, no code).
For the Drive80 coordinator. Read this, then `hidden_files/drive79/INTEGRATION-PLAN.md`,
then the Drive79 lane `REPORT.md`s, before spawning anything.

## 0. Resume, do not restart (read first)

- Drive79 was mid-flight when this was written: lanes A–R under
  `hidden_files/drive79/`, integration order and conflicts already audited in
  `drive79/INTEGRATION-PLAN.md` (base `drive75/repo` HEAD
  `f62b966c6e155048d3c8bf526ad34d066743f4fd`). Drive78 lanes 01–16 also feed it.
- First act: establish what actually landed — Drive79 integrated? Labelled?
  Bundled? Panel-installed (artifact `haryana-delivery-game`)? Local Git head?
  GitHub head? Screenshots? Check the integrator dir, `drive79/laneQ-tester/shots/`,
  panel label, and repo state. **Whatever is done stays done. Whatever is
  half-done is finished from its last committed phase, not redone from base.**
- Never re-run a lane whose `PATCH.diff` + `REPORT.md` already exist and were
  apply-checked; never re-clone over a scratch repo with unlanded work
  (Drive79 A/I/Q were exactly that risk). Parked/broken patches (79/G small,
  79/P punch, 79/J truck-paint manual hook, 78/04 + 79/A accel conflict,
  78/07 walk sketch, 78/10 porch) are revived as *new tested lanes* below —
  regenerated properly, not hand-waved in.
- Maintain `hidden_files/drive80/STATE.md` from minute one: base hash, lanes
  spawned/landed/parked, phase commits, test results, bundle sha/size, panel
  status, GitHub head, real concurrent agent count, idle minutes. Update it at
  every phase change. This file is what the watchdog resumes from (§6).
- Gate0 is UNPASSED until Ratin drives in real Chrome. Headless/SwiftShader
  traces are regression evidence only — never "feel/FPS/sound verified".
  Never drop the Drive20 minute-detail fixes or walkfix; label every build
  `DriveNN+walkfix`. No purchases, no multiplayer, no map expansion until
  master quality. Claude Opus 5.5 has NOT run (Free plan, locked) — report the
  model actually used, never claim Opus. Report cumulative vs concurrent team
  count honestly; no simulated counters.

## 1. Governing verdicts (Ratin, 2026-12-23 — still open, in his order)

17:03–17:15 (Drive70 drive): driving/acceleration still not best; jumping and
camera angles glitchy (camera changes automatically walking on bridge); bike
not looking proper; Tacoma gone (must be back and right); houses still act as
walls for vehicles — rear tyres should naturally go onto a house porch; sedan
looks very bad; bike/sedan turning radius not great; tyre-scratch sound not
great; off-road vehicles really slow; 80 km/h does not feel like 80 km/h.
Directed: get serious, plan first, whole team on enhancing the current version
to the core with highly realistic driving physics, work continuously until
100%. Everything made till now goes on GitHub.

20:47–20:53 (latest build): still not realistic. Acceleration too drastic for
the car yet first gear too slow (3–4 s to basic speed/sound); torque feel
missing; drift unrealistic — keeps circling, weight/speed/pressure should
govern; walking/jumping glitchy; bridge has a wall / stuck for vehicles;
small characters/assets behaviour and looks poor; wants better/faster/more
realistic cars; horse very realistic; Tacoma headlights wrong/different,
Tacoma only slightly realistic, small truck drives better yet not fast/feeling
enough; fetch/render traditional Indian truck paint/prints realistically;
collisions everything realistic; small white rocks still walls; space brake
while turning (W+A+Space) not drifting — controls exactly GTA-like; punches/
moves highly realistic human flow. "Add all to team."

21:11–21:39 (asset review, one by one, picture-first, rusty theme — Rajasthani
acceptable): kept rusty old pickup; tractor only maybe after seeing rusty
version; auto-rickshaw tyres not visible (fix or replace); black cruiser bike
rejected — find better Bullet; find Scorpio/Bolero/Thar; tuk-tuk good quality
— only this quality; rigged saddled horse kept, walk/run really realistic;
cow kept — remove older cow, put this, find more like it; show more/better
dogs than the Labrador; state-transport bus must be Haryana- or
Rajasthan-based; Bullet candidate skipped ("Next"); Indian-man-in-dhoti
picture was not visible to him — no verdict, re-show. Bright candidates get
made rusty to match theme. Per-vehicle suspension/driving feel exactly right.

Also standing from earlier verdicts (do not regress): enter every house, ride
the horse, GTA W+S burnout + A/D donuts, per-tyre suspension over rocks,
open doors, jump/crouch, horse ~60 km/h + space jump fences, change driving
views, cones/road objects must not act as walls, crops shake with
wind/horse/driving, exhaust identifiable per vehicle, ladders/roofs, rusty
cohesive theme across houses/NPCs/animals.

## 2. Biggest feel blockers, ranked (Drive80 exists to kill these)

1. **Accel / torque / gear-1** — the contradiction Ratin named: launch too
   drastic overall, yet gear 1 takes 3–4 s to basic speed and sound, torque
   feel absent. One owner for `vehicles.ts` accel cluster (79/A + 79/M +
   78/04 hand-merge over 78/02 bike feedforward); combined trace-pin set has
   one owner, rebases named explicitly, never silently waived.
2. **Drift** — keeps circling; must be governed by weight transfer, speed and
   tyre pressure/load, catchable with counter-steer, and *stoppable*. 79/L
   slip-tax work is the input, re-verified against the merged accel pedal map.
3. **GTA controls** — W+A+Space must drift; W+S burnout; A/D donuts; space is
   handbrake/drift, not a plain brake. 79/O `gtaControls` is the input; prove
   each combo in a probe, not just unit tests.
4. **80 km/h feel + off-road speed** — speed must read in FOV/camera, road
   texture flow, wind/tyre audio, vibration; off-road must not crawl. Sedan/
   bike turning radius and bike turn-in transient (78/02) belong here.
5. **Walk / jump / punch human flow** — glitchy walk/jump, run ≠ fast walk,
   punch/move flow highly realistic. 79/E (walk/jump) in; 79/P punch revived
   as a properly generated, tested patch.
6. **Bridge wall + camera** — vehicles stuck on bridge (79/F abutments),
   camera auto-changes on bridge and crops hero at haveli exit (78/03, 79/D
   verified). Drive the bridge both ways, every vehicle class.
7. **Rocks / cones as walls** — small white rocks still stop vehicles (79/N
   stone law); cones and road objects scrub/step, never wall. Tractor over
   rocks is the acid test.
8. **Collisions everything** — houses vs vehicles (rear tyres mount porch,
   79/K caps .82R/.68R superseding 78/10; baad crash-through), vehicle–
   vehicle crush + sound, natural interaction everywhere (farm entry, porch,
   fence). Combined rock/porch/bridge drive is one Chrome check for Ratin.
9. **Horse realism** — kept rigged saddled horse, walk/run really realistic,
   rideable, ~60 km/h, space jumps fences; cow replaced with kept cow; dogs
   better than Labrador. Procedural clay animals are the known ceiling —
   ready rigged assets or say plainly it is interim.
10. **Tacoma + car quality** — Tacoma back, headlights correct and matched,
    more than "slightly realistic"; sedan rebuilt/replaced (very bad); small
    truck faster with feel; better/faster/more realistic cars generally
    (79/H + 79/I inputs, 78/11 trim).
11. **Indian truck paint** — traditional truck art/prints rendered
    realistically (79/J manual hook hand-applied after 79/H, screenshot both
    sides + rear, verify decal merge doesn't eat it; Mint CC0 decorated truck
    already rusty-prepped in `hidden_files/kept-assets/` is a candidate).
12. **Tyre sound** — scratch/screech highly realistic, tied to slip load not
    just speed; per-vehicle exhaust identifiable (78/12 audio input; ear
    check is Ratin's, in Chrome — label unverified until then).
13. **Small characters/assets** — stature, behaviour and looks (79/G revived
    properly); NPC theme cohesion with hero (78/15); HUD must not occlude
    ~half the frame (78/01 compact HUD in, verify in shots).

Kept-asset state (`hidden_files/kept-assets/MANIFEST.md`): 2 of 8 ready as
rusty GLBs (Mint CC0 Thar-style 4×4, Pakistani decorated truck); 6 Sketchfab
CC BY models auth-blocked (HTTP 401, no bypass) — unblocking needs Ratin
signed into Sketchfab in his browser or an approved token flow; ask once,
don't stall the drive on it. Picture-first before any new download; licence
credit recorded for every asset that ships.

## 3. Whole-team parallel lanes (spawn in one wave; ~18–22 real agents)

Team rule: never one person on a massive task. Coordinator + integrator +
continuous tester are distinct roles, not lane workers. Each lane: `PLAN.md`
first, scratch clone `--shared` from the verified Drive79-integrated base
(or f62b966 if Drive79 integration is being finished first — state which in
STATE.md), `node_modules` symlinked, `PATCH.diff` vs base + `REPORT.md`
worst-first with before/after probe numbers, targeted tests green, scratch
commit. **No panel install, no GitHub, no label bump inside lanes** —
integrator owns those. Lanes that share a file name their merge owner up front.

| # | Lane | Kills blocker | Inputs |
|---|---|---|---|
| 01 | Accel/torque/gear-1 hand-merge (single `vehicles.ts` owner) | 1 | 79/A, 79/M, 78/04 over 78/02 |
| 02 | Drift weight/speed/pressure + catch/stop | 2 | 79/L (+ its missing test/chain entry) |
| 03 | GTA controls W+A+Space, W+S burnout, donuts | 3 | 79/O |
| 04 | Speed feel 80 km/h + off-road pace + turning radius | 4 | 78/04 views hunks via lane 01 owner |
| 05 | Walk/run/jump/crouch human flow | 5 | 79/E |
| 06 | Punch/move flow (revived, generated patch, tested) | 5 | 79/P parked |
| 07 | Bridge wall + bridge/haveli camera | 6 | 79/F, 78/03, 79/D |
| 08 | Rocks/cones/small-obstacle natural law | 7 | 79/N, 78/06 envelope |
| 09 | Collisions: porch mount, baad, vehicle crush+sound | 8 | 79/K (park 78/10) |
| 10 | Houses: enterable audit + porch/darwaza behaviour | 8 | haveli2 spec 78/13, decision D1–D5 named, no half-wiring |
| 11 | Tacoma headlights/realism + sedan/bike quality | 10 | 79/I, 79/H, 78/11 |
| 12 | Indian truck paint/prints | 11 | 79/J hook, kept-assets decorated truck |
| 13 | Tyre scratch + per-vehicle exhaust | 12 | 78/12 |
| 14 | Horse gait/ride/jump + cow swap + dogs | 9 | 78/09, 79/H, kept horse/cow |
| 15 | Kept-asset integration (rusty pickup, tuk-tuk, Thar-style) + Scorpio/Bolero/Bullet/Haryana-Rajasthan bus hunt, picture-first | 10, §1 assets | kept-assets manifest |
| 16 | Per-tyre suspension over rocks/porch | 7, 8 | 79/R, 78/06 |
| 17 | Small NPC stature/behaviour + theme cohesion (revived) | 13 | 79/G parked, 78/15 |
| 18 | Continuous whole-gameplay tester, worst-first, feeds blockers to lanes live | all | 79/Q, 78/14 baseline |
| 19 | Perf/draws/bundle/HUD-occlusion audit on merged tree | 13 | 78/16 (re-measure, stale numbers park) |
| 20 | Integration-prep/conflict audit (apply-check every patch vs base, pairwise conflicts) | chain | 79/B + INTEGRATION-PLAN method |

Acceptance per lane is a before/after probe Ratin's verdict can be checked
against (e.g. gear-1 time-to-basic-speed and launch jerk; drift yaw decay
after counter-steer; W+A+Space yaw onset; bridge crossing per vehicle; rock
field at speed; porch rear-tyre mount; 80 km/h camera/audio parameters),
plus targeted tests. Probe targets are measured and reported, not invented
as Ratin-approved pins; any trace-pin rebase is listed for explicit accept.

## 4. Integration chain (integrator, after lanes land — in this order)

1. Clean base clone at the verified head recorded in STATE.md. Apply patches
   with `--exclude=rebuild/package.json`; hand-merge the test chain once,
   every command exactly once, count stated (Drive79 plan: 142 base → 158
   with its additions; recount for Drive80, don't copy the number).
2. Phase order, commit per phase so a regression isolates: anchor
   (canal+HUD class) → isolated bank (carry/seated, animals, audio) →
   collision (envelope → porch/collision → bridge → rocks) → vehicles
   (steering → bike turn-in → gear-1 → drift → accel hand-merge last, it
   conflicts with everything) → visuals/character (trim → theme → cars/horse
   → walk/jump → punch → GTA controls → truck paint hook) → camera last.
   Park any lane that breaks pins; name it, never waive a pin to merge.
3. `tsc --noEmit`, targeted test matrix per phase, then **ONE full
   `npm test`** on the combined tree. No lane's solo green substitutes.
4. Label `Drive80+walkfix` (HUD `BUILD_LABEL` + regression guard), build,
   zero-fetch bundle `panel-drive80.html`; record sha256, byte size, GLB
   count. Verify bundle actually contains the new label and assets.
5. Install verbatim into panel artifact `haryana-delivery-game` via artifact
   tools; attempt load confirmation; if headless audit times out, say
   "load UNCONFIRMED" plainly — never call it ready on an unconfirmed load.
6. Tester screenshots worst-first, timestamped, with frame-rate note:
   worst flaw first, then drift, W+A+Space, bridge, porch mount, rock field,
   Tacoma front, truck paint sides/rear, horse gait, jump apex/landing,
   sedan, HUD. Evidence over adjectives.
7. Local Git commit of the integrated tree (message names Drive80, phases,
   parked lanes). Rollback point = previous drive's head, recorded.

## 5. GitHub chain (Ratin: "everything made till now should be on GitHub")

- Push the integrated Drive80 source to `mayekarmahesh89-collab/ram-ram-daakiya`
  (public since 2026-12-22) in batches; Ratin 2026-12-23 17:35: "it's all
  approved just push it" — batch approvals, no per-file pop-ups. Secret-scan
  before push; verify by readback (head sha + file count), report exactly
  what the connector could not carry (binaries/GLBs/generated bundle were
  excluded by connector limits in the Drive57 push — state the same honestly
  if it recurs, and keep the full tree local + downloadable).
- Record pushed head vs local head in STATE.md; if push blocks on approval
  or auth, local work continues regardless and the gap is named in the
  report — GitHub never blocks building.

## 6. Watchdog: resume-not-restart (20-minute cadence)

Ratin 2026-12-23 21:11: team must not stop on his feedback while he waits;
quiet work resumes automatically — **resume, not restart**.

- Every ~20 min the watchdog checks STATE.md + lane dir timestamps +
  integrator phase. Healthy = a lane landed, a phase committed, or agents
  verifiably running. Report real concurrent count, never cumulative as
  concurrent.
- If the coordinator/integrator died or a lane stalled: respawn **with a
  resume brief** pointing at STATE.md, existing `PLAN.md`/`PATCH.diff`/
  `REPORT.md`, and the last phase commit. The respawned agent finishes the
  open item; it does not re-plan the drive, re-clone over scratch work, or
  re-run landed lanes. Idle >20 min with no running agent is a failure to
  name in the next report with its cause (approval wait, depth limit,
  execution-risk flag), not to paper over.
- Standing approval covers local spawn/integrate/bundle/panel-install/
  screenshots/local Git and the GitHub push Ratin directed; stop only when
  Ratin says stop. No purchases, no multiplayer, no Sketchfab auth bypass.
  If an execution-risk flag recurs: do not bypass; work from clean base,
  apply only diffs read, state the blocker plainly, continue safe lanes.
- Before ending, coordinator spawns the Drive81 successor (same shape:
  verdicts → blockers → lanes → chain) if depth allows; if depth blocks it,
  STATE.md says so explicitly for the watchdog respawn. The chain must never
  depend on Ratin chasing status.

## 7. Report shape (to Ratin, worst first)

Worst remaining flaw first with screenshot; what changed in plain words
against each §1 verdict; integrated vs parked lanes by name; panel label +
load status; GitHub head vs local head; % built/proven vs Master Plan v2
re-measured honestly (last stated ~52%/38%, 0/8 gates — do not inflate);
real cumulative vs concurrent team count and idle minutes; what is
unverified until his real-Chrome drive (feel, FPS, sound, porch cap feel,
drift catch). His screen beats every internal score.
