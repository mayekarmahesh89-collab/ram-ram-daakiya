# Drive83 successor brief — Ram Ram, Daakiya!

Written 2026-12-23 ~23:20 GMT (successor lane, plain read/write only, no code,
no panel, no GitHub). For the Drive83 coordinator. Read this, then
`hidden_files/drive82/STATE.md`, then the Drive82 lane `REPORT.md`s (18 lanes
landed 23:05–23:20), before spawning anything. Drive81 inputs are summarised
in `hidden_files/drive82/SUCCESSOR.md` §2 — do not re-run them, integrate them.

## 0. Resume, do not restart (read first)

Gate0 is UNPASSED until Ratin drives in real Chrome. Headless/SwiftShader
traces, FK numbers, analytic occlusion/sightlines and probe tables are
regression evidence only — never "feel/FPS/sound verified", never "realistic",
never "done" for Ratin. Never drop the Drive20 minute-detail fixes or walkfix;
label every build `DriveNN+walkfix`. No purchases, no multiplayer, no map
expansion until master quality. Never claim Claude Opus / Grok / Gemini ran
unless the exact model was verified on screen — none was verified in
Drive80/81/82 (Opus locked on Free plan at last check). Report cumulative vs
concurrent team count honestly, timestamped; never claim 100 concurrent
unless verified (Drive82 spawn was 1 coordinator + 18 lanes = 19 concurrent
coordinator-owned, plus 3 pre-existing lanes, not 100).

### Live state at ~23:20 GMT — integrator still committing, nothing frozen

- **Integrator `da179d2c`** (Drive79 + bus + kept-assets test/bundle/panel/
  GitHub): **still committing, no freeze, no bundle, no panel** (lane18,
  23:05). Tree `hidden_files/drive79/integrator/repo`, detached HEAD
  `1e04a4b` at 23:04:42 GMT and moving during the audit (past Drive81 bases
  df7a861/48ee6ea via 651f68b, b158fb4/f32836d/fffba3c, 80534a1, a88efae,
  6c38b5b, 1e04a4b; lanes also saw a88efae / b37d0df / d4b6755 / 6c38b5b +
  dirty `vehicles.ts` at various 23:04 checks). Label still
  **`Drive79+walkfix`** (hud.ts BUILD_LABEL + regression-guard
  EXPECTED_LABEL; main.ts imports BUILD_LABEL — lane18 found no separate
  literal, verify the 2-vs-3 sites at freeze). Newest bundle on disk still
  `drive75/panel-drive75.html` (5,944,404 B); no panel-drive79/81/82.html;
  last verified panel install remains Drive70 verbatim, load unconfirmed.
  Idle ≠ finished and committing ≠ frozen: first act is an explicit
  stop/freeze + final HEAD + dirty state from `da179d2c` (parent/main owns
  nudging/closing it — do not duplicate or touch it). Whatever is committed
  stays; finish from its last phase, never redo from base. Coordinate
  ownership in `drive83/STATE.md` before spawning an integrator of your own.
- **GitHub push `d41bbe97`**: stalled, not complete. Batches 01–16 confirmed
  (main `81d0d919…` at batch 16); **batches 17–19 still NOT on GitHub**
  (batch 17 `approval_expired`, exit 3, push-log mtime 22:41:52 GMT,
  untouched at lane08's 23:07 check). Resume from the push-log per lane08's
  exact re-fire plan; do not re-push 01–16; one pusher only (blocker 3).
- **Suspension `2b040708`**: landed state still unknown, no report/patch dir
  on disk under drive79/80/81/82 (lane15). Suspension content IS in the
  integrator tree (laneR + kept-assets profiles for all 13, chain includes
  drive79Suspension) but whether 2b040708 has more unlanded work is
  unproven — parent must close it out before anyone retunes suspension.
- Main repo `~/workspace/ram-ram-daakiya` (million-drive20, Drive31+walkfix,
  dirty) is stale — NOT the integration tree, do not build panel from it.
- Execution-risk flags fired again in Drive82 (lane01 clone step ~23:05,
  lane14/15/18 exec listings). Ratin's plain go-ahead is on record
  (2026-12-23 22:06 GMT). Lanes: plain-read flagged content; if a flag fires
  on your work, stop executing that content, report it, continue safe work
  from clean base applying only diffs read. No bypass, ever. Lane01's
  quarantined clone `drive82/lane01-bus-flip/repo/` must be discarded, never
  run/applied/built in.
- Maintain `hidden_files/drive83/STATE.md` from minute one: frozen base hash,
  lanes spawned/landed/parked, phase commits, test results, bundle sha/size,
  panel status, GitHub head, real concurrent count, idle minutes per lane.
  This file is what the watchdog resumes from (§6).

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
it" — batched approvals, no per-file pop-ups (cards can still expire, §3.3).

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
Haryana Roadways, slug fingerprint-verified). Bullet candidate skipped
("Next"); Indian-man-in-dhoti picture was not visible to him — no verdict,
re-show (lane04 item 9, with static/unrigged cost stated). Bright candidates
get made rusty to match theme. Per-vehicle suspension/driving feel exactly
right. Team must not stop on his feedback while he waits; quiet work resumes
automatically (§6).

Standing from earlier verdicts (do not regress): enter every house, ride the
horse, GTA W+S burnout + A/D donuts, per-tyre suspension over rocks, open
doors, jump/crouch, horse ~60 km/h + space jump fences, change driving views,
cones/road objects must not act as walls, crops shake with wind/horse/driving,
exhaust identifiable per vehicle, ladders/roofs, rusty cohesive theme across
houses/NPCs/animals, picture for every asset candidate before download.

**Awaiting Ratin, one by one, download nothing until keep/next:** haveli
D1–D5 (lane02 DECISION-PACK — "Haveli: all recommended" unlocks it);
animals Q1–Q6 (lane03: H1 horse / C1 bull / D1 shepherd viewers,
Quaternius fallback, custom-licence itch, Sketchfab #7/#8 parallel?);
cars Q1–Q10 (lane04: Classic Indian Sedan, Silver Sedan, Black SUV=
Scorpio, 1990s Boxy SUV=Bolero, Rusty Abandoned SUV, Vintage Classic
Motorcycle=Bullet, Auto A/B tyres, tractor download-for-rusty-preview,
dhoti re-show, Thar rust depth); NPC/house Q1–Q15 (lane16: children
C1–C5, adults A1–A5, houses H1–H5). Parent opens each viewer/picture live
with him sequentially — never describe from the REPORT instead of showing.

## 2. Drive82 landed patches/reports (inputs — integrate, do not re-run)

18 lanes landed REPORT.md 23:05–23:20; 10 carry PATCH.diff (01, 05, 06, 07,
09, 10, 11, 12, 14, 15), 8 are report/pack only (02, 03, 04, 08, 13, 16, 17,
18). No lane did panel/GitHub/label. **No combined verification exists:**
full `npm test` was run by NO lane in Drive81 or Drive82 — integrator chain
still owes freeze + tsc + ONE full `npm test` + perf census + bundle + panel
+ screenshots + GitHub on the frozen combined tree. Bases diverge (integrator
HEAD moved all evening), so every PATCH is re-apply-checked at freeze; stated
bases below are the check starting point, not a guarantee.

Drive81 patches still unintegrated inputs (detail: drive82 SUCCESSOR §2):
01 HUD 248→204px, 02 hero/seated + followCam/heroProof, 03 bridge test-only,
04 accel anchors (**explicit accepts owed**), 05 drift (**no longer applies**
— lane18/lane01: main-glue fix already landed as 651f68b, vehicles.ts moved;
rebase, check driftGain/rearDrop/thar-scrub not already in tree, do not
force), 06 collision stone-scrub, 07 human (stacks on drive80 laneP punch;
lane12 found/fixed its armBack-swallowing comment), 08 sedan/bike lamps
(drive80 laneI superseded, drop), 14 house tints. Lane18 apply-check vs
1e04a4b: clean = 01/02/03/04/06/07/08/14; FAIL = 05 only. package.json
triple conflict (lane02+05+06): apply all `--exclude=rebuild/package.json`,
hand-merge chain once (165 cmds at census → 168 with drive81Drift/
drive81HeroVis/drive81Collision, + N Drive82/83 lane tests, re-census).

- **01 Bus flip — FLAG-STOPPED, candidate only, NOT verified.** Execution-
  risk flag ~23:05 stopped the lane; clone quarantined (discard it).
  PATCH.diff is hand-written from plain-read vs df7a861+lane05: bus capK
  .30→.22, capQ .60→.35, capSlope 0→−.18, counterFloor .60→.45 (cap
  ~5.1°→~3.3° full counter; scooter/bike capSlope<0 precedent), lorry scrub
  .55→.75, truck 1.0→1.15. **NOT applied, NOT probe-run, NOT test-run** —
  bus drift is NOT fixed; do not integrate blind. Before (lane05): beta
  +11.8→−10.2 @5s full counter, −.45 flips too, onset/catch/stop clean.
  Named risk: too-small cap spins instead of flipping — probe.ts §1 (beta
  sign AND magnitude @5s, full + −.45, bleed >1.5 km/h/5s) distinguishes;
  bisect capK .22↔.30 if overshoot. Into-steer crawl pirouette parked
  (sedan 432°/8s, late yaw 72°/s; dBase/wDyn suspects, probe.ts §2).
  Resume order in REPORT: clear flag → reconcile lane05 onto frozen base →
  probe before/after → targeted drift tests.
- **02 Haveli — D1–D5 unanswered, hall-only, build correctly NOT started.**
  No PATCH by design. DECISION-PACK.md (D1 B north expansion courtyard 7×6;
  D2 parametric-ours 169 boxes +0 draws vs Mint closed shell; D3 horse tether
  only + bike/scooter blocked at darwaza, cycle exempt; D4 re-home west cows;
  D5 jharokha room, no front gallery) + PATCH-PLAN.md (atomic ~600–900 lines,
  6 files, guard delete/invert same lane, gates listed). Unlock: Ratin
  answers. Never label haveli done; carry "hall-only, D1–D5 owed".
- **03 Animals — picture pack, nothing downloaded.** PICTURE-PACK.md H1/C1/D1
  vinish (CC BY, licence/clips/tris re-verified 23:04) + Quaternius CC0
  fallback card. Kept #7/#8 still Sketchfab-401; decimation 53k–130k→≤20k
  unproven (ears/tail/mane first); H1 no jump clip (authored jump planned);
  no direct stills — viewer links are the picture step. Gait/ride/jump plan
  in REPORT executes only after keep + file in hand + ONE decimation test.
- **04 Cars — picture pack, nothing downloaded.** Sedan now has candidates:
  Mint "Classic Indian Sedan Car" CC0 19,774 tris/5 islands (Ambassador-
  read, strongest) + "Silver Sedan Car" alternate; Scorpio=Black SUV,
  Bolero=1990s Boxy SUV, Bullet=Vintage Classic Motorcycle (fork cut
  unverified), autos A/B single-shell (wheel-cut risk, tyres question is
  Ratin's), tractor 3 islands (cut risk HIGH + rusty-preview gate), dhoti
  static/unrigged. No licence-safe literal Scorpio/Bolero/Bullet/Thar —
  do not re-hunt expecting different. Rusty conversion pipeline + Q1–Q10
  order in REPORT. Parent eyeballs each picture on screen before showing.
- **05 Perf — law bust ~2×, ratchet gate PATCH, no runtime reduction.**
  Law ≤150 draws/≤350k tris main+shadow; Drive75 measured 246/315,639
  tacoma-front, 211 spawn, 5/9 >150 shadow-OFF; modelled shadows-ON
  ~281–316 draws / ~406–476k tris (modelled, re-shoot owed). Census
  residual 54 draws is fiction since fleet seeded: near fleet at spawn
  models 101 draws/117.5k tris before world/hero/NPCs. Stop quoting
  "136 at spawn, inside law". PATCH = `tools/perf-gate.mjs` + test +
  package.json append (165→167; hand-merge): per-GLB ceilings = today's
  raw, fleet pin 131, bust printed every run — ratchets, does NOT pass law.
  Verified scratch rc0 + apply-check clean. Reduction spec ranked (parked
  proxy 70→35m ≈ −25/−15 draws; parked detail earlier; dakghar 13→4–5;
  sedan/lorry/bike static merge; single-atlas decimation picture-first) —
  none shipped unverified. Census tool world-only, not in chain, esbuild
  undeclared (hoisted 0.25.12). Cap conflict named: vram.ts 130/300k vs
  law 150/350k — integrator/Ratin name which governs.
- **06 Cab glass — DONE in scratch, side/front proof; rear chase honest.**
  PATCH (67,084 B, 7 files, `--binary`, base a88efae, scratch 6027cbc):
  `tools/cab-glass-fix.py` splits painted-window tris into `cab_glass` BLEND
  pane sharing body positions; bus 1,875 tris/11.10 m², ptruck 191/1.72,
  rpickup 968/1.94 (geometric greenhouse, pillars glass — least faithful);
  thar open tub, correctly no pane. Sightline blockers: side/front torso
  →0 (bus head still clips pillar 1→1, pagdi grazes window top, dirt
  islands remain); **bus/ptruck rear-chase hero still invisible by geometry**
  (seat backs/cargo, no rear window) — judge via side/front/driver views,
  never claim rear-chase visibility. RHD proven analytic all four (seat/
  grip/wheel/entry x<0, passenger slide-across ok); **bus has no painted
  door either side** (entry climbs through window band — repaint/panel
  named, not faked); thar/rpickup no door_hinge, no swing. +1 draw ×3 for
  perf budget. Tests: new drive82CabGlass 41/41, entry/seating targeted
  PASS, tsc clean, apply-checked on pristine archive. Shot plan in REPORT.
- **07 Turning — PATCH spec-table only; parking accept gate (blocker 6).**
  steerDeg (parking) + radiusFull (road) decoupled, both retuned: pickup
  R5 3.35→4.75 / R40 21.85→17.57, sedan 3.03→4.33 / 18.56→14.95, bus R40
  32.60→26.02 (kinR 8.61 kept), bike R40 unchanged 16.49 (lat-g law; cut
  caused slide capture, reverted), cycle unchanged (cliff). Still not
  fully real at parking by compromise (Tacoma kinR 4.64 vs real ~6.0).
  **Cost: cars lose single-sweep U-turn on 8m road** (swept dia pickup
  6.7→9.5m etc.), 5m gali only cycle/scooter/bike — Ratin never complained
  parking too tight, lane08 inferred it. Hunks separable: radiusFull-only
  is the fallback. Pin fails listed (steering-lock 1, steering-power 2,
  curvePhysics 3 split-mu wider-and-stable, steering-loose cliff) —
  explicit accepts owed, no pin edited. Heavy hunks vs moved integrator
  radiusFull: reconcile, do not blind-apply.
- **08 GitHub — prep only, NO push, ownership is the blocker.** Batches
  17–19 intact/verified/secret-scan 0 hits, ≤900 KB each (17: part-08
  580,130 B; 18: part-09 686,956; 19: part-10 + second-team/tools/push doc
  651,310; total 30 files/1,918,396 B); parts 01–10 concat 5,944,404 B
  sha256 `cece543d…9161` = README. Exact sequential re-fire + per-batch
  readback (head sha + get_file_contents vs per-part sha256 in REPORT) +
  approval_expired/timeout/head-moved rules in REPORT — owning pusher runs
  it verbatim. F1–F5 delta numbers stale, regenerate at freeze. Binaries
  excluded named (93 files/12,260,199 B integrator snapshot); batch-01
  process.py email hits already public — eyeball, scrub = Ratin decision.
- **09 Gear1 — slew lever CANNOT fix gear-1 duration; accepts pack.**
  Bound slew=99: auto gear1 4.30→4.28s, lorry 2.38→2.35, truck 2.02→1.97.
  Duration is gearing + gearAccel (auto top 24 km/h @1.55, bus 18 @1.55,
  sedan 28 @3.00). Variant A bite-exempt rejected (jerk cost, no gain;
  PATCH-alt saved); B-strong rejected (jerk caps FAIL ×3). PATCH = B-mild
  slew +1.0 lorry/truck/auto = tip-in prep only (0–20 −0.01/−0.02, gear1
  ~unchanged, jerk headroom halves) — apply only on ACCEPTS B1. ACCEPTS.md
  §A restates all lane04 anchor/fence accepts (w27b 0.85 vs ≤0.7, w05 0.90
  vs ≤0.70, M/I/A, ceilings) — still owed, nothing rebased here. Real fix
  if Ratin confirms "1st gear slow" in Chrome: gearTops/gearAccel lane
  (ACCEPTS C1) with own pin accepts. Bus 0–60 17.43 / ptruck 14.42 and
  grass/crop crawl unchanged.
- **10 Heavy — bus/ptruck physics + capsule + CREDITS PATCH.** Lane11
  numbers exactly: bus gripG .76→.62, brake 3.2→3.7, maxKmh 88→84; ptruck
  .78→.66, 3.4→3.8; FOOTPRINT bus half 3.6→3.31, ptruck 2.7→2.44
  (invisible wall +.29→+.01m/end; corner clip worsens .32→.51m named,
  corner-kiss shot owed). 60–0 bus 24.1→21.8m, ptruck 22.9→20.8m.
  **Pin rebase accept owed: steering-loose cruise bus 50→44, ptruck 50→48**
  (grip-cut caused, baseline PASS). CREDITS slugs in 5 text places;
  integrator MUST run restore-glb-credits.py on final assets or gate fails
  18 ways by design. Grip cut × lane01 flip: re-run drift trace combined.
  Apply-check OK vs d4b6755.
- **11 Collision — heavy porch mount repriced mass-neutral PATCH.** Stacks
  on drive81 lane06. Scrub `3*(h/R)^2*sqrt(2100/mass)` → `min(2.2,3*(h/R)^2)`
  pickup-anchored: bus veranda raw .43→.98, ptruck .50→1.00, feather still
  mounts, nothing new walls, no pin rebased, targeted PASS. Mount law kept
  (bus/ptruck/thar nose-first veranda; chabutra/plinth table pinned; peepal
  nobody; light gaadi kerb-block) — option D block-nose-first priced,
  one-line lever, NOT patched; CHROME-CHECK.md item 1 is Ratin's A-vs-D
  verdict. Rocks/cone/baad byte-identical retained.
- **12 Human — jump extension + crouch re-solve PATCH (stacks laneP→07→12).**
  Fixes lane07's comment-swallowed armBack (jump arm swing was silently
  dead, now test-asserted); crouch sole −.145m buried → −.033m inside IK
  clamp (hipsDrop −.19/thigh −.92/shin 1.08/foot −.16; headroom thinner,
  spine lever named); jump extend/tuck/brace phase tables (apex unchanged,
  continuity ≤.12 asserted). Walk/run scaling audited, no retune (cadence
  law correct; "fast walk" lever = camera/engage, Chrome-judged). Punch
  contact frames still NOT shot — PUNCH-CAPTURE-SPEC.md deterministic list.
  heroGait 161/0, heroActions ALL PASS scratch. Guard chin-tight still
  needs arm IK (named ceiling).
- **13 Captures — pack ready, NO frames (correctly).** Lane01/02 not
  integrated + label Drive79 + load gate closed (load1 to 8.34) = nothing
  honest to capture. `capture-drive82-lane13.mjs` 9 shots worst-first
  (bridge ×4 held-W, HUD 512×288 DOM-rect occlusion, hero walk/jump/punch
  followCam+heroProof asserts, shadows ON ≥1024, load1<2 gate) dry-run
  correctly refused drive75 bundle. Run at freeze, low load; eyeball pass
  appended after. Bridge/HUD/hero frames remain owed.
- **14 Reds — densityWiring FIXED; seated/steering upstream accepts owed.**
  densityWiring was real bug: PARKED_SEED 9→13 counts + bus/thar seeds in
  road corridor → counts 13/67, bus→(−36,−34), thar→(28,32), **ALL PASS
  55, audit 43/43** (PATCH 2 files, base 1e04a4b). Collateral reds fenced:
  fleet/lane04Vehicles/drive75Seed/spawnGuard rc1 (missing FOOT/FP for
  bus/ptruck/thar/rpickup + 9→13 counts) — mechanical fix, integrator/
  lane18, seed moves verified vs their constraints (prediction, not run).
  seated.test 2328/0 at 1e04a4b — fixed upstream b158fb4+ with *proposed*
  surfaces: **explicit accept owed**. steering-loose PASS upstream via
  a88efae pin rebases with no accept record: **explicit accept owed**
  (verify bus need=NaN fixed by tuning, not masked).
- **15 Suspension — audit + test-size PATCH; 2b040708 unknown.** Profiles
  for all 13 landed, signatures match, per-tyre envelope genuinely
  per-corner (laneR/78-06 numbers in REPORT). **Proven red pin:**
  drive79Suspension asserts `size === 9` vs IDS=13 — fails by arithmetic,
  add to pre-existing reds; PATCH (test-only) pin → `size === IDS.length`,
  not apply-checked/run (flag), drop if 2b040708 already fixed it. New-fleet
  rock independence + dive/roll ordering unpinned (analytic only: bus dive
  3.44°/roll 3.29° — bus roll > lorry is Ratin feel call). No retune done.
- **16 NPC/house — picture pack Q1–Q15, nothing downloaded.** No children
  in game; no free candidate meets whole bar. Best combo named: C1 vinish
  Child (CC BY, ~1k tris, Idle/Walk/Run) + C3 kite kid story fit, A1
  Digiboy 9 pilot-one (CC BY, posed no anim, retarget + tri law cost),
  H1 parametric house variants (only fix preserving 14/14 enterable, +0
  draws), C5 MakeHuman long route. Shells (H2/H3) horizon/far only, never
  core. Licence flags: C2/C3 polyfork raw-redistribution vs public repo;
  H4 unverified + fetch flagged. Paid on-brief packs disqualified named.
- **17 Tester — nothing passable yet; blocker feed + capture queue.**
  Integrator chain is blocker #1; verdict mapping 17:03/20:47/21:11 in
  BLOCKER-FEED.md; 9 worst-first capture sets queued shadows-ON at low
  load. Recount unchanged: 52% built / 40% proven-conditional / 0-8 gates
  — do not inflate until re-measured on a frozen combined tree.
- **18 Integration-prep — no frozen base; apply/conflict/phase plan.**
  Integrator still committing (§0); lane05-drift FAIL vs 1e04a4b; label
  Drive79; bundle/panel/GitHub none landed; suspension inseparable;
  flag fired, plain-read after. Apply-check table, pairwise conflicts
  (package.json triple, main.ts lane02-vs-08, vehicles.ts, hud.ts label
  last) and phase order in REPORT — §5 below follows it, re-run at freeze.

## 3. Biggest remaining blockers, ranked (Drive83 exists to kill these)

1. **No freeze, no combined verification, no bundle/panel.** Integrator
   `da179d2c` still committing at 23:04+, label `Drive79+walkfix`, newest
   bundle drive75, panel last verified Drive70 load-unconfirmed. Drive81
   (14 lanes) + Drive82 (18 lanes) patches have never met in one tree:
   no tsc, no ONE full `npm test`, no census, no shots on combined state.
   Every apply-check is vs a moving target. Drive83's first job is freeze
   (§5.1) then the chain — more lanes on an unfrozen base is motion, not
   progress. Collateral reds (fleet/lane04Vehicles/drive75Seed/spawnGuard
   FOOT/FP, drive79Suspension size pin) will hit the full run; fix/fence
   named in §2.14/15 before discovering them mid-chain.
2. **Bus drift counter-hold flip — candidate unverified.** Sustained full
   (and −.45) counter + W + Space flips bus into opposite drift by ~3 s
   (beta +11.8→−10.2 @5s); lane01 flag-stopped with a plain-read candidate
   (cap shrink) and ready probe, zero after-numbers. Lane05-drift rebase
   onto frozen base is prerequisite; lane10 grip cut interacts. Do not
   claim bus drift done. Neighbours: into-steer crawl pirouette, lorry/
   truck bleed candidate, w27b/w05 fences vs ≤0.7 contract (explicit accept).
3. **GitHub batches 17–19 unpushed + binaries excluded.** Drive75 bundle on
   GitHub incomplete (parts 01–07, cannot reconstruct); payload verified
   and secret-clean, ownership/approval-card expiry is the blocker. Re-fire
   17→18→19 promptly per lane08, readback sha each, only then regenerated
   F-batches. Connector snapshot is UTF-8 only: 93 binaries/12,260,199 B
   cannot go, clone cannot run full game, deletions cannot propagate —
   true "everything" needs Ratin-approved real-git push (never PAT in chat)
   or Release zips, asked once plainly. Name exclusion in every report.
4. **Perf law bust ~2×.** 246 draws shadow-OFF worst measured, modelled
   ~281–316 / ~406–476k tris shadows-ON vs ≤150/≤350k; near-spawn seeded
   fleet is the cause, residual fiction retired, no gate in chain until
   lane05 ratchet lands. Drive83: census frozen tree shadows-ON (measured
   residual, not modelled), land ranked reductions with before/after shots
   at 35–55m (parked proxy/detail, dakghar merge, static merge; decimation
   picture-first), name governing cap (law vs vram.ts), every pose ≤150/
   ≤350k or named regression with top contributors. New kept vehicles
   5 draws but ~19k tris each; cab glass +1 draw ×3.
5. **Picture verdicts owed — haveli/animals/cars/NPC (download nothing).**
   Haveli hall-only vs darwaza→courtyard→stairs→rooms (D1–D5 unanswered,
   atomic Phase-B ready to spawn on answer, no half-wiring). Horse/cow/dog:
   #7/#8 Sketchfab-401, vinish H1/C1/D1 + Quaternius awaiting keep/next,
   decimation/jump-clip gambles named. Sedan/Bullet/Scorpio/Bolero/auto-
   tyres/tractor-rusty/dhoti pack ready (lane04 Q1–Q10); sedan/bike visual
   verdicts stand until replacement kept. NPC children/adults/houses
   Q1–Q15 (lane16). Until keeps land: interim animals named interim, old
   cow stays, no ride/asset-quality claims. Sketchfab downloads are
   parent/Ratin logged-in Chrome work, no bypass.
6. **Turning parking accept gate + pin accepts.** Lane07 road fix is real
   (R40 down all classes) but parking realism costs single-sweep U-turns
   (3-point in gali/road for cars) on an inferred complaint. Integrator/
   Ratin accept whole patch, radiusFull-only half, or park — by name, with
   steering-lock/power/curvePhysics/steering-loose pin list. Same explicit-
   accept discipline for: lane04 anchors/fences, lane09 B1 (or reject
   B-mild, loses ~nothing), lane10 steering-loose cruise 44/48, lane14
   seated proposed surfaces + steering-loose upstream rebases. No silent
   waiver to merge, ever; parked lanes named.
7. **Gear-1 duration — slew cannot fix it.** Auto 4.30s / bus 3.22s /
   sedan 2.67s in 1st stand; bound test proves gearing+gearAccel is the
   cause. Needs Ratin Chrome confirmation then a gearTops/gearAccel lane
   (bus/ptruck pace 17.43/14.42 0–60, grass/crop crawl in same scope).
   Do not ship B-mild as "gear-1 fixed" — it is tip-in prep only.
8. **Seated/door proof incomplete despite cab glass.** Side/front torso
   proof analytic + pane asserted; bus/ptruck rear-chase hero hidden by
   geometry, bus no painted door, bus head/pagdi pillar graze + dirt
   islands, rpickup greenhouse pillars, thar/rpickup no door swing.
   Worst-first seated/entry shots per cab owed (lane06 plan) before
   claiming entry/seating works; bus door repaint/panel is a named lane.
9. **Captures owed across the board.** Bridge-drive frame + Ratin crossing
   both bridges both ways; HUD 512×288 pixel proof; hero walk/jump/punch
   in-frame (followCam asserts, lane13 pack ready); punch contact/whiff
   pair; bus drift hold; porch/corner-kiss; haveli interior; Tacoma lamps/
   truck paint/sedan/bike frames. All shadows-ON, low load (load1<2),
   timestamped, eyeball-ranked worst-first. Load-poisoned frames are not
   evidence.

Just below the line, still owed: suspension 2b040708 close-out + new-fleet
rock/dive/roll pins from measured values; collision A-vs-D Chrome verdict;
human guard arm-IK ceiling + crouch lintel headroom; NPC/house geometry
(env .35 with H1); tyre/exhaust sound = Ratin's ear; 80 km/h feel =
camera/FOV + pace, Chrome only.

## 4. Whole-team parallel lanes (spawn in one wave; ~18 real agents)

Team rule: never one person on a massive task. Coordinator + integrator +
continuous tester are distinct roles, not lane workers. **Freeze first
(§5.1): lanes 01/05/06/07/09/10/11/12/14/15 below are integration of
landed patches, not new scratch work** — spawn new-code lanes only against
the frozen hash recorded in STATE.md. Each lane: `PLAN.md` first, own dir
under `hidden_files/drive83/`, scratch from frozen base (state the hash;
integrator tree untouched by lanes), `PATCH.diff` vs base + `REPORT.md`
worst-first with before/after probe numbers, targeted tests green, scratch
commit. **No panel install, no GitHub, no label bump inside lanes** —
integrator owns those. Lanes sharing a file name their merge owner up
front (vehicles.ts: one owner — bus-flip/turning/heavy/gear1 sequence by
integrator phase order, §5.2). Picture-first lanes download nothing
without Ratin's keep. Report real concurrent count at spawn; cumulative
at landing; never 100 unless verified.

| # | Lane | Kills blocker | Inputs |
|---|---|---|---|
| 01 | Bus flip verify: discard quarantined clone, lane05 rebase check, probe before/after candidate, bisect capK, crawl pirouette measure | 2 | drive82 lane01 REPORT/probe.ts, lane05-drift, lane10 grip |
| 02 | Haveli: D1–D5 pack to Ratin via parent; Phase-B build ONLY if answered, atomic, guard inverted | 5 | lane02 DECISION-PACK + PATCH-PLAN |
| 03 | Animals keep/next support: viewer cards to parent; prep/decimation ONLY after keep | 5 | lane03 PICTURE-PACK + gait plan |
| 04 | Cars keep/next support Q1–Q10; prep (wheel cut/rusty render) ONLY after keep, tractor preview only with explicit OK | 5 | lane04 REPORT order |
| 05 | Perf measured census shadows-ON on frozen tree + parked proxy/detail + dakghar merge with A/B shots; land ratchet gate | 4 | lane05 spec/gate, glb-census |
| 06 | Seated/door shots per cab (side/front/rear labelled) + bus painted-door repaint/panel design | 8 | lane06 shot plan, cabGlassState |
| 07 | Turning accept pack: gali/road U-turn + R@5/R@40 for Ratin/integrator; apply whole/half/park per decision | 6 | lane07 table/pin list |
| 08 | GitHub owner support: confirm d41bbe97 closed/transferred, re-fire 17–19 checklist, freeze F-regen + secret scan (pusher = owner only) | 3 | lane08 exact plan/shas |
| 09 | Gear1: ACCEPTS §A/B1 decision pack; gearTops/gearAccel lane ONLY if Ratin confirms slow in Chrome | 7, 6 | lane09 ACCEPTS/probes |
| 10 | Heavy combined verify: lane10 + lane01 drift trace, corner-kiss shot, CREDITS restamp check | 2, 6 | lane10 REPORT worst #1–4 |
| 11 | Collision Chrome-check pack to Ratin (A-vs-D first); corner-circles footprint if kiss-through seen | 9 | lane11 CHROME-CHECK |
| 12 | Human captures: punch contact/whiff, jump trio, crouch sole/lintel per spec; arm-IK scoping only | 9 | lane12 PUNCH-CAPTURE-SPEC |
| 13 | Capture run at freeze low load: lane13 pack (bridge/HUD/hero) + eyeball worst-first | 9 | lane13 harness/gates |
| 14 | Collateral reds: fleet/lane04Vehicles/drive75Seed/spawnGuard FOOT/FP + counts; seated/steering accept records | 1, 6 | lane14 worst #2–4 |
| 15 | Suspension: 2b040708 close-out support, size-pin patch apply-check, new-fleet rock/dive/roll pins measured | 1 | lane15 REPORT/PATCH |
| 16 | NPC/house keep/next support Q1–Q15; H1 parametric kit build ONLY if kept; A1 pilot ONLY if kept | 5 | lane16 REPORT |
| 17 | Continuous whole-gameplay tester, worst-first, feeds blockers live; capture queue owner | all | lane17 BLOCKER-FEED/PLAN |
| 18 | Integration-prep refresh at freeze: re-apply-check Drive81+82 patches, conflicts, chain census, accept ledger | 1, 6 | lane18 method + §2 bases |

Acceptance per lane is a before/after probe Ratin's verdict can be checked
against (bus beta sign+magnitude @5s full/−.45; worst pose draws/tris
shadows-ON measured; seated hero per cab side/front; R@5/R@40 + U-turn
swept dia; GitHub readback sha per batch; chain rc + PASS count), plus
targeted tests. Probe targets are measured and reported, not invented as
Ratin-approved pins; any trace-pin rebase is listed for explicit accept.

## 5. Integration / bundle / panel / GitHub chain (integrator, in this order)

Follow drive81 lane12 verification checklist + drive82 lane18 phase order
verbatim; summary here is not a substitute. If integrator `da179d2c` lands
bundle/panel/GitHub first, verify and build on it — do not redo.

1. **Freeze first.** Explicit stop + final HEAD + dirty state from
   `da179d2c`; ownership of `d41bbe97`/`2b040708` recorded in
   `drive83/STATE.md`. Re-apply-check every Drive81 + Drive82 PATCH vs
   frozen base (lane05-drift rebase; lane01 candidate only after probe;
   lane07 heavy hunks reconciled; lane12 stacks laneP→07→12; lane11 stacks
   on drive81 lane06; lane15 size-pin drop-if-duplicate; drive80 laneI
   dropped superseded). Accept ledger opened: lane04 anchors/fences,
   lane07 pins + parking gate, lane09 B1, lane10 cruise 44/48, lane14
   seated/steering upstream — each signed or lane parked by name.
2. Apply patches `--exclude=rebuild/package.json`; hand-merge test chain
   once, every command exactly once, count stated (165 census + drive81
   3 + Drive82 lane tests [perf-gate ×2, drive82CabGlass, drive82Collision]
   + N Drive83; re-census, zero dup/orphan; declare esbuild devDep or
   replace census bundling). Phase commits so a regression isolates:
   pre-edits (CREDITS slugs both copies + restore-glb-credits restamp,
   truck-decal delete) → anchors → isolated bank (HUD/hero-vis/bridge/
   lamps/human/tints/cab-glass) → collision → vehicles (steering → turning
   → heavy → gear1 → drift/bus-flip → accel last) → reds/suspension pins →
   visuals/character → camera last. Park any lane that breaks pins; name
   it, never waive a pin to merge.
3. Bump label together: hud.ts `BUILD_LABEL` + regression-guard
   `EXPECTED_LABEL` (+ main.ts literal only if one exists at freeze) →
   `Drive83+walkfix` (Drive81/82 labels never shipped — state that; never
   drop walkfix). Regression-guard is chain cmd #1: label before chain run.
4. `npx tsc --noEmit` (rc recorded), targeted matrix per phase, then **ONE
   full `npm test`**, uninterrupted, tee'd to log with rc + wall time +
   PASS count. No lane's solo green substitutes. Known reds either fixed
   (densityWiring done; collateral FOOT/FP + suspension size-pin in lanes
   14/15) or named with baseline proof — never attributed to wrong lane.
5. Perf census 41 poses main+shadow on frozen tree, measured residual;
   worst pose vs ≤150 draws / ≤350k tris (or governing cap named);
   per-vehicle attribution bus/thar/rpickup/ptruck + cab-glass +1×3.
   Frame >150 = named regression with top/shadowTop contributors.
6. `npm run build`, zero-fetch bundle `panel-drive83.html`; record sha256,
   byte size, GLB count (21 at census), per-GLB breakdown, budget headroom
   (11 MiB hard default; raising it is explicit, never silent). Verify:
   one `__GLB_JSON__` block, no `type="module"`, guard before payload
   before IIFE, no external src/href/CSS url(), three.js MIT footer, new
   label ×1 / old label ×0, offline load zero fetch/XHR/WebSocket,
   `loadErrors=[]`, heroLoaded true. Missing-GLB fallback box = fail.
7. Install verbatim into panel artifact `haryana-delivery-game`; sha
   before/after identical; attempt load confirmation; headless audit
   timeout = "load UNCONFIRMED" plainly — never call it ready unconfirmed.
8. Tester screenshots worst-first, timestamped, frame-rate note, shadows
   ON, low load (load1<2): worst flaw first, then bus drift hold, seated
   hero per cab side/front (rear labelled hidden bus/ptruck), bridge drive
   both ways, HUD 512×288 + spawn, hero walk/jump/punch in-frame
   (followCam asserts), porch mount + corner-kiss, rock field, Tacoma
   front/lamps, truck paint sides/rear, sedan/bike, haveli interior.
   Headless labelled; evidence over adjectives.
9. Local Git commit of integrated tree (message names Drive83, phases,
   parked lanes, accepts). Rollback point = previous drive's head, recorded.
10. GitHub: re-fire batches 17→18→19 first (lane08 plan verbatim, readback
    sha each, prompt approval handling, one pusher), then freeze re-diff +
    secret scan + regenerated F-batches ≤900 KB (source/docs/CREDITS/
    bundle-parts split if bundle goes up: ≤700 KB parts + README sha256/
    reconstruct). Exclude `mint-truck-page.html`, lane scratch clones,
    `__pycache__`, sync metadata. Report pushed head vs local head; name
    excluded binaries (§3.3) + deletion list + real-git/Release decision
    owed. GitHub blocks never block building; gap is named.

## 6. Watchdog: resume-not-restart (20-minute cadence)

Ratin 2026-12-23 21:11: team must not stop on his feedback while he waits;
quiet work resumes automatically — **resume, not restart**. The standing
failure is exactly §0: integrator committing unfrozen for hours, GitHub
pusher idle since 22:41, suspension idle with no artifact, lanes landing
patches nobody integrates. Idle/stalled with work owed is named with cause.

- Every ~20 min check `drive83/STATE.md` + lane dir timestamps + integrator
  phase + push-log. Healthy = freeze declared, a lane landed, a phase
  committed, a batch readback, or agents verifiably running. Report real
  concurrent count, never cumulative as concurrent, never 100 unless verified.
- Coordinator/integrator/lane dead or stalled >20 min: respawn **with a
  resume brief** pointing at STATE.md, existing `PLAN.md`/`PATCH.diff`/
  `REPORT.md`, push-log and last phase commit. Respawned agent finishes the
  open item; it does not re-plan the drive, re-clone over scratch work,
  re-run landed lanes, re-push confirmed batches, or re-ask answered
  picture questions. Cause named in next report (approval expiry/wait,
  depth limit, execution-risk flag, load, unfrozen integrator).
- Standing approval covers local spawn/integrate/bundle/panel-install/
  screenshots/local Git and the GitHub push Ratin directed; stop only when
  Ratin says stop. No purchases, no multiplayer, no Sketchfab auth bypass,
  no PAT in chat, no asset download before keep/next. Execution-risk flag
  recurs: plain-read only, clean base, diffs-read-only, state blocker,
  continue safe lanes; quarantined clones discarded, never executed.
- Depth: Drive82 coordinator was depth1, its lanes depth2 (cannot spawn).
  Before ending, coordinator chains the Drive84 successor (same shape:
  verdicts → landed → blockers → lanes → chain → watchdog → report) if
  depth allows; if depth blocks it, STATE.md says so explicitly for
  watchdog/main respawn. Chain must never depend on Ratin chasing status.

## 7. Report shape (to Ratin, worst first)

Worst remaining flaw first with screenshot; what changed in plain words
against each §1 verdict (17:03 / 20:47 / 21:11–21:39 separately);
integrated vs parked lanes by name + accept ledger signed/owed; panel
label + load status (UNCONFIRMED if so); GitHub head vs local head +
batches confirmed by readback + excluded binaries named; % built/proven
vs Master Plan v2 re-measured honestly (last 52% / 40%-conditional /
0-8 gates — do not inflate); real cumulative vs concurrent team count +
idle minutes per stalled lane; picture keep/next questions one by one
(haveli D1–D5, animals Q1–Q6, cars Q1–Q10, NPC/house Q1–Q15, dhoti
re-show inside cars Q9); what is unverified until his real-Chrome drive
(feel, FPS, sound, drift catch, porch A-vs-D, gear-1 duration, turning
3-point cost, bridge crossing, bus roll/door). His screen beats every
internal score. Gate0 stays UNPASSED until he drives it.
