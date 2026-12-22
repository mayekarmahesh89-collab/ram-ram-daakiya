// heroGait.ts — Drive32 w07 hero walk/idle/grounding constants + pure
// gait law. FK/skinned-vertex audit of shipped hero.glb (2026-12-21):
//   Idle_Loop 4.00s: sole Y -13..-6mm, hips x pp 8mm (near-static;
//     heroLife breath/weight-shift is the idle motion, by design).
//   Walk_Loop 1.30s: stance sole velocity 1.42 m/s (authored 1.46 ✓),
//     stance sole burial to -34mm, hips bob 40mm, lateral pp 54mm.
//   Run_Loop 0.70s: sprint clip (sole-low med ~8.1 m/s, flight
//     82%, sole -12..523mm, bob 89mm — Drive34 hero re-audit FK).
//     w30b stride-retargeted the asset (blend w=.76, med 4.75) and
//     set RUN_AUTHORED=4.75, but commit ff1597d landed ONLY this
//     file + test — the retargeted hero.glb never shipped (no
//     w30b_retarget in asset.extras; public==dist md5 5ff646fa).
//     At 4.75 the shipped clip skates ~+17% (ankle method) to
//     ~+72% (sole-low method) at the 4.6 m/s sprint cap.
//     RUN_AUTHORED=5.55 = shipped clip stance ankle-velocity
//     median (L 5.63 / R 5.50, gate sole<10mm), same method that
//     reads Walk 1.43-1.51 vs WALK_AUTHORED 1.46. Sprint rate
//     .83, cadence ~142spm, skate ~0%. Stride-matched rates made
//     the engage a cadence cliff (189->92spm at the old 3.0 m/s
//     engage, 167->80 at Drive43's 2.6): Drive53 w01 bridges it
//     in gaitRate (walk soft-cap + run boost, plant-lock budget
//     below) to 140->125spm. The 82% flight float is a clip
//     defect only a landed retarget fixes; if that GLB ever
//     ships, restore 4.75/1.66 with it — never one without
//     the other.
// Pure, three-free, DOM-free; unit-tested in heroGait.test.ts.

import { DLG_STAGE_SPEED } from '../camera/dialogue.ts'; // Drive51 w12 single source

export type HeroGait = 'Idle_Loop' | 'Walk_Loop' | 'Run_Loop';

// Drive43 w01: 1.46 -> 1.43 = WALK_SOLE_SPEED. The 2.1% constant
// average skate (drive42b walk flaw 6) is gone by construction;
// cadence at the 1.6 walk cap rises 101 -> 103spm, negligible.
export const WALK_AUTHORED = 1.43;   // m/s, = true stance sole speed
export const RUN_AUTHORED = 5.55;    // shipped sprint clip, see header
export const RUN_SOLE_SPEED = 5.55;  // median stance ankle velocity, m/s
export const WALK_SOLE_SPEED = 1.43; // true stance sole velocity, m/s
export const GAIT_RATE_MIN = -1.3;   // reverse/backpedal
export const GAIT_RATE_MAX = 2.1;    // bail-slide ceiling (soft law: hit ~4.6 m/s)

const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));

/** Drive51 w02 shared pace ramp for the walk/run life laws
 *  (arm equalisation, counter-yaw/roll, stance narrowing).
 *  Was (rate-.25)/.75, full only at rate 1: but clip POSE
 *  amplitude is rate-invariant (FK probe on shipped hero.glb:
 *  raw hand sweep L .300 / R .441m pp at every walk speed,
 *  .345/.511 run), so the correction those laws owe is owed
 *  at slow speed too. The old ramp left it mostly unpaid
 *  where people actually stroll: composed sweep ratio .73
 *  at 0.5 m/s and .78 at 0.8 (vs .88 at the 1.6 cap),
 *  shoulder counter-yaw 1.9deg pp at 0.5 (vs 6.5 at cap,
 *  raw clip 1.1 = frozen shoulders back), shoulder roll
 *  7.0deg pp (vs 3.6), run-engage ratio .75 at 2.6 m/s.
 *  Caller already gates idle/carry/seated via w=(1-idleW)*…,
 *  so pace only has to fade the near-zero/shuffle start:
 *  none below rate .15, full by .55 (walk ~0.67 m/s, run
 *  engage pace .80, sprint full). Reverse-safe. */
export function gaitPace(rate: number): number {
  return clamp((Math.abs(rate) - .15) / .40, 0, 1);
}

/** Gait hysteresis. Drive43 w01: Run engages at 2.6, drops at
 *  2.2 (was 3.0/2.5); class-B jog cap 3.0 / fragile cap 3.6 sit
 *  stably inside Run instead of straddling the engage point.
 *  Drive53 w01 cadence bridge (gaitRate) makes the switch read
 *  140 -> 125spm engage / 122 -> 126spm drop, so the thresholds
 *  no longer carry the cliff. Gate on Ratin's Chrome drive.
 *  Idle<->Walk unchanged. */
export function gaitFor(current: HeroGait, effSpeed: number,
                        vmag: number, dlgStage: boolean): HeroGait {
  // Drive37 W01: effSpeed is actual displacement now, so legs can
  // start at .22 (was .35: body glided ~2cm before first step) and
  // settle at .14 without threshold flicker.
  if (current === 'Idle_Loop')
    return effSpeed > .22 ? 'Walk_Loop' : 'Idle_Loop';
  if (current === 'Walk_Loop') {
    if (vmag > 2.6) return 'Run_Loop';
    if (effSpeed < .14 && !dlgStage) return 'Idle_Loop';
    return 'Walk_Loop';
  }
  return vmag < 2.2 ? 'Walk_Loop' : 'Run_Loop';
}

/** Signed clip rate for a signed ground speed (reverse plays the
 *  clip backwards). Dialogue walk-to-mark is a fixed purposeful
 *  DLG_STAGE_SPEED (1.1 m/s, dialogue.ts) regardless of the (zero)
 *  sim speed — root and clip rate share the one constant (w12).
 *  Drive43 w01 slow-stride law (drive42b walk flaw 2): linear rate
 *  meant a constant 0.93m step at every speed (0.5 m/s = 32spm
 *  giant slow strides). Below authored speed the rate now follows
 *  pow(v/authored, .55) (stride shortens, cadence holds up), BUT
 *  capped so clip sole speed exceeds ground by at most .12 m/s:
 *  raw pow(.55) at 0.5 m/s demands ~0.43m of plant-lock correction
 *  over the long slow stance, double the .22m PLANT_MAX_CORR cap,
 *  so the lock would saturate and skate anyway. The .12 cap keeps
 *  estimated correction demand <= ~.22m at 0.5, ~.15m at 0.8,
 *  ~.12m at 1.0 m/s (stance ~62% of loop). Result: 0.5 m/s 40spm
 *  step .75m, 1.0 m/s 72spm step .83m.
 *  Drive53 w01 cadence bridge (189->92spm cliff, slow shuffle,
 *  arms): stride-match on both clips cannot phase-lock (cycle
 *  frequencies differ ~2x) and a threshold move only rescales
 *  the cliff, so the RATE law bridges it, spending plant-lock
 *  correction budget (heroFootplant PLANT_MAX_CORR .22m) where
 *  contact is brief:
 *   Walk above authored: soft-cap x/(1+.24(x-1)) — cadence
 *   100spm at the 1.6 cap (was 103), 126 at 2.2, 140 at the
 *   2.6 engage (was 167 frantic). Sole runs slow of ground
 *   (16% raw skate at 2.6) but stance correction demand
 *   .806*|1.43-v/r| peaks .226m at engage ~= the .22 cap.
 *   Run: stride rate + .131*(4.6-v) boost decaying to exact
 *   at the 4.6 sprint cap — cadence 122spm at the 2.2 drop,
 *   125 at engage (was 80 slow-mo bounding), 129 class-B jog
 *   3.0, 134 fragile 3.6, 142 sprint (exact, skate ~0).
 *   Contact is ~12% of cycle/foot, so demand
 *   .084*|5.55-v/r| peaks .206m at 2.2, inside the cap; the
 *   plant latch (ankle z -.14..0 at contact, FK probe) holds
 *   the foot while the cycle turns at jog cadence. Arm swing
 *   frequency follows cadence on both sides, so arms stop
 *   racing in fast walk and slow-mo pumping at engage.
 *  Raw skate is plant-lock-absorbed, not free: skatePct still
 *  reports it honestly (run engage ~56% raw). Reverse run
 *  (knock-back) stays exact linear, no boost. */
export function gaitRate(gait: HeroGait, rateSpeed: number,
                         dlgStage: boolean): number {
  const v = dlgStage ? DLG_STAGE_SPEED : rateSpeed;
  if (gait === 'Run_Loop') {
    const boost = v > 0 ? .131 * Math.max(0, 4.6 - v) : 0;
    return clamp(v / RUN_AUTHORED + boost, GAIT_RATE_MIN, GAIT_RATE_MAX);
  }
  const x = Math.abs(v) / WALK_AUTHORED;
  let mag = x >= 1 ? x / (1 + .24 * (x - 1))
    : Math.min(Math.pow(x, .55), (Math.abs(v) + .12) / WALK_AUTHORED);
  // Drive57 w01 brisk-walk cadence bump. The Drive53 soft-cap
  // solved the engage cliff by holding cadence down everywhere
  // above authored, so the DEFAULT walk (1.6 m/s cap, first
  // minute of play) read as a slow lope: 100spm with .96m steps
  // (human brisk 1.6 m/s is ~110-118spm, ~.82-.87m steps; the
  // clip's authored 92spm/.93m at 1.43 is already long-strided).
  // A Gaussian rate bump centred 1.85 m/s (sigma .32, peak +.16
  // rate = +15spm), smoothstepped in over 1.43-1.68 so authored
  // speed stays exact, lifts the brisk band and decays back to
  // the soft-cap curve by the 2.6 engage — the 140->125spm
  // bridge and 122->130 drop stays inside the 8% test (bump at
  // 2.6 is +.001 rate). Result: cap 100->107spm step .96->.90m,
  // 1.8 m/s 109->124spm step .99->.87m, 2.0 118->130spm.
  // Plant-lock budget IMPROVES mid-band (faster clip sole is
  // closer to ground speed there): correction demand
  // .806*|1.43-v/r| holds .072@1.8, falls .110->.005@2.0,
  // .149->.104@2.2, cap .033->.035 — all far under the .22 cap,
  // raw skate at cap 2.8->3.1% absorbed by the plant latch.
  // Arm-swing frequency follows cadence, so arms stop slow-
  // pumping at the walk cap too. Monotonic in v (tested 0..4).
  if (x > 1) {
    const av = Math.abs(v);
    const t = clamp((av - WALK_AUTHORED) / .25, 0, 1);
    mag += .16 * t * t * (3 - 2 * t) *
      Math.exp(-(((av - 1.85) / .32) ** 2));
  }
  return clamp(Math.sign(v) * mag, GAIT_RATE_MIN, GAIT_RATE_MAX);
}

/** Drive43 w01 hero arm equalisation law (drive42b walk flaw 3):
 *  baked Walk hand sweep is lopsided L .30m / R .44m pp. Phase-free
 *  by construction: assets.ts measures each hand's fore-aft offset
 *  from the hips in group space (pure clip pose, offsets undone
 *  before the mixer) and this returns the upperarm Y offset that
 *  amplifies the left swing and slightly damps the right, so no
 *  clip-phase constant can be wrong. Signs FK-verified Drive44 w03
 *  on the shipped GLB (premultiply probe): LeftArm Y+ moves the
 *  left hand BACK 41mm per .10 rad, RightArm Y+ moves the right
 *  hand FORWARD 31mm per .10, so a forward hand (z>0) takes a
 *  negative Y offset on both sides here (left boost, right damp).
 *  Drive44 w03 gains retuned .60/.10 -> .38/.28: the new thorax
 *  counter-yaw below carries both hands fore-aft with the
 *  shoulders (~+45mm pp sweep each), so the old gains would
 *  overshoot to ~.44/.46m. Predicted at walk cap: L ~.40m,
 *  R ~.42m pp (FK-simulated in personAnim.test.ts). Pace ramp:
 *  gaitPace (Drive51 w02, full by rate .55). s is the normalised hand
 *  differential (phase signal for counter-yaw).
 *  Drive53 w01 slow-shuffle arm damp: clip sweep amplitude is
 *  rate-invariant, so at 0.5 m/s the arms swung the full
 *  .36/.44m in slow motion (40spm) — the shuffle tell. A
 *  common-mode Y offset driven by the centred differential
 *  c=(zL-zR)/2 damps BOTH hands (Y+ moves left hand back and
 *  right hand forward, FK signs above), gain fading to zero
 *  by rate 1.05 (walk cap untouched) and pace-gated so the
 *  start/stop crossfade keeps the old behaviour. FK-sim at
 *  0.5 m/s: sweep .36/.44 -> ~.30/.37m, ratio stays ~.80. */
export function heroArmBoost(zL: number, zR: number, rate: number):
    { l: number; r: number; s: number } {
  const pace = gaitPace(rate);
  const damp = .70 * clamp((1.05 - Math.abs(rate)) / .70, 0, 1) * pace;
  const c = clamp((zL - zR) / 2, -.30, .30);
  return { l: -.38 * zL * pace + damp * c,
    r: -.28 * zR * pace + damp * c,
    s: clamp((zL - zR) / .37, -1, 1) * pace };
}

/** Drive56 w05 walk arm-width equalisation. FK probe of shipped
 *  hero.glb Walk_Loop (140-frame cycle mean, composed with
 *  heroArmBoost + counter-yaw at walk-cap rate): shoulders are
 *  symmetric (x +-0.180m from hips centreline) but hands are
 *  not — left hand mean x +0.398m, right -0.322m, a 76mm
 *  lateral gap: left arm winged out, right tucked, visible
 *  from the chase camera every step. (Same 70mm gap in Idle
 *  and Run means; walk-only here, idle armOut / run Z law own
 *  those poses.) Upperarm X is the abduction axis (FK probe:
 *  LeftArm X+ moves left hand out +44mm per .10 rad, RightArm
 *  X+ moves right hand out -44mm per .10, fore-aft ~0), so a
 *  constant X offset pair adducts the left arm and abducts
 *  the right: -.055/+.035 rad at full pace. Composed FK-sim:
 *  hand x means .398/-.322 -> .374/-.338 (gap 76 -> 36mm,
 *  residual kept — satchel-side clearance, not mirror-cloned),
 *  hand height mean gap 29 -> 14mm, fore-aft sweep unchanged
 *  (.380/.432 -> .381/.436m). Pace ramp is gaitPace (full by
 *  rate .55, reverse-safe: width asymmetry is pose, not
 *  direction); caller gates with the same w as heroArmBoost
 *  (carrying/seated excluded). */
export function heroArmWidth(rate: number): { l: number; r: number } {
  const pace = gaitPace(rate);
  return { l: -.055 * pace, r: .035 * pace };
}

/** Drive49 w04 run arm equalisation. heroArmBoost above is
 *  Walk-only in assets.ts, so Run kept the baked asymmetry:
 *  composed FK (counter-yaw/roll/stance, rate .83 sprint) hand
 *  fore-aft sweep L .390m / R .548m pp, ratio .71 (.69 at the
 *  2.6 m/s engage, rate .47) — right arm pumps 158mm farther
 *  than the left every stride, a one-sided sprint. The walk
 *  Y-axis law cannot fix it: run elbows are bent ~100deg and
 *  LeftArm Y moves the hand only 26mm per .10 rad fore-aft
 *  (FK probe; walk gains .38/.28 lift ratio only .71 -> .75).
 *  Upperarm Z is the run swing axis (L -28mm / R +20mm hand Z
 *  per +.10 rad), so this returns Z offsets driven by the
 *  centred hand differential c=(zL-zR)/2 (hands are anti-phase
 *  corr -1.00, so c is each hand's offset from the pair mean —
 *  no constant twist, no clip-phase constant, reverse-safe).
 *  Signs: left hand forward (c>0) takes Z- (hand farther
 *  forward, amplify), right hand back in that phase takes Z+
 *  (hand farther back, damp its larger sweep). Gains .60/.60
 *  with the shared gaitPace ramp (Drive51 w02: sprint rate
 *  .83 = pace 1, engage .47 = pace .80; FK re-probed in
 *  personAnim.test.ts). c clamped +-0.30m bounds the offset. */
export function heroRunArmBoost(zL: number, zR: number, rate: number):
    { l: number; r: number } {
  const pace = gaitPace(rate);
  const c = clamp((zL - zR) / 2, -.30, .30);
  return { l: -.60 * c * pace, r: .60 * c * pace };
}

/** Drive44 w03 thorax counter-rotation. FK audit of shipped
 *  Walk_Loop: pelvis yaw +-7.0deg but shoulder-line yaw only
 *  1.1deg pp (corr with pelvis ~0) — square frozen shoulders
 *  while the arms swing, the classic mannequin tell from the
 *  chase camera. Human walk: thorax counter-rotates against the
 *  pelvis +-3-4deg at 1.6 m/s, more running. Drive43's attempt
 *  (Hips -.03s + Spine2 +.02s) netted only ~+-0.55deg at the
 *  shoulders and the Spine2 sign rotated WITH the pelvis
 *  (FK-verified: Spine2 Y+ turns the left shoulder BACK,
 *  -3.4deg per .06 rad; s>0 = left hand/foot forward phase =
 *  left hip back, so the left shoulder must come FORWARD =
 *  negative Y). This law: total thorax yaw -0.056*s rad walk
 *  (+-3.2deg, shoulder pp ~6.5deg with the clip's 1.1), -0.085*s
 *  run, split Spine/Spine1/Spine2 .22/.33/.45 (upper thorax
 *  leads), neck counter-yaws +half so the head stays facing
 *  travel instead of swinging with the shoulders. Phase from
 *  the measured hand differential (corr -1.00 with pelvis yaw),
 *  no clip-phase constant. Run hand differential is wider
 *  (sweep L .34/R .51) so its normaliser is .46, not .37, or s
 *  saturates and the yaw waveform flat-tops. */
export function counterYawPhase(zL: number, zR: number, rate: number,
                                run: boolean): number {
  const pace = gaitPace(rate);
  return clamp((zL - zR) / (run ? .46 : .37), -1, 1) * pace;
}

export function heroCounterYaw(zL: number, zR: number, rate: number,
                               run: boolean, sFollow?: number):
    { hips: number; spine: number; spine1: number; spine2: number;
      neck: number } {
  // Drive45 w03 follow-through: caller may pass a time-smoothed
  // phase (assets.ts cyS, tau 45ms) so hips/shoulders trail the
  // hand differential through the cycle instead of snapping with
  // it. Hips component (+.018s walk / +.026s run, ~1-1.5deg):
  // same sign as the clip pelvis yaw (Y+ = left hip back = s>0
  // phase), opposite the thorax — the visible hips-vs-shoulders
  // counter-yaw pair. Ground foot IK runs after and re-plants the
  // stance foot, so the hips yaw cannot skate it.
  const s = sFollow !== undefined ? clamp(sFollow, -1, 1)
    : counterYawPhase(zL, zR, rate, run);
  // Thorax total grows by the hips amount so NET shoulder yaw
  // (hips+thorax, what the chase camera sees) stays at the
  // Drive44 -.056s/-.085s; FK sim showed hips alone cut shoulder
  // pp 6.6 -> 4.6deg. Separation hips-vs-shoulders is what grows.
  const total = -(run ? .111 : .074) * s;
  return { hips: (run ? .026 : .018) * s, spine: total * .22,
    spine1: total * .33, spine2: total * .45, neck: -total * .5 };
}

/** Drive46 w04 thorax/head counter-roll (frontal-plane twin of
 *  the Drive44 counter-yaw flaw). FK probe of shipped hero.glb
 *  Walk_Loop: pelvis roll 8.0deg pp (human obliquity, correct)
 *  but shoulder-line roll 8.1deg pp at corr +0.994 with the
 *  pelvis and head roll 8.1deg pp corr +0.994 — torso and head
 *  seesaw as one rigid plank over the hips, head tilting ±4deg
 *  every step. Run_Loop worse: pelvis 10.0 / shoulders 10.6 /
 *  head 11.0deg pp, corr +.96. Human walk: thorax roll is
 *  roughly half the pelvis amplitude and the head is stabilised
 *  near level (~2-3deg pp). Phase-free by construction, like
 *  heroArmBoost: caller measures the clip's own pelvis roll
 *  (atan2 of UpLeg height diff, group space; + = left hip high)
 *  from the pure clip pose and this returns Z offsets opposing
 *  55% of it through the spine (split .30/.35/.35, upper thorax
 *  leads) plus a further 18% at the neck for head stabilisation.
 *  Trunk Z+ rolls the top toward -X (left side rises, FK-probed
 *  assets.ts), so counter offsets are negative multiples of the
 *  measured roll. Predicted composed: walk shoulders ~3.7deg pp,
 *  head ~2.3deg pp; run ~4.6 / ~3.7 (FK-simulated in
 *  personAnim.test.ts). Full cancellation was rejected: a
 *  perfectly level shoulder line over a rocking pelvis reads
 *  robotic; the residual keeps the weight transfer visible.
 *  Pace ramp is gaitPace (Drive51 w02); idle contrapposto
 *  already counter-rolls and is a separate layer. Input clamped
 *  ±.12 rad so a staging pose can never side-bend the spine. */
export function heroCounterRoll(hipRoll: number, rate: number):
    { spine: number; spine1: number; spine2: number; neck: number } {
  const pace = gaitPace(rate);
  const total = -.55 * clamp(hipRoll, -.12, .12) * pace;
  return { spine: total * .30, spine1: total * .35,
    spine2: total * .35, neck: total * (.18 / .55) };
}

/** Drive47 w04 stance-width narrowing. FK probe of shipped
 *  hero.glb Walk_Loop: stance ankles sit ±191mm from the hips
 *  centreline (383mm step width; hip joints only ±90mm apart) —
 *  a wide waddle, roughly 3-4x human step width (~80-120mm) and
 *  still 2x a kurta/pajama allowance. Run_Loop is wider: 415mm.
 *  Drive46 left this fearing swing-leg crossover + plant-IK
 *  fight; neither holds at this amplitude: ground foot IK
 *  measures the ankle AFTER heroLife offsets, so the plant
 *  latch itself moves inboard (no fight — the IK re-solves the
 *  knee to the narrower plant, pole still knee-forward, and
 *  restores foot world orientation so the sole stays flat).
 *  Mirrored thigh adduction (LeftUpLeg Z- / RightUpLeg Z+,
 *  FK-probed; same-sign Z shifts both legs sideways) of .06 rad
 *  walk brings stance width 383 -> 292mm, swing ankle never
 *  closer than 49mm to the midline, min knee separation
 *  153mm, feet-pass separation ~196mm — no crossover. Run
 *  .05 rad: 415 -> ~341mm (running step width is narrower than
 *  walking in humans; kept conservative for the flight phase).
 *  Pace ramp is gaitPace for walk (Drive51 w02, reverse-safe);
 *  run is a flat .05 so the
 *  walk->run engage (rate 1.82 -> .47) steps only .01 rad
 *  (~7mm/ankle, inside the gait crossfade) instead of
 *  re-widening. Caller gates with the same w as counter-yaw/
 *  roll: carrying (wide load stance) and seated excluded,
 *  idle planted-feet layer untouched, walkfix clips intact. */
export function heroStanceNarrow(rate: number, run: boolean):
    { l: number; r: number } {
  const pace = gaitPace(rate);
  const m = run ? .05 : .06 * pace;
  return { l: -m, r: m };
}

/** Drive43 w01 spine lean law (drive42b walk flaw 5): main.ts
 *  already tilts the whole group (cruise .012 walk / .045 run +
 *  accel), so this is only the missing spine component, kept
 *  small to avoid double-lean. Drive57 w01, matched to the
 *  brisk cadence bump above: total lean at the walk cap was
 *  .031 spine + .012 group = 2.5deg — upright stroll posture
 *  at a brisk 1.6 m/s (human brisk lean ~3-5deg, sprint cruise
 *  ~6-8deg). Walk .020 + .014*speed (cap .045; .042 at cap,
 *  total ~3.1deg), run .025 + .009*speed (cap .065; total
 *  ~6.3deg at sprint). Engage step walk->run lean stays
 *  ~.016 rad inside the .38s crossfade. Slight back-lean in
 *  reverse unchanged. Radians, + = top forward; assets splits
 *  it over Spine/Spine1/Spine2 with a neck counter. */
export function heroLean(speed: number, run: boolean): number {
  if (speed < 0) return -.01 * Math.min(1, -speed);
  return run ? Math.min(.065, .025 + .009 * speed)
    : Math.min(.045, .020 + .014 * speed);
}

/** Whole-body lift (m) cancelling clip sole burial (FK header):
 *  idle -13..-6mm -> +10 leaves -3..+4; walk stance -34mm -> +20
 *  leaves -14 (was -22 at +12; more would hover at double support);
 *  run stance -12mm -> +10 leaves -2. Residual walk burial is a
 *  clip/foot-IK defect, not liftable without hovering. */
export function liftFor(gait: HeroGait): number {
  return gait === 'Walk_Loop' ? .020 : .010;
}

/** Terrain Y under the stance, not just the centre point: on a
 *  convex breaker/bund crest the centre sample sits above both
 *  feet (hover), in a concave furrow below them (burial). Blend
 *  toward the fore/back (±0.28m) mean, clamped so a step edge or
 *  bank cannot lurch the body. Step support (footOff) is added by
 *  the caller and is unaffected. */
export function stanceGroundY(centre: number, fore: number,
                              back: number): number {
  const d = (fore + back) / 2 - centre;
  return centre + clamp(d, -.03, .02) * .7;
}

/** Ground distance between footfalls at the clip's own cadence, for
 *  footstep audio / carry-phase sync. Drive43 w01: stride is now
 *  speed-dependent under the slow-stride law (Walk step .75m at
 *  0.5 m/s; Run 1.25m at engage -> 1.94m sprint). Pass the
 *  ground speed; omitted = authored stride. Walk step lengthens
 *  past authored in the bridge band (.96m at cap -> 1.12m at the
 *  2.6 engage: fast-walk stride, cadence soft-capped). */
export function footstepStride(gait: HeroGait, speed?: number): number {
  // Drive53 w01: run stride is cadence-derived now (1.25m at the
  // 2.6 engage, 1.94 at sprint) so footstep audio / carry phase
  // track the bridged cadence, not the clip's authored step.
  if (gait === 'Run_Loop') {
    if (speed === undefined || Math.abs(speed) < .05) return 1.94;
    const cad = cadenceSpm(gait, gaitRate(gait, speed, false));
    return cad > 0 ? Math.abs(speed) / (cad / 60) : 1.94;
  }
  if (speed === undefined || Math.abs(speed) < .05) return .93;
  const cad = cadenceSpm(gait, gaitRate(gait, speed, false));
  return cad > 0 ? Math.abs(speed) / (cad / 60) : .93;
}

/** Foot skate % at a ground speed: |clip sole speed - ground| /
 *  ground, using TRUE sole velocities. Exposed for __b5foot/QA so
 *  the compromise above stays measured, not asserted. */
/** Cadence at a clip rate (spm): Walk 92spm / Run 171spm at rate 1
 *  (WP0 FK). Exposed so the walk->run cadence bridge (Drive53
 *  w01: 140 -> 125spm at the 2.6 engage, was 167 -> 80) is
 *  measured in __b5foot, not asserted away. */
export function cadenceSpm(gait: HeroGait, rate: number): number {
  const base = gait === 'Run_Loop' ? 171 : gait === 'Walk_Loop' ? 92 : 0;
  return Math.abs(base * rate);
}

/** True when the rate clamp, not stride-match, sets the clip rate:
 *  skate is guaranteed and must be visible, never silent (WP1). */
export function rateClampHit(gait: HeroGait, rateSpeed: number): boolean {
  if (gait === 'Idle_Loop') return false;
  // Drive53 w01: the bridge law is sublinear/boosted, so the
  // clamp binds only where gaitRate itself saturates (walk
  // ~4.6 m/s bail, reverse -1.3), not at raw stride-match.
  const r = gaitRate(gait, rateSpeed, false);
  return r >= GAIT_RATE_MAX - 1e-9 || r <= GAIT_RATE_MIN + 1e-9;
}

export function skatePct(gait: HeroGait, groundSpeed: number): number {
  if (groundSpeed <= .1 || gait === 'Idle_Loop') return 0;
  const sole = gait === 'Run_Loop' ? RUN_SOLE_SPEED : WALK_SOLE_SPEED;
  const rate = gaitRate(gait, groundSpeed, false);
  return Math.abs(rate * sole - groundSpeed) / groundSpeed * 100;
}

// ---- Drive37 W02: idle / run / turn laws (pure, tested) ----
// Measured defects these replace (Drive36 arithmetic, REPORT.md):
// turn-in-place spun 170deg per shuffle step, yaw release overshot
// 16.5deg, sprint turn pulled 0.89g with 3deg bank, stop was a
// 9 m/s2 freeze (0.14m from walk), seated breath was fixed
// half-depth against an 8mm tractor reach margin.

/** Yaw-rate cap (rad/s) by ground speed: shuffle-turn at rest,
 *  freest at walk, wide honest arc at sprint (R=3.4m, 0.63g at
 *  4.6 m/s; was 1.9 rad/s = R2.4m, 0.89g). Drive44 w03: rest cap
 *  1.9 -> 1.55 (with shuffleSpeed .62 -> .72, turn-in-place drops
 *  ~88 -> ~67deg/step; human stepping turn is 30-45deg/step, the
 *  rest is clip limit). Walk/sprint caps unchanged, so only the
 *  standing pivot slows (-18%, Ratin-gated feel call). */
export function turnCap(speed: number): number {
  const s = Math.abs(speed);
  if (s <= 1.6) return 1.55 + .65 * (s / 1.6);
  if (s >= 4.6) return 1.35;
  return 2.2 - .85 * ((s - 1.6) / 3);
}

/** Yaw angular-accel cap: ease in (7 rad/s2), stop hard
 *  (16 rad/s2) so key release overshoot is ~6deg, not 16.5deg.
 *  Direction reversal counts as stopping. */
export function yawAccelCap(current: number, want: number): number {
  const speeding = Math.abs(want) > Math.abs(current) &&
    Math.sign(want) === Math.sign(current || want);
  return speeding ? 7 : 16;
}

/** Shuffle equivalent speed for turn-in-place gait rate. Factor
 *  .72 (Drive37 .62, originally .32): at the Drive44 1.55 rad/s
 *  rest cap the Walk clip steps ~80spm and the body rotates
 *  ~67deg/step (was ~88 at 1.9/.62, 170deg/step at 2.4 rad/s,
 *  49spm — spin-on-heel). Still a clip limit: no shuffle clip
 *  exists, this cuts the pivot, not eliminates it. */
export function shuffleSpeed(yawRate: number): number {
  return Math.min(1.25, Math.abs(yawRate) * .72);
}

/** Bank/lean into a turn (rad, sign as before: -yaw). Scales
 *  with yaw*speed (lateral accel), capped 0.16; small lean even
 *  shuffling in place. Sprint turn: 7.8deg (was 3.0deg). */
export function bankFor(yawRate: number, speed: number): number {
  const eff = Math.max(Math.min(Math.abs(speed), 4.6),
    .6 * Math.min(1, Math.abs(yawRate) / 1.55));
  return clamp(-yawRate * eff * .022, -.16, .16);
}

/** Foot accel/decel cap (m/s2) toward target speed. Start
 *  5.5 (walk in .29s, sprint in .84s), slow-to-nonzero 7,
 *  stop 6 from walk (0.21m, .27s — a final plant, was 0.14m
 *  freeze at 9) and 7.5 from sprint (1.41m, .61s). Heavy
 *  parcel stays laboured. Sign change = brake first (7). */
export function footAccelCap(speed: number, target: number,
                             heavy: boolean): number {
  const speeding = Math.abs(target) > Math.abs(speed) &&
    Math.sign(target) === Math.sign(speed || target);
  if (heavy) return speeding ? 3.2 : 5;
  if (speeding) return 5.5;
  if (target === 0) return Math.abs(speed) <= 2 ? 6 : 7.5;
  return 7;
}

/** Seated breath scale from IK reach headroom (m): full breath
 *  with >=30mm spare, floor 0.15 at/inside the clamp so breath
 *  never fully dies but cannot eat the last millimetres and
 *  detach the far hand (tractor lock headroom ~8mm -> 0.27). */
export function breathScaleFor(headroom: number): number {
  return clamp(headroom / .03, .15, 1);
}

/** Clip cadence (steps/min) at a ground speed: Walk_Loop 1.30s
 *  / Run_Loop 0.70s, 2 steps per loop, rate from gaitRate.
 *  Drive53 w01 bridge: 140spm Walk -> 125spm Run at the 2.6
 *  engage (was 167 -> 80). A jog clip would still be better;
 *  the Walk<->Run crossfade (assets.ts) softens the residual. */
// W02: at-speed variant (W01 cadenceSpm takes clip rate)
export function cadenceSpmAtSpeed(gait: HeroGait, groundSpeed: number): number {
  if (gait === 'Idle_Loop') return 0;
  const loop = gait === 'Run_Loop' ? .70 : 1.30;
  return 120 / loop * Math.abs(gaitRate(gait, groundSpeed, false));
}

/** Body rotation per shuffle step (deg) while turning in place.
 *  Probe metric for the spin-on-heel defect; <90 at rest cap. */
export function turnStepDeg(yawRate: number): number {
  const spm = cadenceSpmAtSpeed('Walk_Loop', shuffleSpeed(yawRate));
  return spm ? Math.abs(yawRate) * 180 / Math.PI / (spm / 60) : 0;
}
