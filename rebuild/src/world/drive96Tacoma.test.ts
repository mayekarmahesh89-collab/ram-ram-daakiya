// Drive96 lane-tacoma (Ratin Drive95: Tacoma/tyres not rendered
// properly): plastic/dark/mirrors were clearcoat paint or
// untreated white; glass near-black .55; rim_color pale disc.
// Pins classification + finish on a synthetic Tacoma prim set
// and the shipped pickup.glb census (nodes/tyres/materials).
// Visual/feel UNPROVEN until Ratin Chrome (Gate0 open).
// Run: node --experimental-strip-types src/world/drive96Tacoma.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { treatVehicle, mergeSameMaterial, buildFarProxy }
  from './assets.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

// Synthetic Tacoma prims with shipped base colours.
{
  const model = new THREE.Group();
  const prim = (name: string, matName: string, hex: number,
      rough = .9, metal = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name: matName,
        color: new THREE.Color(hex), roughness: rough,
        metalness: metal }));
    m.name = name; model.add(m); return m;
  };
  const body = prim('pickup_body', 'body', 0x5a1a16, .55, .05);
  const plastic = prim('pickup_plastic', 'plastic', 0x161413, .92);
  const plastic2 = prim('door_driver_trim', 'plastic', 0x161413, .92);
  const dark = prim('pickup_dark', 'dark', 0x000000, 1);
  const dark2 = prim('door_driver_inner', 'dark', 0x000000, 1);
  const mirrors = prim('pickup_mirrors', 'mirrors', 0x9aa0a4, .18, .7);
  const glass = prim('pickup_glass', 'glass', 0x141c20, .28, .1);
  const rim = prim('wheel_FL_rim_color', 'rim_color', 0x8a857c, .62, .35);
  // Shared materials like the GLB (2 meshes each) — the old
  // shared-atlas fallback painted plastic/dark.
  plastic2.material = plastic.material;
  dark2.material = dark.material;
  treatVehicle(model, 'pickup', 0);
  const mat = (m: THREE.Mesh) =>
    m.material as THREE.MeshStandardMaterial;
  ok('plastic is matte trim, not clearcoat paint',
    mat(plastic).userData.treatment === 'trim'
    && mat(plastic).roughness >= .9 && mat(plastic).metalness === 0
    && mat(plastic).envMapIntensity <= .3
    && !(mat(plastic) as THREE.MeshPhysicalMaterial).clearcoat,
    `${mat(plastic).userData.treatment} r${mat(plastic).roughness}`);
  ok('dark lifted off pure black, matte',
    mat(dark).userData.treatment === 'trim'
    && Math.min(mat(dark).color.r, mat(dark).color.g,
      mat(dark).color.b) > 0
    && Math.max(mat(dark).color.r, mat(dark).color.g,
      mat(dark).color.b) < .05
    && mat(dark).roughness >= .9);
  ok('mirrors treated, env capped, not white slab',
    mat(mirrors).userData.treatment === 'trim'
    && mat(mirrors).envMapIntensity <= .35
    && Math.max(mat(mirrors).color.r, mat(mirrors).color.g,
      mat(mirrors).color.b) < .25);
  ok('glass dusty blue-grey at .42, env .4, rough .16',
    mat(glass).opacity === .42
    && mat(glass).envMapIntensity === .4
    && mat(glass).roughness === .16
    && mat(glass).color.b > mat(glass).color.r
    && mat(glass).color.r > .01);
  ok('rim_color darkened under .17 linear, dusty finish',
    Math.max(mat(rim).color.r, mat(rim).color.g,
      mat(rim).color.b) < .17
    && mat(rim).roughness >= .5 && mat(rim).metalness <= .35,
    mat(rim).color.toArray().map(x => x.toFixed(3)).join(','));
  ok('body still paint', mat(body).userData.treatment === 'paint');
  // Merge keeps matte soup separate from gloss paint.
  mergeSameMaterial(model);
  const names: string[] = [];
  model.traverse(o => { if ((o as THREE.Mesh).isMesh) names.push(o.name); });
  ok('merge does not fold plastic/dark into body soup',
    names.some(n => n.includes('plastic') || n.includes('dark'))
    || names.filter(n => n.endsWith('-merged')).length >= 2,
    names.join(' '));
}

// Shipped GLB census: geometry/material facts the fix rests on.
{
  const buf = readFileSync(new URL(
    '../../public/assets/pickup.glb', import.meta.url));
  const jlen = buf.readUInt32LE(12);
  const g = JSON.parse(buf.subarray(20, 20 + jlen).toString());
  const mats = Object.fromEntries(g.materials.map(
    (m: any) => [m.name, m]));
  ok('all 15 materials doubleSided',
    g.materials.every((m: any) => m.doubleSided === true));
  ok('only texture is Tires, white base (darkness in map)',
    g.textures.length === 1
    && mats.Tires.pbrMetallicRoughness.baseColorTexture
    && !mats.Tires.pbrMetallicRoughness.baseColorFactor);
  ok('dark base pure black, plastic near-black',
    mats.dark.pbrMetallicRoughness.baseColorFactor[0] === 0
    && mats.plastic.pbrMetallicRoughness.baseColorFactor[0] < .02);
  const wheels = g.nodes.filter((n: any) =>
    /^wheel_(FL|FR|RL|RR)$/.test(n.name));
  ok('4 wheel pivot nodes at axle height .361',
    wheels.length === 4
    && wheels.every((n: any) => Math.abs(n.translation[1] - .361) < .002),
    wheels.map((n: any) => n.name).join(','));
  const tyreNodes = g.nodes.filter((n: any) => /_tire$/.test(n.name));
  let minY = 9, maxY = -9;
  for (const n of tyreNodes) {
    const pr = g.meshes[n.mesh].primitives[0];
    const acc = g.accessors[pr.attributes.POSITION];
    // Geometry is centred on the wheel pivot; world = local + .361.
    minY = Math.min(minY, acc.min[1] + .361);
    maxY = Math.max(maxY, acc.max[1] + .361);
  }
  ok('tyres grounded (minY ~0) and .72m tall',
    tyreNodes.length === 4 && Math.abs(minY) < .01
    && Math.abs((maxY - minY) - .727) < .01,
    `${minY.toFixed(3)}..${maxY.toFixed(3)}`);
  ok('no seat/interior/steering mesh in GLB (code tub/torus)',
    !g.nodes.some((n: any) => /seat|interior|steering/i.test(n.name)));
  ok('buildFarProxy exported for proxy census',
    typeof buildFarProxy === 'function');
}
console.log(fail ? `drive96Tacoma: ${fail} FAIL` : 'drive96Tacoma: PASS');
process.exit(fail ? 1 : 0);
