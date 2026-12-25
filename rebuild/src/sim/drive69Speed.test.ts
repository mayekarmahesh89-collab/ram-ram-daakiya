// Drive69 lane09 speed/gear/audio feel.
// Gaps closed (measured on bc205f0): burnout/top-gear rpm was a
// flat drone ("No limiter bounce yet" in vehicles.ts); drift
// screech pitch saturated at slipMs 6 (40 and 140 km/h drift
// identical hz); HUD speed was a bare number, no per-gaadi bar
// or shift light; petrol limiter had no exhaust pops.
// Sound itself is UNVERIFIED headless — plans/numbers only.
// Run: node --experimental-strip-types src/sim/drive69Speed.test.ts
declare const process: any;
import { Vehicle, SPECS, LIMITER_HZ } from './vehicles.ts';
import { tyreScratchParams } from '../ui/tyreScratch.ts';
import { limiterPopRate } from '../ui/audio.ts';
import { hudHtml } from '../ui/hud.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const dt = 1 / 60;
const IN = (throttle = 0, extra: any = {}) =>
  ({ throttle, steer: 0, brake: false, handbrake: false, ...extra });

// 1. Burnout limiter bounce: rpm oscillates, floor holds the
// Drive65 >=.80 flare gate, limiter flag pulses, per-gaadi rate.
for (const id of ['pickup', 'truck', 'bike'] as const) {
  const v = new Vehicle(id);
  let lo = 9, hi = 0, cuts = 0, wasCut = false;
  for (let i = 0; i < 60 * 6; i++) {
    const r = v.step(dt, IN(1, { burnout: true }));
    if (i > 60 * 3) { lo = Math.min(lo, r.rpmFrac);
      hi = Math.max(hi, r.rpmFrac);
      if (r.limiter && !wasCut) cuts++;
      wasCut = !!r.limiter; }
  }
  ok(`${id} burnout limiter bounces (not flat drone)`,
    hi - lo >= .02 && lo >= .80 && cuts >= 8,
    `frac ${lo.toFixed(3)}..${hi.toFixed(3)} cuts/3s=${cuts} hz=${LIMITER_HZ[id]}`);
}
// No limiter in normal driving / CVT / cycle.
{
  const v = new Vehicle('pickup'); let anyLim = false;
  for (let i = 0; i < 60 * 20; i++)
    if (v.step(dt, IN(1)).limiter) anyLim = true;
  ok('pickup WOT through gears: limiter never fires mid-gear',
    !anyLim && v.speed * 3.6 > 100, `kmh=${(v.speed * 3.6).toFixed(0)}`);
  const sc = new Vehicle('scooter'); let scLim = false;
  for (let i = 0; i < 60 * 20; i++)
    if (sc.step(dt, IN(1, { burnout: true })).limiter) scLim = true;
  ok('scooter CVT: no stepped limiter', !scLim);
}
// Tractor governor: top gear at cap bounces instead of pinning.
{
  const v = new Vehicle('tractor');
  let lo = 9, hi = 0, lim = 0;
  for (let i = 0; i < 60 * 40; i++) {
    const r = v.step(dt, IN(1));
    if (i > 60 * 35) { lo = Math.min(lo, r.rpmFrac);
      hi = Math.max(hi, r.rpmFrac); if (r.limiter) lim++; }
  }
  ok('tractor top-gear governor bounce at cap',
    v.speed * 3.6 > 32 && hi - lo >= .015 && lim > 0,
    `kmh=${(v.speed * 3.6).toFixed(1)} frac ${lo.toFixed(3)}..${hi.toFixed(3)}`);
}

// 2. Screech pitch tail: fast drift howls higher than slow drift,
// village anchors unchanged, gain/peak untouched, lock excluded.
const drift = (kmh: number) => tyreScratchParams({
  slipAngleDeg: 18, betaDeg: 18, longSlip: 0, loadRatio: 1,
  surface: 'tarmac', speedKmh: kmh });
const d40 = drift(40), d80 = drift(80), d140 = drift(140);
ok('drift screech pitch separates 40<80<140 km/h',
  d80.hz > d40.hz * 1.03 && d140.hz > d80.hz * 1.05
    && d140.flutterHz > d40.flutterHz,
  [d40, d80, d140].map(d =>
    `${d.hz.toFixed(0)}Hz/${d.flutterHz.toFixed(0)}fl`).join(' '));
ok('drift gain unchanged by pitch tail (peak cap intact)',
  Math.abs(d140.gain - d80.gain) < .01 && d140.gain <= .6,
  `g80=${d80.gain.toFixed(3)} g140=${d140.gain.toFixed(3)}`);
const lock = (kmh: number) => tyreScratchParams({
  slipAngleDeg: 0, longSlip: .9, loadRatio: 1, surface: 'tarmac',
  speedKmh: kmh, brakePedal: 1 });
ok('brake-lock descending howl preserved (no pitch tail)',
  lock(15).hz < lock(60).hz * .7,
  `hz15=${lock(15).hz.toFixed(0)} hz60=${lock(60).hz.toFixed(0)}`);

// 3. Limiter pops: petrol only, gated on frac+load, NaN-safe.
ok('limiter pops petrol-only, gated, NaN-safe',
  limiterPopRate('pickup', .88, 1) > 0
    && limiterPopRate('bike', .88, 1) > 0
    && limiterPopRate('tractor', .95, 1) === 0
    && limiterPopRate('truck', .95, 1) === 0
    && limiterPopRate('scooter', .95, 1) === 0
    && limiterPopRate('pickup', .5, 1) === 0
    && limiterPopRate('pickup', .88, .2) === 0
    && limiterPopRate(null, .9, 1) === 0
    && limiterPopRate('pickup', NaN, NaN) === 0);

// 4. HUD speed bar per-gaadi + shift light.
const base = { onFoot: false, vehicleId: 'tractor', kmh: 30, gear: 4,
  rpm: 2000, rpmFrac: .9, showGear: true, arrowDeg: 0,
  carrying: false, urgent: false, parcelKind: '' as const,
  targetName: 'x', targetIsDoor: false, distM: 10, tLeftS: 60,
  deliveries: 0, rupees: 0, izzat: 50, shor: 0, rank: '', streak: 0,
  brakeFade: 0, hint: '', hintOpacity: 0, showHint: false, msg: '',
  msgOpacity: 0, loadError: '', debugLine: '' };
const trac = hudHtml({ ...base, maxKmh: SPECS.tractor.maxKmh });
const pick = hudHtml({ ...base, vehicleId: 'pickup',
  maxKmh: SPECS.pickup.maxKmh });
ok('speed bar: tractor 30/34 near-full+hot, pickup 30/168 low',
  trac.includes('hud-speedbar hud-speed-hot')
    && trac.includes('width:88%')
    && pick.includes('hud-speedbar') && !pick.includes('hud-speed-hot')
    && pick.includes('width:18%'));
ok('shift light at rpmFrac>=.92 or limiter, off below',
  hudHtml({ ...base, rpmFrac: .95 }).includes('hud-redline')
    && hudHtml({ ...base, rpmFrac: .85, limiter: true })
      .includes('hud-redline')
    && !hudHtml({ ...base, rpmFrac: .85 }).includes('hud-redline'));
ok('on foot: no speed bar', !hudHtml({ ...base, onFoot: true,
  showGear: false }).includes('hud-speedbar'));

// 5. Wiring (tested-but-unwired = not shipped).
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
const audioSrc = readFileSync(new URL('../ui/audio.ts', import.meta.url), 'utf8');
ok('main wires maxKmh+limiter into HUD',
  mainSrc.includes('maxKmh: SPECS[v.id].maxKmh, limiter: !!readout.limiter'));
ok('audio update renders limiter pops',
  audioSrc.includes('limiterPopRate(vehicleKind, rpmFrac, this.load)'));

console.log(fails ? `${fails} FAIL` : 'drive69Speed.test: PASS');
if (fails) process.exit(1);
