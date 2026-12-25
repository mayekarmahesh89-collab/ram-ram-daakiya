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
import { jumpPhase } from './jumpLaw.ts'; // Drive86 jump single source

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
/** Drive65 laneE: gait-life weights by body region. The old
 *  single weight (1-idleW)*lifeAmp*(1-carryWeight) in
 *  assets.ts gated EVERY walk/run law off while carrying —
 *  flight warp, stance narrowing, pelvis damping, swing
 *  dorsiflexion, knee drive — because carry IK owns the ARMS.
 *  Carrying is the core loop, so the delivery run kept the
 *  raw clip: 82% airborne at every speed, cadence 129spm /
 *  stride 2.14m at the 4.6 normal-carry cap (warped law:
 *  178spm / 1.55m / 68.7% airborne; fragile 3.6: 110spm /
 *  1.97m vs 167 / 1.30 / 62.8%), 383mm duck stance and 70mm
 *  pelvis sway at heavy walk. Drive64's speed-dependent
 *  warp made it worse: base rate now divides by the warp
 *  average, so unwarped carrying cadence fell further.
 *  Split: leg/pelvis/warp full while carrying (legs are
 *  free; ground IK re-plants after, carry IK re-solves arms
 *  to the grips after heroLife), arm laws off (carry IK),
 *  thorax counter-yaw/roll at 40% (a load stabilises the
 *  trunk; full counter-rotation would swing the grip frame
 *  the carry pose authored), spine lean off (carryPose
 *  leanPitch owns it — heroLean would cancel its load
 *  back-lean). Seated/idle still gate everything via
 *  lifeAmp/idleW, unchanged. */
export function heroGaitWeights(idleW: number, lifeAmp: number,
                                carryWeight: number):
    { leg: number; arm: number; trunk: number; lean: number } {
  const base = clamp(1 - idleW, 0, 1) * clamp(lifeAmp, 0, 1);
  const carry = clamp(carryWeight, 0, 1);
  return { leg: base, arm: base * (1 - carry),
    trunk: base * (1 - .6 * carry), lean: base }; // Drive125 (#2): clip-hunch correction stays full while carrying; carryPose leanPitch additive after
}

export function gaitPace(rate: number): number {
  return clamp((Math.abs(rate) - .15) / .40, 0, 1);
}

/** Gait hysteresis. Drive43 w01: Run engages at 2.6, drops at
 *  2.2 (was 3.0/2.5); class-B jog cap 3.0 / fragile cap 3.6 sit
 *  stably inside Run instead of straddling the engage point.
 *  Drive53 w01 cadence bridge (gaitRate) makes the switch read
 *  140 -> 125spm engage / 122 -> 126spm drop, so the thresholds
 *  no longer carry the cliff. Gate on Ratin's Chrome drive.
 *  Idle<->Walk unchanged.
 *  Drive58 w06: engage 2.6 -> 2.35, drop 2.2 -> 2.0. Ratin:
 *  "run is fast walk" — at the old engage the Walk clip was
 *  already at 140spm fast-walk before Run ever showed, and the
 *  sprint burst spent its first ~0.5s in that frantic walk.
 *  Bridge at 2.35 reads 132 -> 123spm (7% step, was 11% at
 *  2.6), drop at 2.0 reads 120 -> 130spm; class-B 3.0 /
 *  fragile 3.6 still sit stably inside Run, walk cap 1.6
 *  still 0.75 m/s clear of the engage (no threshold flicker
 *  at cruise). */
export function gaitFor(current: HeroGait, effSpeed: number,
                        vmag: number, dlgStage: boolean): HeroGait {
  // Drive37 W01: effSpeed is actual displacement now, so legs can
  // start at .22 (was .35: body glided ~2cm before first step) and
  // settle at .14 without threshold flicker.
  if (current === 'Idle_Loop')
    return effSpeed > .22 ? 'Walk_Loop' : 'Idle_Loop';
  if (current === 'Walk_Loop') {
    if (vmag > 2.35) return 'Run_Loop';
    if (effSpeed < .14 && !dlgStage) return 'Idle_Loop';
    return 'Walk_Loop';
  }
  return vmag < 2.0 ? 'Walk_Loop' : 'Run_Loop';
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
    // Drive93 lane-run (supersedes Drive63/64/67/68 warp
    // sizing; history in git): base rate set by cadence
    // target alone, warp (runWarpAtSpeed) carries the
    // flight/contact retime. Drive94 law cadence 176 engage
    // -> 209 sprint, FK 180/195/210, stride .78 -> 1.43m.
    // Reverse run (knock-back) stays exact linear, no warp
    // floor: assets.ts only warps gaitRate > 0.
    if (v <= 0) return clamp(v / RUN_AUTHORED,
      GAIT_RATE_MIN, GAIT_RATE_MAX);
    const cad = clamp(176 + 12.5 * (v - 2.35), 168, 209);
    return clamp(cad / (171 * runWarpAtSpeed(v).avg),
      GAIT_RATE_MIN, .83);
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
    // Drive60 w01: bump .16/.32 -> .20/.45, centre 1.80: walk
    // cap cadence 107 -> ~112spm, step .90 -> .86m (human brisk
    // ~115spm/.83m); wider sigma keeps rate monotonic 0..4
    // (a narrow tall bump made 1.8 m/s step faster than 2.0).
    mag += .20 * t * t * (3 - 2 * t) *
      Math.exp(-(((av - 1.80) / .45) ** 2));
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
  // Drive96: damp .70 -> .85 with the L gain above, or the
  // slow-shuffle damp no longer net-damps the left hand.
  const damp = .85 * clamp((1.05 - Math.abs(rate)) / .70, 0, 1) * pace;
  const c = clamp((zL - zR) / 2, -.30, .30);
  // Drive58 w06 gains .38/.28 -> .48/.20: composed sweep was
  // L ~.40 / R ~.42m at the brisk cap — equalised but still a
  // stroll's arm swing at 107spm. Amplifying L harder and
  // damping R less lifts both toward .43/.46m (personAnim FK)
  // without the ratio overshooting past 1.
  // Drive67 lane02 gains .48/.20 -> .56/.16: FK hand sweep at
  // walk cap was L .407 / R .455m (ratio .89); drive L harder,
  // damp R less, both toward ~.44/.47 (personAnim FK).
  // Drive96 gains -.56/-.16 -> -1.55/-.04: trunk straightening
  // (heroLean) cut composed walk sweep .42/.46 -> .40/.44m
  // (personAnim rate-1.12 probe .34/.40, below its .36 pin);
  // drive L harder / damp R less to restore it upright.
  return { l: -1.55 * zL * pace + damp * c,
    r: -.04 * zR * pace + damp * c,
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
export function heroArmWidth(rate: number, run = false):
    { l: number; r: number } {
  const pace = gaitPace(rate);
  // Drive60 w01 winged-arm fix. Drive56 equalised the hands
  // RELATIVE to each other (L -.055 / R +.035) but both stayed
  // winged out in absolute terms: live FK hand x means
  // +.376/-.338m vs shoulders +-.180, elbows +-.28 — arms angled
  // ~25deg out, half the duck silhouette from the chase camera.
  // Common-mode adduction on top of the same relative
  // correction: L -.26 / R -.17 (R X- adducts, FK sign above;
  // the old +.035 was abducting the right arm further).
  // Predicted hand x ~+.30/-.27, elbows ~.22, still clear of
  // thigh (x ~.09) and satchel. Run takes 85% (pump clearance).
  const k = (run ? .85 : 1) * pace;
  return { l: -.26 * k, r: -.17 * k };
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
  // Drive58 w06 gains .60/.60 -> .85/.35: equalisation alone
  // left the sprint arm pump at L ~.44 / R ~.50m — a jog's
  // swing, one reason Run read as fast walk. Driving L harder
  // and damping R less pumps BOTH arms (FK personAnim: sweeps
  // up, ratio stays >=.82) instead of meeting in the middle.
  // Drive60 w01 gains -.85/.35 -> -1.05/.45: pump L .50/R .55
  // was only ~25% over walk sweep; run hands must travel
  // cheek-to-hip. Ratio guard in personAnim Drive60 block.
  // Drive63 lane13 gains -1.05/.45 -> -1.15/.42: with the
  // flight warp now carrying cadence, arm pump amplitude is
  // the remaining fast-walk tell; drive L harder, damp R
  // less. FK sweep/ratio re-probe owed in personAnim.
  // Drive67 lane02 gains -1.15/.42 -> -1.30/.30: FK run sweep
  // was L .548 / R .534m at both engage and sprint (pose is
  // rate-invariant); pump both toward ~.58/.56, ratio kept.
  // Drive94 gains -1.30/.30 -> -1.42/.26: cadence/stance now
  // sprint-like, arm pump was the remaining jog tell.
  // Drive96 gains -1.42/.26 -> -2.35/-.95 (R flips from damp to pump): straightening the
  // trunk (heroLean correction) rotated the shoulder pivot
  // back and cut composed sweep .57/.55 -> .46/.42m; drive L
  // harder / damp R less to restore cheek-to-hip pump at the
  // upright trunk (FK drive96Walk + personAnim Drive49).
  return { l: -2.35 * c * pace, r: -.95 * c * pace };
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
  // Drive60 w01: thorax total cut (walk .074 -> .048, run
  // .111 -> .070) because pelvis-yaw damping now rotates the
  // whole trunk with the hips; keeping the old total put
  // shoulder yaw at 12.5deg pp, MORE than the damped pelvis
  // (9.6) — over-rotation. Net shoulder ~7deg pp walk.
  const total = -(run ? .070 : .042) * s;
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
  // Drive60 w01: .55 -> .40 (neck .18 -> .12 via ratio below)
  // because pelvis roll itself is now damped 8.0 -> 6.4deg pp;
  // old gain over-stabilised shoulders to 2.2 / head 0.9deg pp.
  // Drive96: .40 -> .50 (neck .12 -> .16): straightening the
  // trunk (heroLean) re-coupled pelvis roll into the shoulder
  // line (composed shoulder roll 5.4deg pp / head 4.2, personAnim
  // Drive46 pins <=5 / <=4); stronger counter-roll restores
  // the Drive60 composed values at the upright trunk.
  const total = -.50 * clamp(hipRoll, -.12, .12) * pace;
  return { spine: total * .30, spine1: total * .35,
    spine2: total * .35, neck: total * (.16 / .50) };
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
export function heroStanceNarrow(rate: number, run: boolean,
                                 ankleH = .13):
    { l: number; r: number } {
  const pace = gaitPace(rate);
  // Drive60 w01 phase-dependent ankle separation. Uniform
  // adduction (walk .06 / run .05) left live stance width
  // 209mm walk / 344mm run (halfW 106/172mm; human step width
  // ~80-120mm walk, narrower running) because raising it
  // uniformly drove the SWING ankle across the midline
  // (ankMin already 3mm walk). Split by phase, measured from
  // ankle height: stance leg adducts hard (walk .095 / run
  // .135 rad, plant latch moves inboard with it), swing leg
  // adducts LESS than before (walk .03 / run .045) so passing
  // clearance grows instead of shrinking. Run pace: flat-ish
  // (engage rate now .80, pace 1; keep .85 floor so the
  // walk->run crossfade never re-widens).
  // Own gate, no high fade-out: heroSwingGate fades above
  // .45m for dorsiflexion, but a folded run-recovery leg must
  // stay swing-narrow, not re-adduct at stance strength.
  const swing = smooth(ankleH, .17, .23);
  const stanceM = run ? .145 : .105;
  const swingM = run ? .045 : .030;
  const m = (stanceM + (swingM - stanceM) * swing) *
    (run ? Math.max(.85, pace) : pace);
  return { l: -m, r: m };
}

// ---- Drive58 w06 duck-walk laws ----
// Ratin: "legs sideways like duck, run is fast walk." FK audit
// of shipped hero.glb (160-frame cycle, group space): stance
// foot splay is NOT the defect (progression ~+8deg composed,
// human) — the SWING foot is. Walk swing toe pitch averages
// -77deg (toe pointed straight down, ballet point held through
// swing) so the toe vector yaws +53deg mean / 88deg p90
// outward: from the chase camera each swinging leg reads
// turned sideways. Run swing is the same point plus a heel-
// kick fold (toe back, splay ~120deg mean). Knee flexion in
// walk swing peaks 57deg and the thigh only reaches +27deg
// forward (run +45deg, a jog's knee drive). Three phase-free
// laws below, all measured from the pure clip pose in assets.ts
// (ankle height / toe pitch / ankle fore-aft vs hips, group
// space), composed FK-simulated in personAnim.test.ts:
//   walk swing splay 53 -> 12deg mean (p90 88 -> 16), stance
//   progression +7.9deg kept, stance half-width 142mm, no
//   midline crossover (ankle min 10mm own side), knee flexion
//   swing max 57 -> 65deg; run knee height max .548 -> .565m,
//   front-swing splay ~+2deg, stance +7.1deg.

const smooth = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Swing gate from ankle height above the group origin (m):
 *  stance ankle sits .12-.15 walk / .17-.23 run, swing .21-.32
 *  walk. Fades back out above .45m: in run recovery the shin
 *  is folded (ankle .42-.64, toe back is a natural heel kick)
 *  and the dorsiflexion axis inverts there (FK probe: Foot X-
 *  at recovery deepens toe pitch instead of lifting the toe). */
export function heroSwingGate(ankleH: number): number {
  return smooth(ankleH, .16, .24) * (1 - smooth(ankleH, .45, .60));
}

/** Swing-foot dorsiflexion: Foot X offset (rad, negative =
 *  toe up, FK-probed) cancelling the clip's pointed toe down
 *  to a human swing pitch (walk -37deg, run -49deg target;
 *  clip swing mean -77/-64deg). Proportional to the measured
 *  excess toe pitch, capped .62 rad, swing-gated so stance
 *  foot roll and toe-off push-off (ankle low, gate ~0) are
 *  untouched — the plant latch and sole IK see the same ankle
 *  XZ as before (foot rotation cannot skate the plant). */
export function heroFootDorsiflex(toePitch: number, ankleH: number,
                                  rate: number, run: boolean): number {
  const target = run ? -.85 : -.65;
  const excess = clamp(target - toePitch, 0, .62);
  return -excess * heroSwingGate(ankleH) * gaitPace(rate);
}

/** Hip yaw magnitude (rad) tracking the leg forward: caller
 *  applies +mag to LeftUpLeg Y, -mag to RightUpLeg Y (FK
 *  probe: LeftUpLeg Y+ swings the trailing leg inboard under
 *  the body — knee offset +33 -> -8mm at .30 rad — and toes
 *  the stance foot out ~+3deg at .05 rad, human progression).
 *  Base .05 walk / .04 run plus a swing component so the
 *  swinging knee tracks forward instead of winging out, then
 *  plants at stance width as the gate closes. Sized so the
 *  swing ankle never crosses the midline (FK min 10mm). */
export function heroHipYaw(ankleH: number, rate: number,
                           run: boolean): number {
  // Drive60 w01: base up (walk .05 -> .065, run .04 -> .07)
  // because pelvis-yaw damping + stance adduction took foot
  // progression to 3.6deg walk / 0.9deg run (pigeon-toed);
  // human progression is ~7-10deg.
  // Drive94: run base .07 -> .01 — stance retarget
  // plantarflexion shortened the toe XZ projection and
  // progression read 18.3deg toe-out (personAnim FK).
  const base = run ? .01 : .065;
  const swing = run ? .05 : .06;
  return (base + swing * heroSwingGate(ankleH)) * gaitPace(rate);
}

/** Knee drive: thigh X offset (negative = hip flexion, knee
 *  up/forward, FK-probed) + shin X offset (positive = knee
 *  flexion) for the swing leg. Thigh drive gates on the ankle
 *  travelling from behind the hips to just ahead (zrel =
 *  ankle fore-aft vs hips, m) while airborne, fading before
 *  foot strike so the plant point / stride length is the
 *  clip's own (no skate change); shin flex gates on the ankle
 *  still trailing, lifting the foot through early swing.
 *  Run thigh -.24 rad is the distinct-gait component the clip
 *  lacks (thigh forward max +45deg = jog); walk -.08 with
 *  shin +.14 takes swing knee flexion 57 -> 65deg. */
export function heroKneeDrive(ankleH: number, ankleZrel: number,
                              rate: number, run: boolean):
    { thigh: number; shin: number } {
  // Forward only: reverse plays the clip backwards, so the
  // position gates would drive the knee at the wrong phase.
  // (Dorsiflexion/hip-yaw are pose corrections, reverse-safe.)
  const pace = rate < 0 ? 0 : gaitPace(rate);
  const air = smooth(ankleH, .18, .26) * (1 - smooth(ankleH, .40, .55));
  const drive = air * smooth(ankleZrel, -.50, -.15) *
    (1 - smooth(ankleZrel, .20, .40));
  const trail = smooth(ankleH, .18, .26) *
    (1 - smooth(ankleZrel, -.05, .15));
  // Drive60 w01: run thigh -.24 -> -.34 (knee lift was only
  // +25mm over walk, kneeY .565 vs .540 — a jog shuffle, not a
  // run), shin .10 -> .16 heel recovery; walk -.08 -> -.10.
  // Drive63 lane13: run thigh -.34 -> -.38, matching the
  // higher cadence/lean; fade before strike unchanged, so
  // plant point and stride stay the clip's own.
  return { thigh: -(run ? .38 : .10) * drive * pace,
    shin: (run ? .16 : .14) * trail * pace };
}

/** Drive94 lane-run stance retarget (the retargeted run clip
 *  Drive93 said was the only way past the sprint flight
 *  ceiling, done procedurally): raw Run_Loop strikes only
 *  +.128m ahead of the hips and toe-off ends -.46m behind
 *  (composed FK, plant hip-reach release), ankle excursion
 *  ~.61m, so contact travel v*t_c caps t_c ~134ms at 5 m/s
 *  and both-air stays .55 vs human .30-.45. Human sprint
 *  excursion is ~.80m: strike ~+.20, toe-off ~-.58 with the
 *  ankle risen on a plantarflexed toe. Phase-free from the
 *  measured ankle fore-aft/height (assets.ts legMeas):
 *   thigh pitch amplifies ankle fore-aft (offset -k*zrel:
 *     forward leg reaches farther forward, trailing leg
 *     extends farther back), low-ankle gated so recovery
 *     heel-kick (ankle .42-.64) is untouched;
 *   shin flexion through stance (more trailing): folds the
 *     leg under the Drive94 sprint hips drop (heroBobDamp
 *     -45mm) so ankle/toe height holds while horizontal
 *     leg reach grows; sprint knee flexes into toe-off
 *     (~40deg human), and flexion rotates the ankle back;
 *   foot plantarflexion trailing (toe stays planted while
 *     the ankle rises = human push-off roll) + a smaller
 *     forefoot-strike pitch ahead, so toe contact — not
 *     just ankle travel — spans the longer excursion.
 *  Amplitude grows with speed: engage flight already .36
 *  (human jog) and needs only a third of the sprint
 *  extension; full at 5.0. Forward run only (rate>0 via
 *  gaitPace on rate; reverse knock-back untouched).
 *  FK before/after + slide/cadence asserted drive93Run. */
export function heroRunStance(ankleZrel: number, ankleH: number,
                              speed: number, rate: number):
    { thigh: number; shin: number; foot: number } {
  const pace = rate < 0 ? 0 : gaitPace(rate);
  const amp = (.30 + .70 * smooth(speed, 2.6, 5.0)) * pace;
  const low = 1 - smooth(ankleH, .26, .36);
  // Asymmetric: front-swing zrel reaches +.43 in the air —
  // amplifying that is overstride, not strike reach. Ahead
  // gain applies only to the descending low ankle near
  // strike (zrel cap .12); trailing gain is smaller because
  // thigh rotation lifts the ankle along its arc and the
  // shin/foot terms below carry push-off instead.
  const thigh = -amp * low * (ankleZrel >= 0
    ? .50 * Math.min(ankleZrel, .14)
    : .55 * Math.max(ankleZrel, -.44));
  // Shin: slight extension only while the ankle is ahead
  // (leg lengthening into strike); trailing, extension
  // rotates the ankle FORWARD (shin tilted back) and cancels
  // the thigh gain — measured pre-IK excursion shrank.
  // Sprint knee actually flexes into toe-off (~40deg), and
  // flexion rotates the ankle back, so trailing shin flexes.
  const shin = amp * (1 - smooth(ankleH, .22, .30)) *
    (.26 + .20 * smooth(-ankleZrel, .10, .35));
  const foot = amp * (.85 * smooth(-ankleZrel, .08, .35) * low
    + .22 * smooth(ankleZrel, .05, .25) *
      (1 - smooth(ankleH, .24, .34)));
  return { thigh, shin, foot };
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
// ---- Drive60 w01 duck-walk round 2 + jump/crouch laws ----
// Drive58 fixed swing toe splay; Ratin still reads duck. Live FK
// probe of the composed pose (probe in REPORT.md) found the
// remaining tells Drive58 never measured: pelvis lateral sway
// 70mm pp (human ~40), pelvis yaw 15.9deg pp walk / 20.4 run
// (human ~8-10), hands winged at x +-.36m, run stance 344mm
// wide, run cadence 123-154spm with 82% flight. Laws below are
// phase-free (measured from the pure clip pose in assets.ts).

/** Pelvis sway/yaw/roll damping. Caller measures group-space
 *  hips X deviation (m), pelvis yaw and roll (rad, UpLeg line)
 *  from the pure clip pose; returns Hips local X delta (m) and
 *  Y/Z offsets opposing a fraction of each. Walk sway 70mm pp
 *  -> ~36mm at k=.35 (the old +8mm toward-stance shift is
 *  removed in assets.ts: the clip already sways, adding more
 *  was double-counting). Pelvis yaw 15.9 -> ~9.5deg pp walk,
 *  20.4 -> ~13 run (counter-yaw hips component +.018s in
 *  heroCounterYaw stays: net separation hips-vs-shoulders is
 *  preserved because thorax total is unchanged). Roll 8.0 ->
 *  ~6.4deg pp (spine counter-roll already halves shoulders).
 *  Signs: Hips local X = character left = group X at heading 0
 *  (heroPelvisDelta contract); pelvis yaw measure atan2(zDiff,
 *  xDiff) is NEGATIVE when the left hip is back, and Hips Y+
 *  rotates left hip back, so damping is +k*yaw (FK-verified:
 *  -k grew yaw pp 15.9 -> 22.3deg, +k cuts it);
 *  Hips Z+ rolls top toward -X = left side up = roll + by
 *  atan2(yDiff,xDiff), damping -k*roll. FK-verified live in
 *  personAnim.test.ts Drive60 block (pp must fall, not grow). */
export function heroPelvisDamp(hipsX: number, yaw: number,
                               roll: number, rate: number,
                               run: boolean):
    { dx: number; yaw: number; roll: number } {
  const pace = gaitPace(rate);
  return {
    dx: -(run ? .25 : .35) * clamp(hipsX, -.06, .06) * pace,
    yaw: (run ? .35 : .40) * clamp(yaw, -.25, .25) * pace,
    roll: -.20 * clamp(roll, -.15, .15) * pace,
  };
}

/** Drive66 lane01 pelvis-bob speed scaling. Clip pose amplitude
 *  is rate-invariant, and bob was the one amplitude no law had
 *  scaled: composed FK probe (personMesh, 120Hz, 6s/case) read
 *  hips Y pp 40mm at EVERY walk speed (.5/1.0/1.6/2.0 m/s) and
 *  89mm at every run speed (2.35 engage -> 5.0 sprint), head pp
 *  the same (no vertical head stabilisation). Human COM vertical
 *  excursion grows with speed: ~20mm slow walk, ~35-45 brisk,
 *  ~50-60 jog, ~80-100 sprint. So a .5 m/s stroll bounced like
 *  a brisk walk and the 2.35 jog engage bounded with a sprint's
 *  bob — the engage step was 40 -> 89mm (+123%) inside the
 *  crossfade, half the "run is fast walk / duck bounce" read.
 *  Phase-free like heroPelvisDamp: caller measures group-space
 *  hips Y from the pure clip pose; this returns the Y delta
 *  opposing a speed-dependent fraction k of its deviation from
 *  the cycle mean (.872m both clips, FK probe: walk .873 /
 *  run .871). k: walk .50 at <=.5 m/s (pp 40 -> 20mm) easing
 *  to .05 at the 1.6 cap (38mm, brisk bob kept); run .38 at
 *  the 2.35 engage (89 -> 55mm) easing to .05 at 5.0 (85mm,
 *  sprint bob kept). Engage step 38 -> 55mm (+45%, human
 *  walk->jog rise) instead of +123%. Deviation clamped +-60mm
 *  so a staging/crouch pose can never lift the body; caller
 *  gates with the walk-life w and (1-crouch). Ground foot IK
 *  runs after and re-plants the stance foot, so damping the
 *  pelvis cannot skate it; mean height is untouched (delta is
 *  deviation-only), so sole burial/hover is unchanged on
 *  average. No gaitPace: slow speed is exactly where the damp
 *  is owed, and pace would fade it there. NPCs pass no speed
 *  (gaitSpeed defaults 5) so their bob is ~undamped (k=.05). */
export function heroBobDamp(hipsY: number, speed: number,
                            run: boolean): number {
  const v = Math.abs(speed);
  if (!run) {
    const k = .05 + .45 * (1 - smooth(v, .5, 1.6));
    return -k * clamp(hipsY - .872, -.06, .06);
  }
  // Drive93 lane-run: Run bob is ANTI-PHASE in the shipped
  // clip (raw FK 1400-sample: hips peak .914m at foot strike
  // phase .21/.71, trough .826m mid-flight .46/.96; composed
  // FK hips 32-48mm HIGHER in contact than airborne — human
  // COM dips mid-stance, peaks mid-flight). Drive66 only
  // damped it (k .38 engage / .05 sprint), leaving the float
  // bounce Ratin reads. k > 1 inverts it: k 1.25 engage ->
  // 1.12 sprint contact-side leaves net bob correctly phased
  // (dip at strike = stance
  // compression, rise in flight). Walk bob phase is correct
  // (peak mid-stance) and untouched above. Delta clamped
  // +-55mm: at contact dev ~+35mm, dy ~-47mm, ground IK
  // re-plants within its +-40mm corr cap + clip sole margin
  // (residual burial ~walk stance's accepted -14mm class).
  // Asymmetric: flight-side lift (dev < 0, trough) can run
  // stronger (k 1.70) because no stance IK fights it — it
  // raises swing clearance; contact-side drop (dev > 0) is
  // capped by the IK corr budget above. k blends across
  // dev +-10mm so dy stays C1-ish through the mean.
  const dev = clamp(hipsY - .872, -.06, .06);
  const kPos = 1.25 - .13 * smooth(v, 2.35, 5.0);
  const k = kPos + (1.70 - kPos) * (1 - smooth(dev, -.01, .01));
  // Drive94: sprint hips sit 45mm lower (speed-eased). Leg
  // horizontal reach sqrt(.776^2-dy^2) grows ~45mm/end at
  // dy .64->.61, which is stance excursion the clip lacks;
  // shin flexion in heroRunStance folds the leg so ankle/
  // toe height (and sole burial) do not follow hips down.
  const drop = -.045 * smooth(v, 2.6, 5.0);
  return clamp(-k * dev + drop, -.10, .07);
}

/** Run flight-phase time warp (assets.ts multiplies the Run
 *  action timeScale by this each frame, smoothed tau 30ms).
 *  Clip flight is 82% of cycle. Drive60 warp 1.15x/.95x left
 *  the airborne fraction at 79% (fast-walk float). Drive63
 *  lane13: flight 1.60x / contact .80x (ratio 2.0) cuts the
 *  airborne fraction to (.82/1.60)/(.82/1.60+.18/.80) =
 *  69.5% and lengthens each contact's share of cycle from
 *  21% to 31% — still clip-bound, well short of the human
 *  30-45% flight fraction (needs ratio ~5.6x, see gaitRate).
 *  Absolute flight time per stride at sprint falls from
 *  ~.28s to ~.23s while contact stretches ~.07s -> ~.10s
 *  per foot, so footfalls read as strikes, not taps.
 *  Cycle time factor .82/1.60+.18/.80 = .7375, so the
 *  cadence multiplier RUN_WARP_AVG = 1/.7375 = 1.356.
 *  Gate on the LOWER toe (Drive68 lane02, heroFlightWarp):
 *  both feet airborne = min toe high. */
// Drive68 lane02: .82 -> .90 = EFFECTIVE gate-open phase
// fraction for the toe gate below, calibrated so law cadence
// matches measured FK cadence (173 engage / 195 sprint vs
// law 176/202; with .82 measured ran 210-248spm, contact
// 98-139ms). It is a rate-law input, not a measured airborne
// fraction (measured both-airborne 52% engage / 65.7% sprint).
// Drive93 lane-run recalibration (raw FK, shipped hero.glb,
// 1400 samples/cycle): toe joint min 35mm, contact window
// toeY<.07 is 10.5% of cycle/foot, ankle excursion +.128 ->
// -.272m (strike only 128mm ahead of hips — the geometry
// ceiling: leg .776m, plant reach .46m, so contact travel
// v*t_c <= ~.57m however strong the warp). RUN_CLIP_FLIGHT
// is the rate-law model fraction fitted so law cadence /
// flightFraction track FK-sim (was .90, which read flight
// .818 at sprint vs FK both-air .631); it is NOT a measured
// airborne fraction. Measured FK both-air (minToe>.07) and
// contact/foot are asserted in drive93Run.test.ts.
export const RUN_CLIP_FLIGHT = .876; // sprint value; runWarpAtSpeed eases .874 -> .876
export const RUN_WARP_FLIGHT = 2.60;   // at 5.0 sprint cap (Drive94 stance retarget)
export const RUN_WARP_CONTACT = .40;   // at 5.0 sprint cap (Drive94: excursion now spans it)
/** Warp smoothing tau (s) in assets.ts. Was .03: contact is
 *  only ~110-160ms, so 30ms lag kept the warp near its
 *  flight value through early stance and near contact value
 *  into flight — sim air70 .646 engage at tau .03 vs .569
 *  at .015, same endpoints/cadence. Gate target is a
 *  smoothstep of toe height (continuous in phase), so .015
 *  tracks phase without judder at 60fps (alpha ~.67/frame). */
export const RUN_WARP_TAU_S = .015;
/** FK-measured both-air fraction (minToeY > .07, translating
 *  personMesh, 240Hz, Drive94 stance retarget): engage .369,
 *  sprint .444 — both inside human .30-.45 (Drive93 sprint
 *  was .554). Asserted +-0.04 in drive93Run.test.ts so these
 *  cannot drift silently from the shipped clip + laws. */
export const RUN_AIR70_FK_ENGAGE = .369;
export const RUN_AIR70_FK_SPRINT = .444;
export const RUN_WARP_AVG = 1 / (RUN_CLIP_FLIGHT / RUN_WARP_FLIGHT
  + (1 - RUN_CLIP_FLIGHT) / RUN_WARP_CONTACT);
export const RUN_FLIGHT_FRACTION = (RUN_CLIP_FLIGHT / RUN_WARP_FLIGHT)
  / (RUN_CLIP_FLIGHT / RUN_WARP_FLIGHT
    + (1 - RUN_CLIP_FLIGHT) / RUN_WARP_CONTACT);
/** Drive64 lane06 speed-dependent warp endpoints. Lane13's
 *  uniform 1.60/.80 was sized by the SPRINT plant-lock budget
 *  (demand .203m of .22 at 5.0) and applied everywhere, so at
 *  jog speeds — where demand was .006m @3.0, .067 at engage —
 *  the airborne fraction stayed 69.5% and contact 110-120ms
 *  (human jog ~35% flight, ~200ms contact): the float Ratin
 *  reads as fast walk lives exactly there. Endpoints now
 *  smoothstep from flight 2.30 / contact .68 at the 2.35
 *  engage (airborne 57.4%, contact 168ms/foot, flight/step
 *  274 -> 227ms) to the Drive63 1.60/.80 at 5.0, spending
 *  plant budget only where it was idle (demand .060 engage,
 *  .147 @3.0, .176 @3.6, .203 sprint — cap .22). Still NOT
 *  human flight fraction: 40% at engage needs ratio ~7x,
 *  swing leg at ~2x clip speed and stance near-frozen; only
 *  a retargeted run clip closes the rest (header). Below
 *  engage (drop hysteresis to 2.0) endpoints hold jog values. */
export function runWarpAtSpeed(speed: number):
    { flight: number; contact: number; avg: number;
      flightFraction: number } {
  // Drive67 lane02: jog endpoints flight 2.30 -> 3.05 /
  // contact .68 -> .60, easing out by 4.4 (was 5.0) so plant
  // demand stays <= .21m across the band (plantDemandM).
  // Engage airborne fraction 57.4 -> 47.3%, contact/foot
  // 168 -> 193ms, flight/step 226 -> 173ms (human jog
  // ~35% / ~200ms / ~150ms — still clip-bound, sprint
  // endpoints unchanged at 69.5% / 100ms / 229ms because
  // sprint demand already peaks near the .22 cap).
  // Drive93 lane-run: endpoints strengthened across the
  // whole band and eased by 5.0 (was 4.4). Engage flight
  // 3.05 -> 3.60 / contact .72 -> .48; sprint flight
  // 1.60 -> 2.00 / contact .80 kept. (Stronger first cut
  // 4.40/.40 + 2.40/.76 read air70 .31/.51 FK but ankle
  // slide 130mm mid-band — plant saturation; backed off
  // to slide <=71mm, air70 .36 engage / .58 sprint FK.) The old sprint warp
  // was sized to keep clip sole speed = ground speed
  // (skate ~0), but plant lock exists to absorb exactly
  // that mismatch up to PLANT_MAX_CORR .22m — budget was
  // sitting unused (FK mismatch engage -.10m, i.e. ankle
  // sweeping back FASTER than ground). New law spends it:
  // mismatch +.07..+.19m across the band (plantDemandM),
  // plant point stays inside .44m hip reach. Ceiling is
  // clip geometry (strike +.128m, see RUN_CLIP_FLIGHT):
  // flight .30-.45 is reachable at jog engage, NOT at
  // 5.0 m/s — sprint both-air FK ~.57-.63 however the
  // retime is tuned inside plant/reach budgets; only a
  // retargeted run clip (strike farther forward, longer
  // duty) closes that. No blind stronger warp: swing-leg
  // speed rate*flight already ~2.2x authored at engage.
  const t = smooth(speed, 2.35, 5.0);
  const flight = 3.60 + (RUN_WARP_FLIGHT - 3.60) * t;
  const contact = .48 + (RUN_WARP_CONTACT - .48) * t;
  // Drive93: model fraction eases .874 engage -> .84 sprint
  // (fitted so law cadence = FK cadence across the band;
  // a single F read law cadence 7-14spm over FK).
  const fFrac = .874 + .002 * t;
  const f = fFrac / flight;
  const c = (1 - fFrac) / contact;
  return { flight, contact, avg: 1 / (f + c),
    flightFraction: f / (f + c) };
}
export function heroFlightWarp(toeHL: number, toeHR: number,
                               speed = 5.0): number {
  // Drive68 lane02: gate on min TOE height, not ankle. The old
  // ankle band .24-.32 almost never opened on the shipped clip:
  // FK probe (personMesh, Run_Loop, 240Hz) contact-foot ankle
  // max .186m and flight min-ankle p50 .191m, so min ankle
  // exceeded .24 only ~19% of the cycle — the warp sat at its
  // contact value through most of flight, effective cadence
  // measured 90spm at the 2.35 engage / 143 at sprint vs the
  // 164/189 law gaitRate divides by, and both-feet-airborne
  // stayed ~69-74% at every speed instead of the law's
  // 47% engage / 69.5% sprint. That un-engaged warp is a large
  // part of "run is fast walk": Drive63/64/67 tuned endpoints
  // the gate never reached. Toe height separates the phases
  // cleanly on the same probe: contact min-toe ~.025m, flight
  // min-toe p10 .058 / p50 .140. Band .055-.085 (trialled
  // .038-.062: gate leaked through stance roll, contact
  // collapsed to 98ms and cadence overshot to 248spm engage;
  // ankle band .185-.25 trial: cadence stayed 98-143, contact
  // 242ms engage, slide p90 1.1-1.7 m/s). Final measured FK:
  // cadence 173->195spm, contact 168->107ms, both-airborne
  // 52->65.7%, contact slide p90 0-.39 m/s (was cadence
  // 90->143, airborne 69-74%, contact 207->108 unwarped).
  const w = runWarpAtSpeed(speed);
  // Drive94 trialled band .035-.070: gate leaked, contact
  // collapsed to 96ms / cadence 247 FK — reverted, band kept.
  const flight = smooth(Math.min(toeHL, toeHR), .055, .085);
  return w.contact + (w.flight - w.contact) * flight;
}

/** Elbow-flex oscillation: forearm Z offset magnitude (caller
 *  applies -mag Left / +mag Right, idle-layer FK signs). Clip
 *  elbow bend is near-constant (walk flex pp 11deg), so hands
 *  swing on stiff arms. Flex grows as the hand comes forward
 *  (zrel = hand fore-aft vs hips, m): walk +.10 base + .45*z
 *  (hand forward .2m -> +.19 rad extra bend, hand back ->
 *  ~.01, arm lengthens back like a human pendulum); run base
 *  is already bent ~76deg in clip, oscillation only. */
export function heroElbowFlex(handZrel: number, rate: number,
                              run: boolean): number {
  const pace = gaitPace(rate);
  // Drive63 lane13: run oscillation .30 -> .38 so the elbow
  // visibly opens/closes with the stronger arm pump instead
  // of pumping on a locked bend.
  const m = run ? .38 * clamp(handZrel, -.25, .25)
    : .10 + .45 * clamp(handZrel, -.20, .25);
  return Math.max(0, m) * pace;
}

// Jump/crouch (Ratin 2026-12-22: GTA jump/crouch). Pure state
// law; main.ts owns input + group Y, assets.ts owns pose.
// Jump: v0 3.0 m/s -> apex .46m, airtime .61s (GTA hop, not
// superhero). Buffer .12s + coyote .10s so Space just before
// landing / just after a step edge still jumps. Crouch weight
// ramps ~.18s in / .15s out; speed cap factor .45 at full.
export interface JumpCrouch { y: number; vy: number; air: boolean;
  crouch: number; buffer: number; coyote: number; land: number }
export function createJumpCrouch(): JumpCrouch {
  return { y: 0, vy: 0, air: false, crouch: 0, buffer: 0,
    coyote: 0, land: 0 };
}
export function stepJumpCrouch(s: JumpCrouch, dt: number,
    jumpPressed: boolean, crouchHeld: boolean,
    canJump: boolean): JumpCrouch {
  const d = Math.min(Math.max(dt, 0), .05);
  if (jumpPressed) s.buffer = .12; else s.buffer -= d;
  if (!s.air) s.coyote = .10; else s.coyote -= d;
  if (canJump && s.buffer > 0 && (s.coyote > 0 || !s.air)) {
    s.vy = 3.0; s.air = true; s.buffer = 0; s.coyote = 0;
  }
  if (s.air) {
    s.vy -= 9.81 * d; s.y += s.vy * d;
    if (s.y <= 0) { s.y = 0; s.air = false;
      s.land = Math.min(1, -s.vy / 3.0); s.vy = 0; }
  }
  s.land = Math.max(0, s.land - d * 5);
  const target = crouchHeld && !s.air ? 1 : 0;
  const rate = target > s.crouch ? 5.5 : 6.5;
  s.crouch += clamp(target - s.crouch, -rate * d, rate * d);
  return s;
}
/** Crouch pose offsets at weight w (rad unless noted).
 *  Drive82 lane12 FK (hero.glb Idle, group scaleY .86/pitch .10):
 *  old hipsDrop -.27/thigh -.62/shin .92 put the ankle joint at
 *  y -.04 and sole ~-.145m — ground IK correction is clamped
 *  +-40mm (assets.ts), so it could never re-plant; the crouch
 *  sank through the floor pre-IK and stayed buried. Hips .61m is
 *  also geometrically unreachable flat-footed on .41/.35m leg
 *  segments. New -.19/-.92/1.08 + foot -.16 (flat sole, net leg
 *  pitch cancelled): ankle y .105, sole ~-.033m (inside the IK
 *  clamp), knee z .33 over toes z .20, spine .46 compensates the
 *  raised hips (head joint grp 1.025 vs .973; modelled head
 *  ~1.21 vs 1.15 collider, heroActions.test). Landing dip shares
 *  this pose (cw=.55*land): ankle .071 at cw .35 (was .040).
 *  Air pose: see heroAirPose extension channel below. */
export function heroCrouchPose(w: number) {
  return { hipsDrop: -.19 * w, thigh: -.92 * w, shin: 1.08 * w,
    spine: .46 * w, arm: .30 * w, elbow: .25 * w,
    foot: -.16 * w };
}
export function heroAirPose(a: number, vy: number, speed = 0) {
  // Drive79 laneE: speed-aware (standing symmetric, moving
  // scissor by the 2.35 run engage), rise normalised by the
  // REAL takeoff v0 4.35 (heroActions JUMP). Drive81 lane07:
  // armOut .55->.18/.14 (scarecrow hands x+-.65) — but its
  // trailing comment swallowed the armBack field, silently
  // killing the arm swing (assets boneRot ignores undefined);
  // restored here as a real channel.
  // Drive82 lane12 extension channel: legs were vy-invariant
  // (rise/apex/fall = one standing tuck, FK foot y .198 at
  // every vy). Three phase tables blended by smoothstep on
  // rise: EXTEND early rise (legs straighten trailing, toes
  // point foot .48, arms swing forward armBack -.42, spine
  // arch -.14), TUCK apex (the old pose, unchanged), BRACE
  // late fall (legs reach down-forward, dorsiflex foot -.28,
  // arms forward/down, spine +.18). FK stand: foot y .156
  // z -.23 extend -> .198/+.08 apex -> .137/+.08 brace; hand
  // z .24 -> .10 -> .17. Max channel step .094 rad per
  // .25 m/s vy (continuity probed). No anticipation crouch:
  // jump FSM has no pre-takeoff delay and adding input latency
  // for it is a feel regression; crouch-jump already dips.
  const rise = jumpPhase(vy); // vy/JUMP_V0, jumpLaw (was bare 4.35)
  const k = clamp(Math.abs(speed) / 2.35, 0, 1);
  const sstep = (x: number) => {
    const t = clamp((x - .22) / .63, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const ext = sstep(rise), brc = sstep(-rise);
  const tuk = Math.max(0, 1 - ext - brc);
  // [extend, tuck, brace] x [stand, move] per channel.
  const ch = (eS: number, eM: number, tS: number, tM: number,
              bS: number, bM: number) =>
    (ext * (eS + (eM - eS) * k) + tuk * (tS + (tM - tS) * k)
      + brc * (bS + (bM - bS) * k)) * a;
  return {
    thighL: ch(.14, -.08, -.55, -1.0, -.34, -.52),
    shinL: ch(.16, .30, .75, .45, .30, .22),
    thighR: ch(.14, .38, -.55, .35, -.34, .02),
    shinR: ch(.16, .14, .75, .25, .30, .38),
    armOut: ch(.10, .08, .18, .14, .30, .24),
    armBack: ch(-.42, -.46, 0, 0, -.30, -.34),
    elbow: ch(.16, .14, .35, .35, .52, .50),
    foot: ch(.48, .48, .08, .08, -.28, -.28),
    spine: ch(-.14, -.16, .02, .02, .18, .20),
  };
}

/** Drive96 lane-walk: clip-inherent trunk pitch (Hips->Spine2
 *  vector, composed FK on shipped hero.glb, 240Hz translating
 *  probe, group tilt excluded, extrapolated to heroLean=0).
 *  Every prior lean law assumed the clips upright and only
 *  added spine pitch on top, so the totals its tests asserted
 *  (walk cap 3.4deg / sprint 8.2deg incl. group) were never
 *  the totals on screen: Idle reads -0.2deg but Walk_Loop
 *  itself leans ~4.7deg and Run_Loop ~12.1deg. Measured
 *  composed totals with main.ts group tilt were walk cap
 *  6.2deg, jog engage 14.7deg, sprint 16.7deg — a hunched
 *  trunk at every run speed (human jog/sprint trunk ~5-10deg,
 *  brisk walk ~3-5deg), half the "run is not realistic" read
 *  that cadence/flight work could not fix. Second defect:
 *  assets.ts splits heroLean over Spine/Spine1/Spine2, but
 *  Spine2 rotation cannot move its own origin and one spine
 *  local X is not pitch, so trunk response is only ~1/3 of
 *  the law value (FK: -7.45deg law delta -> -2.47deg trunk).
 *  heroLean below is therefore a CORRECTION toward a
 *  total-lean target, sized x3 for the measured response:
 *  spine extension cancelling most of the clip hunch, easing
 *  as speed (and group tilt) rises. Targets incl. group
 *  tilt: stroll ~3.2deg, walk cap ~4.0, engage ~7.1,
 *  3.6 m/s ~8.2, sprint ~9.2. FK-gated in
 *  drive96Walk.test.ts (trunk vector + group tilt added
 *  arithmetically; arm sweep / flight / planted slide
 *  guarded so straightening cannot break Drive93/94 run). */
export const CLIP_TRUNK_LEAN_WALK = .081; // rad, ~4.7deg
export const CLIP_TRUNK_LEAN_RUN = .212;  // rad, ~12.1deg

export function heroLeanWalk(speed: number): number {
  return Math.min(-.060, -.093 + .0145 * speed);
}
export function heroLeanRun(speed: number): number {
  return Math.min(-.288, -.373 + .017 * speed);
}
/** Drive125 (#2, hand-authored from Drive98 pseudocode):
 *  blend by actual Run clip weight, not speed. Speed-blend
 *  back-leaned on accel through 2.35 (run curve applied while
 *  Walk clip still playing) and re-hunched on decel. Boolean
 *  form kept for legacy tests/callers (speed-band law). */
export function heroLean(speed: number, run: boolean | number): number {
  if (speed < 0) return -.01 * Math.min(1, -speed);
  const walk = heroLeanWalk(speed), runC = heroLeanRun(speed);
  if (typeof run === 'number') {
    const w = clamp(Number.isFinite(run) ? run : 0, 0, 1);
    return walk * (1 - w) + runC * w;
  }
  const t = clamp((speed - 2.0) / .35, 0, 1);
  const k = t * t * (3 - 2 * t);
  return walk + (runC - walk) * (run ? Math.max(k, speed >= 2.35 ? 1 : k) : k);
}

/** Drive87 jump clip-rate damp as a function of the eased
 * air-pose weight (main jcAirW: rises dt*22, falls dt*10).
 * Was a hard x.35 switch on heroJump.air: the retained Walk/Run
 * clip rate jumped 2.86x in one frame at takeoff AND landing,
 * a leg-cycle teleport under the eased air pose. Riding jcAirW
 * spreads the same .35 settle over ~.1s out / ~.2s back, in
 * step with the pose it accompanies. Endpoints unchanged. */
export function airRateDamp(airW: number): number {
  return 1 - .65 * clamp(airW, 0, 1);
}

/** Drive89 Walk<->Run crossfade. The .38s fade (assets.ts)
 *  was sized Drive37 for the old 190->93spm cadence cliff;
 *  the Drive53/58/67 bridge leaves only 136->164spm engage
 *  / 161->133 drop, so .38s now mostly buys phase drift:
 *  the two clips' cycle frequencies differ ~.23Hz, drifting
 *  .089 cycle (.18 step) across the blend — feet double-
 *  step/mush for over a full step at engage, half of it
 *  still Walk pose (run reads as fast walk while engaging).
 *  .24s + starting the incoming clip half the expected
 *  drift BEHIND phase (so phase error crosses zero mid-
 *  blend instead of growing 0 -> max) bounds error to
 *  ~.028 cycle (.056 step) worst-case at engage/drop.
 *  Rates are EFFECTIVE clip rates (run includes warp avg);
 *  returns seconds to ADD to next.time (wrap by duration). */
export const GAIT_FADE_S = .24;
export function gaitFadePhaseOffsetS(prevDur: number,
    prevRate: number, nextDur: number, nextRate: number,
    fadeS: number = GAIT_FADE_S): number {
  if (!(prevDur > 0) || !(nextDur > 0) || !(fadeS > 0)
      || !Number.isFinite(prevRate) || !Number.isFinite(nextRate))
    return 0;
  const driftCycles = (nextRate / nextDur
    - prevRate / prevDur) * fadeS;
  return -.5 * driftCycles * nextDur;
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

/** Drive91: how much stance/slope terrain-following applies at
 *  a step offset. main.ts switched it binary at footOff .03:
 *  crossing that height mid-climb (bridge deck, kerb, plinth)
 *  popped body Y by the stance correction (up to 14mm up /
 *  21mm down) in one frame and stepped slope tilt gain
 *  1 -> .3. Blend out over footOff 0..09 instead: full on
 *  terrain, none on a .09m+ deck/step top (unchanged there),
 *  continuous through the climb. */
export function stanceBlend(footOff: number): number {
  const t = clamp(footOff / .09, 0, 1);
  return 1 - t * t * (3 - 2 * t);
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
    if (speed === undefined || Math.abs(speed) < .05) return 1.65;
    // Drive63 lane13: effective cadence (warp included) so
    // footstep audio strikes with the feet: stride 1.65m at
    // the 5.0 sprint cap, .93m at engage.
    const cad = cadenceSpmAtSpeed(gait, speed);
    return cad > 0 ? Math.abs(speed) / (cad / 60) : 1.65;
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

/** Drive94 FK-fitted run contact model (drive93Run probe):
 *  contact duration t_c and effective ankle excursion with
 *  the stance retarget. t_c = raw toe-low phase .0735s /
 *  (rate * effective warp); effective warp now averages
 *  contact+.18 (was +.32: plantarflexion holds the toe low
 *  through more clip phase, so the gate sits at its contact
 *  value longer). Excursion grows with speed (retarget amp
 *  + hips drop ease in): .46 engage -> .60 sprint, fitted
 *  so demand = |v*t_c - excursion| tracks FK slide
 *  (54/46/34mm at 2.35/3.6/5.0, demand ~.05/.16/.16). */
export function runContactS(speed: number): number {
  const rate = gaitRate('Run_Loop', speed, false);
  return rate > 0 ? .0735 / (rate *
    (runWarpAtSpeed(speed).contact + .18)) : 0;
}
export function runExcursionM(speed: number): number {
  return .46 + .14 * smooth(speed, 2.6, 5.0);
}

export function skatePct(gait: HeroGait, groundSpeed: number): number {
  if (groundSpeed <= .1 || gait === 'Idle_Loop') return 0;
  const rate = gaitRate(gait, groundSpeed, false);
  if (gait === 'Run_Loop' && groundSpeed > 0) {
    // Drive94: ankle back-speed = fitted excursion / contact
    // (runContactS/runExcursionM). Raw value, plant-lock-
    // absorbed in play; plantDemandM is the governing budget.
    const tc = runContactS(groundSpeed);
    return tc > 0 ? Math.abs(runExcursionM(groundSpeed) / tc
      - groundSpeed) / groundSpeed * 100 : 0;
  }
  return Math.abs(rate * WALK_SOLE_SPEED - groundSpeed)
    / groundSpeed * 100;
}

/** Plant-lock correction demand (m) at a ground speed: stance
 *  duration x |clip sole speed - ground|. Walk stance is ~62%
 *  of the 1.30s loop (dur .806/rate); run contact ~12% of the
 *  .70s loop (.084/(rate*contactWarp)). Residual foot slide
 *  per stance is max(0, demand - PLANT_MAX_CORR .22m) — the
 *  envelope every cadence/warp law above must stay inside.
 *  Drive67 lane02: exported so the envelope is asserted over
 *  the whole speed band in heroGait.test.ts, not spot-checked. */
export function plantDemandM(gait: HeroGait, groundSpeed: number): number {
  if (gait === 'Idle_Loop' || groundSpeed <= .1) return 0;
  const rate = gaitRate(gait, groundSpeed, false);
  if (rate <= 0) return 0;
  // Drive93 lane-run run branch: excursion mismatch over
  // the measured contact window, |v*t_c - .401m| with
  // t_c = .0735s raw window / (rate * effective warp).
  // Old .084*|5.55 - v/(rate*contact)| assumed the warp
  // sat at its contact endpoint all stance; with gate/tau
  // it averages ~contact+.32 (skatePct note), and the old
  // formula read .35-.50m under the Drive93 warp while
  // FK-sim mismatch is .07-.19m. Fitted +-0.04m vs sim;
  // cap PLANT_MAX_CORR .22 unchanged, never relaxed.
  // Drive94: fitted contact/excursion (runContactS note);
  // cap PLANT_MAX_CORR .22 unchanged, never relaxed.
  return gait === 'Run_Loop'
    ? Math.abs(groundSpeed * runContactS(groundSpeed)
        - runExcursionM(groundSpeed))
    : .806 * Math.abs(WALK_SOLE_SPEED - groundSpeed / rate);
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
  // Drive67 lane02: coeff .022 -> .032, cap .16 -> .20, eff
  // speed cap 4.6 -> 5.0 (sprint cap moved Drive58, bank law
  // never followed). Bank at turn cap: walk 4.4 -> 6.5deg,
  // jog engage 5.9 -> 8.6, sprint 7.8 -> 11.5deg (lat accel
  // .36/.48/.69g; human running turn lean 10-20deg, the old
  // law leaned like a stroll at every speed).
  const eff = Math.max(Math.min(Math.abs(speed), 5.0),
    .6 * Math.min(1, Math.abs(yawRate) / 1.55));
  return clamp(-yawRate * eff * .032, -.20, .20);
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
  // Drive58 w06 sprint burst: above the 1.6 walk cap the accel
  // cap rises 5.5 -> 7 so Shift reads as a launch into a
  // distinct gait (1.6 -> 5.0 m/s in ~0.49s, was 0.62s to the
  // old 4.6 cap), not the same walk speeding up. Start from
  // rest and heavy-parcel caps unchanged.
  // Drive79 laneE (lane07): start 5.5 -> 3.4, stop 6 -> 4.2.
  // At 5.5 the body hit the 1.6 walk cap in .29s but one step
  // at 112spm takes .54s — full speed before step one lands =
  // first-step glide; stop froze mid-stride in .27s then the
  // gather shuffled. 3.4 reaches cap in .47s (~one step),
  // 4.2 stops in .38s/.30m (a final plant). Sprint launch
  // above 1.6 stays 7; heavy unchanged.
  // Drive91: caps stepped 3.4 -> 7 the substep speed crossed
  // 1.6 in a sprint launch and 7.5 -> 4.2 crossing 2.0 in a
  // stop — accel jerk mid-stride, legs surging then checking.
  // Smoothstep the cap across the band (launch 1.6-2.2, stop
  // 1.6-2.6); pinned endpoints exact (3.4 start, 7 by 2.5,
  // 4.2 walk stop, 7.5 sprint), stop distances re-measured
  // in heroGait.test (sprint stop lengthens ~8cm, in band).
  const sstep = (x: number) => {
    const t = clamp(x, 0, 1); return t * t * (3 - 2 * t);
  };
  if (speeding)
    return 3.4 + 3.6 * sstep((Math.abs(speed) - 1.6) / .6);
  if (target === 0)
    return 4.2 + 3.3 * sstep((Math.abs(speed) - 1.6) / 1.0);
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
  // Drive60 w01: Run effective cadence includes the flight
  // warp cycle-average (assets.ts heroFlightWarp); Walk has
  // no warp. This is the cadence feet actually strike at.
  const warp = gait === 'Run_Loop' && groundSpeed > 0
    ? runWarpAtSpeed(groundSpeed).avg : 1;
  return 120 / loop * Math.abs(gaitRate(gait, groundSpeed, false)) * warp;
}

/** Body rotation per shuffle step (deg) while turning in place.
 *  Probe metric for the spin-on-heel defect; <90 at rest cap. */
export function turnStepDeg(yawRate: number): number {
  const spm = cadenceSpmAtSpeed('Walk_Loop', shuffleSpeed(yawRate));
  return spm ? Math.abs(yawRate) * 180 / Math.PI / (spm / 60) : 0;
}
