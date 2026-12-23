// Drive71 lane09: per-vehicle screech identity, limiter-pop voice,
// reverse speed-bar scale. Sound unverified headless (plan math).
import { tyreScratchParams, SCRATCH_VOICE } from './tyreScratch.ts';
import { limiterPopVoice, limiterPopRate } from './audio.ts';
import { hudHtml } from './hud.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';
declare const process: { exit(code: number): never };
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const drift = { slipAngleDeg: 18, betaDeg: 14, longSlip: .3, loadRatio: 1,
  surface: 'tarmac' as const, speedKmh: 60, throttle: .6, gear: 3 };
const kinds = Object.keys(SCRATCH_VOICE);
const plans = Object.fromEntries(kinds.map(k =>
  [k, tyreScratchParams({ ...drift, kind: k })]));
// legacy anchor: absent/unknown/pickup identical, measured baseline
const legacy = tyreScratchParams(drift);
ok(Math.abs(legacy.hz - plans.pickup.hz) < 1e-9
  && Math.abs(legacy.gain - plans.pickup.gain) < 1e-9
  && Math.abs(legacy.hz - 1534) < 2 && Math.abs(legacy.gain - .424) < .002,
  'pickup/absent = legacy 1534Hz/.424');
ok(tyreScratchParams({ ...drift, kind: 'hovercraft' }).hz === legacy.hz,
  'unknown kind = legacy');
// ordering: tractor lowest/broadest, cycle highest/quietest
ok(plans.tractor.hz < plans.truck.hz && plans.truck.hz < plans.lorry.hz
  && plans.lorry.hz < plans.pickup.hz && plans.pickup.hz < plans.bike.hz
  && plans.bike.hz < plans.scooter.hz && plans.scooter.hz < plans.cycle.hz,
  'hz ordering tractor<truck<lorry<pickup<bike<scooter<cycle');
ok(plans.tractor.hz < 900 && plans.cycle.hz > 2100, 'hz spread >2.3x');
ok(plans.cycle.gain < .45 * plans.pickup.gain, 'cycle quiet chirp, not car howl');
ok(plans.tractor.toneGain < .5 * plans.pickup.toneGain, 'tractor tone-poor scrub');
ok(kinds.every(k => plans[k].gain <= .6
  && plans[k].scratchGain + plans[k].toneGain + plans[k].squelchGain
    <= plans[k].gain + 1e-9), 'peak cap + split hold every kind');
// pairwise distinct hz
ok(new Set(kinds.map(k => plans[k].hz.toFixed(1))).size === kinds.length,
  'every kind distinct screech pitch');
// mud never howls, any kind
ok(kinds.every(k => tyreScratchParams({ ...drift, kind: k,
  surface: 'mud' }).toneGain === 0), 'mud tone 0 every kind');
// limiter pop voice per gaadi; diesels/CVT still rate 0
ok(limiterPopVoice('bike').hz === 320 && limiterPopVoice('pickup').hz === 900
  && limiterPopVoice('auto').hz === 750 && limiterPopVoice('sedan').gain < .04,
  'limiter pop rides profile table');
ok(limiterPopRate('tractor', .95, 1) === 0
  && limiterPopRate('scooter', .95, 1) === 0
  && limiterPopRate('bike', .95, 1) === 7, 'limiter rate gating unchanged');
// reverse bar: flat-out reverse = full hot bar; forward unchanged
const base = { onFoot: false, vehicleId: 'pickup', kmh: 10, gear: 'R',
  rpm: 2000, rpmFrac: .4, showGear: true, maxKmh: 160, revKmh: 10,
  arrowDeg: 0, carrying: false, urgent: false, parcelKind: '' as const,
  targetName: '', targetIsDoor: false, distM: 10, tLeftS: 0, deliveries: 0,
  rupees: 0, izzat: 0, shor: 0, rank: '', streak: 0, brakeFade: 0,
  hint: '', hintOpacity: 0, showHint: false, msg: '', msgOpacity: 0,
  loadError: '', debugLine: '' };
ok(hudHtml(base).includes('hud-speedbar hud-speed-hot')
  && hudHtml(base).includes('width:100%'), 'reverse flat-out full hot bar');
ok(hudHtml({ ...base, gear: 1 }).includes('width:6%')
  && !hudHtml({ ...base, gear: 1 }).includes('hud-speed-hot'),
  'forward 10/160 legacy 6%');
const { revKmh, ...noRev } = base;
ok(hudHtml(noRev).includes('width:6%'), 'absent revKmh legacy');
// wiring guards
const main = fs.readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
ok(main.includes('kind: v.id, // Drive71 lane09'), 'main passes kind');
ok(main.includes('revKmh: SPECS[v.id].revKmh'), 'main passes revKmh');
console.log(fail ? `${fail} FAIL` : 'drive71SpeedAudio ALL PASS');
process.exit(fail ? 1 : 0);
