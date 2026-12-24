# Drive81 lane08 — Tacoma/sedan/bike verify
Gate0 UNPASSED until Ratin drives in real Chrome. Headless != feel/FPS/sound.
Base recorded: integrator HEAD df7a861 at lane start (archive into own
scratch; integrator tree untouched, plain-read only). HEAD moved to
48ee6ea during lane (canalTraverse/entryPath test pins only, 2 files);
lane08 PATCH.diff apply-checked on df7a861, 48ee6ea and fffba3c (HEAD at lane end).

## Worst first
1. **Ratin's visual verdicts not overturned headless.** Tacoma "only
   slightly realistic / headlights wrong", sedan "very bad", bike "not
   proper" are asset-quality calls; no headless frame here proves
   otherwise. Frames below are presence/framing only (SwiftShader).
2. **Sedan/bike braking was invisible (defect, PATCH.diff).** Their GLBs
   have only `rear_lights` (no `brake_lights` prim — GLB material census:
   sedan/bike = headlights/rear_lights/turnsignal; Tacoma also has
   brake/front/reverse/headlights_glass). driveLamps drove brake
   intensity only into `lamps.brake`, so sedan/bike tail lamps never
   brightened on braking. Fix: tail carries brakeI when no brake
   channel; Tacoma unchanged. +1 wiring assertion in drive79Tacoma.test.
   Sedan/bike also have no reverse-lamp prim (no geometry to light —
   not faked).
3. **Turning radius: parking unrealistically tight, road-speed wide.**
   Steady full-lock probe (own scratch, steering-lock method, tarmac):
   | vehicle | R@5 | R@10 | R@20 | R@30 | R@40 | R@60 | R@80 km/h |
   |---|---|---|---|---|---|---|---|
   | pickup/Tacoma | 3.3 | 4.5 | 8.4 | 14.4 | 21.9 | 32.8 | 55.1 m |
   | sedan | 3.0 | 4.0 | 7.4 | 12.4 | 18.6 | 31.5 | 56.0 m |
   | bike | 1.8 | 2.5 | 5.1 | 10.6 | 16.5 | 37.7 | 66.4 m |
   Kinematic Rmin = wb/tan(steerDeg): Tacoma 3.22m (wb2.9/42°), sedan
   2.92m (2.45/40°), bike 1.70m (1.236/36°) — real Tacoma turning
   radius is ~6m, so parking lock is ~2x too tight, while at 40-60km/h
   radiusFull blend (31/26/30) + lat cap makes full lock run wide
   (latG .58-.90). That split matches Ratin's "turning radius poor"
   on roads despite toy-tight parking. NOT retuned here: steerDeg/
   radiusFull are trace-gated across many lanes; needs integrator/
   coordinator decision with full test chain, not a lane08 drive-by.
4. **Speed/accel still modest vs "better/faster cars".** Sim probe:
   Tacoma 0-60 7.07s, 0-100 16.40s, cap 168 (143.6 @40s full throttle);
   sedan 0-60 7.18s, 0-100 16.27s, top 132; bike 0-60 6.98s, top 96
   (never reaches 100). No tuning change made (lane04/A/H territory,
   trace-gated); numbers recorded for integrator.

## LaneI patch verdict: SUPERSEDED, do not re-apply
drive80/laneI-tacoma/PATCH.diff does NOT apply to df7a861/48ee6ea
(all 4 files fail) because its fixes are already in the tree:
comment-swallowed lines split (vehicles.ts:156 idleRpm on own line,
drive72Speed BANDS `};` restored), `modelledLamps` rename present
(main.ts:2294), blink on own line (2298), drive79Tacoma wired into
npm test. Re-applying would be a no-op/conflict — integrator should
drop it from the Drive80 integration list, not rebase it.

## Proof (targeted, scratch copy of df7a861)
- drive79Tacoma.test PASS (incl. new lane08 assertion after patch):
  lamp merge, L/R indicators, clear headlight glass op=0.16,
  overlay suppression, DRL+beam wiring, Tacoma 0-60=7.08 cap>=165.
- lamp-harness PASS (overlay suppression, brake 3.4 vs tail .35,
  parked .12, blink 1.6Hz).
- steering-lock PASS (pickup R@66=38.2 <= village Rmin 44.5;
  R@80=55.1 lat .913; sedan/bike R monotonic in lock).
- drive78Steering PASS, drive78BikeTurnIn PASS (bike W+A arc
  R=18.4, coast R=21.8).
- Bundle from scratch: vite build OK, bundle.mjs OK —
  scratch/panel-lane08.html 9,679,006 B, 21 GLBs, zero-fetch guard.
  (Pre-patch bundle; patch is lamp-intensity only.)
- Full npm test / tsc NOT run (load/memory; integrator chain owed).

## Frames (headless SwiftShader, labelled, presence/framing only)
In-game capture attempt (ranks 31/4/6 on scratch bundle) INFRA-FAILED:
boot timeout 420s under parallel-lane load (load1 13.7, MemAvailable
158MB floor, exceptions=0) — scratch/capture.log. No in-game frame
claimed; tester HUD-occlusion/headlight-unproven status stands.
Fallback labelled ASSET frames (raw GLB, three.js SwiftShader, not
in-game/treatment/feel), eyeballed:
- shots/drive81lane08-pickup-front34-asset.png — Tacoma front 3/4,
  modelled headlamps seated in nose, no floating overlay boxes in
  the asset itself; red, sunroof/hood scoop, black wheels.
- shots/drive81lane08-sedan-front34-asset.png — boxy beige taxi
  sedan, plain rectangular headlamps, roof sign; supports Ratin's
  "very bad" asset-quality verdict, not a lamp-seat defect.
- shots/drive81lane08-bike-front34-asset.png — black commuter bike,
  rectangular headlamp, orange indicators; "not proper" is asset
  quality/theme, lamps present.

## Integrator actions
1. Drop drive80 laneI PATCH from integration list (already in HEAD).
2. Apply lane08 PATCH.diff (2 files, apply-checked df7a861+48ee6ea+fffba3c),
   run drive79Tacoma + lamp-harness + full chain.
3. Decide turning-radius retune (parking lock vs road radius) and
   sedan/bike asset quality with Ratin — not lane-solvable headless.
