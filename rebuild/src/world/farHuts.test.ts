// Drive67 lane01 — far huts enterable 6/6 + open doors everywhere.
// Before: 6 solid boxes with painted doors, 0/6 enterable (the
// last sealed dwellings; 6 houses + dakghar + haveli = 8/8 already
// gated in houseEnter.test.ts). Now 14/14 dwellings enterable.
// Run: node --experimental-strip-types src/world/farHuts.test.ts
import { BUILDING_REGISTRY } from './buildings.ts';
import { FAR_HUTS, HUT_DOOR, HUT_INNER, HUT_BOXES, HUT_COLLIDERS,
  hutToWorld, hutToLocal, hutDoorWorld, hutDoorState,
  hutStepThrough, hutDoorLeaf, hutWrongSideHint, clampHutCamera } from './farHuts.ts';
import { leafGeom, DOOR } from './heroActions.ts';
import { validateCollider, circleContact, visualBounds,
  type Shape } from './colliders.ts';
import { supportAt } from './stepUp.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };

ok(FAR_HUTS.length === 6, `6 far huts (${FAR_HUTS.length})`);
ok(BUILDING_REGISTRY.length === 8 &&
  BUILDING_REGISTRY.every(b => b.enterable),
  '8/8 registry buildings enterable (houseEnter.test.ts)');
ok(!HUT_BOXES.some(bx => bx.name.includes('door-leaf')),
  'no static door-leaf box (hinged leaf only)');
ok(!HUT_COLLIDERS.some(sp => sp.name === 'walls'),
  'no solid walls OBB sealing the hut');

let entered = 0, exited = 0;
for (const hut of FAR_HUTS) {
  const s = hut.s;
  ok(HUT_DOOR.width * s >= 0.9,
    `${hut.id} opening width ${(HUT_DOOR.width * s).toFixed(3)}m passes registerOpening gate`);
  ok((HUT_DOOR.headY - HUT_DOOR.sillY) * s >= 1.8,
    `${hut.id} door head clearance ${((HUT_DOOR.headY - HUT_DOOR.sillY) * s).toFixed(2)}m`);
  // World colliders exactly as testLoop place() registers them
  // (scaled local specs, seated at baseY).
  const cols = HUT_COLLIDERS.map(sp => {
    const w = hutToWorld(hut, sp.dx, sp.dz);
    const shape: Shape = { kind: 'obb', hw: sp.hw * s,
      hd: sp.hd * s, rot: hut.rotY };
    return validateCollider({ id: `${hut.id}:${sp.name}`, shape,
      x: w.x, z: w.z, y0: hut.baseY + sp.y0 * s,
      y1: hut.baseY + sp.y1 * s, cls: sp.cls,
      material: sp.material, stepUp: sp.stepUp ?? 0,
      nonSolidReason: sp.nonSolidReason,
      visual: { bounds: visualBounds(shape, w.x, w.z), src: hut.id } });
  });
  const lf = hutDoorLeaf(hut);
  const leafCol = (frac: number) => {
    const g = leafGeom(lf.hingeX, lf.hingeZ, lf.length,
      lf.dirX, lf.dirZ, frac, DOOR.houseOpenRad, lf.sign);
    const shape: Shape = { kind: 'obb', hw: lf.length / 2, hd: .05,
      rot: g.rot };
    return { g, col: validateCollider({ id: `door:${hut.id}:leaf-0`,
      shape, x: g.cx, z: g.cz, y0: lf.baseY,
      y1: lf.baseY + lf.height, cls: 'hard', material: 'wood',
      visual: { bounds: visualBounds(shape, g.cx, g.cz),
        src: 'test' } }) };
  };
  const open = leafCol(1), shut = leafCol(0);
  const hardPenAt = (lx: number, lz: number, r = .35,
      leaf = open.col) => {
    const w = hutToWorld(hut, lx, lz);
    const footY = hut.baseY + (lz > HUT_INNER.maxZ ? 0
      : HUT_INNER.floorY * s);
    return Math.max(0, ...[...cols, leaf]
      .filter(c => c.cls === 'hard')
      .map(c => circleContact(c, w.x, w.z, r, footY)?.pen ?? 0));
  };
  // Walk in: outside (lz=3.4) through the gap to inside (lz=0),
  // hero r=.35, leaf open, never pushed. Then walk back out.
  let clearIn = true, clearOut = true;
  for (let lz = 3.4; lz >= 0; lz -= .05)
    if (hardPenAt(HUT_DOOR.lx, lz) > 0) clearIn = false;
  for (let lz = 0; lz <= 3.4; lz += .05)
    if (hardPenAt(HUT_DOOR.lx, lz) > 0) clearOut = false;
  ok(clearIn, `${hut.id} walk-in door path clear (leaf open)`);
  ok(clearOut, `${hut.id} walk-out door path clear (leaf open)`);
  if (clearIn) entered++;
  if (clearOut) exited++;
  // Interior open, walls still hard on every side.
  ok(hardPenAt(-.7, 0) === 0, `${hut.id} interior centre open`);
  ok(hardPenAt(.9, .2) === 0, `${hut.id} interior east open`);
  ok(hardPenAt(HUT_DOOR.lx - 1.0, HUT_DOOR.lz) > 0,
    `${hut.id} front wall west of door blocked`);
  ok(hardPenAt(HUT_DOOR.lx + 1.3, HUT_DOOR.lz) > 0,
    `${hut.id} front wall east of door (window) blocked`);
  ok(hardPenAt(0, -1.61) > 0, `${hut.id} back wall blocked`);
  ok(hardPenAt(-1.91, 0) > 0 && hardPenAt(1.91, 0) > 0,
    `${hut.id} side walls blocked`);
  ok(hardPenAt(HUT_DOOR.lx, HUT_DOOR.lz, .95) > 0,
    `${hut.id} car-width circle wedges in door`);
  // Floor support inside = baseY + .12*s; door step below it.
  const inW = hutToWorld(hut, -.7, 0);
  const supIn = supportAt(cols, inW.x, inW.z, hut.rotY + Math.PI,
    hut.baseY, hut.baseY);
  ok(Math.abs(supIn.y - (hut.baseY + HUT_INNER.floorY * s)) < 1e-9,
    `${hut.id} interior floor support ${(supIn.y - hut.baseY).toFixed(3)}m over terrain (${supIn.id})`);
  // Hinged leaf: shut blocks the gap, open clears it, tip inside.
  const doorW = hutDoorWorld(hut);
  ok((circleContact(shut.col, doorW.x, doorW.z, .35,
    lf.baseY)?.pen ?? 0) > 0,
    `${hut.id} shut leaf blocks door centre`);
  ok((circleContact(open.col, doorW.x, doorW.z, .35,
    lf.baseY)?.pen ?? 0) === 0,
    `${hut.id} open leaf clears door centre`);
  const tipLocal = hutToLocal(hut, open.g.tipX, open.g.tipZ);
  ok(tipLocal.lz < HUT_INNER.maxZ * s &&
    Math.abs(tipLocal.lx) < HUT_INNER.maxX * s,
    `${hut.id} open leaf tip swings inside (lx ${(tipLocal.lx / s).toFixed(2)}, lz ${(tipLocal.lz / s).toFixed(2)} local)`);
  ok(Math.abs(Math.cos(lf.baseRotY) - lf.dirX) < 1e-9 &&
     Math.abs(-Math.sin(lf.baseRotY) - lf.dirZ) < 1e-9,
    `${hut.id} leaf mesh rotation matches closed dir`);
  // E prompt state + step-through both ways, landings clear.
  const outW = hutToWorld(hut, HUT_DOOR.lx, 2.55);
  const stOut = hutDoorState(outW.x, outW.z);
  ok(!!stOut && stOut.atDoor && !stOut.inside &&
    stOut.hut.id === hut.id, `${hut.id} prompt state at door outside`);
  const stepIn = hutStepThrough(outW.x, outW.z);
  ok(!!stepIn && stepIn.entering, `${hut.id} E steps in`);
  if (stepIn) {
    const l = hutToLocal(hut, stepIn.x, stepIn.z);
    ok(l.lz < HUT_INNER.maxZ * s &&
      hardPenAt(l.lx / s, l.lz / s) === 0,
      `${hut.id} E landing inside + clear`);
    ok(Math.sin(stepIn.heading) * doorW.dirX +
      Math.cos(stepIn.heading) * doorW.dirZ > .99,
      `${hut.id} E heading faces inward`);
    const stIn = hutDoorState(stepIn.x, stepIn.z);
    ok(!!stIn && stIn.inside && stIn.atDoor,
      `${hut.id} prompt state inside at door`);
    const stepOut = hutStepThrough(stepIn.x, stepIn.z);
    ok(!!stepOut && !stepOut.entering, `${hut.id} E steps out`);
    if (stepOut) {
      const l2 = hutToLocal(hut, stepOut.x, stepOut.z);
      ok(l2.lz > HUT_INNER.maxZ * s &&
        hardPenAt(l2.lx / s, l2.lz / s) === 0,
        `${hut.id} E exit landing outside + clear`);
    }
  }
  ok(hutStepThrough(outW.x, outW.z, false) === null,
    `${hut.id} E refuses through shut leaf`);
  // Drive65 laneA contract: no E / no enter prompt through the
  // solid wall beside the gap, either side, or from far corners.
  for (const [lx, lz, what] of [
      [HUT_DOOR.lx - 1.0, 2.55, 'west wall outside'],
      [HUT_DOOR.lx + 1.3, 2.55, 'east wall outside'],
      [HUT_DOOR.lx - 1.0, .55, 'west wall inside'],
      [HUT_DOOR.lx + 1.3, .55, 'east wall inside'],
      [HUT_DOOR.lx - .94, 3.4, 'far outside corner']] as const) {
    const w = hutToWorld(hut, lx, lz);
    ok(hutStepThrough(w.x, w.z) === null,
      `${hut.id} no E through ${what}`);
    ok(!hutDoorState(w.x, w.z)?.atDoor,
      `${hut.id} no enter prompt at ${what}`);
  }
  const edgeW = hutToWorld(hut, HUT_DOOR.lx + .5, 2.55);
  ok(!!hutStepThrough(edgeW.x, edgeW.z),
    `${hut.id} E still works at door-column edge`);
  const deepW = hutToWorld(hut, .2, -.2);
  const deep = hutDoorState(deepW.x, deepW.z);
  ok(!!deep && deep.inside && !deep.atDoor,
    `${hut.id} inside-exit hint state deep inside`);
  // Interior camera: hero inside, 8 headings, lens stays in room.
  let camOk = true;
  const heroW = hutToWorld(hut, -.2, 0);
  for (let a = 0; a < 8; a++) {
    const th = a * Math.PI / 4;
    const r = clampHutCamera(hut,
      { x: heroW.x + Math.sin(th) * 5.5,
        y: hut.baseY + 3.2,
        z: heroW.z + Math.cos(th) * 5.5 },
      heroW, th);
    const l = hutToLocal(hut, r.x, r.z);
    if (r.blend < 1 || l.lx < HUT_INNER.minX * s ||
        l.lx > HUT_INNER.maxX * s || l.lz < HUT_INNER.minZ * s ||
        l.lz > HUT_INNER.maxZ * s ||
        r.y > hut.baseY + 2.32 * s + .01) camOk = false;
  }
  ok(camOk, `${hut.id} interior camera clamped in room, 8 headings`);
  const far = clampHutCamera(hut,
    { x: hut.x + 30, y: 3.4, z: hut.z + 30 },
    { x: hut.x + 25, z: hut.z + 25 }, 0);
  ok(far.blend === 0, `${hut.id} camera untouched far outside`);
}
ok(entered === 6 && exited === 6,
  `far huts enter+exit ${entered}/6 in, ${exited}/6 out`);
ok(hutDoorState(0, 0) === null, 'hut state null far away');
// Drive70 lane06: wrong-side wayfinding — approached from behind
// (field huts, any direction is a normal approach) the hero got
// no prompt and could not see the door.
for (const hut of FAR_HUTS) {
  const back = hutToWorld(hut, 0, -2.6);
  ok(hutWrongSideHint(back.x, back.z)?.hut.id === hut.id,
    `${hut.id} wrong-side hint behind the hut`);
  const backSide = hutToWorld(hut, 2.4, -1.8);
  ok(hutWrongSideHint(backSide.x, backSide.z)?.hut.id === hut.id,
    `${hut.id} wrong-side hint behind-side`);
  const front = hutToWorld(hut, HUT_DOOR.lx, 2.6);
  ok(hutWrongSideHint(front.x, front.z) === null,
    `${hut.id} no wrong-side hint on the door side`);
  const inside = hutToWorld(hut, 0, 0);
  ok(hutWrongSideHint(inside.x, inside.z) === null,
    `${hut.id} no wrong-side hint inside`);
  const farBack = hutToWorld(hut, 0, -6);
  ok(hutWrongSideHint(farBack.x, farBack.z) === null,
    `${hut.id} no wrong-side hint far behind`);
}
ok(hutWrongSideHint(0, 0) === null, 'hut wrong-side hint null far away');
console.log(`farHuts: ${pass} PASS / ${fail} FAIL ` +
  `(far huts ${entered}/6 enter, ${exited}/6 exit; + 8/8 registry ` +
  `buildings = 14/14 dwellings enterable)`);
if (fail) process.exit(1);
