// Drive94 lane-bus: Ratin live Drive91 — bus "literally empty",
// environment visible through it, no interior/seat. Root cause:
// hollow single-sided Mint shell + clear cab_glass band + no
// interior geometry built for bus. Gates: DoubleSide body paint,
// merged interior (floor/seats/driver seat/ceiling/pillars),
// solid-side raycasts, rear-window aperture stays open,
// destination board, hub detail at 0 extra draws, idempotence.
// Run: node --experimental-strip-types src/world/drive94Bus.test.ts
declare const process: any;
import * as THREE from 'three';
import { dressVehicle, BUS_INTERIOR, SEAT } from './seated.ts';
import { treatVehicle } from './assets.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

// --- Solid side: bus body paint is DoubleSide after treatment.
// Synthetic Mint shape: body + wheels share ONE atlas material,
// cab_glass carries a glass material.
{
  const atlas = new THREE.MeshStandardMaterial({ name: 'Material_0' });
  const model = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3, 9.1), atlas);
  body.name = 'body';
  model.add(body);
  for (const n of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
    const w = new THREE.Mesh(
      new THREE.CylinderGeometry(.5, .5, .25, 12), atlas);
    w.name = n; model.add(w);
  }
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.3, .85, 8.6),
    new THREE.MeshStandardMaterial({ name: 'glass',
      transparent: true, opacity: .25 }));
  glass.name = 'cab_glass'; model.add(glass);
  treatVehicle(model, 'bus');
  const bodyMat = body.material as THREE.MeshStandardMaterial;
  chk('bus body paint DoubleSide (no culled far wall)',
    bodyMat.side === THREE.DoubleSide);
  const glassMat = glass.material as THREE.MeshStandardMaterial;
  chk('bus cab glass stays transparent pane',
    glassMat.transparent && glassMat.opacity <= .55);
  // Control: a non-bus gaadi keeps authored side (no fleet-wide
  // DoubleSide perf/look change smuggled in).
  const atlas2 = new THREE.MeshStandardMaterial({ name: 'Material_0' });
  const m2 = new THREE.Group();
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), atlas2);
  b2.name = 'body'; m2.add(b2);
  const w2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), atlas2);
  w2.name = 'wheel_FL'; m2.add(w2);
  treatVehicle(m2, 'ptruck');
  // Drive94 integrator NAMED REBASE: lane-bus pinned ptruck
  // FrontSide (bus-scoped), but lane-seated deliberately made
  // window gaadis + thar DoubleSide (same hollow-shell class,
  // its REPORT worst#4). Composed intent = ptruck DoubleSide;
  // bus assertions above unchanged.
  chk('ptruck paint DoubleSide (lane-seated hollow-shell fix)',
    (b2.material as THREE.MeshStandardMaterial).side
      === THREE.DoubleSide);
}

// --- Interior build via dressVehicle (every instance path).
const grp = new THREE.Group();
// GLB-shaped wheels with decoded atlas map for the hub gate.
const wheelMat = new THREE.MeshStandardMaterial({ name: 'Material_0' });
wheelMat.map = new THREE.Texture({ width: 4, height: 4 } as any);
const wheelGeo = new THREE.CylinderGeometry(.5, .5, .25, 16)
  .rotateZ(Math.PI / 2);
for (const n of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
  const w = new THREE.Mesh(wheelGeo, wheelMat);
  w.name = n; grp.add(w);
}
dressVehicle(grp, 'bus');
dressVehicle(grp, 'bus'); // idempotent
const interiors = grp.children.filter(c => c.name === 'bus_interior');
chk('one bus_interior mesh (1 draw, idempotent)',
  interiors.length === 1, `n=${interiors.length}`);
const interior = interiors[0] as THREE.Mesh;
const igeo = interior.geometry;
const ipos = igeo.attributes.position;
chk('interior vertex-coloured, opaque, DoubleSide',
  !!igeo.attributes.color
  && !(interior.material as THREE.MeshStandardMaterial).transparent
  && (interior.material as THREE.MeshStandardMaterial).side
    === THREE.DoubleSide);
igeo.computeBoundingBox();
const bb = igeo.boundingBox!;
chk('interior spans cabin width/length/height',
  bb.min.x < -1.1 && bb.max.x > 1.1 && bb.min.z < -4.3
  && bb.max.z > 4.3 && bb.max.y > 2.45 && bb.min.y < .8,
  `x ${bb.min.x.toFixed(2)}..${bb.max.x.toFixed(2)} `
  + `y ${bb.min.y.toFixed(2)}..${bb.max.y.toFixed(2)} `
  + `z ${bb.min.z.toFixed(2)}..${bb.max.z.toFixed(2)}`);
const tris = ipos.count / 3;
chk('interior tri budget sane (<4.3k, Drive125 bus measured 4096)', tris < 4300, `tris=${tris}`);

// Contact surfaces: driver cushion top == seat socket, floor
// top == foot socket, passenger cushion tops present per row.
const hasVertNear = (x: number, y: number, z: number, tol = .03, xtol = .5, ztol = .35) => {
  for (let i = 0; i < ipos.count; i++)
    if (Math.abs(ipos.getX(i) - x) < xtol
        && Math.abs(ipos.getY(i) - y) < tol
        && Math.abs(ipos.getZ(i) - z) < ztol) return true;
  return false;
};
chk('driver cushion top at SEAT.bus seat socket',
  hasVertNear(SEAT.bus.seat[0], SEAT.bus.seat[1], SEAT.bus.seat[2]),
  `seat=${SEAT.bus.seat}`);
chk('floor top at SEAT.bus foot socket',
  hasVertNear(SEAT.bus.footL[0], SEAT.bus.footL[1], SEAT.bus.footL[2]));
let rowsSeen = 0;
for (let r = 0; r < BUS_INTERIOR.rows; r++)
  if (hasVertNear(.615, BUS_INTERIOR.seatTopY,
      BUS_INTERIOR.rowZ0 - r * BUS_INTERIOR.rowPitch)) rowsSeen++;
chk('all passenger seat rows present', rowsSeen === BUS_INTERIOR.rows,
  `rows=${rowsSeen}/${BUS_INTERIOR.rows}`);
chk('ceiling present', hasVertNear(0, BUS_INTERIOR.ceilY + .02, 0, .03, 1.0, 4.3));

// Rear-window aperture (Drive93 discard rect) stays open: no
// interior geometry in the rear panel plane inside the rect,
// so the dead-rear hero sightline is not re-blocked.
{
  let blocked = 0;
  for (let i = 0; i < ipos.count; i++) {
    const x = ipos.getX(i), y = ipos.getY(i), z = ipos.getZ(i);
    if (z < -4.25 && x > -.98 && x < .38 && y > 1.95 && y < 2.60)
      blocked++;
  }
  chk('rear-window aperture unblocked by interior', blocked === 0,
    `verts=${blocked}`);
}

// Solid-side raycasts: looking through the glass band or below
// it, the ray must hit interior geometry, never pass through
// the bus and out the other side.
{
  const rc = new THREE.Raycaster();
  const shoot = (o: [number, number, number],
      d: [number, number, number]) => {
    rc.set(new THREE.Vector3(...o),
      new THREE.Vector3(...d).normalize());
    const hits = rc.intersectObject(interior, false);
    return hits.length ? hits[0].point : null;
  };
  for (const side of [-1, 1]) {
    const glassHit = shoot([side * 6, 1.72, 0], [-side, 0, 0]); // pillar z0
    chk(`side ${side} glass-band ray hits interior (not through)`,
      !!glassHit && Math.abs(glassHit.x) <= 1.15,
      glassHit ? `x=${glassHit.x.toFixed(2)}` : 'no hit');
    const lowHit = shoot([side * 6, 1.05, -.8], [-side, 0, 0]);
    chk(`side ${side} below-glass ray hits side panel`,
      !!lowHit && Math.abs(lowHit.x) > 1.0
      && Math.abs(lowHit.x) <= 1.15,
      lowHit ? `x=${lowHit.x.toFixed(2)}` : 'no hit');
    const seatHit = shoot([side * 6, 1.60, 1.36], [-side, 0, 0]); // row backrest
    chk(`side ${side} seat-row ray hits seat/pillar`,
      !!seatHit && Math.abs(seatHit.x) <= 1.15,
      seatHit ? `x=${seatHit.x.toFixed(2)}` : 'no hit');
  }
  const frontHit = shoot([-.65, 1.75, 9], [0, 0, -1]);
  chk('windshield ray hits dash/driver area, not through bus',
    !!frontHit && frontHit.z > 2.9,
    frontHit ? `z=${frontHit.z.toFixed(2)}` : 'no hit');
}

// Destination board + door leaf still single.
const boards = grp.children.filter(
  c => c.name === 'bus_destination_board');
chk('one destination board, front above windshield',
  boards.length === 1 && boards[0].position.z > 4.2
  && boards[0].position.y > 2.3,
  boards.length
    ? `y=${boards[0].position.y} z=${boards[0].position.z}` : 'none');
chk('door panel still one mesh',
  grp.children.filter(c => c.name === 'bus_door_panel').length === 1);
chk('steering wheel present at grip pivot',
  grp.children.some(c => c.position.x === SEAT.bus.pivot[0]
    && c.position.y === SEAT.bus.pivot[1]
    && c.position.z === SEAT.bus.pivot[2]));

// Hub detail appended into wheel geometry, 0 extra draws.
{
  const wheels = grp.children.filter(
    c => /^wheel_/.test(c.name)) as THREE.Mesh[];
  const before = wheelGeo.attributes.position.count;
  chk('hub geometry appended to every wheel',
    wheels.length === 4 && wheels.every(w =>
      w.geometry.attributes.position.count > before + 300
      && !!w.geometry.attributes.color
      && (w.material as THREE.MeshStandardMaterial).vertexColors),
    `verts ${before}->${wheels[0]?.geometry.attributes.position.count}`);
  const counts = wheels.map(w => w.geometry.attributes.position.count);
  dressVehicle(grp, 'bus');
  chk('hub append idempotent (no growth on re-dress)',
    wheels.every((w, i) =>
      w.geometry.attributes.position.count === counts[i]));
  // Hub verts sit proud of the disc face on the outer side.
  const fl = wheels.find(w => w.name === 'wheel_FL')!;
  fl.geometry.computeBoundingBox();
  chk('hub proud of outer wheel face (FL -X)',
    fl.geometry.boundingBox!.min.x < -.14,
    `minX=${fl.geometry.boundingBox!.min.x.toFixed(3)}`);
}

// Non-bus gaadi gets none of it.
{
  const g2 = new THREE.Group();
  dressVehicle(g2, 'ptruck');
  chk('ptruck gets no bus interior/board',
    !g2.children.some(c => c.name === 'bus_interior'
      || c.name === 'bus_destination_board'));
}

console.log(fail ? `FAILURES ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
