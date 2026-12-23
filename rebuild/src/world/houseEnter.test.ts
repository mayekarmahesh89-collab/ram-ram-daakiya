// Drive59 w01 — every house enterable: N/N enter+exit proof.
// Run: node --experimental-strip-types src/world/houseEnter.test.ts
import { BUILDING_REGISTRY, HOUSE_COLLIDERS, obbSeparation, visualOBB,
  placeholderSpec } from './buildings.ts';
import { FAR_HUTS } from './farHuts.ts';
import { silhouetteSpec } from './houseLod.ts';
import { HOUSES, HOUSE_DOOR, HOUSE_INNER, houseToWorld, houseToLocal,
  houseDoorWorld, houseDoorState, houseStepThrough, houseDoorLeaf,
  houseFrontHint,
  HOUSE_INTERIOR_BOXES, clampHouseCamera } from './houseInterior.ts';
import { leafGeom, DOOR } from './heroActions.ts';
import { dakgharWallSegments, interiorColliders, POSTBOX,
  DAKGHAR_DOOR, HAVELI_DOOR, HAVELI_FLOOR, isDakgharDoorLeafTri,
  insideDakghar, insideHaveli, landmarkDoorState,
  landmarkStepThrough } from './dakghar.ts';
import { validateCollider, circleContact, visualBounds,
  type Shape } from './colliders.ts';
import { supportAt } from './stepUp.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };

// Registry: 6/6 houses + dakghar + haveli = 8/8 enterable.
ok(HOUSES.length === 6, `6 houses in registry (${HOUSES.length})`);
ok(BUILDING_REGISTRY.length === 8 &&
  BUILDING_REGISTRY.every(b => b.enterable),
  `8/8 buildings enterable: ${BUILDING_REGISTRY.filter(b => b.enterable)
    .map(b => b.id).join(',')}`);
ok(HOUSE_DOOR.width >= 0.9, 'door width passes registerOpening gate');

let entered = 0, exited = 0;
for (const b of HOUSES) {
  // World colliders exactly as testLoop registers HOUSE_COLLIDERS.
  const cols = HOUSE_COLLIDERS.map(sp => {
    const w = houseToWorld(b, sp.cx, sp.cz);
    const shape: Shape = sp.r !== undefined ? { kind: 'circle', r: sp.r }
      : { kind: 'obb', hw: sp.hw!, hd: sp.hd!, rot: b.rotY };
    return validateCollider({ id: `${b.id}:${sp.name}`, shape,
      x: w.x, z: w.z, y0: sp.y0, y1: sp.y1, cls: sp.cls,
      material: sp.material, stepUp: sp.stepUp ?? 0,
      nonSolidReason: sp.nonSolidReason,
      visual: { bounds: visualBounds(shape, w.x, w.z), src: b.url } });
  });
  const hardPenAt = (lx: number, lz: number, r = .35) => {
    const w = houseToWorld(b, lx, lz);
    const footY = lz < HOUSE_INNER.minZ ? .286 : HOUSE_INNER.floorY;
    return Math.max(0, ...cols.filter(c => c.cls === 'hard')
      .map(c => circleContact(c, w.x, w.z, r, footY)?.pen ?? 0));
  };
  // Walk in: veranda (lz=-5) through door to inside (lz=-0.8), hero
  // r=.35, never pushed. Then walk back out the same gap.
  let clearIn = true, clearOut = true;
  for (let lz = -5; lz <= -0.8; lz += .05)
    if (hardPenAt(HOUSE_DOOR.lx, lz) > 0) clearIn = false;
  for (let lz = -0.8; lz >= -5; lz -= .05)
    if (hardPenAt(HOUSE_DOOR.lx, lz) > 0) clearOut = false;
  ok(clearIn, `${b.id} walk-in door path clear`);
  ok(clearOut, `${b.id} walk-out door path clear`);
  if (clearIn) entered++;
  if (clearOut) exited++;
  // Interior centre + east room reachable, walls still hard.
  ok(hardPenAt(0, 0.5) === 0, `${b.id} interior centre open`);
  ok(hardPenAt(4.5, -1) === 0, `${b.id} east room open`);
  ok(hardPenAt(HOUSE_DOOR.lx - 1.3, HOUSE_DOOR.lz) > 0,
    `${b.id} back wall west of door blocked`);
  ok(hardPenAt(HOUSE_DOOR.lx + 1.3, HOUSE_DOOR.lz) > 0,
    `${b.id} back wall east of door blocked`);
  ok(hardPenAt(0, 3.456) > 0, `${b.id} front wall blocked`);
  ok(hardPenAt(-6.31, 0.5) > 0 && hardPenAt(5.959, 0.5) > 0,
    `${b.id} side walls blocked`);
  ok(hardPenAt(HOUSE_DOOR.lx, HOUSE_DOOR.lz, .95) > 0,
    `${b.id} car-width circle wedges in door`);
  // Floor support inside = .29, veranda = .286.
  const inW = houseToWorld(b, 0, 0.5);
  const supIn = supportAt(cols, inW.x, inW.z, b.rotY, 0, 0);
  ok(Math.abs(supIn.y - .29) < 1e-9,
    `${b.id} interior floor support .29 (${supIn.id} ${supIn.y})`);
  // E prompt state + step-through both ways.
  const outW = houseToWorld(b, HOUSE_DOOR.lx, -3.55);
  const stOut = houseDoorState(outW.x, outW.z);
  ok(!!stOut && stOut.atDoor && !stOut.inside && stOut.house.id === b.id,
    `${b.id} prompt state at door outside`);
  const stepIn = houseStepThrough(outW.x, outW.z);
  ok(!!stepIn && stepIn.entering, `${b.id} E steps in`);
  if (stepIn) {
    const l = houseToLocal(b, stepIn.x, stepIn.z);
    ok(l.lz > HOUSE_INNER.minZ && hardPenAt(l.lx, l.lz) === 0,
      `${b.id} E landing inside + clear`);
    const door = houseDoorWorld(b);
    ok(Math.sin(stepIn.heading) * door.dirX +
      Math.cos(stepIn.heading) * door.dirZ > .99,
      `${b.id} E heading faces inward`);
    const stIn = houseDoorState(stepIn.x, stepIn.z);
    ok(!!stIn && stIn.inside && stIn.atDoor,
      `${b.id} prompt state inside at door`);
    const stepOut = houseStepThrough(stepIn.x, stepIn.z);
    ok(!!stepOut && !stepOut.entering, `${b.id} E steps out`);
    if (stepOut) {
      const l2 = houseToLocal(b, stepOut.x, stepOut.z);
      ok(l2.lz < HOUSE_INNER.minZ && hardPenAt(l2.lx, l2.lz) === 0,
        `${b.id} E exit landing on veranda + clear`);
    }
  }
  // Interior camera: hero inside, 8 headings, lens stays in room.
  let camOk = true;
  const heroW = houseToWorld(b, 0, 0.5);
  for (let a = 0; a < 8; a++) {
    const th = a * Math.PI / 4;
    const r = clampHouseCamera(b,
      { x: heroW.x + Math.sin(th) * 5.5, y: 3.4,
        z: heroW.z + Math.cos(th) * 5.5 },
      heroW, th);
    const l = houseToLocal(b, r.x, r.z);
    if (r.blend < 1 || l.lx < HOUSE_INNER.minX || l.lx > HOUSE_INNER.maxX ||
        l.lz < HOUSE_INNER.minZ || l.lz > HOUSE_INNER.maxZ ||
        r.y > HOUSE_INNER.floorY + 2.2) camOk = false;
  }
  ok(camOk, `${b.id} interior camera clamped in room, 8 headings`);
  const far = clampHouseCamera(b,
    { x: b.x + 30, y: 3.4, z: b.z + 30 }, { x: b.x + 25, z: b.z + 25 }, 0);
  ok(far.blend === 0, `${b.id} camera untouched far outside`);
}
// Drive63 lane10: B/tap hinged leaf per house — shut blocks the gap,
// open clears the walk path, E never steps through a shut leaf, and
// no static fake leaf remains in the interior boxes.
ok(!HOUSE_INTERIOR_BOXES.some(bx => bx.name.includes('door-leaf')),
  'no static door-leaf box (hinged leaf only)');
for (const b of HOUSES) {
  const lf = houseDoorLeaf(b);
  ok(lf.label.endsWith('darwaza') && lf.length >= 1.1,
    `${b.id} door leaf spec ${lf.label} ${lf.length}m`);
  ok(Math.abs(Math.cos(lf.baseRotY) - lf.dirX) < 1e-9 &&
     Math.abs(-Math.sin(lf.baseRotY) - lf.dirZ) < 1e-9,
    `${b.id} leaf mesh rotation matches closed dir`);
  const leafCol = (frac: number) => {
    const g = leafGeom(lf.hingeX, lf.hingeZ, lf.length,
      lf.dirX, lf.dirZ, frac, DOOR.houseOpenRad, lf.sign);
    const shape: Shape = { kind: 'obb', hw: lf.length / 2, hd: .05, rot: g.rot };
    return { g, col: validateCollider({ id: `door:${b.id}:leaf-0`,
      shape, x: g.cx, z: g.cz, y0: lf.baseY, y1: lf.baseY + lf.height,
      cls: 'hard', material: 'wood',
      visual: { bounds: visualBounds(shape, g.cx, g.cz), src: 'test' } }) };
  };
  const shut = leafCol(0), open = leafCol(1);
  const doorW = houseDoorWorld(b);
  ok((circleContact(shut.col, doorW.x, doorW.z, .35, .29)?.pen ?? 0) > 0,
    `${b.id} shut leaf blocks door centre`);
  let openClear = true;
  for (let lz = -5; lz <= -0.8; lz += .05) {
    const w = houseToWorld(b, HOUSE_DOOR.lx, lz);
    if ((circleContact(open.col, w.x, w.z, .35,
      lz < HOUSE_INNER.minZ ? .286 : HOUSE_INNER.floorY)?.pen ?? 0) > 0)
      openClear = false;
  }
  ok(openClear, `${b.id} open leaf clears walk-in path`);
  const tipLocal = houseToLocal(b, open.g.tipX, open.g.tipZ);
  ok(tipLocal.lz > HOUSE_INNER.minZ,
    `${b.id} open leaf tip swings inside (lz ${tipLocal.lz.toFixed(2)})`);
  const outW = houseToWorld(b, HOUSE_DOOR.lx, -3.55);
  ok(houseStepThrough(outW.x, outW.z, false) === null,
    `${b.id} E refuses through shut leaf`);
  // Drive65 laneA restored by Drive66 integrator (lane04 base
  // predated it): E column is door gap, not solid wall beside it.
  for (const [lx, lz, what] of [
      [HOUSE_DOOR.lx - 1.3, -3.55, 'west wall outside'],
      [HOUSE_DOOR.lx + 1.3, -3.55, 'east wall outside'],
      [HOUSE_DOOR.lx - 1.3, -1.55, 'west wall inside'],
      [HOUSE_DOOR.lx + 1.3, -1.55, 'east wall inside'],
      [HOUSE_DOOR.lx - .94, -4.29, 'far veranda corner']] as const) {
    const w = houseToWorld(b, lx, lz);
    ok(houseStepThrough(w.x, w.z) === null,
      `${b.id} no E through ${what}`);
    ok(!houseDoorState(w.x, w.z)?.atDoor,
      `${b.id} no enter prompt at ${what}`);
  }
  const edgeW = houseToWorld(b, HOUSE_DOOR.lx + .6, -3.55);
  ok(!!houseStepThrough(edgeW.x, edgeW.z),
    `${b.id} E still works at door-column edge`);
}
ok(entered === 6 && exited === 6,
  `houses enter+exit ${entered}/6 in, ${exited}/6 out`);

// Drive64 lane08: Dakghar + haveli get the same proof as the six
// houses (was: dakghar wall-path only, haveli a registry flag).
// Door specs are the pure dakghar.ts exports main.ts hangs.
{
  const boxCol = (id: string, x: number, z: number, hw: number,
      hd: number, y0: number, y1: number) => {
    const shape: Shape = { kind: 'obb', hw, hd, rot: 0 };
    return validateCollider({ id, shape, x, z, y0, y1, cls: 'hard',
      material: 'brick',
      visual: { bounds: visualBounds(shape, x, z), src: 'test' } }); };
  const penOf = (cols: ReturnType<typeof boxCol>[]) =>
    (x: number, z: number, footY: number, r = .35) => Math.max(0,
      ...cols.map(c => circleContact(c, x, z, r, footY)?.pen ?? 0));
  const leafCols = (door: typeof DAKGHAR_DOOR | typeof HAVELI_DOOR,
      frac: number) => door.leaves.map((lf, i) => {
    const g = leafGeom(lf.hingeX, lf.hingeZ, lf.length, lf.dirX,
      lf.dirZ, frac, DOOR.houseOpenRad, lf.sign);
    const shape: Shape = { kind: 'obb', hw: lf.length / 2, hd: .05,
      rot: g.rot };
    return validateCollider({ id: `door:leaf-${i}`, shape,
      x: g.cx, z: g.cz, y0: door.baseY, y1: door.baseY + door.height,
      cls: 'hard', material: 'wood',
      visual: { bounds: visualBounds(shape, g.cx, g.cz), src: 'test' } });
  });
  // Dakghar: walls + interior solids + postbox + forecourt parcels/
  // bags (testLoop dakghar-forecourt) + hinged leaf.
  const dakCols = [
    ...dakgharWallSegments().map((w, i) =>
      boxCol(`dak:wall-${i}`, w.x, w.z, w.hw, w.hd, 0, 4.09)),
    ...interiorColliders().map((w, i) =>
      boxCol(`dak:int-${i}`, w.x, w.z, w.hw, w.hd, .14, 2.2)),
    boxCol('dak:postbox', POSTBOX.x, POSTBOX.z, POSTBOX.hw, POSTBOX.hd, 0, 1.15),
    boxCol('dak:parcels', -21.2, 49.85, .75, .6, 0, 1.28),
    boxCol('dak:bags', -15.45, 49.95, .85, .55, 0, .85)];
  // Lane08 regression: no static baked-leaf strip inside the door.
  ok(interiorColliders().length === 6 &&
    !interiorColliders().some(b => Math.abs(b.x + 18.86) < .01),
    'dakghar no static door-leaf collider (hinged leaf only)');
  ok(isDakgharDoorLeafTri(-.86, 1.2, 3.66) &&
    isDakgharDoorLeafTri(-.78, 1.15, 3.3) && // handle centroid
    !isDakgharDoorLeafTri(-.95, 1.2, 4.37) && // door frame survives
    !isDakgharDoorLeafTri(-2.6, .5, 2.9), // bench survives
    'dakghar GLB leaf-tri predicate: leaf+handle in, frame/bench out');
  const dakOpen = penOf([...dakCols, ...leafCols(DAKGHAR_DOOR, 1)]);
  let dakIn = true, dakOut = true;
  for (let z = 52; z >= 44.5; z -= .05)
    if (dakOpen(-18, z, z > 48.13 ? 0 : .14) > 0) dakIn = false;
  for (let z = 44.5; z <= 52; z += .05)
    if (dakOpen(-18, z, z > 48.13 ? 0 : .14) > 0) dakOut = false;
  ok(dakIn && insideDakghar(-18, 45.5), 'dakghar walk-in forecourt->counter clear');
  ok(dakOut, 'dakghar walk-out interior->forecourt clear');
  ok(dakOpen(-18, 45.5, .14) === 0, 'dakghar interior centre open');
  const dakShut = penOf([...dakCols, ...leafCols(DAKGHAR_DOOR, 0)]);
  ok(dakShut(-18, 48.3, .14) > 0, 'dakghar shut leaf blocks door centre');
  ok(dakOpen(-18, 48.3, .14) === 0, 'dakghar open leaf clears door centre');
  const dakTip = leafGeom(DAKGHAR_DOOR.leaves[0].hingeX,
    DAKGHAR_DOOR.leaves[0].hingeZ, DAKGHAR_DOOR.leaves[0].length, 1, 0,
    1, DOOR.houseOpenRad, 1);
  ok(dakTip.tipZ < 48.13 && insideDakghar(dakTip.tipX, dakTip.tipZ),
    `dakghar open leaf tip swings inside (${dakTip.tipX.toFixed(2)},${dakTip.tipZ.toFixed(2)})`);
  ok(dakShut(-18, 48.3, .14, .95) > 0, 'dakghar car-width circle wedges');
  // Haveli: front wall segments + veranda columns + interior
  // furniture mirror testLoop place('haveli') (local + (-2,38));
  // door leaves from HAVELI_DOOR.
  const havCols = [
    boxCol('hav:wall-l', -6.44, 41.325, 3.56, .175, .34, 6.9),
    boxCol('hav:wall-r', 2.44, 41.325, 3.56, .175, .34, 6.9),
    boxCol('hav:wall-back', -2, 34.675, 8, .175, .34, 6.9),
    boxCol('hav:wall-w', -9.825, 38, .175, 3.15, .34, 6.9),
    boxCol('hav:wall-e', 5.825, 38, .175, 3.15, .34, 6.9),
    boxCol('hav:almari', 3.6, 35.13, 1.18, .32, .4, 2.83),
    boxCol('hav:shelf', -7.4, 35.1, 1.06, .28, .4, 2.69),
    boxCol('hav:trunk', -4.9, 35.22, .79, .36, .4, 1.11),
    boxCol('hav:chauki', .7, 37.3, .6, .4, .4, 1.02),
    ...[-8.25, -5.75, -3.25, -.75, 1.75, 4.25].map((cx, i) => {
      const shape: Shape = { kind: 'circle', r: .17 };
      return validateCollider({ id: `hav:col-${i}`, shape, x: cx,
        z: 42.3, y0: 0, y1: 3.5, cls: 'hard', material: 'brick',
        visual: { bounds: visualBounds(shape, cx, 42.3), src: 'test' } });
    })];
  const havOpen = penOf([...havCols, ...leafCols(HAVELI_DOOR, 1)]);
  let havIn = true, havOut = true;
  for (let z = 47; z >= 38; z -= .05)
    if (havOpen(-2, z, z > 41.15 ? .32 : .4) > 0) havIn = false;
  for (let z = 38; z <= 47; z += .05)
    if (havOpen(-2, z, z > 41.15 ? .32 : .4) > 0) havOut = false;
  ok(havIn && insideHaveli(-2, 38), 'haveli walk-in chabutra->hall clear');
  ok(havOut, 'haveli walk-out hall->chabutra clear');
  ok(havOpen(-2, 38, .4) === 0 && havOpen(-2, 35.6, .4) === 0,
    'haveli hall centre + back aisle open');
  // Drive74: full darwaza route chabutra (-2,44.7) -> door step
  // (-2,42.1) -> darwaza (-2,41.3) -> tester point (-2,37) -> back
  // aisle (-2,35.6), penetration-free at hero r.35, leaves open.
  // The Drive73 push-out to (-2,34.1) was stock inside the hall
  // (animals.test Drive74), not this geometry.
  let havRoute = insideHaveli(-2, 37) && havOpen(-2, 37, .4) === 0;
  for (let z = 44.7; z >= 35.6; z -= .05)
    if (havOpen(-2, z, z > 41.15 ? .32 : .4) > 0) havRoute = false;
  ok(havRoute, 'Drive74 haveli route chabutra->darwaza->(-2,37)->back aisle clear');
  const havShut = penOf([...havCols, ...leafCols(HAVELI_DOOR, 0)]);
  ok(havShut(-2, 41.3, .34) > 0, 'haveli shut leaves block door centre');
  ok(havOpen(-2, 41.3, .34) === 0, 'haveli open leaves clear door centre');
  ok(HAVELI_DOOR.leaves.every(lf => leafGeom(lf.hingeX, lf.hingeZ,
    lf.length, lf.dirX, lf.dirZ, 1, DOOR.houseOpenRad, lf.sign).tipZ < 41.15),
    'haveli open leaf tips swing inside');
  ok(havOpen(-2, 41.3, .34, .95) > 0, 'haveli car-width circle wedges in gap');
  // Drive66 lane04: interior floor support = visual top .40 (was
  // plinth .34, feet sank 6cm). Plinth + floor as testLoop registers.
  const havFloorCols = [
    validateCollider({ id: 'hav:plinth',
      shape: { kind: 'obb', hw: 8.3, hd: 3.8, rot: 0 }, x: -2, z: 38,
      y0: 0, y1: .34, cls: 'steppable', material: 'mud', stepUp: .35,
      visual: { bounds: [-10.3, 34.2, 6.3, 41.8], src: 'test' } }),
    validateCollider({ id: 'hav:floor',
      shape: { kind: 'obb', hw: HAVELI_FLOOR.hw, hd: HAVELI_FLOOR.hd, rot: 0 },
      x: HAVELI_FLOOR.x, z: HAVELI_FLOOR.z, y0: .34,
      y1: HAVELI_FLOOR.top, cls: 'steppable', material: 'mud',
      stepUp: .35,
      visual: { bounds: [-9.65, 34.85, 5.65, 41.15], src: 'test' } })];
  const havSup = supportAt(havFloorCols, -2, 38, 0, 0, .34);
  ok(Math.abs(havSup.y - .40) < 1e-9 && havSup.id === 'hav:floor',
    `haveli interior floor support .40 (${havSup.id} ${havSup.y})`);
  // Drive66 lane04: E step-through parity dakghar+haveli (was
  // walk-in + B only, 6/8 verb parity). Landings clear of the
  // real collider sets above incl. open leaves; no E through the
  // wall beside either gap; shut leaf refuses; inside hint state.
  const dakStepIn = landmarkStepThrough(-18, 49.35);
  ok(!!dakStepIn && dakStepIn.entering && dakStepIn.id === 'dakghar' &&
    insideDakghar(dakStepIn.x, dakStepIn.z) &&
    dakOpen(dakStepIn.x, dakStepIn.z, .14) === 0,
    'dakghar E steps in, landing inside + clear');
  const dakStepOut = dakStepIn &&
    landmarkStepThrough(dakStepIn.x, dakStepIn.z);
  ok(!!dakStepOut && !dakStepOut.entering &&
    !insideDakghar(dakStepOut.x, dakStepOut.z) &&
    dakOpen(dakStepOut.x, dakStepOut.z, .14) === 0,
    'dakghar E steps out, landing on steps + clear');
  const havStepIn = landmarkStepThrough(-2, 42.1);
  ok(!!havStepIn && havStepIn.entering && havStepIn.id === 'haveli' &&
    insideHaveli(havStepIn.x, havStepIn.z) &&
    havOpen(havStepIn.x, havStepIn.z, .4) === 0,
    'haveli E steps in, landing inside + clear');
  const havStepOut = havStepIn &&
    landmarkStepThrough(havStepIn.x, havStepIn.z);
  ok(!!havStepOut && !havStepOut.entering &&
    !insideHaveli(havStepOut.x, havStepOut.z) &&
    havOpen(havStepOut.x, havStepOut.z, .17) === 0,
    'haveli E steps out, landing on door step + clear');
  for (const [x, z, what] of [
      [-19.6, 49.35, 'dakghar west wall outside'],
      [-16.4, 49.35, 'dakghar east wall outside'],
      [-19.6, 47.25, 'dakghar west wall inside'],
      [-3.6, 42.1, 'haveli west wall outside'],
      [-.4, 42.1, 'haveli east wall outside'],
      [-3.6, 40.25, 'haveli west wall inside']] as const) {
    ok(landmarkStepThrough(x, z) === null &&
      !landmarkDoorState(x, z)?.atDoor,
      `no E / no enter prompt at ${what}`);
  }
  ok(landmarkStepThrough(-18, 49.35, false) === null &&
    landmarkStepThrough(-2, 42.1, false) === null,
    'landmark E refuses through shut leaf');
  const dakDeep = landmarkDoorState(-18, 45.5);
  const havDeep = landmarkDoorState(-2, 38);
  ok(!!dakDeep && dakDeep.inside && !dakDeep.atDoor &&
    !!havDeep && havDeep.inside && !havDeep.atDoor,
    'landmark inside-exit hint state deep inside both');
  ok(landmarkDoorState(30, 30) === null,
    'landmark state null far away');
}
// Drive68 lane01: decorative-front wayfinding + hut prompt wiring.
// The real door is veranda-side (-z); mission doorsteps face the
// solid +z front, where the hero previously got no prompt at all.
for (const b of HOUSES) {
  const porch = houseToWorld(b, -2.17, 5.2); // hero stop at porch mass
  const hint = houseFrontHint(porch.x, porch.z);
  ok(!!hint && hint.house.id === b.id && hint.label.length > 3,
    `${b.id} front-porch hint names the house (${hint?.label})`);
  const doorSide = houseToWorld(b, HOUSE_DOOR.lx, -3.55);
  ok(houseFrontHint(doorSide.x, doorSide.z) === null,
    `${b.id} no front hint at the real door`);
  const inside = houseToWorld(b, 0, 0.5);
  ok(houseFrontHint(inside.x, inside.z) === null,
    `${b.id} no front hint inside`);
  // Drive70 lane06: hint covers the WHOLE frontage out to
  // doorstep distance (was porch column lz<6.4 only: 6/25 of the
  // frontage, 0/25 at the taught doorstep lx=-2.93/lz=8.48).
  for (const [lx, lz, what] of [[0, 5.2, 'front centre'],
      [3.4, 5.2, 'ladder side'], [-2.93, 8.48, 'mission doorstep'],
      [-6, 4.2, 'front west end'], [5.8, 8.8, 'front east far']] as const) {
    const fp = houseToWorld(b, lx, lz);
    ok(houseFrontHint(fp.x, fp.z)?.house.id === b.id,
      `${b.id} front hint at ${what} (lx=${lx} lz=${lz})`);
  }
  for (const [lx, lz, what] of [[0, 9.6, 'beyond doorstep range'],
      [7.5, 5.2, 'off the frontage east'], [-7.5, 5.2, 'off west'],
      [0, -5, 'behind the house']] as const) {
    const fp = houseToWorld(b, lx, lz);
    ok(houseFrontHint(fp.x, fp.z) === null,
      `${b.id} no front hint ${what}`);
  }
}
ok(houseFrontHint(0, 0) === null, 'front hint null far away');
{
  // Source guards (main-glue pattern): Drive67 computed the hut
  // houseLine but dropped hutSt from both prompt-stack sites, so
  // far-hut E worked with no prompt and no inside exit hint.
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  // @ts-ignore node builtin in test
  const { dirname, join } = await import('node:path');
  // @ts-ignore node builtin in test
  const { fileURLToPath } = await import('node:url');
  const mainSrc = readFileSync(join(dirname(fileURLToPath(
    import.meta.url)), '..', 'main.ts'), 'utf8');
  ok(mainSrc.includes('houseSt?.atDoor || lmSt?.atDoor || hutSt?.atDoor ? houseLine'),
    'main prompt stack includes hut atDoor line');
  ok(mainSrc.includes('(hutSt && !hutSt.atDoor) ? houseLine'),
    'main prompt stack includes hut inside hint');
  ok(mainSrc.includes('houseFrontHint(v.x, v.z)') &&
    mainSrc.includes('frontHintLine'),
    'main wires front-porch hint into prompt stack');
  ok(mainSrc.includes('hutWrongSideHint(v.x, v.z)') &&
    mainSrc.includes('hutHintLine'),
    'main wires hut wrong-side hint into prompt stack');
}

// Drive71 lane06 #6 overlap/vanish matrix (pure half; GLB raycast
// evidence in lane REPORT): every dwelling pair separated, cull
// sphere conservative, LOD/placeholder same OBB (no shrink/pop
// overlap at swap), interior liners sealed into the GLB walls.
{
  const dwell = [...BUILDING_REGISTRY,
    ...FAR_HUTS.map(h => ({ id: h.id, x: h.x, z: h.z, rotY: h.rotY,
      hw: 2.0 * h.s, hd: 1.7 * h.s, h: 4.4 * h.s, cx: 0, cz: 0,
      url: null, landmark: false, enterable: true,
      cull: 'never' as const, lods: ['merged'] }))];
  ok(dwell.length === 14, `14 dwellings in matrix (${dwell.length})`);
  let minSep = 1e9, minPair = '';
  for (let i = 0; i < dwell.length; i++)
    for (let j = i + 1; j < dwell.length; j++) {
      const sep = obbSeparation(dwell[i], dwell[j]);
      if (sep < minSep) { minSep = sep; minPair = `${dwell[i].id}~${dwell[j].id}`; }
      ok(sep > 0, `no overlap ${dwell[i].id}/${dwell[j].id} sep=${sep.toFixed(2)}`);
    }
  ok(minSep > 2, `closest dwellings clear by >2m (${minPair} ${minSep.toFixed(2)}m)`);
  for (const b of HOUSES) {
    const v = visualOBB(b);
    // testLoop compaction sphere r9.5 @y2.6 must cover the whole OBB
    // or a house vanishes while still on screen at some angle.
    ok(Math.hypot(v.hw, v.hd, v.h / 2) < 9.5,
      `${b.id} OBB half-diag inside compaction sphere r9.5`);
    const sp = silhouetteSpec(b), ph = placeholderSpec(b);
    ok(sp.hw === v.hw && sp.hd === v.hd && sp.h === v.h,
      `${b.id} silhouette = visual OBB (no shrink at LOD swap)`);
    ok(ph.w === 2 * v.hw && ph.d === 2 * v.hd && ph.h === v.h,
      `${b.id} placeholder = visual OBB (no pop at GLB load)`);
  }
  for (const b of BUILDING_REGISTRY.filter(b => b.landmark))
    ok(b.cull === 'never', `${b.id} landmark never frustum-culled`);
  // Liner seal: GLB shell is all backface from inside, so liner
  // ends must embed past the inner faces (door-gap edges excepted).
  const box = (n: string) => HOUSE_INTERIOR_BOXES.find(bx => bx.name === n)!;
  const lf = box('liner-front'), lbw = box('liner-back-w'),
    lbe = box('liner-back-e'), lw = box('liner-west'), le = box('liner-east'),
    ce = box('ceiling'), fl = box('floor');
  ok(lf.x - lf.w / 2 < HOUSE_INNER.minX && lf.x + lf.w / 2 > HOUSE_INNER.maxX,
    'liner-front ends embed in side walls');
  ok(lbw.x - lbw.w / 2 < HOUSE_INNER.minX && lbe.x + lbe.w / 2 > HOUSE_INNER.maxX,
    'liner-back ends embed in side walls');
  ok(lw.z - lw.d / 2 < HOUSE_INNER.minZ && lw.z + lw.d / 2 > HOUSE_INNER.maxZ &&
     le.z - le.d / 2 < HOUSE_INNER.minZ && le.z + le.d / 2 > HOUSE_INNER.maxZ,
    'liner side ends embed in front/back walls');
  ok(ce.x - ce.w / 2 < HOUSE_INNER.minX && ce.z + ce.d / 2 > HOUSE_INNER.maxZ &&
     fl.x + fl.w / 2 > HOUSE_INNER.maxX && fl.z - fl.d / 2 < HOUSE_INNER.minZ,
    'ceiling/floor ends embed in walls');
  ok(lf.y + lf.h / 2 >= ce.y - ce.h / 2 && lf.y - lf.h / 2 <= fl.y + fl.h / 2,
    'liner top/bottom meet ceiling/floor (no horizontal slit)');
}
console.log(`houseEnter: ${pass} PASS / ${fail} FAIL ` +
  `(houses ${entered}/6 enter, ${exited}/6 exit; dakghar+haveli gated above = 8/8)`);
if (fail) process.exit(1);
