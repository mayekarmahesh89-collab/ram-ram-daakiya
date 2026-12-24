# Drive80 tester — worst-first capture, drive75 bundle (2026-12-23 22:06–22:32 GMT)

Run after Ratin's direct "go ahead despite execution-risk" (22:06 GMT).
No drive79 bundle existed (integrator empty), so captured the latest
bundle: `hidden_files/drive75/panel-drive75.html` (Drive75+walkfix,
sha256 cece543d…ad9161) with the drive79 laneQ harness
(`drive79/laneQ-tester/capture-drive79.mjs --shadow-off`, already
running at lane start; monitored to completion rather than starting a
duplicate under load1≈18). Frames + manifest copied to `shots/` here;
full log in `capture-laneQ.log`. Viewport 512×288, pr=0.5, SwiftShader
headless — framing/contact/presence only, NOT feel/FPS/sound.
Gate0 unpassed until Ratin drives in real Chrome.

## Result: 9/10 frames, 8 staging PASS, 1 FAIL, 1 missed

| Rank | Shot | Staging | Eyeball (this lane) |
|---|---|---|---|
| 1 | bridge-walk-chase | PASS | Hero readable on deck, parapets ok; HUD ~40% of frame |
| 2 | bridge-drive-chase | MISSED | No frame: pickup never reached deck z −3..4 in 240s wall (stuck/slow) |
| 3 | tacoma-seeded-front | PASS | FAIL: HUD panel covers top half of Tacoma |
| 4 | tacoma-lights-on-front | PASS | FAIL: camera behind tree trunk, Tacoma front/headlights not visible; "can't park within 2m" toast |
| 5 | sedan-seeded | PASS | FAIL: sedan almost entirely behind HUD, only wheels/roof edge show |
| 6 | horse-close | PASS | FAIL: HUD covers horse head/neck, body/legs only |
| 7 | hero-walk-close | PASS | FAIL: hero not visible at all, camera at red pickup flank |
| 8 | hero-jump | FAIL | FAIL: landed before shot (jumpAir=false, lift 0; max polled lift 0.369m), camera clipped into red/black object, hero invisible |
| 9 | rocks-ford-kerb | PASS | Kerb stones tiny at frame edge; hero half behind HUD; ford water flat sheet |
| 10 | hud-spawn-mounted | PASS | HUD + credits + minimap ≈ half the frame; seated hero invisible in Tacoma |

## Worst first

1. **HUD occlusion is the dominant defect in every frame** — big black
   controls panel top-left (~40–50% width), credits bar bottom-right,
   minimap top-right. It hides the subject in ranks 3, 5, 6, 9 and
   half the world at spawn (rank 10). Staging checks PASS while the
   subject is invisible — checks do not see pixels.
2. **Hero invisible in walk + jump frames** (ranks 7–8) despite
   Walk_Loop/gait checks passing (effSpeed 1.6, slide 8.3%, cadence
   112). Jump staging FAIL: airborne moment missed, lift at shot 0.
3. **Bridge drive unproven** (rank 2 missed): injected 30 km/h + W,
   pickup never reached deck zone in 240s wall. Under SwiftShader
   slow-mo this does not prove a stuck vehicle, but there is still no
   bridge-drive frame.
4. **Tacoma headlights unproven** (rank 4): tree trunk + HUD block the
   front; lamps state not assessable.
5. **Seated hero invisible** in Tacoma at spawn (rank 10, also laneC
   rank 3 earlier); cab reads empty. Tacoma boxy flat red, tailgate
   sign clipped/blurry, tyres barely read.
6. World reads flat: brown road texture, flat grass/water sheets,
   low-poly blob trees, cone haystack — far from rusty/realistic bar.
   Bridge-walk (rank 1) is the one readable frame.

## FPS / timing (headless only — not real-Chrome evidence)

- Boot 128.3s; total run 1554.9s wall for ~25.9s sim time (~60×
  slow-mo under parallel load; load1 peaked ~21).
- Manifest `fpsSwiftShaderOnly` = 0–1 in every shot; frames/simT
  ≈ 10 sim-fps (e.g. rank 1: 260 frames / simT 25.73). Draws 69–246,
  tris 145k–316k per shot.
- These numbers say nothing about real-Chrome FPS, feel, or sound.

## Files

- `shots/drive79-01..10-*.png` (9 frames; rank 2 missed)
- `shots/drive79-manifest.json` (staging checks + state per shot)
- `capture-laneQ.log` (full harness log, exit=3: required staging
  check failed — jump + bridge-drive)

Next: fix HUD occlusion / proof-lens framing so subjects are visible,
re-shoot ranks 2, 4, 7, 8; bridge-drive and headlights still need
frames; real-Chrome drive by Ratin remains the Gate0 test.
