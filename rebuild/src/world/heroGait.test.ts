declare const process: any;
// heroGait.test.ts — Drive32 w07. Run: node --experimental-strip-types
import { gaitFor, gaitRate, liftFor, stanceGroundY, footstepStride,
  skatePct, cadenceSpm, rateClampHit, turnCap, yawAccelCap, shuffleSpeed, bankFor, footAccelCap,
  breathScaleFor, turnStepDeg, cadenceSpmAtSpeed, heroArmBoost, heroArmWidth, heroRunArmBoost, heroSwingGate, heroFootDorsiflex, heroHipYaw, heroKneeDrive, heroCounterYaw, counterYawPhase, heroLean, heroCounterRoll, heroStanceNarrow, gaitPace, heroPelvisDamp, heroBobDamp, heroFlightWarp, runWarpAtSpeed, heroElbowFlex, heroGaitWeights, plantDemandM, createJumpCrouch, stepJumpCrouch, heroCrouchPose, heroAirPose, RUN_WARP_AVG, RUN_FLIGHT_FRACTION, RUN_WARP_CONTACT,
  WALK_AUTHORED, RUN_AUTHORED, airRateDamp, GAIT_FADE_S, gaitFadePhaseOffsetS } from './heroGait.ts';

let pass = 0, fail = 0;
const chk = (name: string, ok: boolean) => {
  if (ok) pass++; else { fail++; console.log('FAIL', name); }
};
const near = (a: number, b: number, eps = .01) => Math.abs(a - b) <= eps;

// Hysteresis: idle/walk thresholds unchanged, run late + sticky.
chk('idle stays', gaitFor('Idle_Loop', .2, .2, false) === 'Idle_Loop');
chk('idle->walk early (W01)', gaitFor('Idle_Loop', .25, .25, false) === 'Walk_Loop');
chk('walk holds .16', gaitFor('Walk_Loop', .16, .16, false) === 'Walk_Loop');
chk('walk->idle', gaitFor('Walk_Loop', .1, .1, false) === 'Idle_Loop');
chk('dlg stage holds walk',
  gaitFor('Walk_Loop', .1, .1, true) === 'Walk_Loop');
// Drive43 w01: Run engages 2.6 / drops 2.2 (was 3.0/2.5); class-B
// jog cap 3.0 and fragile 3.6 now sit stably inside Run.
// Drive58 w06: engage 2.35 / drop 2.0 (run was a fast walk
// until 2.6); walk cap 1.6 still clear, class-B/fragile stable.
chk('walk carries 2.3', gaitFor('Walk_Loop', 2.3, 2.3, false) === 'Walk_Loop');
chk('walk->run 2.4', gaitFor('Walk_Loop', 2.4, 2.4, false) === 'Run_Loop');
chk('run sticky 2.1 (class-B 3.0 stable in Run)',
  gaitFor('Run_Loop', 3.0, 3.0, false) === 'Run_Loop' &&
  gaitFor('Run_Loop', 2.1, 2.1, false) === 'Run_Loop');
chk('run->walk 1.9', gaitFor('Run_Loop', 1.9, 1.9, false) === 'Walk_Loop');

// Rates: walk cap, sprint compromise, reverse, dialogue.
chk('walk cap rate (Drive60 brisk bump)', near(gaitRate('Walk_Loop', 1.6, false), 1.212, .01));
chk('sprint base rate .759 @4.6 (Drive94 warp carries cycle)', near(gaitRate('Run_Loop', 4.6, false), .759, .01));
chk('reverse negative', gaitRate('Walk_Loop', -1.2, false) < 0);
chk('rate clamp hi', gaitRate('Walk_Loop', 9, false) === 2.1);
chk('rate clamp lo', gaitRate('Walk_Loop', -9, false) === -1.3);
chk('dlg rate (slow-stride law at 1.1)', near(gaitRate('Walk_Loop', 0, true), .853, .01));
chk('run authored shipped clip', RUN_AUTHORED === 5.55);
chk('WALK_AUTHORED = sole speed (no constant skate)',
  WALK_AUTHORED === 1.43);
// Drive43 slow-stride law: cadence holds up, step shortens, sole
// excess over ground capped at .12 m/s (plant-lock budget).
chk('slow walk 0.5: ~40spm (was 32), step ~.75 (was .95)',
  near(cadenceSpmAtSpeed('Walk_Loop', .5), 40, 2) &&
  near(footstepStride('Walk_Loop', .5), .75, .03));
chk('slow walk 1.0: ~72spm (was 63), step ~.83',
  near(cadenceSpmAtSpeed('Walk_Loop', 1.0), 72, 2) &&
  near(footstepStride('Walk_Loop', 1.0), .83, .03));
chk('sole excess capped .12 below authored',
  [0.3, 0.5, 0.8, 1.0, 1.2].every(v =>
    gaitRate('Walk_Loop', v, false) * 1.43 - v <= .121));
chk('reverse slow-stride signed',
  near(gaitRate('Walk_Loop', -.8, false), -gaitRate('Walk_Loop', .8, false)));
chk('rate monotonic 0..3', (() => { let p = -1;
  for (let v = 0; v <= 3; v += .05) {
    const r = gaitRate('Walk_Loop', v, false);
    if (r < p) return false; p = r; } return true; })());

// Skate: slow/bridge raw skate is the plant-lock-absorbed price
// of stride shortening / cadence bridging, reported raw.
chk('walk skate raw <10 at cap (bump, plant-absorbed .089m)', skatePct('Walk_Loop', 1.6) < 10);
chk('slow raw skate bounded (plant absorbs)',
  skatePct('Walk_Loop', .5) < 26 && skatePct('Walk_Loop', 1.0) < 13);
chk('sprint skate raw <30 @4.6 (Drive63 contact warp .80, plant-absorbed)', skatePct('Run_Loop', 4.6) < 30);
chk('idle skate 0', skatePct('Idle_Loop', 0) === 0);

// Lift vs FK sole burial (idle -13, walk -34, run -12mm).
chk('idle lift', liftFor('Idle_Loop') === .010);
chk('walk lift', liftFor('Walk_Loop') === .020);
chk('run lift', liftFor('Run_Loop') === .010);

// Stance ground: flat unchanged, crest lowers, furrow raises, clamped.
chk('flat', stanceGroundY(1, 1, 1) === 1);
chk('crest lowers', stanceGroundY(1, .96, .96) < 1);
chk('furrow raises', stanceGroundY(1, 1.04, 1.04) > 1);
chk('crest clamp', near(stanceGroundY(1, .5, .5), 1 - .021, .001));
chk('furrow clamp', near(stanceGroundY(1, 1.5, 1.5), 1 + .014, .001));
chk('slope mean=centre', near(stanceGroundY(1, 1.1, .9), 1, .001));

// Footstep stride syncs to clip cadence.
chk('walk stride authored', footstepStride('Walk_Loop') === .93);
chk('walk stride at cap ~.86 (Drive60 bump)', near(footstepStride('Walk_Loop', 1.6), .86, .02));
chk('run stride default 1.65 (Drive63 effective cadence)', footstepStride('Run_Loop') === 1.65);

// Drive53 w01 cadence bridge at the 2.6 engage (was 189->92 @3.0,
// 167->80 @2.6 stride-matched): 140 -> 125spm, drop 122 -> 126.
chk('walk cadence 112 at cap (Drive60, was 107)', near(cadenceSpm('Walk_Loop', gaitRate('Walk_Loop', 1.6, false)), 112, 2));
chk('walk cadence bridge hi 140 @2.6', near(cadenceSpm('Walk_Loop', gaitRate('Walk_Loop', 2.6, false)), 140, 3));
chk('run base cadence 90 @2.6 (Drive93 warp, eff ~179)', near(cadenceSpm('Run_Loop', gaitRate('Run_Loop', 2.6, false)), 90, 3));
// Drive60 w01: engage is now a deliberate cadence STEP UP
// (walk 140 -> run eff 153 @2.6; 135 -> 151 @2.35 engage) —
// run must read distinct, not bridged into fast walk. Step
// bounded <=15% so the .38s crossfade absorbs it; drop @2.2
// walk 134 -> run 151 bounded <=13%.
// Drive67 lane02: engage step is a deliberate walk->jog jump
// (136 -> 164spm @2.35, +21%; human jog cadence, was 152
// bounding fast-walk). Bounded <=22% engage / <=19% drop so
// the .38s crossfade still absorbs it.
// Drive68 lane02: warp actually runs now (setRate preserves
// warpS; toe gate; CLIP_FLIGHT .90 effective). Measured FK
// cadence 173spm engage / 195 sprint vs law 176/202.
chk('engage cadence step up 20-32% (distinct jog, Drive68)',
  cadenceSpmAtSpeed('Run_Loop', 2.6) >=
    1.20 * cadenceSpmAtSpeed('Walk_Loop', 2.6) &&
  cadenceSpmAtSpeed('Run_Loop', 2.6) <=
    1.32 * cadenceSpmAtSpeed('Walk_Loop', 2.6));
chk('drop cadence step <=26% @2.2 (Drive68)',
  Math.abs(cadenceSpmAtSpeed('Walk_Loop', 2.2) -
    cadenceSpmAtSpeed('Run_Loop', 2.2)) <=
    .26 * cadenceSpmAtSpeed('Run_Loop', 2.2));
chk('run eff cadence jog/fragile/sprint 185/192/205 (Drive94)',
  near(cadenceSpmAtSpeed('Run_Loop', 3.0), 185, 3) &&
  near(cadenceSpmAtSpeed('Run_Loop', 3.6), 192, 3) &&
  near(cadenceSpmAtSpeed('Run_Loop', 4.6), 205, 3));
// Plant-lock budget: correction demand .806*|1.43-v/r| walk
// (62% stance of 1.30s loop), .084*|5.55-v/r| run (12% contact
// of .70s loop) must stay at the PLANT_MAX_CORR .22m cap across
// the bridge band — the raw skate above is absorbed, not free.
// Drive63: run demand is contact-warp-aware (sole speed and
// stance duration both scale by warp .80 in contact):
// .084*|5.55 - v/(r*.80)|, peaks .203 at the 5.0 sprint cap.
chk('bridge plant demand within .23m cap (warp-aware run)',
  [1.6, 2.0, 2.2, 2.6].every(v =>
    .806 * Math.abs(1.43 - v / gaitRate('Walk_Loop', v, false)) <= .23) &&
  [2.2, 2.35, 2.6, 3.0, 3.6, 4.6, 5.0].every(v =>
    plantDemandM('Run_Loop', v) <= .22)); // Drive93: governing fn, cap unchanged
chk('run stride cadence-derived .87@2.6 1.35@4.6 (Drive94)',
  near(footstepStride('Run_Loop', 2.6), .87, .03) &&
  near(footstepStride('Run_Loop', 4.6), 1.35, .03) &&
  footstepStride('Run_Loop') === 1.65);
chk('reverse run exact linear (no boost)',
  near(gaitRate('Run_Loop', -3, false), -3 / 5.55, 1e-9));
chk('sprint base cadence 130 @4.6 (eff 205 with warp, Drive94)', near(cadenceSpm('Run_Loop', gaitRate('Run_Loop', 4.6, false)), 130, 2));
chk('clamp hit bail walk', rateClampHit('Walk_Loop', 9));
chk('no clamp sprint', !rateClampHit('Run_Loop', 4.6));
chk('no clamp walk cap', !rateClampHit('Walk_Loop', 1.6));
// Drive43 arm equalisation + lean laws (pure; sweep proof is in
// personAnim.test.ts on the real hero.glb). Drive44 w03 gains
// .38/.28 (counter-yaw carries the hands, see heroGait.ts).
chk('arm boost amplifies L, damps R, anti-phase s (Drive96 gains)',
  near(heroArmBoost(.15, -.22, 1.1).l, -.233, .001) &&
  near(heroArmBoost(.15, -.22, 1.1).r, .009, .001) &&
  heroArmBoost(.15, -.22, 1.1).s === 1);
chk('arm boost pace-gated + reverse-safe',
  heroArmBoost(.15, -.22, .1).l === 0 &&
  heroArmBoost(.15, -.22, -1.1).l === heroArmBoost(.15, -.22, 1.1).l);
// Drive44 w03 counter-yaw: sign FK-verified (Y- = left shoulder
// forward when left hand forward, s>0), amplitude in human range
// (thorax +-2.5-4.5deg walk), split sums to total, neck counters
// at half, run larger than walk, pace-gated, antisymmetric.
chk('counter-yaw sign + human amplitude walk',
  (() => { const c = heroCounterYaw(.15, -.22, 1.1, false);
    const tot = c.spine + c.spine1 + c.spine2;
    return tot < 0 && Math.abs(tot) * 180 / Math.PI > 2.2 && // Drive60 total .042
      Math.abs(tot) * 180 / Math.PI < 4.5 &&
      Math.abs(c.spine2) > Math.abs(c.spine1) &&
      Math.abs(c.spine1) > Math.abs(c.spine) &&
      near(c.neck, -tot / 2, 1e-9); })());
chk('counter-yaw run > walk, pace-gated, antisymmetric',
  Math.abs(heroCounterYaw(.17, -.255, 1.1, true).spine2) >
    Math.abs(heroCounterYaw(.15, -.22, 1.1, false).spine2) &&
  heroCounterYaw(.15, -.22, .1, false).spine2 === 0 &&
  near(heroCounterYaw(-.15, .22, 1.1, false).spine2,
    -heroCounterYaw(.15, -.22, 1.1, false).spine2, 1e-9));
// Drive45 w03: hips component opposite thorax, followed phase
// overrides instant phase (trails through cycle), phase law pure.
chk('counter-yaw hips opposite thorax, follow override',
  (() => { const c = heroCounterYaw(.15, -.22, 1.1, false);
    const f = heroCounterYaw(.15, -.22, 1.1, false, .5);
    return c.hips > 0 && c.spine2 < 0 &&
      Math.abs(c.hips) * 180 / Math.PI < 1.6 &&
      near(f.spine2, c.spine2 / 2, 1e-9) &&
      near(f.hips, c.hips / 2, 1e-9) &&
      counterYawPhase(.15, -.22, 1.1, false) === 1 &&
      counterYawPhase(.15, -.22, .1, false) === 0; })());
// Drive96 lane-walk: heroLean is a correction against the
// clips' inherent trunk pitch (Walk ~4.7deg / Run ~12.1deg
// FK), not added lean on an upright clip — run values are
// spine extension. Totals FK-gated in drive96Walk.test.ts.
chk('lean correction walk/run/reverse bounded (Drive96)',
  near(heroLean(1.6, false), -.070, .002) &&
  near(heroLean(4.6, true), -.295, .002) && heroLean(5.0, true) === -.288 &&
  heroLean(2.35, true) < -.32 && heroLean(-1, false) === -.01);
// Drive37 W02 turn law: rest/walk/sprint caps, honest sprint arc.
// Drive44 w03 rest cap 1.9 -> 1.55 (stepping turn, see heroGait).
chk('turnCap rest', near(turnCap(0), 1.55));
chk('turnCap walk', near(turnCap(1.6), 2.2));
chk('turnCap sprint', near(turnCap(4.6), 1.35));
chk('turnCap reverse = forward', turnCap(-4.6) === turnCap(4.6));
chk('sprint turn R>3m', 4.6 / turnCap(4.6) > 3);
chk('sprint turn lat <0.7g', 4.6 * turnCap(4.6) / 9.81 < .7);
chk('yaw ease-in 7', yawAccelCap(0, 1.9) === 7);
chk('yaw stop 16', yawAccelCap(1.9, 0) === 16);
chk('yaw reversal 16', yawAccelCap(1.9, -1.9) === 16);
chk('release overshoot <7deg',
  turnCap(0) ** 2 / (2 * yawAccelCap(turnCap(0), 0)) * 180 / Math.PI < 7);
chk('shuffle at rest cap', near(shuffleSpeed(1.55), 1.116, .001));
chk('shuffle capped', shuffleSpeed(9) === 1.25);
chk('turn step <72deg (was 88 Drive43, 170 originally)',
  turnStepDeg(turnCap(0)) < 72 && turnStepDeg(turnCap(0)) > 50);
chk('bank sprint ~11.4deg (Drive67)', near(Math.abs(bankFor(1.35, 4.6)) * 180 / Math.PI, 11.4, .2));
chk('bank sign opposes yaw', bankFor(1, 1.6) < 0 && bankFor(-1, 1.6) > 0);
chk('bank capped .20 (Drive67)', Math.abs(bankFor(9, 9)) <= .20);

// Drive37 W02 start/stop: simulated stop distances, not constants.
const stopDist = (v0: number) => {
  let v = v0, d = 0; const dt = 1 / 240;
  while (v > 0) { d += v * dt; v = Math.max(0, v - footAccelCap(v, 0, false) * dt); }
  return d;
};
chk('walk stop 0.27-0.34m final plant (Drive79, was .21 freeze)', stopDist(1.6) > .27 && stopDist(1.6) < .34);
chk('sprint stop 1.45-1.75m (Drive79 walk-band tail)', stopDist(4.6) > 1.45 && stopDist(4.6) < 1.75);
chk('accel cap start 3.4 ~one step to walk cap (Drive79)', footAccelCap(0, 1.6, false) === 3.4);
chk('accel cap stop walk 4.2 / sprint 7.5 (Drive79)',
  footAccelCap(1.6, 0, false) === 4.2 && footAccelCap(4.6, 0, false) === 7.5);
chk('accel cap heavy', footAccelCap(0, 1.4, true) === 3.2);
chk('decel to walk cap', footAccelCap(4.6, 1.6, false) === 7);
chk('reverse brake cap', footAccelCap(1.6, -1.2, false) === 7);

// Drive37 W02 idle breath reach budget + run cadence honesty.
chk('breath full at 30mm', breathScaleFor(.03) === 1);
chk('breath tractor 8mm ~0.27', near(breathScaleFor(.008), .267, .01));
chk('breath floor inside clamp', breathScaleFor(-.01) === .15);
chk('cadence walk@2.6 ~140 (Drive53 bridge)',
  near(cadenceSpmAtSpeed('Walk_Loop', 2.6), 140, 3));
chk('cadence run eff @2.6 ~180 (Drive94 law+warp)',
  near(cadenceSpmAtSpeed('Run_Loop', 2.6), 180, 3));
chk('cadence run eff @sprint 4.6 ~205 (Drive94)', near(cadenceSpmAtSpeed('Run_Loop', 4.6), 205, 3));
chk('cadence idle 0', cadenceSpmAtSpeed('Idle_Loop', 0) === 0);

// Drive46 w04 counter-roll: opposes 55% of measured pelvis roll
// through spine + 18% neck; pace ramp; input clamp.
{
  const cr = heroCounterRoll(.07, 1.12); // ~4deg pelvis amp, walk cap
  const spineTotal = cr.spine + cr.spine1 + cr.spine2;
  chk('counter-roll spine opposes 50% pelvis (Drive96)', near(spineTotal, -.50 * .07, 1e-9));
  chk('counter-roll neck extra 16% (Drive96)', near(cr.neck, -.16 * .07, 1e-9));
  chk('counter-roll sign flips with pelvis',
    heroCounterRoll(-.07, 1.12).spine > 0 && cr.spine < 0);
  chk('counter-roll off at shuffle rate', heroCounterRoll(.07, .1).spine === 0);
  chk('counter-roll half pace mid-rate',
    near(heroCounterRoll(.07, .35).spine, cr.spine / 2, 1e-9));
  chk('counter-roll reverse same magnitude',
    near(heroCounterRoll(.07, -1.12).spine, cr.spine, 1e-9));
  chk('counter-roll input clamped',
    near(heroCounterRoll(.5, 1.12).spine, heroCounterRoll(.12, 1.12).spine, 1e-9));
}

// Drive47 w04 stance narrowing: mirrored thigh adduction
// (L Z- / R Z+ FK-probed), walk .06 pace-ramped, run flat .05
// so walk->run engage steps only .01 rad.
{
  const sn = heroStanceNarrow(1.12, false);
  chk('stance narrow mirrored signs walk stance (Drive60 .105)',
    near(sn.l, -.105, 1e-9) && near(sn.r, .105, 1e-9));
  chk('stance narrow off at shuffle rate',
    heroStanceNarrow(.1, false).l === 0);
  chk('stance narrow half pace mid-rate',
    near(heroStanceNarrow(.35, false).r, .0525, 1e-9));
  chk('stance narrow reverse same magnitude',
    near(heroStanceNarrow(-1.12, false).l, sn.l, 1e-9));
  // Drive60: run stance .145 (pace floor .85), swing .045 —
  // phase split asserted in Drive60 block below.
  chk('stance narrow run stance .145, pace floor .85',
    near(heroStanceNarrow(.47, true).r, .123, .001) &&
    near(heroStanceNarrow(.83, true).r, .145, 1e-9));
}

// Drive49 w04 run arm equalisation (Z offsets from centred hand
// differential; FK sweep proof in personAnim.test.ts Run block).
{
  // Left hand forward / right back (c=+.20) at sprint rate .83:
  // L Z- amplifies, R Z+ damps, equal magnitude, pace 1 (w02).
  const b = heroRunArmBoost(.42, .02, .83);
  chk('run arm boost signs + sprint magnitude (Drive96 gains)',
    near(b.l, -.470, .001) && near(b.r, -.190, .001));
  chk('run arm boost antisymmetric in phase',
    near(heroRunArmBoost(.02, .42, .83).l, -b.l, 1e-9) &&
    near(heroRunArmBoost(.02, .42, .83).r, -b.r, 1e-9));
  chk('run arm boost zero when hands level (no constant twist)',
    heroRunArmBoost(.22, .22, .83).l === 0 &&
    heroRunArmBoost(.22, .22, .83).r === 0);
  chk('run arm boost pace-gated + reverse-safe',
    heroRunArmBoost(.42, .02, .1).l === 0 &&
    near(heroRunArmBoost(.42, .02, -.83).l, b.l, 1e-9));
  // Drive51 w02: engage (rate .47) now carries most of the
  // correction (pace .80) instead of .29 — the baked asymmetry
  // is rate-invariant, so engage ratio was .75 (FK probe).
  chk('run arm boost engage carries correction (pace .80)',
    near(Math.abs(heroRunArmBoost(.42, .02, .47).l), .376, .002));
  chk('run arm boost differential clamped',
    near(heroRunArmBoost(2, -2, 1.1).l, -.705, 1e-9) &&
    near(heroRunArmBoost(2, -2, 1.1).r, -.285, 1e-9));
}

// Drive51 w02 pace ramp regression: clip pose amplitude is
// rate-invariant (FK raw sweep L .300/R .441m at every speed),
// so the life-law corrections must be mostly present at stroll
// speed, not only at rate 1. Old ramp: pace .25 at 0.5 m/s,
// composed ratio .73, shoulder yaw 1.9deg pp (frozen again).
{
  chk('gaitPace none below .15, full by .55, reverse-safe',
    gaitPace(.15) === 0 && gaitPace(.55) === 1 &&
    gaitPace(-.55) === 1 && near(gaitPace(.35), .5, 1e-9));
  const slow = gaitRate('Walk_Loop', .5, false);
  const cap = gaitRate('Walk_Loop', 1.6, false);
  // Drive53 w01: slow arm damp is common-mode, so the left
  // offset flips sign (net damp, not boost) while staying
  // comparable in magnitude; sweep proof in personAnim.test.ts.
  // Drive96: with the upright-trunk L gain the left offset no
  // longer flips sign at slow rate; assert it is damped to
  // under half its cap magnitude instead (FK sweep proof in
  // personAnim Drive53: .25-.30m at 0.5 m/s).
  chk('slow walk 0.5 arm damp net-damps both hands',
    Math.abs(heroArmBoost(.15, -.22, slow).l)
      < .5 * Math.abs(heroArmBoost(.15, -.22, cap).l) &&
    heroArmBoost(.15, -.22, slow).r > heroArmBoost(.15, -.22, cap).r &&
    heroArmBoost(.15, -.22, 1.1).l < 0);
  chk('slow walk 0.5 counter-yaw phase >=65% of cap (was 25%)',
    counterYawPhase(.15, -.22, slow, false) >=
      .65 * counterYawPhase(.15, -.22, cap, false));
  chk('walk 0.8 full correction (was pace .52)',
    gaitPace(gaitRate('Walk_Loop', .8, false)) === 1);
  chk('run engage 2.6 pace >=.75 (was .29)',
    gaitPace(gaitRate('Run_Loop', 2.6, false)) >= .75);
}

// Drive56 w05 arm width: upperarm X offsets adduct L / abduct R
// (FK signs + composed gap 76->36mm in heroGait.ts/personAnim).
{
  const aw = heroArmWidth(1.088); // walk cap rate, pace 1
  chk('arm width adducts BOTH arms at walk cap (Drive60)',
    near(aw.l, -.26, 1e-9) && near(aw.r, -.17, 1e-9));
  chk('arm width pace-gated + reverse-safe',
    heroArmWidth(.1).l === 0 && heroArmWidth(.1).r === 0 &&
    near(heroArmWidth(-1.088).l, aw.l, 1e-9) &&
    near(heroArmWidth(.35).l, aw.l / 2, 1e-9));
}

// Drive57 w01 brisk-walk cadence bump + lean: cap/brisk cadence
// up, step shorter, engage/drop bridge untouched, plant demand
// inside budget across the whole band, rate monotonic 0..4.
{
  chk('brisk cadence 112@cap 128@1.8 133@2.0 (Drive60)',
    near(cadenceSpmAtSpeed('Walk_Loop', 1.6), 112, 2) &&
    near(cadenceSpmAtSpeed('Walk_Loop', 1.8), 128, 2) &&
    near(cadenceSpmAtSpeed('Walk_Loop', 2.0), 133, 2));
  chk('brisk step .86@cap .85@1.8 (Drive60)',
    near(footstepStride('Walk_Loop', 1.6), .86, .02) &&
    near(footstepStride('Walk_Loop', 1.8), .85, .02));
  chk('authored speed exact (bump smoothstepped in)',
    near(gaitRate('Walk_Loop', 1.43, false), 1, 1e-9));
  chk('engage step 136 walk -> 176 run eff @2.35 (Drive68)',
    near(cadenceSpmAtSpeed('Walk_Loop', 2.35), 136, 3) &&
    near(cadenceSpmAtSpeed('Run_Loop', 2.35), 176, 3));
  chk('plant demand <=.13 across brisk band 1.43..2.2 (cap .22)',
    [1.43, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.2].every(v =>
      .806 * Math.abs(1.43 - v / gaitRate('Walk_Loop', v, false)) <= .13));
  chk('rate monotonic 0..4 (no cadence plateau reversal)',
    (() => { let p = -1;
      for (let v = 0; v <= 4; v += .02) {
        const r = gaitRate('Walk_Loop', v, false);
        if (r < p) return false; p = r; } return true; })());
  chk('reverse brisk symmetric',
    near(gaitRate('Walk_Loop', -1.6, false),
      -gaitRate('Walk_Loop', 1.6, false), 1e-9));
  // Drive96: totals must include clip-inherent trunk pitch
  // (CLIP_TRUNK_LEAN_*); the old form omitted it and read
  // 3.4/8.2deg while the screen showed 6.2/16.7deg.
  // Trunk response is ~1/3 of the law value (spine split,
  // heroGait Drive96 note), hence heroLean/3 in the totals.
  chk('lean totals incl clip+group: walk cap ~4deg, sprint ~9deg',
    near((heroLean(1.6, false) / 3 + .081 + .012) * 180 / Math.PI, 4.0, .3) &&
    near((heroLean(5.0, true) / 3 + .212 + .045) * 180 / Math.PI, 9.2, .3));
}

// Drive58 w06 duck-walk + distinct run (FK proof in
// personAnim.test.ts Drive58 block; pure-law metrics here).
{
  // Swing gate: stance ankle low = off, swing = on, run
  // recovery fold (ankle >.6) = off again.
  chk('swing gate stance/swing/recovery',
    heroSwingGate(.13) === 0 && heroSwingGate(.28) === 1 &&
    heroSwingGate(.64) === 0 && heroSwingGate(.20) > .3 &&
    heroSwingGate(.20) < .7);
  // Dorsiflexion cancels pointed swing toe (pitch -1.35 rad)
  // toward target, capped; stance pitch/height untouched.
  chk('dorsiflex walk swing ~-.62 cap, toe-up sign',
    near(heroFootDorsiflex(-1.35, .28, 1.12, false), -.62, .01));
  chk('dorsiflex stance untouched (push-off preserved)',
    heroFootDorsiflex(-1.2, .13, 1.12, false) === 0 &&
    heroFootDorsiflex(-.1, .28, 1.12, false) === 0);
  chk('dorsiflex run recovery fold untouched',
    heroFootDorsiflex(-1.1, .64, .83, true) === 0);
  chk('dorsiflex pace-gated + reverse-safe',
    heroFootDorsiflex(-1.35, .28, .1, false) === 0 &&
    near(heroFootDorsiflex(-1.35, .28, -1.12, false),
      heroFootDorsiflex(-1.35, .28, 1.12, false), 1e-9));
  // Hip yaw: base progression + swing tracking, pace-gated.
  chk('hip yaw walk base .065 swing .125, run .07/.12 (Drive60)',
    near(heroHipYaw(.13, 1.12, false), .065, 1e-9) &&
    near(heroHipYaw(.28, 1.12, false), .125, 1e-9) &&
    near(heroHipYaw(.13, .83, true), .01, 1e-9) &&
    near(heroHipYaw(.30, .83, true), .06, 1e-9) &&
    heroHipYaw(.28, .1, false) === 0);
  // Knee drive: run thigh -.24 mid-drive, zero at strike
  // (ankle ahead) and in stance; walk smaller, shin flexes
  // while trailing.
  chk('knee drive run thigh -.38, walk -.10 (Drive63)',
    near(heroKneeDrive(.30, -.1, .83, true).thigh, -.38, .01) &&
    near(heroKneeDrive(.30, -.1, 1.12, false).thigh, -.10, .01));
  chk('knee drive off at strike + stance (plant unchanged)',
    Math.abs(heroKneeDrive(.22, .45, .83, true).thigh) < .01 &&
    heroKneeDrive(.13, -.1, .83, true).thigh === 0);
  chk('shin flex trailing swing, off ahead',
    heroKneeDrive(.28, -.3, 1.12, false).shin > .1 &&
    heroKneeDrive(.28, .3, 1.12, false).shin === 0);
  // Distinct run: engage bridge, sprint cadence/stride/skate
  // at the new 5.0 cap, accel burst above walk cap.
  chk('engage step 136->176spm eff @2.35 (Drive68 distinct jog)',
    near(cadenceSpmAtSpeed('Walk_Loop', 2.35), 136, 3) &&
    near(cadenceSpmAtSpeed('Run_Loop', 2.35), 176, 3) &&
    cadenceSpmAtSpeed('Run_Loop', 2.35) <=
      1.32 * cadenceSpmAtSpeed('Walk_Loop', 2.35));
  chk('sprint 5.0: eff cadence ~210, stride ~1.43, skate raw <32 plant-absorbed',
    near(cadenceSpmAtSpeed('Run_Loop', 5.0), 210, 3) &&
    near(footstepStride('Run_Loop', 5.0), 1.43, .04) &&
    skatePct('Run_Loop', 5.0) < 32);
  chk('run stride/cadence distinct from walk cap (>1.65x stride, Drive68)',
    footstepStride('Run_Loop', 5.0) >
      1.65 * footstepStride('Walk_Loop', 1.6) &&
    cadenceSpmAtSpeed('Run_Loop', 5.0) >
      1.6 * cadenceSpmAtSpeed('Walk_Loop', 1.6));
  chk('accel burst above walk cap, start unchanged',
    footAccelCap(2.5, 5.0, false) === 7 &&
    footAccelCap(0, 5.0, false) === 3.4 &&
    footAccelCap(2.5, 5.0, true) === 3.2);
  chk('plant demand inside cap at new engage/drop',
    .806 * Math.abs(1.43 - 2.35 / gaitRate('Walk_Loop', 2.35, false)) <= .23 &&
    plantDemandM('Run_Loop', 2.35) <= .22 &&
    plantDemandM('Run_Loop', 5.0) <= .22); // Drive93 governing fn
}

// Drive60 w01 duck round 2 + jump/crouch pure laws (FK proof
// in personAnim.test.ts Drive60 block).
{
  // Phase-dependent ankle separation: stance hard, swing soft,
  // folded recovery leg stays swing-soft (no high fade-out).
  chk('stance narrow phase split walk .105/.030, run .145/.045',
    near(heroStanceNarrow(1.16, false, .13).r, .105, 1e-9) &&
    near(heroStanceNarrow(1.16, false, .30).r, .030, 1e-9) &&
    near(heroStanceNarrow(.9, true, .13).r, .145, 1e-9) &&
    near(heroStanceNarrow(.9, true, .60).r, .045, 1e-9));
  // Pelvis damp signs/magnitudes (yaw +k FK-verified).
  const pd = heroPelvisDamp(.03, -.14, .07, 1.16, false);
  chk('pelvis damp opposes sway/yaw/roll, pace-gated',
    near(pd.dx, -.0105, 1e-9) && near(pd.yaw, -.056, 1e-9) &&
    near(pd.roll, -.014, 1e-9) &&
    heroPelvisDamp(.03, -.14, .07, .1, false).dx === 0);
  // Drive66 lane01 bob speed-scaling: deviation-only delta,
  // k .50 slow walk / .05 brisk+sprint / .38 jog engage.
  // pp after: walk .5 20mm, 1.6 38mm; run 2.35 55mm, 5.0 85mm
  // (was 40mm every walk speed, 89mm every run speed).
  // Drive93: run bob anti-phase in clip, k>1 inverts it
  // (contact-side dy clamp -.055 engage, -.0498 sprint;
  // trough dev -.046 lifts +.07 clamp). Walk pins unchanged.
  chk('bob damp walk + run inversion + sprint drop (Drive66/93/94)',
    near(heroBobDamp(.892, .5, false), -.010, 1e-9) &&
    near(heroBobDamp(.892, 1.6, false), -.001, 1e-9) &&
    near(heroBobDamp(.9165, 2.35, true), -.0556, 1e-3) &&
    near(heroBobDamp(.9165, 5.0, true), -.0948, 1e-3) &&
    near(heroBobDamp(.826, 2.35, true), .07, 1e-9) &&
    heroBobDamp(.872, .5, false) === 0 &&
    near(heroBobDamp(.5, .5, false), .030, 1e-9) &&
    heroBobDamp(.892, -.5, false) === heroBobDamp(.892, .5, false));
  // Drive63 flight warp at sprint: contact .80, both airborne
  // 1.60, cycle-avg 1.356, airborne fraction 69.5% (was 79%).
  // Drive68: toe gate band .055-.085; CLIP_FLIGHT .90 is the
  // effective gate-open phase fraction (measured FK), so the
  // formula fraction .818 overstates measured both-airborne
  // 65.7% sprint / 52% engage — formula is a rate-law input,
  // not a measured airborne claim.
  // Drive93: sprint flight warp 1.60 -> 2.00, model fraction
  // .818 -> .677 (FK both-air .632 -> .554, drive93Run).
  chk('flight warp contact/flight/avg/fraction (Drive94 sprint)',
    heroFlightWarp(.025, .20) === .40 &&
    near(heroFlightWarp(.12, .20), 2.60, 1e-9) &&
    near(RUN_WARP_AVG, 1.546, .01) &&
    near(RUN_FLIGHT_FRACTION, .521, .01));
  // Drive64 lane06: warp spends idle jog plant budget —
  // airborne fraction 57.4% at engage, 62.8% @3.6, 69.5%
  // sprint; contact/foot 168ms engage (was 120), cadence and
  // stride targets unchanged, demand inside .22 everywhere.
  chk('jog warp endpoints (Drive94, warp live)',
    near(runWarpAtSpeed(2.35).flightFraction, .480, .01) &&
    near(runWarpAtSpeed(3.6).flightFraction, .497, .01) &&
    near(runWarpAtSpeed(5.0).flightFraction, .521, .01) &&
    near(heroFlightWarp(.12, .20, 2.35), 3.60, 1e-9) &&
    near(heroFlightWarp(.025, .20, 2.35), .48, 1e-9));
  // Measured FK (probe, personMesh translating): contact
  // 168ms engage / 107 sprint, both-airborne 52% / 65.7%,
  // cadence 173 / 195spm. Law cadence asserted here.
  chk('jog contact/cadence law (Drive94 measured FK in REPORT)',
    near(cadenceSpmAtSpeed('Run_Loop', 2.35), 176, 3) &&
    near(cadenceSpmAtSpeed('Run_Loop', 3.6), 192, 3) &&
    near(footstepStride('Run_Loop', 3.6), 1.12, .03));
  chk('warp demand inside plant cap whole band (Drive93)',
    [2.0, 2.35, 3.0, 3.6, 4.6, 5.0].every(v =>
      plantDemandM('Run_Loop', v) <= .22));
  chk('run base rate monotonic 2..5 (Drive64)',
    (() => { let p = -1;
      for (let v = 2; v <= 5; v += .1) {
        const r = gaitRate('Run_Loop', v, false);
        if (r < p) return false; p = r; } return true; })());
  // Elbow flex grows with hand forward, never negative.
  chk('elbow flex forward>back, run oscillation only',
    heroElbowFlex(.2, 1.16, false) > heroElbowFlex(-.2, 1.16, false) &&
    heroElbowFlex(-.2, 1.16, false) >= 0 &&
    heroElbowFlex(-.2, .9, true) === 0 &&
    heroElbowFlex(.2, .9, true) > 0);
  // Arm width run = 85% of walk, both adduct.
  chk('arm width run 85%, both adduct',
    near(heroArmWidth(.9, true).l, -.221, .001) &&
    heroArmWidth(.9, true).r < 0);
  // Jump: apex .40-.48m, airtime .55-.65s, land weight set,
  // buffer+coyote, no jump when canJump false, crouch ramp.
  const jc = createJumpCrouch();
  stepJumpCrouch(jc, 1 / 60, true, false, true);
  let apex = 0, t = 0;
  while (jc.air && t < 2) { stepJumpCrouch(jc, 1 / 60, false, false, true);
    apex = Math.max(apex, jc.y); t += 1 / 60; }
  chk('jump apex/airtime/land (GTA hop)',
    apex > .40 && apex < .48 && t > .5 && t < .7 && jc.land > .5 &&
    jc.y === 0 && !jc.air);
  const jc2 = createJumpCrouch();
  stepJumpCrouch(jc2, 1 / 60, true, false, false);
  chk('no jump when canJump false (seated/dlg/grasp)',
    !jc2.air && jc2.y === 0);
  const jc3 = createJumpCrouch();
  for (let i = 0; i < 30; i++) stepJumpCrouch(jc3, 1 / 60, false, true, true);
  const crouched = jc3.crouch;
  for (let i = 0; i < 30; i++) stepJumpCrouch(jc3, 1 / 60, false, false, true);
  chk('crouch ramps in ~.2s and out', crouched > .95 && jc3.crouch < .05);
  chk('crouch/air pose magnitudes bounded',
    // Drive82 lane12 FK: hipsDrop -.27 sank sole ~-.145m, past
    // the +-40mm ground-IK clamp; -.19/-.92/1.08/foot -.16
    // puts sole ~-.033m (IK-replantable), flat sole.
    heroCrouchPose(1).hipsDrop === -.19 &&
    heroCrouchPose(1).foot === -.16 &&
    heroCrouchPose(0).thigh === 0 &&
    // Drive79: standing = symmetric, moving apex = scissor.
    heroAirPose(1, 3, 0).thighL === heroAirPose(1, 3, 0).thighR &&
    Math.abs(heroAirPose(1, 0, 4).thighL) > Math.abs(heroAirPose(1, 0, 4).thighR) &&
    heroAirPose(1, 4.35, 4).elbow > 0 &&
    heroAirPose(1, 4.35, 4).foot > 0 && heroAirPose(1, -4.35, 4).foot < 0 &&
    heroAirPose(1, 4.35, 4).armOut < heroAirPose(1, 4.35, 0).armOut &&
    heroAirPose(0, 4.35, 4).thighL === 0);
  // Drive82 lane12 extension channel: extend (vy +4.35) legs
  // straighter/trailing than apex tuck, brace (vy -4.35) legs
  // reach down (shin straighter than tuck, dorsiflex), arms
  // swing forward both ends (armBack restored — Drive81 lane07
  // comment had swallowed the field), apex = old tuck, and
  // channels continuous in vy (no pose pop mid-arc).
  const extP = heroAirPose(1, 4.35, 0), apexP = heroAirPose(1, 0, 0),
    brcP = heroAirPose(1, -4.35, 0);
  let airCont = true;
  for (let vy = 4.35; vy > -4.35; vy -= .25) {
    const p0 = heroAirPose(1, vy, 0), p1 = heroAirPose(1, vy - .25, 0);
    for (const kk of ['thighL', 'shinL', 'armBack', 'foot', 'spine'] as const)
      if (Math.abs(p0[kk] - p1[kk]) > .12) airCont = false;
  }
  chk('jump extension channel extend/tuck/brace',
    extP.thighL > .1 && extP.shinL < .2 && extP.foot > .4 &&
    apexP.thighL === -.55 && apexP.shinL === .75 &&
    brcP.shinL < apexP.shinL && brcP.foot < -.2 &&
    extP.armBack < -.35 && brcP.armBack < -.2 &&
    Math.abs(apexP.armBack) < .01 && airCont);
}

// Drive65 laneE: carrying must not kill warp/leg/pelvis laws.
// Old single (1-carryWeight) gate: delivery run 82% airborne,
// 129spm / 2.14m stride at 4.6 carry cap (110 / 1.97 fragile).
// Split weights keep leg full, arms off (carry IK), trunk
// 40%, lean carry-owned.
{
  const unladen = heroGaitWeights(0, 1, 0);
  const carry = heroGaitWeights(0, 1, 1);
  chk('gait weights unladen all full',
    unladen.leg === 1 && unladen.arm === 1 &&
    unladen.trunk === 1 && unladen.lean === 1);
  chk('gait weights carrying: leg/lean full (Drive125 #2), arm off, trunk .4',
    carry.leg === 1 && carry.arm === 0 && carry.lean === 1 &&
    near(carry.trunk, .4, 1e-9));
  chk('gait weights seated/idle gate everything',
    heroGaitWeights(0, 0, 0).leg === 0 &&
    heroGaitWeights(1, 1, 1).leg === 0 &&
    heroGaitWeights(1, 1, 0).arm === 0);
  chk('gait weights partial carry blends arm/trunk only',
    near(heroGaitWeights(0, 1, .5).arm, .5, 1e-9) &&
    near(heroGaitWeights(0, 1, .5).trunk, .7, 1e-9) &&
    heroGaitWeights(0, 1, .5).leg === 1);
  // With warp live while carrying, carry-cap cadence/stride/
  // airborne are the warped-law values, not the raw clip's.
  chk('carry run cadence/stride/airborne = warped law',
    carry.leg > .99 &&
    near(cadenceSpmAtSpeed('Run_Loop', 4.6), 205, 3) &&
    near(footstepStride('Run_Loop', 4.6), 1.35, .03) &&
    near(runWarpAtSpeed(4.6).flightFraction, .518, .01) &&
    near(cadenceSpmAtSpeed('Run_Loop', 3.6), 192, 3) &&
    near(runWarpAtSpeed(3.6).flightFraction, .497, .01));
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const assetsSrc = readFileSync(
    new URL('./assets.ts', import.meta.url), 'utf8');
  chk('assets wires split gait weights (old carry gate gone)',
    assetsSrc.includes('heroGaitWeights(idleW, lifeAmp, carryWeight)') &&
    !assetsSrc.includes(
      'const w = (1 - idleW) * lifeAmp * (1 - carryWeight)'));
  // Drive68 lane02 regression: setRate must preserve warpS or
  // main.ts setRate->update order kills the flight warp again.
  chk('assets setRate preserves flight warp (Drive68)',
    assetsSrc.includes('act.timeScale = gaitRate * warpS') &&
    assetsSrc.includes('heroFlightWarp(legMeas[0].toeH'));
}

// Drive67 lane02 walk/run envelope: plant demand (residual
// slide = demand - .22 cap) across the whole band, turn bank
// by speed, cadence monotonic run band.
{
  chk('plant demand <=.22 run band, <=.23 walk band (Drive67)',
    [2.0, 2.35, 2.6, 3.0, 3.3, 3.6, 4.0, 4.6, 5.0].every(v =>
      plantDemandM('Run_Loop', v) <= .22) &&
    [.5, .8, 1.0, 1.43, 1.6, 2.0, 2.35].every(v =>
      plantDemandM('Walk_Loop', v) <= .23) &&
    plantDemandM('Idle_Loop', 1) === 0);
  // Drive93 demand proxy refit (excursion mismatch, eff
  // warp): peaks .082 mid-band, FK slide asserted drive93Run.
  chk('plant demand fitted excursion, inside cap (Drive94)',
    near(plantDemandM('Run_Loop', 3.6), .163, .01) &&
    plantDemandM('Run_Loop', 2.35) < .15 &&
    plantDemandM('Run_Loop', 5.0) < .22);
  chk('bank by speed at turn cap 6.5/8.6/11.5deg (Drive67)',
    near(Math.abs(bankFor(turnCap(1.6), 1.6)) * 180 / Math.PI, 6.5, .3) &&
    near(Math.abs(bankFor(turnCap(2.35), 2.35)) * 180 / Math.PI, 8.6, .3) &&
    near(Math.abs(bankFor(turnCap(5.0), 5.0)) * 180 / Math.PI, 11.5, .3));
  chk('run cadence monotonic 2..5, step monotonic (Drive67)',
    (() => { let pc = -1, ps = -1;
      for (let v = 2; v <= 5; v += .1) {
        const c = cadenceSpmAtSpeed('Run_Loop', v);
        const st = footstepStride('Run_Loop', v);
        if (c < pc || st < ps) return false; pc = c; ps = st; }
      return true; })());
  chk('flight fraction model near human band (Drive94)',
    runWarpAtSpeed(2.35).flightFraction < .50 &&
    runWarpAtSpeed(3.0).flightFraction < .51 &&
    runWarpAtSpeed(5.0).flightFraction > .48 &&
    runWarpAtSpeed(5.0).flightFraction < .56);
}

// Drive87 jump clip-rate damp rides eased air weight.
chk('airRateDamp endpoints + clamp (Drive87)',
  airRateDamp(0) === 1 && near(airRateDamp(1), .35, 1e-9)
  && airRateDamp(-1) === 1 && near(airRateDamp(2), .35, 1e-9)
  && near(airRateDamp(.5), .675, 1e-9));
// Drive89 fade/phase: engage walk136->run164spm, durations
// 1.30/.70, effective rates = cadence/2 * duration.
{
  const wR = 136 / 120 * 1.30, rR = 164 / 120 * .70;
  const off = gaitFadePhaseOffsetS(1.30, wR, .70, rR);
  const drift = (164 - 136) / 120 * GAIT_FADE_S; // cycles
  chk('gait fade .24s + half-drift pre-offset (Drive89)',
    GAIT_FADE_S === .24 && off < 0
    && near(-off / .70, drift / 2, 1e-9)
    && drift < .06); // max phase err .028cyc=.056 step
  chk('gait fade offset reverses on drop, guards bad input',
    gaitFadePhaseOffsetS(.70, rR, 1.30, wR) > 0
    && gaitFadePhaseOffsetS(0, 1, .7, 1) === 0
    && gaitFadePhaseOffsetS(1.3, NaN, .7, 1) === 0);
}
console.log(`heroGait: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
