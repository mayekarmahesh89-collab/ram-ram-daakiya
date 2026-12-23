declare const process: any;
// Drive73 lane02: bike lat-g steering. Drive72 reverted bike
// radiusFull 21->30 (B28 shelf step 89%/5kmh), leaving authored
// demand below the lat-g cap in the village band: coast full
// lock R18.2 lat.69 @40, R16.6 lat.58 @35, W-held R26.6 lat.47
// @40, rear slide-flip beta12.6 @45. The lat-g floor/ceiling
// clamp on deltaDemandFull (vehicles.ts) must tighten 30-45,
// fix the flip, and leave >=50kmh, loose surfaces and the fleet
// at baseline. B28 shelf gate here (<=55%) is TIGHTER than
// trace.test.ts (<=60%, unrelaxed).
import { Vehicle, type VehicleId } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const SURF: Record<string, [number, number, number]> = {
  pucca: [1, 0, .12], kachcha: [.82, .35, .45], grass: [.72, .7, .7],
};
function steady(id: VehicleId, kmh: number, steer = 1, thr = 0,
    surf = 'pucca', secs = 4) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < secs * 60; i++) {
    v.speed = kmh / 3.6; v.setSurface(...SURF[surf]);
    r = v.step(1 / 60, IN({ steer, throttle: thr }));
  }
  return { R: (kmh / 3.6) / Math.abs(r.yawDeg * Math.PI / 180),
    lat: Math.abs(r.latG), beta: r.slipAngleDeg, lean: r.lean };
}

// Coast village band: tighter, lat near but not past grip, no flip.
for (const [k, rMax] of ([[30, 11.2], [35, 14.0], [40, 17.2],
    [45, 22.5]] as [number, number][])) {
  const s = steady('bike', k);
  chk(`bike coast R@${k} <= ${rMax}, lat .60-.80, |beta|<=3`,
    s.R <= rMax && s.lat >= .60 && s.lat <= .80
      && Math.abs(s.beta) <= 3,
    `R=${s.R.toFixed(1)} lat=${s.lat.toFixed(2)} beta=${s.beta.toFixed(1)}`);
}
// Power-on (how Ratin drives): W full lock no longer runs wide.
const WON: [number, number][] = [[35, 17], [40, 20], [45, 25],
  [50, 29]];
for (const [k, rMax] of WON) {
  const s = steady('bike', k, 1, 1);
  chk(`bike W R@${k} <= ${rMax}, |beta|<=3`,
    s.R <= rMax && Math.abs(s.beta) <= 3,
    `R=${s.R.toFixed(1)} lat=${s.lat.toFixed(2)} beta=${s.beta.toFixed(1)}`);
}
chk('bike W/coast R ratio @40 <= 1.25 (was 1.46)',
  steady('bike', 40, 1, 1).R / steady('bike', 40).R <= 1.25,
  (steady('bike', 40, 1, 1).R / steady('bike', 40).R).toFixed(2));
// Needed analog lock for the R44.5 village curve, W held.
for (const [k, max] of ([[40, .35], [50, .55]] as [number, number][])) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    if (steady('bike', k, m, 1).R > 44.5) lo = m; else hi = m;
  }
  chk(`bike need-lock W R44.5 @${k} <= ${max}`, hi <= max,
    hi.toFixed(3));
}
// B28 shelf: monotonic, no step (tighter than trace gate).
for (const grip of [1, .82]) {
  const ks = [20, 25, 30, 35, 40, 45, 50, 55, 60, 66];
  const Rs = ks.map(k => {
    const v = new Vehicle('bike');
    v.setSurface(grip, grip < 1 ? .06 : 0, .12); let r: any;
    for (let i = 0; i < 240; i++) {
      v.speed = k / 3.6; r = v.step(1 / 60, IN({ steer: 1 }));
    }
    return (k / 3.6) / Math.abs(r.yawDeg * Math.PI / 180);
  });
  let mono = true, maxStep = 0;
  for (let i = 1; i < Rs.length; i++) {
    if (Rs[i] < Rs[i - 1] * .98) mono = false;
    maxStep = Math.max(maxStep, Rs[i] / Rs[i - 1] - 1);
  }
  chk(`bike B28 grip${grip} monotonic, step <=55%`,
    mono && maxStep <= .55,
    ks.map((k, i) => `${k}:${Rs[i].toFixed(1)}`).join(' ')
      + ` maxStep=${(maxStep * 100).toFixed(0)}%`);
}
// Analog: more lock never wider; partial progression kept.
for (const k of [30, 40, 50, 60]) {
  const Rs = [.1, .25, .5, .75, .9, 1]
    .map(st => steady('bike', k, st).R);
  chk(`bike analog monotonic @${k}`,
    Rs.every((R, i) => i === 0 || R < Rs[i - 1]),
    Rs.map(R => R.toFixed(1)).join('/'));
}
chk('bike half/full R @40 >= 1.5',
  steady('bike', 40, .5).R / steady('bike', 40).R >= 1.5,
  (steady('bike', 40, .5).R / steady('bike', 40).R).toFixed(2));
// Loose honesty: authored radii kept (floor below demand there).
const LOOSE: [string, number, number][] = [['kachcha', 23, 28],
  ['grass', 32, 39]];
for (const [surf, lo, hi] of LOOSE) {
  const s = steady('bike', 40, 1, 0, surf);
  chk(`bike ${surf} R@40 ${lo}-${hi}, |beta|<=3`,
    s.R >= lo && s.R <= hi && Math.abs(s.beta) <= 3,
    `R=${s.R.toFixed(1)} lat=${s.lat.toFixed(2)} beta=${s.beta.toFixed(1)}`);
}
// Highway kept: full lock still runs wide of R44.5 at top speed.
const r96 = steady('bike', 96), r66 = steady('bike', 66);
chk('bike R@96 95-120 (highway honesty), R@66 <=46 lat<=.82',
  r96.R >= 95 && r96.R <= 120 && r66.R <= 46 && r66.lat <= .82,
  `R96=${r96.R.toFixed(1)} R66=${r66.R.toFixed(1)} lat66=${r66.lat.toFixed(2)}`);
// Lean can now match working lat (was pegged at .55rad cap).
const l40 = steady('bike', 40);
chk('bike lean @40 .58-.65rad', l40.lean >= .58 && l40.lean <= .65,
  l40.lean.toFixed(3));
// Fleet untouched spots (bike-gated law).
const pk = steady('pickup', 40), sc = steady('scooter', 40);
chk('pickup/scooter R@40 baseline bands',
  pk.R >= 20 && pk.R <= 24 && sc.R >= 17 && sc.R <= 21,
  `pickup=${pk.R.toFixed(1)} scooter=${sc.R.toFixed(1)}`);

console.log(fail ? `DRIVE73-BIKE-LATG FAIL ${fail}`
  : 'DRIVE73-BIKE-LATG PASS');
process.exit(fail ? 1 : 0);
