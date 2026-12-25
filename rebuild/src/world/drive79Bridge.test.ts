// Drive79 lane F: bridge wall (Ratin: vehicles stuck, can't cross).
// Root cause: each bridge abutment was ONE hard OBB spanning the whole
// road corridor (bx, +-4.95, hw 4.8, hd .425, y[-.52,-.02]) under the
// deck ends. Hero walk is footY-gated (feet .06-.105 > top -.02: clear),
// but vehicle resolve passes no footY (pure 2D) and obstacleResponse
// blocks it (footprintR 4.82 > every smallR), so all 9 vehicle types
// wall-stopped at both ends of both bridges (x=+-95) while walking
// crossed fine. Fix: abutment colliders are side stubs only, inner
// edge |dx|=4.10 flush with the parapet inner face; the centre visual
// sits under deck/approach ramp and is never a surface an actor meets.
// This test models the registered colliders + resolve laws exactly
// (deck steppable y1=.10 skipped by VEHICLE_STEP_OVER_M=.20, hard =
// block, walk footY gate + stepUp climb suppression) and sweeps every
// vehicle + walk across both bridges, both directions (z sweep covers
// both), at several lateral offsets. Source asserts pin the stub
// registration so the model cannot drift from testLoop.ts silently.
// Run: node --experimental-strip-types src/world/drive79Bridge.test.ts
export {};
let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
// @ts-ignore node builtin in test
const { dirname, join } = await import('node:path');
// @ts-ignore node builtin in test
const { fileURLToPath } = await import('node:url');
const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, 'testLoop.ts'), 'utf8');
ok(!src.includes("regObb(`${g}:abutment-${zs}`, bx, zs * 4.95, 4.8, .425"),
  'full-width abutment wall gone');
ok(src.includes("regObb(`${g}:abutment-${e},${zs}`, bx + e * 4.45, zs * 4.95,")
  && src.includes(".35, .425, 0, -.52, -.02, 'hard', 'concrete',"),
  'abutment side stubs registered (inner edge 4.45-.35=4.10)');

const FOOT: Record<string, { half: number; r: number }> = { // main.ts FOOTPRINT
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 },
  // Drive81 lane03: classes added after Drive79 (bus is the widest/
  // longest gaadi: half 3.6 r 1.25, edge at lat 2 = 3.25 < parapet
  // inner 4.10) were unguarded by this sweep.
  bus: { half: 3.6, r: 1.25 }, ptruck: { half: 2.7, r: 1.22 },
  thar: { half: 1.1, r: .96 }, rpickup: { half: 1.35, r: 1.02 }, willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 } }; // Drive95
const offsets = (half: number, r: number) => { // sim/collision.ts
  const k = Math.max(2, Math.ceil(2 * half / (.75 * r))), out: number[] = [];
  for (let i = 0; i <= k; i++) out.push(half - 2 * half * i / k);
  return out;
};
type Col = { id: string; kind: 'obb' | 'cap'; g: number[];
  y0: number; y1: number; cls: string };
const cols = (stubs: boolean): Col[] => {
  const c: Col[] = [{ id: 'deck', kind: 'obb', g: [0, 0, 4.45, 5.3],
    y0: 0, y1: .10, cls: 'steppable' }];
  for (const e of [-1, 1]) c.push({ id: `parapet${e}`, kind: 'cap',
    g: [e * 4.35, -5.15, e * 4.35, 5.15, .25], y0: .10, y1: .88, cls: 'hard' });
  for (const zs of [-1, 1]) {
    if (stubs) for (const e of [-1, 1]) c.push({
      id: `abutment${e},${zs}`, kind: 'obb', g: [e * 4.45, zs * 4.95, .35, .425],
      y0: -.52, y1: -.02, cls: 'hard' });
    else c.push({ id: `abutment${zs}`, kind: 'obb', g: [0, zs * 4.95, 4.8, .425],
      y0: -.52, y1: -.02, cls: 'hard' });
    for (const e of [-1, 1]) {
      const dx = e * .52, dz = zs * .855;
      const wx = e * 4.65 + dx * 1.45, wz = zs * 5.05 + dz * 1.45;
      c.push({ id: `wingwall${e},${zs}`, kind: 'cap',
        g: [wx - dx * 1.355, wz - dz * 1.355, wx + dx * 1.355, wz + dz * 1.355, .22],
        y0: -.34, y1: .30, cls: 'hard' });
    }
  }
  return c;
};
const sd = (c: Col, x: number, z: number) => {
  if (c.kind === 'obb') {
    const qx = Math.abs(x - c.g[0]) - c.g[2], qz = Math.abs(z - c.g[1]) - c.g[3];
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0))
      + Math.min(Math.max(qx, qz), 0);
  }
  const [ax, az, bx, bz, r] = c.g, vx = bx - ax, vz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - ax - t * vx, z - az - t * vz) - r;
};
const OLD = cols(false), NEW = cols(true);
const vehicleBlock = (cs: Col[], x: number, z: number, half: number, r: number) => {
  for (const off of offsets(half, r)) for (const c of cs) {
    if (c.cls === 'steppable' && c.y1 <= .20) continue; // VEHICLE_STEP_OVER_M
    if (sd(c, x, z + off) < r) return c.id;
  }
  return null;
};
const groundY = (z: number) => { // height.ts deck/ramp; road .06 centreline
  const az = Math.abs(z);
  return az <= 5.3 ? .105 : az <= 6.55 ? .105 + (.064 - .105) * (az - 5.3) / 1.25 : .06;
};
const walkBlock = (cs: Col[], x: number, z: number) => {
  const fy = groundY(z);
  for (const c of cs) {
    if (fy >= c.y1) continue;
    if (c.cls === 'steppable' && c.y1 - fy <= .35) continue; // climb contact
    if (sd(c, x, z) < .35) return c.id;
  }
  return null;
};
const sweep = (fn: (z: number) => string | null) => {
  let blocked = 0; const ids = new Set<string>();
  for (let z = -12; z <= 12.0001; z += .05) {
    const b = fn(z); if (b) { blocked++; ids.add(b); }
  }
  return { blocked, ids: [...ids] };
};

// Repro: old full-width abutment blocked EVERY vehicle centreline,
// walk crossed (footY gate) — the exact Ratin report.
for (const [id, fp] of Object.entries(FOOT)) {
  const s = sweep(z => vehicleBlock(OLD, 0, z, fp.half, fp.r));
  ok(s.blocked > 0 && s.ids.every(i => i.startsWith('abutment')),
    `repro old: ${id} blocked by abutment only (${s.ids})`);
}
ok(sweep(z => walkBlock(OLD, 0, z)).blocked === 0, 'repro old: walk crossed');

// Fix: both bridges (local frame identical at x=+-95), every vehicle,
// lateral -2..2 (truck edge 3.10, 1.0 m clear of parapet inner 4.10),
// full z sweep = crossing both ways; walk lateral -3..3.
for (const bx of [-95, 95]) {
  for (const [id, fp] of Object.entries(FOOT))
    for (const lat of [-2, -1, 0, 1, 2]) {
      const s = sweep(z => vehicleBlock(NEW, lat, z, fp.half, fp.r));
      ok(s.blocked === 0, `bridge x=${bx} ${id} lat=${lat} clear (${s.ids})`);
    }
  for (const lat of [-3, -1.5, 0, 1.5, 3])
    ok(sweep(z => walkBlock(NEW, lat, z)).blocked === 0,
      `bridge x=${bx} walk lat=${lat} clear`);
}
// Walls stay natural: parapet still stops a truck / hero leaving the
// deck sideways; wing walls still guard the bank corners.
ok(vehicleBlock(NEW, 3.2, 0, FOOT.truck.half, FOOT.truck.r) === 'parapet1',
  'parapet still blocks truck sideways');
ok(walkBlock(NEW, 3.9, 0) === 'parapet1', 'parapet still blocks hero sideways');
ok(vehicleBlock(NEW, 5.4, 6.3, FOOT.truck.half, FOOT.truck.r) !== null,
  'wing wall still blocks bank corner');
// Ramp: road .060 -> ramp .064@|z|6.55 -> deck .105@|z|5.3, 3.3% grade,
// no step a tyre/boot can feel as a wall.
let maxStep = 0;
for (let z = -8; z < 8; z += .05)
  maxStep = Math.max(maxStep, Math.abs(groundY(z + .05) - groundY(z)));
ok(maxStep <= .006, `ramp smooth, max dy/.05m=${maxStep.toFixed(4)}`);

console.log(`drive79Bridge.test: ${n}/${n} PASS`);
