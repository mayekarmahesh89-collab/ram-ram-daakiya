# Drive83 lane13 — bridge/HUD/hero captures: REPORT (worst first)

2026-12-23 23:29–23:33 GMT. Gate0 UNPASSED until Ratin drives real
Chrome; headless/SwiftShader != feel/FPS/sound. No panel/GitHub/
label. No execution-risk flag fired in THIS lane (the Drive83
integrator's flag is item 1 — plain-read only here, its
quarantined repo was not run/applied/built in).

## Worst first

1. **No frames — still nothing honest to capture, and the
   integrator just flag-stopped.** Drive83 integrator REPORT
   (23:31, plain-read): execution-risk flag on its clone/checkout,
   execution stopped, **no Drive83 bundle/panel/label/test
   shipped**, its repo quarantined until Ratin/parent plain-words
   go-ahead on that specific content. No `panel-drive83.html`
   exists anywhere under hidden_files; label everywhere is still
   `Drive79+walkfix`; newest bundle still
   `drive75/panel-drive75.html` (5,944,404 B, sha256
   `cece543d…9161`). Bridge mid-deck frames, HUD 512×288 pixel
   proof, hero walk/jump/punch in-frame shots remain **owed**,
   gated on: flag cleared → integrator freeze/apply (Drive81
   lane01 HUD 204px + lane02 followCam/heroProof) → label
   Drive83+walkfix → bundle → low load. This lane delivers the
   refreshed pack + refusal proof instead of fake drive75 frames.
2. **Load gate closed hard.** load1 0.31 at 23:29 (but
   MemAvailable ~646 MB, under 900 MB floor) → 10.64 at 23:30 →
   **13.43/7.51/5.23 at 23:32** (19 lanes + integrator spawning).
   Even with a bundle, a capture run in this window would be
   load-poisoned. Harness enforces load1<2.0 AND
   MemAvailable>900 MB at start (exit 6); `--force` stamps
   `loadPoisoned:true` and must not be used for evidence.
3. **Drive82 harness had three frame-invalidating defects**
   (found plain-read, fixed in refresh, PLAN.md §Refresh):
   bridge screenshot taken *after* crossing (deck behind);
   HUD hint-on shot staged after hint had already faded in the
   same page (would have photographed steady twice); fpsProbe
   ran 2 s *before* the screenshot (jump/punch frames
   post-action). Plus wrong key values for Space/KeyX. Any
   frames the old harness produced would have misled — none
   were produced, so no bad evidence is in circulation.
4. **Bridge frame will prove traversal + camera, not bus-width
   or feel.** Staging teleport (∓95,∓16) + held W (?proof=1),
   mode recorded as observed, mid-deck frame at |z|≤2. Widest-
   class clearance = drive81 lane03 sim (+0.495 m bus curved);
   Ratin crossing both bridges both ways in real Chrome still
   owed (his 17:03 camera-flip-on-bridge verdict is only
   closed by his drive + camSummary/eyeball here).
5. **HUD bounds analytic+slack, not Ratin pins; punch asserts
   framing only.** Steady union ≤16.5% (analytic 15.36%),
   hint-on ≤20.5% (19.23%), exact union of #hud/#minimap/
   #credits rects at 512×288, sum also reported. If pixels
   beat the bound that is a lane01 model miss to report, not a
   bound to widen. heroProof proves in-frame analytically;
   occlusion/gait/contact quality is the eyeball pass
   (EYEBALL-RANKING.md), every shot `eyeball:'pending'`.

## Delivered (this dir)

- `PLAN.md` — inputs, verified state, refresh defects/fixes,
  9-shot worst-first list, exact bundle-time run command.
- `capture-drive83-lane13.mjs` — standalone CDP harness (node
  ≥22 global WebSocket, no deps), refreshed: **label gate**
  (Drive83+walkfix present, Drive79/81/82+walkfix absent,
  sha256/bytes recorded; `--force` can never override bundle/
  label), bridge ×4 mid-deck frame + crossing/speed/stall/
  camSummary asserts, HUD 512×288 steady + hint-on (fresh
  reload each, hint opacity asserted, union occlusion), hero
  walk `followCam(3.2,-90,1.5,1.05)` / jump
  `followCam(3.3,-90,1.5,1.05)` shot while
  `jumpAir&&jumpLift>0.25` / punch KeyX — each asserting
  `heroProof.inFrame && camDist<=3.6 && visible`, shadows ON
  asserted `shadowMapSize>=1024` per shot, boot gate
  heroLoaded + `loadErrors=[]`, per-shot UTC timestamp +
  loadavg + headless rAF note labelled NOT real FPS.
  Exit 0/3/4/5/6/7 named.
- `EYEBALL-RANKING.md` — worst-first ranking table + per-shot
  criteria (subject size/occlusion, camera flip, feet/head
  clipping, HUD centre-clear, punch contact read) + verdict
  scale incl. PASS≠eyeball naming rule.
- `shots/` — empty, awaiting the gated run (manifest lands here).

## Validation actually run (23:32 GMT)

- `node --check` — SYNTAX-OK.
- `--dry-run` no bundle — gates `[BUNDLE-MISSING, LOAD-GATE]`,
  exit 5, no Chrome launched.
- `--dry-run --bundle ../../drive75/panel-drive75.html` —
  correctly refused: markers followCam/heroProof/hudCap204 all
  **false** (shadowOn true), labelCounts Drive83 ×0 /
  Drive75+walkfix ×1, gates `[BUNDLE-NOT-READY,
  LABEL-NOT-DRIVE83, LOAD-GATE]`, exit 5.
- `--force --bundle drive75…` (non-dry) — still exit 5 on
  bundle/label gates; force cannot fake a current frame.
- API surface cross-checked plain-read vs integrator tree:
  `__stage.teleport/clearCam` exist, followCam/heroProof
  absent (lane02 unintegrated), `__state` x/z/kmh/heroClip/
  jumpAir/jumpLift/punch/shadowMapSize/camX/camZ/heroLoaded/
  loadErrors exist, #hud/#minimap/#credits siblings, hint
  `hintAge<11`. Chrome present at `/opt/meta-chromium/chrome`
  (per drive82 lane13; NO-CHROME gate did not fire).
- NOT run: any Chrome capture (no Drive83 bundle + load gate),
  anything in the integrator's quarantined repo, tsc/npm test/
  bundle build (integrator chain owns those).

## Integrator/tester: run this at bundle time, load1<2

```
cd ~/workspace/goals/ram-ram-daakiya-feel-pass
node hidden_files/drive83/lane13-captures/capture-drive83-lane13.mjs \
  --bundle hidden_files/drive83/integrator/panel-drive83.html \
  --out hidden_files/drive83/lane13-captures/shots
```

Preconditions: integrator flag cleared by Ratin/parent,
lane01+02 integrated, label Drive83+walkfix, load1<2,
MemAvailable>900 MB. Then eyeball pass per EYEBALL-RANKING.md
worst-first appended here; §5.8 wider set (seated per cab, bus
drift hold, porch/corner-kiss, haveli, Tacoma lamps, truck
paint, sedan/bike) is integrator/tester/lane06/12 scope beyond
this pack. Ratin's real-Chrome bridge crossing + HUD/hero
judgement remain Gate0.
