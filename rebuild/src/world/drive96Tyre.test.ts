// Drive96 TYRE-MATERIAL-LAW gate (Ratin: "tyres not rendered
// properly, all vehicles"). Census basis: lane-tyre REPORT.md —
// all 15 fleet GLBs, wheel-UV texel medians, runtime classify /
// merge / far-proxy / shadow paths. Synthetic prims mirror the
// shipped GLB structures exactly (names, hierarchy, alpha modes,
// doubleSided, maps) so the law is pinned without a browser.
// Run: node --experimental-strip-types src/world/drive96Tyre.test.ts
import * as THREE from 'three';
import { treatVehicle, mergeSameMaterial, buildFarProxy,
  TYRE_MUL } from './assets.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;
const decoded = () => { const t = new THREE.DataTexture(
  new Uint8Array([40, 40, 40, 255]), 1, 1); t.needsUpdate = true;
  return t; };
const dead = () => new THREE.Texture();
const M = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;
const box = (name: string, mat: THREE.Material,
    sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(
  new THREE.BoxGeometry(sx, sy, sz), mat); m.name = name; return m; };

// 1. Fleet table complete + albedo normalisation arithmetic.
//    Census eff. linear albedo = base x texel(median, linearised)
//    x COLOR_0 mean; x TYRE_MUL x warm lum (.93) must land in the
//    dusty-rubber band .018-.040 for every measured gaadi.
{
  const ids = ['pickup','cycle','tractor','scooter','auto','truck',
    'sedan','lorry','bike','bus','ptruck','rpickup','thar',
    'willys','ttruck'];
  ok(ids.every(id => TYRE_MUL[id] >= .45 && TYRE_MUL[id] <= 2.5),
    'TYRE_MUL covers fleet15 within [.45,2.5]');
  const lin = (srgb: number) => { const c = srgb / 255;
    return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
  // [id, measured eff. albedo before law] from census medians:
  const measured: [string, number][] = [
    ['pickup', lin(24)], ['tractor', lin(58)], ['scooter', lin(53)],
    ['truck', lin(77)], ['sedan', .027 * .87], ['lorry', .027 * .86],
    ['bike', .027 * .87], ['bus', lin(41)], ['ptruck', lin(48)],
    ['rpickup', lin(54)], ['thar', lin(28)],
    ['willys', lin(54)], ['ttruck', .80 * lin(29)],
  ];
  for (const [id, eff] of measured) {
    const out = eff * TYRE_MUL[id] * .93;
    ok(out >= .016 && out <= .042,
      `${id} tyre albedo ${eff.toFixed(4)} -> ${out.toFixed(4)} in dusty band`);
  }
}

// 2. Mint single-atlas (bus/ptruck/rpickup/thar): Material_0
//    doubleSided=false + MR + normal maps, white base, wheel node
//    names. Tyre clone: DoubleSide, opaque, MR dropped, normal .6,
//    dielectric rough .88 env .25; body clone stays paint.
for (const id of ['bus', 'ptruck', 'rpickup', 'thar']) {
  const atlas = new THREE.MeshStandardMaterial({ name: 'Material_0' });
  atlas.map = decoded(); atlas.metalnessMap = decoded();
  atlas.roughnessMap = decoded(); atlas.normalMap = decoded();
  atlas.metalness = 1; atlas.roughness = 1; // glTF defaults (absent factors)
  atlas.side = THREE.FrontSide; // doubleSided absent in GLB
  const root = new THREE.Group();
  const body = box('body', atlas), wheel = box('wheel_FL', atlas);
  root.add(body, wheel);
  treatVehicle(root, id);
  const w = M(wheel), b = M(body);
  ok(w !== b && w.userData.treatment === 'tyre'
    && b.userData.treatment === 'paint',
    `${id} atlas cloned tyre vs paint`);
  ok(w.side === THREE.DoubleSide && !w.transparent
    && w.alphaTest === 0 && w.opacity === 1 && w.depthWrite,
    `${id} tyre solid opaque DoubleSide (was culled inner sidewall)`);
  ok(w.metalness === 0 && near(w.roughness, .88)
    && w.metalnessMap === null && w.roughnessMap === null
    && !!w.normalMap && near(w.normalScale.x, .6)
    && near(w.envMapIntensity, .25),
    `${id} tyre finish law (MR dropped, normal .6, env .25)`);
  ok(near(w.color.r, TYRE_MUL[id] * .96),
    `${id} tyre multiplier ${TYRE_MUL[id]} applied`);
}

// 3. Cycle ancestor law: multi-prim children ship as mesh_2 /
//    mesh_2_1 under wheel_F_mesh, both 'iron'. Full-diameter prim
//    = tyre (fallback rubber, no map), smaller = rim/spokes metal.
{
  const iron = new THREE.MeshStandardMaterial({ name: 'iron' });
  iron.color.setRGB(.16, .17, .19); iron.metalness = .2;
  const root = new THREE.Group();
  const grp = new THREE.Group(); grp.name = 'wheel_F_mesh';
  const tyre = box('mesh_2', iron, .12, .60, .60);
  const spokes = box('mesh_2_1', iron, .04, .50, .50);
  grp.add(tyre, spokes); root.add(grp);
  treatVehicle(root, 'cycle');
  ok(M(tyre).userData.treatment === 'tyre'
    && M(tyre).userData.tyreFallback === true
    && Math.max(M(tyre).color.r, M(tyre).color.g,
      M(tyre).color.b) < .1 && M(tyre).metalness === 0,
    'cycle tyre prim (mesh_2) is rubber, not metallic iron trim');
  ok(M(spokes).userData.treatment === 'rim'
    && near(M(spokes).metalness, .45) && near(M(spokes).roughness, .70),
    'cycle spoke prim (mesh_2_1, .83x diameter) is rim metal');
}

// 4. Willys whiln/wheelo + spare under body: named identity wins,
//    spare never clearcoat paint.
{
  const whiln = new THREE.MeshStandardMaterial({ name: 'whiln' });
  whiln.map = decoded();
  const wheelo = new THREE.MeshStandardMaterial({ name: 'wheelo' });
  wheelo.map = decoded();
  const root = new THREE.Group();
  const wheel = new THREE.Group(); wheel.name = 'wheel_FL';
  const rim = box('wheel_FL', whiln), tyre = box('wheel_FL_1', wheelo);
  wheel.add(rim, tyre);
  const body = new THREE.Group(); body.name = 'body';
  const spareRim = box('body_1', whiln), spareTyre = box('body_2', wheelo);
  body.add(spareRim, spareTyre);
  root.add(wheel, body);
  treatVehicle(root, 'willys');
  ok(M(rim).userData.treatment === 'rim'
    && M(tyre).userData.treatment === 'tyre',
    'willys whiln=rim wheelo=tyre');
  ok(M(spareTyre).userData.treatment === 'tyre'
    && M(spareRim).userData.treatment === 'rim',
    'willys spare wheel under body keeps tyre/rim law, not paint');
}

// 5. Alpha law: auto BLEND (prep: alphaTest .45) and truck MASK
//    (alphaTest .5) atlases must not hole the tyre.
for (const [id, at] of [['auto', .45], ['truck', .5]] as const) {
  const atlas = new THREE.MeshStandardMaterial(
    { name: id === 'auto' ? 'Autorickshaw' : 'truck_rusty' });
  atlas.map = decoded(); atlas.alphaTest = at;
  const root = new THREE.Group();
  const wheel = box('wheel_RL', atlas); root.add(wheel);
  treatVehicle(root, id);
  const w = M(wheel);
  ok(w.userData.treatment === 'tyre' && w.alphaTest === 0
    && !w.transparent && w.opacity === 1 && w.depthWrite
    && w.side === THREE.DoubleSide,
    `${id} tyre alpha law (was alphaTest ${at})`);
}

// 6. Never-paint bypass closed: atlas name containing 'mirror'
//    on a wheel prim still takes rubber law.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'mirror_atlas' });
  mat.map = decoded();
  const root = new THREE.Group();
  const wheel = box('wheel_FL', mat); root.add(wheel);
  treatVehicle(root, 'scooter');
  ok(M(wheel).userData.treatment === 'tyre',
    'wheel prim never bypasses tyre law via never-paint name');
}

// 7. Dead map, every gaadi: fallback rubber, never white.
for (const id of Object.keys(TYRE_MUL)) {
  const mat = new THREE.MeshStandardMaterial({ name: 'Tires' });
  mat.map = dead();
  const root = new THREE.Group();
  const wheel = box('wheel_FL', mat); root.add(wheel);
  treatVehicle(root, id);
  const w = M(wheel);
  ok(w.map === null && w.userData.tyreFallback === true
    && Math.min(w.color.r, w.color.g, w.color.b) < .1
    && w.side === THREE.DoubleSide && w.alphaTest === 0,
    `${id} dead-map tyre fallback rubber solid`);
}

// 8. Merge law: unmapped tyre merged with FrontSide matte trim
//    keeps DoubleSide/opaque/dielectric/env-min.
{
  const tyreMat = new THREE.MeshStandardMaterial({ name: 'tyre' });
  tyreMat.color.setRGB(.03, .03, .03); tyreMat.roughness = .88;
  tyreMat.envMapIntensity = .25;
  tyreMat.userData.treatment = 'tyre';
  const trimMat = new THREE.MeshStandardMaterial({ name: 'plastic' });
  trimMat.color.setRGB(.02, .02, .02); trimMat.roughness = .92;
  trimMat.envMapIntensity = .55; trimMat.side = THREE.FrontSide;
  const root = new THREE.Group();
  root.add(box('wheel_FL_tyre', tyreMat), box('plastic', trimMat));
  mergeSameMaterial(root);
  const merged = root.children[0] as THREE.Mesh;
  const m = M(merged);
  ok(root.children.length === 1 && m.side === THREE.DoubleSide
    && m.alphaTest === 0 && !m.transparent && m.metalness === 0
    && near(m.envMapIntensity, .25),
    'merged tyre soup keeps rubber law');
}

// 9. Far proxy + shadow law: tyre group DoubleSide opaque at
//    distance; shadow proxy DoubleSide (contact leak closed).
{
  const atlas = new THREE.MeshStandardMaterial({ name: 'Material_0' });
  atlas.map = decoded(); atlas.side = THREE.FrontSide;
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16), atlas); body.name = 'body';
  body.scale.set(1, .5, 2);
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(.5, .5, .25, 24), atlas);
  wheel.name = 'wheel_FL';
  wheel.position.set(1, .5, 1.5);
  body.castShadow = wheel.castShadow = true; // prep() state
  root.add(body, wheel);
  treatVehicle(root, 'bus');
  const { proxy, shadowProxy } = buildFarProxy(root, [], []);
  const proxyMats = proxy.children.map(
    c => (c as THREE.Mesh).material as THREE.MeshStandardMaterial);
  ok(proxyMats.some(m => m.userData.treatment === 'tyre'
      && m.side === THREE.DoubleSide && m.alphaTest === 0
      && m.metalness === 0),
    'far-proxy tyre group keeps rubber law');
  const shadowMats = shadowProxy.children.map(
    c => (c as THREE.Mesh).material as THREE.Material);
  ok(shadowMats.length > 0
    && shadowMats.every(m => m.side === THREE.DoubleSide),
    'shadow proxy DoubleSide (no hollow-tyre contact leak)');
}

console.log(`drive96Tyre: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
