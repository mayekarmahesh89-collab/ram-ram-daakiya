// Drive96 lane VEH-RENDER-FLEET-B census gate: bus/truck/lorry/
// ptruck/thar/rpickup materials, tyres, ground contact, seats.
// Measured defects pinned here: Mint ORM AO dropped + roughness
// multiplied glossy, thar near-black atlas, ptruck/thar/rpickup
// hollow cabs with no seat geometry at all.
// Run: node --experimental-strip-types src/world/drive96VehB.test.ts
import * as THREE from 'three';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { treatVehicle, paintFix } from './assets.ts';
import { dressVehicle, seatSocket } from './seated.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;

// 1. GLB census: 4 wheels each, wheel bottoms on the ground plane
//    (lorry wheels are parented/quantized: node-name census only).
for (const id of ['bus', 'truck', 'lorry', 'ptruck', 'thar', 'rpickup']) {
  const buf = readFileSync(`public/assets/${id}.glb`);
  const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  const wheels = g.nodes.filter((n: any) => /wheel|tyre/i.test(n.name || '')
    && n.mesh !== undefined);
  ok(wheels.length >= 4, `${id} >=4 wheel meshes (${wheels.length})`);
  if (id !== 'lorry') for (const n of wheels) {
    const pa = g.accessors[g.meshes[n.mesh].primitives[0]
      .attributes.POSITION];
    const bottom = (n.translation?.[1] ?? 0) + pa.min[1];
    ok(Math.abs(bottom) < .012,
      `${id} ${n.name} ground contact bottom=${bottom.toFixed(3)}`);
  }
  const glass = g.materials.some((m: any) => /glass/i.test(m.name || ''));
  // thar is the open tub: no glass prim by design, everything else
  // in this fleet must have a real pane (painted windows = sealed).
  ok(id === 'thar' ? !glass : glass, `${id} glass prim=${glass}`);
}

// 2. Mint ORM treatment: AO restored, spec roughness is truth,
//    tyre roughness .88 (not .88 x ORM-G ~.67), metalness 0.
for (const id of ['bus', 'ptruck', 'thar', 'rpickup']) {
  const orm = new THREE.DataTexture(new Uint8Array([200, 190, 5, 255]), 1, 1);
  orm.name = id === 'bus' ? 'orm' : `tex_${id}_orm`; orm.needsUpdate = true;
  const map = new THREE.DataTexture(new Uint8Array([90, 70, 50, 255]), 1, 1);
  map.needsUpdate = true;
  const src = new THREE.MeshStandardMaterial({ name: 'Material_0' });
  src.map = map; src.roughnessMap = orm; src.metalnessMap = orm;
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), src);
  body.name = 'body';
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), src);
  wheel.name = 'wheel_FL';
  root.add(body, wheel);
  treatVehicle(root, id);
  const bm = body.material as THREE.MeshStandardMaterial;
  const wm = wheel.material as THREE.MeshStandardMaterial;
  ok(bm.aoMap === orm && near(bm.aoMapIntensity, .85),
    `${id} paint AO restored from ORM R`);
  ok(bm.roughnessMap === null && bm.metalnessMap === null,
    `${id} paint roughness/metalness maps dropped (spec truth)`);
  ok(wm.aoMap === orm && wm.roughnessMap === null
    && near(wm.roughness, .88) && wm.metalness === 0
    && near(wm.envMapIntensity, .25),
    `${id} tyre rough .88 metal 0 env .25 AO kept`);
  ok(Math.max(wm.color.r, wm.color.g, wm.color.b) <= 2.5,
    `${id} tyre lift capped by TYRE_MUL (Drive125 compose)`);
}

// 3. Thar atlas lift is paint-only.
ok(JSON.stringify(paintFix('thar', 'body')?.mul) === '[1.55,1.48,1.32]',
  'thar paint lift pinned');
ok(paintFix('bus', 'body') === null
  && paintFix('rpickup', 'body') === null, 'no lift on readable atlases');
ok(JSON.stringify(paintFix('ptruck', 'body')?.mul) === '[1.12,1.02,0.88]',
  'ptruck enamel lift pinned (Drive125 truckpaint)');

// 4. Seat tubs: ptruck/thar/rpickup now dress with cushion top ==
//    seat socket and floor top == foot socket (was: nothing).
for (const id of ['ptruck', 'thar', 'rpickup'] as const) {
  const mesh = new THREE.Group();
  dressVehicle(mesh, id);
  const tub = mesh.userData.contactProps as THREE.Mesh[] | undefined;
  ok(Array.isArray(tub) && tub.length === 2, `${id} seat tub built`);
  if (tub) {
    const s = seatSocket(id);
    const bb = new THREE.Box3();
    for (const m of tub) bb.union(new THREE.Box3().setFromObject(m));
    // cushion top is inside the union; check seat/foot heights are
    // spanned by real geometry, not air.
    ok(bb.min.y <= s.footL[1] && bb.max.y >= s.seat[1],
      `${id} tub spans foot ${s.footL[1]}..seat ${s.seat[1]} `
      + `(got ${bb.min.y.toFixed(2)}..${bb.max.y.toFixed(2)})`);
    ok(bb.min.x <= s.seat[0] && bb.max.x >= -s.seat[0],
      `${id} tub covers driver+passenger x`);
  }
  // Idempotent: second dress adds no second tub.
  const n = mesh.children.length;
  dressVehicle(mesh, id);
  ok(mesh.children.length === n, `${id} dress idempotent`);
}

console.log(`drive96VehB: ${pass} PASS ${fail} FAIL`);
if (fail) process.exit(1);
