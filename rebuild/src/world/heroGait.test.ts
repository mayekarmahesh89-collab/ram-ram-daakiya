declare const process: any;
// heroGait.test.ts — Drive32 w07. Run: node --experimental-strip-types
import { gaitFor, gaitRate, liftFor, stanceGroundY, footstepStride,
  skatePct, cadenceSpm, rateClampHit, turnCap, yawAccelCap, shuffleSpeed, bankFor, footAccelCap,
  breathScaleFor, turnStepDeg, cadenceSpmAtSpeed, heroArmBoost, heroArmWidth, heroRunArmBoost, heroCounterYaw, counterYawPhase, heroLean, heroCounterRoll, heroStanceNarrow, gaitPace,
  WALK_AUTHORED, RUN_AUTHORED } from './heroGait.ts';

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
chk('walk carries 2.5', gaitFor('Walk_Loop', 2.5, 2.5, false) === 'Walk_Loop');
chk('walk->run 2.7', gaitFor('Walk_Loop', 2.7, 2.7, false) === 'Run_Loop');
chk('run sticky 2.3 (class-B 3.0 stable in Run)',
  gaitFor('Run_Loop', 3.0, 3.0, false) === 'Run_Loop' &&
  gaitFor('Run_Loop', 2.3, 2.3, false) === 'Run_Loop');
chk('run->walk 2.1', gaitFor('Run_Loop', 2.1, 2.1, false) === 'Walk_Loop');

// Rates: walk cap, sprint compromise, reverse, dialogue.
chk('walk cap rate (Drive57 brisk bump)', near(gaitRate('Walk_Loop', 1.6, false), 1.157, .01));
chk('sprint rate .83', near(gaitRate('Run_Loop', 4.6, false), .83, .01));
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
chk('walk skate small at cap (bump, plant-absorbed)', skatePct('Walk_Loop', 1.6) < 5);
chk('slow raw skate bounded (plant absorbs)',
  skatePct('Walk_Loop', .5) < 26 && skatePct('Walk_Loop', 1.0) < 13);
chk('sprint skate ~0% median', skatePct('Run_Loop', 4.6) < 2);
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
chk('walk stride at cap ~.89 (Drive57 bump)', near(footstepStride('Walk_Loop', 1.6), .90, .02));
chk('run stride', footstepStride('Run_Loop') === 1.94);

// Drive53 w01 cadence bridge at the 2.6 engage (was 189->92 @3.0,
// 167->80 @2.6 stride-matched): 140 -> 125spm, drop 122 -> 126.
chk('walk cadence 107 at cap (Drive57, was 100)', near(cadenceSpm('Walk_Loop', gaitRate('Walk_Loop', 1.6, false)), 107, 2));
chk('walk cadence bridge hi 140 @2.6', near(cadenceSpm('Walk_Loop', gaitRate('Walk_Loop', 2.6, false)), 140, 3));
chk('run cadence bridge lo 125 @2.6', near(cadenceSpm('Run_Loop', gaitRate('Run_Loop', 2.6, false)), 125, 3));
chk('engage cadence drop <=15% (was 52%)',
  cadenceSpmAtSpeed('Run_Loop', 2.6) >= .85 * cadenceSpmAtSpeed('Walk_Loop', 2.6));
chk('drop cadence step <=8% @2.2',
  Math.abs(cadenceSpmAtSpeed('Walk_Loop', 2.2) -
    cadenceSpmAtSpeed('Run_Loop', 2.2)) <=
    .08 * cadenceSpmAtSpeed('Run_Loop', 2.2));
chk('run cadence jog/fragile/sprint 129/134/142',
  near(cadenceSpmAtSpeed('Run_Loop', 3.0), 129, 3) &&
  near(cadenceSpmAtSpeed('Run_Loop', 3.6), 134, 3) &&
  near(cadenceSpmAtSpeed('Run_Loop', 4.6), 142, 2));
// Plant-lock budget: correction demand .806*|1.43-v/r| walk
// (62% stance of 1.30s loop), .084*|5.55-v/r| run (12% contact
// of .70s loop) must stay at the PLANT_MAX_CORR .22m cap across
// the bridge band — the raw skate above is absorbed, not free.
chk('bridge plant demand within .23m cap',
  [1.6, 2.0, 2.2, 2.6].every(v =>
    .806 * Math.abs(1.43 - v / gaitRate('Walk_Loop', v, false)) <= .23) &&
  [2.2, 2.6, 3.0, 3.6, 4.6].every(v =>
    .084 * Math.abs(5.55 - v / gaitRate('Run_Loop', v, false)) <= .23));
chk('run stride cadence-derived 1.25@engage 1.94@sprint',
  near(footstepStride('Run_Loop', 2.6), 1.25, .03) &&
  near(footstepStride('Run_Loop', 4.6), 1.94, .03) &&
  footstepStride('Run_Loop') === 1.94);
chk('reverse run exact linear (no boost)',
  near(gaitRate('Run_Loop', -3, false), -3 / 5.55, 1e-9));
chk('sprint cadence 142', near(cadenceSpm('Run_Loop', gaitRate('Run_Loop', 4.6, false)), 142, 2));
chk('clamp hit bail walk', rateClampHit('Walk_Loop', 9));
chk('no clamp sprint', !rateClampHit('Run_Loop', 4.6));
chk('no clamp walk cap', !rateClampHit('Walk_Loop', 1.6));
// Drive43 arm equalisation + lean laws (pure; sweep proof is in
// personAnim.test.ts on the real hero.glb). Drive44 w03 gains
// .38/.28 (counter-yaw carries the hands, see heroGait.ts).
chk('arm boost amplifies L, damps R, anti-phase s',
  near(heroArmBoost(.15, -.22, 1.1).l, -.057, .001) &&
  near(heroArmBoost(.15, -.22, 1.1).r, .0616, .001) &&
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
    return tot < 0 && Math.abs(tot) * 180 / Math.PI > 2.5 &&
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
chk('lean walk/run/reverse bounded (Drive57 brisk lean)',
  near(heroLean(1.6, false), .042, .002) &&
  heroLean(4.6, true) === .065 && heroLean(-1, false) === -.01);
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
chk('bank sprint ~7.8deg', near(Math.abs(bankFor(1.35, 4.6)) * 180 / Math.PI, 7.8, .2));
chk('bank sign opposes yaw', bankFor(1, 1.6) < 0 && bankFor(-1, 1.6) > 0);
chk('bank capped', Math.abs(bankFor(9, 9)) <= .16);

// Drive37 W02 start/stop: simulated stop distances, not constants.
const stopDist = (v0: number) => {
  let v = v0, d = 0; const dt = 1 / 240;
  while (v > 0) { d += v * dt; v = Math.max(0, v - footAccelCap(v, 0, false) * dt); }
  return d;
};
chk('walk stop 0.18-0.26m (was 0.14)', stopDist(1.6) > .18 && stopDist(1.6) < .26);
chk('sprint stop 1.25-1.6m (was 1.18)', stopDist(4.6) > 1.25 && stopDist(4.6) < 1.6);
chk('accel cap start', footAccelCap(0, 1.6, false) === 5.5);
chk('accel cap heavy', footAccelCap(0, 1.4, true) === 3.2);
chk('decel to walk cap', footAccelCap(4.6, 1.6, false) === 7);
chk('reverse brake cap', footAccelCap(1.6, -1.2, false) === 7);

// Drive37 W02 idle breath reach budget + run cadence honesty.
chk('breath full at 30mm', breathScaleFor(.03) === 1);
chk('breath tractor 8mm ~0.27', near(breathScaleFor(.008), .267, .01));
chk('breath floor inside clamp', breathScaleFor(-.01) === .15);
chk('cadence walk@2.6 ~140 (Drive53 bridge)',
  near(cadenceSpmAtSpeed('Walk_Loop', 2.6), 140, 3));
chk('cadence run@2.6 ~125 (Drive53 bridge)',
  near(cadenceSpmAtSpeed('Run_Loop', 2.6), 125, 3));
chk('cadence run@sprint ~142', near(cadenceSpmAtSpeed('Run_Loop', 4.6), 142, 2));
chk('cadence idle 0', cadenceSpmAtSpeed('Idle_Loop', 0) === 0);

// Drive46 w04 counter-roll: opposes 55% of measured pelvis roll
// through spine + 18% neck; pace ramp; input clamp.
{
  const cr = heroCounterRoll(.07, 1.12); // ~4deg pelvis amp, walk cap
  const spineTotal = cr.spine + cr.spine1 + cr.spine2;
  chk('counter-roll spine opposes 55% pelvis', near(spineTotal, -.55 * .07, 1e-9));
  chk('counter-roll neck extra 18%', near(cr.neck, -.18 * .07, 1e-9));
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
  chk('stance narrow mirrored signs walk cap',
    near(sn.l, -.06, 1e-9) && near(sn.r, .06, 1e-9));
  chk('stance narrow off at shuffle rate',
    heroStanceNarrow(.1, false).l === 0);
  chk('stance narrow half pace mid-rate',
    near(heroStanceNarrow(.35, false).r, .03, 1e-9));
  chk('stance narrow reverse same magnitude',
    near(heroStanceNarrow(-1.12, false).l, sn.l, 1e-9));
  chk('stance narrow run flat .05 (engage step .01)',
    near(heroStanceNarrow(.47, true).r, .05, 1e-9) &&
    near(heroStanceNarrow(.83, true).r, .05, 1e-9) &&
    Math.abs(heroStanceNarrow(1.82, false).r -
      heroStanceNarrow(.47, true).r) <= .011);
}

// Drive49 w04 run arm equalisation (Z offsets from centred hand
// differential; FK sweep proof in personAnim.test.ts Run block).
{
  // Left hand forward / right back (c=+.20) at sprint rate .83:
  // L Z- amplifies, R Z+ damps, equal magnitude, pace 1 (w02).
  const b = heroRunArmBoost(.42, .02, .83);
  chk('run arm boost signs + sprint magnitude',
    near(b.l, -.12, .001) && near(b.r, .12, .001));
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
    near(Math.abs(heroRunArmBoost(.42, .02, .47).l), .096, .002));
  chk('run arm boost differential clamped',
    near(heroRunArmBoost(2, -2, 1.1).l, -.18, 1e-9) &&
    near(heroRunArmBoost(2, -2, 1.1).r, .18, 1e-9));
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
  chk('slow walk 0.5 arm damp net-damps both hands',
    heroArmBoost(.15, -.22, slow).l > 0 &&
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
  chk('arm width signs + magnitude at walk cap',
    near(aw.l, -.055, 1e-9) && near(aw.r, .035, 1e-9));
  chk('arm width pace-gated + reverse-safe',
    heroArmWidth(.1).l === 0 && heroArmWidth(.1).r === 0 &&
    near(heroArmWidth(-1.088).l, aw.l, 1e-9) &&
    near(heroArmWidth(.35).l, aw.l / 2, 1e-9));
}

// Drive57 w01 brisk-walk cadence bump + lean: cap/brisk cadence
// up, step shorter, engage/drop bridge untouched, plant demand
// inside budget across the whole band, rate monotonic 0..4.
{
  chk('brisk cadence 107@cap 124@1.8 130@2.0 (was 100/109/118)',
    near(cadenceSpmAtSpeed('Walk_Loop', 1.6), 107, 2) &&
    near(cadenceSpmAtSpeed('Walk_Loop', 1.8), 124, 2) &&
    near(cadenceSpmAtSpeed('Walk_Loop', 2.0), 130, 2));
  chk('brisk step .89@cap .87@1.8 (was .96/.99)',
    near(footstepStride('Walk_Loop', 1.6), .90, .02) &&
    near(footstepStride('Walk_Loop', 1.8), .87, .02));
  chk('authored speed exact (bump smoothstepped in)',
    near(gaitRate('Walk_Loop', 1.43, false), 1, 1e-9));
  chk('engage bridge untouched 140->125, drop 122->~132 walk',
    near(cadenceSpmAtSpeed('Walk_Loop', 2.6), 140, 3) &&
    cadenceSpmAtSpeed('Run_Loop', 2.6) >=
      .85 * cadenceSpmAtSpeed('Walk_Loop', 2.6));
  chk('plant demand <=.11 across brisk band 1.43..2.2 (cap .22)',
    [1.43, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.2].every(v =>
      .806 * Math.abs(1.43 - v / gaitRate('Walk_Loop', v, false)) <= .11));
  chk('rate monotonic 0..4 (no cadence plateau reversal)',
    (() => { let p = -1;
      for (let v = 0; v <= 4; v += .02) {
        const r = gaitRate('Walk_Loop', v, false);
        if (r < p) return false; p = r; } return true; })());
  chk('reverse brisk symmetric',
    near(gaitRate('Walk_Loop', -1.6, false),
      -gaitRate('Walk_Loop', 1.6, false), 1e-9));
  chk('lean totals: walk cap ~3.1deg, sprint ~6.3deg (incl group)',
    near((heroLean(1.67, false) + .012) * 180 / Math.PI, 3.1, .2) &&
    near((heroLean(4.6, true) + .045) * 180 / Math.PI, 6.3, .2));
}

console.log(`heroGait: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
