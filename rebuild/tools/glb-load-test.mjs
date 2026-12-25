#!/usr/bin/env node
// Headless browser proof: load every public/assets/*.glb with the same
// loader the game uses (three GLTFLoader + MeshoptDecoder) and report
// decode, render, triangle count, and texture count.
//
// Reports decode/render/tris/textures for every GLB, and marks the 7
// that previously declared an unembedded meshopt fallback buffer
// (auto, camel, cow, dog, horse, ttruck, willys).
//
//   node tools/glb-load-test.mjs
// Exit 1 if any GLB fails to decode or render. Requires Chrome + playwright.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'public/assets');
const FLAGGED = ['auto', 'camel', 'cow', 'dog', 'horse', 'ttruck', 'willys'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

const HARNESS = `<!doctype html>
<meta charset="utf-8">
<title>glb load test</title>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
<canvas id="c" width="64" height="64"></canvas>
<pre id="log"></pre>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FLAGGED = new Set(${JSON.stringify(FLAGGED)});
const logEl = document.getElementById('log');
const log = (s) => { logEl.textContent += s + '\\n'; };

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const canvas = document.getElementById('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, alpha: false });
  renderer.setSize(64, 64, false);
  renderer.setClearColor(0x000000, 1);
} catch (e) {
  window.__GLB_REPORT = { done: true, ok: false, error: 'WebGLRenderer: ' + e, rows: [] };
  throw e;
}
const gl = renderer.getContext();
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2));
scene.add(new THREE.DirectionalLight(0xffffff, 2));
const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);

function trisOf(root) {
  let tris = 0;
  const seen = new Set();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || seen.has(o.geometry.uuid)) return;
    seen.add(o.geometry.uuid);
    const g = o.geometry;
    if (g.index) tris += Math.floor(g.index.count / 3);
    else if (g.attributes.position) tris += Math.floor(g.attributes.position.count / 3);
  });
  return tris;
}
function texOf(root) {
  const set = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','bumpMap','alphaMap']) {
        if (m[k]) set.add(m[k].uuid);
      }
    }
  });
  return set.size;
}
function dispose(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','bumpMap','alphaMap']) {
        if (m[k]) { m[k].dispose(); }
      }
      m.dispose();
    }
  });
}
function nonblack() {
  const px = new Uint8Array(64 * 64 * 4);
  gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] | px[i + 1] | px[i + 2]) n++;
  }
  return n;
}
function frame(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const finite = [size.x, size.y, size.z, center.x, center.y, center.z].every(Number.isFinite);
  const radius = Math.max(size.length() * 0.5, 0.05);
  cam.position.copy(center).add(new THREE.Vector3(radius, radius * 0.7, radius * 1.6));
  cam.near = Math.max(radius / 100, 0.001);
  cam.far = radius * 40;
  cam.lookAt(center);
  cam.updateProjectionMatrix();
  return { finite, size: [size.x, size.y, size.z], empty: size.length() < 1e-4 };
}

const files = await fetch('/__glbs').then(r => r.json());
const rows = [];
for (const file of files) {
  const stem = file.replace(/\\.glb$/, '');
  const row = { file, flagged: FLAGGED.has(stem), decode: false, render: false, tris: 0, textures: 0, pixels: 0, error: null };
  try {
    const gltf = await loader.loadAsync('/public/assets/' + file);
    row.decode = true;
    const root = gltf.scene;
    row.tris = trisOf(root);
    row.textures = texOf(root);
    scene.add(root);
    const framed = frame(root);
    renderer.render(scene, cam);
    row.pixels = nonblack();
    if (row.pixels === 0) {
      root.traverse(o => {
        if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0xff00aa, side: THREE.DoubleSide });
      });
      renderer.render(scene, cam);
      row.pixels = nonblack();
      row.forcedMaterial = true;
    }
    row.render = framed.finite && !framed.empty && row.tris > 0 && row.pixels > 0;
    if (!row.render) row.error = 'render empty finite=' + framed.finite + ' tris=' + row.tris + ' px=' + row.pixels;
    scene.remove(root);
    dispose(root);
  } catch (e) {
    row.error = String(e && e.message ? e.message : e);
  }
  rows.push(row);
  log(file + ' decode=' + row.decode + ' render=' + row.render + ' tris=' + row.tris + ' tex=' + row.textures + ' px=' + row.pixels + (row.flagged ? ' FLAGGED' : '') + (row.error ? ' ERR ' + row.error : ''));
}
const bad = rows.filter(r => !r.decode || !r.render);
window.__GLB_REPORT = {
  done: true,
  ok: bad.length === 0,
  webgl: gl.getParameter(gl.RENDERER),
  rows,
  failed: bad.map(r => r.file),
};
log(window.__GLB_REPORT.ok ? 'PASS' : 'FAIL ' + bad.length);
</script>
`;

function startServer() {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/__glb_load_test.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(HARNESS);
        return;
      }
      if (url.pathname === '/__glbs') {
        const files = readdirSync(ASSETS).filter(f => f.endsWith('.glb')).sort();
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(files));
        return;
      }
      const rel = decodeURIComponent(url.pathname).replace(/^[/\\]+/, '');
      const path = join(ROOT, rel);
      if (!path.startsWith(ROOT) || !existsSync(path)) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const body = readFileSync(path);
      res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
      res.end(body);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
}

const PY = `
import json, sys
from playwright.sync_api import sync_playwright
url, chrome = sys.argv[1], sys.argv[2]
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=chrome,
        headless=True,
        args=[
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
        ],
    )
    page = browser.new_page(viewport={"width": 128, "height": 128})
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append(m.type + ": " + m.text) if m.type == "error" else None)
    page.goto(url, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("window.__GLB_REPORT && window.__GLB_REPORT.done", timeout=180000)
    report = page.evaluate("() => window.__GLB_REPORT")
    report["console"] = errors
    print(json.dumps(report))
    browser.close()
sys.exit(0 if report.get("ok") else 1)
`;

const chromeCandidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
];
const chrome = chromeCandidates.find(p => existsSync(p));
if (!chrome) {
  console.error('GLB LOAD TEST FAIL: chrome.exe not found');
  process.exit(1);
}

const server = await startServer();
const port = server.address().port;
const url = `http://127.0.0.1:${port}/__glb_load_test.html`;
const child = spawn('python', ['-', url, chrome], { stdio: ['pipe', 'pipe', 'pipe'] });
child.stdin.write(PY);
child.stdin.end();
let out = '';
let err = '';
child.stdout.on('data', d => { out += d; });
child.stderr.on('data', d => { err += d; });
const code = await new Promise(resolve => child.on('close', resolve));
server.close();

if (!out.trim()) {
  console.error('GLB LOAD TEST FAIL: no report');
  if (err) console.error(err);
  process.exit(1);
}
let report;
try { report = JSON.parse(out); }
catch (e) {
  console.error('GLB LOAD TEST FAIL: bad JSON');
  console.error(out);
  if (err) console.error(err);
  process.exit(1);
}
console.log(`webgl: ${report.webgl}`);
let tris = 0;
let tex = 0;
for (const row of report.rows) {
  const flag = row.flagged ? ' FLAGGED' : '';
  const status = row.decode && row.render ? 'OK' : 'FAIL';
  console.log(`${status} ${row.file}${flag} decode=${row.decode} render=${row.render} tris=${row.tris} tex=${row.textures} px=${row.pixels}${row.error ? ' err=' + row.error : ''}`);
  tris += row.tris;
  tex += row.textures;
}
console.log(`GLB LOAD ${report.ok ? 'PASS' : 'FAIL'}: ${report.rows.length} files, tris=${tris}, textures=${tex}, flagged=${FLAGGED.join(',')}`);
if (report.console?.length) console.log('console:\\n' + report.console.join('\\n'));
if (err.trim()) console.error(err.trim());
process.exit(report.ok && code === 0 ? 0 : 1);
