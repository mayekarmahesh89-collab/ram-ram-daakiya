// Drive80 laneJ TRUCK PAINT gate (Ratin 2026-12-23: "fetch/render
// traditional Indian truck paint/prints realistically"; Drive79/J
// authored the art + hook but never applied/tested it).
// Pins: attach counts/idempotence, panels inside the MEASURED bed
// walls of the shipped truck/lorry GLBs (Drive79 panels floated
// ~0.8 m above the truck bed), lettering reads correctly on BOTH
// sides (no mirror clone), mergeSameMaterial + buildFarProxy do
// not eat the decals, and the vehicleMesh hook order.
// Run: node --experimental-strip-types src/world/drive80TruckPaint.test.ts
import * as THREE from 'three';
// @ts-ignore - tsconfig types:[] has no node types (house pattern)
import { readFileSync } from 'node:fs';
import { attachTruckPaint, TRUCK_PAINT_PANELS,
  truckSideTexture, truckRearTexture } from './truckPaint.ts';
import { mergeSameMaterial, buildFarProxy } from './assets.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};

// Headless canvas stub: truckPaint draws via document.createElement.
const grad = { addColorStop: () => {} };
const ctxStub = new Proxy({}, {
  get: (_t, k) => k === 'createLinearGradient' ? () => grad : () => {},
  set: () => true,
});
(globalThis as any).document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }),
};

const decalsOf = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse(o => {
    if ((o as THREE.Mesh).isMesh && o.name === 'truck-paint-decal')
      out.push(o as THREE.Mesh);
  });
  return out;
};

// 1. Attach: truck/lorry 3, others 0, idempotent.
for (const [id, want] of [['truck', 3], ['lorry', 3], ['sedan', 0],
    ['pickup', 0], ['tractor', 0], ['bike', 0]] as const) {
  const root = new THREE.Group();
  ok(attachTruckPaint(root, id) === want, `attach ${id} -> ${want}`);
  ok(decalsOf(root).length === want, `${id} decal meshes = ${want}`);
  ok(attachTruckPaint(root, id) === 0, `attach ${id} idempotent`);
}

// 2. Panels hug the measured beds (decoded GLB vertices, Drive80):
// truck bed top y<=1.42 rear / 1.28 front, side |x|<=1.052,
// rear z=2.576; lorry bed top y~1.05, side |x|=.798, rear z=1.923,
// rear lamps start |x|~.35.
{
  const t = TRUCK_PAINT_PANELS.truck, l = TRUCK_PAINT_PANELS.lorry;
  ok(t.sideX > 1.052 && t.sideX < 1.09, `truck sideX proud of bed ${t.sideX}`);
  ok(t.sideY + t.sideH / 2 <= 1.32, 'truck side top under bed rail');
  ok(t.sideY - t.sideH / 2 >= 0.5, 'truck side bottom on bed wall');
  ok(t.sideZ + t.sideLen / 2 <= 2.5 && t.sideZ - t.sideLen / 2 >= 0,
    'truck side span over bed, clear of cab');
  ok(t.rearZ > 2.576 && t.rearZ < 2.62, `truck rearZ proud ${t.rearZ}`);
  ok(t.rearY + t.rearH / 2 <= 1.42, 'truck rear top under tailgate top');
  ok(l.sideX > 0.798 && l.sideX < 0.84, `lorry sideX proud ${l.sideX}`);
  ok(l.sideY + l.sideH / 2 <= 1.06, 'lorry side top under bed rail');
  ok(l.rearZ > 1.923 && l.rearZ < 1.96, `lorry rearZ proud ${l.rearZ}`);
  ok(l.rearW / 2 < 0.35, 'lorry rear panel between rear lamps');
  // V-crop keeps art aspect: panel aspect ~= texAspect / repeat.y.
  for (const [id, p] of Object.entries(TRUCK_PAINT_PANELS)) {
    ok(Math.abs(p.sideLen / p.sideH - 2 / p.sideCropY[1]) < 0.12,
      `${id} side aspect unstretched`);
    ok(Math.abs(p.rearW / p.rearH - 1.5 / p.rearCropY[1]) < 0.12,
      `${id} rear aspect unstretched`);
  }
}

// 3. Lettering orientation: plane +u (texture left->right) must run
// toward the viewer's right on every panel, repeat.x never mirrored.
{
  const root = new THREE.Group();
  attachTruckPaint(root, 'truck');
  const viewerRight = [new THREE.Vector3(0, 0, -1),  // +x side
    new THREE.Vector3(0, 0, 1),                      // -x side
    new THREE.Vector3(1, 0, 0)];                     // rear
  decalsOf(root).forEach((m, i) => {
    const uDir = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(m.quaternion);
    const mat = m.material as THREE.MeshStandardMaterial;
    ok(uDir.dot(viewerRight[i]) > 0.99,
      `panel ${i} lettering left-to-right for viewer`);
    ok(mat.map!.repeat.x === 1, `panel ${i} texture not mirrored`);
    ok(!!mat.map && mat.polygonOffset && !m.castShadow,
      `panel ${i} mapped, polygonOffset, no shadow cast`);
  });
  ok(truckSideTexture() === truckSideTexture()
    && truckRearTexture() === truckRearTexture(),
    'side/rear canvas textures cached singletons');
}

// 4. mergeSameMaterial must not eat decals: two mergeable untextured
// prims collapse, the 3 mapped decals survive untouched.
{
  const root = new THREE.Group();
  for (const x of [-0.5, 0.5]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x886644, roughness: 0.5 }));
    b.position.x = x; b.name = 'body-prim'; root.add(b);
  }
  attachTruckPaint(root, 'truck');
  mergeSameMaterial(root);
  ok(decalsOf(root).length === 3, 'decals survive mergeSameMaterial');
  ok(decalsOf(root).every(m =>
    !!(m.material as THREE.MeshStandardMaterial).map),
    'decal maps intact after merge');
  let merged = 0;
  root.traverse(o => { if (o.name.endsWith('-merged')) merged++; });
  ok(merged === 1, `untextured prims still merged (${merged})`);

  // 5. Far proxy: decals are core and survive past the detail
  // tier as mapped proxy meshes (colour block reads far).
  // Drive94 lane-perf: both side panels share one material, so
  // they form ONE mapped proxy group (+ rear = 2, was 3) and
  // upload the 2048x1024 side canvas once, not 4x.
  const { proxy, core } = buildFarProxy(root, [], []);
  ok(decalsOf(root).every(m => core.includes(m)),
    'decals in far-proxy core set');
  const mappedProxy = proxy.children.filter(c =>
    !!((c as THREE.Mesh).material as THREE.MeshStandardMaterial).map);
  ok(mappedProxy.length === 2,
    `mapped far-proxy meshes for decals (${mappedProxy.length})`);
}

// 6. Hook wiring: vehicleMesh attaches after treatVehicle, before
// mergeSameMaterial (decals keep authored enamel + own draws).
{
  const src = readFileSync(new URL('./assets.ts', import.meta.url), 'utf8');
  const vm = src.slice(src.indexOf('export function vehicleMesh'));
  const iTreat = vm.indexOf('treatVehicle(model, id, variant)');
  const iAttach = vm.indexOf('attachTruckPaint(model, id)');
  const iMerge = vm.indexOf('mergeSameMaterial(model)');
  ok(iTreat >= 0 && iAttach > iTreat && iMerge > iAttach,
    'vehicleMesh order treatVehicle -> attachTruckPaint -> merge');
}

console.log(`drive80TruckPaint: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
