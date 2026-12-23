# Drive76 tester — worst-first, Drive75 bundle shot fresh

Bundle: `hidden_files/drive75/panel-drive75.html` (5,944,404 B on disk,
sha256 `cece543d4a25bff0e252b341dc0d7ecc7e92bbf39df9a728671c752895ad9161`,
HUD in-frame `DRIVE75+WALKFIX`). No panel/GitHub edits. Opus 5.5 NOT run.
**Gate0 UNPASSED until Ratin drives real Chrome. SwiftShader headless =
framing/contact/presence ONLY, never feel/FPS/sound/touch.**

Two boots, same bundle sha, manifest merged (`shots/drive76-manifest.json`):
boot 1 2026-12-23 18:54:56Z, 9/9 frames, boot 181.3s, 3 staging FAILs
(all three diagnosed below); boot 2 19:23:45Z reshot ranks 2,3,6,8 with
method fixes, boot 57.3s, exit 0. Final: **9/9 staging PASS, all frames
eyeballed.** Harness `capture-drive76.mjs` (Drive73 hardened kit +
Drive76 stage; dry-run anchors OK; aa-off + frozen 512 shadow in memory
only). Logs `capture.log` (boot 1) + `capture2.log` (boot 2).
HUD panel+minimap+credits occlude top-left ~40% + bottom strip in EVERY
frame — subject verdicts include that debt. Timestamps below are the
manifest `capturedAt` (UTC) of the surviving frame per rank.

## Worst first

1. **Bike W+A turn entry still runs wide for the first second —
   `shots/drive76-06-bike-turn-wa.png` 19:30:41Z, PASS gate, weak
   transient.** Injected 39.7 km/h pucca entry, real held W+A full
   lock: interval 1 (1.0 sim-s) heading +0.34 rad, arc radius
   **33.7m**, speed climbed 39.7→44 km/h, latG 0.649. Boot 1 same
   cell over 1.3 sim-s: radius 31.1m, 39.7→45.8 km/h, latG 0.666.
   Settled coast interval (A held, W released, boot 2): radius
   **21.2m** at ~42 km/h, heading +0.56 rad/1.0 sim-s, latG 0.771,
   steer=1 — the Drive73 lat-g ceiling is real once steer settles.
   But the steady-state trace cell (W R40 = 18.9m) is not what a
   player gets on turn-in: steer ramp + throttle climb widen the
   first second to ~31–34m. That is the remaining "can't take the
   curve" cell to fix/feel-check in Chrome. Frame: bike leaned into
   the left curve, hero readable, HUD 39 km/h; screenshot lag carried
   it to (80.5,5.3) at 31.7 km/h on the road edge.
2. **Haveli E-exit camera framing — `shots/drive76-02-haveli-e-exit.png`
   19:28:08Z, PASS.** Real KeyE from inside the door column landed
   (-2,42.1) heading 0, "Bahar aa gaye", prompt `E/B — Haveli ke andar
   jao`; shot state (-2.3,41.7) onFoot. But the default camera is
   high/top-down and the hero is cropped at the bottom-left corner
   (head/torso only, dog centre-frame). Exit works; the exit lens
   does not present the hero. Boot 1 also proved the boundary: E at
   z=39.5 (doorDist 1.8m > 1.45m atDoor) is inert — player must be
   at the darwaza, as the inside hint says.
3. **Porch climb numeric PASS, pixels still weak —
   `shots/drive76-08-tractor-porch-reverse.png` 19:34:22Z.** Real S
   reverse tail-first: centre z=-57.5, tail z+2.2=-55.3 over the
   house-b-s veranda edge (-57.52), surface kharanja, groundY 0.002 —
   rear tyres climb, not walled. Eyeball: tractor mostly behind
   HUD/house corner, one rear wheel + red fender visible, porch
   contact itself not readable in pixels (same class as Drive73;
   lens tweak in boot 2 did not cure it). Forward climb not shot.
4. **Jump airborne, Idle clip — `shots/drive76-09-jump-airborne.png`
   19:07:12Z, PASS.** Real Space: pre-shot jumpAir=true, lift 0.369,
   heroClip=Idle_Loop in air (boot 2 staging repeated lift 0.369).
   Frame: feet off ground, legs bent, shadow below, head/torso
   behind HUD. Jump works; air pose/clip and glitch feel unjudged.
5. **Haveli W-walk darwaza entry — `shots/drive76-01-haveli-w-walk-entry.png`
   19:09:23Z, PASS. First walked-entry pixel proof (not teleport).**
   Teleport staged only the route start (-2,44.7); held W walked
   chaupal→step→plinth→darwaza→hall to (-2,39.5), footY 0.40,
   supportId `haveli:floor`, door frac 1, **animals in hall = []**
   (cow-home fix holds in pixels), Walk_Loop. Boot 2 repeated the
   walk (drifted x=-2.5, still through the 1.76m gap, footY 0.40).
   Frame: hero large centre-hall on the blue rug, default interior
   camera, hint `Haveli ke andar ho — darwaze pe E = bahar niklo`,
   no cow. Head partly behind HUD. Courtyard/stairs/rooms still do
   not exist (Phase 2–3) — this is the one hall.
6. **Tacoma spawn/HUD fixed — `shots/drive76-03-tacoma-spawn-hud.png`
   19:25:36Z, PASS.** No staging, default cam: hero boots seated in
   the non-seeded pickup (-32.1,59.3) AND the seeded Tacoma exists
   parked occupant=null at (-1.6,51.6) — relocated 1.5m from authored
   (-3,51) by poseClear, 31.5m from hero, not in frame. HUD reads
   `TACOMA PICKUP · CAM PEECHE SE · DRIVE75+WALKFIX` in pixels and
   DOM text; loadErrors=[], exceptions=0. Boot 1 FAIL was a harness
   bug (case-sensitive match vs CSS-uppercased innerText), fixed and
   reshot. Two pickups coexist by design (cap-bounded).
7. **Sedan dry seed + E entry fixed — `shots/drive76-04-sedan-dry-seed.png`
   19:13:51Z + `shots/drive76-05-sedan-entry-e.png` 19:15:18Z, PASS.**
   Seeded sedan exactly at authored (8,26), 9.13m from the old wet
   reeds (14.2,32.7), hero surface beside it = grass (dry), camDist
   6.23m. Real KeyE entry (no Digit fallback): vehicle=sedan,
   entry done, kmh 0, seatedErr 0, contactErr 0, HUD `SEDAN TAXI`,
   "Back in the sedan taxi". Frames: ochre taxi on dry grass, hero
   beside it with door prompt; seated frame hero faint through rear
   glass. Geometry still boxy low-poly.
8. **Bridge walk — `shots/drive76-07-bridge-camera-walk.png`
   19:21:53Z, PASS.** Real held-W walk, DEFAULT chase cam: hero
   (95,-0.8) mid-east-bridge, Walk_Loop, 5.8 km/h, surface pucca,
   camDist 4.88m, cam behind (camZ 4.08 > z). Frame: hero centred
   on deck between parapets, canal both sides, no flip/snap in this
   frame. Single frame cannot prove no angle-change across the whole
   crossing — Ratin's bridge-camera complaint narrowed, not closed.

## Coverage vs requested

Tacoma spawn/HUD PASS (seeded exists + label, relocation 1.5m noted) ·
sedan dry seed PASS (exact authored, dry) + entry PASS (real E) ·
bike turn PASS gate (coast R21.2m/latG .771) with W+A transient
R~31–34m as worst finding · haveli W-walk darwaza entry PASS
(walked, animals out) + E exit PASS (exit-lens framing weak) ·
bridge PASS single-frame · porch PASS numeric/weak pixels ·
jump PASS airborne/Idle clip. Not shot: horse ride, per-house entry,
forward porch climb, driving accel/80 km/h, run. Feel/FPS/sound/touch
unverified headless; Gate0 unpassed.

## Repro

```
node capture-drive76.mjs --bundle ../../drive75/panel-drive75.html \
  --label drive76 --out shots --calm-cap-sec 1200 --deadline-sec 3600 \
  --boot-timeout-sec 900 --probe-timeout-ms 180000
# boot1 1693.9s wall exit 3 (3 method FAILs, see above); reshoot:
node capture-drive76.mjs --bundle ../../drive75/panel-drive75.html \
  --label drive76 --out shots --ranks 2,3,6,8 --calm-cap-sec 600 \
  --deadline-sec 2700 --boot-timeout-sec 900 --probe-timeout-ms 180000
# boot2 637.1s wall exit 0; manifest merges same-sha ranks.
```

Files: `capture-drive76.mjs`, `stage-drive76.jsfrag`, `capture.log`,
`capture2.log`, `shots/` (9 PNG+JPG pairs + `drive76-manifest.json`),
this REPORT.md.
