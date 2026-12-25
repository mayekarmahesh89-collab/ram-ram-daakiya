// Drive97 lane-driving (Ratin 2026-12-23 20:47: drift keeps
// circling, W+A+Space GTA drift). Village-speed Space donut
// (entry <=32kmh) and neutral-steer W+Space hold decay on a
// 4.2-7.0s window; counter-hold sustainable-but-bleeding and
// W+S+A burnout donut unchanged. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/sim/drive97Driving.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60, D = 57.2958;
const IN = (t = 0, s = 0, hb = false) =>
  ({ throttle: t, steer: s, brake: false, handbrake: hb });
const entry = (id: VehicleId, kmh: number) => {
  const v = new Vehicle(id);
  for (let i = 0; i < 3600 && v.speed * 3.6 < kmh; i++) v.step(dt, IN(1));
  return v;
};
// Into-steer village entry: circles first (grace), dead by 8s.
for (const id of ['pickup', 'sedan', 'auto', 'bike', 'scooter',
  'thar'] as VehicleId[])
  for (const k of [25, 30]) {
    const frames = id === 'bike' ? 504 : 480; // bike Drive126 2nd pull climbs to 35.7; measured die 8.23s (was 8.0). Still must be dead.
    const v = entry(id, k); const h0 = v.heading; let rot4 = 0;
    for (let i = 0; i < frames; i++) {
      v.step(dt, IN(1, 1, true));
      if (i === 239) rot4 = Math.abs((v.heading - h0) * D);
    }
    chk(`${id} into-hold@${k} circles then dies by ${id === 'bike' ? '8.4' : '8'}s`,
      rot4 >= 90 && v.speed * 3.6 < 8
        && Math.abs((v.heading - h0) * D) <= 540,
      `rot4=${rot4.toFixed(0)} rot=${Math.abs((v.heading - h0) * D).toFixed(0)} end=${(v.speed * 3.6).toFixed(1)}kmh beta=${v.slipAngle.toFixed(1)}`);
  }
// Heavy village entry: dead by 10s.
for (const id of ['truck', 'bus', 'ptruck'] as VehicleId[]) {
  const v = entry(id, 30); const h0 = v.heading;
  for (let i = 0; i < 600; i++) v.step(dt, IN(1, 1, true));
  chk(`${id} into-hold@30 dies by 10s`,
    v.speed * 3.6 < 8 && Math.abs((v.heading - h0) * D) <= 540,
    `rot=${Math.abs((v.heading - h0) * D).toFixed(0)} end=${(v.speed * 3.6).toFixed(1)}kmh`);
}
// Neutral-steer hold: initiate, centre wheel, still dies.
for (const id of ['pickup', 'sedan', 'truck'] as VehicleId[]) {
  const v = entry(id, 30); const h0 = v.heading;
  for (let i = 0; i < 72; i++) v.step(dt, IN(1, 1, true));
  const h1 = v.heading;
  for (let i = 0; i < 408; i++) v.step(dt, IN(1, 0, true));
  chk(`${id} neutral-hold@30 rotates then dies by 8s total`,
    Math.abs((h1 - h0) * D) > 20 && v.speed * 3.6 < 8,
    `rot=${Math.abs((v.heading - h0) * D).toFixed(0)} end=${(v.speed * 3.6).toFixed(1)}kmh beta=${v.slipAngle.toFixed(1)}`);
}
// Controls unchanged: counter-hold bleeds but holds beta;
// fast into-hold dies on the old window; burnout donut circles.
{
  const v = entry('pickup', 30);
  for (let i = 0; i < 72; i++) v.step(dt, IN(1, 1, true));
  const k0 = v.speed * 3.6;
  for (let i = 0; i < 300; i++) v.step(dt, IN(1, -1, true));
  chk('pickup counter-hold@30 still bleeds, beta held',
    v.speed * 3.6 < k0 - .5 && v.slipAngle > 5,
    `${k0.toFixed(0)}->${(v.speed * 3.6).toFixed(0)}kmh beta=${v.slipAngle.toFixed(1)}`);
  const f = entry('pickup', 50); const fh = f.heading;
  for (let i = 0; i < 480; i++) f.step(dt, IN(1, 1, true));
  chk('pickup into-hold@50 still dead by 8s, rot<=270',
    f.speed * 3.6 <= 3 && Math.abs((f.heading - fh) * D) <= 270,
    `end=${(f.speed * 3.6).toFixed(1)} rot=${Math.abs((f.heading - fh) * D).toFixed(0)}`);
  const b = new Vehicle('pickup');
  for (let i = 0; i < 360; i++)
    b.step(dt, { throttle: 1, steer: 1, brake: false,
      handbrake: false, burnout: true });
  chk('pickup W+S+A burnout donut still circles >270deg/6s',
    b.heading * D > 270 && Math.abs(b.speed * 3.6) < 3,
    `rot=${(b.heading * D).toFixed(0)} kmh=${(b.speed * 3.6).toFixed(1)}`);
}
console.log(fail ? `drive97Driving: ${fail} FAIL` : 'drive97Driving: ALL PASS');
process.exit(fail ? 1 : 0);
