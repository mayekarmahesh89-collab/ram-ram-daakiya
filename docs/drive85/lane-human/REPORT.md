# Drive85 lane HUMAN/SEATED — REPORT 2026-12-24 ~00:24 GMT

Gate0 UNPASSED until Ratin drives real Chrome. Headless !=
feel/FPS/sound. Own dir only; integrator/parent trees untouched.
Bundle: drive84/integrator/panel-drive84.html 9,684,606B
sha256 cb5d001f...a7affd (matches integrator REPORT), label
Drive84+walkfix x1.

## Worst first
1. **No frames yet — gated run booted, __state never appeared.**
   00:19:30 GMT gate was open (load1 1.16, MemAvailable 937MB),
   harness ran, boot wait timed out 240s `last=null`, rc4,
   shots/ has only manifest.json with the error. Suspect named:
   my `--disable-gpu` flag (lane06 proven pattern is
   `--disable-gpu-sandbox` + swiftshader, 800x600); parallel-lane
   load during boot also possible. Fix applied (flags + 960x540 +
   console/exception capture into manifest + 30s eval timeout),
   syntax OK, **unproven** — load1 spiked 15.31 by 00:23
   (other lanes), so no honest retry this lane. Jump/crouch/
   punch/seated visuals remain UNVERIFIED on Drive84.
2. **No deterministic human frames possible on Drive84.**
   Bundle marker counts: followCam 1, heroProof 1,
   bus_door_panel 1, freezePunch 0, stageNpc 0 — drive84 lane12
   humanStage staging was NOT in the integrator chain, and
   __state exposes punch kind + stamina but no punch-t/contact,
   no guard weight. Punch frames from this harness are
   timed-from-keypress, stamped contactUnproven; never caption
   as contact. Integrator ask in EYEBALL.md: wire lane12
   staging + __state.punchT/guardW for Drive85, then lane12
   capture-human84.mjs gives true contact frames.
3. **Seated half ready, not duplicated.** drive84 lane06 harness
   dry-run vs Drive84 bundle 00:18:50: gates [], rc0 (label x1,
   bus_door_panel+shadow markers true, sha match) — first time
   it passes bundle gates. Its 13 shots (bus door/side/front/
   boarding/rear-HIDDEN, ptruck, rpickup, thar, entry NOSWING)
   still unshot; rear bus/ptruck hero-hidden + no door swing
   bus/ptruck/thar/rpickup unchanged, labelled in its EYEBALL.

## Delivered (this dir)
- `capture-human85.mjs` — fresh CDP harness, real keys only
  (X punch combo jab->cross->hook, Space jump, C crouch toggle;
  keys/verbs plain-read from Drive84 source main.ts/punch.ts:
  contact .13/.17/.20/.22s, reach 1.05/1.10/.95/1.00m).
  Gates: bundle+Drive84 label+followCam/heroProof markers
  (rc5), load1<2 && MemAvailable>900MB (rc6, --force load-only
  stamps loadPoisoned), no Chrome rc7, boot rc4, assert rc3.
  10 worst-first shots: hook side, jab whiff (nearest NPC
  d>1.3 asserted), jab connect (teleport 0.95m facing nearest
  NPC, npcAfter stagger/flee recorded), jump apex/rise/fall
  (jumpLift-tracked), crouch full side/front (crouch>=0.9),
  guard post-punch front (guardT unexposed, labelled), idle
  baseline. Per-shot asserts heroProof.inFrame && camDist<=3.6
  && heroVisible && shadowMapSize>=1024 && channel match;
  manifest.json worst-first with state dumps, eyeball pending.
- `run-all.sh` — human then seated (lane06) sequence on frozen
  Drive84 bundle, gate-respecting.
- `EYEBALL.md` — per-shot judge criteria + integrator ask.
- `shots/manifest.json` — the rc4 boot-failure record (evidence,
  not frames).

## Validation actually run
- `node --check` SYNTAX-OK (before and after flag fix).
- Dry-run no bundle: gates [BUNDLE-MISSING, LOAD-GATE] rc5.
- Dry-run Drive84 00:18:43: bundle gates pass, LOAD-GATE only
  (load1 2.02, mem 760MB) rc6.
- Seated lane06 dry-run Drive84: gates [] rc0 (above).
- Real run 00:18:59: REFUSED LOAD-GATE rc6 (mem 827MB).
- Real run 00:19:30 gate open: boot timeout rc4 (worst #1).
- NOT run: any successful capture, tsc/npm, panel/GitHub.

## Next (exact, at load1<2 + mem>900MB, one capturer only)
```
cd ~/workspace/goals/ram-ram-daakiya-feel-pass
sh hidden_files/drive85/lane-human/run-all.sh
```
If boot still nulls with fixed flags, manifest.pageLog now
carries console/exceptions — read that before touching gates.
Then eyeball worst-first (EYEBALL.md + lane06 EYEBALL.md);
feel/sound/Gate0 remain Ratin real-Chrome on Drive84/85.
