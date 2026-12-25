// Drive91 lane-sound: collision spatialisation, impact tap
// curve, diesel limiter pops, wind/tyre band separation.
// Measured defects at Drive90 e364a1d (see lane REPORT.md):
//  1. Non-player crash/scrape (traffic-parked, traffic-traffic,
//     parked-parked) called crash()/scrape() dist=0/pan=0: a
//     crash anywhere sounded at the player's ear full + ducked.
//     Body-thud pans were sign-mirrored vs spatialize().
//  2. Impact gain floors: parking tap s=.04 thud .272 (34% of
//     full crash .80), duck .37. Now perceptual, s>=.8 identical.
//  3. limiterPopRate excluded tractor/truck/lorry diesels but
//     not bus/ptruck (diesel-close, popRate 0): both popped.
//  4. Wind/tyre band centres 1470 vs 1520 Hz at 80 km/h (cross
//     at 90): one stacked hiss, 80-feel level-only.
// Pure plan math + main wiring guards only — sound UNHEARD
// headless; ear verdict is Ratin in real Chrome. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/ui/drive91Sound.test.ts
declare const process: { exit(code: number): never };
import {
  crashSpatial, impactPlan, limiterPopRate, tyreFilterHz,
  windFilterHz, windLevelAt, tyreLevelAt,
} from './audio.ts';
import { EXHAUST_KINDS, EXHAUST_PROFILES } from './exhaustProfiles.ts';
import { spatialize } from './soundscape.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';

let fail = 0;
const ok = (c: boolean, m: string, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m} ${x}`);
  if (!c) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

// 1. crashSpatial agrees with spatialize pan sign + dist.
{
  const cases: [number, number, number, number, number][] = [
    [0, 0, 0, -10, 0], [0, 0, 0, 10, 0], [5, -3, 1.1, 20, 14],
    [-8, 40, -2.4, -30, 5], [0, 0, Math.PI / 2, 0, 10],
  ];
  ok(cases.every(([lx, lz, h, cx, cz]) => {
    const a = crashSpatial(lx, lz, h, cx, cz);
    const b = spatialize({ x: lx, z: lz, heading: h }, cx, cz, 18, 1);
    return near(a.dist, b.dist, 1e-9)
      && Math.sign(a.pan) === Math.sign(b.pan)
      && Math.abs(a.pan) <= 0.8;
  }), 'Drive91 crashSpatial pan sign = spatialize (body thud was mirrored)');
  const far = crashSpatial(0, 0, 0, 54, 0);
  ok(near(far.dist, 54) && far.pan < -0.79,
    'Drive91 distant crash dist/pan real (54m attenuates x0.1 in crash())',
    `dist=${far.dist} pan=${far.pan.toFixed(2)}`);
  ok(crashSpatial(0, 0, 0, 0, 0).pan === 0
    && crashSpatial(0, 0, NaN, 9, 9).pan === 0
    && crashSpatial(0, 0, 0, NaN, NaN).dist === 0,
    'Drive91 crashSpatial NaN/at-listener safe');
}

// 2. Impact tap curve: quiet taps, hard hits bit-identical.
{
  const tap = impactPlan('metal', 0.04), mid = impactPlan('metal', 0.5),
    hard = impactPlan('metal', 0.8), full = impactPlan('metal', 1);
  ok(tap.thudGain < 0.13 && tap.duck < 0.18,
    'Drive91 parking tap no longer booms/ducks like a hit',
    `thud=${tap.thudGain.toFixed(3)} duck=${tap.duck.toFixed(3)}`);
  ok(near(hard.thudGain, 0.69) && near(hard.crunchGain, 0.52)
    && near(hard.duck, 0.83) && near(full.thudGain, 0.8),
    'Drive91 hard impact s>=.8 bit-identical (lane15 pin holds)');
  ok(tap.thudGain < impactPlan('metal', 0.25).thudGain
    && impactPlan('metal', 0.25).thudGain < mid.thudGain
    && mid.thudGain < hard.thudGain
    && near(impactPlan('metal', NaN).thudGain, 0.0875),
    'Drive91 impact monotonic; NaN thud pin 0.25->0.0875 (named)');
  ok(impactPlan('body', 0.8).ringGain === 0
    && impactPlan('masonry', 0.04).thudGain
      < impactPlan('masonry', 0.8).thudGain,
    'Drive91 material identity kept under tap curve');
}

// 3. Limiter pops only where profile says petrol pop voice.
{
  ok(EXHAUST_KINDS.every(k =>
    (limiterPopRate(k as never, 0.95, 1) > 0)
      === (EXHAUST_PROFILES[k].popRate > 0
        && k !== 'cycle' && k !== 'scooter')),
    'Drive91 limiter pops iff profile popRate>0 (bus/ptruck diesel silent)');
  ok(limiterPopRate('bus', 0.95, 1) === 0
    && limiterPopRate('ptruck', 0.95, 1) === 0
    && limiterPopRate('pickup', 0.95, 1) === 7
    && limiterPopRate('rpickup', 0.95, 1) === 7,
    'Drive91 bus/ptruck limiter silent, petrol still pops');
}

// 4. Wind/tyre bands separated, gains untouched.
{
  ok([30, 50, 80, 120, 160].every(k =>
    tyreFilterHz(k) / windFilterHz(k) > 1.35),
    'Drive91 tyre band >1.35x wind band at every speed',
    [50, 80, 120].map(k =>
      `${k}:${windFilterHz(k)}/${tyreFilterHz(k)}`).join(' '));
  ok(windFilterHz(80) === 1200 && tyreFilterHz(80) === 1820
    && windFilterHz(NaN) === 320 && tyreFilterHz(-5) === 780,
    'Drive91 80kmh bands 1200 vs 1820Hz (was 1470 vs 1520), NaN-safe');
  ok(Math.abs(windLevelAt(80) - 0.123) < 0.01
    && tyreLevelAt(80) > tyreLevelAt(50),
    'Drive91 wind/tyre gain curves untouched');
}

// 5. main wiring: no bare non-player crash/scrape left.
{
  const main = fs.readFileSync(
    new URL('../main.ts', import.meta.url), 'utf8') as string;
  ok(!main.includes('audio.crash(Math.min(1, hit.normalSpeed / 9));')
    && !main.includes('audio.scrape(sc.intensity);'),
    'Drive91 no bare dist0/pan0 vehicle crash/scrape in main');
  ok((main.match(/crashSpatial\(v\.x, v\.z, v\.heading, c\.cx, c\.cz\)/g)
      ?? []).length === 6,
    'Drive91 3 non-player pairs x crash+scrape spatialised');
  ok((main.match(/crashSpatial\(v\.x, v\.z, v\.heading, contact\.cx, contact\.cz\)/g)
      ?? []).length === 4,
    'Drive91 player pairs pan by contact side (2 crash + 2 scrape)');
}

console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
