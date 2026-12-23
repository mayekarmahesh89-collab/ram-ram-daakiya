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
    trunk: base * (1 - .6 * carry), lean: base * (1 - carry) };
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
    // Drive63 lane13: run still read as fast walk because the
    // Drive60 warp (flight 1.15x / contact .95x) only cut the
    // clip's 82% airborne cycle fraction to 79% — a float, not
    // a run (human jog/sprint flight is ~30-45% of cycle).
    // Warp is now flight 1.60x / contact .80x (heroFlightWarp
    // below): airborne fraction 69.5%, cycle-average 1.356.
    // That is the honest procedural ceiling, NOT 30-45%: a
    // 45% fraction needs a 5.6x flight/contact warp ratio,
    // which would blur the swing leg and slow-mo stance into
    // a different defect. Only a retargeted/new run clip (the
    // w30b GLB that never shipped, header) closes the rest.
    // Base rate is therefore set by effective cadence alone
    // (the old stride-match + boost term would compound with
    // the stronger warp to ~192spm at 4.6 m/s): base cadence
    // 112spm at the 2.35 engage rising to 134 at the 5.0 cap
    // = effective 152 -> 159 @3.0 -> 166 @3.6 -> 177 @4.6 ->
    // 182spm @5.0, stride .93 -> 1.13 -> 1.30 -> 1.56 ->
    // 1.65m (walk cap is 112spm / .86m: cadence +36% at
    // engage, stride 1.9x at sprint — a distinct gait).
    // Engage cadence step 135 walk -> 152 run (+13%, inside
    // the .38s crossfade); drop @2.2 reads 134 -> 150.
    // Plant-lock demand .084*|5.55 - v/(r*.80)| (contact
    // warp-aware) peaks .203m at 5.0, inside PLANT_MAX_CORR
    // .22; raw contact skate is plant-absorbed and reported
    // by skatePct (24% engage, ~2% @3.0, 30% sprint).
    // Reverse run (knock-back) stays exact linear, no warp
    // floor: assets.ts only warps gaitRate > 0.
    if (v <= 0) return clamp(v / RUN_AUTHORED,
      GAIT_RATE_MIN, GAIT_RATE_MAX);
    // Drive64 lane06: warp strength is speed-dependent now
    // (runWarpAtSpeed below): jog speeds had plant-lock demand
    // .006-.067m of the .22 cap unused, so the warp spends it
    // there (flight 2.30x / contact .68x at engage, airborne
    // fraction 69.5 -> 57.4%, contact 120 -> 168ms/foot) and
    // eases to the Drive63 1.60/.80 at the 5.0 sprint cap,
    // where demand already peaks .203m. Effective cadence
    // target is unchanged (152 engage -> 182 sprint), so base
    // rate divides by the warp cycle-average at this speed:
    // rate .552 engage / .640 @3.6 / .785 sprint (was
    // .656/.717/.785). Raw contact skate rises mid-band
    // (24% @3.0, was 2%) — plant-absorbed, demand
    // .084*|5.55-v/(r*contactWarp)| peaks .203 at sprint,
    // .176 @3.6, .060 at engage, all inside PLANT_MAX_CORR.
    // Drive67 lane02: cadence target raised (engage 152 -> 164,
    // 3.0 160 -> 170, 3.6 167 -> 175, 4.6 178 -> 184, 5.0
    // 182 -> 188spm; step .93 -> .86m engage, 1.64 -> 1.60
    // sprint). Human jog is 160-175spm: at 152 the engage was
    // a bounding fast-walk cadence, and the higher cadence is
    // what lets the stronger jog warp below spend plant budget
    // on flight fraction instead of stride length. Engage step
    // walk 136 -> run 164 (+21%, GTA walk->jog step, inside the
    // .38s crossfade); drop @2.0 reads 161 -> 133.
    const eff = clamp(121.0 + 6.68 * (v - 2.35), 112, 138.7)
      * RUN_WARP_AVG;
    return clamp(eff / (171 * runWarpAtSpeed(v).avg),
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
  const damp = .70 * clamp((1.05 - Math.abs(rate)) / .70, 0, 1) * pace;
  const c = clamp((zL - zR) / 2, -.30, .30);
  // Drive58 w06 gains .38/.28 -> .48/.20: composed sweep was
  // L ~.40 / R ~.42m at the brisk cap — equalised but still a
  // stroll's arm swing at 107spm. Amplifying L harder and
  // damping R less lifts both toward .43/.46m (personAnim FK)
  // without the ratio overshooting past 1.
  // Drive67 lane02 gains .48/.20 -> .56/.16: FK hand sweep at
  // walk cap was L .407 / R .455m (ratio .89); drive L harder,
  // damp R less, both toward ~.44/.47 (personAnim FK).
  return { l: -.56 * zL * pace + damp * c,
    r: -.16 * zR * pace + damp * c,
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
  return { l: -1.30 * c * pace, r: .30 * c * pace };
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
  const total = -.40 * clamp(hipRoll, -.12, .12) * pace;
  return { spine: total * .30, spine1: total * .35,
    spine2: total * .35, neck: total * (.12 / .40) };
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
  const base = run ? .07 : .065;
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
  const k = run ? .05 + .33 * (1 - smooth(v, 2.35, 5.0))
    : .05 + .45 * (1 - smooth(v, .5, 1.6));
  return -k * clamp(hipsY - .872, -.06, .06);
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
export const RUN_CLIP_FLIGHT = .90;
export const RUN_WARP_FLIGHT = 1.60;   // at 5.0 sprint cap
export const RUN_WARP_CONTACT = .80;   // at 5.0 sprint cap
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
  const t = smooth(speed, 2.35, 4.4);
  const flight = 3.05 + (RUN_WARP_FLIGHT - 3.05) * t;
  // Drive68: jog contact .60 -> .72 (with warp live, .60 put
  // plant demand .226-.283m over the .22 cap at engage/3.0;
  // .72 peaks .217 @3.0, measured contact 168ms engage).
  const contact = .72 + (RUN_WARP_CONTACT - .72) * t;
  const f = RUN_CLIP_FLIGHT / flight;
  const c = (1 - RUN_CLIP_FLIGHT) / contact;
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
/** Crouch pose offsets at weight w (rad unless noted): hips
 *  drop .27m, thigh flex / shin flex split so feet stay under
 *  hips (ground IK re-plants), spine pitches forward, arms
 *  hang lower/forward. Air pose at weight a (0..1, caller
 *  eases by vy sign): asymmetric leg tuck (lead leg up, trail
 *  leg back), arms raised out for balance, slight spine arch
 *  on rise / tuck on fall via pitch sign from vy. */
export function heroCrouchPose(w: number) {
  return { hipsDrop: -.27 * w, thigh: -.62 * w, shin: .92 * w,
    spine: .34 * w, arm: .30 * w, elbow: .25 * w };
}
export function heroAirPose(a: number, vy: number) {
  const rise = clamp(vy / 3.0, -1, 1);
  // FK-tuned: -.55/.75 left the lead ankle BELOW the trail
  // ankle (shin fold ate the thigh lift); -.78/.55 tucks up.
  return { thighL: -1.0 * a, shinL: .45 * a,
    thighR: .35 * a, shinR: .25 * a,
    armOut: .55 * a, armBack: .35 * a * rise,
    spine: -.10 * a * rise + .12 * a * Math.max(0, -rise) };
}

export function heroLean(speed: number, run: boolean): number {
  if (speed < 0) return -.01 * Math.min(1, -speed);
  // Drive58 w06: run slope .009 -> .013, cap .065 -> .085, so
  // lean keeps growing through the sprint band (engage .059,
  // 4.6 m/s .085, 5.0 cap .085) instead of saturating at jog
  // speed — the trunk now visibly commits as speed rises.
  // Walk cap .045 -> .050 (brisk total ~3.4deg incl. group).
  // Engage step walk->run stays ~.014 rad in the crossfade.
  // Drive63 lane13: run slope .013 -> .015, cap .085 -> .095
  // (engage .060, sprint total ~8.0deg incl. group tilt;
  // upright trunk was half the fast-walk read).
  return run ? Math.min(.095, .025 + .015 * speed)
    : Math.min(.050, .020 + .016 * speed);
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

export function skatePct(gait: HeroGait, groundSpeed: number): number {
  if (groundSpeed <= .1 || gait === 'Idle_Loop') return 0;
  const sole = gait === 'Run_Loop' ? RUN_SOLE_SPEED : WALK_SOLE_SPEED;
  const rate = gaitRate(gait, groundSpeed, false);
  // Drive63 lane13: run sole speed in contact includes the
  // contact warp (assets.ts timeScale = rate * warp); the
  // unwarped product understated sprint skate and overstated
  // engage skate. Raw value, plant-lock-absorbed in play.
  const warp = gait === 'Run_Loop' && groundSpeed > 0
    ? runWarpAtSpeed(groundSpeed).contact : 1;
  return Math.abs(rate * warp * sole - groundSpeed)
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
  return gait === 'Run_Loop'
    ? .084 * Math.abs(RUN_SOLE_SPEED
        - groundSpeed / (rate * runWarpAtSpeed(groundSpeed).contact))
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
  if (speeding) return Math.abs(speed) > 1.6 ? 7 : 5.5;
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
