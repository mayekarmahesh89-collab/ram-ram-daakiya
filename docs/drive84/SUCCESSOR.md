# Drive84 successor brief — Ram Ram, Daakiya!
Written 2026-12-23 ~23:37 GMT Drive83 coordinator. Read this, then
drive83/STATE-FINAL.md + STATE.md, drive82/INTEGRATION-READY.md, lane
REPORTs as needed. Resume not restart; stop only Ratin says stop.

## 0. Rules / live state
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
Never drop Drive20 fixes/walkfix; label DriveNN+walkfix. No purchases/
multiplayer/map expansion. Picture-first, download nothing without keep.
Never claim Opus/Grok/Gemini ran unverified (none verified). Real counts
cumulative vs concurrent, never 100 unless verified (Drive83: 20 peak).
- da179d2c integrator: owns drive79/integrator/repo, HEAD e85e8da 23:31
  DIRTY 4 files at 23:36, label Drive79+walkfix, no freeze/bundle/panel.
  Parent owns nudging/closing; do not touch/duplicate its tree. First act:
  record HEAD/dirty/ownership in drive84/STATE.md; snapshot freeze only
  when clean+declared or parent transfers ownership.
- d41bbe97 GitHub pusher idle ~87m, batches17-19 unpushed, main 81d0d919.
  ONE pusher: lane08 prep only unless explicit transfer recorded.
- 2b040708 suspension idle ~90m unknown; no retune until closed out.
- FLAGS: Drive83 integrator + lane18 clone/checkout flag-stopped ~23:30,
  lane14 final-commit flag. Quarantined, never run/apply/build:
  drive83/integrator/repo, drive83/lane18-*/scratch, drive82/lane01/repo.
  Ratin 22:06 go-ahead + standing approval on record; parent confirming
  plain-words coverage. Safe lanes continue from clean base, diffs read;
  flag on specific content = stop executing it, plain-read, report.
- Newest bundle drive75 5,944,404B; panel Drive70 load-unconfirmed;
  recount 52%/40%-cond/0-8 gates. Load1 0.59 at 23:36.

## 1. Ratin verdicts still open (his order)
17:03 driving/accel not best, jump/camera glitch bridge, bike look,
Tacoma back+right, houses walls/porch rear tyres, sedan bad, bike/sedan
radius, tyre sound, off-road slow, 80kmh feel; everything GitHub, batched
approvals. 20:47 accel drastic yet gear1 3-4s slow, torque missing, drift
circling weight/speed/pressure, walk/jump glitch, bridge wall, small
chars/assets poor, better/faster cars, horse realistic, Tacoma lamps,
small truck pace, Indian truck paint, collisions realistic, white rocks
walls, W+A+Space GTA drift, punches human flow. 21:11-39 picture-first
rusty: kept pickup#2, tractor maybe rusty preview, auto#4 tyres, cruiser
#5 rejected find Bullet, Scorpio/Bolero/Thar, tuk-tuk#6 quality bar,
horse#7 kept, cow#8 kept replace old, better dogs, Haryana/Rajasthan bus
(done asset), Bullet skipped Next, dhoti re-show. Standing: enter every
house, ride horse, burnout/donuts, per-tyre suspension, doors, jump/
crouch, horse 60+jump fences, views, cones not walls, crops shake,
exhaust per vehicle, ladders/roofs, rusty theme.
Awaiting one-by-one: haveli D1-D5, animals Q1-6, cars Q1-10, NPC Q1-15,
collision A-vs-D, turning A/B/C, gear1 accepts, perf cap. Card packs in
drive83 lane02/03/04/16/11/07/09 — parent shows live, never describe.

## 2. Drive83 landed (19/19; integrate, do not re-run)
Base snapshot aecf6a8 clean; upstream then 6a14a98 spawnGuard, e85e8da
tap-pedal anchors, dirty after. Patches vs aecf6a8 re-check at freeze.
01 Bus-flip VERIFIED scratch (REPORT.md missing timeout—handoff in
coordinator final; probe-*.txt+PATCH 33,050B apply-check OK, commit
a78fa2f): drive82 candidate alone delays flip (beta -11.3@7s); final
candidate+bus rearDrop .72->.76: bus beta +8.6@5/+8.9@8 full, +9.4/-.45,
bleed ~7; includes hand-rebased lane05 drift prerequisite (not in base:
bus gain .15/rear .40; patch gain .28/ptruck .30 rear .72, drive81Drift
56 PASS). NEW thar flips base (+12.2->-11.6@5) fixed rear .48->.55
capSlope +.10->-.10 beta +10.1/+10.8. Lorry/truck scrub bleed 2.0/2.7->
4.2. Lane10 grip improves hold. Crawl pirouette parked (sedan 471deg/8s).
02 Haveli D1-D5 cards, no build, hall-only, plan matches base, no preview
picture exists—say so. 03 Animals viewer cards Q1-6, vinish CC BY verified,
decimation 53-130k-><=20k gamble, H1 no jump authored plan, #7/#8 401.
04 Cars cards Q1-10 verified CC0 unchanged, Classic Indian Sedan 19,774/5
strongest, no literal Scorpio/Bolero/Bullet/Thar, wheel-cut risks, dhoti
static. 05 Perf PARTIAL timeout no PATCH/REPORT: ratchet gate apply-clean
(--directory=rebuild) PASS; world census spawn 82/231,610; computed full
spawn198 230 draws/425,832 tris, h180 249/448,043 (excl traffic/NPC/FX,
not renderer.info—booted frame owed low load); dakghar merge spec wrong
(atlas needed), sedan merge ~0; cap 150/350k vs vram130/300k unresolved,
world+buildings+hero alone 125 draws. Resume spec in lane handoff/PLAN.
06 Cab-glass+bus door panel PATCH 71,518B apply OK, cabGlass 46/46;
rear-chase bus/ptruck hidden geometry, door swing gaps, panel visually
unverified, no shots load. 07 Turning PARTIAL no REPORT: PATCH-whole +
PATCH-radiusFull-only vs aecf6a8 (drive82 patch fails, upstream bus
radiusFull 40->32 etc); recommend B radiusFull-only (R40 pickup21.85->
16.95 sedan18.56->14.95 thar23.72->18.07 bus27.34->26.02, U-turns kept)
unless Ratin accepts A whole 3-point cost; pin fails both listed, bike
R40 16.49 unchanged. 08 GitHub prep verified payload/shas/secret0,
binaries 93/12,260,199B named, re-fire checklist, no transfer/no push.
09 Gear1 slew cannot fix verified aecf6a8 (auto4.30 bus3.22 sedan2.67);
lane04 anchors not in base chain red (gear1 4FAIL tapPedal3FAIL), thar
0-20 1.85->2.00 A5 stale sign 2.00, B-mild park/reject, gearTops spec
gated Chrome confirm. 10 Heavy PATCH clean numbers exact, corner clip
.51 tradeoff, pin accept cruise bus44/ptruck48, CREDITS restamp proven
15/15 gate21/21, drift premise absent without lane05. 11 Collision PATCH
15,889B combined lane06+11 clean, mass-neutral porch, A-vs-D card,
corner-circles spec. 12 Human PATCH combined lane07+12 327L clean,
armBack asserted crouch sole -.033, capture harness ready no frames load,
needs followCam/freezePunch staging. 13 Capture harness fixed defects,
dry-run refuses drive75, exact command in REPORT, no frames. 14 Reds:
density/fleet upstream green; spawnGuard+drive75Seed FP patch (drop
spawnGuard hunk—upstream 6a14a98 identical, keep drive75Seed); accepts
drafted unsigned seated surfaces/steering-loose, bus NaN fixed by tuning
need0.80. 15 Suspension PATCH test-only 3,630B (drive82 patch corrupt—
never use), size pin fixed 61/0, rock/dive/roll pins measured, bus dive
3.28/roll3.29 > lorry feel call. 16 NPC cards Q1-15, no children, A1
pilot/H1 kit gated keeps, licence flags. 17 Tester blocker feed+capture
queue, recount carried. 18 Integration-prep flag-stopped apply-check NOT
executed; inventory/conflicts/chain165->172/accept ledger none signed.
Integrator flag-stopped, quarantined clone, parked gated by name.
Drive81 inputs still pending per drive82 SUCCESSOR/INTEGRATION-READY
(HUD/hero/bridge/anchors/collision/human/lamps/tints; drift now via
drive83 lane01 rebase; package.json hand-merge once ~172+Drive83 tests).

## 3. Blockers ranked
1 No freeze/combined verification/bundle/panel + flag clearance + dirty
da179 tree. 2 GitHub 17-19 + binaries/real-git decision. 3 Perf ~230-249
draws computed vs 150, cap/scope decision, booted census owed. 4 Picture
keeps haveli/animals/cars/NPC. 5 Accept gates turning B/A, gear1 A/B,
heavy cruise, seated/steering/density upstream, lane04 anchors. 6 Bus/
thar drift now probe-verified scratch but unintegrated+combined rerun.
7 Seated/door/capture proof (load now low, bundle missing). 8 Gear1
duration gearTops gated. 9 Suspension owner unknown + bus roll call.

## 4. Lanes (spawn one wave ~18+integrator+tester distinct)
01 bus/thar combined rerun w/ heavy+turning on frozen base, write REPORT.
02 haveli cards to Ratin/Phase-B only if answered. 03 animals cards/prep
only keep. 04 cars cards/prep only keep. 05 perf finish PATCH/REPORT/
perfCull constant, booted census if bundle, proxy/shadow spec A/B shots.
06 seated shots low load + door panel visual. 07 turning decision B/A/C
apply per word + pin accepts. 08 GitHub transfer/re-fire owner only.
09 gear1 accepts sign/gearTops only Chrome confirm. 10 heavy corner-kiss
shot+accept. 11 collision A-vs-D/corner circles if seen. 12 human frames
+staging hook. 13 capture run at bundle. 14 reds drive75Seed hunk +
accept signatures. 15 suspension close-out 2b040708. 16 NPC cards.
17 tester feed/queue/recount. 18 apply-check re-run post-clearance.
Integrator distinct own copy (fresh, not quarantined) phase chain.
Each: PLAN first, own drive84 dir, base hash stated, PATCH vs base,
REPORT worst-first, targeted tests, no panel/GitHub/label in lanes.

## 5. Integration chain
Freeze+clearance -> apply-check all -> phase apply exclude package.json,
hand-merge chain once re-census -> park gated named -> label
Drive84+walkfix (81/82/83 never shipped) -> tsc -> ONE full npm tee
rc/wall/PASS -> perf census shadows-ON -> zero-fetch bundle sha/size/GLB
checks -> panel verbatim honest load -> worst-first shots load1<2 ->
local Git -> GitHub 17-19 owner readback + F-regen, binaries named.
Watchdog 10-20m resume-not-restart, real counts, idle minutes honest.
Report worst-first vs 17:03/20:47/21:11, accepts, panel/GitHub, %,
picture questions, unverified Chrome list. Gate0 UNPASSED.
