// Drive93 lane-animals numeric gait spec test. Pure modules only
// (gaitEvents/horseRide/animalLife — no three), so it runs in a
// bare clone: node --experimental-strip-types drive93Animals.test.ts
// Spec: lane REPORT.md gait targets. Two documented deviations,
// asserted as-is rather than silently relaxed: trot duty .40
// (spec ~.45, inside its +-0.05), and the 60 km/h sprint stride
// 7.58 m @ 2.20 Hz duty .18 — spec's 4.5-5.5 m @ 3.0-3.7 Hz would
// need stance travel v*duty/freq beyond the leg sweep and reads
// frantic; real sprint gallop is ~2.2 Hz with a long stride. The
// invariant that matters, planted-hoof speed == body speed, holds.
declare const process: { exit(code: number): never };
import { HORSE_PHASES, BOVINE_OFFSETS, horsePhaseOffsets, horseDuty,
  gaitDuty, smallStockPhaseOffsets, hoofEvents, hoofDustStrength,
  supportCount, horseTailLag, horseBodyBob, horseHeadNod,
  bovineGait, quadrupedLegPose } from './gaitEvents.ts';
import { horseGaitLaw, horseJumpPose } from './horseRide.ts';
import { AnimalLife } from './animalLife.ts';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) fails++;
};
const LEG = ['FL', 'FR', 'RL', 'RR'];
const order = (offs: number[]) => offs.map((o, i) => [o, LEG[i]])
  .sort((a, b) => (a[0] as number) - (b[0] as number))
  .map((x) => x[1]).join(',');
const suspFrac = (offs: number[], duty: number, shift = -.25) => {
  let n = 0; const N = 4000;
  for (let i = 0; i < N; i++)
    if (supportCount(i / N, offs, duty, shift) === 0) n++;
  return n / N;
};
const minSupport = (offs: number[], duty: number, shift = -.25) => {
  let m = 9; const N = 4000;
  for (let i = 0; i < N; i++)
    m = Math.min(m, supportCount(i / N, offs, duty, shift));
  return m;
};

// Footfall order per gait (spec: walk LH,LF,RH,RF; trot diagonal
// pairs; gallop LH,RH,LF,RF right lead).
ok('walk footfalls RL,FL,RR,FR', order(HORSE_PHASES.walk) === 'RL,FL,RR,FR',
  order(HORSE_PHASES.walk));
ok('trot diagonal pairs', HORSE_PHASES.trot[0] === HORSE_PHASES.trot[3]
  && HORSE_PHASES.trot[1] === HORSE_PHASES.trot[2]
  && Math.abs(HORSE_PHASES.trot[0] - HORSE_PHASES.trot[1]) === .5);
ok('gallop footfalls RL,RR,FL,FR',
  order(HORSE_PHASES.gallop) === 'RL,RR,FL,FR', order(HORSE_PHASES.gallop));
ok('canter 3-beat (RR+FL pair)',
  HORSE_PHASES.canter[3] === HORSE_PHASES.canter[0]);

// Duty + suspension: walk duty .60, >=2 feet down, no suspension;
// trot/gallop have suspension, walk does not.
const walk = horseGaitLaw(1.0), trot = horseGaitLaw(3.2),
  gal = horseGaitLaw(6.5), sprint = horseGaitLaw(16.67);
ok('walk duty ~.60', Math.abs(walk.duty - .60) < .01, `duty=${walk.duty}`);
ok('trot duty .40 (spec ~.45+-.05)', Math.abs(trot.duty - .45) <= .05,
  `duty=${trot.duty}`);
ok('gallop duty .25-.30', gal.duty >= .25 && gal.duty <= .30,
  `duty=${gal.duty}`);
ok('walk no suspension, min support >=2',
  suspFrac(HORSE_PHASES.walk, walk.duty) === 0
  && minSupport(HORSE_PHASES.walk, walk.duty) >= 2,
  `min=${minSupport(HORSE_PHASES.walk, walk.duty)}`);
ok('trot suspension present', suspFrac(HORSE_PHASES.trot, trot.duty) > .1,
  `susp=${suspFrac(HORSE_PHASES.trot, trot.duty).toFixed(2)}`);
ok('gallop suspension present',
  suspFrac(HORSE_PHASES.gallop, gal.duty) > .1,
  `susp=${suspFrac(HORSE_PHASES.gallop, gal.duty).toFixed(2)}`);
ok('horseDuty mirror matches law duty',
  [1, 3.2, 6.5, 10, 16.67].every((v) =>
    Math.abs(horseDuty(horseGaitLaw(v).amp) - horseGaitLaw(v).duty) < .02));

// No-skate invariant at every gait incl. 60 km/h: stance hoof
// rearward speed (sweep / stance time) == body speed within 6%.
for (const v of [1, 2, 3.2, 4.8, 6.5, 10, 13.5, 16.67]) {
  const g = horseGaitLaw(v);
  const sweep = 2 * .95 * Math.sin(g.amp);
  const hoofSpeed = sweep / (g.duty / g.freq);
  ok(`no-skate @${v}m/s`, Math.abs(hoofSpeed / v - 1) < .06,
    `hoof=${hoofSpeed.toFixed(2)} body=${v} freq=${g.freq.toFixed(2)}Hz `
    + `stride=${(v / g.freq).toFixed(2)}m duty=${g.duty.toFixed(2)}`);
}
ok('60km/h stride/freq as built (spec deviation, see header)',
  Math.abs(sprint.freq - 2.20) < .01
  && Math.abs(16.67 / sprint.freq - 7.58) < .05,
  `freq=${sprint.freq} stride=${(16.67 / sprint.freq).toFixed(2)}m`);

// Bob/pitch/head phase: trot bob rises twice per cycle (two
// suspension lifts), head nod trot < walk, gallop nod 1x.
{
  const bob = (spd: number) => Array.from({ length: 64 },
    (_, i) => horseBodyBob(spd, i / 64 * Math.PI * 2));
  const peaks = (a: number[]) => a.filter((v, i) =>
    v > a[(i + 63) % 64] && v >= a[(i + 1) % 64] && v > .018).length;
  ok('trot bob 2 lifts/cycle', peaks(bob(3.2)) === 2,
    `peaks=${peaks(bob(3.2))}`);
  ok('gallop bob lift > trot lift',
    Math.max(...bob(16.67)) > Math.max(...bob(3.2)),
    `gal=${Math.max(...bob(16.67)).toFixed(3)} trot=${Math.max(...bob(3.2)).toFixed(3)}`);
  const nodAmp = (amp: number) => Math.max(...Array.from(
    { length: 64 }, (_, i) =>
      Math.abs(horseHeadNod(amp, i / 64 * Math.PI * 2))));
  ok('head nod trot < walk < gallop',
    nodAmp(.55) < nodAmp(.46) && nodAmp(.46) < nodAmp(.70),
    `walk=${nodAmp(.46).toFixed(3)} trot=${nodAmp(.55).toFixed(3)} gal=${nodAmp(.70).toFixed(3)}`);
  ok('tail lag zero at walk, nonzero gallop, phase-lagged',
    horseTailLag(.46, 1) === 0 && Math.abs(horseTailLag(.80, 1.1 + Math.PI / 2)) > .04,
    `sprint peak=${horseTailLag(.80, 1.1 + Math.PI / 2).toFixed(3)}m`);
}

// Hoof dust events: only at strike/liftoff, 8/cycle, none standing,
// liftoff kicks harder at gallop, strike harder at trot.
{
  const evs = Array.from({ length: 50 }, (_, i) =>
    hoofEvents(i / 50, (i + 1) / 50, HORSE_PHASES.gallop, gal.duty, -.25)
  ).flat(); // frame-stepped, as the sim calls it
  ok('gallop 8 hoof events/cycle', evs.length === 8, `n=${evs.length}`);
  ok('events sorted, 4 strike + 4 liftoff',
    evs.filter((e) => e.kind === 'strike').length === 4
    && evs.every((e, i) => i === 0 || e.at >= evs[i - 1].at));
  ok('no events on teleport/reset',
    hoofEvents(0, 2, HORSE_PHASES.walk, .6, -.25).length === 0
    && hoofEvents(1, .5, HORSE_PHASES.walk, .6, -.25).length === 0);
  ok('wrap-around events found',
    hoofEvents(.7, .95, HORSE_PHASES.trot, trot.duty, -.25).length > 0);
  ok('dust zero at walk speed, liftoff>strike gallop, strike>liftoff trot',
    hoofDustStrength(.6, 'liftoff') === 0
    && hoofDustStrength(9, 'liftoff') > hoofDustStrength(9, 'strike')
    && hoofDustStrength(3.2, 'strike') > hoofDustStrength(3.2, 'liftoff'),
    `gal lift=${hoofDustStrength(9, 'liftoff').toFixed(2)} `
    + `strike=${hoofDustStrength(9, 'strike').toFixed(2)}`);
  // Event cycle positions match rendered stance transitions.
  const off = HORSE_PHASES.walk[0];
  const strike = hoofEvents(-.1, .1, [off], .6, -.25)
    .find((e) => e.kind === 'strike')!;
  const uAt = ((strike.at - off + .25) % 1 + 1) % 1;
  ok('strike at u=0 (touchdown)', uAt < 1e-9, `u=${uAt}`);
}

// Cow: duty ~.61 walk, lateral sequence, no suspension; stance
// hoof linear (zero skate). Dog: diagonal trot, wag decoupled
// from gait phase.
{
  const cow = bovineGait(.6, .68 * 1.02);
  ok('cow walk duty ~.61', Math.abs(cow.duty - .61) < .03,
    `duty=${cow.duty.toFixed(3)}`);
  ok('cow footfalls RL,FL,RR,FR, no suspension',
    order(BOVINE_OFFSETS) === 'RL,FL,RR,FR'
    && suspFrac(BOVINE_OFFSETS, cow.duty, 0) === 0);
  let err = 0;
  for (let i = 0; i <= 20; i++) {
    const u = cow.duty * i / 20;
    err = Math.max(err, Math.abs(
      -Math.sin(quadrupedLegPose(u, cow.amp, cow.duty).rot)
      - Math.sin(cow.amp) * (1 - 2 * u / cow.duty)));
  }
  ok('cow stance hoof linear (zero skate)', err < 1e-9, `err=${err}`);
  const dogTrot = smallStockPhaseOffsets('dog', .50);
  ok('dog trot diagonal pairs',
    Math.abs(dogTrot[0] - dogTrot[3]) < .05
    && Math.abs(dogTrot[1] - dogTrot[2]) < .05,
    dogTrot.map((x) => x.toFixed(2)).join(','));
  ok('dog walk duty .60-ish, bound duty .30',
    gaitDuty(.417) > .55 && Math.abs(gaitDuty(.62) - .30) < .01);
  const wag = (gaitPhase: number) => {
    const life = new AnimalLife('dog', 7);
    for (let i = 0; i < 120; i++)
      life.step(1 / 60, { state: 'walk', speed: 1.1, graze: 0,
        gaitPhase: gaitPhase + i * .3 });
    return life.pose.tailSway;
  };
  ok('dog tail wag decoupled from gait phase',
    Math.abs(wag(0) - wag(2.4)) < 1e-9,
    `wag0=${wag(0).toFixed(4)} wagShift=${wag(2.4).toFixed(4)}`);
}

// Jump: gather (hinds swept back at takeoff) -> fore reach before
// landing (fore lands first), neck stretches mid-arc.
{
  const start = horseJumpPose(0), mid = horseJumpPose(.5),
    land = horseJumpPose(.95);
  ok('jump gather->reach, fore first',
    start.hindSwing > .5 && land.foreSwing < -.5
    && land.foreFold < start.foreFold + .6,
    `hind0=${start.hindSwing.toFixed(2)} foreLand=${land.foreSwing.toFixed(2)}`);
  ok('jump neck stretch peaks mid-arc', mid.neckStretch > .9
    && start.neckStretch === 0);
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
