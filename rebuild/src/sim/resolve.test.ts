// Drive28 B18 tests: vehicle/NPC resolve anti-tunnelling (L3 B4).
// Run: node --experimental-strip-types src/sim/resolve.test.ts
// Seeded, headless. This is B18's slice of the L3 dynamic fuzz —
// the full probe (census/static/200k) is B5's artifact.
declare const process: any;
import { resolvePose, resolveSwept, substepCount, shapePush,
  cancelIntoVelocity, footprintCapsule, legacyShapes,
  type ResolveShape, type ResolveBody } from './resolve.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
// Seeded RNG (mulberry32) — reproducible fuzz.
let seed = 0xB18;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const FP = { pickup: { half: 1.4, r: .95 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 } };
const TOP = { pickup: 160 / 3.6, cycle: 32 / 3.6, tractor: 34 / 3.6,
  scooter: 62 / 3.6, auto: 50 / 3.6, truck: 90 / 3.6 }; // m/s class tops
const DT = 1 / 60;

// 1. Substep budget: <=0.25 m tip travel at class top speed.
{
  const s = substepCount(48 * DT, 0, 0, FP.pickup.half, FP.pickup.r);
  chk('48m/s substeps', s.n === 4 && s.stepLen <= .25 && !s.capped,
    `n=${s.n} step=${s.stepLen.toFixed(3)}`);
  const spin = substepCount(0, 0, 1.2 * DT, FP.truck.half, FP.truck.r);
  chk('spin-only substeps', spin.n === 1, `n=${spin.n}`);
  const huge = substepCount(50, 0, 0, 1.4, .95);
  chk('cap exposed', huge.capped && huge.n === 32, `step=${huge.stepLen}`);
}

// Drive a body at constant velocity (engine pressing — worst case,
// no velocity kill) through repeated 60 Hz swept resolves.
function drive(body: ResolveBody, vx: number, vz: number,
    shapes: ResolveShape[], seconds: number) {
  let maxResidual = 0, allConverged = true, capped = false;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const r = resolveSwept(body, vx * DT, vz * DT, 0, shapes);
    body = { ...body, x: r.x, z: r.z, heading: r.heading };
    maxResidual = Math.max(maxResidual, r.residual);
    allConverged &&= r.converged; capped ||= r.capped;
  }
  return { body, maxResidual, allConverged, capped };
}

// 2. Parapet chain r.4 @1.2m (legacy testLoop:2122), every vehicle
//    class at top speed, 16 approach directions. Never crosses x=0.
{
  const chain: ResolveShape[] = [];
  for (let z = -72; z <= 72; z += 1.2) // long: glancing slide must not reach the end
    chain.push({ kind: 'circle', x: 0, z, r: .4, id: `parapet@${z}` });
  for (const id of Object.keys(FP) as (keyof typeof FP)[]) {
    let worst = '';
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16 - .5) * Math.PI * .9; // ±81° off head-on
      const vx = Math.cos(ang) * TOP[id], vz = Math.sin(ang) * TOP[id];
      const body: ResolveBody = { x: -10, z: 0,
        heading: Math.atan2(vx, vz), ...FP[id] };
      const out = drive(body, vx, vz, chain, 1.2);
      if (!(out.body.x < 0 && out.allConverged && !out.capped))
        worst = `dir${k} x=${out.body.x.toFixed(2)} res=${out.maxResidual}`;
    }
    chk(`parapet chain ${id} @top 16-dir`, worst === '', worst);
  }
}

// 3. Culvert chain r.35 @1.4m (testLoop:2320): 0.7m surface gap.
//    Cycle/scooter/NPC aimed AT a post never tunnel; aimed at the
//    gap centre a .64m-wide cycle legitimately fits the legacy gap
//    (B2 capsule fixes the geometry) — capsule version blocks all.
{
  const chain: ResolveShape[] = [];
  for (let z = -21; z <= 21; z += 1.4)
    chain.push({ kind: 'circle', x: 0, z, r: .35 });
  const cases: [string, ResolveBody, number][] = [
    ['cycle', { x: -6, z: 0, heading: Math.PI / 2, ...FP.cycle }, TOP.cycle],
    ['scooter', { x: -8, z: 0, heading: Math.PI / 2, ...FP.scooter }, TOP.scooter],
    ['npc-knock', { x: -4, z: 0, heading: Math.PI / 2, half: 0, r: .35 }, 8],
    ['pickup', { x: -10, z: 0, heading: Math.PI / 2, ...FP.pickup }, TOP.pickup],
  ];
  for (const [name, body, spd] of cases) {
    const out = drive(body, spd, 0, chain, 1);
    chk(`culvert post ${name}`, out.body.x < 0 && out.allConverged,
      `x=${out.body.x.toFixed(2)} res=${out.maxResidual.toFixed(4)}`);
  }
  const capsule: ResolveShape[] = [{ kind: 'capsule2d',
    ax: 0, az: -21, bx: 0, bz: 21, r: .35, id: 'culvert-capsule' }];
  const gap = drive({ x: -6, z: .7, heading: Math.PI / 2, ...FP.cycle },
    TOP.cycle, 0, capsule, 1);
  chk('culvert capsule blocks gap aim', gap.body.x < 0 && gap.allConverged,
    `x=${gap.body.x.toFixed(2)}`);
}

// 4. House OBB (rotated .4, the Drive7 mirror-bug class) + corner:
//    pickup at top speed, 16 directions, residual zero, never inside.
{
  const house: ResolveShape[] = [{ kind: 'obb', x: 0, z: 0,
    hw: 4, hd: 3, rot: .4, id: 'house' }];
  let worst = '';
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2;
    const vx = Math.sin(a) * TOP.pickup, vz = Math.cos(a) * TOP.pickup;
    const body: ResolveBody = { x: -vx * .35, z: -vz * .35,
      heading: Math.atan2(vx, vz), ...FP.pickup };
    const out = drive(body, vx, vz, house, .8);
    // Centre must remain outside the OBB inflated by footprint r.
    const inside = shapePush(out.body.x, out.body.z, FP.pickup.r, house[0]);
    if (!out.allConverged || (inside && inside.pen > .001))
      worst = `dir${k} res=${out.maxResidual.toFixed(4)}`;
  }
  chk('house OBB pickup @top 16-dir', worst === '', worst);

  // Inside corner wedge: two walls, body pressed diagonally in.
  const corner: ResolveShape[] = [
    { kind: 'obb', x: 3, z: 0, hw: .3, hd: 6, rot: 0 },
    { kind: 'obb', x: 0, z: 3, hw: 6, hd: .3, rot: 0 }];
  const wedge = drive({ x: -2, z: -2, heading: Math.PI / 4, ...FP.auto },
    6, 6, corner, 1);
  chk('corner wedge converges', wedge.allConverged
    && wedge.body.x < 3 && wedge.body.z < 3,
    `x=${wedge.body.x.toFixed(2)} z=${wedge.body.z.toFixed(2)} res=${wedge.maxResidual.toFixed(4)}`);
}

// 5. Unsatisfiable squeeze is reported, not hidden: NPC r.35 in a
//    0.5m gap between walls -> converged:false, residual > 0.
{
  const walls: ResolveShape[] = [
    { kind: 'capsule2d', ax: -.25, az: -5, bx: -.25, bz: 5, r: .05 },
    { kind: 'capsule2d', ax: .25, az: -5, bx: .25, bz: 5, r: .05 }];
  const r = resolvePose({ x: 0, z: 0, heading: 0, half: 0, r: .35 }, walls);
  chk('squeeze residual exposed', !r.converged && r.residual > .05
    && r.passes === 4, `res=${r.residual.toFixed(3)} passes=${r.passes}`);
}

// 6. NPC vs vehicle footprint capsule + wall, one resolve call;
//    cancelIntoVelocity slides along wall, kills into-component.
{
  const shapes: ResolveShape[] = [
    footprintCapsule(2, 0, Math.PI / 2, FP.pickup, 'parked-pickup'),
    { kind: 'obb', x: -3, z: 0, hw: .3, hd: 6, rot: 0, id: 'wall' }];
  const out = drive({ x: -1, z: 0, heading: Math.PI / 2, half: 0, r: .35 },
    8, 0, shapes, .6);
  chk('npc vs vehicle capsule', out.body.x < 2 && out.allConverged,
    `x=${out.body.x.toFixed(2)}`);
  const v = cancelIntoVelocity(5, 3, [{ nx: -1, nz: 0 }]);
  chk('cancelIntoVelocity slide', v.vx === 0 && v.vz === 3,
    `v=${v.vx},${v.vz}`);
}

// 7. Seeded fuzz vs a long capsule wall: random class/speed/angle/
//    offset, 1500 runs x 60 substeps. Centre never crosses the wall
//    plane, residual always clean.
{
  const wall: ResolveShape[] = [{ kind: 'capsule2d',
    ax: 0, az: -60, bx: 0, bz: 60, r: .2, id: 'fuzz-wall' }];
  const ids = Object.keys(FP) as (keyof typeof FP)[];
  let bad = 0, worstRes = 0;
  for (let run = 0; run < 1500; run++) {
    const id = ids[Math.floor(rnd() * ids.length)];
    const spd = TOP[id] * (.2 + rnd() * .8);
    const ang = (rnd() - .5) * Math.PI * .95;
    const vx = Math.cos(ang) * spd, vz = Math.sin(ang) * spd;
    const body: ResolveBody = { x: -3 - rnd() * 9, z: (rnd() - .5) * 20,
      heading: Math.atan2(vx, vz) + (rnd() - .5) * .6, ...FP[id] };
    const out = drive(body, vx, vz, wall, 1);
    worstRes = Math.max(worstRes, out.maxResidual);
    if (!(out.body.x < 0) || !out.allConverged || out.capped) bad++;
  }
  chk('fuzz capsule wall 1500 runs', bad === 0,
    `bad=${bad} worstRes=${worstRes.toFixed(5)}`);
}

// 8. Legacy adapter reuses entries; NaN body is a no-op report.
{
  const circles = [{ x: 1, z: 2, r: .5 }], boxes = [{ x: 0, z: 0, hw: 2, hd: 1, rot: .3 }];
  const out = legacyShapes(circles, boxes);
  const first = out[0];
  circles[0].x = 9;
  legacyShapes(circles, boxes, out);
  chk('legacyShapes reuse+refresh', out[0] === first
    && out[0].kind === 'circle' && (out[0] as any).x === 9
    && out.length === 2);
  const nan = resolveSwept({ x: NaN, z: 0, heading: 0, half: 1, r: 1 },
    1, 0, 0, []);
  chk('NaN guard', !nan.converged && nan.residual === Infinity);
}

// 9. Perf smoke: full legacy-scale list (~300 shapes), swept pickup.
{
  const shapes: ResolveShape[] = [];
  for (let i = 0; i < 300; i++)
    shapes.push({ kind: 'circle', x: (rnd() - .5) * 200,
      z: (rnd() - .5) * 200, r: .4 });
  const body: ResolveBody = { x: 0, z: 0, heading: Math.PI / 2, ...FP.pickup };
  const t0 = Date.now();
  for (let i = 0; i < 6000; i++)
    resolveSwept(body, TOP.pickup * DT, 0, 0, shapes);
  const ms = (Date.now() - t0) / 6000;
  chk('perf swept vs 300 shapes', ms < .5, `${ms.toFixed(3)}ms/call`);
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
