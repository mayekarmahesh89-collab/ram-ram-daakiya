# Drive82 lane13 — bridge/HUD/hero captures: REPORT (worst first)

2026-12-23 23:03–23:09 GMT. Gate0 UNPASSED until Ratin drives real
Chrome; headless/SwiftShader != feel/FPS/sound. No panel/GitHub/label.
No execution-risk flag fired in this lane.

## Worst first

1. **No frames captured — there is nothing honest to capture yet.**
   Integrator tree is still `Drive79+walkfix`; Drive81 lane01 (HUD
   204px) and lane02 (`__stage.followCam` + `__state.heroProof`) are
   **not integrated** (plain-read 23:04: no `heroProof.ts`, no
   followCam in main.ts), and the last bundle on disk is
   `drive75/panel-drive75.html`. A run now could not assert
   followCam, could not pixel-prove the HUD shrink, and would only
   re-photograph the old defects. Bridge-drive frame, HUD 512×288
   pixel proof, and hero walk/jump/punch in-frame shots therefore
   remain **owed**, gated on integrator freeze + Drive82 bundle.
   This lane delivers the ready-to-run pack + refusal-proof gates
   instead of fake frames.
2. **Load gate also closed.** Loadavg during lane: 1.80→5.38→7.75→
   **8.34/5.84/4.70** on 4 cores (18 lanes spawning), MemAvailable
   346–575 MB. Lane12's rule (captures at low load; Drive80 tester
   26 min wall, boot 128 s at load1 ~21) forbids a capture run in
   this window — FPS/framing would be load-poisoned and Chrome+
   SwiftShader would starve sibling lanes. Harness enforces
   load1<2.0 and MemAvailable>900 MB (exit 6; `--force` stamps
   `loadPoisoned:true` in the manifest — do not use for evidence).
3. **Bridge frame will prove traversal + camera, not bus-width or
   feel.** Staging is teleport to approach + held W (?proof=1),
   mode (foot/vehicle) recorded as observed. Widest-class clearance
   stays lane03 sim (+0.495 m bus curved) and Ratin's real-Chrome
   crossing both bridges both ways — still owed, named.
4. **HUD occlusion bounds are analytic + slack, not Ratin pins.**
   Steady ≤16.5% (lane01 analytic 15.36%), hint-on ≤20.5%
   (analytic 19.23%), measured from live DOM rects (#hud/#minimap/
   #credits — ids verified in index.html) at 512×288. If pixels
   beat the bound, that is a lane01 model miss to report, not a
   bound to silently widen.
5. **Punch shot asserts framing only.** Contact/whiff quality is
   lane12 human-flow + eyeball; heroProof proves in-frame, not
   occlusion by props/HUD (lane02's own caveat). Every shot carries
   `eyeball:'pending'` until a visual pass ranks subject size/
   occlusion worst-first.

## Delivered (this dir)

- `PLAN.md` — inputs, verified state, worst-first shot list,
  preflight gates, integrator run sequence.
- `capture-drive82-lane13.mjs` — standalone CDP harness (node ≥22
  global WebSocket, no deps): serves bundle locally, `?proof=1`,
  shadows **ON** (no shadow-off/frozen-512 patch; asserts
  `__state.shadowMapSize>=1024` per shot), 9 shots worst-first:
  bridge east/west × north/south (teleport (∓95,∓16), held W,
  assert deck crossing z beyond ±8, mid-deck speed, stall polls),
  HUD 512×288 steady + hint-on (DOM-rect pixel occlusion),
  hero walk `followCam(3.2,-90,1.5,1.05)` / jump
  `followCam(3.3,-90,1.5,1.05)` shot while `jumpAir&&jumpLift>0.25`
  / punch KeyX — each asserting lane02's
  `heroProof.inFrame && camDist<=3.6 && visible`. Manifest:
  UTC timestamp per shot, staging label, checks, headless
  SwiftShader rAF FPS note labelled NOT real FPS, loadavg
  start/end, eyeball pending. Exit 0/3/4/5/6/7 named.
- `shots/` — empty, awaiting the gated run (manifest lands here).

## Validation actually run (23:08 GMT)

- `node --check` — SYNTAX-OK.
- `--dry-run --bundle ../../drive75/panel-drive75.html` — correctly
  refused: markers followCam/heroProof/hudCap204 all **false**,
  gates `[BUNDLE-NOT-READY, LOAD-GATE]`, exit 5. (shadowOn marker
  true — shipped config already shadows-on.)
- `--dry-run` no bundle — `[BUNDLE-MISSING, LOAD-GATE]`, exit 5.
- API surface cross-checked plain-read vs source: `__state`
  x/z/kmh/heroClip/onFoot/vehicle/shadowMapSize/jumpAir/jumpLift
  exist; followCam/heroProof signatures from lane02 PATCH.diff;
  bridge x=±95, heading 0=+z/π=−z from lane03 probe; punch=KeyX,
  jump=Space from main.ts key handlers. Chrome present at
  `/opt/meta-chromium/chrome`.
- NOT run: any Chrome capture (gates above), full npm test, tsc,
  bundle build — integrator chain owns those; a private scratch
  bundle was rejected (duplicates running integrator da179d2c +
  load-poisoned).

## Integrator/tester: run this at freeze, low load

```
node hidden_files/drive82/lane13-captures/capture-drive82-lane13.mjs \
  --bundle <panel-drive82.html> \
  --out hidden_files/drive82/lane13-captures/shots
```

Preconditions: lane01+02 (+03 test patch) integrated, label bumped
by integrator, load1<2. Then eyeball pass worst-first appended
here; §5.8's wider set (seated per cab, bus drift hold, porch,
haveli) is integrator/tester scope beyond this pack. Ratin's
real-Chrome bridge crossing + hero/HUD judgement remain Gate0.
