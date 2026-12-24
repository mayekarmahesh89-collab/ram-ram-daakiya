# Drive85 lane TESTER — worst-first captures on Drive84 bundle
2026-12-24 00:16–01:41 GMT. Gate0 UNPASSED; headless SwiftShader =
framing/presence only, NOT feel/FPS/sound; Ratin real Chrome decides.
No panel/GitHub/code patch. Bundle panel-drive84.html 9,684,606 B
sha256 cb5d001f…a7affd (verified), label Drive84+walkfix x1.
21 PNGs eyeballed (12 lane06 + 9 lane13) + 2 probe frames.
Load gate was open at each start (load1 0.38–1.93, MemAvail
1006–1963MB) but spiked to 13.67 mid-run (other lanes); per-shot
loadavg in manifests/logs — treat timing/FPS as poisoned, framing OK.

## Worst first (eyeball, not asserts)
1. **Thar seated hero INVISIBLE** (shots-lane06/12): asserts PASS
   (seatedConfirmed, heroVisible=true) but open jeep seats are empty,
   no pagdi/torso anywhere. 11-thar-side34 FAIL outright (exit-to-foot
   timed out 241s under load; Tacoma dragged to thar doorstep, hero
   on foot beside it). Thar seated look = UNPROVEN/broken.
2. **Bus shots 01/02/03/05 eyeball-FAIL despite assert PASS**: bus
   seed (-66,-66) sits in a grove; driver-side cameras are inside
   tree trunk/canopy — 03 is 100% foliage, 01/02 trunk centre-frame,
   seated hero + cab glass + door panel never visible driver-side.
   04 passenger side is the only readable bus frame and there the
   new bus_door_panel reads as a **black wireframe rectangle outline
   floating over the front wheel**, transparent inside — not a door.
   Boarding hero not visible through glass. Rear 05 hero hidden
   (expected, labelled) but also branch-occluded.
3. **Ptruck 06 hero clipping through cab side**: body outside the
   closed door, kurta over front wheel, head at window, while
   seatedConfirmed=true (seatedErr=-1). By 07 he is inside/faint
   through windshield — seated state flips before pose settles.
   seatedErr=-1 on 01/04/06/11/12 first-shots = sentinel, not error.
4. **Lane13 hero walk/jump/punch never happened**: spawn is SEATED
   in Tacoma, harness never exits; 07 "walk" PASS is false-pass
   (inFrame only, onFoot=false, Idle_Loop, truck drove 3 km/h),
   08 jump + 09 punch FAIL same state. Hero head/pagdi clipped by
   Tacoma roof/pillar in side view, torso hidden by door.
5. **Bridge crossings 01–04 all FAIL**: shotMidDeck=false,
   midDeckSpeed=null, endZ=start (±16), bestAbsZ=59.3 (spawn z —
   __state x/z stale vs mesh). Frames show Tacoma at bridge
   approaches (parapets, chevron signs, canal visible) but no
   mid-deck frame, no crossing proof. W-hold did not move state.
6. **HUD 512x288 steady FAIL**: union+sum over 16.5% bound,
   hintAsStaged=false; 05/06 look identical (hint still on).
   Eyeball: panel ~37% wide x ~42% tall top-left, minimap
   top-right, credits bottom-right; text truncated
   ("Parcel uthao — Dakgh…", "U C", "S se te…"). Hint-on 06 PASS
   vs 20.5% bound only.
7. **Lane12 human frames: 0 shot, hooks absent.** Probe __stage
   keys = teleport/velocity/camAt/followCam/clearCam/stageAnimal/
   releaseAnimal only — freezePunch/freezeGuard/freezeJump/
   freezeCrouch/stageNpc/humanStage NOT in Drive84 bundle, so
   capture-human84 would HOOK-MISSING refuse (its load gate also
   refused at 01:41, load1 2.91, rc5; dry-run logged). Human
   jump/crouch/punch/guard remain visually UNVERIFIED.
8. **Perf at spawn (probe-state.json)**: draws 231, tris 316,912,
   vramMB 192.8 vs cap 96, perfBudget ok=false (over draws/tris/
   vram), shadowMapSize 1024, fps 0/simT 0.4/frames 5 at dump.
   Boot to heroLoaded 65–86s headless under load; F-exit took
   98–140s real per group (sim dt-clamped at SwiftShader fps).
9. **Harness defects found+fixed in tester copies only**
   (capture-lane06.mjs / capture-lane12.mjs /
   capture-lane13-drive84.mjs in this dir; originals untouched):
   (a) chrome candidates wrong — /opt/meta-chromium/chrome exits
   "Hatch WebGL domain policy is required", playwright fallback
   path chrome-linux/ stale; working = chromium-1259/
   chrome-linux64/chrome. (b) --use-gl=swiftshader wrong;
   --use-angle=swiftshader --enable-unsafe-swiftshader works.
   (c) lane13 label gate hard-coded Drive83 — retargeted Drive84.
   (d) lane06 staging assumed on-foot spawn: teleport while seated
   drags Tacoma to doorstep, E refused ("Press F to get out
   first", run2 shots 01–03 FAIL in shots-lane06-run2-fail/).
   Tester copy presses F + polls onFoot<=240s before teleport+E.
   Run1 rc4 chrome-boot (manifest in run2-fail/), run3 rc124
   timeout after 8 shots, run4 (--only rpickup,thar) rc124 after
   09–12; **13-rpickup-entry-midclimb-NOSWING never shot**.

## What did read OK (eyeball)
- 09/10 rpickup: hero torso+pagdi visible seated side + through
  rear window; rusty theme matches. But cab roof floats on thin
  pillars, no visible glass/windshield (glassExpected=pane),
  wheels plain black, tyres sunk in grass.
- 04 bus livery/roof luggage/Haryana Roadways readable; 06–08
  ptruck rusty decorated cargo, rear tarp, hero hidden rear
  (expected); 12 thar shape/spare/wheat setting readable (hero
  absent, item 1); spawn Tacoma Horn-OK sign, village, haystacks,
  birds, minimap (00-spawn-tacoma.png); F-exit door-open mid-exit
  pose captured (00b). Fleet seeds in __state.fleet match lane06
  VEH table exactly (bus -66,-66 ptruck 42,-38 thar 50,30
  rpickup -68,14; probe-fleet.json). loadErrors=[].

## Counts
Lane06: 12/13 PNGs, asserts 11 PASS / 1 FAIL (11), eyeball
pass ~4 (07,08,09,10), partial 04, fail 01,02,03,05,06,11,12.
Lane13: 9/9 PNGs, asserts 2 PASS (06,07-false) / 7 FAIL.
Lane12: 0/12, hooks missing. Recount unchanged 52/40/0-8;
nothing here closes a gate.

## Files (this dir)
REPORT.md, 00-spawn-tacoma.png, 00b-after-F-teleport-busarea.png,
shots-lane06/01–12 (09–12 copied from shots-lane06-rest/),
shots-lane06-run2-fail/ (pre-F-fix evidence),
shots-lane13/01–09 + manifest.json, shots-lane12/ (empty),
capture-*.mjs (fixed tester copies), probe-state.mjs/.json/.log,
probe-fleet.json, lane06.log, lane06-run2/3/4*.log, lane13.log,
lane12.log, lane12-dryrun.log. NOTE shots-lane06/manifest.json is
stale run1 (rc4) — run3/run4 timed out before manifest write;
asserts are in lane06-run3.log + lane06-run4-rest.log.

## Next tester/integrator
Fix thar seated invisibility + bus grove/camera + door-panel
outline + ptruck pose-settle before re-shoot; wire lane12 hooks
or drop claim; lane13 needs F-exit staging (hero) and a driving
input that moves __state (bridge); re-shoot 13 + bus driver side
from a tree-free angle at load1<2. Gate0 still Ratin Chrome.
