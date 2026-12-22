#!/usr/bin/env node
// B41 (L6 B7) — World verification harness: probes, sampler, screenshot
// matrix, perf gate. Drive28. Spec: L6-world.md §B7 + audit §1-4.
//
//   node tools/world-verify.mjs                 # strict: exit 1 on any RED
//   node tools/world-verify.mjs --report-only   # baseline table, exit 0
//   node tools/world-verify.mjs --json out.json --matrix shots.json
//   node tools/world-verify.mjs --perf frames.json [--swiftshader]
//   node tools/world-verify.mjs --mesh-samples samples.json
//   node tools/world-verify.mjs --selftest      # gate-logic proof, no world
//
// frames.json: [{label,district?,fps,draws,tris,vramMB}] harvested from
// window.__state (main.ts exposes fps/draws/tris) per screenshot-matrix shot.
// samples.json: [{x,z,meshY}] raycast/mesh heights from the built scene;
// without it the visual=physics sampler uses the audited flat-visual proxy
// (ground y=0, field y=.015, track ribbon y=.035, road ribbon y=.06 —
// testLoop.ts:614/845/1120) and says so. Proxy goes stale the day B2 lands
// displaced terrain: supply real samples then, do not edit the gate.
//
// height.ts is not Node-importable (extensionless './buildings'), so it is
// loaded through a temp copy with relative imports rewritten to absolute
// .ts paths. No world source file is touched by this harness.
// SwiftShader/headless numbers are NEVER sign-off (L6 law): fps is only
// gated on a real-GPU capture; tris/draws gate either way.
// Failures are filed against L6 owners B1-B6. Do not rebase a RED away:
// fix the world, or change the spec in L6 with a written justification.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const BUDGET = { tris: 300_000, drawsAvg: 130, drawsMax: 150, vramMB: 96, fpsMin: 60 };
const QUERY_BUDGET_US = Number(opt('--query-budget-us') || 20); // surface+height, per query

const results = []; // {id, owner, status: PASS|FAIL|BLOCKED, detail}
const gate = (id, owner, ok, detail) =>
  results.push({ id, owner, status: ok === null ? 'BLOCKED' : ok ? 'PASS' : 'FAIL', detail });

// ---------- perf-frame gate (pure; selftested) ----------
// Canonical districts (screenshot matrix below). Drive32 w12: a perf
// claim is only "all districts" if every one of these was sampled —
// Dakghar-only sampling (Drive31) hid the rest of the map.
export const DISTRICT_NAMES = ['dakghar', 'chaupal-haveli', 'ford', 'culvert',
  'bridge-e', 'field-inner', 'field-far-e', 'track-n', 'spawn-road-s'];
export function perfGate(frames, { swiftshader = false } = {}) {
  if (!frames?.length) return { ok: null, detail: 'no frame counters supplied' };
  const avg = k => frames.reduce((s, f) => s + f[k], 0) / frames.length;
  const max = k => Math.max(...frames.map(f => f[k]));
  const min = k => Math.min(...frames.map(f => f[k]));
  const bad = [];
  // Drive32 w12: missing/non-finite counters used to NaN-poison max/avg
  // (Math.max(200, undefined) = NaN, NaN > cap is false) so a frame set
  // with VRAM on only some frames PASSED the VRAM cap. Every gated
  // counter must be present and finite on every frame.
  for (const k of ['draws', 'tris', 'vramMB', ...(swiftshader ? [] : ['fps'])]) {
    const n = frames.filter(f => !Number.isFinite(f[k])).length;
    if (n) bad.push(`${k} missing/non-finite on ${n}/${frames.length} frames`);
    // w12b: negative/zero counters are a blank/broken frame, not headroom.
    const z = frames.filter(f => Number.isFinite(f[k]) && f[k] <= 0).length;
    if (z) bad.push(`${k} <=0 on ${z}/${frames.length} frames (blank frame?)`);
  }
  // w12b: unsettled capture frames carry the previous district's counters.
  const unsettled = frames.filter(f => f.settled === false).length;
  if (unsettled) bad.push(`settled=false on ${unsettled}/${frames.length} frames`);
  // w12b: shipped-config VRAM (perf-districts vramShippedMB, 1080p pr1.5
  // reconstruction) gates when present — capture-config vramMB at
  // 480x270/shadow512/aa-off passing says nothing about the 96MB cap.
  if (frames.some(f => f.vramShippedMB != null)) {
    const n = frames.filter(f => !Number.isFinite(f.vramShippedMB) || f.vramShippedMB <= 0).length;
    if (n) bad.push(`vramShippedMB missing/non-finite/<=0 on ${n}/${frames.length} frames`);
    else if (max('vramShippedMB') > BUDGET.vramMB)
      bad.push(`shipped VRAM max ${max('vramShippedMB')}MB > ${BUDGET.vramMB}MB`);
  }
  const tagged = frames.some(f => f.district != null);
  if (tagged) {
    const seen = new Set(frames.map(f => f.district));
    const missing = DISTRICT_NAMES.filter(d => !seen.has(d));
    if (missing.length) bad.push(`districts not sampled: ${missing.join(', ')}`);
    const unknown = [...seen].filter(d => d != null && !DISTRICT_NAMES.includes(d));
    if (unknown.length) bad.push(`unknown district tags: ${unknown.join(', ')}`);
    const untagged = frames.filter(f => f.district == null).length;
    if (untagged) bad.push(`district tag missing on ${untagged}/${frames.length} frames`);
  }
  if (max('tris') > BUDGET.tris) bad.push(`tris max ${max('tris')} > ${BUDGET.tris}`);
  if (avg('draws') > BUDGET.drawsAvg) bad.push(`draws avg ${avg('draws').toFixed(0)} > ${BUDGET.drawsAvg}`);
  if (max('draws') > BUDGET.drawsMax) bad.push(`draws max ${max('draws')} > ${BUDGET.drawsMax}`);
  if (max('vramMB') > BUDGET.vramMB)
    bad.push(`VRAM max ${max('vramMB')}MB > ${BUDGET.vramMB}MB`);
  if (!swiftshader && min('fps') < BUDGET.fpsMin) bad.push(`fps min ${min('fps')} < ${BUDGET.fpsMin}`);
  const worst = frames.reduce((a, f) => (f.tris > a.tris ? f : a));
  const fpsVals = frames.map(f => f.fps).filter(Number.isFinite);
  return { ok: !bad.length, detail:
    `${frames.length} frames, worst=${worst.label} tris=${max('tris')} draws avg=${avg('draws').toFixed(0)}/max=${max('draws')} fps min=${fpsVals.length ? Math.min(...fpsVals) : 'n/a'}` +
    (frames.some(f => Number.isFinite(f.vramShippedMB)) ? ` shippedVRAM max=${max('vramShippedMB')}MB` : '') +
    (swiftshader ? ' [SwiftShader: fps not gated, never sign-off]' : '') +
    (tagged ? '' : ' [no district tags: NOT an all-districts claim]') +
    (bad.length ? ' — ' + bad.join('; ') : '') };
}
// ---------- mesh sampler gate (pure; selftested) ----------
export function samplerGate(samples, heightAt) {
  if (!samples?.length) return { ok: null, detail: 'no mesh samples' };
  const d = samples.map(s => ({ ...s, err: Math.abs(s.meshY - heightAt(s.x, s.z)) }))
    .sort((a, b) => b.err - a.err);
  const p95 = d[Math.floor(d.length * .05)].err;
  return { ok: d[0].err <= .01, detail:
    `${d.length} pts |meshY-heightAt| max=${(d[0].err * 100).toFixed(1)}cm p95=${(p95 * 100).toFixed(1)}cm (gate ≤1cm) worst ` +
    d.slice(0, 3).map(s => `(${s.x},${s.z}) ${(s.err * 100).toFixed(1)}cm`).join(' ') };
}

if (flag('--selftest')) {
  const t = (n, c) => console.log(c ? 'PASS' : 'FAIL', n) || (c ? 0 : 1);
  let f = 0;
  f += t('perf green frame passes', perfGate([{ label: 'a', fps: 90, draws: 120, tris: 250000, vramMB: 80 }]).ok);
  f += t('perf VRAM missing on one frame fails (was NaN-pass)',
    !perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 200 },
               { label: 'b', fps: 90, draws: 120, tris: 1000 }]).ok);
  f += t('perf VRAM over cap fails', !perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 97 }]).ok);
  f += t('perf district subset fails (Dakghar-only is not all-districts)',
    !perfGate([{ label: 'a', district: 'dakghar', fps: 90, draws: 120, tris: 1000, vramMB: 80 }]).ok);
  f += t('perf all 9 districts green passes',
    perfGate(DISTRICT_NAMES.map(d => ({ label: d, district: d, fps: 90, draws: 120, tris: 1000, vramMB: 80 }))).ok);
  f += t('perf 490k tris fails (today baseline)', !perfGate([{ label: 'a', fps: 90, draws: 150, tris: 490000, vramMB: 80 }]).ok);
  f += t('perf negative/zero counters fail (w12b blank frame)',
    !perfGate([{ label: 'a', fps: 90, draws: 0, tris: 0, vramMB: 0 }]).ok &&
    !perfGate([{ label: 'a', fps: 90, draws: -5, tris: -1, vramMB: -10 }]).ok);
  f += t('perf unsettled frame fails (w12b stale counters)',
    !perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 80, settled: false }]).ok);
  f += t('perf shipped VRAM over cap fails even if capture VRAM green (w12b)',
    !perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 40, vramShippedMB: 120 }]).ok &&
    perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 40, vramShippedMB: 90 }]).ok);
  f += t('perf unknown district tag fails (w12b)',
    !perfGate([...DISTRICT_NAMES.map(d => ({ label: d, district: d, fps: 90, draws: 120, tris: 1000, vramMB: 80 })),
               { label: 'x', district: 'dakghar-typo', fps: 90, draws: 120, tris: 1000, vramMB: 80 }]).ok);
  f += t('perf untagged pass is labelled not-all-districts (w12b)',
    /NOT an all-districts/.test(perfGate([{ label: 'a', fps: 90, draws: 120, tris: 1000, vramMB: 80 }]).detail));
  f += t('perf SwiftShader fps ignored, draws still gate',
    perfGate([{ label: 'a', fps: 8, draws: 120, tris: 1000, vramMB: 80 }], { swiftshader: true }).ok &&
    !perfGate([{ label: 'a', fps: 8, draws: 200, tris: 1000, vramMB: 80 }], { swiftshader: true }).ok);
  f += t('sampler ≤1cm passes, 3cm fails',
    samplerGate([{ x: 0, z: 0, meshY: .005 }], () => 0).ok &&
    !samplerGate([{ x: 0, z: 0, meshY: .03 }], () => 0).ok);
  console.log(f ? 'SELFTEST FAIL' : 'SELFTEST PASS'); process.exit(f ? 1 : 0);
}

// ---------- load canonical world data (read-only) ----------
const heightSrc = readFileSync(join(ROOT, 'src/world/height.ts'), 'utf8');
const rewritten = heightSrc.replace(/from\s+'(\.[^']*)'/g, (m, p) =>
  `from '${join(ROOT, 'src/world', p.slice(2) + (p.endsWith('.ts') ? '' : '.ts'))}'`);
const tmp = join(mkdtempSync(join(tmpdir(), 'world-verify-')), 'height.ts');
writeFileSync(tmp, rewritten);
const W = await import(pathToFileURL(tmp).href);
const { surfaceAt, heightAt, roadDist, trackDist, canalOff, LOOP, TRACKS, FIELD_RECTS, FORD_X, CULVERT_X } = W;
const kindOf = r => (typeof r === 'string' ? r : r?.kind ?? r?.name ?? '?'); // B1 object or today string
const canalZ = x => 3 * Math.sin(Math.PI * x / LOOP.a);

// ---------- 1. named surface probe matrix (≥40, L6 B1 acceptance) ----------
const ROAD = ['road', 'pucca', 'tarmac'], TRACKK = ['dirt', 'kachcha', 'patri', 'bund', 'mud', 'sand', 'kharanja', 'rocky'];
const probes = [];
const P = (name, x, z, expect, owner = 'B1') => probes.push({ name, x, z, expect, owner });
for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2 + .2;
  P(`road ellipse t=${t.toFixed(2)}`, Math.sin(t) * LOOP.a, Math.cos(t) * LOOP.b, ROAD); }
P('bridge E deck', LOOP.a, 0, ROAD); P('bridge W deck', -LOOP.a, 0, ROAD);
P('culvert deck', CULVERT_X, .2, [...ROAD, 'kharanja']); // brick-paved deck
P('ford centre (canal line)', FORD_X, canalZ(FORD_X), ['ford'], 'B1/B5');
P('ford approach N', FORD_X, canalZ(FORD_X) + 4, [...TRACKK, 'ford'], 'B1/B5');
P('ford approach S', FORD_X, canalZ(FORD_X) - 4, [...TRACKK, 'ford'], 'B1/B5');
P('canal water x=20', 20, canalZ(20), ['water'], 'B5'); P('canal water x=40', 40, canalZ(40), ['water'], 'B5');
P('canal bank N', 20, canalZ(20) + 4.5, ['dirt', 'mud', 'patri'], 'B5');
P('canal bank S', 20, canalZ(20) - 4.5, ['dirt', 'mud', 'patri'], 'B5');
TRACKS.forEach((tr, ti) => { for (let i = 0; i < tr.pts.length - 1; i++) {
  const [ax, az] = tr.pts[i], [bx, bz] = tr.pts[i + 1];
  const mx=(ax+bx)/2, mz=(az+bz)/2;
  P(`track${ti} seg${i} mid`, mx, mz, roadDist(mx,mz) <= LOOP.roadHalf ? [...TRACKK, ...ROAD] : TRACKK, 'B1/B4'); } });
FIELD_RECTS.forEach((f, i) => P(`field${i} interior`, f.x, f.z + (i === 6 ? 12 : i === 5 ? -14 : 0),
  ['farm', 'crop', 'ploughed', 'sarson', 'stubble', 'flooded', 'sown'], 'B1/B3'));
{ const f = FIELD_RECTS[0], ly = f.d / 2; // bund ring point, field-local (0,+d/2)
  P('bund ring field0', f.x - ly * Math.sin(f.r), f.z - ly * Math.cos(f.r), ['bund', 'dirt'], 'B1/B3'); }
P('building apron (house 15,50 S)', 15, 57.5, ['dirt', 'kharanja']);
P('road shoulder S', 0, LOOP.b + 5.5, ['dirt', 'kachcha']);
P('grass interior', 0, 30, ['grass']); P('grass W', -70, 20, ['grass']);
P('grass NE', 70, 30, ['grass']);
const probeRows = probes.map(p => ({ ...p, got: kindOf(surfaceAt(p.x, p.z)),
  ok: p.expect.includes(kindOf(surfaceAt(p.x, p.z))) }));
const probeBad = probeRows.filter(p => !p.ok);
gate(`surface probes ${probeRows.length - probeBad.length}/${probeRows.length}`, 'B1', !probeBad.length,
  probeBad.length ? probeBad.map(p => `${p.name} (${p.x.toFixed(1)},${p.z.toFixed(1)}) got=${p.got} want=${p.expect.join('|')} [${p.owner}]`).join('; ')
                  : 'all named points canonical');

// ---------- 2. grid sweep: no grass on road/track, ford never water ----------
let sweepBad = [], hist = {}, nanH = 0, fordWater = 0;
for (let x = -190; x <= 190; x += 2) for (let z = -150; z <= 150; z += 2) {
  const k = kindOf(surfaceAt(x, z)); hist[k] = (hist[k] || 0) + 1;
  if (!isFinite(heightAt(x, z))) nanH++;
  if (k === 'grass' && (roadDist(x, z) <= 3.5 || trackDist(x, z).d <= trackDist(x, z).half * .8))
    sweepBad.push(`grass on road/track (${x},${z})`);
  if (Math.abs(x - FORD_X) <= 1.8 && Math.abs(canalOff(x, z)) <= 2.15 && k === 'water') fordWater++;
}
gate('grid sweep 2m: no grass on road/track', 'B1', !sweepBad.length,
  sweepBad.length ? `${sweepBad.length} cells, e.g. ${sweepBad.slice(0, 3).join(' ')}` : `histogram ${JSON.stringify(hist)}`);
gate('ford strip never water', 'B1/B5', fordWater === 0, `${fordWater} water cells in ford strip`);
gate('heightAt finite on grid', 'B2', nanH === 0, `${nanH} non-finite`);

// ---------- 3. height spec probes (furrow / camber / carve / continuity) ----------
{ // furrow amplitude across field0 rows (local lx sweep at centre)
  const f = FIELD_RECTS[0]; let lo = 1e9, hi = -1e9;
  for (let lx = -6; lx <= 6; lx += .05) {
    const x = f.x + lx * Math.cos(f.r), z = f.z - lx * Math.sin(f.r);
    lo = Math.min(lo, heightAt(x, z)); hi = Math.max(hi, heightAt(x, z)); }
  gate('furrow relief 12-18cm (B3 spec)', 'B3', hi - lo >= .12,
    `measured ${((hi - lo) * 100).toFixed(1)}cm peak-to-trough in field0`);
}
{ const crown = heightAt(0, LOOP.b) - heightAt(0, LOOP.b + 3.5); // road S centre vs edge
  gate('road camber crown ≥40mm (B2 spec)', 'B2', crown >= .04,
    `centre-edge ${(crown * 1000).toFixed(0)}mm at (0,${LOOP.b})`);
}
{ let bed = 1e9; for (let x = -60; x <= 60; x += 2) bed = Math.min(bed, heightAt(x, canalZ(x)));
  gate('canal bed carved ≤-0.6m (B5 spec)', 'B5', bed <= -.6, `min canal-centre height ${bed.toFixed(3)}m`);
}
gate('johad exists (surface/depression probe point)', 'B5',
  typeof W.JOHAD === 'object' && W.JOHAD !== null,
  W.JOHAD ? `JOHAD=${JSON.stringify(W.JOHAD)}` : 'no JOHAD export/geometry in height.ts');
{ // continuity transects: |Δh| per 0.25m step, authored drops would list here
  const lines = [['canal x=0', 0, -8, 0, 8], ['canal ford', FORD_X, canalZ(FORD_X) - 8, FORD_X, canalZ(FORD_X) + 8],
    ['bridge E', LOOP.a, -10, LOOP.a, 10], ['culvert', CULVERT_X, -10, CULVERT_X, 10],
    ['road S cross', 0, LOOP.b - 10, 0, LOOP.b + 10], ['track1', -18, 46, -18, 68],
    ['field0 bund cross', FIELD_RECTS[0].x, FIELD_RECTS[0].z - 18, FIELD_RECTS[0].x, FIELD_RECTS[0].z + 18]];
  let worst = { d: 0 };
  for (const [name, ax, az, bx, bz] of lines) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .25); let prev = heightAt(ax, az);
    for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      const h = heightAt(x, z), d = Math.abs(h - prev);
      if (d > worst.d) worst = { d, name, x, z }; prev = h; } }
  gate('height continuity ≤10cm/0.25m step', 'B2', worst.d <= .10,
    `worst ${(worst.d * 100).toFixed(1)}cm on ${worst.name} at (${worst.x?.toFixed(1)},${worst.z?.toFixed(1)})`);
}

// ---------- 4. visual=physics sampler (real samples or audited proxy) ----------
if (opt('--mesh-samples')) {
  const s = JSON.parse(readFileSync(opt('--mesh-samples'), 'utf8'));
  const r = samplerGate(s, heightAt); gate('visual=physics sampler ≤1cm (mesh samples)', 'B2', r.ok, r.detail);
} else if (typeof W.terrainHeight === 'function') {
  gate('visual=physics sampler ≤1cm', 'B2', null,
    'terrainHeight() exists (B2 displaced mesh landed): flat-visual proxy is stale by design — supply --mesh-samples from the built scene');
} else {
  const samples = [];
  for (let x = -150; x <= 150; x += 3) for (let z = -110; z <= 110; z += 3) {
    if (Math.abs(canalOff(x, z)) <= 6.5) continue;           // canal mesh follows profile: not proxy-able
    const k = kindOf(surfaceAt(x, z)), tr = trackDist(x, z);
    let meshY = null;
    if (k === 'grass') meshY = 0;
    else if (['farm', 'crop', 'ploughed', 'sarson'].includes(k)) meshY = .015;
    else if (tr.d <= tr.half && TRACKK.includes(k)) meshY = .035;
    else if (ROAD.includes(k) && roadDist(x, z) <= 3.2) meshY = .06; // inside breaker taper zone excluded by step luck; see detail
    if (meshY !== null) samples.push({ x, z, meshY });
  }
  const r = samplerGate(samples, heightAt);
  gate('visual=physics sampler ≤1cm (flat-visual PROXY, supply --mesh-samples post-B2)', 'B2', r.ok, r.detail);
}

// ---------- 5. track network audit ----------
{ let len = 0; const per = TRACKS.map(tr => { let l = 0;
    for (let i = 0; i < tr.pts.length - 1; i++)
      l += Math.hypot(tr.pts[i + 1][0] - tr.pts[i][0], tr.pts[i + 1][1] - tr.pts[i][1]);
    len += l; return `${l.toFixed(0)}m${tr.kind ? ':' + tr.kind : ':NO-KIND'}`; });
  gate('off-road network ≥1.83km with kinds (B4 spec)', 'B4',
    len >= 1830 && TRACKS.every(t => t.kind), `${len.toFixed(1)}m total [${per.join(' ')}]`);
}

// ---------- 6. source grep gates ----------
const srcFiles = [];
(function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) {
  const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.ts')) srcFiles.push(p); } })(join(ROOT, 'src'));
const srcText = Object.fromEntries(srcFiles.map(p => [p.slice(ROOT.length + 1), readFileSync(p, 'utf8')]));
{ const defs = Object.entries(srcText).flatMap(([p, s]) =>
    [...s.matchAll(/function surfaceAt\s*\(/g)].map(() => p));
  gate('exactly one surfaceAt definition (v2 law)', 'B1', defs.length === 1, `found ${defs.length}: ${defs.join(', ')}`);
  const main = srcText['src/main.ts'] || '';
  gate('no mirrored FIELD_RECTS in main.ts', 'B1', !/const FIELD_RECTS/.test(main),
    /const FIELD_RECTS/.test(main) ? 'main.ts mirrors FIELD_RECTS' : 'single source');
  gate('no ellipse-distance off-road drag', 'B1', !/eNorm/.test(main),
    /eNorm/.test(main) ? 'main.ts keys offRoad on |eNorm-1| ellipse distance' : 'kind-keyed');
  const dead = Object.entries(srcText).filter(([p]) => p.startsWith('src/world/'))
    .flatMap(([p, s]) => s.split('\n').map((l, i) => [p, i + 1, l]))
    .filter(([, , l]) => /^\s*\/\/\s*(placeGLB\(|buildWorld\(|scene\.add\(|loadGLB\(|const\s+\w+\s*=.*assets\/[\w-]+\.glb)/.test(l));
  gate('no commented-out asset paths in world code', 'B6', !dead.length,
    dead.length ? dead.map(([p, i]) => `${p}:${i}`).join(' ') : 'clean');
}
{ const rings = join(ROOT, 'src/world/rings.ts');
  gate('ring/chunk registry exists, no dead cells (B6 spec)', 'B6',
    existsSync(rings) ? /landmark/.test(readFileSync(rings, 'utf8')) && /secret/.test(readFileSync(rings, 'utf8')) : false,
    existsSync(rings) ? 'rings.ts present (landmark+secret check)' : 'src/world/rings.ts absent — Ring0/1/2 + dead-cell check unbuilt');
}

// ---------- 7. query-cost perf gate ----------
{ let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pts = Array.from({ length: 6000 }, () => [rnd() * 380 - 190, rnd() * 300 - 150]);
  const bench = f => { const runs = [];
    for (let r = 0; r < 3; r++) { let acc = 0; const t0 = performance.now();
      for (const [x, z] of pts) acc += f(x, z);
      runs.push((performance.now() - t0) * 1000 / pts.length); if (!isFinite(acc)) throw new Error('bench'); }
    return runs.sort((a, b) => a - b)[1]; };
  const usS = bench((x, z) => kindOf(surfaceAt(x, z)).length);
  const usH = bench(heightAt);
  const perFrameMs = (usS + usH) * 4 * 4 / 1000; // 4 tyres x 4 substeps, surface+height each
  gate(`query cost surface+height ≤${QUERY_BUDGET_US}µs`, 'B1/B6', usS + usH <= QUERY_BUDGET_US,
    `surface ${usS.toFixed(1)}µs + height ${usH.toFixed(1)}µs = ${(usS + usH).toFixed(1)}µs/query; 4-tyre×4-substep ≈ ${perFrameMs.toFixed(2)}ms/frame (this VM, indicative)`);
}

// ---------- 8. frame perf gate ----------
if (opt('--perf')) {
  const frames = JSON.parse(readFileSync(opt('--perf'), 'utf8'));
  const r = perfGate(frames, { swiftshader: flag('--swiftshader') });
  gate(`frame budget ≤${BUDGET.tris / 1000}k tris, ≤${BUDGET.drawsAvg}avg/${BUDGET.drawsMax}max draws, ≥${BUDGET.fpsMin}fps`, 'B6', r.ok, r.detail);
} else gate('frame budget (tris/draws/fps)', 'B6', null,
  'no --perf frames.json: harvest window.__state per screenshot-matrix shot in real Chrome (SwiftShader = labelled, fps ungated, never sign-off)');

// ---------- 9. screenshot matrix manifest ----------
const DISTRICTS = [
  ['dakghar', -18, 50], ['chaupal-haveli', -2, 42], ['ford', FORD_X, canalZ(FORD_X)],
  ['culvert', CULVERT_X, 0], ['bridge-e', LOOP.a, 0], ['field-inner', -38, -22],
  ['field-far-e', 126, -6], ['track-n', -18, 57], ['spawn-road-s', 0, LOOP.b],
];
const matrix = [];
for (const [name, tx, tz] of DISTRICTS)
  for (let a = 0; a < 8; a++) for (const dist of [12, 30, 60]) {
    const th = a / 8 * Math.PI * 2; // camera-side bearing; vehicle placed dist from target, facing it
    const vx = tx - Math.sin(th) * dist, vz = tz - Math.cos(th) * dist;
    matrix.push({ id: `${name}-a${a * 45}-d${dist}`, district: name, target: [tx, tz],
      angleDeg: a * 45, dist, url: `?at=${vx.toFixed(1)},${vz.toFixed(1)},${th.toFixed(3)}&debug=1`,
      capture: 'wait __state.loaded && __state.heroLoaded, settle 1s, screenshot + record __state {fps,draws,tris,surface,groundY}',
      worstFirst: name === 'ford' || name === 'chaupal-haveli' });
  }
// tyre-height surface-kind shots: chase cam cannot set height today (?at only)
const tyreShots = probeRows.filter(p => p.ok || p.name.includes('ford')).map(p =>
  ({ id: `tyre-${p.name.replace(/[^\w]+/g, '-')}`, at: [p.x, p.z], surface: p.got,
     note: 'needs cam-height param (integrator/B7 follow-up); until then chase-cam shot at ?at= this point, labelled' }));
if (opt('--matrix')) writeFileSync(opt('--matrix'), JSON.stringify(
  { generated: new Date().toISOString(), label: 'SwiftShader captures must be labelled as such; never sign-off',
    shots: matrix, tyreShots, johad: 'MISSING TARGET — no johad geometry (B5); add district when carved' }, null, 1));
gate('screenshot matrix manifest', 'B7', true,
  `${matrix.length} shots (${DISTRICTS.length} districts × 8 angles × 3 distances) + ${tyreShots.length} tyre-height surface shots` +
  (opt('--matrix') ? ` -> ${opt('--matrix')}` : ' (pass --matrix file to write)') +
  '; johad district missing (B5), cam-height param missing (integrator)');

// ---------- report ----------
const order = { FAIL: 0, BLOCKED: 1, PASS: 2 };
console.log('WORLD VERIFY (B41/L6-B7) — worst first');
for (const r of [...results].sort((a, b) => order[a.status] - order[b.status]))
  console.log(`${r.status.padEnd(7)} [${r.owner}] ${r.id}\n        ${r.detail}`);
const fails = results.filter(r => r.status === 'FAIL'), blocked = results.filter(r => r.status === 'BLOCKED');
console.log(`\n${results.length - fails.length - blocked.length} PASS / ${fails.length} FAIL / ${blocked.length} BLOCKED` +
  (fails.length ? ` — filed: ${[...new Set(fails.map(r => r.owner))].join(', ')}` : ''));
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(
  { generated: new Date().toISOString(), results, probes: probeRows, histogram: hist }, null, 1));
process.exit(flag('--report-only') ? 0 : (fails.length || blocked.length ? 1 : 0));
