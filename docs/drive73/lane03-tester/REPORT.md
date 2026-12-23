# Drive73 lane03 — TESTER worst-first, Drive72 bundle shot fresh

Bundle: `drive72/lane13-integrator/panel-drive72.html` (5,941,435 B on disk,
sha256 `0811d3846016f0b28d82913cb9a0610df9986711d2c4780c66886e6851d75a7f`,
HUD in-frame `DRIVE72+WALKFIX`). One boot, 12/12 frames captured,
2026-12-23 17:55:26–18:18:50Z, boot 142.1s, exceptions=0 all frames,
exit 3 (3 staging FAILs below). Harness: `capture-drive73.mjs` (Drive71
hardened kit + Drive73 stage; dry-run anchors OK, native-proof, aa-off +
frozen 512 shadow in memory only). Manifest `shots/drive73-manifest.json`,
log `capture.log`. No panel/GitHub/integrator edits. Opus 5.5 NOT run.
**SwiftShader headless = framing/contact/presence ONLY — never feel/FPS/
sound/touch. Gate0 UNPASSED until Ratin drives real Chrome.**
Ranks = worst-first presentation; execution order differed (spawn→horse→
jump→bike→sedan→houses→bridge→porch). All 12 frames eyeballed this lane.
HUD panel+minimap+credits occlude top-left ~40% + bottom strip in EVERY
frame — subject-size verdicts below are with that debt included.

## Worst first

1. **`shots/drive73-01-haveli-interior.png` 18:14:12Z — FAIL staging.**
   Teleport (-2,37) pushed hero out to (-2,34.1), outside haveli bounds
   z≥35.13 (same push-out class as Drive67); cam (2.5,39.5) inside.
   Frame is a real interior room (blue rug, table, flat walls) but hero
   absent and a cow/buffalo stands inside the room. Interior exists;
   entry/hero-inside still NOT proven in pixels. Teleport-labelled, was
   never entry proof.
2. **`shots/drive73-02-horse-close.png` 18:04:11Z — PASS staging, FAIL form.**
   Pinned graze, camDist 4.4m, fleeing=0. Eyeball: brown barrel body,
   red block saddle, thin straight legs, head down/behind HUD, no mane/
   face read, dashed skid line on ground. Clay ceiling unchanged;
   ready-made rigged asset decision still the fix. Riding not shot.
3. **`shots/drive73-03-bridge-camera-walk.png` 18:17:21Z — PASS.**
   Real W walk, DEFAULT chase cam (no proof lens): hero mid-east-bridge
   (95,-1), Walk_Loop, 5.8 km/h, surface pucca, camDist 4.95m, cam
   (95,2.9,6.83) at approach probe. Frame: hero centred on deck between
   parapets, canal both sides, no camera flip/snap visible in this
   frame. Single frame cannot prove no angle-change across the whole
   crossing — Ratin's bridge-camera complaint is narrowed, not closed.
4. **`shots/drive73-04-sedan-entry-E.png` 18:11:45Z — PASS, real E entry.**
   Hero teleported beside seeded sedan, real KeyE: entry done,
   vehicle=sedan, onFoot=false, kmh=0, heroVisible=true, "Back in the
   sedan taxi". Sedan entry works at the seeded instance. Caveat:
   seeded sedan relocated at boot (10,31)→(14.2,32.7) and stands in
   wet reeds ("Paani mein chal rahe ho" in frame 09) — seed poseClear
   still moves it ~4.5m into wet ground.
5. **`shots/drive73-05-tacoma-spawn.png` 18:01:57Z — FAIL check, real bug.**
   No staging, default cam: hero boots seated in pickup at (-32.1,59.3),
   opening=off, loaded/heroLoaded, loadErrors=[]. Fleet parked list has
   NO seeded pickup: seed loop skips pickup because hero boots mounted
   in it (`have.add(v.id)` in main.ts seed block), so lane04's seeded
   Tacoma at (-3,51) never spawns in this boot state. HUD reads
   "PICKUP", never "Tacoma". Frame: red pickup rear, HORN OK PLEASE,
   hero not visible in cab. Whether normal opening (cycle) boot seeds
   it is unproven — proof/fresh boot does not.
6. **`shots/drive73-06-tractor-porch-reverse.png` 18:18:50Z — PASS staging,
   weak pixels.** Digit3 tractor, staged tail-to-porch at (0,-60.5)
   heading π, real S reverse: centre reached z=-57.4 (veranda edge
   -57.52, house-b-s), surface kharanja, groundY 0.003 — rear tyres
   climbed onto veranda, not walled. Eyeball weak: tractor mostly
   behind HUD/house corner, one rear wheel on porch edge, grey box
   body, hero invisible, smoke blob. Porch climb proven numerically,
   barely in pixels; forward climb not shot.
7. **`shots/drive73-07-jump-airborne.png` 18:08:04Z — FAIL check, pixels
   airborne.** Real Space: pre-shot probe jumpAir=true, jumpLift=0.606,
   but heroClip=Idle_Loop in air. Screenshot lag (137s wall) meant
   post-shot probe read landed (jumpAir=false) — yet the frame itself
   shows hero mid-air, legs tucked, HUD "HAWA MEIN", head/torso behind
   HUD. Jump works; air clip/pose and glitch feel unjudged.
8. **`shots/drive73-08-bike-look.png` 18:08:52Z — PASS.** Seeded bike
   exact (-28,41), camDist 4.67m. Eyeball: rusty-red bike readable
   (no longer black blob), small in frame, hero occludes right edge.
9. **`shots/drive73-09-sedan-look.png` 18:10:49Z — PASS.** Seeded sedan
   (14.2,32.7), camDist 6.23m. Eyeball: ochre taxi now (grey slab
   fixed), still boxy low-poly, black glass, in wet reeds with prompt
   "gaadi ke darwaze ki taraf aao, phir E dabao".
10. **`shots/drive73-10-houses-exterior.png` 18:13:30Z — PASS.**
    Hero (-2,48) onFoot, all 14 doors recorded frac=1. Eyeball: haveli
    facade/arche veranda readable, hero centre, goats/dog around,
    HUD eats top-left. House entry per-house not shot.
11. **`shots/drive73-11-seated-bike.png` 18:09:55Z — PASS staging.**
    Digit9 entry at seeded bike, seatedErr=0, contactErr=0,
    heroVisible=true. Eyeball: hero on bike but small/partly
    HUD-occluded; hands-on-bars unjudgeable at this lens.
12. **`shots/drive73-12-seated-sedan.png` 18:12:22Z — PASS staging,
    hero invisible in pixels.** seatedErr=0, contactErr=0,
    heroVisible=true, yet dark glass hides hero entirely — numeric
    PASS, eyeball FAIL (same class as Drive67 seated truck).

## Coverage vs requested
Bridge camera PASS frame (single-frame limit) · sedan entry PASS real E ·
Tacoma spawn FAIL (seed skipped, HUD unnamed) · tractor porch PASS numeric/
weak pixels · jump airborne pixels + lift 0.606, Idle clip in air ·
bike/sedan look PASS (colour rescued, geometry still low-poly) ·
houses exterior PASS, haveli interior FAIL push-out · seated bike/sedan
numeric PASS, sedan hero invisible · horse clay FAIL form.
Not shot: horse ride, per-house entry, forward porch climb, driving
accel/80 km/h, run. Feel/FPS/sound/touch unverified headless.

## Repro
```
node capture-drive73.mjs --bundle ../../drive72/lane13-integrator/panel-drive72.html \
  --label drive73 --out shots --calm-cap-sec 420 --deadline-sec 2700 \
  --boot-timeout-sec 900 --probe-timeout-ms 180000
# 23.4min wall this run; first screenshot CDP timeout 150s, late 155.4s.
```
Files: `capture-drive73.mjs`, `capture.log`, `shots/` (12 PNG+JPG pairs +
manifest), this REPORT.md.
