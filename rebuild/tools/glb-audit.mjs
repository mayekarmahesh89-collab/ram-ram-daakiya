#!/usr/bin/env node
// GLB ship gate. Fails (exit 1) unless every public/assets/*.glb has:
//   - header total length equal to the file size and to 12 + every chunk
//     (chunks 4-byte aligned, JSON padded with 0x20, BIN padded with 0x00)
//   - EVERY declared buffer present in the file. Buffer 0 is the GLB BIN
//     chunk. Any other buffer must be a data: URI whose decoded bytes
//     cover byteLength. An absent EXT_meshopt_compression fallback is not
//     embedded and fails — declaring the buffer is not the same as
//     storing it.
//   - every bufferView inside its buffer's embedded bytes and declared
//     byteLength (meshopt payload ranges too, when that extension is
//     present; the view's own buffer is still required)
//   - every accessor (and sparse indices/values) inside its bufferView
//
//   node tools/glb-audit.mjs [root] [--fix]
// --fix rewrites a wrong header length when the chunks already fill the
// file. It does not invent missing buffer bytes.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const JSON_CHUNK = 0x4E4F534A;
const BIN_CHUNK = 0x004E4942;
const GLTF_MAGIC = 0x46546C67;
const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

const args = process.argv.slice(2);
const fix = args.includes('--fix');
const rootArg = args.find(a => !a.startsWith('--'));
const root = rootArg ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'public/assets');

const fails = [];
const notes = [];
const fail = (m) => fails.push(m);

function parseGlb(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== GLTF_MAGIC) return { error: 'not a GLB' };
  const version = buf.readUInt32LE(4);
  const declared = buf.readUInt32LE(8);
  if (version !== 2) return { error: `version ${version}, want 2` };
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const end = off + 8 + len;
    if (len % 4 !== 0) return { error: `chunk at ${off} length ${len} not multiple of 4`, declared, chunks };
    if (end > buf.length) return { error: `chunk at ${off} overruns file (${end} > ${buf.length})`, declared, chunks };
    chunks.push({ off, len, type, start: off + 8, end });
    off = end;
    if (chunks.length > 8) return { error: 'too many chunks', declared, chunks };
  }
  if (off !== buf.length) return { error: `${buf.length - off} trailing bytes after chunks`, declared, chunks };
  return { declared, chunks, end: off, version };
}

function loadJson(buf, chunks) {
  const jsonChunk = chunks.find(c => c.type === JSON_CHUNK);
  if (!jsonChunk || chunks[0]?.type !== JSON_CHUNK) return { error: 'first chunk is not JSON' };
  const raw = buf.subarray(jsonChunk.start, jsonChunk.end);
  let pad = 0;
  for (let i = raw.length - 1; i >= 0 && raw[i] === 0x20; i--) pad++;
  for (let i = raw.length - pad; i < raw.length; i++) {
    if (raw[i] !== 0x20) return { error: 'JSON chunk padding is not 0x20' };
  }
  try {
    return { json: JSON.parse(raw.toString('utf8')), jsonChunk };
  } catch (e) {
    return { error: `JSON chunk unparseable: ${e.message}` };
  }
}

function decodeDataUri(uri) {
  const comma = uri.indexOf(',');
  if (comma < 0 || !uri.startsWith('data:')) return null;
  const meta = uri.slice(5, comma);
  const body = uri.slice(comma + 1);
  if (!/;base64$/i.test(meta) && !meta.includes(';base64')) return null;
  try { return Buffer.from(body, 'base64'); }
  catch { return null; }
}

function embeddedBuffers(file, json, bin) {
  const buffers = json.buffers ?? [];
  const blobs = [];
  buffers.forEach((b, i) => {
    if (i === 0) {
      if (b.uri) {
        fail(`${file}: buffer 0 is not the GLB BIN (has uri)`);
        blobs.push(null);
        return;
      }
      if (!bin) {
        fail(`${file}: buffer 0 is not embedded (no BIN chunk)`);
        blobs.push(null);
        return;
      }
      if ((b.byteLength ?? 0) > bin.length) {
        fail(`${file}: buffer 0 byteLength ${b.byteLength} is not embedded in BIN chunk ${bin.length}`);
        blobs.push(null);
        return;
      }
      const tail = bin.subarray(b.byteLength);
      if (tail.length > 3) {
        fail(`${file}: malformed total length: BIN chunk ${bin.length} exceeds buffer 0 byteLength ${b.byteLength} by ${tail.length} (pad must be 0-3)`);
      } else if ([...tail].some(byte => byte !== 0)) {
        fail(`${file}: malformed total length: BIN pad is not 0x00`);
      }
      blobs.push(bin.subarray(0, b.byteLength));
      return;
    }
    if (!b.uri) {
      fail(`${file}: buffer ${i} is not embedded (declared byteLength ${b.byteLength ?? 0}, no BIN chunk and no data URI)`);
      blobs.push(null);
      return;
    }
    if (!b.uri.startsWith('data:')) {
      fail(`${file}: buffer ${i} is not embedded (external uri)`);
      blobs.push(null);
      return;
    }
    const decoded = decodeDataUri(b.uri);
    if (!decoded) {
      fail(`${file}: buffer ${i} data URI is not embedded (undecodable)`);
      blobs.push(null);
      return;
    }
    if (decoded.length < (b.byteLength ?? 0)) {
      fail(`${file}: buffer ${i} data URI ${decoded.length} shorter than byteLength ${b.byteLength}`);
      blobs.push(null);
      return;
    }
    blobs.push(decoded.subarray(0, b.byteLength ?? decoded.length));
  });
  return blobs;
}

function viewEnd(view) {
  return (view.byteOffset ?? 0) + (view.byteLength ?? 0);
}

function checkViewRange(file, label, view, buffers, blobs) {
  const bi = view.buffer ?? 0;
  if (bi >= buffers.length || bi < 0) {
    fail(`${file}: ${label} references missing buffer ${bi}`);
    return false;
  }
  const declared = buffers[bi].byteLength ?? 0;
  const end = viewEnd(view);
  const blob = blobs[bi];
  if (!blob) {
    fail(`${file}: ${label} references buffer ${bi} which is not embedded`);
    return false;
  }
  if (end > declared || end > blob.length) {
    fail(`${file}: ${label} out of range ${view.byteOffset ?? 0}+${view.byteLength ?? 0} (end ${end}) buffer ${bi} declared ${declared} embedded ${blob.length}`);
    return false;
  }
  return true;
}

function accessorExtent(file, label, acc, view) {
  const cs = COMP[acc.componentType];
  const nc = NCOMP[acc.type];
  if (!cs || !nc) {
    fail(`${file}: ${label} has unknown componentType/type ${acc.componentType}/${acc.type}`);
    return null;
  }
  const element = cs * nc;
  const stride = view.byteStride ?? element;
  if (stride < element) {
    fail(`${file}: ${label} byteStride ${stride} < element ${element}`);
    return null;
  }
  const count = acc.count ?? 0;
  const start = acc.byteOffset ?? 0;
  if (count < 0 || start < 0) {
    fail(`${file}: ${label} negative count or byteOffset`);
    return null;
  }
  if (count === 0) return start;
  return start + (count - 1) * stride + element;
}

function auditOne(file, buf) {
  const parsed = parseGlb(buf);
  if (parsed.error) {
    fail(`${file}: malformed total length: ${parsed.error}`);
    return;
  }
  const { declared, chunks, end } = parsed;
  if (declared !== buf.length || declared !== end) {
    fail(`${file}: malformed total length: header ${declared}, file ${buf.length}, chunks end ${end}`);
  }
  const loaded = loadJson(buf, chunks);
  if (loaded.error) {
    fail(`${file}: ${loaded.error}`);
    return;
  }
  const { json } = loaded;
  const binChunk = chunks.find(c => c.type === BIN_CHUNK);
  const extraBin = chunks.filter(c => c.type === BIN_CHUNK).length;
  if (extraBin > 1) fail(`${file}: ${extraBin} BIN chunks; only buffer 0 can be the GLB BIN`);
  const buffers = json.buffers ?? [];
  const views = json.bufferViews ?? [];
  if (buffers.length && !binChunk && !buffers.every((b, i) => i > 0 && b.uri?.startsWith('data:'))) {
    fail(`${file}: malformed total length: no BIN chunk for ${buffers.length} declared buffer(s)`);
  }
  const bin = binChunk ? buf.subarray(binChunk.start, binChunk.end) : null;
  const blobs = embeddedBuffers(file, json, bin);

  views.forEach((view, vi) => {
    checkViewRange(file, `bufferView ${vi}`, view, buffers, blobs);
    const ext = view.extensions?.EXT_meshopt_compression;
    if (!ext) return;
    const src = ext.buffer;
    if (src == null || src >= buffers.length) {
      fail(`${file}: bufferView ${vi} meshopt payload references missing buffer ${src}`);
      return;
    }
    const blob = blobs[src];
    const cOff = ext.byteOffset ?? 0;
    const cLen = ext.byteLength ?? 0;
    if (!blob) {
      fail(`${file}: bufferView ${vi} meshopt payload buffer ${src} is not embedded`);
    } else if (cOff + cLen > blob.length || cOff + cLen > (buffers[src].byteLength ?? 0)) {
      fail(`${file}: bufferView ${vi} meshopt payload out of range ${cOff}+${cLen} buffer ${src} embedded ${blob.length} declared ${buffers[src].byteLength}`);
    }
  });

  (json.accessors ?? []).forEach((acc, ai) => {
    if (acc.bufferView == null) {
      if (!acc.sparse) fail(`${file}: accessor ${ai} has no bufferView`);
    } else {
      const view = views[acc.bufferView];
      if (!view) {
        fail(`${file}: accessor ${ai} references missing bufferView ${acc.bufferView}`);
      } else {
        const end = accessorExtent(file, `accessor ${ai}`, acc, view);
        if (end != null && end > (view.byteLength ?? 0)) {
          fail(`${file}: accessor ${ai} out of range end ${end} > bufferView ${acc.bufferView} byteLength ${view.byteLength}`);
        }
      }
    }
    const sparse = acc.sparse;
    if (!sparse) return;
    const indices = sparse.indices;
    const values = sparse.values;
    if (!indices || !values) {
      fail(`${file}: accessor ${ai} sparse is missing indices or values`);
      return;
    }
    for (const [kind, ref] of [['sparse indices', indices], ['sparse values', values]]) {
      const view = views[ref.bufferView];
      if (!view) {
        fail(`${file}: accessor ${ai} ${kind} references missing bufferView ${ref.bufferView}`);
        continue;
      }
      const fake = kind === 'sparse indices'
        ? { componentType: ref.componentType, type: 'SCALAR', count: sparse.count, byteOffset: ref.byteOffset ?? 0 }
        : { componentType: acc.componentType, type: acc.type, count: sparse.count, byteOffset: ref.byteOffset ?? 0 };
      const end = accessorExtent(file, `accessor ${ai} ${kind}`, fake, view);
      if (end != null && end > (view.byteLength ?? 0)) {
        fail(`${file}: accessor ${ai} ${kind} out of range end ${end} > bufferView ${ref.bufferView} byteLength ${view.byteLength}`);
      }
    }
  });
}

function fixFile(file, buf) {
  const parsed = parseGlb(buf);
  if (parsed.error || !parsed.chunks?.length) return null;
  if (parsed.declared === parsed.end && parsed.end === buf.length) return null;
  if (parsed.end !== buf.length) return null;
  const next = Buffer.from(buf);
  next.writeUInt32LE(parsed.end, 8);
  notes.push(`${file}: header length ${parsed.declared} -> ${parsed.end}`);
  return next;
}

if (!existsSync(assetsDir)) {
  console.error(`GLB AUDIT FAIL: missing ${assetsDir}`);
  process.exit(1);
}
const files = readdirSync(assetsDir).filter(f => f.endsWith('.glb')).sort();
if (!files.length) fail('no GLBs in public/assets');

let rewritten = 0;
for (const file of files) {
  const path = join(assetsDir, file);
  let buf = readFileSync(path);
  if (fix) {
    const next = fixFile(file, buf);
    if (next) {
      writeFileSync(path, next);
      rewritten++;
      buf = next;
    }
  }
  auditOne(file, buf);
}

if (fails.length) {
  console.error(`GLB AUDIT FAIL (${fails.length}):\n- ${fails.join('\n- ')}`);
  if (notes.length) console.error(notes.join('\n'));
  process.exit(1);
}
console.log(`GLB AUDIT PASS: ${files.length} GLBs, header length = JSON+BIN, every declared buffer embedded, no out-of-range bufferView or accessor${rewritten ? `, rewrote ${rewritten}` : ''}`);
if (notes.length) console.log(notes.join('\n'));
