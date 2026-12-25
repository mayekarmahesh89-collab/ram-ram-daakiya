// Drive61 wD exhaust identity tests: pure plan math only. Actual
// sound is verified by ear in real Chrome, never claimed here.
// Run: node --experimental-strip-types src/ui/exhaustProfiles.test.ts
declare const process: { exit(code: number): never };
import {
  EXHAUST_KINDS, EXHAUST_PROFILES, exhaustVoicePlan,
  type ExhaustKind, type ExhaustPlanInput, type ExhaustVoicePlan,
} from './exhaustProfiles.ts';
import { trafficVoicePlan } from './trafficAudio.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
const plan = (k: ExhaustKind, i: Partial<ExhaustPlanInput> = {}) =>
  exhaustVoicePlan(k, { rpmFrac: 0, load: 0, ...i });

// --- 1. pairwise distinctness: no two vehicles confusable ---
// Vector = the audible identity axes, log-scaled where pitch-like.
const vec = (p: ExhaustVoicePlan): number[] => [
  Math.log2(Math.max(p.fundamental, 8)), p.putterDepth * 2,
  p.lopeDepth * 3, Math.log2(p.filterHz / 400),
  Math.log2(Math.max(p.exhaustHz, 60) / 500), p.exhaustGain * 4,
  p.harmonicCentroid, p.engineLevel * 1.5, p.popRate / 12,
  p.turboGain * 8, p.chainRateHz / 10, p.chainGain * 4,
];
const regimes: Record<string, Partial<ExhaustPlanInput>> = {
  idle: { rpmFrac: 0, load: 0, speedKmh: 0 },
  cruise: { rpmFrac: 0.45, load: 0.55, speedKmh: 18, pedalling: true },
  overrun: { rpmFrac: 0.55, load: 0, overrun: 1, speedKmh: 18 },
};
for (const [name, input] of Object.entries(regimes)) {
  let min = Infinity, pair = '';
  for (const a of EXHAUST_KINDS) for (const b of EXHAUST_KINDS) {
    if (a >= b) continue;
    const va = vec(plan(a, input)), vb = vec(plan(b, input));
    const d = Math.hypot(...va.map((x, i) => x - vb[i]));
    if (d < min) { min = d; pair = `${a}/${b}`; }
  }
  ok(`distinct: every pair separable at ${name} (min > 0.4)`,
    min > 0.4, `min ${min.toFixed(3)} ${pair}`);
}

// --- 2. signature orderings ---
{
  const idle = (k: ExhaustKind) => plan(k);
  ok('signature: putter tractor > bike > auto > scooter > truck > pickup > sedan',
    idle('tractor').putterDepth > idle('bike').putterDepth
    && idle('bike').putterDepth > idle('auto').putterDepth
    && idle('auto').putterDepth > idle('scooter').putterDepth
    && idle('scooter').putterDepth > idle('truck').putterDepth
    && idle('truck').putterDepth > idle('pickup').putterDepth
    && idle('pickup').putterDepth > idle('sedan').putterDepth,
    EXHAUST_KINDS.map(k => `${k}:${idle(k).putterDepth.toFixed(2)}`).join(' '));
  ok('signature: lope tractor/bike strongest, sedan/pickup near-even',
    idle('tractor').lopeDepth > idle('bike').lopeDepth
    && idle('bike').lopeDepth > idle('auto').lopeDepth * 1.5
    && idle('sedan').lopeDepth < 0.005
    && idle('pickup').lopeDepth < idle('auto').lopeDepth / 4);
  const ov = (k: ExhaustKind) => plan(k, regimes.overrun);
  ok('signature: scooter overrun pops hardest, diesels never crackle',
    ov('scooter').popRate > ov('auto').popRate
    && ov('auto').popRate > ov('pickup').popRate
    && ov('pickup').popRate > ov('bike').popRate
    && ov('bike').popRate > ov('sedan').popRate
    && ov('tractor').popRate === 0 && ov('truck').popRate === 0
    && ov('cycle').popRate === 0
    && ov('scooter').popGain > ov('pickup').popGain);
  const full = (k: ExhaustKind) => plan(k, { rpmFrac: 0.8, load: 1 });
  ok('signature: turbo truck > ptruck > bus > thar > tractor > others zero (Drive79)',
    full('truck').turboGain > full('ptruck').turboGain
    && full('ptruck').turboGain > full('bus').turboGain
    && full('bus').turboGain > full('thar').turboGain
    && full('thar').turboGain > full('tractor').turboGain
    && full('tractor').turboGain > 0
    && full('ptruck').turboGain > full('ttruck').turboGain && full('ttruck').turboGain > full('bus').turboGain /* Drive95 */
    && EXHAUST_KINDS.filter(k => !['truck', 'ptruck', 'bus', 'thar', 'tractor', 'ttruck'].includes(k))
      .every(k => full(k).turboGain === 0),
    `truck ${full('truck').turboGain.toFixed(3)} tractor ${full('tractor').turboGain.toFixed(3)}`);
  ok('signature: intake bark pickup strongest share, diesels minimal',
    full('pickup').intakeGain > full('sedan').intakeGain
    && full('pickup').intakeGain > full('truck').intakeGain * 3);
  ok('signature: sedan quietest engine, tractor loudest, cycle zero',
    EXHAUST_KINDS.filter(k => k !== 'cycle' && k !== 'sedan')
      .every(k => EXHAUST_PROFILES.sedan.engineGain
        < EXHAUST_PROFILES[k].engineGain)
    && EXHAUST_PROFILES.tractor.engineGain
      >= Math.max(...EXHAUST_KINDS.map(k => EXHAUST_PROFILES[k].engineGain))
    && plan('cycle', regimes.cruise).engineLevel === 0
    && plan('cycle', regimes.cruise).fundamental === 0);
  ok('signature: exhaust bands ordered scooter > auto > pickup > sedan > truck > bike > tractor',
    idle('scooter').exhaustHz > idle('auto').exhaustHz
    && idle('auto').exhaustHz > idle('pickup').exhaustHz
    && idle('pickup').exhaustHz > idle('sedan').exhaustHz
    && idle('sedan').exhaustHz > idle('truck').exhaustHz
    && idle('truck').exhaustHz > idle('bike').exhaustHz
    && idle('bike').exhaustHz > idle('tractor').exhaustHz);
  ok('signature: auto nasal (highest exhaust Q), truck airiest',
    EXHAUST_PROFILES.auto.exhaustQ
      === Math.max(...EXHAUST_KINDS.filter(k => k !== 'cycle')
        .map(k => EXHAUST_PROFILES[k].exhaustQ))
    && EXHAUST_PROFILES.truck.exhaustQ < EXHAUST_PROFILES.tractor.exhaustQ);
  ok('signature: tractor 3-cyl firing 1.5, auto/bike single 0.5, scooter 2-stroke 1',
    EXHAUST_PROFILES.tractor.firing === 1.5
    && EXHAUST_PROFILES.auto.firing === 0.5
    && EXHAUST_PROFILES.bike.firing === 0.5
    && EXHAUST_PROFILES.scooter.firing === 1
    && EXHAUST_PROFILES.scooter.stroke === 2);
}

// --- 3. regime separation per kind ---
for (const k of EXHAUST_KINDS.filter(x => x !== 'cycle')) {
  const i = plan(k), a = plan(k, { rpmFrac: 0.6, load: 1 }),
    o = plan(k, regimes.overrun);
  const diesel = ['tractor', 'truck', 'lorry', 'bus', 'ptruck', 'ttruck'].includes(k); // Drive95 ttruck diesel
  ok(`regime ${k}: load opens filter + exhaust vs idle`,
    a.filterHz > i.filterHz && a.exhaustGain > i.exhaustGain * 2
    && a.engineLevel > i.engineLevel);
  ok(`regime ${k}: overrun ${diesel ? 'closes down, no pops' : 'pops per style'}`,
    diesel ? o.popRate === 0 && o.exhaustGain < a.exhaustGain
      : o.popRate > 0 && o.filterHz > plan(k, { rpmFrac: 0.55 }).filterHz);
}

// --- 4. rpm / gear / load tying, NaN safety ---
{
  let mono = true;
  for (const k of EXHAUST_KINDS.filter(x => x !== 'cycle')) {
    let prev = -1;
    for (let f = 0; f <= 1.001; f += 0.1) {
      const fund = plan(k, { rpmFrac: f, load: 0.5 }).fundamental;
      if (fund < prev) mono = false;
      prev = fund;
    }
  }
  ok('tying: fundamental monotonic in rpmFrac, every engine', mono);
  // Upshift = rpmFrac step down at same road speed: pitch drops.
  ok('tying: gear step (rpmFrac drop) drops fundamental + closes note',
    plan('pickup', { rpmFrac: 0.35, load: 0.8, gear: 3 }).fundamental
      < plan('pickup', { rpmFrac: 0.85, load: 0.8, gear: 2 }).fundamental
    && plan('pickup', { rpmFrac: 0.5, load: 0.8, gear: 5 }).filterHz
      < plan('pickup', { rpmFrac: 0.5, load: 0.8, gear: 1 }).filterHz);
  ok('tying: load raises filter/exhaust/turbo at fixed rpm',
    plan('truck', { rpmFrac: 0.5, load: 1 }).filterHz
      > plan('truck', { rpmFrac: 0.5, load: 0 }).filterHz
    && plan('truck', { rpmFrac: 0.5, load: 1 }).turboGain
      > plan('truck', { rpmFrac: 0.5, load: 0.2 }).turboGain
    && plan('pickup', { rpmFrac: 0.5, load: 1 }).exhaustGain
      > plan('pickup', { rpmFrac: 0.5, load: 0 }).exhaustGain);
  const bad = exhaustVoicePlan('tractor', {
    rpmFrac: NaN, load: Infinity, overrun: -3, gear: NaN,
    speedKmh: NaN });
  ok('tying: NaN/over-range inputs clamped, never NaN out',
    Object.values(bad).every(v => typeof v !== 'number' || isFinite(v))
    && bad.fundamental > 0);
}

// --- 5. peak bound (Drive57 limiter invariant) ---
for (const k of EXHAUST_KINDS) {
  const p = EXHAUST_PROFILES[k];
  let worst = 0, sumsOk = true;
  for (const input of [regimes.idle, regimes.cruise, regimes.overrun,
      { rpmFrac: 1, load: 1 }, { rpmFrac: 0.3, load: 1, overrun: 1 }]) {
    const v = plan(k, input);
    worst = Math.max(worst, v.peakBound);
    if (!near(v.partials.fund + v.partials.sub
        + v.partials.harm[0] + v.partials.harm[1], 1)) sumsOk = false;
    // AM peak: base (1-depth-lope) + depth + lope = 1 exactly.
    if (v.putterDepth + v.lopeDepth > 1) sumsOk = false;
  }
  ok(`peak ${k}: partials sum 1, AM peaks at 1, bound within budget`,
    // Noise law ceiling is noiseGain*(0.3+1)*(0.4+1) = 1.82x
    // (pre-existing Drive24 law, unchanged by wD).
    sumsOk && worst <= p.engineGain + p.noiseGain * 1.82
      + p.turboGain + p.overrunNoise + 1e-9,
    `worst ${worst.toFixed(3)}`);
}

// --- 6. cycle chain law ---
{
  const still = plan('cycle', { speedKmh: 0, pedalling: true });
  const pedal = plan('cycle',
    { speedKmh: 18, pedalling: true, load: 0.8 });
  const coast = plan('cycle', { speedKmh: 18 });
  const brake = plan('cycle', { speedKmh: 18, braking: true });
  ok('chain: silent at standstill even pedalling',
    still.chainGain === 0 && still.chainRateHz === 0
    && still.chainDepth === 0);
  ok('chain: freewheel ratchet faster + deeper than pedal clicks',
    coast.chainRateHz > pedal.chainRateHz * 1.8
    && coast.chainDepth > pedal.chainDepth
    && pedal.chainRateHz > 0 && pedal.chainGain > 0);
  ok('chain: braking is not freewheel (muted tick)',
    brake.chainDepth < coast.chainDepth / 2
    && brake.chainRateHz < coast.chainRateHz);
  ok('chain: band in 2.4-3.8 kHz metallic range',
    pedal.chainHz >= 2400 && pedal.chainHz <= 3800
    && plan('cycle', { speedKmh: 40 }).chainHz === 3800);
}

// --- 7. traffic voice shares the identity (no drift) ---
{
  const L = { x: 0, z: 0, heading: 0 };
  const src = (kind: 'tractor' | 'auto' | 'scooter') => ({
    key: 'k', kind, x: -4, z: 0, vx: 0, vz: 0, roadSpeed: 0 });
  const tIdle = trafficVoicePlan(src('tractor'), L, 0, 0, 1);
  const aIdle = trafficVoicePlan(src('auto'), L, 0, 0, 1);
  const sIdle = trafficVoicePlan(src('scooter'), L, 0, 0, 1);
  ok('traffic: idle putter order tractor > auto > scooter (shared table)',
    tIdle.putterDepth > aIdle.putterDepth
    && aIdle.putterDepth > sIdle.putterDepth,
    `${tIdle.putterDepth.toFixed(2)}/${aIdle.putterDepth.toFixed(2)}/${sIdle.putterDepth.toFixed(2)}`);
  ok('traffic: lope present on tractor, near-absent on scooter',
    tIdle.lopeDepth > 0.08 && sIdle.lopeDepth < 0.03);
  ok('traffic: exhaust band separates passing auto (nasal) from tractor (low)',
    trafficVoicePlan({ ...src('auto'), roadSpeed: 7 }, L, 0, 0, 1).noiseHz
      > trafficVoicePlan({ ...src('tractor'), roadSpeed: 5.5 }, L, 0, 0, 1)
        .noiseHz * 1.8);
}

// --- Drive68 lane13 accel/gear pull + stale rpm fix ---
{
  const hard = plan('pickup', { rpmFrac: .6, load: 1, gear: 1, accel: 3.2 });
  const settled = plan('pickup', { rpmFrac: .6, load: 1, gear: 1, accel: 0 });
  const neutral = plan('pickup', { rpmFrac: .6, load: 1, gear: 1 });
  ok('lane13 pull: hard accel keeps peak, settled closes, absent neutral',
    near(hard.engineLevel, neutral.engineLevel)
    && settled.engineLevel < hard.engineLevel * .92
    && settled.filterHz < hard.filterHz
    && settled.exhaustGain < hard.exhaustGain,
    `hard ${hard.engineLevel.toFixed(3)} settled ${settled.engineLevel.toFixed(3)}`);
  const lug = plan('truck', { rpmFrac: .3, load: 1, gear: 2, accel: -0.2 });
  const lugNeutral = plan('truck', { rpmFrac: .3, load: 1, gear: 2 });
  ok('lane13 lug: full-load low-rpm no-accel keeps bark (hill/mud)',
    lug.engineLevel > lugNeutral.engineLevel * .97,
    `lug ${lug.engineLevel.toFixed(3)} neutral ${lugNeutral.engineLevel.toFixed(3)}`);
  ok('lane13 gear: higher gear level trim at same rpm/load/accel',
    plan('pickup', { rpmFrac: .6, load: 1, gear: 6, accel: 0 }).engineLevel
      < plan('pickup', { rpmFrac: .6, load: 1, gear: 1, accel: 0 }).engineLevel * .95);
  ok('lane13 pull never exceeds planned peak (limiter bound)',
    EXHAUST_KINDS.every(k => plan(k, { rpmFrac: 1, load: 1, accel: 9 })
      .engineLevel <= EXHAUST_PROFILES[k].engineGain + 1e-9));
  ok('lane13 sedan/bike rpm from SPECS (was stale 6000/8000)',
    EXHAUST_PROFILES.sedan.redline === 5800
    && EXHAUST_PROFILES.bike.idleRpm === 1300
    && EXHAUST_PROFILES.bike.redline === 9000);
  ok('lane13 accel NaN neutral, finite out',
    near(plan('pickup', { rpmFrac: .6, load: 1, accel: NaN }).engineLevel,
      neutral.engineLevel));
}

{ // Drive183 formants: distinct, f2>f1>0 except cycle; carve=.55
  const seen = new Set<string>(); let distinct = true;
  for (const k of EXHAUST_KINDS) { const f = EXHAUST_PROFILES[k].formant;
    if (k === 'cycle') { if (f[0] !== 0 || f[1] !== 0) distinct = false; }
    else if (!(f[1] > f[0] && f[0] > 0)) distinct = false;
    const key = f.join(','); if (k !== 'cycle' && seen.has(key)) distinct = false;
    seen.add(key); }
  ok('Drive183 formant pairs distinct f2>f1>0 (cycle none)', distinct);
  ok('Drive183 formant carve sums .55 exhaustGain, idle floor',
    EXHAUST_KINDS.every(k => { const pl = plan(k, { rpmFrac: 0, load: 0 });
      const sum = pl.formantGain[0] + pl.formantGain[1];
      return k === 'cycle' ? sum === 0
        : Math.abs(sum - .55 * pl.exhaustGain) < 1e-9
          && pl.exhaustGain >= .2 * EXHAUST_PROFILES[k].noiseGain; }));
}
console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
if (fails) process.exit(1);
