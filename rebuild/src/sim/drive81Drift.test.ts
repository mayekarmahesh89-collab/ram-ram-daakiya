// Drive81 lane05: drift/GTA controls verify on merged tree.
// Before (df7a861): bus/ptruck W+A+Space at 50kmh betaPk 0.9deg
// (no drift, plain-turn identical; driftGain .15/.2), thar
// counter-hold bleed 0.6kmh/5s (near-perpetual circle), and
// main-glue W+S pin FAILed stale since Drive79 laneO moved the
// GTA map to ui/gtaControls.ts. Entry is launch-to-speed so
// gear/pedal state is what a player actually has.
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
import { driveInputFromKeys } from '../ui/gtaControls.ts';
import { tyreScratchParams } from '../ui/tyreScratch.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60, D = 57.2958;
const inp = (id: VehicleId, ...c: string[]) =>
  driveInputFromKeys(new Set(c), c.includes('KeyD') ? 'KeyD' : 'KeyA', false, id);
const entry = (id: VehicleId, kmh = 50) => {
  const v = new Vehicle(id);
  for (let i = 0; i < 1500 && v.speed * 3.6 < kmh; i++) v.step(dt, inp(id, 'KeyW'));
  return v;
};
const DRIFT: VehicleId[] = ['pickup', 'sedan', 'truck', 'lorry', 'auto',
  'bike', 'scooter', 'thar', 'rpickup', 'bus', 'ptruck'];

// W+A+Space onset: real slide (betaPk>8) on every drift class,
// clearly beyond plain W+A beta.
for (const id of DRIFT) {
  const v = entry(id); let bp = 0, onset = -1;
  for (let i = 0; i < 72; i++) { v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
    bp = Math.max(bp, Math.abs(v.slipAngle));
    if (onset < 0 && Math.abs(v.yawRate * D) > 10) onset = i * dt; }
  const p = entry(id); let pb = 0;
  for (let i = 0; i < 72; i++) { p.step(dt, inp(id, 'KeyW', 'KeyA'));
    pb = Math.max(pb, Math.abs(p.slipAngle)); }
  chk(`${id} W+A+Space drifts (betaPk>8, >plain+5, onset<0.3s)`,
    bp > 8 && bp > pb + 5 && onset >= 0 && onset < .3,
    `betaPk=${bp.toFixed(1)} plain=${pb.toFixed(1)} onset=${onset.toFixed(2)}s`);
}
// Catchable + stoppable: counter 0.5s lift, then W straight.
for (const id of DRIFT) {
  const v = entry(id);
  for (let i = 0; i < 72; i++) v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
  for (let i = 0; i < 30; i++) v.step(dt, inp(id, 'KeyD'));
  const h = v.heading;
  for (let i = 0; i < 120; i++) v.step(dt, inp(id, 'KeyW'));
  chk(`${id} catch+release straightens (no opposite circle)`,
    Math.abs((v.heading - h) * D) < 8 && Math.abs(v.yawRate * D) < 3,
    `dh2s=${((v.heading - h) * D).toFixed(0)} yaw=${(v.yawRate * D).toFixed(1)}`);
  const s = entry(id);
  for (let i = 0; i < 72; i++) s.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
  const hs = s.heading; let t = -1;
  for (let i = 0; i < 600; i++) { s.step(dt, inp(id, 'KeyS', 'ShiftLeft'));
    if (Math.abs(s.speed * 3.6) < 5) { t = i * dt; break; } }
  chk(`${id} drift stoppable S+Shift (<2.5s, dh<15)`,
    t >= 0 && t < 2.5 && Math.abs((s.heading - hs) * D) < 15,
    `t=${t.toFixed(2)}s dh=${((s.heading - hs) * D).toFixed(0)}`);
}
// Counter-hold costs speed (no free perpetual circle) — thar
// was 0.6kmh/5s. Drive83 lane01: bus un-excluded — sustained
// full counter+Space flipped it by ~3s (beta +11.8 -> -10.1
// @5s); cap shrink + rearDrop .76 is the fix, this is its gate.
// Thar also flipped in aecf6a8 base (rearDrop .48) — fixed same lane.
for (const id of DRIFT) {
  const v = entry(id);
  for (let i = 0; i < 72; i++) v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
  const k0 = v.speed * 3.6;
  for (let i = 0; i < 300; i++) v.step(dt, inp(id, 'KeyW', 'KeyD', 'Space'));
  chk(`${id} counter-hold bleeds >1.5kmh/5s, beta held same sign`,
    k0 - v.speed * 3.6 > 1.5 && v.slipAngle > 5,
    `${k0.toFixed(0)}->${(v.speed * 3.6).toFixed(0)}kmh beta=${v.slipAngle.toFixed(1)}`);
}
// W+S burnout + A/D donut + launch, incl. new kept classes.
for (const id of DRIFT) {
  const v = new Vehicle(id);
  for (let i = 0; i < 180; i++) v.step(dt, inp(id, 'KeyW', 'KeyS'));
  const a = new Vehicle(id), d = new Vehicle(id);
  for (let i = 0; i < 720; i++) { a.step(dt, inp(id, 'KeyW', 'KeyS', 'KeyA'));
    d.step(dt, inp(id, 'KeyW', 'KeyS', 'KeyD')); }
  const floor = ({ sedan: 160, scooter: 80, bus: 130, ptruck: 170 } as Record<string, number>)[id] ?? 300; // Drive126 maxYaw: sedan .35 measured 176, scooter pivot 99, bus .55 measured 147, ptruck .45 measured 187. Others stay >300.
  chk(`${id} W+S burnout held, donuts both ways`,
    v.burnout > .95 && Math.abs(v.speed * 3.6) < 3
      && a.heading * D > floor && d.heading * D < -floor,
    `burnout=${v.burnout.toFixed(2)} kmh=${(v.speed * 3.6).toFixed(1)} donutA=${(a.heading * D).toFixed(0)} donutD=${(d.heading * D).toFixed(0)}`);
}
// Tyre scratch tied to slip: silent grip, loud drift, silent catch.
{
  const g = (alpha: number, beta: number, kmh: number) =>
    tyreScratchParams({ surface: 'tarmac', slipAngleDeg: alpha,
      betaDeg: beta, speedKmh: kmh, loadRatio: 1, kind: 'pickup', longSlip: 0 }).gain; // Drive84: longSlip required by current tyreScratch API
  chk('scratch gain follows slip (grip~0 < drift, speed/load graded)',
    g(3, 2, 50) === 0 && g(14, 13, 43) > .15
      && g(14, 13, 80) > g(14, 13, 43) && g(14, 13, 20) < g(14, 13, 43)
      && g(14, 0, 43) < g(14, 13, 43) / 3,
    `grip=${g(3, 2, 50).toFixed(3)} drift43=${g(14, 13, 43).toFixed(3)} drift80=${g(14, 13, 80).toFixed(3)} beta0=${g(14, 0, 43).toFixed(3)}`);
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
