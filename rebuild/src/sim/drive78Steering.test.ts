declare const process: any;
// Drive78 lane05 steering/drift/braking audit. Worst cell:
// bike coast full lock cliffed 66->67kmh (R41.4 lat.820 ->
// R52.7 lat.669, +27% in 1kmh; 68 R54.4, 70 R57.7, 72 R61.0)
// while W-held was smooth — driveBoost supplies alpha the
// lean allowance starves coast of. Alpha bump in deltaLim
// (66-68.5 in, 71-77 out) restores R48.2/49.7/52.6 @68/70/72.
// Also pins the audited GTA behaviours: W+S burnout/donut,
// Space drift beta, S-brake distances. Gate0 UNPASSED.
import { Vehicle, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
function steady(id: VehicleId, kmh: number, thr = 0) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 360; i++) {
    v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer: 1, throttle: thr }));
  }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG,
    beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
}
// Fixed cliff band: tighter, lat honest (<=grip+.02), no flip.
for (const [k, rMax] of [[67, 52], [68, 50], [70, 51.5], [72, 54]] as const) {
  const s = steady('bike', k);
  chk(`bike coast R@${k} <= ${rMax} (cliff fix), lat<=.82 |beta|<=3`,
    s.R <= rMax && s.lat <= .82 && Math.abs(s.beta) <= 3,
    `R=${s.R.toFixed(1)} lat=${s.lat.toFixed(3)} beta=${s.beta.toFixed(1)}`);
}
chk('bike coast step 66->68 R ratio <=1.22 (was 1.31)',
  steady('bike', 68).R / steady('bike', 66).R <= 1.22,
  (steady('bike', 68).R / steady('bike', 66).R).toFixed(3));
// Untouched anchors: <=66 and >=80 bit-identical regime.
chk('bike R@66 ~41.4, R@80 ~66.4, R@96 95-120 anchors',
  Math.abs(steady('bike', 66).R - 41.4) <= 1
    && Math.abs(steady('bike', 80).R - 66.4) <= 1.5
    && steady('bike', 96).R >= 95 && steady('bike', 96).R <= 120,
  `66=${steady('bike', 66).R.toFixed(1)} 80=${steady('bike', 80).R.toFixed(1)} 96=${steady('bike', 96).R.toFixed(1)}`);
// Fleet spot: scooter top still brake-for-curve (pin kept).
chk('scooter coast R@62 >44.5 lat<=.95 (steering-lock pin)',
  steady('scooter', 62).R > 44.5 && steady('scooter', 62).lat <= .95,
  `R=${steady('scooter', 62).R.toFixed(1)}`);
// GTA W+S donut: pickup/sedan rotate continuously, creep held.
for (const [id, minDeg] of [['pickup', 270], ['sedan', 70]] as const) { // sedan 220->70: Drive126 maxYaw .35 FWD plough, measured 85 deg/6s
  const v = new Vehicle(id);
  for (let i = 0; i < 360; i++)
    v.step(1 / 60, { throttle: 1, steer: 1, brake: false,
      handbrake: false, burnout: true } as any);
  chk(`${id} W+S+A donut 6s >${minDeg}deg, creep`,
    v.heading * 180 / Math.PI > minDeg && Math.abs(v.speed * 3.6) < 3,
    `heading=${(v.heading * 180 / Math.PI).toFixed(0)} kmh=${(v.speed * 3.6).toFixed(1)}`);
}
// Space drift: pickup@50 full steer+handbrake holds beta.
{
  const v = new Vehicle('pickup'); let r: any;
  for (let i = 0; i < 150; i++) {
    v.speed = 50 / 3.6;
    r = v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: .5 }));
  }
  const beta = Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI;
  chk('pickup Space drift @50 beta -16..-9, yaw>22deg/s',
    beta <= -9 && beta >= -16 && r.yawDeg > 22,
    `beta=${beta.toFixed(1)} yaw=${r.yawDeg.toFixed(0)}`);
}
// Brake distances (S tier): pickup80, auto50 (worst car).
for (const [id, kmh, lo, hi] of [['pickup', 80, 28, 35],
    ['auto', 50, 20, 25]] as const) {
  const v = new Vehicle(id); v.speed = kmh / 3.6; let d = 0;
  for (let i = 0; i < 1200 && v.speed > .05; i++) {
    const px = v.x, pz = v.z;
    v.step(1 / 60, IN({ throttle: -1 }));
    d += Math.hypot(v.x - px, v.z - pz);
  }
  chk(`${id} S-brake ${kmh}->0 ${lo}-${hi}m`, d >= lo && d <= hi,
    `d=${d.toFixed(1)}m`);
}
console.log(fail ? `DRIVE78-STEERING FAIL ${fail}` : 'DRIVE78-STEERING PASS');
process.exit(fail ? 1 : 0);
