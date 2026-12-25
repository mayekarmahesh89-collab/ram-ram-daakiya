// Drive126 DRIFT-SUSTAIN (GAPS blocker4): counter-hold settles
// at the sustain cap instead of bogging 3-11kmh; into/neutral
// still decay (Drive97); bogged car recovers by countering late;
// caps surfaced in driftState. Baseline-first: on pre-patch tree
// sustain/bog-recovery/caps FAIL, into/neutral controls PASS.
// Run: node --experimental-strip-types src/sim/drive126Drift.test.ts
declare const process: any;
import { Vehicle, driftSustainKmh, type VehicleId } from './vehicles.ts';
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
// Caps reachable: formula bands per class, dead classes 0.
chk('sustain caps reachable/banded',
  driftSustainKmh('pickup', 30) === 21.6
    && driftSustainKmh('pickup', 50) === 32
    && driftSustainKmh('bike', 30) === 21.6
    && driftSustainKmh('bus', 30) === 20.4
    && driftSustainKmh('cycle', 30) === 0
    && driftSustainKmh('tractor', 30) === 0
    && driftSustainKmh('pickup', 12) === 0);
// Counter-hold sustains AT cap for 10s (not bog, not gain).
for (const id of ['pickup', 'sedan', 'auto', 'bike', 'truck',
  'thar'] as VehicleId[]) {
  const v = entry(id, 30); const h0 = v.heading;
  for (let i = 0; i < 72; i++) v.step(dt, IN(1, 1, true));
  const cap = v.driftState.sustainKmh;
  for (let i = 0; i < 600; i++) v.step(dt, IN(1, -1, true));
  const end = v.speed * 3.6;
  chk(`${id} counter-hold@30 sustains at cap ${cap.toFixed(1)}`,
    cap > 0 && end >= cap - 3 && end <= cap + 6
      && v.slipAngle > 5
      && Math.abs((v.heading - h0) * D) >= 150,
    `end=${end.toFixed(1)}kmh beta=${v.slipAngle.toFixed(1)} rot=${Math.abs((v.heading - h0) * D).toFixed(0)}`);
}
// Bog recovery: into-hold 6s (bogged), counter late, speed returns.
{
  const v = entry('pickup', 30);
  for (let i = 0; i < 360; i++) v.step(dt, IN(1, 1, true));
  const bog = v.speed * 3.6, cap = v.driftState.sustainKmh;
  for (let i = 0; i < 300; i++) v.step(dt, IN(1, -1, true));
  chk('pickup bogged into-hold recovers by countering',
    bog < 14 && v.speed * 3.6 >= Math.max(16, cap - 4)
      && v.slipAngle > 4,
    `bog=${bog.toFixed(1)} -> ${(v.speed * 3.6).toFixed(1)}kmh cap=${cap.toFixed(1)} beta=${v.slipAngle.toFixed(1)}`);
}
// Controls: into/neutral still die; caps surfaced in driftState.
{
  const v = entry('pickup', 30);
  for (let i = 0; i < 480; i++) v.step(dt, IN(1, 1, true));
  chk('pickup into-hold@30 still dies by 8s (Drive97 kept)',
    v.speed * 3.6 < 8, `end=${(v.speed * 3.6).toFixed(1)}kmh`);
  const c = entry('pickup', 30);
  for (let i = 0; i < 72; i++) c.step(dt, IN(1, 1, true));
  const st = c.driftState;
  chk('caps surfaced: sustain/betaWall/yawCap/entry',
    st.sustainKmh > 18 && st.betaWallDeg > 13 && st.betaWallDeg < 19
      && st.yawCapDegS > 40 && st.yawCapDegS < 65
      && st.entryKmh > 25,
    JSON.stringify(st));
}
console.log(fail ? `drive126Drift: ${fail} FAIL` : 'drive126Drift: ALL PASS');
process.exit(fail ? 1 : 0);
