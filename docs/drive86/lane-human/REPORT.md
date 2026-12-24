# Drive86 lane HUMAN-HOOKS — freeze/stage tick holds, real patch
2026-12-24 ~01:48–02:05 GMT. Gate0 UNPASSED until Ratin drives real
Chrome; headless/math != feel/FPS/sound. Base HEAD 1d63808
(drive85/integrator/repo), cloned --shared to drive86/lane-human/repo.
No panel, no GitHub, no label change. PATCH.diff (55,177 B, 4 files,
+629/−6) applies clean on fresh 1d63808 (verified in a throwaway
--shared clone, test re-run there 83 PASS).

## Worst first — what remains UNVERIFIED
1. **No frame has been shot with these hooks.** Punch/guard/jump/
   crouch/NPC-react look is still visually UNVERIFIED (drive85
   tester item7 unchanged until capture runs): hook vs pagdi/
   satchel, guard reads-or-not, whiff fairness, jump trio, crouch
   sole/lintel. This lane makes the frames deterministic; it does
   not prove they look human. Ratin: punches/moves highly realistic
   human flow + jump/crouch remain unjudged until he sees/drives it.
2. **Hooks do not eject a seated hero.** Spawn is seated in Tacoma
   (tester item4 false-pass class): freeze* while seated pins state
   but pose channels are gated by onFoot in the tick, so a capture
   that forgets F-exit shoots a seated hero. Mitigation, not fix:
   `__state.humanStage.onFoot` exposes the miss for asserts.
   Capture must exit first (tester fixed copies already press F).
3. **Staged react is pose-only.** One-shot resolution uses the live
   pickPunchTarget/LOS math, but deliberately applies no impulse,
   stagger/flee state, composure, Shor/Izzat or audio, and the NPC
   stays pinned at hitT=0.07 (full head-snap). Connect frame shows
   snap pose, not the live knockback flow. Whiff (1.20m) clears
   react; connect (0.95m) fires it — by construction + unit math,
   not yet by screenshot.
4. **Eased channels still settle over ~0.1–0.7s after a freeze:**
   jcAirW air-pose weight (22/s), camCrouchDrop (0.44m/s, followCam
   overrides), NPC Idle clip crossfade (pin sets anim after
   person.update), guard bounce is frozen at timeS=0 (deterministic,
   slightly deader than live guard). Capture's 1.2s sleep covers
   these; an instant shutter would catch mid-ease.
5. **Front-cam yawOff=180 still an assumption** (drive84 wiring
   note); side −90 is drive81-proven. If 02/03 FAIL inFrame while
   side shots pass, flip FRONT sign in capture harness, do not
   weaken asserts. Also staged NPC may still set nearNpc/talk
   prompt (HUD occlusion class unchanged), and freeze during
   mantle/climb/dialogue is not held (mantle branch returns first).

## What the patch does (vs drive84 lane12 INTEGRATOR-WIRING.md)
- `rebuild/src/camera/humanStage.ts` (new, pure TS, no .mjs twin):
  lane12 staging state inlined typed; contact/reach read from
  world/punch.ts PUNCHES and jump apex/g from heroActions JUMP
  (single source of truth, no spec drift — note body cancelS is
  .38 in punch.ts vs .30 in lane12 spec; t bound uses real .38).
  Plus pure tick-hold appliers: applyPunchFreeze / applyGuardFreeze
  / applyJumpFreeze / applyCrouchFreeze / stagedNpcPose / reactKey
  / jumpLiftForVy (apex-consistent: lift = apexM − vy²/2g; extend
  +3.5 and brace −3.5 symmetric at ~0.25m, apex 0 at ~0.72m).
- `rebuild/src/main.ts` (+~210): `__stage.freezePunch/freezeGuard/
  freezeJump/freezeCrouch/stageNpc/clearHumanStage` inside the
  existing `if (PROOF)` __stage block beside followCam;
  `__state.humanStage` = snapshot + live onFoot/npcName/
  npcDistActual/contactHit/hitT ({active:false} outside ?proof=1).
  Tick holds: stepPunchMain frozen branches force punch FSM to
  (kind,t) every substep (clock never advances, root step/aim
  skipped, pose at fixed timeS=0, stamina untouched) or pin
  guardW=1; stepHeroActions pins crouch amount (no toggle decay)
  and jump vy+lift (no gravity/landing, pose channels at targets).
  stageNpc picks nearest eligible villager (never Dadi/carrier/
  dialogue/helper/down), snapshots it, pins it centre-to-centre
  distM in front facing hero every substep + last in its render-
  loop iteration (AI/separation/colliders cannot move the rendered
  pose); clearHumanStage restores NPC pose/state/hit fields and
  resets hero channels. Any freeze resets the other hero channels,
  so sequences need not clear first. One-shot react keyed by
  kind@t@dist: re-freezing held frame never re-fires; whiff→connect
  distance change re-resolves.
- Normal play unchanged: hooks install only under ?proof=1, so
  hold() is always null and every hold branch is skipped; only cost
  is two null hold() calls per on-foot substep + one __state field.
  Player input cannot break a freeze (buffer/toggle re-pinned).
- `rebuild/src/camera/humanStage.test.ts` (new) + package.json test
  chain entry after drive81HeroVis.

## Proof (targeted only, RAM tight)
- humanStage.test: **83 PASS 0 FAIL** — lane12's 28 staging asserts
  ported + tick-hold pins (punch pose bit-identical over 120 held
  substeps, guardW=1, jump lift/pose by phase, crouch vs decay,
  NPC dist/facing at 4 headings, reactKey whiff/connect flip) +
  main.ts wiring-text contract (hooks present, PROOF-gated, holds
  called, __state exposed).
- Neighbours: punch.test ALL PASS, heroActions.test ALL PASS,
  drive81HeroVis ALL PASS (with borrowed node_modules symlink,
  removed after; clone has none — its first run ERR_MODULE_NOT_FOUND
  'three' was env, not patch).
- tsc --noEmit rc0 (borrowed typescript, 640MB heap cap);
  dead-code-gate PASS (255 files).
- NOT run: full npm test, build/bundle, capture harness, browser.
  Integrator: apply PATCH.diff, build, freeze bundle, then at
  load1<2 run drive84 capture-human84.mjs (fix its chrome path /
  --use-angle=swiftshader per drive85 tester item9 first) with
  F-exit staging before shot 01. Judge worst-first 01 hook, 03
  guard, 07/08 whiff/connect. Gate0 still Ratin real Chrome.
Team: 1 lane agent.
