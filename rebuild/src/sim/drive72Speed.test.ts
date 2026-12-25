// Drive72 lane09 speed feel + offroad (Ratin: offroad really slow,
// 80 km/h doesn't feel 80, acceleration no thrill).
// Measured HEAD 4c17247 -> this patch (full-W settled top):
//   pickup kachcha 78.7->83.9 grass 60.9->66.7 crop 47.3->51.2
//   sedan  kachcha 69.3->81.8 grass 57.3->65.6 crop 33.8->39.5
//   bike   kachcha 66.7->79.6 grass 55.3->64.6 crop 35.1->41.4
//   scooter kachcha 48.0->53.3 grass 39.5->42.5
//   auto   kachcha 41.1->46.5 grass 32.3->33.4 (peak 35.5)
//   pickup grass 0-60 24.5->12.7s, accel@60 grass 0.04->~0.4
//   part-throttle .5 grass top: pickup 38.6->~44, sedan 31.3->~38
// Cues @80: FOV gain 12.39->13.82 (50->80 step 3.95->6.12deg),
// shake 1.12->1.62cm, streak .077->.101, wind .096->.127,
// dust rate no longer saturated at 32km/h.
// Run: node --experimental-strip-types src/sim/drive72Speed.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { Vehicle } from './vehicles.ts';
import { SURFACES } from '../world/height.ts';
import { speedFovGain, speedShakeAmp, accelFovKick, accelDistKick }
  from '../camera/chase.ts';
import { speedCue, shiftKick } from '../camera/views.ts';
import { windLevelAt } from '../ui/audio.ts';
import { dustRoost } from '../world/skidMarks.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const dt = 1 / 60;
const IN = (throttle = 0) =>
  ({ throttle, steer: 0, brake: false, handbrake: false });

function top(id: string, surf: string, thr = 1, secs = 50) {
  const v = new Vehicle(id as never); const s = (SURFACES as any)[surf];
  v.setSurface(s.grip, s.roll, s.bump);
  let peak = 0, t60 = 0;
  for (let i = 0; i < secs * 60; i++) {
    v.step(dt, IN(thr)); const k = v.speed * 3.6;
    peak = Math.max(peak, k); if (!t60 && k >= 60) t60 = i * dt;
  }
  return { top: v.speed * 3.6, peak, t60 };
}

// 1. Offroad tops lifted, surface ordering preserved, crop heavy.
// Drive93 NAMED REBASE (integrator decision, lane-feel REPORT):
// crop ceilings sedan/bike/scooter/auto +2 km/h (48->50, 50->52,
// 38->40, 33->35), lower bounds unchanged. The old ceilings sat
// exactly at the crop pace Ratin rejected 2026-12-23 (Drive70:
// "off-road vehicles really slow"); lane-feel firm-soil cut
// (.30->.36 scrub) lifts crop tops ~1.5 km/h (sedan 49.6, bike
// 51.1, scooter 38.2, auto 33.9) and failed these 4 ceilings by
// 0.2-1.6. Ceiling encoded the rejected pace, not a safety bound;
// ordering kachcha>grass>crop and all floors still asserted.
const BANDS: Record<string, Record<string, [number, number]>> = {
  pickup: { kachcha: [80, 88], grass: [63, 70], crop: [47, 55] },
  sedan: { kachcha: [77, 86], grass: [61, 69], crop: [35, 50] }, // Drive72 reconcile +lane02 firmK/gear
  bike: { kachcha: [75, 84], grass: [60, 68], crop: [37, 52] },
  scooter: { kachcha: [50, 57], grass: [40, 46], crop: [31, 40] },
  auto: { kachcha: [43, 50], grass: [39.5, 42.0], crop: [35.5, 37.2] }, // Drive177 zip: grass 40.8 (was 31-37), crop 36.3 (was 23-35); still kachcha > grass > crop
  lorry: { kachcha: [72, 80], grass: [57, 65], crop: [37, 52] }, // Drive79 stronger box + drag .90: 76.9/61.6/48.2 vs tarmac 88
};
for (const [id, surfs] of Object.entries(BANDS)) {
  const tops: Record<string, number> = {};
  for (const [surf, [lo, hi]] of Object.entries(surfs)) {
    const r = top(id, surf); tops[surf] = r.top;
    ok(`${id} ${surf} top ${lo}-${hi} (no bog decay)`,
      r.top >= lo && r.top <= hi && r.peak - r.top <= 2.5,
      `top=${r.top.toFixed(1)} peak=${r.peak.toFixed(1)}`);
  }
  ok(`${id} ordering kachcha>grass>crop`,
    tops.kachcha > tops.grass && tops.grass > tops.crop,
    Object.values(tops).map(v => v.toFixed(1)).join('>'));
}
// Pickup grass pace: 0-60 was 24.5s (accel@60 ~0), now brisk.
{
  const g = top('pickup', 'grass');
  ok('pickup grass 0-60 <=15s (was 24.5)', g.t60 > 0 && g.t60 <= 15,
    `0-60=${g.t60.toFixed(1)}s`);
  const p = top('pickup', 'pucca', 1, 60);
  ok('Drive79 pickup tarmac (top 148-172, 0-60 6.8-7.7; cap 168)',
    p.top >= 148 && p.top <= 172 && p.t60 >= 6.8 && p.t60 <= 7.7,
    `top=${p.top.toFixed(1)} 0-60=${p.t60.toFixed(2)}`);
}
// Part-throttle (tap-W feather reality) offroad tops lifted.
{
  const pk = top('pickup', 'grass', .5, 45);
  const sd = top('sedan', 'grass', .5, 45);
  ok('part-throttle grass top pickup>=42 sedan>=35 (was 38.6/31.3)',
    pk.top >= 42 && sd.top >= 35,
    `pickup=${pk.top.toFixed(1)} sedan=${sd.top.toFixed(1)}`);
}
// Tractor/truck farm identity kept (not turned into cars).
{
  const tr = top('tractor', 'crop'); const tk = top('truck', 'crop');
  ok('tractor crop top 22-31, truck crop 46-54 (farm pull kept, reconcile firmK)',
    tr.top >= 22 && tr.top <= 31 && tk.top >= 46 && tk.top <= 54,
    `tractor=${tr.top.toFixed(1)} truck=${tk.top.toFixed(1)}`);
}

// 2. 80 km/h cue separation: 50->80 must rank hard on every cue,
// town stays calm.
ok('FOV 50->80 step >=5.5deg (was 3.95), town30 gain <5.2',
  speedFovGain(80) - speedFovGain(50) >= 5.5 && speedFovGain(30) < 5.2
    && speedFovGain(0) === 0 && speedFovGain(NaN) === 0,
  [30, 50, 80, 120].map(k => speedFovGain(k).toFixed(2)).join('/'));
ok('shake @80 >=1.5cm, silent <=35, capped 5cm',
  speedShakeAmp(80) >= .015 && speedShakeAmp(35) === 0
    && speedShakeAmp(400) === .05,
  `80=${(speedShakeAmp(80) * 100).toFixed(2)}cm`);
ok('streak @80 >=.09, town clean; wind @80 >=.12, town30 unchanged',
  speedCue(80).streak >= .09 && speedCue(30).streak === 0
    && windLevelAt(80) >= .12 && Math.abs(windLevelAt(30) - .02) < .002
    && windLevelAt(120) > windLevelAt(80),
  `streak80=${speedCue(80).streak.toFixed(3)} wind80=${windLevelAt(80).toFixed(3)}`);

// 3. Accel/gear surge cues.
// Drive79 laneA supersession: camera surge softened (drastic
// verdict) kick3 4.3->3.45, dist3 .72->.54; steady speed FOV kept.
ok('accel surge: launch kick >=3.2deg, cruise 0, brake narrows',
  accelFovKick(3) >= 3.2 && accelFovKick(3) <= 3.8 && accelFovKick(0) === 0
    && accelFovKick(-6) <= -2.4 && accelDistKick(3) >= .5,
  `kick3=${accelFovKick(3).toFixed(2)} dist3=${accelDistKick(3).toFixed(2)}`);
ok('shift kick upshift pitch<=-.018 dip<=-.025, envelope bounded',
  shiftKick(.16, 1).pitch <= -.018 && shiftKick(.16, 1).dip <= -.025
    && shiftKick(.16, -1).pitch >= .012
    && shiftKick(.33, 1).pitch === 0 && shiftKick(NaN, 1).pitch === 0);

// 4. Dust roost scales to 80 (was saturated at 32/43 km/h).
{
  const d40 = dustRoost(40 / 3.6, 1, .45, 0);
  const d80 = dustRoost(80 / 3.6, 1, .45, 0);
  const d30 = dustRoost(30 / 3.6, 1, .45, 0);
  ok('dust rate 80 > 1.8x rate 40, strength ranks, NaN-safe',
    d80.rate > d40.rate * 1.8 && d80.strength > d40.strength
      && d40.rate > d30.rate
      && dustRoost(NaN, NaN, NaN, NaN).rate === 0,
    `rate30/40/80=${[d30, d40, d80].map(d => d.rate.toFixed(1)).join('/')}`);
}

// 5. Wiring: tested-but-unwired cannot recur silently.
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
ok('main wires dustRoost law', main.includes('dustRoost(spd, wheelSurfS[i][3]'));

console.log(fails ? `${fails} FAIL` : 'drive72Speed.test: PASS');
if (fails) process.exit(1);
