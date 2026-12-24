# Drive82 lane07 — turning-radius split: REPORT (worst first)
Gate0 UNPASSED until Ratin drives real Chrome. Headless != feel/FPS/sound.
No panel/GitHub/label. Base: lane08 scratch df7a861 (integrator HEAD
6c38b5b dirty vehicles.ts at 23:04 — untouched; re-apply-check at freeze).
PATCH.diff = spec table only, 1 file (vehicles.ts steerDeg+radiusFull).
Probe method = steering-lock steady full-lock; before-table cross-checks
lane08 exactly (pickup R40 21.85, sedan 18.56, bike 16.49).

## Worst first
1. **Parking realism costs the gali U-turn — explicit accept gate.**
   Cars lose single-sweep U-turn on the 8m road (roadHalf 4.0): swept
   dia pickup 6.7->9.5m, sedan 6.1->8.7, thar 6.5->8.1, rpickup 6.8->9.0,
   truck 8.6->10.0 (already 3-point). In a 5m gali only cycle/scooter/
   bike U-turn single-sweep (before: auto/lorry/tractor also could not;
   auto 4.6->5.9 loses it). Real cars DO 3-point in villages, but Ratin
   never complained parking was too tight — lane08 inferred it. If he/
   integrator reject 3-point turns, take ONLY the radiusFull half of
   PATCH.diff (road fix) and keep steerDeg; hunks are separable per line.
2. **Still not fully real at parking, by design compromise.** Bicycle-
   model steerDeg conflates inner-wheel lock (~40deg real) with bicycle
   delta (~26deg for Tacoma R6.0). Patch goes 42->32 (kinR 3.22->4.64,
   R5 3.35->4.75), not to 26/R6.0 — full-real would need ~12m U-turns
   everywhere and visual wheels under-steered. Sedan 40->30 kinR
   2.92->4.24; thar 36->30 3.14->3.95; rpickup 40->32 3.27->4.38.
   Bike/scooter/cycle parking was NOT wrong (real lock ~35deg, kinR
   1.70/1.91/1.55) — bike/cycle steerDeg untouched, scooter 41->35.
3. **Split-mu pins move (curvePhysics 0->3 FAIL, listed §Pins).**
   Inside-water widens more than pin ratio (auto in 20.8 vs out*1.1;
   pickup sweep R 38->46 vs x1.08 cap) but beta stays safe (-0.0/-0.4,
   no slide capture). Behaviour is wider-and-stable, not a spin; pin
   ratios need explicit accept or a split-mu lane. Cycle radiusFull
   cut was REVERTED (cliff 1.35x) — cycle unchanged.
4. **Bike R40 unchanged 16.49** (lat-g law supersedes radiusFull >26kmh;
   radiusFull 30->24 caused beta -12.2 slide capture at 40, reverted).
   Bike road radius was already tightest; its "poor radius" is likely
   R60 37.71 / lean feel, not fixable via radiusFull. Named, not fudged.
5. **Integrator tree already moved heavy radiusFull** (bus 40->32,
   ptruck 38->30, thar 38->36 seen 23:04 vs df7a861 base). Patch targets
   bus 30 / ptruck 28 / thar 26 from base — integrator reconciles
   against frozen HEAD, do not blind-apply heavy hunks.

## Sensitivity (why these levers)
steerDeg -12: R5 +54% (pickup 3.35->5.16), R40 +6% wide. radiusFull
x0.55: R5 nil, R40 pickup 21.85->14.94 lat .576->.842. Levers are
decoupled by the log-blend (full rack <=4kmh, deltaCruise at 40kmh):
steerDeg = parking, radiusFull = road. Both retuned together.

## R@5 vs R@40 per class (before -> after, latG@40 after)
| class | steerDeg | radiusFull | kinR | R5 | R40 | lat40 |
|---|---|---|---|---|---|---|
| pickup | 42->32 | 31->22 | 4.64 | 3.35->4.75 | 21.85->17.57 | .716 |
| cycle | 38 | 25 | 1.55 | 1.63->1.63 | -- (max32) | -- |
| tractor | 36->32 | 20->16 | 3.49 | 3.12->3.59 | -- (max34) | -- |
| scooter | 41->35 | 25->18 | 1.91 | 1.62->1.98 | 18.90->17.84 | .705 |
| auto | 42->35 | 29->24 | 2.86 | 2.32->2.95 | 22.33->20.70 | .608 |
| truck | 32->28 | 28->21 | 4.89 | 4.28->4.99 | 22.10->18.73 | .672 |
| sedan | 40->30 | 26->17 | 4.24 | 3.03->4.33 | 18.56->14.95 | .842 |
| lorry | 36->30 | 27->20 | 3.64 | 2.99->3.73 | 21.02->18.25 | .689 |
| bike | 36 | 30 | 1.70 | 1.78->1.78 | 16.49->16.49 | .763 |
| bus | 32 | 40->30 | 8.61 | 8.80->8.76 | 32.60->26.02 | .484 |
| ptruck | 34->30 | 38->28 | 6.95 | 6.11->7.08 | 29.47->23.62 | .533 |
| thar | 36->30 | 38->26 | 3.95 | 3.27->4.06 | 24.83->18.61 | .676 |
| rpickup | 40->32 | 31->20 | 4.38 | 3.39->4.48 | 21.33->15.94 | .789 |
R60 after: pickup 31.37 lat~.90, sedan 31.12/.910, thar 36.74/.895,
rpickup 28.27/.879 — lat cap binds, no beta blowout (beta40 all |.|<=2.8).
Bus kinematic R 8.61 unchanged (steerDeg kept; real ~10-11 would break
bridge/gali outright — sanity noted, not chased).

## Gali / bridge / porch probes
- Gali/road U-turn: §Worst-1 table (analytic swept dia=2*R5 vs 8m road /
  5m gali; gali width not a world constant found — 5m assumed, named).
- Bridge: straight corridor geometry untouched (lane03 bus +0.495m
  curved clearance stands); entry arc at speed tightens (R40 down all
  classes) — no new wall mechanism. No bridge-drive frame claimed.
- Porch: drive72Porch ALL PASS, drive78PorchEnvelope ALL PASS after
  patch (rear-mount/kiss still works; approach arc wider at parking).

## Tests (targeted, scratch; full npm = integrator)
PASS: drive78Steering, drive78BikeTurnIn, drive72Porch,
drive78PorchEnvelope.
Improved vs base: steering-margin 15->9 FAIL (bus/ptruck/thar/rpickup
curve-top+entry pre-existing at base, unchanged values; cruise50 pins
now pass), steering-loose 4->2 FAIL (base kachcha cruise pins now pass).
New pin fails (below): steering-lock 1, steering-power 2, curvePhysics 3.

## Pin rebases — EXPLICIT ACCEPT owed, never silent
1. steering-lock: scooter tarmac R@40 pin 18.9 -> 17.84.
2. steering-power: coast R60 truck 39.9->39.35, pickup 32.8->31.37;
   sedan@60 W-push ratio x1.03->1.023, R 31.8 in [30.5,33] (ratio pin).
3. curvePhysics: parking R@5 pin pickup 3.35->4.75, scooter 1.62->1.98
   (intended); auto@30 inside-water ratio; pickup@55 sweep plateau ratio
   (beta safe both — §Worst-3).
4. steering-loose: pucca spots truck50 R 32.7->30.4, bike50 27.5->27.1;
   80kmh yaw-cliff grass 6.5 pin vs 6.5 measured borderline (60kmh field
   9.3 vs 8.5) — cliff shape changed, needs accept or loose-surface lane.
5. steering-margin remaining 9 = pre-existing base fails (curve-top
   fullR bus 87.9/ptruck 72.2/thar 218/rpickup 172 + entries + lorry
   600kg 44.7) — NOT caused by this patch, do not attribute; top-speed
   curve is brake-for-curve physics, pin itself may be wrong (lane14).
No pin edited in PATCH.diff. Integrator: accept list by name or park.

## Files
PLAN.md, PATCH.diff (1 file), probe.ts/probe-before.txt/probe-after.txt,
sens.ts/sens.txt, cand.ts/cand.txt, scratch/ (src copy, node_modules
symlink). Ratin judges: 3-point gali turns + road lock feel in Chrome.
