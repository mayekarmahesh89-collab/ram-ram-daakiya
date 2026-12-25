// Drive65 laneC truck thrill: GTA W+S burnout + A/D donut,
// launch, gear feel, brake/turn anchors. Before: burnout rev
// flare targeted .78 of redline range but the normal rpm pull
// fought it to a .63 equilibrium (truck 1851/2600rpm), donut
// settled 42deg/s (8.5s/circle, pickup 57), wheelSpin 10m/s,
// S-release launch beat plain start by only .40s to 30kmh.
declare const process: any;
import { Vehicle } from './vehicles.ts';
import { paintGate } from '../world/skidMarks.ts';
import { aggregateTyreScratch } from '../ui/tyreScratch.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (throttle = 0, steer = 0, extra: any = {}) =>
  ({ throttle, steer, brake: false, handbrake: false, ...extra });
const BURN = (steer = 0) => IN(1, steer, { burnout: true });

// Burnout: revs actually flare, rear spins/paints/screeches,
// front held, car creeps only.
{
  const v = new Vehicle('truck'); let r: any;
  for (let i = 0; i < 180; i++) r = v.step(dt, BURN(0));
  const agg = aggregateTyreScratch([0, 1, 2, 3].map(i => ({
    slipAngleDeg: Math.abs((v as any).wheelAlphaDeg?.[i] ?? 0),
    longSlip: (v as any).wheelLongSlip[i], loadRatio: 1,
    surface: 'tarmac' as const, speedKmh: Math.abs(r.kmh),
    burnout: r.burnout, brakePedal: r.brakePedal,
    handbrake: false, throttle: 1, absPulse: v.absPulse,
    side: ([-1, 1, -1, 1] as const)[i] })));
  const gate = [0, 1, 2, 3].map(i => paintGate({
    kind: 'pucca', spd: Math.abs(v.speed), latPaint: false,
    longAt: (v as any).wheelLongSlip[i], longSlip: false,
    launch: false, ws: 1, handbrake: false, rear: i >= 2,
    driven: i >= 2, cycleFront: false, contact: true,
    burnout: true } as any));
  chk('truck burnout revs flare >=.80 redline frac (was .63)',
    r.rpmFrac >= .80 && (r.wheelSpin ?? 0) >= 12.5
      && Math.abs(v.speed * 3.6) < 3,
    `rpm=${Math.round(r.rpm)} frac=${r.rpmFrac.toFixed(2)} spin=${(r.wheelSpin ?? 0).toFixed(1)}m/s creep=${(v.speed * 3.6).toFixed(1)}kmh`);
  chk('truck burnout marks rear only + scratch voice at cap',
    gate.join() === 'false,false,true,true'
      && agg.params.mode === 'burnout' && agg.params.gain >= .55,
    `paint=${gate.join()} mode=${agg.params.mode} gain=${agg.params.gain.toFixed(2)} hz=${Math.round(agg.params.hz)}`);
}
// Donut both ways: sustained >=50deg/s, >600deg/12s, bounded
// centre (front pivot), half-steer graded.
for (const steer of [1, -1]) {
  const v = new Vehicle('truck'); let mx = 0, yawSum = 0;
  for (let i = 0; i < 720; i++) { v.step(dt, BURN(steer));
    if (i >= 660) yawSum += v.yawRate;
    if (i > 360) mx = Math.max(mx, Math.hypot(v.x, v.z)); }
  const yaw = yawSum / 60 * 57.3, deg = v.heading * 57.3;
  chk(`truck donut steer=${steer} GTA yaw (was 42deg/s)`,
    Math.sign(yaw) === steer && Math.abs(yaw) >= 50
      && Math.abs(deg) >= 600 && mx < 3.2
      && Math.abs(v.speed * 3.6) < 3,
    `yaw=${yaw.toFixed(1)}deg/s heading=${deg.toFixed(0)}deg centreMax=${mx.toFixed(2)}m`);
}
{
  const half = new Vehicle('truck'), full = new Vehicle('truck');
  for (let i = 0; i < 360; i++) { half.step(dt, BURN(.5));
    full.step(dt, BURN(1)); }
  chk('truck donut half-steer graded 40-75% of full',
    half.yawRate > full.yawRate * .4
      && half.yawRate < full.yawRate * .75,
    `half=${(half.yawRate * 57.3).toFixed(0)} full=${(full.yawRate * 57.3).toFixed(0)}deg/s`);
}
// S-release launch beats plain start by >=.42s to 30kmh.
{
  const launch = new Vehicle('truck');
  for (let i = 0; i < 180; i++) launch.step(dt, BURN(0));
  let lt = 0, pt = 0; const plain = new Vehicle('truck');
  for (let i = 0; i < 600 && !lt; i++) { launch.step(dt, IN(1));
    if (launch.speed * 3.6 >= 30) lt = (i + 1) * dt; }
  for (let i = 0; i < 600 && !pt; i++) { plain.step(dt, IN(1));
    if (plain.speed * 3.6 >= 30) pt = (i + 1) * dt; }
  chk('truck burnout-release launch thrill (was .40s gain)',
    pt - lt >= .42, `launch=${lt.toFixed(2)}s plain=${pt.toFixed(2)}s`);
}
// Anchors: accel/gear/brake/turn identity unchanged by laneC.
{
  const v = new Vehicle('truck');
  let t60 = 0, prevG = 1, preRpm = 0, drops: number[] = [];
  let pending: { pre: number; min: number; left: number } | null = null;
  for (let i = 0; i < 60 * 15; i++) { const r = v.step(dt, IN(1));
    if (!t60 && v.speed * 3.6 >= 60) t60 = (i + 1) * dt;
    if (r.gear !== prevG) { pending = { pre: preRpm, min: r.rpm, left: 36 };
      prevG = r.gear; }
    if (pending) { pending.min = Math.min(pending.min, r.rpm);
      if (--pending.left <= 0) { drops.push(1 - pending.min / pending.pre);
        pending = null; } }
    preRpm = r.rpm; }
  chk('truck 0-60 + 4 upshifts each with >=15% rpm drop',
    t60 > 9.0 && t60 < 9.7 // Drive79 laneI: 9.62->9.37 (4th/5th pull, cap kept) && drops.length === 4
      && drops.every(d => d >= .15),
    `0-60=${t60.toFixed(2)}s drops=${drops.map(d => (d * 100).toFixed(0) + '%').join('/')}`);
  const b = new Vehicle('truck'); b.speed = 60 / 3.6; let peak = 0;
  for (let i = 0; i < 900 && b.speed > .05; i++)
    peak = Math.min(peak, b.step(dt, IN(-1)).accel);
  const dist = Math.hypot(b.x, b.z);
  chk('truck S-brake 60-0 anchor', dist > 22 && dist < 29
    && peak < -5 && peak > -6.5,
    `dist=${dist.toFixed(1)}m peak=${peak.toFixed(2)}m/s2`);
  const t = new Vehicle('truck'); t.speed = 60 / 3.6; let r: any;
  for (let i = 0; i < 180; i++) r = t.step(dt, IN(1, 1));
  const R = Math.abs(t.speed / Math.max(.01, t.yawRate));
  chk('truck full-lock turn @60 anchor (grip-capped, not twitchy)',
    R > 30 && R < 48 && r.latG > .55 && r.latG < .8,
    `R=${R.toFixed(1)}m latG=${r.latG.toFixed(2)} kmh=${(t.speed * 3.6).toFixed(1)}`);
}
console.log(fail ? `truckThrill: ${fail} FAIL` : 'truckThrill: ALL PASS');
if (fail) process.exit(1);
