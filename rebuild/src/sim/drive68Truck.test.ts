// Drive68 lane05 truck: Ratin — acceleration thrill, GTA
// W+S burnout + A/D donuts, torque/brake/turn physics, enter
// farm. Headless numbers only; feel/Gate0 judged in Chrome.
//
// Before (HEAD 12ed42c) -> after, flat tarmac 60Hz unless noted:
//   0-40 / 0-60     5.68 / 9.93s -> 5.42 / 9.60s (pickup 4.08/7.25)
//   peak accel      2.80 -> 2.94 m/s2; rolling 40-60 4.75 -> 4.68s
//   thr.4 0-30      9.62 -> 8.00s (pedal exp 1.0 -> .86)
//   S brake 60-0    25.4 -> 24.7m (pickup 18.1: identity kept)
//   burnout walk    3.17 -> 2.51m/10s, creep 1.15 -> .91kmh
//   donut yaw       54.7 -> 58.0deg/s both ways, orbit centreMax 2.60m
//   S-release       to30 3.50 -> 3.32s (plain 3.75s)
//   crop field      0-30 8.45 -> 5.77s, top 38.8 -> 48.3kmh
//                   (OFFROAD drag 1.1->.82, mu .95->1.06)
// Run: node --experimental-strip-types src/sim/drive68Truck.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
import { obstacleResponse } from './obstacle.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0, s = 0, e: any = {}) =>
  ({ throttle: t, steer: s, brake: false, handbrake: false, ...e });
const BURN = (s = 0) => IN(1, s, { burnout: true });
const CROP = { grip: .60, roll: 1, bump: 1 }; // height.ts SURFACES.crop

function runTo(id: VehicleId, kmhT: number, thr = 1, surf?: any) {
  const v = new Vehicle(id); if (surf) v.surface = surf;
  let peak = 0;
  for (let i = 0; i < 60 * 30; i++) {
    peak = Math.max(peak, v.step(dt, IN(thr)).accel);
    if (v.speed * 3.6 >= kmhT) return { t: (i + 1) * dt, peak, v };
  }
  return { t: 0, peak, v };
}

// Accel thrill + hierarchy: faster, still behind pickup,
// still ahead of auto, cap/identity untouched.
{
  const t40 = runTo('truck', 40), t60 = runTo('truck', 60);
  const p40 = runTo('pickup', 40).t, a40 = runTo('auto', 40).t;
  // Drive79 laneA supersession (Ratin: acceleration too drastic):
  // peak deliberately trimmed 2.94->2.72, 0-40 5.40->5.52; band
  // now caps peak too. Pace/grade/part-throttle pins unchanged.
  chk('Drive68/79 truck 0-40<=5.65s 0-60<=9.85s peak 2.65..3.0 (A+M rebase, measured 2.93, base 2.94)',
    t40.t > 0 && t40.t <= 5.65 && t60.t > 0 && t60.t <= 9.85
      && t60.peak >= 2.65 && t60.peak <= 3.0,
    `0-40=${t40.t.toFixed(2)}s 0-60=${t60.t.toFixed(2)}s peak=${t60.peak.toFixed(2)}`);
  chk('Drive68 hierarchy pickup<truck<auto 0-40, top cap 62',
    p40 < t40.t && t40.t < a40 && t60.v.speed * 3.6 <= 62.5,
    `pickup=${p40.toFixed(2)} truck=${t40.t.toFixed(2)} auto=${a40.toFixed(2)}`);
  const part = runTo('truck', 30, .4);
  chk('Drive68 truck part-throttle bite thr.4 0-30<=8.30s (was 8.2, Drive126 laden)',
    part.t > 0 && part.t <= 8.30, `0-30=${part.t.toFixed(2)}s`);
  const roll = new Vehicle('truck'); roll.speed = 40 / 3.6;
  let rt = 0;
  for (let i = 0; i < 900 && !rt; i++) { roll.step(dt, IN(1));
    if (roll.speed * 3.6 >= 60) rt = (i + 1) * dt; }
  chk('Drive68 truck rolling 40-60<=4.72s (was 4.75)',
    rt > 0 && rt <= 4.72, `40-60=${rt.toFixed(2)}s`);
}

// Brake/turn anchors: stronger pedal, still a truck.
{
  const b = new Vehicle('truck'); b.speed = 60 / 3.6; let peak = 0;
  for (let i = 0; i < 900 && b.speed > .05; i++)
    peak = Math.min(peak, b.step(dt, IN(-1)).accel);
  const dist = Math.hypot(b.x, b.z);
  chk('Drive68 truck S-brake 60-0 22-26m (was 25.4, pickup 18.1)',
    dist >= 22 && dist <= 26 && peak < -5.5,
    `dist=${dist.toFixed(1)}m peak=${peak.toFixed(2)}`);
  const t = new Vehicle('truck'); t.speed = 60 / 3.6; let r: any;
  for (let i = 0; i < 180; i++) r = t.step(dt, IN(1, 1));
  const R = Math.abs(t.speed / Math.max(.01, t.yawRate));
  chk('Drive68 truck full-lock turn @60 grip-capped anchor',
    R > 34 && R < 48 && r.latG > .55 && r.latG < .8,
    `R=${R.toFixed(1)}m latG=${r.latG.toFixed(2)}`);
}

// GTA burnout: held (not walking off), revs/spin up;
// donut both ways sustained, tight centre; launch beats plain.
{
  const v = new Vehicle('truck'); let r: any;
  for (let i = 0; i < 600; i++) r = v.step(dt, BURN(0));
  chk('Drive68 truck burnout held walk<=2.8m/10s (was 3.17)',
    Math.hypot(v.x, v.z) <= 2.8 && Math.abs(v.speed * 3.6) < 1.2
      && r.rpmFrac >= .78 && (r.wheelSpin ?? 0) >= 12.5
      && v.wheelLongSlip[2] > .9,
    `walk=${Math.hypot(v.x, v.z).toFixed(2)}m creep=${(v.speed * 3.6).toFixed(2)}kmh rpmFrac=${r.rpmFrac.toFixed(2)} spin=${(r.wheelSpin ?? 0).toFixed(1)}`);
  for (const steer of [1, -1]) {
    const d = new Vehicle('truck'); let mx = 0;
    for (let i = 0; i < 720; i++) { d.step(dt, BURN(steer));
      if (i > 360) mx = Math.max(mx, Math.hypot(d.x, d.z)); }
    chk(`Drive68 truck donut steer=${steer} yaw>=55deg/s (was 54.7)`,
      Math.sign(d.yawRate) === steer
        && Math.abs(d.yawRate * 57.3) >= 55
        && Math.abs(d.heading * 57.3) >= 620 && mx < 2.8,
      `yaw=${(d.yawRate * 57.3).toFixed(1)}deg/s heading=${(d.heading * 57.3).toFixed(0)}deg centreMax=${mx.toFixed(2)}m`);
  }
  const launch = new Vehicle('truck');
  for (let i = 0; i < 180; i++) launch.step(dt, BURN(0));
  let lt = 0;
  for (let i = 0; i < 600 && !lt; i++) { launch.step(dt, IN(1));
    if (launch.speed * 3.6 >= 30) lt = (i + 1) * dt; }
  const plain = runTo('truck', 30).t;
  chk('Drive68 truck S-release launch beats plain >=.42s to 30',
    plain - lt >= .42, `launch=${lt.toFixed(2)}s plain=${plain.toFixed(2)}s`);
}

// Enter farm: bund is rollover with scrub far under drive
// accel (throttle wins at crawl), crop field pulls through
// instead of bogging, entry at road speed keeps momentum.
{
  const bund = obstacleResponse('truck',
    { cls: 'steppable', y0: 0, y1: .34, footprintR: .4,
      material: 'earth' }, 1);
  chk('Drive68 truck farm bund .34m rollover, scrub@1m/s<0.15',
    bund.response === 'rollover' && bund.scrub < .15,
    `response=${bund.response} scrub=${bund.scrub.toFixed(3)}m/s2`);
  const f = runTo('truck', 30, 1, CROP);
  const top = new Vehicle('truck'); top.surface = CROP;
  for (let i = 0; i < 60 * 25; i++) top.step(dt, IN(1));
  chk('Drive68 truck crop field 0-30<=6.2s top>=45 (was 8.45/38.8)',
    f.t > 0 && f.t <= 6.2 && top.speed * 3.6 >= 45
      && top.speed * 3.6 < 62,
    `0-30=${f.t.toFixed(2)}s top=${(top.speed * 3.6).toFixed(1)}kmh`);
  const entry = new Vehicle('truck'); entry.surface = CROP;
  entry.speed = 30 / 3.6;
  for (let i = 0; i < 300; i++) entry.step(dt, IN(1));
  chk('Drive68 truck farm entry @30 gains speed (was 35.1@5s)',
    entry.speed * 3.6 >= 38,
    `kmh@5s=${(entry.speed * 3.6).toFixed(1)}`);
  const grade = new Vehicle('truck');
  for (let i = 0; i < 600; i++) { grade.grade = .2;
    grade.step(dt, IN(1)); }
  chk('Drive68 truck torque grade .2 pulls (was 20, Drive126 laden 19.8 still above 18.5)',
    grade.speed * 3.6 >= 19.7,
    `kmh=${(grade.speed * 3.6).toFixed(1)} gear=${grade.gear}`);
}

console.log(fail ? `drive68Truck: ${fail} FAIL` : 'drive68Truck: ALL PASS');
if (fail) process.exit(1);
