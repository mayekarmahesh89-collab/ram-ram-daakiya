declare const process: any;
// Drive36 w01: pickup tight-curve recovery 90-120.
// Steady full-lock R there is honest grip (R89m@100, lat
// .885g; R44.5 would need 1.77g) — gated unchanged below.
// The defect was recovery: S+full lock @100 decelled
// ~3.83m/s2 (combinedCap, latUse .92; Drive34 scrub
// excludes S), ~57m 100->66 vs 28.3m straight, barely
// better than holding W; Shift+full lock stacked scrub
// to ~1.09g combined > muSurf .99g. Trail-brake delta
// trade (deltaLimEff x.66 full pedal/lock @95+ tarmac)
// frees braking inside the same friction circle.
import { Vehicle, SPECS } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });

function pinnedR(kmh: number) {
  const v = new Vehicle('pickup'); let r: any;
  for (let i = 0; i < 240; i++) {
    v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer: 1 }));
  }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG };
}

// Free-running recovery: settle pinned at entry speed/full
// lock (or straight), then release the pin under `input`
// and measure path distance/time to 66, beta/lat peaks and
// combined accel vector after the pedal ramp.
function recover(kmh: number, settleSteer: number, input: any,
    seconds = 8) {
  const v = new Vehicle('pickup');
  for (let i = 0; i < 120; i++) {
    v.speed = kmh / 3.6;
    v.step(1 / 60, IN({ steer: settleSteer }));
  }
  let d66 = -1, t72 = -1, d = 0, betaPk = 0, latPk = 0, combPk = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const r = v.step(1 / 60, input);
    d += Math.max(0, v.speed) / 60;
    const beta = Math.abs(Math.atan2(v.vy,
      Math.max(Math.abs(v.speed), .001))) * 180 / Math.PI;
    betaPk = Math.max(betaPk, beta);
    latPk = Math.max(latPk, Math.abs(r.latG));
    if (i >= 18) combPk = Math.max(combPk,
      Math.hypot(r.accel, r.latG * 9.81));
    if (t72 < 0 && v.speed * 3.6 <= 72) t72 = (i + 1) / 60;
    if (d66 < 0 && v.speed * 3.6 <= 66) { d66 = d; break; }
  }
  return { d66, t72, betaPk, latPk, combPk,
    endKmh: v.speed * 3.6 };
}

chk('Drive36/79 pickup top speed kept at 168 (laneI deliberate cap)',
  SPECS.pickup.maxKmh === 168, `maxKmh=${SPECS.pickup.maxKmh}`);
for (const [kmh, lo, hi] of [[90, 66, 78], [110, 100, 116],
    [120, 118, 138]] as const) {
  const r = pinnedR(kmh);
  chk(`Drive36 honest full-lock R@${kmh} in [${lo},${hi}] lat<=.93`,
    r.R >= lo && r.R <= hi && r.lat <= .93,
    `R=${r.R.toFixed(1)}m lat=${r.lat.toFixed(3)}g`);
}
const r66 = pinnedR(66), r80 = pinnedR(80);
chk('Drive36 village curve unchanged R66<=44.5 R80 in [50,60]',
  r66.R <= 44.5 && r80.R >= 50 && r80.R <= 60,
  `R66=${r66.R.toFixed(1)}m R80=${r80.R.toFixed(1)}m`);

const straight = recover(100, 0, IN({ throttle: -1 }));
const sSteer = recover(100, 1, IN({ steer: 1, throttle: -1 }));
const shSteer = recover(100, 1,
  IN({ steer: 1, brake: true }));
console.log(`  straight S 100->66 ${straight.d66.toFixed(1)}m;`
  + ` S+lock ${sSteer.d66.toFixed(1)}m t72=${sSteer.t72.toFixed(2)}s`
  + ` betaPk=${sSteer.betaPk.toFixed(1)} comb=${sSteer.combPk.toFixed(1)};`
  + ` Shift+lock ${shSteer.d66.toFixed(1)}m comb=${shSteer.combPk.toFixed(1)}`);
chk('Drive36 S+full-lock @100 recovers to 66 (<=44m, <=1.6x straight)',
  sSteer.d66 > 0 && sSteer.d66 <= 44
    && sSteer.d66 <= 1.6 * straight.d66 && sSteer.t72 <= 1.6,
  `d=${sSteer.d66.toFixed(1)}m straight=${straight.d66.toFixed(1)}m t72=${sSteer.t72.toFixed(2)}s`);
chk('Drive36 S+full-lock @100 stable (beta<=6 lat<=.95 comb<=10.4)',
  sSteer.betaPk <= 6 && sSteer.latPk <= .95 && sSteer.combPk <= 10.4,
  `betaPk=${sSteer.betaPk.toFixed(1)} latPk=${sSteer.latPk.toFixed(2)} comb=${sSteer.combPk.toFixed(1)}`);
chk('Drive36 Shift+full-lock @100 no scrub stack (dist, comb<=10.4)',
  shSteer.d66 > 0 && shSteer.d66 <= sSteer.d66 + 2
    && shSteer.combPk <= 10.4 && shSteer.betaPk <= 6,
  `d=${shSteer.d66.toFixed(1)}m comb=${shSteer.combPk.toFixed(1)} betaPk=${shSteer.betaPk.toFixed(1)}`);

const half = recover(100, .5, IN({ steer: .5, throttle: -1 }));
chk('Drive36 S+half-lock @100 progression (<=38m beta<=6)',
  half.d66 > 0 && half.d66 <= 38 && half.betaPk <= 6,
  `d=${half.d66.toFixed(1)}m betaPk=${half.betaPk.toFixed(1)}`);
const lift = recover(100, 1, IN({ steer: 1 }), 3);
chk('Drive36 lift-off+full-lock @100 scrub intact (<80kmh @3s)',
  lift.endKmh < 80 && lift.betaPk <= 6,
  `end=${lift.endKmh.toFixed(1)}kmh betaPk=${lift.betaPk.toFixed(1)}`);
const village = recover(70, .7, IN({ steer: .7, throttle: -1 }), 3);
chk('Drive36 village trail-brake 70 steer.7 beta<=6',
  village.betaPk <= 6, `betaPk=${village.betaPk.toFixed(1)}`);

console.log(fail ? `PICKUP-CURVE-RECOVERY FAIL ${fail}`
  : 'PICKUP-CURVE-RECOVERY PASS');
process.exit(fail ? 1 : 0);
