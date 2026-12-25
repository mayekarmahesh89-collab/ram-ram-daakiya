// Generates low-poly placeholder GLBs for the code-only vertical slice.
// Every model is original procedural geometry, credited as in-house work.
// Run: node tools/make-placeholders.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// GLTFExporter's binary path uses FileReader; node has none.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
    }
  };
}

const OUT = 'public/assets';
const TEAM = 'Ram Ram, Daakiya! team';
const LIC = 'Original work, all rights reserved';
const SRC = 'in-house procedural model (placeholder build, no textures)';
const MODS = 'low-poly primitive placeholder, no textures, no rig';

const boxes = {
  hero:      [[0, 0.9, 0, 0.5, 0.9, 0.9], [0, 1.55, 0, 0.45, 0.5, 0.45]],
  pickup:    [[0, 0.75, 0, 1.6, 0.5, 1.8], [0, 1.35, 0, 1.4, 0.25, 1.6]],
  truck:     [[0, 0.9, 0, 2.2, 0.8, 2.0], [0, 1.5, 0, 2.0, 0.3, 1.8]],
  tractor:   [[0, 0.8, 0, 1.6, 0.6, 1.8], [0, 1.35, 0, 1.4, 0.25, 1.6]],
  scooter:   [[0, 0.6, 0, 1.4, 0.4, 0.9], [0, 1.1, 0, 1.2, 0.2, 0.7]],
  auto:      [[0, 0.8, 0, 1.8, 0.7, 1.6], [0, 1.4, 0, 1.6, 0.25, 1.4]],
  'house-a': [[0, 0.8, 0, 6, 1.6, 5]],
  dakghar:   [[0, 1.2, 0, 3, 2.4, 3], [0, 2.6, 0, 3.4, 0.4, 3.4]],
  sedan:     [[0, 0.7, 0, 1.8, 0.5, 1.7], [0, 1.25, 0, 1.6, 0.2, 1.5]],
  lorry:     [[0, 1.1, 0, 2.6, 1.0, 2.2]],
  bike:      [[0, 0.55, 0, 1.2, 0.35, 0.8]],
  cycle:     [[0, 0.5, 0, 1.1, 0.3, 0.8]],
  'npc-dadi':      [[0, 0.95, 0, 0.55, 0.95, 0.55], [0, 1.65, 0, 0.4, 0.45, 0.4]],
  'npc-farmer':    [[0, 0.95, 0, 0.6, 1.0, 0.6], [0, 1.7, 0, 0.45, 0.5, 0.45]],
  'npc-postman':   [[0, 0.95, 0, 0.55, 0.95, 0.55], [0, 1.65, 0, 0.42, 0.48, 0.42]],
  'npc-shopkeeper':[[0, 0.95, 0, 0.55, 0.95, 0.55], [0, 1.65, 0, 0.42, 0.48, 0.42]],
  'npc-woman':     [[0, 0.9, 0, 0.5, 0.9, 0.5], [0, 1.6, 0, 0.4, 0.5, 0.4]],
};

const makeWheel = (r, w) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
  m.rotation.x = Math.PI / 2;
  return m;
};

function build(name) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.8 });
  if (name === 'house-a') {
    const w = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 5), body);
    w.position.y = 0.8; g.add(w);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0x9c5b3c, roughness: 0.9 }));
    roof.position.y = 2.2; roof.rotation.y = Math.PI / 4; g.add(roof);
    return g;
  }
  if (name === 'dakghar') {
    const w = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 3), body); w.position.y = 1.2; g.add(w);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, 3.4), new THREE.MeshStandardMaterial({ color: 0x7a7a7a }));
    roof.position.y = 2.6; g.add(roof);
    return g;
  }
  for (const [x, y, z, sx, sy, sz] of boxes[name] ?? []) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), body);
    m.position.set(x, y, z); g.add(m);
  }
  if (['pickup','truck','tractor','auto','sedan','lorry'].includes(name)) {
    for (const x of [-0.9, 0.9]) {
      const w = makeWheel(0.45, 0.35);
      w.position.set(x, 0.45, 0);
      g.add(w);
    }
  }
  if (['scooter','bike','cycle'].includes(name)) {
    const w1 = makeWheel(0.35, 0.2); w1.position.set(0, 0.35, -0.45); g.add(w1);
    const w2 = makeWheel(0.35, 0.2); w2.position.set(0, 0.35, 0.45); g.add(w2);
  }
  return g;
}

const patch = (gltf, name) => {
  const json = gltf.parser?.json ?? null;
  return gltf;
};

const files = Object.keys(boxes);
mkdirSync(OUT, { recursive: true });
const exporter = new GLTFExporter();

for (const name of files) {
  const root = build(name);
  const out = await exporter.parseAsync(root, { binary: true });
  // Patch glTF asset metadata in place (binary container: 12-byte header + JSON chunk).
  const copy = Buffer.from(out);
  const jsonLen = copy.readUInt32LE(12);
  const json = JSON.parse(copy.toString('utf8', 20, 20 + jsonLen));
  const title = `Placeholder — ${name}`;
  json.asset.copyright = `"${title}" by ${TEAM}, ${LIC}`;
  json.asset.extras = { title, author: TEAM, license: LIC, source: SRC, modifications: MODS };
  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const total = 12 + 8 + jsonBuf.length;
  const buf = Buffer.alloc(total);
  buf.write('glTF', 0, 4, 'ascii');
  buf.writeUInt32LE(2, 4);
  buf.writeUInt32LE(total, 8);
  buf.writeUInt32LE(jsonBuf.length, 12);
  buf.writeUInt32LE(0x4E4F534A, 16); // JSON chunk type
  jsonBuf.copy(buf, 20);
  writeFileSync(`${OUT}/${name}.glb`, buf);
  console.log('wrote', name, (buf.length / 1024).toFixed(1) + 'KB');
}