declare const process: any;
import { exhaustSmoke, TRACTOR_STACK } from './exhaust.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const base = { throttle: 0, rpmFrac: 0, grade: 0, gear: 1 };
const idle = exhaustSmoke('tractor', base);
const flatCruise = exhaustSmoke('tractor',
  { throttle: 1, rpmFrac: .8, grade: 0, gear: 4 });
const lug = exhaustSmoke('tractor',
  { throttle: 1, rpmFrac: .35, grade: .15, gear: 1 });
const lift = exhaustSmoke('tractor',
  { throttle: 0, rpmFrac: .7, grade: -.1, gear: 3 });
const revLug = exhaustSmoke('tractor',
  { throttle: -1, rpmFrac: .3, grade: -.15, gear: 1 });
const shift = exhaustSmoke('tractor',
  { throttle: 1, rpmFrac: .35, grade: .15, gear: 1, shifting: true });
chk('v04 tractor idle faint haze, not zero/black',
  idle.rate > .05 && idle.rate < .25 && idle.dark < .25,
  `rate=${idle.rate.toFixed(2)} dark=${idle.dark.toFixed(2)}`);
chk('v04 tractor lug uphill black + dense (was: no exhaust at all)',
  lug.dark > .8 && lug.rate > .75,
  `rate=${lug.rate.toFixed(2)} dark=${lug.dark.toFixed(2)}`);
chk('v04 flat full-throttle cruise cleaner than lug',
  flatCruise.dark < lug.dark - .25,
  `cruise dark=${flatCruise.dark.toFixed(2)} lug=${lug.dark.toFixed(2)}`);
chk('v04 lift-off clears smoke (diesel, no overrun)',
  lift.dark < .25 && lift.rate < .3,
  `rate=${lift.rate.toFixed(2)} dark=${lift.dark.toFixed(2)}`);
chk('v04 reverse-up-bank lugs like forward climb',
  revLug.dark > .8, `dark=${revLug.dark.toFixed(2)}`);
chk('v04 shift dips emission', shift.rate < lug.rate * .7,
  `${shift.rate.toFixed(2)} vs ${lug.rate.toFixed(2)}`);
chk('v04 cycle no exhaust, pickup cleaner than tractor',
  exhaustSmoke('cycle', { ...base, throttle: 1 }).rate === 0
  && exhaustSmoke('pickup', { throttle: 1, rpmFrac: .35, grade: .15, gear: 1 }).dark < lug.dark);
chk('v04 stack tip above canopy line, forward of seat',
  TRACTOR_STACK[1] > 2.3 && TRACTOR_STACK[2] > 0,
  TRACTOR_STACK.join(','));
console.log(fail ? `EXHAUST FAIL ${fail}` : 'EXHAUST PASS');
process.exit(fail ? 1 : 0);
