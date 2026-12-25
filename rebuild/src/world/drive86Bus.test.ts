// Drive86 lane-bus: bus seed out of the grove + solid door leaf.
// Drive85 tester item 2: seed (-66,-66) sat in a grove (trunks
// 5.2/6.0/9.3m), driver capture cams inside trunk/canopy; the
// Drive83 bus_door_panel was a black wireframe rectangle floating
// 9-20cm off the wall over the front wheel, transparent inside.
// Run: node --experimental-strip-types src/world/drive86Bus.test.ts
declare const process: any;
import * as THREE from 'three';
import { PARKED_SEED } from './fleet.ts';
import { makeTrees } from './trees.ts';
import { seedDryBlock, spawnGroundBlock } from './spawnGuard.ts';
import { roadDist, LOOP, FIELD_RECTS } from './height.ts';
import { audit } from './density.ts';
import { authoredPlaced, parkedPlaced, ROAD_SEGS }
  from './densityWiring.ts';
import { dressVehicle, BUS_DOOR } from './seated.ts';
import { ENTRY } from './entryPath.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

const bus = PARKED_SEED.find(s => s.id === 'bus')!;
chk('bus seed relocated from grove (-66,-66) to south roadside',
  bus.x === 22 && bus.z === -54 && bus.heading === Math.PI / 2,
  `bus ${bus.x},${bus.z}`);

// Tree clearance against the REAL deterministic placement (103
// trees), not a copied list: nearest trunk + every capture/chase
// sightline segment (lane06 cams + chase rear, vehicle-local ->
// world at heading PI/2: wx=x+lz, wz=z-lx) clear of trunks, so a
// tree re-layout cannot silently re-grove the seed.
const trees = makeTrees(new THREE.Scene()).colliders;
const treeD = Math.min(...trees.map(c =>
  Math.hypot(c.x - bus.x, c.z - bus.z)));
chk('nearest tree trunk >=15m from bus seed', treeD >= 15,
  `treeD=${treeD.toFixed(1)}`);
const segD = (px: number, pz: number, ax: number, az: number,
    bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az;
  const u = Math.max(0, Math.min(1,
    ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - u * dx, pz - az - u * dz);
};
let sight = Infinity;
for (const [lx, lz] of [[-4.2, 5.6], [-6.5, 7.5], [-5, 10], [6.5, 7],
    [0, -11], [0, -13.5], [-6.5, -7.5], [6.5, -7.5]])
  for (const c of trees)
    sight = Math.min(sight,
      segD(c.x, c.z, bus.x + lz, bus.z - lx, bus.x, bus.z));
chk('capture/chase sightlines >=6.5m clear of trunks', sight >= 6.5,
  `sight=${sight.toFixed(1)}`);

// Ground/density/field validity as authored (no boot relocation).
const FP = { half: 3.31, r: 1.25 }; // main.ts FOOTPRINT bus
chk('bus seed dry + ground-clear as authored',
  seedDryBlock(bus.x, bus.z, bus.heading, FP) === null
  && spawnGroundBlock(bus.x, bus.z, bus.heading, FP) === null);
chk('bus off traffic lane, inside density road corridor limit',
  roadDist(bus.x, bus.z) > LOOP.roadHalf + 1
  && roadDist(bus.x, bus.z) < 14,
  `roadDist=${roadDist(bus.x, bus.z).toFixed(1)}`);
chk('bus not in a field rect (Tacoma-in-sarson class)',
  !FIELD_RECTS.some(f => Math.abs(bus.x - f.x) < f.w / 2 + 6
    && Math.abs(bus.z - f.z) < f.d / 2 + 6));
chk('density audits unchanged (parked clean, authored 43)',
  audit(parkedPlaced(), ROAD_SEGS).length === 0
  && audit(authoredPlaced(), ROAD_SEGS).length === 43);
const seedD = Math.min(...PARKED_SEED.filter(s => s.id !== 'bus')
  .map(s => Math.hypot(s.x - bus.x, s.z - bus.z)));
chk('bus seed >=15m from next seed', seedD >= 15,
  `seedD=${seedD.toFixed(1)}`);

// Solid door: geometry coverage, livery bands, arch clearance.
const grp = new THREE.Group();
grp.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ name: 'glass' })));
dressVehicle(grp, 'bus');
dressVehicle(grp, 'bus'); // idempotent
const panels = grp.children.filter(c => c.name === 'bus_door_panel');
chk('one bus_door_panel mesh (1 draw, idempotent)',
  panels.length === 1, `panels=${panels.length}`);
// Drive97 NAMED REBASE: solid leaf moved from the panel mesh
// into per-side hinge groups (bus_door_leaf_*); coverage/area
// assertions below now read ALL door meshes in world space.
// Intent unchanged: solid livery leaf both sides, same sector.
const doorMeshes: THREE.Mesh[] = [];
grp.traverse(o => {
  const m = o as THREE.Mesh;
  if (m.isMesh && /^bus_door_(panel|leaf_)/.test(m.name))
    doorMeshes.push(m);
});
chk('fixed panel + 2 hinged leaves', doorMeshes.length === 3,
  `meshes=${doorMeshes.length}`);
grp.updateMatrixWorld(true);
const posArr: number[] = [], colArr: number[] = [];
for (const m of doorMeshes) {
  const p = m.geometry.attributes.position;
  const c = m.geometry.attributes.color;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
    posArr.push(v.x, v.y, v.z);
    colArr.push(c.getX(i), c.getY(i), c.getZ(i));
  }
}
const pos = { count: posArr.length / 3,
  getX: (i: number) => posArr[i * 3],
  getY: (i: number) => posArr[i * 3 + 1],
  getZ: (i: number) => posArr[i * 3 + 2] };
const col = { count: colArr.length / 3,
  getX: (i: number) => colArr[i * 3],
  getY: (i: number) => colArr[i * 3 + 1],
  getZ: (i: number) => colArr[i * 3 + 2] };
chk('door geometry vertex-coloured, opaque material',
  col.count > 0 && !((panels[0] as THREE.Mesh)
    .material as THREE.MeshStandardMaterial).transparent);
// Solid leaf coverage: outward face-triangle AREA whose centroid
// lies in the leaf interior, both sides (a wireframe frame has
// ~zero interior area; solid leaf interior is ~.38x.75=.29m2).
for (const side of [-1, 1]) {
  let area = 0;
  const v = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [v(i), v(i + 1), v(i + 2)];
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3,
      cz = (a[2] + b[2] + c[2]) / 3;
    if (Math.sign(cx) !== side || Math.abs(cx) < 1.16
        || Math.abs(cx) > 1.20 || cy < .6 || cy > 1.35
        || cz < BUS_DOOR.zLeafRear + .08
        || cz > BUS_DOOR.zFront - .08) continue;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2],
      wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    area += .5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz,
      ux * wy - uy * wx);
  }
  chk(`solid leaf interior face area side ${side}`, area > .2,
    `area=${area.toFixed(3)}m2`);
}
// Livery bands present: Haryana blue stripe + cream + rust kick
// (vertex colours are linear-space; blue has b>>r, cream r>b, rust
// r>>b at low luminance).
let blue = 0, cream = 0, rust = 0;
for (let i = 0; i < col.count; i++) {
  const r = col.getX(i), g = col.getY(i), b = col.getZ(i);
  if (b > r * 2.5 && b > .15) blue++;
  else if (r > .35 && r > b * 1.3) cream++;
  else if (r > b * 2 && r < .3) rust++;
}
chk('livery bands blue/cream/rust all present',
  blue > 40 && cream > 40 && rust > 20,
  `blue=${blue} cream=${cream} rust=${rust}`);
// Arch clearance: full-height leaf starts ahead of the arch cutout
// (side min-y .44 only from z3.375); rear panel bottom above arch.
chk('leaf clear of front-wheel arch cutout',
  BUS_DOOR.zLeafRear >= 3.38
  && BUS_DOOR.zRear < ENTRY.bus.doorZ
  && ENTRY.bus.doorZ < BUS_DOOR.zFront,
  `z ${BUS_DOOR.zRear}..${BUS_DOOR.zFront} doorZ=${ENTRY.bus.doorZ}`);
const bb = { min: { x: Infinity, y: Infinity, z: Infinity },
  max: { x: -Infinity, y: -Infinity, z: -Infinity } };
for (let i = 0; i < pos.count; i++) {
  bb.min.x = Math.min(bb.min.x, pos.getX(i));
  bb.min.y = Math.min(bb.min.y, pos.getY(i));
  bb.min.z = Math.min(bb.min.z, pos.getZ(i));
  bb.max.x = Math.max(bb.max.x, pos.getX(i));
  bb.max.y = Math.max(bb.max.y, pos.getY(i));
  bb.max.z = Math.max(bb.max.z, pos.getZ(i));
}
chk('door spans sill..head, tread below entry step',
  bb.max.y > 2.18 && bb.min.y < ENTRY.bus.step![1]
  && bb.min.z <= BUS_DOOR.zRear && bb.max.z >= BUS_DOOR.zFront,
  `y ${bb.min.y.toFixed(2)}..${bb.max.y.toFixed(2)} `
  + `z ${bb.min.z.toFixed(2)}..${bb.max.z.toFixed(2)}`);

console.log(fail ? `FAILURES ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
