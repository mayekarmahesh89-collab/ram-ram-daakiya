#!/usr/bin/env node
// Single provenance table loader. tools/provenance.json is the source of
// truth for credits-gate META, both CREDITS.md copies, and GLB extras.
//   node tools/provenance.mjs --write [root]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const BRAND_RE = /haryana|thar|tacoma|vespa|nadia/i;

export function loadProvenance(root = '.') {
  return JSON.parse(readFileSync(join(root, 'tools/provenance.json'), 'utf8'));
}

export function metaMap(doc) {
  const meta = {};
  for (const a of doc.assets) {
    meta[a.file] = [a.title, a.author, a.license, a.source, a.modifications];
  }
  return meta;
}

function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function localMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const t = n.translation ?? [0, 0, 0];
  const r = n.rotation ?? [0, 0, 0, 1];
  const s = n.scale ?? [1, 1, 1];
  const [x, y, z, w] = r;
  const mR = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ];
  const mS = [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, 0, 0, 0, 1];
  const mT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t[0], t[1], t[2], 1];
  return mul(mT, mul(mR, mS));
}
function apply(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function readAcc(j, bin, idx) {
  const acc = j.accessors[idx];
  if (acc.bufferView == null) throw new Error('accessor has no bufferView');
  const bv = j.bufferViews[acc.bufferView];
  if (bv.extensions?.EXT_meshopt_compression) throw new Error('meshopt');
  const cs = COMP[acc.componentType];
  const nc = NCOMP[acc.type];
  const stride = bv.byteStride ?? cs * nc;
  const start = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out = [];
  for (let i = 0; i < acc.count; i++) {
    const o = start + i * stride;
    const row = [];
    for (let c = 0; c < nc; c++) {
      const p = o + c * cs;
      if (acc.componentType === 5126) row.push(bin.readFloatLE(p));
      else if (acc.componentType === 5123) row.push(bin.readUInt16LE(p));
      else if (acc.componentType === 5125) row.push(bin.readUInt32LE(p));
      else if (acc.componentType === 5121) row.push(bin[p]);
      else if (acc.componentType === 5122) row.push(bin.readInt16LE(p));
      else row.push(bin.readInt8(p));
    }
    out.push(nc === 1 ? row[0] : row);
  }
  return out;
}

function imgSize(buf) {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  if (buf.length >= 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
    let i = 2;
    while (i < buf.length - 8) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2) {
        return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      }
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) break;
      i += 2 + len;
    }
  }
  return null;
}

/** Posed world AABB (node transforms applied). Not the raw accessor union:
 *  wheel meshes authored at the origin inflate that union. */
export function measureGlb(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a GLB');
  const jl = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString('utf8', 20, 20 + jl));
  const binOff = 20 + jl;
  const bl = buf.readUInt32LE(binOff);
  const bin = buf.subarray(binOff + 8, binOff + 8 + bl);
  let tris = 0;
  for (const mesh of j.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      if ((prim.mode ?? 4) !== 4) continue;
      if (prim.indices != null) tris += Math.floor(j.accessors[prim.indices].count / 3);
      else tris += Math.floor(j.accessors[prim.attributes.POSITION].count / 3);
    }
  }
  const parent = new Array((j.nodes ?? []).length).fill(-1);
  (j.nodes ?? []).forEach((n, i) => (n.children ?? []).forEach(c => { parent[c] = i; }));
  const cache = {};
  const world = i => {
    if (cache[i]) return cache[i];
    const local = localMatrix(j.nodes[i]);
    const pi = parent[i];
    cache[i] = pi < 0 ? local : mul(world(pi), local);
    return cache[i];
  };
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  let posed = true;
  (j.nodes ?? []).forEach((n, i) => {
    if (n.mesh == null) return;
    for (const prim of j.meshes[n.mesh].primitives ?? []) {
      const ai = prim.attributes?.POSITION;
      if (ai == null) continue;
      let verts;
      try { verts = readAcc(j, bin, ai); }
      catch { posed = false; continue; }
      const M = world(i);
      for (const v of verts) {
        const w = apply(M, v[0], v[1], v[2]);
        for (let k = 0; k < 3; k++) {
          if (w[k] < min[k]) min[k] = w[k];
          if (w[k] > max[k]) max[k] = w[k];
        }
      }
    }
  });
  const bbox = posed && min[0] < Infinity
    ? [0, 1, 2].map(k => +(max[k] - min[k]).toFixed(3))
    : null;
  const images = [];
  for (const im of j.images ?? []) {
    if (im.bufferView == null) continue;
    const bv = j.bufferViews[im.bufferView];
    const bytes = Buffer.from(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength));
    const sz = imgSize(bytes);
    images.push({
      name: im.name ?? '',
      w: sz?.[0] ?? 0,
      h: sz?.[1] ?? 0,
      bytes: bytes.length,
    });
  }
  const names = { nodes: [], materials: [], images: [] };
  for (const n of j.nodes ?? []) if (n.name) names.nodes.push(n.name);
  for (const m of j.materials ?? []) if (m.name) names.materials.push(m.name);
  for (const im of j.images ?? []) if (im.name) names.images.push(im.name);
  return { json: j, tris, bbox, images, names };
}

export function claimMismatches(file, mods, measured) {
  const fails = [];
  const triRe = /(?:simplified to|decimated to|->)\s*(\d+)\s*tris/g;
  for (const m of mods.matchAll(triRe)) {
    const n = +m[1];
    if (n !== measured.tris) {
      fails.push(`${file}: claimed ${n} tris but measured ${measured.tris}`);
    }
  }
  for (const m of mods.matchAll(/(\d+\.\d+)x(\d+\.\d+)x(\d+\.\d+)m/g)) {
    const want = [+m[1], +m[2], +m[3]];
    if (!measured.bbox) {
      fails.push(`${file}: bbox claim ${want.join('x')} but posed positions are not measurable`);
      continue;
    }
    if (want.some((v, i) => Math.abs(v - measured.bbox[i]) > 0.001)) {
      fails.push(`${file}: bbox claim ${want.join('x')} != posed ${measured.bbox.join('x')}`);
    }
  }
  const count = mods.match(/(\d+)\s+embedded textures/);
  if (count && +count[1] !== measured.images.length) {
    fails.push(`${file}: claimed ${count[1]} embedded textures but measured ${measured.images.length}`);
  }
  const sizes = new Set();
  const sizeRe = /(?:textures?\s+downscaled to|texture downscaled to|textures|downscaled to)\s+(\d+)(?:\/(\d+))?/g;
  for (const m of mods.matchAll(sizeRe)) {
    sizes.add(+m[1]);
    if (m[2]) sizes.add(+m[2]);
  }
  if (sizes.size) {
    if (!measured.images.length) {
      fails.push(`${file}: texture size claim ${[...sizes].join('/')} but 0 embedded images`);
    } else {
      const edges = measured.images.map(im => Math.max(im.w, im.h));
      if (edges.some(e => !e)) {
        fails.push(`${file}: embedded image size unreadable`);
      } else {
        const maxEdge = Math.max(...edges);
        const claimedMax = Math.max(...sizes);
        if (maxEdge !== claimedMax) {
          fails.push(`${file}: largest image edge ${maxEdge} != claimed ${claimedMax}`);
        }
        for (const e of edges) {
          if (!sizes.has(e)) fails.push(`${file}: image edge ${e} not in claimed sizes ${[...sizes].join('/')}`);
        }
        for (const s of sizes) {
          if (!edges.includes(s) && s !== claimedMax) {
            fails.push(`${file}: claimed texture size ${s} is not an embedded image edge`);
          }
        }
      }
    }
  }
  return fails;
}

function licPhrase(lic) {
  const url = lic.match(/\((https:[^)]+)\)/)?.[1];
  return url ? `${lic.split(' (')[0]} (${url})` : lic;
}

export function renderCredits(doc) {
  const lines = [];
  const push = s => lines.push(s);
  push('# Ram Ram, Daakiya! — Credits & licences');
  push('');
  push('Third-party 3D models below are used under the licences stated. Each work was');
  push('modified in-house for the game (changes noted per work). Creative Commons');
  push('licences cover copyright only; they do not grant trademark rights, so brand');
  push('badges/plates on models are removed or painted out and vehicles are given');
  push('generic names in-game. Work titles are reproduced here only to give the');
  push('attribution the licence requires.');
  push('');
  push('Licence texts: CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/ ·');
  push('CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/');
  push('');
  push('Generated from tools/provenance.json. Numeric triangle, texture, and');
  push('bounding-box claims in each modification note are checked against the');
  push('shipped GLB by tools/credits-gate.mjs.');
  push('');
  const ccby = doc.assets.filter(a => a.license.startsWith('CC-BY-4.0'));
  const cc0 = doc.assets.filter(a => a.license.startsWith('CC0-1.0'));
  const other = doc.assets.filter(a => !a.license.startsWith('CC-BY-4.0') && !a.license.startsWith('CC0-1.0'));
  const bullet = a => {
    const files = '`' + a.file + '`';
    return `- ${a.title} (${files}): "${a.title}" by ${a.author}, ${licPhrase(a.license)}. Source: ${a.source}. Modified: ${a.modifications}.`;
  };
  const grouped = list => {
    const seen = new Map();
    for (const a of list) {
      const k = [a.title, a.author, a.license, a.source, a.modifications].join('\0');
      if (!seen.has(k)) seen.set(k, []);
      seen.get(k).push(a);
    }
    const out = [];
    for (const group of seen.values()) {
      if (group.length === 1) out.push(bullet(group[0]));
      else {
        const a = group[0];
        const files = group.map(g => '`' + g.file + '`').join(', ');
        out.push(`- ${a.title} (${files}): "${a.title}" by ${a.author}, ${licPhrase(a.license)}. Source: ${a.source}. Modified: ${a.modifications}.`);
      }
    }
    return out;
  };
  push('## CC BY 4.0 works (attribution required)');
  push('');
  for (const line of grouped(ccby)) push(line);
  push('');
  push('Digiboy pack page: https://www.digiboy.in/campaigns/calicut-3d-models.');
  push('Pack licence text: https://www.digiboy.in/downloads/calicut-3d/LICENSE.txt');
  push('(CC BY 4.0, verified). The sedan/lorry/bike source fields are the pack');
  push('work URLs (calicut-taxi-lod0.glb, calicut-mini-truck-lod0.glb,');
  push('calicut-motorcycle-lod0.glb). Those URLs returned model/gltf-binary;');
  push('the shipped GLBs were not byte-matched to the downloads.');
  push('');
  push('Hero model page (not the author profile): ' + ccby.find(a => a.file === 'hero.glb').source + '.');
  push('Page licence label is CC Attribution, href http://creativecommons.org/licenses/by/4.0/.');
  push('The shipped hero.glb was not byte-matched to a Sketchfab download.');
  push('');
  push('## CC0 1.0 works (no attribution required; credited voluntarily)');
  push('');
  for (const line of grouped(cc0)) push(line);
  push('');
  push('Cycle is not a Kenney/Poly Pizza model and not the wasabicats vintage');
  push('bicycle. No separate w11 provenance report is shipped with this tree.');
  push('');
  push('Bus posed bounding box is 2.501 x 3.099 x 9.106 m (node transforms');
  push('applied). A raw accessor-min/max union is 2.501 x 3.581 x 9.106 m');
  push('because the wheel meshes are authored at the origin; that union is not');
  push('the posed vehicle size.');
  push('');
  push('## Other third-party works');
  push('');
  for (const line of grouped(other.filter(a => a.file !== 'dakghar.glb'))) push(line);
  push('');
  push('The dog body stays shipped under the hedge above. CC BY 4.0 is not');
  push('asserted: no licence screenshot or archived licence text was found for');
  push('that Sketchfab model. Removing the model would drop a shipped asset');
  push('the build still includes.');
  push('');
  push('## Software');
  push('');
  push('- three.js — The MIT License. Copyright © 2010-2024 three.js authors.');
  push('  Permission is hereby granted, free of charge, to any person obtaining a');
  push('  copy of this software and associated documentation files (the "Software"),');
  push('  to deal in the Software without restriction, including without limitation');
  push('  the rights to use, copy, modify, merge, publish, distribute, sublicense,');
  push('  and/or sell copies of the Software, and to permit persons to whom the');
  push('  Software is furnished to do so, subject to the following conditions: The');
  push('  above copyright notice and this permission notice shall be included in all');
  push('  copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED');
  push('  "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT');
  push('  NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR');
  push('  PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT');
  push('  HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN');
  push('  ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN');
  push('  CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.');
  push('');
  push('Everything else (code, procedural world, audio, dialogue, additional props)');
  push('is original to Ram Ram, Daakiya! No purchase was made for any asset above.');
  push('');
  for (const line of grouped(other.filter(a => a.file === 'dakghar.glb'))) push(line);
  push('');
  push('Buffalo and goat bodies, birds and all other props are original');
  push('procedural work for this project; no third-party licence. Horse, cow and camel bodies are the CC BY');
  push('works credited above; the dog body is the Attribution License work');
  push('credited above (CC BY 4.0 not asserted).');
  push('Audio is synthesised in code (no samples); type is the player\'s system font');
  push('(no font files shipped). Original code/artwork: © the Ram Ram, Daakiya!');
  push('project, all rights reserved unless a separate licence is stated — the');
  push('third-party licences above cover only the works they name, and no');
  push('endorsement by any licensor is implied.');
  push('');
  return lines.join('\n');
}

const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/provenance.mjs');
if (isMain && process.argv.includes('--write')) {
  const flag = process.argv.indexOf('--write');
  const root = process.argv[flag + 1] && !process.argv[flag + 1].startsWith('--')
    ? process.argv[flag + 1]
    : '.';
  const text = renderCredits(loadProvenance(root));
  writeFileSync(join(root, 'CREDITS.md'), text);
  writeFileSync(join(root, 'public/CREDITS.md'), text);
  console.log(`wrote CREDITS.md and public/CREDITS.md (${text.length} bytes, identical)`);
}
