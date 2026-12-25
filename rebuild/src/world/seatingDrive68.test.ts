// Drive68 lane11 seating: defects the Drive63-67 gates could not
// see because they only ever exercised the PLAYER mesh at rest.
// 1. Bike palms left the grips at lock: hands rotate about the
//    raked pivotAxis [0,.91,-.41], the GLB bar rotated about
//    world Y — 74-86mm apart at +-36deg (lane11 probe).
// 2. Traffic/parked instances were never dressed: hollow
//    pickup/truck cabs (occupant on air, no wheel), sedan/lorry
//    fallback tub duplicated inside the GLB cabin forever.
// 3. Sedan pagdi poked through the roof outer skin.
// 4. White tyres: PMREM sky env at default intensity 1.0 on
//    every GLB vehicle material (boot cap misses async loads).
// Run: node --experimental-strip-types src/world/seatingDrive68.test.ts
declare const process: any;
import * as THREE from 'three';
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
import { SEAT, STEER_FEEL, PASSENGER_SEATS, seatedPose,
  updateSteerVisual, dressVehicle, driverReach } from './seated.ts';
import { emptySeatedPose, treatVehicle, fallbackVehicle } from './assets.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
const IDS = Object.keys(SEAT) as (keyof typeof SEAT)[];

// 1. Bar/fork rotation == hand rotation for steer-node vehicles.
// Fake GLB structure: mesh > model(rotY PI) > steer node at the
// GLB pivot; grip point authored in node-local coords so that at
// wd=0 it sits exactly on the SEAT grip socket (game coords).
for (const id of ['cycle', 'scooter', 'bike'] as const) {
  const s = SEAT[id];
  for (const wd of [-STEER_FEEL[id].lockDeg, -18, 18,
      STEER_FEEL[id].lockDeg]) {
    const mesh = new THREE.Group();
    const model = new THREE.Group(); model.rotation.y = Math.PI;
    const node = new THREE.Group();
    node.position.set(-s.pivot[0], s.pivot[1], -s.pivot[2]);
    model.add(node); mesh.add(model);
    mesh.userData.steerNode = node;
    // gripL game -> model space (-x,y,-z) -> node-local.
    const gripLocal = new THREE.Vector3(
      -s.gripL[0] - node.position.x, s.gripL[1] - node.position.y,
      -s.gripL[2] - node.position.z);
    updateSteerVisual(mesh, id, wd);
    mesh.updateMatrixWorld(true);
    const barGrip = node.localToWorld(gripLocal.clone());
    const pose = seatedPose(new THREE.Group(), id, wd, 1, 0, 0, 0, 0,
      emptySeatedPose());
    const err = barGrip.distanceTo(pose.gripL);
    ok(err < .002,
      `${id} wd${wd} palm grip on bar tube err ${(err * 1000).toFixed(1)}mm (Drive68)`);
  }
}
// Auto column axis is the exact GLB steering-node axis.
{
  const a = SEAT.auto.pivotAxis;
  // Drive96: authored column raked 25deg (was old-GLB 19.21deg);
  // drive95Vehicles.test cross-checks this against the GLB node.
  const want = [0, Math.cos(25 * Math.PI / 180),
    -Math.sin(25 * Math.PI / 180)];
  ok(Math.hypot(a[0] - want[0], a[1] - want[1], a[2] - want[2]) < .001,
    `auto pivotAxis == GLB column axis [${a}] (Drive68)`);
}

// 2. dressVehicle on a bare instance (traffic/parked shape: no
// updateSteerVisual ever called) for every vehicle.
for (const id of IDS) {
  const mesh = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'glass', opacity: .9 }));
  mesh.add(glass);
  dressVehicle(mesh, id);
  const s = SEAT[id];
  if (id === 'pickup' || id === 'truck') {
    ok(!!mesh.userData.steerWheel,
      `${id} traffic/parked gets code steering wheel (Drive68)`);
    const tub = mesh.userData.contactProps as THREE.Mesh[];
    ok(Array.isArray(tub) && tub.length === 2,
      `${id} traffic/parked gets interior tub (Drive68)`);
    const bb = new THREE.Box3().setFromObject(tub[0]);
    ok(Math.abs(bb.max.y - (s.seat[1] + .43)) < .02
      && bb.min.y <= s.seat[1],
      `${id} tub cushion under occupant butt (Drive68)`);
  }
  if (id === 'sedan' || id === 'lorry') {
    ok(Array.isArray(mesh.userData.contactProps),
      `${id} fallback tub dressed pre-load (Drive68)`);
    // GLB swap: rim pivot appears, re-dress must drop the tub
    // even though this instance is never driven.
    mesh.userData.steerRimPivot = new THREE.Group();
    dressVehicle(mesh, id);
    ok(!mesh.userData.contactProps,
      `${id} fallback tub removed after GLB swap, undriven (Drive68)`);
  }
  if (id === 'cycle')
    ok(!!mesh.userData.cycleBar && Array.isArray(mesh.userData.contactProps),
      'cycle traffic/parked gets saddle+swept bar (Drive68)');
  const gm = glass.material as THREE.MeshStandardMaterial;
  ok(gm.opacity === .07 && gm.depthWrite === false,
    `${id} glass cleared on every instance (Drive68)`);
  // Idempotent: second dress adds nothing.
  const kids = mesh.children.length;
  dressVehicle(mesh, id);
  ok(mesh.children.length === kids, `${id} dressVehicle idempotent (Drive68)`);
}

// 3. Sedan crown under the roof outer skin. Crown chain: pelvis
// seat+.09, spine/neck .469 lean-split in thirds (driverReach
// model), head+crown .364 at lean+headPitch (-.3*lean). Roof
// outer at head z (lane11 raycast x=-.43): 1.507@z0, 1.505@z.07.
{
  const s = SEAT.sedan;
  const crown = (seatY: number, lean: number) => {
    let y = seatY + .09;
    for (const [l, f] of [[.108, 1 / 3], [.127, 2 / 3], [.108, 1],
        [.126, 1]] as const) y += l * Math.cos(lean * f);
    return y + .364 * Math.cos(lean * .7);
  };
  const headZ = s.seat[2] + .469 * Math.sin(s.lean * .8)
    + .364 * Math.sin(s.lean * .7);
  const c = crown(s.seat[1], s.lean);
  ok(c < 1.505 && headZ > 0 && headZ < .25,
    `sedan pagdi crown ${c.toFixed(3)} under roof outer 1.505 at head z${headZ.toFixed(2)} (Drive68)`);
  const p = PASSENGER_SEATS.sedan[0];
  ok(crown(p.pos[1], p.lean) < 1.505,
    `sedan passenger crown ${crown(p.pos[1], p.lean).toFixed(3)} under roof (Drive68)`);
  const r = driverReach('sedan');
  ok(r.arm <= .533 - .02,
    `sedan arm margin kept after lean: demand ${r.arm.toFixed(3)} (Drive68)`);
}

// 4. Env sheen caps: treated tyre/rim/seat/paint + fallback.
{
  const cases: [string, string, string, number][] = [
    ['pickup', 'Tires', 'wheel_FL_tire', .25],
    ['sedan', 'tyre', 'FL_tyre', .25],
    ['sedan', 'rim', 'FL_rim', .55],
    ['cycle', 'seat_leather', 'body', .3],
    ['pickup', 'body', 'pickup_body', .55],
    ['auto', 'glass', 'glass', .8],
  ];
  for (const [id, matName, meshName, want] of cases) {
    const mat = new THREE.MeshStandardMaterial({ name: matName });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.name = meshName;
    const root = new THREE.Group(); root.add(mesh);
    treatVehicle(root, id);
    const m = mesh.material as THREE.MeshStandardMaterial;
    ok(m.envMapIntensity === want,
      `${id}/${matName} envMapIntensity ${m.envMapIntensity} == ${want} (Drive68)`);
  }
  for (const id of IDS) {
    const { group } = fallbackVehicle(id);
    let tyreEnv = -1;
    group.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.color.getHexString() === '2e2a26') tyreEnv = m.envMapIntensity;
    });
    ok(tyreEnv === .25, `${id} fallback tyre env cap .25 (Drive68)`);
  }
}

// 5. Wiring guards: main spawns only via spawnVehicleMesh,
// assets fires onLoaded after the GLB swap.
{
  const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  const bare = mainSrc.split('\n').filter((l: string) =>
    /(?<!spawn)vehicleMesh\(/.test(l)
    // Drive87: sole bare call is inside spawnVehicleMesh wrapper
    // (Drive86 added the parkedTier arg to the exempt line).
    && !l.includes('const m = vehicleMesh(id, variant, { parkedTier })'));
  ok(bare.length === 0,
    `no bare vehicleMesh( spawns in main.ts: ${bare.join(' | ')} (Drive68)`);
  ok(mainSrc.includes('m.userData.onLoaded = () => dressVehicle(m, id)'),
    'spawnVehicleMesh re-dresses on GLB load (Drive68)');
  const assetsSrc = readFileSync(new URL('./assets.ts', import.meta.url), 'utf8');
  ok(assetsSrc.includes('g.userData.onLoaded'),
    'vehicleMesh fires onLoaded hook (Drive68)');
}

console.log(`seating Drive68 tests: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
