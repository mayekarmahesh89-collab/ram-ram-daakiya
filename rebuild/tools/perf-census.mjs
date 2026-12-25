#!/usr/bin/env node
// perf-census.mjs
// Default (ship gate): Node draw/tris census of buildWorld. Writes
// poses[].total.{draws,tris}. Law: world + residual <= 150 draws /
// 350k tris. Hero/vehicles/NPCs/GLB houses are not in those numbers.
//
// --live: serve dist/, headless Chromium, sample window.__state at
// six poses plus shadows-off and ?pr=0.5&gov=0. Prints draws/tris/
// vramMB/pixelRatio/fps and pass/fail. fps is SwiftShader (or
// whatever the GL string says) — not an iGPU result.
//
// Usage:
//   node tools/perf-census.mjs [out.json]
//   node tools/perf-census.mjs --live
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

if (process.argv.includes('--live')) {
  process.exit(await runLive());
}

const entry = `
import * as THREE from 'three';
import { buildWorld, updateHouseLod, updateHouseInstances,
  updateWorldInstances } from './src/world/testLoop.ts';
import { parseRenderFlags, qualityLadder, applyShadowRig,
  snapShadowTexel } from './src/world/renderGov.ts';
const scene = new THREE.Scene();
const q0 = qualityLadder(parseRenderFlags(new URLSearchParams()))[0];
const { sun } = buildWorld(scene, { shadowMapSize: q0.map });
applyShadowRig(sun, { shadowMap: { enabled: true, type: 0, needsUpdate: false } }, q0, true);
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

const out = { resident, residentRows, shadow: { type: 'pcf', half: q0.half, map: q0.map }, poses: [] };
for (const [name, x, z, fixedDeg] of DISTRICTS) {
  const degs = fixedDeg !== undefined ? [fixedDeg] : [0, 90, 180, 270];
  for (const deg of degs) {
    const h = deg * Math.PI / 180;
    const fx = Math.sin(h), fz = Math.cos(h);
    const cam = new THREE.PerspectiveCamera(58, 16 / 9, .1, 450);
    cam.position.set(x - fx * 5, 2.5, z - fz * 5);
    cam.lookAt(x + fx * 4, 1.6, z + fz * 4);
    cam.updateMatrixWorld(true);
    snapShadowTexel(sun, x, z);
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.camera.updateMatrixWorld();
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
await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' },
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
console.log('SHADOW', JSON.stringify(data.shadow));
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
const jsonArg = process.argv.slice(2).find(a => a.endsWith('.json'));
if (jsonArg) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(jsonArg, JSON.stringify(data, null, 1));
}
process.exit(0);

async function runLive() {
  const dist = join(root, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('dist/index.html missing — npm run build first');
    return 1;
  }
  const { server, port } = await serveDist(dist);
  const base = `http://127.0.0.1:${port}/`;
  console.log('LIVE serving', dist, 'at', base);
  console.log('NOTE fps is headless Chromium. SwiftShader/llvmpipe fps is a software-raster fact, not an iGPU or discrete-GPU result. draws/tris/vramMB/pixelRatio transfer to a GPU; frame time does not.');
  const py = `
import json, sys
from playwright.sync_api import sync_playwright
base = sys.argv[1]
POSES = [
  ("spawn-h198", -16.2, 54, 198 * 3.141592653589793 / 180),
  ("spawn-h180", -16.2, 54, 3.141592653589793),
  ("bridge-east", 95.0, 0.0, 0.0),
  ("sarson", -38.0, -22.0, 0.0),
  ("dakghar-npcs", -16.0, 52.0, 3.141592653589793),
  ("vehicles-30m", -16.0, 50.0, 1.5707963267948966),
]
READ = """() => {
  const s = window.__state;
  if (!s) return null;
  const fleet = [...(s.fleet && s.fleet.parked || []), ...(s.fleet && s.fleet.traffic || [])];
  const veh = fleet.filter(p => Math.hypot(p.x - s.x, p.z - s.z) < 30).length;
  const npcs = (s.npcs || []).filter(n => Math.hypot(n.x - s.x, n.z - s.z) < 20).length;
  let gl = '';
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    if (g) {
      const ext = g.getExtension('WEBGL_debug_renderer_info');
      gl = ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : String(g.getParameter(g.RENDERER));
    }
  } catch (e) { gl = String(e); }
  return {
    draws: s.draws, tris: s.tris, vramMB: s.vramMB, pixelRatio: s.pixelRatio,
    fps: s.fps, x: s.x, z: s.z, shadowMapSize: s.shadowMapSize,
    shadowType: s.shadowType, shadowHalf: s.shadowHalf, aa: s.aa,
    gov: s.gov, veh30: veh, npc20: npcs, surface: s.surface, gl
  };
}"""
def settle(page, n=5):
    page.evaluate("""(n) => new Promise(res => {
      let i = 0;
      const step = () => { if (++i >= n) res(i); else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    })""", n)
def boot(page, url):
    page.goto(url, wait_until='domcontentloaded', timeout=120000)
    page.wait_for_function("() => window.__state && typeof window.__state.draws === 'number' && window.__stage", timeout=180000)
    settle(page, 4)
def teleport(page, x, z, h):
    page.evaluate("([x,z,h]) => window.__stage.teleport(x, z, h)", [x, z, h])
    settle(page, 5)
rows = []
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=[
      '--use-angle=swiftshader', '--use-gl=angle', '--enable-webgl',
      '--ignore-gpu-blocklist', '--disable-gpu-sandbox'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    def load(qs):
        boot(page, base + '?' + qs)
    load('debug=1&proof=1&gov=0')
    cluster = page.evaluate("""() => {
      const s = window.__state;
      const pts = [...(s.fleet && s.fleet.parked || []), ...(s.fleet && s.fleet.traffic || [])];
      let best = null;
      for (const a of pts) {
        const n = pts.filter(p => Math.hypot(p.x - a.x, p.z - a.z) < 28).length;
        if (!best || n > best.n) best = { x: a.x, z: a.z + 4, n };
      }
      return best;
    }""")
    for name, x, z, h in POSES:
        if name == 'vehicles-30m' and cluster and cluster['n'] >= 3:
            x, z = cluster['x'], cluster['z']
        teleport(page, x, z, h)
        st = page.evaluate(READ)
        st['pose'] = name
        st['asked'] = [round(x, 2), round(z, 2)]
        rows.append(st)
    load('debug=1&proof=1&gov=0&shadow=0')
    teleport(page, -16.2, 54, 198 * 3.141592653589793 / 180)
    st = page.evaluate(READ)
    st['pose'] = 'ab-shadows-off'
    rows.append(st)
    load('debug=1&proof=1&pr=0.5&gov=0')
    teleport(page, -16.2, 54, 198 * 3.141592653589793 / 180)
    st = page.evaluate(READ)
    st['pose'] = 'ab-pr0.5-gov0'
    rows.append(st)
    browser.close()
print(json.dumps({'rows': rows, 'errors': errors[:8]}))
`;
  const child = spawn('python', ['-c', py, base], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { err += d; });
  const code = await new Promise(resolve => child.on('close', resolve));
  server.close();
  if (code !== 0) {
    console.error('playwright exit', code);
    console.error(err.slice(-4000));
    console.error(out.slice(-2000));
    return code || 1;
  }
  let parsed;
  try { parsed = JSON.parse(out.trim().split('\n').at(-1)); }
  catch (e) {
    console.error('census json parse failed', e.message);
    console.error(out.slice(-2000));
    console.error(err.slice(-2000));
    return 1;
  }
  const BUDGET = { draws: 130, tris: 300000, vram: 96, pr: 1 };
  let failed = 0;
  const gl = parsed.rows.find(r => r && r.gl)?.gl || '';
  const swift = /swiftshader|llvmpipe|softpipe/i.test(gl);
  console.log('GL', gl || '(unknown)');
  console.log(swift
    ? 'fps IS SwiftShader/llvmpipe — not a hardware result. Do not estimate iGPU fps from it.'
    : 'fps may be hardware (' + gl + '). Still not an iGPU budget measurement. draws/tris/vram/pr are the transferable numbers.');
  console.log('pose'.padEnd(18), 'draws', 'tris', 'vram', 'pr', 'fps', 'shadow', 'half', 'aa', 'gov', 'veh30', 'npc20', 'verdict');
  for (const r of parsed.rows) {
    const fails = [];
    if (typeof r.draws !== 'number') fails.push('no-state');
    else {
      if (r.draws > BUDGET.draws) fails.push('draws>' + BUDGET.draws);
      if (r.tris > BUDGET.tris) fails.push('tris>' + BUDGET.tris);
      if (r.vramMB > BUDGET.vram) fails.push('vram>' + BUDGET.vram);
      if (r.pixelRatio > BUDGET.pr + 0.001) fails.push('pr>' + BUDGET.pr);
      if (r.aa) fails.push('msaa-on');
      if (r.pose === 'ab-shadows-off') {
        if (r.shadowType !== 'off') fails.push('shadow-not-off');
      } else if (r.shadowType !== 'pcf' || r.shadowMapSize !== 1024) {
        fails.push('shadow-not-1024-pcf');
      }
      if (r.pose === 'ab-pr0.5-gov0' && !(r.pixelRatio <= 0.51 && r.pixelRatio >= 0.49))
        fails.push('pr-not-0.5');
      if (r.gov && r.gov.on !== false) fails.push('gov-not-frozen');
    }
    const law = r.draws <= 150 && r.tris <= 350000 ? 'law150ok' : 'law150fail';
    const verdict = fails.length ? 'FAIL ' + fails.join(',') : 'PASS';
    if (fails.length) failed++;
    console.log(
      String(r.pose).padEnd(18),
      String(r.draws).padStart(5),
      String(r.tris).padStart(7),
      String(r.vramMB).padStart(6),
      String(r.pixelRatio).padStart(5),
      String(r.fps).padStart(4),
      String(r.shadowType) + '/' + r.shadowMapSize,
      String(r.shadowHalf),
      String(r.aa),
      r.gov ? r.gov.level + ':' + r.gov.step : '-',
      String(r.veh30),
      String(r.npc20),
      verdict,
      law,
      'at', JSON.stringify(r.asked || [r.x, r.z]),
      'surface', r.surface ?? '');
  }
  if (parsed.errors?.length) console.log('PAGEERRORS', parsed.errors.join(' | '));
  console.log(failed ? `LIVE FAIL ${failed}/${parsed.rows.length}` : `LIVE PASS ${parsed.rows.length}/${parsed.rows.length}`);
  console.log('Budget: 1024 hard-PCF, draws<=130, tris<=300000, vramMB<=96, pr<=1 at 1080p, MSAA off. 150/350k law printed separately. fps not scored.');
  return failed ? 2 : 0;
}

function serveDist(dir) {
  const types = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
    '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
    '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream',
  };
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      let p = normalize(join(dir, decodeURIComponent(url.pathname)));
      if (!p.startsWith(normalize(dir))) { res.writeHead(403); res.end(); return; }
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
      if (!existsSync(p)) { res.writeHead(404); res.end('missing'); return; }
      res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
      res.end(readFileSync(p));
    } catch (e) {
      res.writeHead(500); res.end(String(e));
    }
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : 0 });
    });
  });
}
