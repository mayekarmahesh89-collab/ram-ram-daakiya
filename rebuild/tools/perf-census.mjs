#!/usr/bin/env node
// perf-census.mjs — Drive68 lane14: Node draw/tris census of
// buildWorld (world only; hero/vehicles/NPCs/animals/FX live in
// main.ts and enter the frame budget as a labelled residual).
// Main+shadow submission modelled as the renderer does it:
// visible chain, bounding-sphere frustum test per pass (shadow
// casters only), instanced pools at their compacted count, after
// updateHouseLod/updateHouseInstances/updateWorldInstances at
// each pose (spawn198 + spawn cardinals + 9 districts x 4
// headings, cam 5 m behind hero h2.5 look+4 m, fov58 16:9, sun
// snapped to hero). GLB buildings are placeholders here (loads
// fail async in Node) — house prims enter via the residual.
// Usage: node tools/perf-census.mjs [out.json]
// Law: world + residual <= 150 draws / 350k tris (perfCull.ts
// WORLD_CENSUS_D68L14 records the Drive68 numbers).
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
import * as THREE from 'three';
import { buildWorld, updateHouseLod, updateHouseInstances,
  updateWorldInstances, snapSunToTexel } from './src/world/testLoop.ts';
const scene = new THREE.Scene();
const { sun } = buildWorld(scene, { shadowMapSize: 1024 });
scene.updateMatrixWorld(true);

function triCount(o) {
  const g = o.geometry; if (!g) return 0;
  const base = g.index ? g.index.count / 3
    : (g.attributes.position ? g.attributes.position.count / 3 : 0);
  return base * (o.isInstancedMesh ? o.count : 1);
}
function drawCount(o) {
  const g = o.geometry; if (!g) return 0;
  const groups = g.groups && g.groups.length ? g.groups.length : 1;
  return Array.isArray(o.material) ? Math.min(groups, o.material.length) : 1;
}
function census(cam, shadowCam) {
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const sFrustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse));
  let main = { draws: 0, tris: 0 }, shadow = { draws: 0, tris: 0 };
  const rows = []; const srows = []; const noCull = [];
  const walk = (o, parentVisible) => {
    const vis = parentVisible && o.visible !== false;
    if (vis && (o.isMesh || o.isLine || o.isPoints || o.isSprite)) {
      const tris = triCount(o), draws = drawCount(o);
      // Drive87: shadow proxies live on layer 1; main camera is
      // layer 0 and never draws them, shadow camera has 0+1.
      let inMain = o.layers.test(cam.layers);
      if (inMain && o.frustumCulled !== false && o.geometry) {
        const sph = (o.boundingSphere ?? (o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere))).clone().applyMatrix4(o.matrixWorld);
        inMain = frustum.intersectsSphere(sph);
      }
      const bb = o.geometry ? (o.geometry.boundingBox || o.geometry.computeBoundingBox(), o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)) : null;
      const aabbMain = bb ? frustum.intersectsBox(bb) : true;
      const aabbShadow = bb ? sFrustum.intersectsBox(bb) : true;
      if (inMain) { main.draws += draws; main.tris += tris;
        rows.push({ name: o.name || o.geometry?.type || o.type, draws, tris: Math.round(tris), noCull: o.frustumCulled===false, aabbMain, cast: !!o.castShadow, aabbShadow,
          inst: o.isInstancedMesh ? o.count : undefined }); }
      if (o.castShadow && o.layers.test(shadowCam.layers)) {
        let inShadow = true;
        if (o.frustumCulled !== false && o.geometry) {
          const sph = (o.boundingSphere ?? (o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere))).clone().applyMatrix4(o.matrixWorld);
          inShadow = sFrustum.intersectsSphere(sph);
        }
        if (inShadow) { shadow.draws += draws; shadow.tris += tris; srows.push({name:o.name||o.type,draws,tris:Math.round(tris),inst:o.isInstancedMesh?o.count:undefined}); }
      }
    }
    for (const c of o.children || []) walk(c, vis);
  };
  walk(scene, true);
  rows.sort((a,b)=>b.tris-a.tris); srows.sort((a,b)=>b.tris-a.tris);
  return { main, shadow, total: { draws: main.draws + shadow.draws,
    tris: Math.round(main.tris + shadow.tris) }, top: rows.slice(0,40), shadowTop: srows.slice(0,25) };
}
// resident totals (no culling)
let resident = { draws: 0, tris: 0, meshes: 0 };
scene.traverse(o => { if (o.isMesh) { resident.meshes++;
  resident.draws += drawCount(o); resident.tris += triCount(o); } });
resident.tris = Math.round(resident.tris);
const residentRows = [];
scene.traverse(o => { if (o.isMesh) residentRows.push({ name: o.name || o.type,
  tris: Math.round(triCount(o)), inst: !!o.isInstancedMesh,
  noCull: o.frustumCulled === false, cast: !!o.castShadow }); });
residentRows.sort((a,b)=>b.tris-a.tris);

const DISTRICTS = [
  ['spawn198', -16.2, 54, 198], ['spawn-h0', -16.2, 54, 0],
  ['spawn-h90', -16.2, 54, 90], ['spawn-h180', -16.2, 54, 180],
  ['spawn-h270', -16.2, 54, 270],
  ['dakghar', -18, 50], ['chaupal-haveli', -2, 42], ['ford', -40, -2.9],
  ['culvert', 2, 0], ['bridge-e', 95, 0], ['field-inner', -38, -22],
  ['field-far-e', 126, -6], ['track-n', -18, 57], ['spawn-road-s', 0, 65],
];

const out = { resident, residentRows, poses: [] };
for (const [name, x, z, fixedDeg] of DISTRICTS) {
  const degs = fixedDeg !== undefined ? [fixedDeg] : [0, 90, 180, 270];
  for (const deg of degs) {
    const h = deg * Math.PI / 180;
    const fx = Math.sin(h), fz = Math.cos(h);
    const cam = new THREE.PerspectiveCamera(58, 16 / 9, .1, 450);
    cam.position.set(x - fx * 5, 2.5, z - fz * 5);
    cam.lookAt(x + fx * 4, 1.6, z + fz * 4);
    cam.updateMatrixWorld(true);
    snapSunToTexel(sun, x, z);
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.camera.updateMatrixWorld();
    // two passes: compaction hysteresis settles like steady state
    for (let i = 0; i < 2; i++) {
      updateHouseLod(cam.position.x, cam.position.z);
      updateHouseInstances(cam, sun);
      updateWorldInstances(cam, sun);
      scene.updateMatrixWorld(true);
    }
    const c = census(cam, sun.shadow.camera);

    out.poses.push({ pose: name + (fixedDeg !== undefined ? '' : '-h' + deg),
      x, z, deg, ...c });
  }
}
console.log(JSON.stringify(out));
`;
const dir = mkdtempSync(join(tmpdir(), 'perf-census-'));
const outfile = join(dir, 'bundle.mjs');
await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'warning' });
const grad = { addColorStop() {} };
const ctx2d = new Proxy({}, { get: (t, k) => {
  if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
  if (k === 'measureText') return () => ({ width: 10 });
  if (k === 'getImageData') return (x, y, w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  if (k === 'createImageData') return (w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  return typeof k === 'string' ? () => {} : undefined;
}, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {},
  getContext: () => ctx2d, addEventListener() {} }), body: { append() {} } };
globalThis.window = globalThis;
globalThis.location = { search: '' };
let captured = '';
const origLog = console.log;
console.log = (...a) => { captured += a.join(' ') + '\n'; };
try { await import(pathToFileURL(outfile).href); }
finally { console.log = origLog; }
const data = JSON.parse(captured.trim().split('\n').at(-1));
console.log('RESIDENT', JSON.stringify(data.resident));
for (const p of data.poses)
  console.log(p.pose.padEnd(22), 'total', p.total.draws, 'draws', p.total.tris,
    'tris | main', p.main.draws, Math.round(p.main.tris),
    '| shadow', p.shadow.draws, Math.round(p.shadow.tris));
const worst = [...data.poses].sort((a, b) => b.total.tris - a.total.tris)[0];
const worstD = [...data.poses].sort((a, b) => b.total.draws - a.total.draws)[0];
console.log('WORST-TRIS', worst.pose, worst.total);
console.log('WORST-DRAWS', worstD.pose, worstD.total);
for (const p of [data.poses[0], worst]) {
  console.log('TOP', p.pose);
  for (const r of p.top) console.log('  ', String(r.tris).padStart(8), r.draws, r.name, r.inst ?? '');
}
if (process.argv[2]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(process.argv[2], JSON.stringify(data, null, 1));
}
process.exit(0);
