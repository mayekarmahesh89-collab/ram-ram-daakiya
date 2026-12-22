#!/usr/bin/env node
// Drive30 w05: static VRAM floor from shipped GLBs + fixed targets,
// cross-check for the runtime scene-walk estimate (__state.vramMB,
// src/world/vram.ts) which is the authoritative ≤96MB cap number.
// This tool counts what a GLB uploads once (instancing reuses it):
//   geometry  unique accessor byte ranges for mesh attributes+indices
//   textures  image dimensions (PNG/JPEG/WebP headers) as RGBA8 + mips
// plus analytic framebuffer/shadow targets at a given viewport.
// It deliberately excludes procedural geometry/canvas textures —
// the gap between this floor and __state.vramMB is that pool.
// Usage: node tools/vram-measure.mjs [--width 1920 --height 1080
//        --pixel-ratio 1.5] [assetsDir]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? Number(args[i + 1]) : dflt;
};
const W = opt('width', 1920), H = opt('height', 1080);
const PR = Math.min(1.5, opt('pixel-ratio', 1.5)); // main.ts cap
const dir = args.find(a => !a.startsWith('--') && isNaN(Number(a)))
  ?? 'public/assets';
const MB = 1024 * 1024;

function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) // PNG IHDR
    return [buf.readUInt32BE(16), buf.readUInt32BE(20), 'png'];
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF'
      && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X')
      return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3), 'webp'];
    if (kind === 'VP8 ')
      return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff, 'webp'];
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff), 'webp'];
    }
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) { // JPEG SOF
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4
          && marker !== 0xc8 && marker !== 0xcc)
        return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5), 'jpeg'];
      i += 2 + len;
    }
  }
  return [0, 0, 'unknown'];
}

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function measureGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not GLB`);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binOff = 20 + jsonLen + 8;
  // Geometry: unique accessor ranges (shared accessors upload once).
  const seen = new Set(); let geo = 0;
  const addAccessor = (idx) => {
    if (idx === undefined || seen.has(idx)) return;
    seen.add(idx);
    const a = gltf.accessors[idx];
    geo += a.count * COMP[a.componentType] * NCOMP[a.type];
  };
  for (const mesh of gltf.meshes ?? [])
    for (const prim of mesh.primitives ?? []) {
      for (const name in prim.attributes) addAccessor(prim.attributes[name]);
      addAccessor(prim.indices);
      for (const morph of prim.targets ?? [])
        for (const name in morph) addAccessor(morph[name]);
    }
  // Skin inverse-bind matrices upload as a texture/UBO; count them.
  for (const skin of gltf.skins ?? []) addAccessor(skin.inverseBindMatrices);
  let tex = 0; const images = [];
  for (const img of gltf.images ?? []) {
    const bv = gltf.bufferViews[img.bufferView];
    const slice = buf.subarray(binOff + (bv.byteOffset ?? 0),
      binOff + (bv.byteOffset ?? 0) + bv.byteLength);
    const [w, h, kind] = imageSize(slice);
    const bytes = w * h * 4 * 4 / 3; // RGBA8 + mip chain
    tex += bytes;
    images.push({ w, h, kind, mb: bytes / MB });
  }
  return { geo, tex, images, fileMB: buf.length / MB };
}

let totGeo = 0, totTex = 0;
const rows = [];
for (const f of readdirSync(dir).filter(f => f.endsWith('.glb')).sort()) {
  const m = measureGlb(join(dir, f));
  totGeo += m.geo; totTex += m.tex;
  rows.push({ f, geoMB: m.geo / MB, texMB: m.tex / MB, fileMB: m.fileMB,
    images: m.images.map(i => `${i.w}x${i.h}${i.kind}`).join(' ') });
}
for (const r of rows)
  console.log(`${r.f.padEnd(22)} geo ${r.geoMB.toFixed(2)}MB  tex ${r.texMB.toFixed(2)}MB`
    + `  file ${r.fileMB.toFixed(2)}MB  ${r.images}`);
const drawW = Math.round(W * PR), drawH = Math.round(H * PR);
const frameMB = drawW * drawH * 8 / MB; // RGBA8 + depth24/stencil8
const shadowMB = 2048 * 2048 * 4 / MB; // testLoop sun.shadow 2048^2
console.log(`\nGLB geometry ${(totGeo / MB).toFixed(2)}MB + GLB textures ${(totTex / MB).toFixed(2)}MB`
  + ` = ${((totGeo + totTex) / MB).toFixed(2)}MB (uploaded once, instancing reuses)`);
console.log(`framebuffer ${drawW}x${drawH} (pr ${PR}) ${frameMB.toFixed(2)}MB`
  + ` + MSAA pair ${frameMB.toFixed(2)}MB + shadow 2048^2 ${shadowMB.toFixed(2)}MB`);
console.log(`static floor incl. targets+MSAA: `
  + `${((totGeo + totTex) / MB + frameMB * 2 + shadowMB).toFixed(2)}MB`
  + ` — procedural geometry/canvas textures excluded;`
  + ` authoritative total is __state.vramMB (cap 96MB)`);
