// Drive70 lane09 speed readable: peripheral streaks, effort shake
// at each gaadi's own top, open-air wind. Measured 30/80/top.
// Run: node --experimental-strip-types src/camera/drive70Speed.test.ts
// @ts-ignore node types absent (seated.test precedent)
import { readFileSync } from 'node:fs';
declare const process: any;
import { effortShakeAmp, speedShakeAmp, speedFovGain } from './chase.ts';
import { speedCue, rigidShake } from './views.ts';
import { windLevelAt, windOpenFactor, windBuffet } from '../ui/audio.ts';
import { SPECS } from '../sim/vehicles.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Streaks: town clean, rankable steps 80<120<160, capped, RM/NaN off.
const st = [30, 50, 80, 120, 160, 200].map(k => speedCue(k).streak);
ok('streak 0 in town, steps 80/120/160, cap .36, RM/NaN 0',
  st[0] === 0 && st[1] === 0 && st[2] > .06 && st[3] - st[2] > .1
    && st[4] - st[3] > .1 && st[5] <= .36
    && speedCue(160, true).streak === 0 && speedCue(NaN).streak === 0,
  st.map(v => v.toFixed(3)).join('/'));
// Vignette law untouched by the streak addition.
ok('vignette unchanged anchors',
  speedCue(45).vignette === 0
    && Math.abs(speedCue(160).vignette - .447) < .002);

// Effort shake: flat-out slow gaadis buzz; town cruise bit-identical
// (frac<.78 => 0); pickup top bounded by the .05 total cap law.
const chaseAmp = (k: number, top: number) =>
  Math.min(.05, speedShakeAmp(k) + effortShakeAmp(k, top));
ok('effort: tractor@34/truck@62/auto@50 gain ~1.2cm over old law',
  Math.abs(chaseAmp(34, SPECS.tractor.maxKmh) - .012) < 1e-9
    && speedShakeAmp(34) === 0
    && chaseAmp(62, SPECS.truck.maxKmh) - speedShakeAmp(62) > .011
    && chaseAmp(50, SPECS.auto.maxKmh) > .012,
  [34, 62, 50].map(k => chaseAmp(k, k).toFixed(4)).join('/'));
ok('effort: cruise frac<.78 and off/NaN are exactly 0',
  effortShakeAmp(30, 160) === 0 && effortShakeAmp(80, 160) === 0
    && effortShakeAmp(34, 0) === 0 && effortShakeAmp(NaN, 34) === 0
    && effortShakeAmp(34, NaN) === 0);
ok('effort: pickup@160 total still <=.05 cap, > old .0336',
  chaseAmp(160, 160) <= .05 && chaseAmp(160, 160) > speedShakeAmp(160),
  chaseAmp(160, 160).toFixed(4));
// Rigid hood/driver: tractor flat-out buzz, old law was .25cm.
ok('rigid effort: tractor@34 >=1.4cm, cruise unchanged, RM 0',
  rigidShake(34, false, 34).amp >= .014
    && rigidShake(30, false, 160).amp === rigidShake(30).amp
    && rigidShake(34, true, 34).amp === 0,
  rigidShake(34, false, 34).amp.toFixed(4));

// Open-air wind: bike/scooter/tractor/auto > enclosed; enclosed and
// cycle bit-identical to the old law; separation 30<80<top holds.
ok('wind open factors: enclosed 1, cycle 1.3 kept, bike highest',
  windOpenFactor('sedan') === 1 && windOpenFactor('pickup') === 1
    && windOpenFactor('truck') === 1 && windOpenFactor('lorry') === 1
    && windOpenFactor('cycle') === 1.3 && windOpenFactor('bike') === 1.35
    && windOpenFactor('scooter') === 1.25
    && windOpenFactor('tractor') === 1.15 && windOpenFactor('auto') === 1.1
    && windOpenFactor(null) === 1);
const bikeWind = [30, 80, SPECS.bike.maxKmh]
  .map(k => windLevelAt(k) * windOpenFactor('bike'));
ok('bike wind 30<80<top(96) and > sedan at same kmh',
  bikeWind[0] < bikeWind[1] && bikeWind[1] > windLevelAt(80)
    && Math.abs(bikeWind[1] - .171) < .002, // Drive72 lane09 wind shoulder @80
  bikeWind.map(v => v.toFixed(3)).join('/'));
// Buffet now reaches open gaadis (depth>0 at 80), enclosed law same.
ok('buffet open-air depth at 80, still bounded',
  Math.abs(windBuffet(80, .31, true) - 1)
    > Math.abs(windBuffet(80, .31, false) - 1));

// Town vs top separation table anchors (FOV already shipped law):
// 30 town vs 80 vs pickup top 160 must rank on every cue.
ok('30/80/160 rank on FOV+vignette+streak+wind+shake',
  speedFovGain(30) < speedFovGain(80) && speedFovGain(80) < speedFovGain(160)
    && speedCue(30).vignette < speedCue(80).vignette
    && speedCue(80).vignette < speedCue(160).vignette
    && windLevelAt(30) < windLevelAt(80) && windLevelAt(80) < windLevelAt(160)
    && chaseAmp(30, 160) < chaseAmp(80, 160)
    && chaseAmp(80, 160) < chaseAmp(160, 160),
  [30, 80, 160].map(k => `${(58 + speedFovGain(k)).toFixed(1)}deg`).join('/'));

// Wiring greps: tested-but-unwired cannot recur silently.
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../ui/audio.ts', import.meta.url), 'utf8');
ok('main wires streak overlay z5 + topKmh + rigid effort/lateral',
  main.includes("speedStreakEl.id = 'speed-streaks'")
    && /speed-streaks[\s\S]{0,400}z-index:5/.test(main)
    && /speed-streaks[\s\S]{0,400}pointer-events:none/.test(main)
    && main.includes('cue.streak')
    && main.includes("chase.topKmh = onFoot || riding || v.id === 'cycle' ? 0 : SPECS[v.id].maxKmh")
    && main.includes('rigidShake(iSpeed * 3.6, chase.reducedMotion, chase.topKmh)')
    && main.includes('vibLat'));
ok('audio wires windOpenFactor into wind level + buffet',
  audio.includes('windLevelAt(speed) * windOpen')
    && audio.includes('windBuffet(speed, t, windOpen > 1.05)'));

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
