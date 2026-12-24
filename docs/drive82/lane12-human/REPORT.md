# Drive82 lane12 — human flow: jump extension, crouch proof, punch contact, walk/run scaling

Gate0 UNPASSED until Ratin drives real Chrome. Headless FK/probe/test
only — NOT feel/FPS/sound, NOT in-game screenshots, NOT "realistic".
No panel/GitHub/label touched.

**Base (stack order):** integrator `b37d0df` + Drive80 laneP-punch
PATCH + Drive81 lane07-human PATCH. This lane's `PATCH.diff`
(210 lines, 5 files) stacks third: apply laneP, then lane07, then
this. Scratch = laneP repo file copies + lane07 heroGait hunk by
exact anchor; integrator tree untouched. LaneP integration state on
the moved integrator HEAD is unconfirmed (SUCCESSOR §2) — integrator
re-apply-checks at freeze.

## Worst first

1. **Drive81 lane07 patch silently killed the jump arm swing.**
   Its heroGait hunk ends `armOut: mix(.18, .14), // … armBack:
   .35 * a * rise,` — the comment swallows the `armBack` field, so
   `ap.armBack` is `undefined` and assets.ts `boneRot` ignores it
   (`if (!b || !angle) return`). No crash, no test caught it
   (heroGait.test never asserted armBack). Fixed: armBack is a real
   channel again, test-asserted. Integrator: if lane07 was already
   integrated, this patch still applies (context includes the
   broken line) and restores it.
2. **Crouch sole was buried ~145mm — ground IK could never fix it.**
   FK (hero.glb Idle, group scaleY .86/pitch .10): old
   hipsDrop −.27/thigh −.62/shin .92 → ankle joint y −.040, sole
   ≈−.145m. Ground IK correction is clamped ±40mm and its weight
   bands assume sole within ~32mm of ground (assets.ts
   applyGroundFootIK), so re-planting was impossible; hips at .61m
   is also geometrically unreachable flat-footed on .41/.35m leg
   segments. This is a measured defect, not a tuning taste.
   **Fix:** hipsDrop −.19, thigh −.92, shin 1.08, spine .46, new
   foot channel −.16 (flat sole; assets.ts applies it) → ankle
   y .105, sole ≈−.033m (inside IK clamp), knee z .33 over toes
   z .20, head joint (grp) 1.025 vs .973, modelled head ~1.21 vs
   1.15 collider (heroActions.test updated: trunk 32° was 25°).
   Landing dip shares the pose: ankle .071 at cw .35 (was .040).
   Residual: head joint +52mm vs old — crouch headroom margin is
   thinner; if Ratin clips a lintel visually, spine .46→.52
   (head 1.015, probed) before touching hipsDrop again.
3. **Jump rise/apex/fall was one standing pose.** Legs were
   vy-invariant: FK foot y .198 z +.078 at vy +4.35, 0 and −4.35
   alike (lane07 named it, unpatched). **Fix — extension channel**
   in `heroAirPose`: three phase tables (extend/tuck/brace ×
   stand/move) blended by smoothstep on vy/4.35. Apex = old tuck
   unchanged (−.55/.75). FK stand before→after: extend foot
   y .156 z −.23 (legs straight trailing, toes pointed foot .48,
   arms swung forward hand z .24, spine arch −.14); brace foot
   y .137 z +.08 (reach-down, dorsiflex −.28, arms forward/down,
   spine +.18). Moving: extend trail leg back (thighR .38),
   brace lead leg reaches (thighL −.52). Continuity: max channel
   step .094 rad per .25 m/s vy, test-asserted ≤.12. No
   anticipation crouch: the jump FSM has no pre-takeoff delay and
   adding input latency for it would feel worse; crouch-jump
   already dips. Arms still wide-ish in front view (idle hands
   already x±.40 on this rig) — balance read needs the in-game
   frame, spec'd in PUNCH-CAPTURE-SPEC.md shot 7.
4. **Punch contact frames still not shot in-game.** FK targets are
   solid (lane07: jab/cross dy −.08 dz .60, hook dy −.18 elbow
   105°, body dy −.42, guard dy −.24 = ceiling without arm IK),
   but skeleton has no pagdi/satchel/cloth and hook clearance is
   unproven. `PUNCH-CAPTURE-SPEC.md` gives tester/integrator the
   deterministic shot list: freeze at contactS (.13/.17/.20/.22),
   whiff-at-1.20m vs connect-at-0.95m pair proving honest reachM,
   followCam/heroProof asserts, worst-first order. Nothing here
   claims the punch reads human — Ratin's Chrome verdict decides.
5. **Walk/run scaling: audited, no retune (measured, not assumed).**
   Law cadence/step at real caps: walk 1.6 m/s = 112spm/.86m
   (human brisk 110–118/.82–.87 ✓), crouch-walk .95 = 69spm/.83m,
   run engage 2.35 = 176spm/.80m, sprint 5.0 = 202spm/1.48m
   (FK-measured 173/195, Drive68). Clips are real gaits (lane07);
   raw skate 24–32% run is plant-lock-absorbed by design and
   cadence is already test-pinned. Residual tell: engage cadence
   step walk 136→run 176spm (+29%, comments still say 164/+21% —
   stale comment, law is pinned at 176). Retuning cadence blind
   headless risks plant-lock demand; if Ratin still reads "fast
   walk", the lever is camera/FOV speed feel (lane13) + engage
   step, judged in Chrome. No scaling constants changed.

## Patch + tests
`PATCH.diff`: heroGait.ts (extension channel, crouch re-solve,
armBack restore), assets.ts (crouch foot channel),
heroGait.test.ts (hipsDrop/foot pins, extension assertions,
scissor assert moved to apex where it belongs),
heroActions.ts/.test.ts (crouch model numbers). Apply-checked on
pristine base copies (`git apply --check` + apply + diff identical
to scratch). Targeted tests on applied tree:
`heroGait.test.ts` **161 PASS 0 FAIL**, `heroActions.test.ts`
**ALL PASS**. No tsc/full npm (integrator chain; base syntax
breakages owned elsewhere per laneP report). Evidence:
`probe.py`/`probe-out.txt` (crouch grid + air tables),
`gait-probe-before.txt`, `shots/fk-sheet-lane12.png` (skeleton
extend/apex/brace + crouch old/new — skeleton only, no cloth).

## Still owed / unverified until real Chrome
In-game frames per PUNCH-CAPTURE-SPEC.md (hook vs pagdi/satchel,
guard read, whiff fairness, jump trio, crouch sole + lintel
headroom); punch/jump/crouch feel; walk→run engage read; sound.
Guard chin-tight still needs arm IK (named ceiling, not hidden).
