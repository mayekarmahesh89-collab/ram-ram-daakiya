// Drive69 lane07 seating/hands/white-tyres/hero-visible residuals
// the Drive63-68 gates could not see:
// 1. ENTRY sedan seat/lean mirror drifted from SEAT after the
//    Drive68 crown fix (entry settled 6cm ahead, then snapped).
// 2. Traffic occupants were armless/legless capsules: hands never
//    on handle/steering, feet nowhere, every traffic vehicle.
// 3. mergeSameMaterial / far-proxy cloned the biggest/first prim's
//    material, so a tyre merged/banded with trim inherited env
//    .55 + metalness — Drive68's .25 rubber env cap was lost.
// 4. ensureCabGlass skipped material arrays and non-'*_glass'
//    pane names (window_glass_pane/windshield kept the veil).
// 5. Hand-vs-visual steering rotation equivalence for ALL nine
//    (Drive68 gated only cycle/scooter/bike steer nodes).
// Run: node --experimental-strip-types src/world/seatingDrive69.test.ts
declare const process: any;
import * as THREE from 'three';
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
import { SEAT, STEER_FEEL, seatedPose, updateSteerVisual,
  dressVehicle, occupantGeometry, occupantSegments,
  trafficOccupantFit } from './seated.ts';
import { ENTRY } from './entryPath.ts';
import { emptySeatedPose, treatVehicle, mergeSameMaterial,
  buildFarProxy } from './assets.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
const IDS = Object.keys(SEAT) as (keyof typeof SEAT)[];

// 1. Entry mirrors cannot drift from SEAT (seat/lean/grip/dur).
for (const id of IDS) {
  const e = ENTRY[id], s = SEAT[id];
  ok(e.seat.every((v, i) => v === s.seat[i])
    && e.lean === s.lean && e.entryDur === s.entryDur
    && e.grip.every((v, i) => v === s.gripR[i]),
    `${id} ENTRY mirrors SEAT seat/lean/grip/entryDur (Drive69)`);
}

// 2. Traffic occupant limbs land on the sockets after fit lean.
for (const id of IDS) {
  const s = SEAT[id], fit = trafficOccupantFit(id);
  const toVehicle = (pt: [number, number, number]) =>
    new THREE.Vector3(...pt)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), fit.rotX)
      .add(new THREE.Vector3(...fit.pos));
  const segs = occupantSegments(id);
  const arms = segs.filter(x => x.kind === 'arm');
  const shins = segs.filter(x => x.kind === 'shin');
  ok(arms.length === 2 && shins.length === 2
    && segs.filter(x => x.kind === 'thigh').length === 2,
    `${id} occupant has 2 arms/thighs/shins (Drive69)`);
  const grips = [s.gripL, s.gripR].map(g => new THREE.Vector3(...g));
  for (const arm of arms) {
    const hand = toVehicle(arm.b);
    const err = Math.min(...grips.map(g => hand.distanceTo(g)));
    ok(err < .002,
      `${id} traffic hand on grip err ${(err * 1000).toFixed(1)}mm (Drive69)`);
  }
  const ankles = [s.footL, s.footR].map(f =>
    new THREE.Vector3(f[0], f[1] + .07, f[2] - .03));
  for (const shin of shins) {
    const foot = toVehicle(shin.b);
    const err = Math.min(...ankles.map(a => foot.distanceTo(a)));
    ok(err < .002,
      `${id} traffic foot on foot socket err ${(err * 1000).toFixed(1)}mm (Drive69)`);
  }
  ok(occupantGeometry(id) === occupantGeometry(id),
    `${id} occupant geometry cached per id (Drive69)`);
  const bb = new THREE.Box3().setFromBufferAttribute(
    occupantGeometry(id).attributes.position as THREE.BufferAttribute);
  ok(bb.max.y <= .845 + .002,
    `${id} occupant crown unchanged ${bb.max.y.toFixed(3)} (Drive69)`);
}

// 3. Merge/proxy anti-white env caps.
{
  const parent = new THREE.Group();
  const trimMat = new THREE.MeshStandardMaterial({
    name: 'trim', roughness: .85, metalness: .4 });
  trimMat.envMapIntensity = .55;
  trimMat.userData.treatment = 'trim';
  const tyreMat = new THREE.MeshStandardMaterial({
    name: 'tyre', roughness: .86, metalness: 0 });
  tyreMat.envMapIntensity = .25;
  tyreMat.userData.treatment = 'tyre';
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(2, 1, 1, 8, 8, 8), trimMat); // biggest
  const tyre = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5), tyreMat);
  parent.add(trim, tyre);
  mergeSameMaterial(parent);
  ok(parent.children.length === 1, 'matte trim+tyre merged (Drive69)');
  const merged = (parent.children[0] as THREE.Mesh)
    .material as THREE.MeshStandardMaterial;
  ok(merged.envMapIntensity === .25 && merged.metalness === 0,
    `merged tyre env ${merged.envMapIntensity} metal ${merged.metalness} (Drive69)`);
}
{
  const model = new THREE.Group();
  const mk = (name: string, rough: number, env: number,
      treatment: string, x: number) => {
    const mat = new THREE.MeshStandardMaterial({
      name, roughness: rough, metalness: .4 });
    mat.envMapIntensity = env; mat.userData.treatment = treatment;
    const m = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .4), mat);
    m.position.x = x; model.add(m); return m;
  };
  mk('trim', .85, .55, 'trim', -1); // first in matte band
  mk('tyre', .86, .25, 'tyre', 0);
  mk('body', .5, .55, 'paint', 1);
  const { proxy, core } = buildFarProxy(model, [], []);
  ok(core.length === 3 && proxy.children.length >= 2,
    'far proxy built from core (Drive69)');
  const envs = proxy.children.map(c =>
    ((c as THREE.Mesh).material as THREE.MeshStandardMaterial)
      .envMapIntensity);
  ok(Math.min(...envs) === .25,
    `far proxy matte band env min ${envs} (Drive69)`);
  const matte = proxy.children.map(c =>
    (c as THREE.Mesh).material as THREE.MeshStandardMaterial)
    .find(m => m.envMapIntensity === .25);
  ok(!!matte && matte.metalness === 0,
    'far proxy tyre band dielectric (Drive69)');
}
{ // treatment stamp survives treatVehicle
  const mat = new THREE.MeshStandardMaterial({ name: 'Tires' });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.name = 'wheel_FL_tire';
  const root = new THREE.Group(); root.add(mesh);
  treatVehicle(root, 'pickup');
  ok((mesh.material as THREE.MeshStandardMaterial)
    .userData.treatment === 'tyre',
    'treatVehicle stamps treatment (Drive69)');
}

// 4. Glass clearing: arrays + window/windshield names, lens kept.
{
  const mesh = new THREE.Group();
  const pane = new THREE.MeshStandardMaterial({
    name: 'window_glass_pane', opacity: .55 });
  const paint = new THREE.MeshStandardMaterial({ name: 'body_paint' });
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    [pane, paint]);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'windshield', opacity: .5 }));
  const lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      name: 'headlights_glass', opacity: .35 }));
  mesh.add(cab, shield, lens);
  dressVehicle(mesh, 'pickup');
  const arr = cab.material as THREE.MeshStandardMaterial[];
  ok(arr[0].opacity === .07 && arr[0].depthWrite === false,
    'array-material cab pane cleared, hero visible (Drive69)');
  ok(arr[1].opacity === 1, 'array paint slot untouched (Drive69)');
  ok((shield.material as THREE.MeshStandardMaterial).opacity === .07,
    'windshield-name pane cleared (Drive69)');
  ok((lens.material as THREE.MeshStandardMaterial).opacity === .35,
    'headlight lens not cleared (Drive69)');
}

// 5. Hand grip == visual grip at lock, every steering mechanism.
const gripErr = (id: keyof typeof SEAT, mesh: THREE.Group,
    visual: THREE.Object3D, gripLocal: THREE.Vector3, wd: number) => {
  updateSteerVisual(mesh, id, wd);
  mesh.updateMatrixWorld(true);
  const pose = seatedPose(new THREE.Group(), id, wd, 1, 0, 0, 0, 0,
    emptySeatedPose());
  return visual.localToWorld(gripLocal.clone())
    .distanceTo(pose.gripL);
};
for (const id of IDS) {
  const s = SEAT[id], lock = STEER_FEEL[id].lockDeg;
  for (const wd of [-lock, lock]) {
    const mesh = new THREE.Group();
    let visual: THREE.Object3D;
    if (id === 'cycle' || id === 'scooter' || id === 'bike') {
      const model = new THREE.Group(); model.rotation.y = Math.PI;
      const node = new THREE.Group();
      node.position.set(-s.pivot[0], s.pivot[1], -s.pivot[2]);
      model.add(node); mesh.add(model);
      mesh.userData.steerNode = node; visual = node;
    } else if (id === 'auto') {
      const model = new THREE.Group(); model.rotation.y = Math.PI;
      const column = new THREE.Group();
      // Drive96: column from SEAT.auto (authored 25deg rake, pivot
      // y .20); GLB node cross-checked in drive95Vehicles.test.
      column.position.set(-s.pivot[0], s.pivot[1], -s.pivot[2]);
      column.rotation.x = Math.atan2(-s.pivotAxis[2], s.pivotAxis[1]);
      const pivot = new THREE.Group();
      column.add(pivot); model.add(column); mesh.add(model);
      mesh.userData.steerPivot = pivot; visual = pivot;
    } else if (id === 'tractor' || id === 'sedan' || id === 'lorry') {
      const model = new THREE.Group(); model.rotation.y = Math.PI;
      const rim = new THREE.Group();
      rim.position.set(-s.pivot[0], s.pivot[1], -s.pivot[2]);
      if (id !== 'tractor') // Digiboy authored rim tilt
        rim.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0),
          id === 'sedan' ? .215 : .204);
      model.add(rim); mesh.add(model);
      mesh.userData.steerRimPivot = rim; visual = rim;
    } else { // pickup/truck code wheel
      dressVehicle(mesh, id);
      visual = mesh.userData.steerWheel as THREE.Group;
    }
    mesh.updateMatrixWorld(true);
    const gripLocal = visual.worldToLocal(
      new THREE.Vector3(...s.gripL));
    const err = gripErr(id, mesh, visual, gripLocal, wd);
    ok(err < .002,
      `${id} wd${wd} palm grip on visual grip err ${(err * 1000).toFixed(1)}mm (Drive69)`);
  }
}

// 6. Wiring guards.
{
  const mainSrc = readFileSync(new URL('../main.ts', import.meta.url),
    'utf8');
  ok(mainSrc.includes('occupantGeometry(id)'),
    'traffic spawn uses per-vehicle occupant (Drive69)');
}
console.log(`seating Drive69 tests: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
