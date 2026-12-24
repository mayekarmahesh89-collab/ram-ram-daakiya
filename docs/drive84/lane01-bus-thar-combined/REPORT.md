# Drive84 lane01 — bus/thar combined rerun (heavy + turning B)
Gate0 UNPASSED; headless != feel/FPS/sound, Ratin Chrome decides.
No panel/GitHub/label/downloads. No flag fired in this lane.
Frozen base aecf6a88e10d (Drive83 snapshot; da179 tree e85e8da dirty,
parent-owned, untouched; quarantined trees untouched/not run).
Combined = drive83 lane01 PATCH (bus/thar flip + lane05 drift rebase)
+ lane10 heavy PATCH + lane07 PATCH-radiusFull-only (option B;
whole/A not applied, needs Ratin parking accept).
Own dir drive84/lane01-bus-thar-combined/; scratch = aecf6a8 subset
(rebuild/src, package.json, CREDITS x2, index.html, tools) extracted
from drive83/lane01 repo objects. PATCH-combined.diff 56,519B,
apply-check OK vs pristine aecf6a8 subset. GLB credit restamp NOT in
patch (lane10: integrator runs restore-glb-credits.py on final assets).

## Worst first
1. **Combined reds: 11 FAIL lines in 5 targeted files, all turning-B
   pin/unchanged asserts, none bus/thar flip.** steering-lock 1
   (scooter R@40 17.8 vs pin ~18.9), steering-power 2, steering-loose 3,
   curvePhysics 4 — identical lines to drive83 lane07 B-only run
   (tests-radiusFull-only.txt), i.e. heavy+drift add no new red there.
   NEW vs lane07 list: drift79 1 — pickup throttle modulation
   beta thr.6 = 7.97 vs assert >8 (marginal). Attribution probed
   (probe-drift79-attr.txt): pickup radiusFull 22->7.97, 26->9.52,
   31(base)->9.86, so lane07 pickup radiusFull 31->22 causes it,
   not lane01/lane10. Integrator: pin rebase or pickup radiusFull
   compromise is a decision, not silent.
2. **Heavy grip cut eats part of turning-B gain for bus/ptruck at
   speed.** R@40 bus 27.34 base -> 26.02 B-only -> **26.77 combined**;
   ptruck 24.43 -> 23.18 -> **23.85**. R@60 bus 38.36 -> 37.86 ->
   **42.92 (worse than base)**, ptruck 37.33 -> 36.93 -> **40.92**.
   All other vehicles R5/R20/R40/R60 identical to B-only table.
   Bus/ptruck still brake-for-curve class (lane10 pin accept owed:
   steering-loose cruise bus 44 / ptruck 48, in patch).
3. **Sequential apply conflicts (hand-merged, verified values):**
   each PATCH applies clean alone vs aecf6a8; lane01 then lane10
   fails vehicles.ts:281, lane07B fails :283 — bus/ptruck spec line
   carries lane01 driftGain (.28/.30) + lane07 radiusFull (30/28) +
   lane10 grip/brake/maxKmh on adjacent line. Hand-merged 13 exact
   replacements (asserted unique); lane10 non-vehicles files applied
   via git apply --exclude. Integrator must hand-merge same line,
   cannot stack patches blindly.
4. **Crawl pirouette unchanged/parked:** into-steer 8s dh sedan 488,
   pickup 415, thar 436, bus 251, rpickup 413 deg (turning B raises
   sedan/pickup/thar/rpickup vs lane01-only 471/402/423/401; bus
   same 251 as lane10-grip probe). Not fixed by this stack.

## Verified combined (probe-combined.txt, lane01 probe verbatim)
Counter-hold from ~50kmh entry, W+counter+Space 5s, beta@5s:
bus -1: **+9.1** (base flip -10.1; lane01-only +8.6; lane10-grip sim
+9.1) bleed 6.1kmh; bus -.45: **+9.8** bleed 6.6; ptruck **+10.2**
bleed 6.0; thar **+10.1** (base flip -11.6) bleed 6.2; lorry +12.7
bleed 4.1; truck +12.9 bleed 4.1; sedan +11.5; pickup +10.2.
No flip, no spin growth any vehicle. Bus onset beta 11.9,
catch-release dh2s -3deg yaw 0.0.
Turning (probe-turning-combined.txt): R@40 pickup 16.95, sedan 14.65
(14.95 in SUCCESSOR summary; probe table 14.65), thar 18.07,
bus 26.77, ptruck 23.85, bike 16.49 unchanged.

## Tests (targeted, tests-combined.txt; full npm = integrator)
PASS: drive81Drift ALL, steering-margin, burnout, drive78Steering,
drive78BikeTurnIn, brakeFadeGears. FAIL: drift79 1, steering-lock 1,
steering-power 2, steering-loose 3, curvePhysics 4 (see #1).
Not run: drive79Bus (needs three/node_modules), credits-gate
(GLB restamp is integrator step), tsc, full npm, Chrome feel.
