// Drive96 WHEEL-GROUND audit gate: every drivable vehicle's GLB
// wheel bbox (accessor min/max through the node hierarchy,
// normalized/quantized aware, visual scale applied) vs the sim
// SPECS radius/axles/track, the WHEEL_GROUND_Y contact offsets,
// fallback wheel radii, and seat height sanity. Worst offenders
// this caught: auto sim r .205 vs shipped tyre .234-.238 (spin
// 16% fast, Drive95 shrink quantization recentred the eccentric
// wheel geometry), ttruck rear float 20mm + axle midpoint off
// 100mm, willys float 13mm, Tacoma travel over-scaled x1.09.
// Run: node --experimental-strip-types src/world/drive96Wheels.test.ts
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
const root = join(here, '..', '..');

import { SPECS, type VehicleId } from '../sim/vehicles.ts';
import { wheelNodeY, trafficSteerRad } from '../sim/suspension.ts';
import { WHEEL_GROUND_Y, VEHICLE_VISUAL_SCALE, fallbackVehicle }
  from './assets.ts';
import { SEAT } from './seated.ts';
import { FLEET_IDS } from './fleet.ts';

type Mat = number[];
const mul = (a: Mat, b: Mat): Mat =>
  Array.from({ length: 16 }, (_, i) => {
    const r = Math.floor(i / 4), c = i % 4;
    return a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c]
      + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c];
  });
function nodeMat(nd: any): Mat {
  if (nd.matrix) {
    const m = nd.matrix;
    return Array.from({ length: 16 }, (_, i) =>
      m[(i % 4) * 4 + Math.floor(i / 4)]);
  }
  const t = nd.translation ?? [0, 0, 0], q = nd.rotation ?? [0, 0, 0, 1];
  const s = nd.scale ?? [1, 1, 1], [x, y, z, w] = q;
  const R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
  return [R[0] * s[0], R[1] * s[1], R[2] * s[2], t[0],
    R[3] * s[0], R[4] * s[1], R[5] * s[2], t[1],
    R[6] * s[0], R[7] * s[1], R[8] * s[2], t[2], 0, 0, 0, 1];
}
const xf = (m: Mat, p: number[]) => [0, 1, 2].map(r =>
  m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]);

interface WheelMeas {
  name: string; corner: number; centre: boolean;
  minY: number; rY: number; rZ: number; ctrX: number; ctrZ: number;
  pivY: number; pivOffY: number; pivOffZ: number;
}
function measure(id: string): { wheels: WheelMeas[]; wholeMinY: number; wholeMaxY: number } {
  const buf = readFileSync(join(root, 'public', 'assets', id + '.glb'));
  const clen = buf.readUInt32LE(12);
  const g = JSON.parse(buf.subarray(20, 20 + clen).toString('utf8'));
  const vs = VEHICLE_VISUAL_SCALE[id] ?? 1;
  const parent = new Map<number, number>();
  g.nodes.forEach((nd: any, i: number) =>
    (nd.children ?? []).forEach((c: number) => parent.set(c, i)));
  const world = new Map<number, Mat>();
  const compute = (i: number): Mat => {
    let m = world.get(i);
    if (!m) {
      m = nodeMat(g.nodes[i]);
      const p = parent.get(i);
      if (p !== undefined) m = mul(compute(p), m);
      world.set(i, m);
    }
    return m;
  };
  g.nodes.forEach((_: any, i: number) => compute(i));
  const bbox = (rootIdx: number) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    const stack = [rootIdx];
    while (stack.length) {
      const i = stack.pop()!, nd = g.nodes[i];
      stack.push(...(nd.children ?? []));
      if (nd.mesh === undefined) continue;
      for (const prim of g.meshes[nd.mesh].primitives) {
        const acc = g.accessors[prim.attributes.POSITION];
        let mn = [...acc.min], mx = [...acc.max];
        if (acc.normalized) {
          const div = ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 } as any)[acc.componentType];
          mn = mn.map((v: number) => v / div); mx = mx.map((v: number) => v / div);
        }
        for (const cx of [mn[0], mx[0]]) for (const cy of [mn[1], mx[1]])
          for (const cz of [mn[2], mx[2]]) {
            const p = xf(world.get(i)!, [cx, cy, cz]);
            for (let a = 0; a < 3; a++) {
              lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]);
            }
          }
      }
    }
    return { lo: lo.map(v => v * vs), hi: hi.map(v => v * vs) };
  };
  let wholeMinY = 1e9, wholeMaxY = -1e9;
  for (const s of g.scenes[g.scene ?? 0].nodes) {
    const bb = bbox(s);
    wholeMinY = Math.min(wholeMinY, bb.lo[1]);
    wholeMaxY = Math.max(wholeMaxY, bb.hi[1]);
  }
  const wheels: WheelMeas[] = [];
  g.nodes.forEach((nd: any, i: number) => {
    if (!/^wheel_/i.test(nd.name ?? '') || /_(mesh|tire|tyre|rim)/i.test(nd.name)) return;
    const bb = bbox(i), piv = xf(world.get(i)!, [0, 0, 0]).map(v => v * vs);
    const ctr = [0, 1, 2].map(a => (bb.lo[a] + bb.hi[a]) / 2);
    const nm = nd.name.toLowerCase();
    const corner = /fl/.test(nm) ? 0 : /fr/.test(nm) ? 1
      : /rl/.test(nm) ? 2 : /rr/.test(nm) ? 3
      : /^wheel_f$/.test(nm) ? 0 : 2;
    wheels.push({ name: nd.name, corner,
      centre: /^wheel_[fr]$/.test(nm),
      minY: bb.lo[1], rY: (bb.hi[1] - bb.lo[1]) / 2,
      rZ: (bb.hi[2] - bb.lo[2]) / 2, ctrX: ctr[0], ctrZ: ctr[2],
      pivY: piv[1], pivOffY: piv[1] - ctr[1], pivOffZ: piv[2] - ctr[2] });
  });
  return { wheels, wholeMinY, wholeMaxY };
}

const rows: string[] = [];
for (const id of FLEET_IDS) {
  const spec = SPECS[id as VehicleId];
  const { wheels, wholeMaxY } = measure(id);
  ok(wheels.length >= 2, id + ' has wheel nodes (' + wheels.length + ')');
  const off = WHEEL_GROUND_Y[id] ?? [0, 0, 0, 0];
  for (const w of wheels) {
    // Contact: authored minY + ground offset lands on y=0.
    ok(Math.abs(w.minY + off[w.corner]) <= .0025,
      `${id} ${w.name} contact ${(w.minY + off[w.corner]).toFixed(3)}m (minY ${w.minY.toFixed(3)} off ${off[w.corner]})`);
    // Spin radius: sim radius matches visual rY (spin/squash law).
    const simR = w.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
    ok(Math.abs(w.rY - simR) <= .008,
      `${id} ${w.name} rY ${w.rY.toFixed(3)} vs sim ${simR}`);
    // Pivot on tyre centre: no eccentric orbit while spinning.
    ok(Math.abs(w.pivOffY) <= .006 && Math.abs(w.pivOffZ) <= .006,
      `${id} ${w.name} pivot eccentricity Y${(w.pivOffY * 1000).toFixed(0)}mm Z${(w.pivOffZ * 1000).toFixed(0)}mm`);
  }
  // Axles: front centre z (GLB nose -Z), rear centre/midpoint z.
  const front = wheels.filter(w => w.corner < 2);
  const rear = wheels.filter(w => w.corner >= 2);
  const axleF = -front.reduce((a, w) => a + w.ctrZ, 0) / front.length;
  const axleR = -rear.reduce((a, w) => a + w.ctrZ, 0) / rear.length;
  ok(Math.abs(axleF - spec.axleF) <= .035,
    `${id} axleF GLB ${axleF.toFixed(3)} vs spec ${spec.axleF}`);
  ok(Math.abs(axleR - spec.axleR) <= .035,
    `${id} axleR GLB ${axleR.toFixed(3)} vs spec ${spec.axleR}`);
  // Track: mean |centre x| x2 for corner wheels (centre = 0).
  if (spec.track > 0) {
    const cornerWheels = wheels.filter(w => !w.centre);
    const track = cornerWheels.reduce((a, w) => a + Math.abs(w.ctrX), 0)
      / cornerWheels.length * 2;
    ok(Math.abs(track - spec.track) <= .06,
      `${id} track GLB ${track.toFixed(3)} vs spec ${spec.track}`);
  }
  // Seat height sanity vs tyre/roof.
  const seatY = SEAT[id as VehicleId].seat[1];
  ok(seatY > spec.wheelR && seatY < wholeMaxY,
    `${id} seatY ${seatY} between wheelR ${spec.wheelR} and roof ${wholeMaxY.toFixed(2)}`);
  // Fallback wheels: grounded cylinders at sim radii.
  const fb = fallbackVehicle(id);
  for (const wi of fb.wheelInfo as any[]) {
    const simR = wi.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
    ok(Math.abs(wi.basePosY - simR) <= .008,
      `${id} fallback corner${wi.corner} r ${wi.basePosY} vs sim ${simR}`);
    ok(wi.yScale === 1, id + ' fallback yScale 1');
    // Drive177 P-Frame/P-Fallback: wrap>steer>deform>spin chain,
    // fallback spinSign -1 (no Ry(PI) parent), patch centre capped
    // at track/2+20mm (centre wheels x=0).
    ok(wi.spinSign === -1, id + ' fallback spinSign -1');
    ok(wi.node.children[0] === wi.steerNode
      && wi.steerNode.children[0] === wi.deformNode
      && wi.deformNode.children[0] === wi.spinNode,
      id + ' fallback wheel hierarchy wrap>steer>deform>spin');
    const wantX = wi.centre ? 0 : spec.track / 2 + .02;
    ok(Math.abs(Math.abs(wi.node.position.x) - wantX) < 1e-9,
      `${id} fallback corner${wi.corner} patch x ${wi.node.position.x} vs ${wantX}`);
  }
  rows.push(`${id}: wheels=${wheels.length} rY=${wheels.map(w => w.rY.toFixed(3)).join('/')} ` +
    `minY=${wheels.map(w => w.minY.toFixed(3)).join('/')} seatY=${seatY} roof=${wholeMaxY.toFixed(2)}`);
}
// Tacoma scale law: local base .361 (x1.09 = .393 world), travel
// .10 world must move the patch .10 world, not .109.
{
  const y = wheelNodeY(.361, .10, .012, 1 / 1.09);
  ok(Math.abs(y * 1.09 - (.361 * 1.09 + .10 - .012)) < 1e-9,
    'wheelNodeY Tacoma travel not over-scaled: ' + y);
  ok(wheelNodeY(.4, .05, .01) === .44, 'wheelNodeY identity scale');
}
// Traffic steer visual law: sign, gate, clamp.
{
  ok(trafficSteerRad(3.16, 44.5, 10, .3) > .09, 'traffic steer left +');
  ok(trafficSteerRad(3.16, 44.5, 10, -.3) < -.09, 'traffic steer right -');
  ok(trafficSteerRad(3.16, 44.5, .3, .3) === 0, 'traffic steer gated at creep');
  ok(Math.abs(trafficSteerRad(3.16, 44.5, 1, 5)) <= 44.5 * Math.PI / 180 + 1e-9,
    'traffic steer clamped to rack');
  ok(trafficSteerRad(3.16, 44.5, -5, .3) < 0, 'traffic steer reverse flips');
}
// Drive177 spin-sign parity (pure math): pose does
// rotation.x -= speed*dt/r*spinSign. Top-of-tyre point (0,r,0)
// under Rx(theta) moves +z for theta>0. Fallback (spinSign -1,
// forward +z, no PI parent): theta>0 => top forward. GLB
// (spinSign +1 under model Ry(PI)): theta<0 => local top -z,
// Ry(PI) maps it to group +z forward. Both roll forward.
{
  const rx = (th: number): Mat => [1, 0, 0, 0, 0, Math.cos(th), -Math.sin(th), 0,
    0, Math.sin(th), Math.cos(th), 0, 0, 0, 0, 1];
  const ryPi: Mat = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
  const d = .01; // speed*dt/r > 0 forward
  ok(xf(rx(-d * -1), [0, 1, 0])[2] > 0, 'Drive177 fallback top-of-tyre forward');
  ok(xf(mul(ryPi, rx(-d * 1)), [0, 1, 0])[2] > 0, 'Drive177 GLB top-of-tyre forward');
}
console.log(rows.join('\n'));
console.log('drive96Wheels PASS', n, 'checks');
