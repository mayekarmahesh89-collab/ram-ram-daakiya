// Drive96 VEH-RENDER-FLEET-A gate — authored, NOT run (execution-risk
// blocker, see REPORT.md). Integrator: copy to rebuild/src/world/,
// add to package.json test chain, run:
// node --experimental-strip-types src/world/drive96VehRender.test.ts
import * as THREE from 'three';
import { treatVehicle, glbTexturePlan } from './assets.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
const deadMap = () => new THREE.Texture();
const decodedMap = () => {
  const t = new THREE.DataTexture(new Uint8Array([90, 60, 50, 255]), 1, 1);
  t.needsUpdate = true; return t;
};
const rootWith = (mat: THREE.MeshStandardMaterial, meshName = 'body') => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.name = meshName; root.add(mesh);
  return { root, mesh };
};
const matOf = (mesh: THREE.Mesh) =>
  mesh.material as THREE.MeshStandardMaterial;

// 1. Paint dead-map fallback: scooter/tractor white base + dead map
//    must ship spec fallback, never white/pale-pink.
for (const id of ['scooter', 'tractor', 'sedan']) {
  const mat = new THREE.MeshStandardMaterial({ name: 'body_paint' });
  mat.map = deadMap();
  const { root, mesh } = rootWith(mat, 'body_paint');
  treatVehicle(root, id);
  const m = matOf(mesh);
  ok(m.map === null && m.userData.paintFallback === true,
    `${id} dead-map paint drops map + fallback marker`);
  ok(Math.min(m.color.r, m.color.g, m.color.b) < .35,
    `${id} dead-map paint nowhere near white (${m.color.getHexString()})`);
}
// Decoded paint map kept, no fallback.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'body_paint' });
  mat.map = decodedMap();
  const { root, mesh } = rootWith(mat, 'body_paint');
  treatVehicle(root, 'sedan');
  ok(!!matOf(mesh).map && !matOf(mesh).userData.paintFallback,
    'decoded paint map kept');
}
// 2. Pickup dark/plastic/mirrors: matte/mirror trim, no clearcoat paint.
for (const [name, roughMin, metalMax] of [['dark', .85, 0],
    ['plastic', .85, 0], ['mirrors', .2, .7]] as const) {
  const mat = new THREE.MeshStandardMaterial({ name, roughness: .18 });
  const a = rootWith(mat, 'pickup_' + name);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  b.name = 'door_' + name; a.root.add(b); // meshCount 2 = old paint trap
  treatVehicle(a.root, 'pickup');
  const m = matOf(a.mesh);
  ok(m.roughness >= roughMin && m.metalness <= metalMax
    && !(m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial,
    `${name} trim finish, not paint (rough ${m.roughness} metal ${m.metalness})`);
  ok(m.envMapIntensity <= .55, `${name} env capped (${m.envMapIntensity})`);
}
// 3. Untreated unique material: cloned, env capped, dead-map white gone,
//    cached source untouched.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'grille' });
  mat.map = deadMap(); mat.envMapIntensity = 1;
  const { root, mesh } = rootWith(mat, 'grille_mesh');
  treatVehicle(root, 'pickup');
  const m = matOf(mesh);
  ok(m !== mat && mat.envMapIntensity === 1,
    'untreated material cloned, cache untouched');
  ok(m.envMapIntensity <= .55 && m.map === null
    && Math.min(m.color.r, m.color.g, m.color.b) < .35,
    'untreated env capped + dead-map fallback');
}
// 4. Opaque kinds reset prep alphaTest; glass keeps transparency.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'body' });
  mat.alphaTest = .45; mat.transparent = false; // prep() BLEND state
  const { root, mesh } = rootWith(mat, 'body');
  treatVehicle(root, 'pickup');
  ok(matOf(mesh).alphaTest === 0 && !matOf(mesh).transparent,
    'opaque paint alphaTest reset');
  const g = new THREE.MeshStandardMaterial({ name: 'glass' });
  g.alphaTest = .45; g.transparent = false; g.opacity = .42;
  const r2 = rootWith(g, 'glass_mesh');
  treatVehicle(r2.root, 'sedan');
  ok(matOf(r2.mesh).transparent && matOf(r2.mesh).alphaTest === 0,
    'glass transparency restored');
}
// 5. glbTexturePlan carries sampler wrap (clamp palette vs repeat atlas).
{
  const mk = (wrap: number) => {
    const j = { materials: [{ name: 'm', pbrMetallicRoughness:
        { baseColorTexture: { index: 0 } } }],
      textures: [{ sampler: 0, source: 0 }],
      samplers: [{ wrapS: wrap, wrapT: wrap }],
      images: [{ name: 'i', mimeType: 'image/png', bufferView: 0 }],
      bufferViews: [{ byteOffset: 0, byteLength: 4 }] };
    const jb = new TextEncoder().encode(JSON.stringify(j));
    const pad = (4 - jb.length % 4) % 4;
    const buf = new Uint8Array(20 + jb.length + pad + 8 + 4);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(12, jb.length + pad, true);
    buf.set(jb, 20); buf.fill(0x20, 20 + jb.length, 20 + jb.length + pad);
    return buf;
  };
  ok(glbTexturePlan(mk(33071))[0]?.wrapS === 33071,
    'clamp sampler carried (sedan/bike palette)');
  ok(glbTexturePlan(mk(10497))[0]?.wrapS === 10497,
    'repeat sampler carried (scooter/cycle atlas)');
}
console.log(`drive96 veh-render tests: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
