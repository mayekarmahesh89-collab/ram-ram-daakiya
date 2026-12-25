// Drive89 lane-driving (Ratin: accel too drastic yet gear1 slow,
// torque missing, drift keeps circling — weight/speed/pressure
// govern, W+A+Space GTA drift, 80 feels 80, burnout/donuts).
// Audit of Drive87 HEAD 3c0566b: launch/drift-entry/counter-hold
// (Drive86) hold, but held W+A+Space settled into a perpetual
// ~13kmh R~4m donut (beta~7, yaw~50deg/s forever, scooter
// 26kmh@15s) and beta was pinned ~13deg at any entry speed.
// Fix: long-hold into-steer decay (feed+scrub past 2.8s) and
// speed-graded into-steer beta wall >55kmh. Counter-hold and
// W+S+A burnout donut stay sustainable. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/sim/drive89Driving.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
import { driveInputFromKeys } from '../ui/gtaControls.ts';
import { speedCue } from '../camera/views.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60, D = 57.2958;
const inp = (id: VehicleId, ...c: string[]) =>
  driveInputFromKeys(new Set(c), c.includes('KeyD') ? 'KeyD' : 'KeyA', false, id);
const entry = (id: VehicleId, kmh: number) => {
  const v = new Vehicle(id);
  for (let i = 0; i < 3600 && v.speed * 3.6 < kmh; i++) v.step(dt, inp(id, 'KeyW'));
  return v;
};
// Held W+A+Space: rotates first, then locked rear wins — no
// perpetual circle (was 13kmh/50deg/s at 15s, rot ~600deg).
for (const id of ['pickup', 'sedan', 'truck', 'lorry', 'auto', 'bike',
  'scooter', 'thar', 'rpickup', 'bus', 'ptruck'] as VehicleId[]) {
  const fast = ['pickup', 'sedan', 'thar', 'rpickup', 'bike'].includes(id);
  const v = entry(id, fast ? 80 : 50); const h0 = v.heading;
  let bp = 0;
  for (let i = 0; i < 720; i++) {
    v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
    bp = Math.max(bp, Math.abs(v.slipAngle));
  }
  chk(`${id} held W+A+Space drifts then dies by 12s (no endless circle)`,
    bp > 9 && v.speed * 3.6 < 3 && Math.abs(v.yawRate * D) < 8
      && Math.abs((v.heading - h0) * D) > 120,
    `betaPk=${bp.toFixed(0)} end=${(v.speed * 3.6).toFixed(0)}kmh yaw=${Math.abs(v.yawRate * D).toFixed(0)} rot=${Math.abs((v.heading - h0) * D).toFixed(0)}deg`);
}
// Low-speed-entry donut is the intentional circle: sustains.
{
  const v = entry('pickup', 30); const h0 = v.heading;
  for (let i = 0; i < 480; i++) v.step(dt, inp('pickup', 'KeyW', 'KeyA', 'Space'));
  chk('pickup low-speed-entry (30) donut circles then dies by 8s',
    Math.abs((v.heading - h0) * D) >= 180
      && Math.abs((v.heading - h0) * D) <= 540 && v.speed * 3.6 < 8,
    `rot=${Math.abs((v.heading - h0) * D).toFixed(0)}deg kmh=${(v.speed * 3.6).toFixed(0)}`);
}
// Counter-hold is the sustainable drift: still sliding at 8s.
for (const id of ['pickup', 'sedan', 'truck', 'scooter'] as VehicleId[]) {
  const v = entry(id, 50);
  for (let i = 0; i < 72; i++) v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
  for (let i = 0; i < 480; i++) v.step(dt, inp(id, 'KeyW', 'KeyD', 'Space'));
  chk(`${id} counter-hold drift sustainable 8s`,
    v.speed * 3.6 > 25 && Math.abs(v.slipAngle) > 8,
    `end=${(v.speed * 3.6).toFixed(0)}kmh beta=${v.slipAngle.toFixed(1)}`);
}
// Beta grades with entry speed (was ~13deg at 50 and 80 alike).
for (const id of ['pickup', 'sedan'] as VehicleId[]) {
  const pk = (kmh: number) => {
    const v = entry(id, kmh); let b = 0;
    for (let i = 0; i < 90; i++) {
      v.step(dt, inp(id, 'KeyW', 'KeyA', 'Space'));
      b = Math.max(b, Math.abs(v.slipAngle));
    } return b;
  };
  chk(`${id} drift beta @80 > @50 (speed governs angle)`,
    pk(80) > pk(50) + .8, `beta50=${pk(50).toFixed(1)} beta80=${pk(80).toFixed(1)}`);
}
// Launch shape audit pins: bite early, peak not a surge cliff.
for (const id of ['pickup', 'sedan', 'truck', 'thar'] as VehicleId[]) {
  const v = new Vehicle(id); let a1 = 0, peak = 0, t20 = 0;
  for (let i = 0; i < 900 && !t20; i++) {
    const r = v.step(dt, inp(id, 'KeyW'));
    if (i === 5) a1 = r.accel;
    peak = Math.max(peak, r.accel);
    if (v.speed * 3.6 >= 20) t20 = (i + 1) * dt;
  }
  chk(`${id} gear1 bite a@.1>=35% peak, 0-20<2.6s`,
    a1 >= .35 * peak && t20 < 2.6,
    `a@.1=${a1.toFixed(2)} peak=${peak.toFixed(2)} 0-20=${t20.toFixed(2)}s`);
}
// W+S+A burnout donut still circles (the intentional circle).
{
  const v = new Vehicle('pickup');
  for (let i = 0; i < 360; i++)
    v.step(dt, { throttle: 1, steer: 1, brake: false, handbrake: false, burnout: true });
  chk('pickup W+S+A burnout donut still rotates >270deg/6s',
    v.heading * D > 270 && Math.abs(v.speed * 3.6) < 3,
    `rot=${(v.heading * D).toFixed(0)}deg kmh=${(v.speed * 3.6).toFixed(1)}`);
}
// 80 feels 80: cue separates 60/80/120, town clean.
chk('speed cue separates 60<80<120, clean at 30',
  speedCue(30).streak === 0 && speedCue(80).streak > speedCue(60).streak + .05
    && speedCue(120).streak > speedCue(80).streak + .08
    && speedCue(80).vignette > .09,
  `60=${speedCue(60).streak.toFixed(3)} 80=${speedCue(80).streak.toFixed(3)}/${speedCue(80).vignette.toFixed(3)} 120=${speedCue(120).streak.toFixed(3)}`);
console.log(fail ? `drive89Driving: ${fail} FAIL` : 'drive89Driving: ALL PASS');
process.exit(fail ? 1 : 0);
