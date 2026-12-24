# Drive83 lane12 — human captures
Gate0 UNPASSED until Ratin drives real Chrome. Headless probe/test only;
no frames shot (load gate), NOT feel/FPS/sound/realistic.
No panel/GitHub/label/downloads. Integrator tree untouched (its HEAD had
moved past aecf6a8 to 6a14a98 at 23:29 check — noted, not chased).

## Worst first
1. **No captures: load gate closed + no freeze hook.** load1 0.26 at
   23:29 → 5.67 (23:30) → 13.57 (23:31) as team spawned; spec gate
   load1<2. Also base aecf6a8 lacks drive81 lane02 followCam/heroProof
   and any punch-t/vy freeze hook (`__stage` = teleport/camAt/
   stageAnimal only; `__state` has punch kind/crouchW/jumpAir/
   jumpLift/heroVisible/contactErr, no punch t, no vy, no NPC stage).
   Deterministic contact freeze + whiff/connect NPC staging therefore
   impossible from base alone. Ready harness `capture-human.mjs`
   (12 shots worst-first per PUNCH-CAPTURE-SPEC, camAt side/front,
   timed-from-keypress labelled, load/bundle/chrome gates, syntax OK,
   dry-run correctly refused: BUNDLE-MISSING+LOAD-GATE rc5).
   Exact run (integrator, frozen bundle, load1<2):
   `node hidden_files/drive83/lane12-human/capture-human.mjs --bundle <panel-drive83.html> --out hidden_files/drive83/lane12-human/shots`
   Integrator ask: land lane02 followCam/heroProof or add proof hook
   `__stage.freezePunch(kind,t)` + NPC-at-distance staging; then
   whiff 1.20m/connect 0.95m pair becomes honest, not timed luck.
2. **Base stack state:** laneP IN aecf6a8 (reachM jab 1.55);
   drive81 lane07 NOT in; drive82 lane12 NOT in. Applied lane07 then
   lane12 in scratch `repo/` — both `git apply --check` clean, no
   conflicts. `PATCH.diff` refreshed vs aecf6a8 = combined lane07+12
   (327 lines, 7 files, +128/−52). Scratch commit 506a7d0.
3. **Verified in scratch (probe 23:31 GMT):**
   - armBack fix asserted: heroGait.test:544-560; probe extend
     armBack −.42, apex 0, brace −.30 (was comment-swallowed/dead
     in lane07 alone).
   - Crouch: hipsDrop −.19/thigh −.92/shin 1.08/spine .46/foot −.16;
     sole ≈−.033m per lane12 FK (inside ±40mm IK clamp, was −.145m
     buried). Lintel: modelled head ~1.21 vs 1.15 collider — thinner
     margin, spine .46→.52 lever named if Ratin clips visually.
   - Jump phases stand: extend vy+3.5 thigh .13/shin .17/foot .47/
     armBack −.41/spine −.14 → apex vy0 −.55/.75/.08/0/.02 → brace
     vy−3.5 −.34/.31/foot −.27/armBack −.30/spine .18. Run extend
     trail thighR .38, brace lead thighL −.53. Continuity ≤.12
     test-asserted.
   - Punch specs: jab .13s/reach1.05, cross .17/1.10, hook .20/.95,
     body .22/1.00 (honest reach, was 1.55/1.60/1.35/1.45).
   - Targeted tests green: heroGait 161 PASS 0 FAIL, heroActions
     ALL PASS, punch ALL PASS, jump ALL PASS.
4. **Arm-IK guard ceiling — scoping only, not implemented.** Guard
   FK dy −.24 (fists ~.12m below chin, GUARD lift1.25/flex2.45 in
   punch.ts:263); chin-tight needs IK because FK lift/flex trade
   fist height vs elbow flare/pagdi clearance. Scope: reuse existing
   analytic `twoBone` (assets.ts:2864, seated) for arms with chin
   targets (Head ±x.11, dy −.12, dz .13), elbow pole out/down;
   ordering conflict vs punch FK layer in assets.ts (IK must run
   after punch pose, guard hand only, strike hand stays FK);
   risks: satchel/pagdi clipping, clavicle protraction fight,
   guard-bounce lag. Files: punch.ts (targets), assets.ts (apply),
   punch.test/heroGait.test FK asserts. ~1 lane; judge only with
   guard-front frame (shot 02) first — may already read as guard.

## Owed / unverified
All 12 frames (hook vs pagdi/satchel worst), whiff fairness, jump
trio in-game, crouch sole/lintel visual, punch/jump/crouch feel +
sound — Ratin real Chrome. Harness ready; run command above.
