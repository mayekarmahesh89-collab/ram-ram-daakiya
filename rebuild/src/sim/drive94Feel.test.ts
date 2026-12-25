// Drive94 lane-feel verify (Ratin 20:47 accel drastic yet gear1
// 3-4s, torque missing, drift circling, W+A+Space, 80=80,
// offroad slow). Base b18c09d9 measured: auto gear1 3.43s
// (worst), 0-40 8.65, peak 1.81, a.3 1.73; bus counter-hold
// @30 GAINED 24.7->26.5 (beta ~9.5 starved slip-work tax
// gate smooth01(9,15) to ~0). Fix: auto late-gear torque
// curve (launch/peak/tip-in unchanged), heavy (>=4000kg)
// tax beta gate 6-12. No pin relaxed. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/sim/drive94Feel.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
import { SURFACES } from '../world/height.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0, s = 0, hb = false) =>
  ({ throttle: t, steer: s, brake: false, handbrake: hb });
// Auto: gear1/0-40/crop faster than base, tip-in+peak NOT up.
{
  const v = new Vehicle('auto');
  let g1 = 0, t40 = 0, peak = 0, a3 = 0;
  for (let i = 0; i < 1800; i++) {
    const r = v.step(dt, IN(1)); const t = (i + 1) * dt;
    if (i === 17) a3 = r.accel; peak = Math.max(peak, r.accel);
    if (!g1 && v.gear > 1) g1 = t;
    if (!t40 && v.speed * 3.6 >= 40) { t40 = t; break; }
  }
  const c = new Vehicle('auto'); const s = (SURFACES as any).crop;
  c.setSurface(s.grip, s.roll, s.bump); let tc = 0;
  for (let i = 0; i < 1800 && !tc; i++) {
    c.step(dt, IN(1)); if (c.speed * 3.6 >= 30) tc = (i + 1) * dt;
  }
  chk('auto gear1<=3.25 0-40<=7.75 crop0-30<=13.7, a.3<=1.89 peak<=1.98 (Drive189 1st shape a.3 1.74->1.89 measured 1.88; peak cap kept)',
    g1 <= 3.25 && t40 <= 7.75 && tc <= 13.7 && a3 <= 1.89 && peak <= 1.98,
    `g1 3.43->${g1.toFixed(2)} 0-40 8.65->${t40.toFixed(2)} crop 13.8->${tc.toFixed(1)} a.3=${a3.toFixed(2)} pk=${peak.toFixed(3)}`);
}
// Heavy counter-hold bleeds at village speed, beta held;
// light fleet unchanged class (pickup/sedan/auto bleed).
for (const id of ['bus', 'ptruck', 'pickup', 'sedan', 'auto'] as VehicleId[]) {
  const v = new Vehicle(id);
  for (let i = 0; i < 3600 && v.speed * 3.6 < 30; i++) v.step(dt, IN(1));
  for (let i = 0; i < 72; i++) v.step(dt, IN(1, 1, true));
  const k0 = v.speed * 3.6;
  for (let i = 0; i < 300; i++) v.step(dt, IN(1, -1, true));
  chk(`${id} counter-hold@30 bleeds >=0.3, beta held >5`,
    v.speed * 3.6 < k0 - .3 && v.slipAngle > 5,
    `${k0.toFixed(1)}->${(v.speed * 3.6).toFixed(1)}kmh/5s beta=${v.slipAngle.toFixed(1)}`);
}
console.log(fail ? `drive94Feel: ${fail} FAIL` : 'drive94Feel: ALL PASS');
process.exit(fail ? 1 : 0);
