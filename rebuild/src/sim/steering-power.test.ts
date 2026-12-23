declare const process: any;
// Drive64 lane03 Gate0 steering: power-on full-lock widening.
// Coast full lock held the R44.5m village curve at truck62 /
// pickup70, but W+A/D ran wide (truck@60 W R45.2 lat .626 vs
// coast R39.9 lat .710; truck@62 W R47.6; pickup@70 W R45.2;
// truck@50 W/coast R x1.19). Load transfer + rear ellipse ate
// alpha, and the driveBoost delta allowance only raised
// deltaLim while deltaDemandFull bound first. Now the gated
// allowance scales with soft-tyre/high-CG need and reaches
// deltaDemandFull too. Sedan (FWD power-understeer identity),
// lean vehicles, coast and <=42km/h must stay put; lat must
// stay honest (no fake grip) and beta must not slide-flip.
import { Vehicle, type VehicleId } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const R_MIN = 44.5;

function steady(id: VehicleId, kmh: number, throttle: number,
    steer = 1, surf?: [number, number, number]) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 360; i++) {
    v.speed = kmh / 3.6;
    if (surf) v.setSurface(...surf);
    r = v.step(1 / 60, IN({ steer, throttle }));
  }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG,
    beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
}

// Headline: W+full lock now holds the village curve at the
// speeds coast already held it (was R47.6 / R45.2).
for (const [id, kmh] of [['truck', 62], ['pickup', 70]] as const) {
  const w = steady(id, kmh, 1);
  chk(`${id} W full-lock R@${kmh} <= R44.5 (was ${id === 'truck' ? '47.6' : '45.2'})`,
    w.R <= R_MIN && Math.abs(w.beta) <= 3,
    `R=${w.R.toFixed(1)} lat=${w.lat.toFixed(3)} beta=${w.beta.toFixed(1)}`);
}
// W/coast widening bounded at curve speeds, lat honest.
for (const [id, kmh, maxRatio] of [['truck', 50, 1.15],
    ['truck', 60, 1.06], ['pickup', 60, 1.04], ['pickup', 66, 1.04],
    ['pickup', 90, 1.11]] as const) { // 90 = ESC regime, boost faded, orig x1.103
  const c = steady(id, kmh, 0), w = steady(id, kmh, 1);
  chk(`${id}@${kmh} W/coast R <= ${maxRatio}, lat <= coast+.02`,
    w.R / c.R <= maxRatio && w.lat <= c.lat + .02
      && Math.abs(w.beta) <= 3,
    `coast R=${c.R.toFixed(1)} W R=${w.R.toFixed(1)} x${(w.R / c.R).toFixed(3)} lat=${w.lat.toFixed(3)}/${c.lat.toFixed(3)}`);
}
// Coast untouched (bit-identical path): spot radii unchanged.
chk('coast radii unchanged truck60~39.9 pickup60~32.8',
  Math.abs(steady('truck', 60, 0).R - 39.9) <= .6
    && Math.abs(steady('pickup', 60, 0).R - 32.8) <= .6,
  `truck=${steady('truck', 60, 0).R.toFixed(1)} pickup=${steady('pickup', 60, 0).R.toFixed(1)}`);
// Sedan FWD power-understeer identity preserved (not flattened).
{
  const c = steady('sedan', 60, 0), w = steady('sedan', 60, 1);
  // Drive72 lane04: radiusFull 30->25 (Ratin: sedan turning radius
  // bad) moves the absolute band down; the FWD push identity is
  // the ratio, unchanged x1.033.
  chk('sedan@60 W still pushes wide x>=1.03, R in [30.5,33]',
    w.R / c.R >= 1.03 && w.R >= 30.5 && w.R <= 33,
    `coast R=${c.R.toFixed(1)} W R=${w.R.toFixed(1)} x${(w.R / c.R).toFixed(3)}`);
  const w70 = steady('sedan', 70, 1);
  chk('sedan W full-lock R@70 <= 45 (marginal, honest)',
    w70.R <= 45 && w70.lat <= .90, `R=${w70.R.toFixed(1)} lat=${w70.lat.toFixed(3)}`);
}
// No steer-space cliff from the gate: R monotonic in lock
// under W, no >20% drop per .1 lock (ayPrev gate cliffed 17%
// per .05; steer x speed gate must not).
for (const [id, kmh] of [['truck', 60], ['pickup', 60]] as const) {
  let prev = 0, ok = true, worst = '';
  for (const st of [.4, .5, .6, .7, .8, .9, 1]) {
    const R = steady(id, kmh, 1, st).R;
    if (prev && (R > prev * 1.005 || R < prev * .80)) {
      ok = false; worst = `steer${st} R=${R.toFixed(1)} prev=${prev.toFixed(1)}`;
    }
    prev = R;
  }
  chk(`${id}@${kmh} W R monotonic, no cliff`, ok, worst);
}
// Free entry tangent to R44.5 arc, W+full lock held 4s:
// cross-track excursion stays inside roadHalf 4.0 with margin
// (was truck62 outMax 4.6m = off the road, pickup70 3.2m).
function entry(id: VehicleId, kmh: number) {
  const v = new Vehicle(id);
  for (let i = 0; i < 120; i++) { v.speed = kmh / 3.6; v.step(1 / 60, IN()); }
  const x0 = v.x, z0 = v.z; let outMax = -99;
  for (let i = 0; i < 240; i++) {
    v.step(1 / 60, IN({ steer: 1, throttle: 1 }));
    outMax = Math.max(outMax,
      Math.hypot(v.x - x0 - R_MIN, v.z - z0) - R_MIN);
  }
  return { outMax, endKmh: v.speed * 3.6 };
}
for (const [id, kmh, maxOut] of [['truck', 62, 2.5],
    ['pickup', 70, 2.0]] as const) {
  const e = entry(id, kmh);
  chk(`${id}@${kmh} W entry outMax <= ${maxOut}m (roadHalf 4.0)`,
    e.outMax <= maxOut, `outMax=${e.outMax.toFixed(1)} end=${e.endKmh.toFixed(1)}kmh`);
}
// Loose surface: no slide-flip, radius does not widen vs base.
{
  const g = steady('pickup', 60, 1, 1, [.72, .7, .7]);
  chk('pickup grass W full-lock @60 R<=62, beta small (was 60.8)',
    g.R <= 62 && Math.abs(g.beta) <= 3,
    `R=${g.R.toFixed(1)} lat=${g.lat.toFixed(3)} beta=${g.beta.toFixed(1)}`);
}

console.log(fail ? `STEERING-POWER FAIL ${fail}` : 'STEERING-POWER PASS');
process.exit(fail ? 1 : 0);
