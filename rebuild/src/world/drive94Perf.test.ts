// Drive94 lane-perf: pickup lamp majority-parent merge, single
// merged vehicle shadow proxy, truck-paint decal texture sharing.
// Measured numbers: PERF_D94 (tools/perf-vehicles.mjs).
// Run: node --experimental-strip-types src/world/drive94Perf.test.ts
declare const process: any;
import * as THREE from 'three';
import { treatVehicle, buildFarProxy } from './assets.ts';
import { attachTruckPaint } from './truckPaint.ts';
import { PERF_D94, SHADOW_PROXY_LAYER } from './perfCull.ts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
ok(PERF_D94.fleetNearAfter < PERF_D94.fleetNearBefore
  && PERF_D94.fleetShadowAfter < PERF_D94.fleetShadowBefore / 2
  && PERF_D94.decalTexMBAfter < PERF_D94.decalTexMBBefore / 3,
  'PERF_D94 measured cuts pinned');

// 1. Lamp merge: door indicator traverses FIRST (Tacoma order);
// majority parent (body) must win or the merge never fires.
{
  const model = new THREE.Group();
  const hinge = new THREE.Group(); hinge.name = 'door_hinge';
  model.add(hinge);
  const shared = new Map<string, THREE.Material>();
  const lamp = (parent: THREE.Object3D, name: string, mat: string,
      x: number) => {
    // Real GLB: door + body turnsignal share ONE material object.
    if (!shared.has(mat)) shared.set(mat,
      new THREE.MeshStandardMaterial({ name: mat, color: 0x883322 }));
    const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .1, .05),
      shared.get(mat));
    m.name = name; m.position.x = x; parent.add(m); return m;
  };
  lamp(hinge, 'door_driver_indicator', 'turnsignal_lights', -.9);
  lamp(model, 'pickup_brake_lights', 'brake_lights', -.5);
  lamp(model, 'pickup_headlights', 'headlights', .5);
  lamp(model, 'pickup_rear_lights', 'rear_lights', -.4);
  lamp(model, 'pickup_reverse_lights', 'reverse_lights', .4);
  lamp(model, 'pickup_turnsignal_lights', 'turnsignal_lights', .9);
  const lamps = treatVehicle(model, 'pickup', 0);
  let merged = 0, total = 0;
  model.traverse(o => { if ((o as THREE.Mesh).isMesh) {
    total++; if (o.name === 'pickup_lamps-merged') merged++; } });
  ok(merged === 1 && total === 2,
    `body lamps merge to 1 + door stray (merged ${merged}, total ${total})`);
  ok(!!lamps.turnL && !!lamps.turnR && !!lamps.turnDoor
    && !!lamps.brake && !!lamps.head,
    `lamp channels split L/R with door proxy (${Object.keys(lamps)})`);
}

// 2. Shadow proxy: 3 mapped cast groups -> ONE position-only
// shadow mesh on the shadow layer; alpha-test group stays apart.
{
  const model = new THREE.Group();
  const mk = (x: number, alpha: boolean) => {
    const mat = new THREE.MeshStandardMaterial({
      map: new THREE.Texture({ width: 2, height: 2 } as any),
      alphaTest: alpha ? .45 : 0 });
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 2, 8, 8, 8), mat);
    m.position.x = x; m.castShadow = true; model.add(m);
  };
  mk(-2, false); mk(0, false); mk(2, false); mk(4, true);
  const { shadowProxy, proxy } = buildFarProxy(model, [], []);
  ok(shadowProxy.children.length === 2,
    `shadow union + alpha group = 2 (got ${shadowProxy.children.length})`);
  const union = shadowProxy.children.find(c =>
    Object.keys((c as THREE.Mesh).geometry.attributes).join()
      === 'position') as THREE.Mesh;
  ok(!!union && union.castShadow
    && union.layers.mask === (1 << SHADOW_PROXY_LAYER),
    'shadow union position-only on shadow layer');
  ok(proxy.children.length >= 3, 'far proxy groups untouched');
}

// 3. Truck-paint decals: truck+lorry share 2 materials / 2 texture
// uploads; map doubles as bump; UV crop baked in.
{
  const grad = { addColorStop: () => {} };
  const ctxStub = new Proxy({}, {
    get: (_t, k) => k === 'createLinearGradient' ? () => grad : () => {},
    set: () => true,
  });
  (globalThis as any).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }),
  };
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  let decals = 0, uvCropped = true;
  for (const id of ['truck', 'lorry', 'truck']) {
    const root = new THREE.Group();
    attachTruckPaint(root, id);
    root.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.name !== 'truck-paint-decal') return;
      decals++;
      const mat = m.material as THREE.MeshStandardMaterial;
      mats.add(mat);
      if (mat.map) texs.add(mat.map);
      if (mat.bumpMap) texs.add(mat.bumpMap);
      const uv = m.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++)
        if (uv.getY(i) < 0 || uv.getY(i) > 1) uvCropped = false;
    });
  }
  ok(decals === 9 && mats.size === 2 && texs.size === 2,
    `decals share 2 mats/2 uploads (decals ${decals}, mats ${mats.size}, tex ${texs.size})`);
  ok(uvCropped, 'decal UV crop inside [0,1]');
}

console.log(`drive94Perf tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
