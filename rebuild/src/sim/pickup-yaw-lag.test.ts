declare const process: any;
// Drive35: pickup turn-in yaw response lag at highway speed.
// Protocol: pinned speed (trace effYaw convention — scrub decel
// removed so lag is steering/yaw only), 1s straight pre-roll, then
// a steer step at 60Hz. Steady yaw = mean of last 1s of 5s.
// Before Drive35 full-lock t90 was 317/333/733/967/950ms at
// 66/80/100/130/160kmh — a cliff at ~90-100 (Drive21 tau cut
// fading out + highway steer tau + Drive16 yaw-growth damping
// dividing rDot by up to ~9.5 near target), heading in the first
// 0.5s halving 80->100 while steady yaw fell only 22%: steering
// read as not working at ~100. Gates below keep t90 in the
// village-speed band at every speed WITHOUT buying response with
// grip: steady R/lat (honest understeer, R~89m@100) and yaw
// overshoot are gated in the same rows.
import { Vehicle, SPECS } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });

function turnIn(kmh: number, steer: number) {
  const v = new Vehicle('pickup'); v.speed = kmh / 3.6;
  for (let i = 0; i < 60; i++) { v.speed = kmh / 3.6; v.step(1 / 60, IN()); }
  const h0 = v.heading;
  const rows: any[] = [];
  for (let i = 0; i < 60 * 5; i++) {
    v.speed = kmh / 3.6;
    const r = v.step(1 / 60, IN({ steer }));
    rows.push({ t: (i + 1) / 60, yaw: r.yawDeg, lat: r.latG,
      heading: (v.heading - h0) * 180 / Math.PI });
  }
  const steady = rows.slice(-60).reduce((a, b) => a + b.yaw, 0) / 60;
  const tAt = (f: number) => rows.find(r => r.yaw >= f * steady)?.t ?? 99;
  return { steady, R: (kmh / 3.6) / (steady * Math.PI / 180),
    t50: tAt(.5), t90: tAt(.9), h05: rows[29].heading,
    lat: rows[rows.length - 1].lat,
    over: (Math.max(...rows.map(r => r.yaw)) / steady - 1) * 100 };
}

chk('Drive35 pickup top speed kept at 168 (Drive79 laneI cap 160->168)', SPECS.pickup.maxKmh === 168,
  `maxKmh=${SPECS.pickup.maxKmh}`);

// Full lock (binary keyboard hold): t90 ceiling per speed, heading
// floor in first 0.5s, overshoot cap, honest steady radius/lat.
// Measured Drive35: t90 317/333/367/383/383ms, h.5
// 10.14/8.54/5.94/4.39/3.53deg, R 38/55/89/152/231m,
// lat .897/.913/.885/.872/.871g, overshoot <=2.3%.
const FULL: [number, number, number][] = [ // kmh, t90 max s, h.5 min deg
  [66, .40, 9.0], [80, .42, 7.6], [100, .42, 5.4],
  [130, .48, 3.8], [160, .48, 3.0]];
const full = FULL.map(([kmh, t90Max, hMin]) => {
  const r = turnIn(kmh, 1);
  chk(`Drive35 pickup full-lock turn-in @${kmh} t90<=${t90Max}s h.5>=${hMin}deg`,
    r.t90 <= t90Max && r.h05 >= hMin && r.t50 <= .22,
    `t50=${(r.t50 * 1000).toFixed(0)}ms t90=${(r.t90 * 1000).toFixed(0)}ms `
    + `h.5=${r.h05.toFixed(2)}deg steady=${r.steady.toFixed(1)}deg/s`);
  chk(`Drive35 pickup full-lock @${kmh} honest settle (no fake grip)`,
    r.lat <= .93 && r.over <= 3.5,
    `R=${r.R.toFixed(0)}m lat=${r.lat.toFixed(3)}g overshoot=${r.over.toFixed(1)}%`);
  return { kmh, ...r };
});
// The ~100 cliff specifically: response must not collapse between
// village-curve speed and highway speed.
const at = (k: number) => full.find(r => r.kmh === k)!;
chk('Drive35 no turn-in cliff 80->100 (t90 ratio, h.5 vs steady fall)',
  at(100).t90 <= at(80).t90 * 1.35
    && at(100).h05 / at(80).h05 >= .65 * (at(100).steady / at(80).steady),
  `t90 80=${(at(80).t90 * 1000).toFixed(0)}ms 100=${(at(100).t90 * 1000).toFixed(0)}ms `
  + `h.5 ratio=${(at(100).h05 / at(80).h05).toFixed(2)} steady ratio=${(at(100).steady / at(80).steady).toFixed(2)}`);
chk('Drive35 full-lock R@100 stays honest ~89m (84-94)',
  at(100).R >= 84 && at(100).R <= 94, `R=${at(100).R.toFixed(1)}m`);

// Analog half lock: was t90 1067ms@100 / 1367@160.
for (const [kmh, t90Max, hMin] of [[100, .65, 3.0], [160, .70, 1.6]] as const) {
  const r = turnIn(kmh, .5);
  chk(`Drive35 pickup analog .5 turn-in @${kmh} t90<=${t90Max}s`,
    r.t90 <= t90Max && r.h05 >= hMin && r.over <= 3.5,
    `t50=${(r.t50 * 1000).toFixed(0)}ms t90=${(r.t90 * 1000).toFixed(0)}ms `
    + `h.5=${r.h05.toFixed(2)}deg steady=${r.steady.toFixed(1)}deg/s R=${r.R.toFixed(0)}m over=${r.over.toFixed(1)}%`);
}

console.log(fail ? `PICKUP-YAW-LAG FAIL ${fail}` : 'PICKUP-YAW-LAG PASS');
process.exit(fail ? 1 : 0);
