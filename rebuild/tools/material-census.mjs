#!/usr/bin/env node
// Drive28 B1 material census (Master Plan v2.0 §7.1/§12: zero untextured-
// white states; a census row for every state walk/seated/enter/exit/hijack).
// Offline GLB census: the runtime census in src/world/assets.ts
// (materialCensus / window.__materialCensus) is the in-browser twin and
// additionally checks decoded map images; this script is the build gate.
// Usage: node tools/material-census.mjs [assetsDir] [--json]
// Exit 1 (build fail) on: missing person/state row, hero map whose image
// is absent/empty/undecodable-header, or a white-risk material (near-white
// base colour, no baseColor map, no COLOR_0 vertex colours to carry it).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const STATES = ['walk', 'seated', 'enter', 'exit', 'hijack'];
// Drive35 gate0-census: full state contract. Hero rows cover idle/walk/run
// plus seated per vehicle (materials never swap per state, so rows share
// one fingerprint; the row set fails loudly if a state is dropped).
// NPCs never drive: idle/walk/run/talk/sitting (clip gaps are reported by
// the extended census, not hidden by a generic 'seated' row).
// Drive71 lane01 (#5): all 9 drivable vehicles, incl. the three
// Digiboy (sedan/lorry/bike) the old 6-row table silently missed.
export const VEHICLES = ['cycle', 'scooter', 'tractor', 'auto', 'pickup',
  'truck', 'sedan', 'lorry', 'bike', 'bus', 'thar', 'ptruck', 'rpickup',
  'willys', 'ttruck']; // Drive79 kept-assets + Drive95 Sketchfab
export const HERO_STATES = ['idle', 'walk', 'run', 'enter', 'exit', 'hijack',
  ...VEHICLES.map(v => 'seated-' + v)];
export const NPC_STATES = ['idle', 'walk', 'run', 'talk', 'sitting'];
export const statesFor = person => person === 'hero' ? HERO_STATES : NPC_STATES;
export const PEOPLE = [
  ['hero', 'hero.glb'], ['farmer', 'npc-farmer.glb'], ['dadi', 'npc-dadi.glb'],
  ['woman', 'npc-woman.glb'], ['postman', 'npc-postman.glb'],
  ['shopkeeper', 'npc-shopkeeper.glb'],
];
// Intentionally pale but authored (paper); runtime tints these below clip.
const PALE_OK = /paper|stitching/i;
// Drive71 lane01: named per-material pale exemptions ONLY (file +
// material + reason). No threshold moves: an exempt material's white
// verts are counted and reported as exemptWhiteVerts, and a stale
// exemption (material renamed/gone) fails the census. pickup lamp
// lenses sit at base 0.80000001 (float32 of 0.8) — authored lamp
// glass, driven as emissive lamps at runtime (assets.ts LAMP_NAME
// 'lamp' treatment), not untextured-white bodywork.
export const PALE_EXEMPTIONS = [
  { file: 'pickup.glb', material: 'front_lights',
    why: 'lamp lens, runtime emissive lamp treatment (assets.ts)' },
  { file: 'pickup.glb', material: 'headlights',
    why: 'lamp lens, runtime emissive lamp treatment (assets.ts)' },
  { file: 'pickup.glb', material: 'reverse_lights',
    why: 'lamp lens, runtime emissive lamp treatment (assets.ts)' },
];
const paleExempt = (file, matName) =>
  PALE_EXEMPTIONS.some(e => e.file === file && e.material === matName);
// Every shipped GLB, by class. census() asserts this table and the
// assets directory agree exactly: a new GLB dropped in public/assets
// without a census row (or a row whose file vanished) fails the
// build. Drive71: 17/17 (was 6 people only, 11 uncensused).
export const ASSETS = [
  ...[['hero', 'hero.glb'], ['farmer', 'npc-farmer.glb'],
    ['dadi', 'npc-dadi.glb'], ['woman', 'npc-woman.glb'],
    ['postman', 'npc-postman.glb'], ['shopkeeper', 'npc-shopkeeper.glb']]
    .map(([name, file]) => ({ name, file, cls: 'person' })),
  ...VEHICLES.map(v => ({ name: v, file: v + '.glb', cls: 'vehicle' })),
  ...['horse', 'cow', 'dog', 'camel']
    .map(name => ({ name, file: name + '.glb', cls: 'animal' })), // Drive95 Sketchfab skins
  { name: 'dakghar', file: 'dakghar.glb', cls: 'building' },
  { name: 'house-a', file: 'house-a.glb', cls: 'building' },
];

export function parseGLB(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const len = buf.readUInt32LE(12);
  return { json: JSON.parse(buf.subarray(20, 20 + len).toString('utf8')), buf };
}

// Image dimensions from the embedded bytes (PNG IHDR / JPEG SOF), so an
// empty or truncated image fails here, not as a white hero in Chrome.
export function imageSize(buf, off, len, mime) {
  const b = buf.subarray(off, off + len);
  if (len < 24) return null;
  if (mime === 'image/png' && b.readUInt32BE(0) === 0x89504e47)
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (mime === 'image/jpeg' && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1], seg = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8)
        return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + seg;
    }
  }
  return null;
}

// Drive60 w06: decode COLOR_0 so the census sees effective vertex
// albedo (base x vertex), not just material factors. A white NPC
// prim (white base, white/absent vertex colours) is a build fail;
// pale light-cloth verts (FFF3E0 pajama, min-channel >.62) are a
// warning row — runtime theme grade soft-caps them, but a rising
// pale fraction is the white-clip watch.
const CT_SIZE = { 5126: 4, 5123: 2, 5121: 1 };
function colourVerts(j, buf, binOff, prim, base) {
  const acc = j.accessors[prim.attributes.COLOR_0];
  const bv = j.bufferViews[acc.bufferView];
  const size = CT_SIZE[acc.componentType];
  const comp = acc.type === 'VEC4' ? 4 : 3;
  const stride = bv.byteStride ?? size * comp;
  const start = binOff + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const read = (off) => acc.componentType === 5126
    ? buf.readFloatLE(off)
    : (acc.componentType === 5123 ? buf.readUInt16LE(off) / 65535
      : buf[off] / 255);
  let white = 0, pale = 0;
  for (let i = 0; i < acc.count; i++) {
    const c = [0, 1, 2].map(k => read(start + i * stride + k * size) * base[k]);
    if (Math.min(...c) > .8) white++;
    if (Math.min(...c) > .62) pale++;
  }
  return { white, pale };
}

export function censusPerson(person, file, buf) {
  const { json: j } = parseGLB(buf);
  const binOff = 20 + buf.readUInt32LE(12) + 8; // JSON chunk + BIN header
  const errors = [], warnings = [], mats = [];
  let verts = 0, nearWhiteVerts = 0, whiteVerts = 0, paleVerts = 0, exemptWhiteVerts = 0;
  const prims = (j.meshes ?? []).flatMap(m => m.primitives);
  for (const p of prims) {
    const n = j.accessors[p.attributes.POSITION].count;
    verts += n;
    const mat = j.materials?.[p.material] ?? {};
    const base = mat.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
    // Mapped prims default to white base — the map carries colour, not
    // white. Same for COLOR_0-carried prims (farmer/shopkeeper npc_merged
    // is white-based, vertex-coloured): counting them read 100% near-white
    // and drowned the real clip watch. Drive35 fix.
    if (!mat.pbrMetallicRoughness?.baseColorTexture && !p.attributes.COLOR_0
      && Math.min(...base.slice(0, 3)) > 0.7) nearWhiteVerts += n;
    // w06 effective-albedo census (mapped prims: map carries it).
    // Authored pale paper/stitching is runtime-tinted (HERO_MAT);
    // exempt like the white-risk material check above.
    if (!mat.pbrMetallicRoughness?.baseColorTexture
        && !PALE_OK.test(mat.name ?? '')) {
      // Named exemption: count separately, never silently drop.
      const exempt = paleExempt(file, mat.name ?? '');
      if (p.attributes.COLOR_0) {
        const v = colourVerts(j, buf, binOff, p, base);
        if (exempt) exemptWhiteVerts += v.white; else whiteVerts += v.white;
        paleVerts += v.pale;
      } else if (Math.min(...base.slice(0, 3)) > .8) {
        if (exempt) exemptWhiteVerts += n; else whiteVerts += n;
      } else if (Math.min(...base.slice(0, 3)) > .62) paleVerts += n;
    }
  }
  for (const mat of j.materials ?? []) {
    const pbr = mat.pbrMetallicRoughness ?? {};
    const base = pbr.baseColorFactor ?? [1, 1, 1, 1];
    const row = { name: mat.name ?? '(unnamed)', base: base.slice(0, 3).map(v => +v.toFixed(3)),
      map: null, whiteRisk: false };
    if (pbr.baseColorTexture) {
      const tex = j.textures?.[pbr.baseColorTexture.index];
      const img = tex && j.images?.[tex.source];
      const bv = img && j.bufferViews?.[img.bufferView];
      if (!img || !bv || !bv.byteLength) {
        errors.push(`${person}/${row.name}: baseColor map image missing/empty`);
      } else {
        const size = imageSize(buf, binOff + (bv.byteOffset ?? 0), bv.byteLength, img.mimeType);
        row.map = { image: img.name ?? tex.source, mime: img.mimeType,
          bytes: bv.byteLength, size };
        if (!size || !size[0] || !size[1])
          errors.push(`${person}/${row.name}: map image header undecodable (${img.mimeType}, ${bv.byteLength}B)`);
      }
    }
    // White risk = near-white albedo with nothing to carry colour: no map
    // and (checked per-prim below) no vertex colours. NPC face_features is
    // white-based but COLOR_0-carried (max ~0.51) — safe, recorded as such.
    const carried = prims.some(p => j.materials[p.material] === mat && p.attributes.COLOR_0);
    row.vertexCarried = carried;
    row.paleExempt = paleExempt(file, row.name);
    if (!row.map && Math.min(...base.slice(0, 3)) >= 0.92 && !carried && !PALE_OK.test(row.name) && !row.paleExempt) {
      row.whiteRisk = true;
      errors.push(`${person}/${row.name}: WHITE-RISK near-white base ${row.base}, no map, no vertex colours`);
    }
    mats.push(row);
  }
  if (person === 'hero' && !mats.some(m => m.map && !/eye/i.test(m.name)))
    errors.push('hero: no decoded-intent baseColor map (textured-hero sniff would fail)');
  const nearWhiteFrac = verts ? +(nearWhiteVerts / verts).toFixed(4) : 0;
  if (nearWhiteFrac > 0.05)
    warnings.push(`${person}: ${(nearWhiteFrac * 100).toFixed(1)}% of verts on near-white prims (sun/ACES clip watch)`);
  const whiteVertFrac = verts ? +(whiteVerts / verts).toFixed(4) : 0;
  const paleVertFrac = verts ? +(paleVerts / verts).toFixed(4) : 0;
  if (whiteVerts > 0)
    errors.push(`${person}: ${whiteVerts} white verts (effective albedo min-channel >.8, no map) — white character risk`);
  if (paleVertFrac > 0.02)
    warnings.push(`${person}: ${(paleVertFrac * 100).toFixed(1)}% pale verts (min-channel >.62; theme grade caps, watch rising)`);
  return { person, file, materials: mats, verts, nearWhiteFrac,
    whiteVertFrac, paleVertFrac, exemptWhiteVerts, errors, warnings };
}

export function census(dir) {
  const rows = [], errors = [], warnings = [], assets = [];
  // Directory-vs-table completeness: no uncensused GLB, no phantom row.
  const onDisk = existsSync(dir)
    ? readdirSync(dir).filter(f => f.endsWith('.glb')).sort() : [];
  const tabled = ASSETS.map(a => a.file).sort();
  for (const f of onDisk) if (!tabled.includes(f))
    errors.push(`${f}: shipped GLB has no census row (add to ASSETS)`);
  for (const f of tabled) if (!onDisk.includes(f))
    errors.push(`${f}: census row but file missing from ${dir}`);
  for (const { name, file, cls } of ASSETS) {
    const path = join(dir, file);
    if (!existsSync(path)) { errors.push(`${name}: ${file} missing — no census rows`); continue; }
    const buf = readFileSync(path);
    let c;
    try { c = censusPerson(name, file, buf); }
    catch (e) { errors.push(`${name}: ${file} unreadable (${e.message})`); continue; }
    errors.push(...c.errors); warnings.push(...c.warnings);
    assets.push({ name, file, cls, mats: c.materials.length,
      mapped: c.materials.filter(m => m.map).length, verts: c.verts,
      nearWhiteFrac: c.nearWhiteFrac, whiteVertFrac: c.whiteVertFrac,
      paleVertFrac: c.paleVertFrac, exemptWhiteVerts: c.exemptWhiteVerts,
      sha256: createHash('sha256').update(buf).digest('hex'),
      ok: c.errors.length === 0 });
    // People: one row per state (materials never swap per state, so
    // rows share one fingerprint; a dropped state fails by count).
    // Vehicles/buildings: one 'shipped' row under the same white-risk
    // law; hero seated-<vehicle> rows cover the seated state.
    const states = cls === 'person' ? statesFor(name) : ['shipped'];
    for (const state of states)
      rows.push({ person: name, state, file, cls, mats: c.materials.length,
        mapped: c.materials.filter(m => m.map).length,
        whiteRisk: c.materials.filter(m => m.whiteRisk).length,
        nearWhiteFrac: c.nearWhiteFrac,
        whiteVertFrac: c.whiteVertFrac, paleVertFrac: c.paleVertFrac,
        exemptWhiteVerts: c.exemptWhiteVerts,
        ok: c.errors.length === 0, materials: c.materials });
  }
  // Stale-exemption guard: every named exemption must name a real
  // material in a real censused file.
  for (const e of PALE_EXEMPTIONS) {
    const row = rows.find(r => r.file === e.file);
    if (!row || !row.materials.some(m => m.name === e.material))
      errors.push(`stale pale exemption ${e.file}/${e.material} (material gone/renamed)`);
  }
  const expected = ASSETS.reduce((n, a) =>
    n + (a.cls === 'person' ? statesFor(a.name).length : 1), 0);
  if (rows.length !== expected)
    errors.push(`census incomplete: ${rows.length}/${expected} state rows`);
  const coverage = { glbOnDisk: onDisk.length, censused: assets.length,
    seatedVehicles: VEHICLES.filter(v =>
      rows.some(r => r.state === 'seated-' + v)).length,
    vehicles: VEHICLES.length };
  return { rows, assets, coverage, errors, warnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] && !process.argv[2].startsWith('--')
    ? process.argv[2] : 'public/assets';
  const { rows, assets, coverage, errors, warnings } = census(dir);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ coverage, assets, rows, errors, warnings }, null, 1));
  } else {
    console.log('person      state   mats mapped whiteRisk nearWhiteVerts ok');
    for (const r of rows)
      console.log(`${r.person.padEnd(11)} ${r.state.padEnd(7)} ${String(r.mats).padStart(4)} ${String(r.mapped).padStart(6)} ${String(r.whiteRisk).padStart(9)} ${String(r.nearWhiteFrac).padStart(14)} ${r.ok ? 'OK' : 'FAIL'}`);
    for (const w of warnings) console.log('WARN', w);
    for (const e of errors) console.log('FAIL', e);
    console.log(`coverage: ${coverage.censused}/${coverage.glbOnDisk} GLBs censused, seated ${coverage.seatedVehicles}/${coverage.vehicles} vehicles`);
    for (const a of assets.filter(a => a.exemptWhiteVerts))
      console.log(`EXEMPT ${a.file}: ${a.exemptWhiteVerts} white verts on named lamp-lens materials (see PALE_EXEMPTIONS)`);
    console.log(errors.length ? `CENSUS FAIL (${errors.length})` : `CENSUS OK ${rows.length} rows, zero white-risk states`);
  }
  process.exit(errors.length ? 1 : 0);
}
