# Lane P — punches/moves (Drive79)

Base: f62b966 (as assigned). Deliverable: `PATCH.diff` + this report.
Scratch: `hidden_files/drive79/laneP-punch/` (`punch.ts`,
`punch.test.ts` standalone copies of the new files, `gen_patch.py`
regenerates the patch).

## What Ratin asked
"Punches/moves highly realistic human flow" (voice 2026-12-23
20:47–20:53). Before this lane there was **no punch at all** — only
Q shove (instant velocity + stagger, no arm motion, no combo).

## What the patch does
- **New `rebuild/src/world/punch.ts`** (pure, heroActions pattern):
  4-hit combo **jab → cross → hook → body**, each with own
  duration/contact/cancel timing, reach, arc, power, step-in,
  hip/shoulder yaw, lean, pelvis drop/shift. Input buffer 0.22s,
  cancel only after the cancel point (mashing can't machine-gun,
  late presses still flow), combo window 0.55s, guard bounce
  between hits, guard held 1.1s after.
- **Human flow, not robot**: anticipation counter-rotate+dip →
  explosive ease-out strike → slower retract **to guard** (other
  hand glued to chin); kinetic chain pelvis-first, shoulders lag,
  arm last, head counter-yaws (eyes on target); weight transfer
  rear→lead foot (pelvis shift/drop, knee soften, rear-heel pivot
  on cross/body); footwork step-in velocity profile during
  windup/strike then **planted** recovery; whiff overextends
  (22% longer recovery + stumble-step back), a connect cancels
  16% sooner into the next hit.
- **Stamina**: costs 7/10/12/14, regen 15/s after 0.75s delay,
  tired (<35) = 0.80× speed, 0.72× power, guard droops; exhausted
  (<14) press refused with a teach line, never silently eaten.
- **NPC hit reaction**: per-NPC composure 100; jab/cross/hook/body
  cost ~11/19/25/29 (sucker punch ×1.3, square ×0.9); impulse
  1.1–3.3 m/s into existing stagger/flee states, head-snap +
  torso-pitch + arm-flail spring pose (snap → overshoot → guarded
  hunch, ~0.9s), hit-stop 28–68ms, flee under 38 composure, down
  at 0 (composure resets 45), Shor +8 / Izzat −3 **once per combo**
  (no farming). Seated Dadi scale 0.3: flinch only, never launched
  off the charpai.
- **`assets.ts`**: `Person.setPunch` (hero Mixamo layer in
  heroLife, FK-probed axis signs from existing code, boneRot/
  undoOffsets clock-spin contract, idle/talk sway faded under it)
  and `Person.setHitReact` (NPC Quaternius layer, applied before
  applyCarry so its snapshot/undo stays exact).
- **`main.ts`**: X punches anywhere on foot; LMB punches when a
  villager is within 3.2m or mid-combo (else LMB stays camera
  drag); gates mirror tryShove (no punch seated/riding/dialogue/
  climbing/airborne; carrying = hands full, refused with a line);
  aim assist is a 5.5 rad/s heading ease during windup, never a
  snap; locomotion cap 0 + yaw locked while punching (planted),
  root motion only from the step-in profile, resolveWorld still
  has final word vs walls/bodies; Idle gait forced while punching;
  hint teaches `X mukka`; `__state.punch/punchStamina` probe.
  Q shove unchanged (animals/push-vehicle untouched).

## Honest procedural ceiling
This is a bone-offset layer over Idle_Loop because **hero.glb has
only Idle/Walk/Run clips** — there is no punch clip in the cast.
It should read as a believable village brawl (weight, sequencing,
guard, planted feet), **not mocap**: no finger bones (fist = palm
placement, hand shape won't clench), no facial reaction, feet
planted by root-motion design rather than foot-IK targets (ground
foot IK still re-plants soles), no muscle/cloth secondary beyond
existing cloth springs. If a licensed Mixamo/CMU punch clip is
ever retargeted in, it should replace the pose layer; the
FSM/stamina/reaction numbers carry over unchanged. Arm lift/flex
magnitudes are authored from the rig's probed axes, **not
FK-measured against the GLB** — first integrator screenshot pass
must check fist height at contact (chin vs chest), elbow
hyperextension on cross, and hook arm clearance vs pagdi/satchel.

## Verification
- `punch.test.ts`: **58 checks, ALL PASS** standalone
  (`node --experimental-strip-types punch.test.ts`): combo order/
  wrap, buffer+cancel, contact once, whiff>hit recovery, stamina
  cost/regen/exhaustion/tired, guard hand at chin, head
  counter-yaw, weight shift, step-in integral ~stepM, planted
  recovery, extension curve shape per punch, target pick
  (reach/arc/LOS), reaction scaling (body>jab, sucker>square,
  elder never downs, down after ~7 hits not 1, flee before down),
  reaction spring pose.
- Every context/removed line in `PATCH.diff` was text-verified
  present in the base source; hunk counts computed by
  `gen_patch.py`.
- **Not done**: patch not applied to a repo clone, no tsc, no
  in-game screenshot/video, no real-Chrome feel judgement. That
  is integrator work: `git apply --check PATCH.diff`, run
  `punch.test.ts` + main-glue tests (hint line changed — check
  any exact-string hint assertions), then capture jab/cross/hook/
  body contact frames + NPC reaction worst-first for Ratin.
  Known glue risks: `heroPunch` referenced in pointerdown handler
  defined later in module (TDZ-safe only because handler fires
  after init — same pattern as heroJump/touch); main-glue test
  may assert the old foot hint string.

## Tuning knobs for Ratin's verdict
`PUNCHES` table (speed/power/reach/step per hit), `STAMINA`
(costs/regen/tired thresholds), guard pose in `punchPose`,
reaction magnitudes in `hitReaction`. If it feels slow: contactS
down 20% before touching power. If robotic: check screenshot for
arm-only motion — hipYaw/shoulderYaw are the first dials.
