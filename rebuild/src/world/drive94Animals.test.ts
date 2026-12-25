// Drive94 lane-animals: horse turn bank + herd alarm law.
// Pure modules only (gaitEvents — no three), runs in a bare clone:
// node --experimental-strip-types drive94Animals.test.ts
declare const process: { exit(code: number): never };
import { horseTurnLean, alarmReaction, alarmFleeDir }
  from './gaitEvents.ts';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) fails++;
};

// Turn bank: level at walk/pivot, leans INTO the turn (right
// turn yawRate>0 => negative z-roll, see slopePitchRoll sign),
// grows with speed and yaw rate, capped, symmetric.
ok('no bank at walk pivot', horseTurnLean(1.0, 1.2) === 0
  && horseTurnLean(0, 2) === 0);
ok('no bank straight at gallop', horseTurnLean(16.67, 0) === 0);
{
  const right = horseTurnLean(16.67, 16.67 / 40); // 40 m radius
  const left = horseTurnLean(16.67, -16.67 / 40);
  ok('60km/h 40m-radius bank ~11deg into turn',
    right < -.15 && right >= -.20, `roll=${right.toFixed(3)}`);
  ok('bank symmetric L/R', Math.abs(right + left) < 1e-12);
  const canter = horseTurnLean(6.5, .5);
  ok('canter bank present, less than sprint cap',
    canter < -.05 && canter > right, `roll=${canter.toFixed(3)}`);
  ok('bank monotonic in yaw rate',
    horseTurnLean(10, .2) > horseTurnLean(10, .4)
    && horseTurnLean(10, .4) > horseTurnLean(10, .8));
  ok('bank capped on violent yaw', horseTurnLean(16.67, 2) === -.20
    && horseTurnLean(16.67, -2) === .20);
  ok('bank NaN-safe', horseTurnLean(10, NaN) === 0);
}

// Herd alarm: small stock bolts close, looks far; big stock and
// horse only head-up; severity scales radius; zero severity none.
ok('goat bolts from shove at 5m', alarmReaction('goat', 5, .75) === 'flee');
ok('dog looks at 10m, ignores 20m',
  alarmReaction('dog', 10, .75) === 'look'
  && alarmReaction('dog', 20, .75) === 'none');
ok('cow/buffalo/horse never flee herd-mate trouble',
  (['cow', 'buffalo', 'horse'] as const).every((sp) =>
    alarmReaction(sp, 1, 1) === 'look'));
ok('horse alert radius > cow (flight animal, ears first)',
  alarmReaction('horse', 14, 1) === 'look'
  && alarmReaction('cow', 14, 1) === 'none');
ok('severity scales flee radius',
  alarmReaction('goat', 6.5, .4) === 'look'
  && alarmReaction('goat', 6.5, 1) === 'flee');
ok('zero severity / NaN = none',
  alarmReaction('goat', 1, 0) === 'none'
  && alarmReaction('goat', NaN, 1) === 'none');

// Bolt direction: unit, away from incident, seed-fanned.
{
  const d = alarmFleeDir(10, 0, 0, 0, 3);
  ok('alarm bolt unit + away', Math.abs(Math.hypot(d.dx, d.dz) - 1) < 1e-12
    && d.dx > .9, `dx=${d.dx.toFixed(3)} dz=${d.dz.toFixed(3)}`);
  const e = alarmFleeDir(10, 0, 0, 0, 4);
  ok('seed parity fans bolt opposite ways', d.dz * e.dz < 0);
  const f = alarmFleeDir(0, 0, 0, 0, 3); // on the incident: no NaN
  ok('alarm bolt degenerate-safe',
    Math.abs(Math.hypot(f.dx, f.dz) - 1) < 1e-12);
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
