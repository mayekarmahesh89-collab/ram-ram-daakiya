// Drive93 lane-feel (Ratin 2026-12-23: accel drastic yet 1st
// slow, torque missing, offroad slow, 80 not 80, drift circling;
// turning A/B/C NOT chosen — nothing here touches steer geometry).
// Base f9d4b9b measured: counter-hold drift at 30-entry GAINED
// speed/5s (pickup 28->32, bike 30->34, sedan/truck/auto +1);
// crop cliff sedan 0-30 8.0s/top47 auto 14.6/33 bus 12.9/33;
// launch peak pickup 3.46 sedan 3.18 bike 3.34 with a@.3 already
// 85-92% of peak (surge); speedCue@80 streak .157 vign .144.
// Fix: countering-only slip-work tax boost fading by 55kmh
// (drive/mass/beta-scaled, lean x2.4), firm-soil cut .30->.36 (.42 broke crop-top pins by more; see REPORT named pins)
// (crop/ploughed only; sand/mud/johad firmK=0), torqueCurve
// flatten2 (launch up, surge peak down), 80 cue shoulder up.
// Gate0 UNPASSED; headless != feel.
// Run: node --experimental-strip-types src/sim/drive93Feel.test.ts
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { SURFACES } from '../world/height.ts';
import { speedCue } from '../camera/views.ts';
import { speedFovGain } from '../camera/chase.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0, s = 0, hb = false) =>
  ({ throttle: t, steer: s, brake: false, handbrake: hb });
// Drift decay governs by speed: counter-hold bleeds at every
// entry, beta held same-sign (sustainable, not perpetual, not dead).
for (const id of ['pickup', 'sedan', 'truck', 'bike', 'auto'] as VehicleId[])
  for (const entryK of [30, 50]) {
    const v = new Vehicle(id);
    for (let i = 0; i < 1800 && v.speed * 3.6 < entryK; i++) v.step(dt, IN(1));
    for (let i = 0; i < 72; i++) v.step(dt, IN(1, 1, true));
    const k0 = v.speed * 3.6;
    for (let i = 0; i < 300; i++) v.step(dt, IN(1, -1, true));
    chk(`${id} counter-hold@${entryK} bleeds, beta held`,
      v.speed * 3.6 < k0 - .5 && v.slipAngle > 5,
      `${k0.toFixed(0)}->${(v.speed * 3.6).toFixed(0)}kmh/5s beta=${v.slipAngle.toFixed(1)}`);
  }
// Launch: peak trimmed vs base, 0-60 pace kept, gear1 not slower
// than base by >.05s (auto 3.42 bus 2.52 sedan 2.60 bike 2.78).
const BASE: Record<string, [number, number, number]> = {
  pickup: [3.46, 6.95, 2.13], sedan: [3.18, 7.45, 2.60], // Drive126 sedan midrange identity
  bike: [3.34, 7.02, 2.78], auto: [1.98, 99, 3.25], bus: [1.79, 16.30, 2.52], // Drive126 auto peak/g1 identity
};
for (const [id, [pk, t60, g1]] of Object.entries(BASE)) {
  const v = new Vehicle(id as VehicleId);
  let peak = 0, tt60 = 0, exit = 0;
  for (let i = 0; i < 1800; i++) {
    const r = v.step(dt, IN(1)); peak = Math.max(peak, r.accel);
    if (!exit && v.gear > 1) exit = (i + 1) * dt;
    if (!tt60 && v.speed * 3.6 >= 60) { tt60 = (i + 1) * dt; break; }
  }
  chk(`${id} peak trimmed, pace/gear1 kept`,
    peak < pk && (t60 > 90 || tt60 <= t60 + .05) && exit <= g1 + .05,
    `peak ${pk}->${peak.toFixed(2)} 0-60 ${t60}->${tt60.toFixed(2)} g1 ${g1}->${exit.toFixed(2)}`);
}
// Offroad crop pace up; mud identity kept (sedan mud never 30).
const off = (id: VehicleId, surf: string) => {
  const v = new Vehicle(id); const s = (SURFACES as any)[surf];
  v.setSurface(s.grip, s.roll, s.bump); let t30 = 0;
  for (let i = 0; i < 1800; i++) {
    v.step(dt, IN(1));
    if (!t30 && v.speed * 3.6 >= 30) t30 = (i + 1) * dt;
  }
  return { t30: t30 || 99, top: v.speed * 3.6 };
};
chk('crop 0-30 sedan<8.0 auto<14.0 bus<12.4 (was 8.0/14.6/12.9), mud sedan still bogs',
  off('sedan', 'crop').t30 < 8.0 && off('auto', 'crop').t30 < 14.0
    && off('bus', 'crop').t30 < 12.4 && off('sedan', 'mud').t30 > 30,
  `sedan=${off('sedan', 'crop').t30.toFixed(1)} auto=${off('auto', 'crop').t30.toFixed(1)} bus=${off('bus', 'crop').t30.toFixed(1)} mudTop=${off('sedan', 'mud').top.toFixed(0)}`);
// Speedo honesty + 80 cues: kmh = world m/s x3.6 by construction
// (vehicles.ts x+=speed*dt); cue/FOV shoulder at 80, town clean.
chk('80 cue streak>=.155 vign>=.148, town clean, FOV gain@80>=13.5',
  speedCue(80).streak >= .155 && speedCue(80).vignette >= .148
    && speedCue(30).streak === 0 && speedFovGain(80) >= 13.5
    && SPECS.pickup.maxKmh > 80,
  `streak=${speedCue(80).streak.toFixed(3)} vign=${speedCue(80).vignette.toFixed(3)} fovGain=${speedFovGain(80).toFixed(2)}`);
console.log(fail ? `drive93Feel: ${fail} FAIL` : 'drive93Feel: ALL PASS');
process.exit(fail ? 1 : 0);
