# Drive82 successor brief — Ram Ram, Daakiya!

Written 2026-12-23 ~22:54 GMT (successor lane, plain read/write only, no code,
no panel, no GitHub). For the Drive82 coordinator. Read this, then
`hidden_files/drive81/STATE.md`, then the Drive81 lane `REPORT.md`s, before
spawning anything.

## 0. Resume, do not restart (read first)

Gate0 is UNPASSED until Ratin drives in real Chrome. Headless/SwiftShader
traces, FK numbers, analytic occlusion and probe tables are regression
evidence only — never "feel/FPS/sound verified", never "realistic", never
"done" for Ratin. Never drop the Drive20 minute-detail fixes or walkfix;
label every build `DriveNN+walkfix`. No purchases, no multiplayer, no map
expansion until master quality. Never claim Claude Opus / Grok / Gemini ran
unless the exact model was verified on screen — none was verified in
Drive80/81 (Opus locked on Free plan at last check). Report cumulative vs
concurrent team count honestly, timestamped; never claim 100 concurrent
unless verified (Drive81 spawn was 1 coordinator + 14 lanes = 15 concurrent,
plus 3 pre-existing lanes = 18 total running, not all coordinator-owned).

### Live state at 22:53 GMT — three pre-existing lanes idle, tree still moving

- **Integrator `da179d2c`** (Drive79 + bus + kept-assets test/bundle/panel/
  GitHub): idle ~28 min at 22:53, **but integrator HEAD was still moving**
  through Drive81 (lanes recorded df7a861 → 48ee6ea → 651f68b6 / fffba3c
  during 22:40–22:49). Idle ≠ finished and idle ≠ dead: first act is to
  establish what it actually landed (phase commits? label? bundle sha/size?
  panel install + load status? GitHub head?) from its report/STATE, plain-read.
  Whatever is done stays done; whatever is half-done is finished from its
  last committed phase, not redone from base. Do not duplicate or touch it
  while parent/main owns nudging/closing it — coordinate ownership in
  `drive82/STATE.md` before spawning an integrator of your own.
- **GitHub push `d41bbe97`**: idle ~44 min at 22:53. Its work is stalled, not
  complete — see blocker 8 (batch 17 `approval_expired`). Resume from the
  push-log, do not re-push batches 01–16.
- **Suspension `2b040708`**: idle ~47 min at 22:53 (per-tyre suspension,
  79/R lineage). Resume from its last report/patch; do not re-tune suspension
  in a Drive82 lane until its landed state is known (Drive81 lane06
  deliberately did not duplicate it).
- Integration tree is `hidden_files/drive79/integrator/repo` (base drive75
  f62b966; contains Drive78/79 content + bus/kept assets committed locally
  22:26). Main repo `~/workspace/ram-ram-daakiya` (million-drive20, HEAD
  8ba9159, Drive31+walkfix, dirty) is stale — NOT the integration tree, do
  not build panel from it.
- Last bundle verified on disk at Drive81 spawn: `drive75/panel-drive75.html`
  (5,944,404 B). Panel artifact `haryana-delivery-game` exists; last verified
  install was Drive70 verbatim (load unconfirmed). Label in tree at Drive81
  census was still `Drive79+walkfix` (hud.ts + EXPECTED_LABEL + main.ts
  buildLabel must move together or test cmd #1 fails instantly). Re-verify
  all of this at freeze — the tree was a moving target all evening.
- Execution-risk flags fired on exec listings of lane clones. Ratin's plain
  go-ahead is on record (2026-12-23 22:06 GMT, drive80/tester REPORT).
  Lanes: plain-read flagged content; if a flag fires on your work, stop
  executing that content, report it, continue safe work. No bypass, ever.
- Maintain `hidden_files/drive82/STATE.md` from minute one: base hash, lanes
  spawned/landed/parked, phase commits, test results, bundle sha/size, panel
  status, GitHub head, real concurrent count, idle minutes per lane. This
  file is what the watchdog resumes from (§6).

## 1. Governing verdicts (Ratin, 2026-12-23 — still open, in his order)

17:03–17:15 (Drive70 drive): driving/acceleration still not best; jumping and
camera angles glitchy (camera changes automatically walking on bridge); bike
not looking proper; Tacoma gone (must be back and right); houses act as walls
for vehicles — rear tyres should naturally go onto a house porch; sedan looks
very bad; bike/sedan turning radius not great; tyre-scratch sound not great;
off-road vehicles really slow; 80 km/h does not feel like 80 km/h. Directed:
get serious, plan first, whole team enhancing the current version to the core
with highly realistic driving physics, work continuously until 100%.
Everything made till now goes on GitHub. 17:35: "it's all approved just push
it" — batched approvals, no per-file pop-ups (cards can still expire, §2.8).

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

21:11–21:39 (asset review, one by one, picture-first, rusty theme —
Rajasthani acceptable/same): kept rusty old pickup (#2); tractor only maybe
after seeing rusty version; auto-rickshaw (#4) tyres not visible (fix or
replace); black cruiser bike (#5) rejected — find better Bullet; find
Scorpio/Bolero/Thar; tuk-tuk (#6) good quality — only this quality; rigged
saddled horse (#7) kept, walk/run really realistic; cow (#8) kept — remove
older cow, put this, find more like it; show more/better dogs than the
Labrador (#9); state-transport bus must be Haryana- or Rajasthan-based
(satisfied in asset terms: Mint "Indian State Transport Bus" CC0 repainted
Haryana Roadways, slug now fingerprint-verified, lane11); Bullet candidate
skipped ("Next"); Indian-man-in-dhoti picture was not visible to him — no
verdict, re-show. Bright candidates get made rusty to match theme.
Per-vehicle suspension/driving feel exactly right. Team must not stop on his
feedback while he waits; quiet work resumes automatically (§6).

Standing from earlier verdicts (do not regress): enter every house, ride the
horse, GTA W+S burnout + A/D donuts, per-tyre suspension over rocks, open
doors, jump/crouch, horse ~60 km/h + space jump fences, change driving views,
cones/road objects must not act as walls, crops shake with wind/horse/driving,
exhaust identifiable per vehicle, ladders/roofs, rusty cohesive theme across
houses/NPCs/animals, picture for every asset candidate before download.

## 2. Drive81 landed patches/reports (inputs — integrate, do not re-run)

14 lanes landed REPORT.md; patches below are apply-checked against their
recorded bases (integrator HEAD moved during the drive, so re-apply-check at
freeze). No lane did panel/GitHub/label. Full npm test was run by NO lane —
integrator chain still owes tsc + ONE full `npm test` + bundle + panel +
screenshots + GitHub on the frozen combined tree (lane12 checklist).

- **01 HUD**: PATCH (3 files) cap 248→204px, minimap 132→108, credits pill
  shrunk; analytic occlusion 800×600 8.75%→5.94%, 512×288 22.42%→15.36%
  (bbox model, NOT pixel proof — tester re-shoot owed). Hint-on small window
  still 19.23%; expanded (U) can overlap minimap ≤519px (parked).
- **02 Hero/seated visibility**: PATCH (9 files) cab glass .20→.11 (veil
  .59→.37), new `heroProof.ts` + `__stage.followCam`/`__state.heroProof` so
  captures ASSERT hero-in-frame. Diagnosis: walk/jump frames were framing/
  occlusion, not hero. Residual: single-atlas cabs (blocker 6).
  Pre-existing red: `seated.test.ts` FAILs on pristine df7a861 (bus/ptruck/
  thar/rpickup cab seats, no measured surface).
- **03 Bridge**: sim corridor open for all 13 classes both bridges/directions
  (min clearance bus +0.495 m curved lat −2); camera probe clean (bridge
  geometry contributes zero pull-in; only by-design slide-around tall
  vehicles + reverse swing). PATCH is test-coverage only (9→13 classes,
  116→160/160). Still NO bridge-drive frame, NO real-Chrome crossing — owed.
  Stale drive72/78 camera fixtures named, not patched.
- **04 Accel/torque/gear1 combined verify**: combined A+M+L+I trace PASS
  (744 checks) but chain was red: `drive79Gear1` 4 FAIL + `drive70TapPedal`
  3 FAIL (stale anchors; bus/ptruck/thar/rpickup had no before20 anchor).
  PATCH rebases anchors to combined measured values — **explicit accept
  owed, never silently waived** (also w27b pickup 0.85 s vs ≤0.7 contract,
  fence ≤0.9; w05 0.90 vs ≤0.70, fence ≤0.92; M peak caps; I/A anchors).
  A's slew ate M's motion gain for lorry/truck/bike/auto/tractor 0–20;
  gear-1 duration still auto 4.30 s, bus 3.22, sedan 2.67. Bus 0–60 17.43,
  ptruck 14.42 (slow); lorry 0–60 11.13. Grass/crop crawl: auto/bus/scooter.
  Sound/flare half of M survives. Lever if Ratin confirms "1st gear slow":
  exempt LAUNCH_BITE from slew or raise slew for lorry/truck/auto only.
- **05 Drift/GTA controls**: PATCH (4 files) bus/ptruck now drift at 50 km/h
  (driftGain .15/.2→.28/.30, rearDrop .72; betaPk 0.9°→11.9/12.3°), thar
  counter-hold bleed fixed (scrub 1.8→2.1), main-glue W+S stale pin fixed
  (130 checks; behaviour was never broken). Burnout/donut all 13 classes;
  tyre scratch tied to slip (params only, ears are Ratin's). Remaining:
  **bus counter-hold flip** (blocker 1), into-steer crawl pirouette (sedan
  late yaw 72°/s), tractor/cycle handbrake = turn by design (decision),
  pre-existing `steering-loose` FAIL 4 at base.
- **06 Collision**: PATCH fixes inverted stone scrub at climbM (bigger stone
  cost 62–94% LESS; now monotonic, ratios 1.05–1.08, no pin rebased).
  Rock field/cone/porch/baad probed all 13 classes: nothing walls; porch
  rear-mount works, nose-first blocks (as Ratin described). Design question
  open: bus/ptruck/thar mount porch nose-first + chabutra/plinth (laneK
  comment stale; scrub cheap for heavy) — Ratin/integrator call, not fudged.
- **07 Human flow**: PATCH stacks ON drive80 laneP punch patch (apply laneP
  first). Guard was sternum-height chicken-wing → fists dy −.24 (chin-tight
  unreachable without arm IK, named); jab/cross/hook were chest-high → face
  height, hook elbow 105°; reachM lied by ~0.6 m → honest 0.95–1.10 m
  (player must step in — Ratin judges whiff fairness); jump arms de-scarecrowed.
  Walk/run clips are real gaits ("run = fast walk" is scaling/camera).
  Not patched: jump rise/apex/fall same pose (needs extension channel),
  crouch pre-IK sink. In-game contact frames still owed.
- **08 Tacoma/sedan/bike**: PATCH fixes invisible sedan/bike braking (tail
  carries brakeI; no reverse-lamp prim exists — not faked). Drive80 laneI
  PATCH is SUPERSEDED — already in HEAD, drop it, do not re-apply. Turning
  radius split measured (blocker 7). Asset frames only (in-game capture
  infra-failed under load); Ratin's visual verdicts NOT overturned headless.
- **09 Animals**: report only, nothing downloaded. No free candidate meets
  the whole bar. Kept #7 horse/#8 cow still Sketchfab 401; #7 has 1 clip
  (walk+run+jump unproven), #8 idle only. Best no-auth CC BY route vinish.dev
  (Western Horse/Bull/Shepherd, 53k–130k tris, decimation unproven, no jump
  clip); Quaternius CC0 picture shown 2026-12-22 still unanswered (cartoon
  clash). Custom-licence itch horses flagged as decision items (public-repo
  redistribution risk). Gait/ride/jump integration plan in REPORT.
- **10 Cars hunt**: report only, nothing downloaded. No licence-safe literal
  Scorpio/Bolero/Bullet free (paid/login/no-licence — all disqualified);
  literal Thar deleted/999.7k tris. Shape-alikes recommended picture-first:
  Mint Black SUV=CC0 Scorpio-read, 1990s Boxy SUV=Bolero-read (recolour
  white-rusty), Rusty Abandoned SUV alternate, Vintage Classic Motorcycle=
  Bullet-read (fork cut unverified), Thar-style already kept. Six keep/next
  questions for Ratin in REPORT, in order.
- **11 Truck/bus licence**: bus + rpickup Mint slugs fingerprint-verified
  CC0 ("Indian State Transport Bus", "Rusty Old Pickup Truck") — blocker
  cleared, but shipped CREDITS.md still vague; paste-ready corrected lines
  in REPORT, integrator must land before any ship. Don't ship both truck
  paints: ptruck (Pakistani Decorated Truck) supersedes procedural decals on
  old `truck` (buried inside ptruck body); keep lorry decals. Indian
  Decorated Truck exists CC0, squat proportions — show picture only if Ratin
  rejects ptruck. Seat/door side unproven (India RHD; bus entry left/front);
  capsule colliders overhang body +.30 m/end (invisible nose/tail walls);
  bus gripG .76→.62, brake 3.2→3.7, maxKmh 88→84 proposed (plan, not applied;
  ptruck grip .78→.66, brake 3.4→3.8).
- **12 Perf/bundle/chain audit**: draw law broken (blocker 5); chain 165 cmds
  (160 tests + 5 gates), no dup/orphan, punch/GTA/drift/bus/truckPaint now
  registered (registration ≠ green combined run); no perf gate in chain,
  `perf-census.mjs` not in chain and imports esbuild not in devDeps; boot
  evidence load-poisoned (128 s, ~60× slow-mo, load1 ~21 — schedule captures
  at low load). Exact integrator verification checklist + zero-fetch bundle
  checklist in REPORT — follow it verbatim at freeze.
- **13 GitHub prep**: no push. Batches 01–16 confirmed (main sha in log
  `81d0d919…` at batch 16); **17–19 NOT on GitHub** (blocker 8). Follow-up
  delta grew to 132 files / 3,960,512 B in 5 batches F1–F5 ≤900 KB
  (regenerate at freeze); secret scan clean on delta (one false positive);
  CREDITS trap resolved; excluded binaries named (blocker 9). Also open:
  batch-01 `process.py` email-pattern hits already public — pusher to eyeball;
  scrub = separate Ratin decision. Exclude `mint-truck-page.html` capture.
- **14 NPC/haveli**: 14/14 dwellings enterable headless (6 houses, dakghar,
  haveli hall, 6 far huts); laneG NPC stature/theme verified wired. PATCH:
  6 distinct rusty house tints (were 3+3 clones). Haveli hall-only (blocker 2)
  with D1–D5 decisions named (recommend B footprint, parametric build, horse
  tether only, re-home cows, jharokha room; ~600–900 lines, 6 files, atomic,
  delete/invert haveliWiring guard in same lane). NPC quality gap is asset
  geometry/texture (5 GLBs/10 people, no children), not numbers.
  Pre-existing red: `densityWiring` "9 parked seeds" at pristine 48ee6ea.

Drive80 inputs still in play: laneG small (integrated 7a6a294 per lane14),
laneP punch (lane07 stacks on it — confirm integrated), laneJ truckpaint
(superseded for `truck` by ptruck per lane11; lorry decals keep), laneI
tacoma (SUPERSEDED, drop). Recount stands until re-measured: 52% built /
40% proven-conditional / 0-8 gates — do not inflate.

## 3. Biggest remaining blockers, ranked (Drive82 exists to kill these)

1. **Bus drift counter-hold flip** (lane05 worst #1). Bus now drifts and
   catch-release/stop are clean, but sustained full counter-steer + W + Space
   flips it into opposite drift by ~3 s (beta +11.8 → −10.2 @5 s, yaw
   −43°/s); partial counter −.45 flips too. Every other class sustains
   same-sign beta. 5.38 m wheelbase vs counter-delta cap; rearDrop .72 kept
   (delays flip), capK/capQ/blend/neutralK tried and reverted. Needs its own
   tuning lane with combined trace run. Do not claim bus drift "done".
   Neighbours: into-steer crawl pirouette, lorry/truck weak counter bleed
   (1.8/2.7 km/h/5 s), w27b/w05 fences vs ≤0.7 contract (explicit accept).
2. **Haveli hall-only** (lane14 worst #1). One 16×7 hall behind darwaza+
   veranda; no courtyard/stairs/gallery/rooms. `haveli2.ts` spec (20 rooms)
   is zero-runtime by guard. Phase-B is one atomic lane gated on Ratin
   answering D1–D5 (recommendations in lane14 REPORT). No half-wiring: either
   D1–D5 answered and the whole phase lands with guard inverted, or it stays
   named as hall-only in every report. Ratin asked darwaza→courtyard→stairs→
   rooms, character goes inside — hall-only does not meet it.
3. **Horse/cow/dog auth + quality** (lane09). Kept #7/#8 Sketchfab 401
   (logged-in Chrome download is parent/Ratin browser work, no bypass);
   #7 single clip may not contain walk+run+jump; #8 no walk. No-auth vinish
   route needs Ratin picture verdicts (H1 Western Horse / C1 Bull / D1
   Shepherd viewers) + one skinned-decimation test (75k→≤20k, ears/tail/mane
   failure points) + authored jump + Rajasthani recolour. Quaternius CC0
   re-show owed (silence ≠ yes). Custom-licence horses = Ratin licence call.
   Until a file is approved and in hand: procedural/interim animals are named
   interim, old cow stays, no ride-feel claims. Dog: no pariah dog exists
   free; 271k wolf conversion and 800k Grab3D explicitly do-not-start.
4. **Sedan/bike asset quality** (lane08 + lane10). Sedan = boxy beige taxi,
   bike = black commuter; lamps now work but Ratin's "very bad / not proper"
   stands headless. Fix is asset replacement picture-first: Bullet-read
   Vintage Classic Motorcycle (fork-cut risk), Scorpio/Bolero shape-alikes,
   sedan replacement hunt still open (no candidate yet — Drive82 lane).
   Auto-rickshaw tyres-not-visible and tractor-rusty-maybe also still owe
   Ratin picture verdicts; dhoti man re-show owed. Nothing downloads before
   his keep/next, one by one.
5. **Draw law >150** (lane12 worst #1). Law ≤150 draws / ≤350k tris; Drive75
   measured 69–246 draws, 5/9 frames >150 (tacoma-front 246, spawn 211),
   shadow-OFF — shipped config worse, and tree since gained bus/thar/rpickup/
   ptruck (21 GLBs, 10.62 MB raw). No perf gate in chain; census tool not in
   chain + esbuild missing. Drive82: run 41-pose census on frozen tree
   (main+shadow, every pose ≤150/≤350k), attribute per-vehicle delta
   (>10 draws = merge/instance/LOD), re-shoot worst poses shadows-ON, wire a
   gate so regressions cannot land silently. Tris headroom only ~34k.
6. **Seated hero invisible in single-atlas cabs** (lane02 residual + lane11
   worst #3). bus/thar/rpickup/ptruck GLBs ship single `Material_0` atlas —
   painted glass, `ensureCabGlass` no-op, hero stays invisible in those cabs
   until atlas gets glass pane prim / alpha-cut windows (truck B2 pattern).
   Pickup/sedan/lorry/bike/auto glass clears (.11 veil .37). Also unproven:
   driver side = right (RHD) for bus/ptruck/rpickup seats, hands on a wheel
   that exists, bus entry at real door. Worst-first seated shots per vehicle
   owed before claiming entry/seating works.
7. **Turning radius split** (lane08 worst #3). Parking lock ~2× too tight
   (Tacoma Rmin 3.22 m vs real ~6 m; sedan 2.92, bike 1.70) while road-speed
   full lock runs wide (R@40–60: pickup 21.9/32.8, sedan 18.6/31.5, bike
   16.5/37.7 m; latG .58–.90). That split IS Ratin's "turning radius poor".
   steerDeg/radiusFull are trace-gated across lanes — one owner, full chain,
   explicit pin accepts; no drive-by retune. Include bus kinematic R 8.61 m
   sanity (lane11) and gali U-turn / bridge / porch corner-kiss probes.
8. **GitHub batches 17–19 `approval_expired`** (lane13 worst #1). Despite
   Ratin's blanket "it's all approved just push it", batch 17's connector
   approval card timed out unanswered (push-log mtime 22:41:52, exit 3).
   Batches 17 (bundle part-08), 18 (part-09), 19 (part-10 + second-team +
   tools + push doc) are NOT on GitHub; Drive75 bundle parts there are
   incomplete (01–07) and cannot reconstruct the bundle. Re-fire 17→18→19
   promptly, batched ≤900 KB, readback sha each; only then F1–F5 follow-up
   (regenerated at freeze). Approval cards expire — batching promptly is
   part of the job; never per-file pop-ups, never claim pushed without
   readback.
9. **Binaries excluded from GitHub** (lane13 worst #2). Connector snapshot is
   UTF-8 text only: 93 binary files / 12,260,199 B cannot go (22 GLBs
   10.65 MB incl. bus/ptruck/thar/rpickup/hero, 70 WebP, 1 PNG), plus
   kept-assets originals/rusty GLBs/renders/shots and lane bundles. GitHub
   clone alone cannot run the full game. True "everything" needs Ratin-
   approved real-git push from a local checkout (credential route he
   approves, never a PAT in chat) or Release-asset zips — his decision,
   asked once plainly. Until then every report names the exclusion; full
   tree stays local + downloadable. Snapshot also cannot delete: locally
   deleted files remain on GitHub (deletion list owed at freeze).

Just below the line, still owed: bridge-drive frame + Ratin crossing both
bridges both ways; HUD pixel re-shoot (512×288 + spawn); hero walk/jump/
punch in-frame captures via followCam asserts; gear-1 duration feel call +
anchor/fence accepts; bus/ptruck pace + grass/crop crawl; capsule overhang
shrink (bus half 3.6→3.31, ptruck 2.7→2.44) + corner-kiss; CREDITS.md slug
paste before ship; pre-existing reds (`seated.test`, `densityWiring`,
`steering-loose`) fixed or named, never attributed to the wrong lane;
suspension lane `2b040708` landed state; NPC asset quality + house geometry
sameness/env .35; jump extension channel; tyre/exhaust sound = Ratin's ear.

## 4. Whole-team parallel lanes (spawn in one wave; ~16–20 real agents)

Team rule: never one person on a massive task. Coordinator + integrator +
continuous tester are distinct roles, not lane workers. Each lane: `PLAN.md`
first, own dir under `hidden_files/drive82/`, scratch from the verified
frozen base recorded in STATE.md (state the hash; integrator tree untouched
by lanes), `PATCH.diff` vs base + `REPORT.md` worst-first with before/after
probe numbers, targeted tests green, scratch commit. **No panel install, no
GitHub, no label bump inside lanes** — integrator owns those. Lanes sharing
a file name their merge owner up front. Picture-first lanes download nothing
without Ratin's keep. Report real concurrent count at spawn; cumulative at
landing; never 100 unless verified.

| # | Lane | Kills blocker | Inputs |
|---|---|---|---|
| 01 | Bus drift counter-hold flip (+ crawl pirouette, lorry/truck bleed) | 1 | lane05 REPORT/probes; combined trace owner |
| 02 | Haveli Phase-B readiness: D1–D5 pack for Ratin; build ONLY if answered, atomic | 2 | lane14, haveli2 spec, 78/13 table |
| 03 | Animals: H1/C1/D1 + Quaternius picture pack; decimation test ONLY after keep | 3 | lane09 table + gait plan |
| 04 | Sedan replacement hunt + Bullet/Scorpio/Bolero keep-next pack, auto tyres, tractor rusty, dhoti re-show | 4 | lane10 order, lane08 frames |
| 05 | Perf census on frozen tree + draw reduction (merge/instance/LOD) + chain gate | 5 | lane12 plan/checklist |
| 06 | Single-atlas cab glass (bus/thar/rpickup/ptruck) + RHD seat/door proof shots | 6 | lane02 residual, lane11 checklist |
| 07 | Turning-radius split retune (parking lock vs road radius), one owner | 7 | lane08 table, steering pins |
| 08 | GitHub resume: batches 17–19 re-fire, then freeze F-batch regen + secret scan | 8, 9 | lane13 plan; parent owns approval cards |
| 09 | Accel/gear-1 feel lever prep + anchor/fence accept pack (no silent rebase) | §2 lane04 | lane04 numbers/rebases list |
| 10 | Bus/ptruck heavy physics apply + traces (grip/brake/capsule shrink) | §2 lane11 | lane11 numbers plan |
| 11 | Collision design calls: heavy porch mount pricing, baad/porch Chrome-check pack | §2 lane06 | lane06 probe |
| 12 | Human flow: jump extension channel, crouch IK proof, punch contact frames | §1 20:47 | lane07 FK + laneP stack |
| 13 | Bridge/HUD/hero capture pack at low load (followCam asserts, shadows ON) | §2 01/02/03 | lane01/02/03 harness notes |
| 14 | Pre-existing reds: seated.test, densityWiring, steering-loose — fix or fence named | chain | lane02/05/14 baselines |
| 15 | Suspension resume/audit (only after `2b040708` state known; no duplicate tune) | §1 | 79/R, 78/06 envelope |
| 16 | NPC/house asset-quality picture pack (children/small NPCs, house geometry) | §1 small chars | lane14 debt ranking |
| 17 | Continuous whole-gameplay tester, worst-first, feeds blockers live | all | lane12 capture scheduling |
| 18 | Integration-prep/conflict audit (apply-check Drive81 patches vs frozen base, pairwise conflicts, package.json chain hand-merge plan) | chain | lane12 census method |

Acceptance per lane is a before/after probe Ratin's verdict can be checked
against (bus counter-hold beta sign at 5 s; draw count worst pose shadows-ON;
seated hero visible per cab; R@5 vs R@40 per class; GitHub readback sha per
batch), plus targeted tests. Probe targets are measured and reported, not
invented as Ratin-approved pins; any trace-pin rebase is listed for explicit
accept.

## 5. Integration / bundle / panel / GitHub chain (integrator, in this order)

Follow lane12's verification checklist verbatim; summary here is not a
substitute. If integrator `da179d2c` lands bundle/panel/GitHub first, verify
and build on it — do not redo.

1. Freeze: record HEAD/dirty of integrator tree; confirm ownership vs
   `da179d2c`/`d41bbe97`/`2b040708` in STATE.md. Re-apply-check every Drive81
   PATCH vs frozen base (lane07 stacks on laneP; laneI dropped as superseded;
   lane11 CREDITS paste + truck-decal deletion included or named parked).
2. Apply patches `--exclude=rebuild/package.json`; hand-merge test chain once,
   every command exactly once, count stated (165 at Drive81 census + N new
   lane tests; re-census, zero dup/orphan). Phase commits so a regression
   isolates: anchor → isolated bank → collision → vehicles (steering →
   turning radius → gear-1 → drift/bus-flip → accel last) → visuals/character
   → camera last. Park any lane that breaks pins; name it, never waive a pin
   to merge. Anchor/fence accepts (lane04 list, w27b/w05) recorded by name.
3. Bump label together: hud.ts `BUILD_LABEL`, regression-guard
   `EXPECTED_LABEL`, main.ts `buildLabel` → `Drive82+walkfix` (or Drive81 if
   that label never shipped — state which and why; never drop walkfix).
4. `npx tsc --noEmit` (rc recorded), targeted matrix per phase, then **ONE
   full `npm test`**, uninterrupted, tee'd to log with rc + wall time +
   PASS count. No lane's solo green substitutes. Pre-existing reds either
   fixed in lane14-of-Drive82 or named in the report with baseline proof.
5. Perf census 41 poses main+shadow on frozen tree; worst pose vs
   ≤150 draws / ≤350k tris; per-vehicle attribution for bus/thar/rpickup/
   ptruck. A frame >150 is a named regression with top contributors, not a
   footnote.
6. `npm run build`, zero-fetch bundle `panel-drive82.html`; record sha256,
   byte size, GLB count (21 at census), per-GLB breakdown, budget headroom
   (11 MiB hard default; raising it is explicit, never silent). Verify:
   one `__GLB_JSON__` block, no `type="module"`, guard before payload before
   IIFE, no external src/href/CSS url(), three.js MIT footer, new label ×1 /
   old label ×0, offline load zero fetch/XHR/WebSocket, `loadErrors=[]`,
   heroLoaded true. Missing-GLB fallback box = fail.
7. Install verbatim into panel artifact `haryana-delivery-game`; sha before/
   after identical; attempt load confirmation; headless audit timeout =
   "load UNCONFIRMED" plainly — never call it ready on an unconfirmed load.
8. Tester screenshots worst-first, timestamped, frame-rate note, shadows ON,
   scheduled at low load: worst flaw first, then bus drift hold, seated hero
   per cab (incl. single-atlas), bridge drive both ways, HUD 512×288 + spawn,
   hero walk/jump/punch in-frame (followCam asserts), porch mount, rock
   field, Tacoma front/lamps, truck paint sides/rear, sedan/bike, haveli
   interior. Headless labelled; evidence over adjectives.
9. Local Git commit of integrated tree (message names Drive82, phases, parked
   lanes, accepts). Rollback point = previous drive's head, recorded.
10. GitHub: re-fire batches 17→18→19 first (readback sha each, prompt
    approval handling), then freeze re-diff + secret scan + regenerated
    F-batches ≤900 KB (source/docs/CREDITS/bundle-parts split recipe if
    bundle goes up: ≤700 KB parts + README sha256/reconstruct). Exclude
    `mint-truck-page.html`, lane scratch clones, `__pycache__`. Report pushed
    head vs local head; name excluded binaries (§3.9) and the real-git/
    Release decision owed by Ratin. GitHub blocks never block building;
    local work continues and the gap is named.

## 6. Watchdog: resume-not-restart (20-minute cadence)

Ratin 2026-12-23 21:11: team must not stop on his feedback while he waits;
quiet work resumes automatically — **resume, not restart**. The 22:53 idle
times (integrator 28 m, GitHub 44 m, suspension 47 m) are exactly the failure
this section exists to catch: idle with work owed is named with its cause,
not papered over.

- Every ~20 min check `drive82/STATE.md` + lane dir timestamps + integrator
  phase + push-log. Healthy = a lane landed, a phase committed, a batch
  readback, or agents verifiably running. Report real concurrent count,
  never cumulative as concurrent, never 100 unless verified.
- Coordinator/integrator/lane dead or stalled >20 min: respawn **with a resume
  brief** pointing at STATE.md, existing `PLAN.md`/`PATCH.diff`/`REPORT.md`,
  push-log and last phase commit. The respawned agent finishes the open item;
  it does not re-plan the drive, re-clone over scratch work, re-run landed
  lanes, or re-push confirmed batches. Cause named in next report (approval
  expiry/wait, depth limit, execution-risk flag, load).
- Standing approval covers local spawn/integrate/bundle/panel-install/
  screenshots/local Git and the GitHub push Ratin directed; stop only when
  Ratin says stop. No purchases, no multiplayer, no Sketchfab auth bypass,
  no PAT in chat. Execution-risk flag recurs: plain-read only, work from
  clean base, apply only diffs read, state blocker, continue safe lanes.
- Depth: Drive81 coordinator was depth1, its lanes depth2 (cannot spawn).
  Before ending, coordinator chains the Drive83 successor (same shape:
  verdicts → landed → blockers → lanes → chain → watchdog → report) if depth
  allows; if depth blocks it, STATE.md says so explicitly for watchdog/main
  respawn. The chain must never depend on Ratin chasing status.

## 7. Report shape (to Ratin, worst first)

Worst remaining flaw first with screenshot; what changed in plain words
against each §1 verdict (17:03 / 20:47 / 21:11–21:39 separately); integrated
vs parked lanes by name; panel label + load status (UNCONFIRMED if so);
GitHub head vs local head + batches confirmed by readback + excluded binaries
named; % built/proven vs Master Plan v2 re-measured honestly (last 52% /
40%-conditional / 0-8 gates — do not inflate); real cumulative vs concurrent
team count + idle minutes per stalled lane; picture keep/next questions one
by one (animals, Scorpio/Bolero/Bullet/sedan, haveli D1–D5, dhoti re-show);
what is unverified until his real-Chrome drive (feel, FPS, sound, drift
catch, porch cap, gear-1 duration, bridge crossing). His screen beats every
internal score. Gate0 stays UNPASSED until he drives it.
