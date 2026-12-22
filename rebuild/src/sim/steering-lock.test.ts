declare const process: any;
// Drive42 w01 Gate0 steering lock/curve takeability.
// Honest regimes, never conflated: village curve Rmin=44.5m (LOOP
// 95x65, roadHalf 4.0) is full-lock takeable only up to each
// vehicle's grip boundary; above it full lock MUST run wide
// (lat cap <=0.95g) and the answer is braking, not fantasy grip.
// Lean vehicles (scooter/cycle) additionally had a double loose-
// surface penalty: muSurf already scales grip^1.3, and latCap
// multiplied (1-.25*roll) on top, so scooter full-lock lat fell
// to 57% of effective grip on grass (R45.8m@40) vs ~85% for
// non-lean on every surface. Coefficient is now .08 (washout
// allowance kept, tarmac roll=0 bit-identical).
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const R_MIN = 65 * 65 / 95; // 44.47m tight ends

function steady(id: VehicleId, kmh: number, steer = 1,
    surf?: [number, number, number]) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 360; i++) {
    v.speed = kmh / 3.6;
    if (surf) v.setSurface(...surf);
    r = v.step(1 / 60, IN({ steer }));
  }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG,
    beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
}

// Village regime: takeable at named limit / village tops.
chk('pickup full-lock R@66 <= Rmin', steady('pickup', 66).R <= R_MIN,
  `R=${steady('pickup', 66).R.toFixed(1)}`);
for (const [id, kmh] of [['cycle', 32], ['tractor', 34], ['auto', 50],
    ['truck', 62], ['scooter', 55]] as [VehicleId, number][])
  chk(`${id} full-lock R@${kmh} <= Rmin`, steady(id, kmh).R <= R_MIN,
    `R=${steady(id, kmh).R.toFixed(1)}`);
// Highway/downhill regime: wide is physics, lat stays honest.
for (const [id, kmh] of [['pickup', 80], ['pickup', 100],
    ['scooter', 62]] as [VehicleId, number][]) {
  const r = steady(id, kmh);
  chk(`${id} full-lock R@${kmh} > Rmin, lat<=0.95g (brake-for-curve)`,
    r.R > R_MIN && r.lat <= .95, `R=${r.R.toFixed(1)} lat=${r.lat.toFixed(3)}`);
}
// More lock never widens (monotonic), tarmac subset.
for (const id of Object.keys(SPECS) as VehicleId[]) {
  let ok = true, worst = '';
  for (const kmh of [30, 50].filter(k => k <= SPECS[id].maxKmh)) {
    let prev = 1e9;
    for (const st of [.2, .4, .6, .8, 1]) {
      const R = steady(id, kmh, st).R;
      if (R > prev * 1.005) { ok = false; worst = `${kmh}kmh steer${st} R=${R.toFixed(1)}>${prev.toFixed(1)}`; }
      prev = Math.min(prev, R);
    }
  }
  chk(`${id} R monotonic in lock`, ok, worst);
}
// Lean loose-surface authority (the Drive42 fix): patri/grass
// full-lock radius must use a fair share of effective grip,
// without slide-flip beta. Base (.25): 40.0/45.8/16.8m.
const patri: [number, number, number] = [.74, .55, .5];
const grass: [number, number, number] = [.72, .7, .7];
const sp = steady('scooter', 40, 1, patri);
const sg = steady('scooter', 40, 1, grass);
const cp = steady('cycle', 25, 1, patri);
chk('scooter patri full-lock R@40 <= 38m (was 40.0)',
  sp.R <= 38 && Math.abs(sp.beta) <= 3, `R=${sp.R.toFixed(1)} lat=${sp.lat.toFixed(3)} beta=${sp.beta.toFixed(1)}`);
chk('scooter grass full-lock R@40 <= 42.5m (was 45.8)',
  sg.R <= 42.5 && Math.abs(sg.beta) <= 3, `R=${sg.R.toFixed(1)} lat=${sg.lat.toFixed(3)} beta=${sg.beta.toFixed(1)}`);
chk('cycle patri full-lock R@25 <= 16m (was 16.8)',
  cp.R <= 16 && Math.abs(cp.beta) <= 3, `R=${cp.R.toFixed(1)} lat=${cp.lat.toFixed(3)} beta=${cp.beta.toFixed(1)}`);
// Tarmac unchanged by the loose coefficient.
const st = steady('scooter', 40);
chk('scooter tarmac R@40 unchanged ~18.9m', Math.abs(st.R - 18.9) <= .3,
  `R=${st.R.toFixed(1)}`);

console.log(fail ? `STEERING-LOCK FAIL ${fail}` : 'STEERING-LOCK PASS');
process.exit(fail ? 1 : 0);
