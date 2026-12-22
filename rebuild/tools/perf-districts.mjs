#!/usr/bin/env node
// perf-districts.mjs — Drive32 w12: draws/tris/VRAM in ALL districts.
// Districts = canonical 9 from rebuild/tools/world-verify.mjs DISTRICTS
// (dakghar, chaupal-haveli, ford, culvert, bridge-e, field-inner,
// field-far-e, track-n, spawn-road-s), 4 headings each (0/90/180/270deg
// view dir, fx=sin(h) fz=cos(h)) standing at district centre on foot.
// Serves rebuild/dist read-only with capture-only in-memory patches
// (__shot teleport, aa off, shadow 512, pixelRatio 1, 480x270).
// Draws/tris are invariant to aa/shadow-size/resolution (shadow pass
// submits same casters); VRAM is NOT — capture VRAM understates shipped
// (shadow1024 + planned-pr framebuffer + MSAA, w43). Script also prints
// shipped-config VRAM reconstructed from measured geo/tex pools.
// SwiftShader fps is meaningless and never gated. Gate0 unpassed.
// Usage: node tools/perf-districts.mjs [label]  (DIST_DIR env override)
// Then gate: node tools/world-verify.mjs --perf <label>-frames.json --swiftshader
// (frames.json vramMB is the CAPTURE-config number; each frame also
// carries vramShippedMB — 1920x1080 shipped-default reconstruction
// (shadow1024 + planRender pr~0.92 + MSAA; was pr1.5/shadow2048
// =142.5MB in w12b) — which world-verify gates vs <=96MB cap.)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = process.env.DIST_DIR || join(HERE, '..', 'dist');
const label = process.argv[2] || 'districts';
const OUT = join(process.cwd(), 'perf-shots'); mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jsName = readdirSync(join(DIST, 'assets')).find(f => /^index-.*\.js$/.test(f));
let js = readFileSync(join(DIST, 'assets', jsName), 'utf8');
const patches = [];
const patch = (from, to, name) => { const n = js.split(from).length - 1;
  if (n !== 1) throw new Error(`anchor ${name}: ${n}`); js = js.replace(from, to); patches.push(name); };
patch('antialias:!0', 'antialias:!1', 'aa-off');
// w43: shipped shadow/pr are planRender variables, not literals —
// anchor by shape, still exactly-one or throw.
const patchRe = (re, to, name) => { const m = js.match(new RegExp(re.source, 'g'));
  if (!m?.length) throw new Error(`anchor ${name}: 0`);
  js = js.replace(new RegExp(re.source, 'g'), to);
  patches.push(`${name}x${m.length}`); }; // pr: init+resize call sites
patchRe(/shadow\.mapSize\.set\([\w$]+,[\w$]+\)/, 'shadow.mapSize.set(512,512)', 'shadow512');
patchRe(/setPixelRatio\([\w$]+\.pixelRatio\)/, 'setPixelRatio(1)', 'pr1');
const vName = js.match(/window\.__state=\{x:\+(\w+)\.x\.toFixed\(1\)/)?.[1];
const chaseName = js.match(/(\w+)\.update\(\w+,\w+\/1e3,/)?.[1];
if (!vName || !chaseName) throw new Error(`minified names v=${vName} chase=${chaseName}`);
console.log('dist', DIST, 'js', jsName, 'minified v', vName, 'chase', chaseName);
patch(`window.__state={x:+${vName}.x.toFixed(1)`,
  `window.__shot=(a,b,c)=>{${vName}.x=a;${vName}.z=b;${vName}.heading=c;${vName}.speed=0;${vName}.slideX=0;${vName}.slideZ=0;${chaseName}.yaw=c},window.__state={x:+${vName}.x.toFixed(1)`, 'shot-hook');
console.log('patches', patches.join(','));
const mime = { html: 'text/html', js: 'text/javascript', glb: 'model/gltf-binary', md: 'text/plain' };
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  try {
    if (path === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); }
    else if (path === '/assets/' + jsName) { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(js); }
    else { const f = join(DIST, path); res.writeHead(200, { 'content-type': mime[path.split('.').pop()] || 'application/octet-stream' }); res.end(readFileSync(f)); }
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/?fresh`;
console.log('base', BASE);
const CHROME = join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const proc = spawn(CHROME, ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--disable-dev-shm-usage', '--remote-debugging-port=0', `--user-data-dir=/tmp/d32w12-${Date.now()}`,
  '--window-size=480,270', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--run-all-compositor-stages-before-draw', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
let dbg = null;
proc.stderr.on('data', d => { const m = String(d).match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/); if (m) dbg = +m[1]; });
for (let i = 0; i < 100 && !dbg; i++) await sleep(200);
const targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json();
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(); const consoleErrs = []; const exceptions = [];
let lastFrame = null, frameCount = 0;
const send = (method, params = {}, tmo = 180000) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error('CDP timeout ' + method)); } }, tmo);
});
ws.onmessage = e => { const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Page.screencastFrame') { lastFrame = { data: m.params.data, at: Date.now() }; frameCount++;
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {}); }
  if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
    consoleErrs.push(m.params.args.map(a => a.value ?? a.description).join(' '));
};
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval fail');
  return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 480, height: 270, deviceScaleFactor: 1, mobile: false });
await send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 480, maxHeight: 270, everyNthFrame: 1 });
await send('Page.navigate', { url: BASE });
const state = async () => { try { return JSON.parse(await ev('window.__state?JSON.stringify(window.__state):null')); } catch { return null; } };
async function waitFor(lbl, pred, tmo = 1800000) { const t0 = Date.now(); let s, lastLog = 0;
  while (Date.now() - t0 < tmo) { s = await state();
    if (Date.now() - lastLog > 60000) { lastLog = Date.now();
      console.log('wait', lbl, ((Date.now()-t0)/1000).toFixed(0)+'s', s ? JSON.stringify({frames:s.frames,loaded:s.loaded,heroLoaded:s.heroLoaded,draws:s.draws}) : 'no __state yet', 'consoleErrs', consoleErrs.length); }
    if (s && pred(s)) { console.log(lbl, ((Date.now()-t0)/1000).toFixed(0)+'s', JSON.stringify({x:s.x,z:s.z,onFoot:s.onFoot,veh:s.vehicle,fps:s.fps,draws:s.draws,tris:s.tris,frames:s.frames})); return s; } await sleep(1000); }
  throw new Error('timeout ' + lbl + ' last=' + JSON.stringify(s)); }
await waitFor('boot', s => s.loaded && s.heroLoaded && s.frames > 5);
await sleep(3000);
console.log('consoleErrs', JSON.stringify(consoleErrs));
const sBoot = await state();
if (!sBoot?.onFoot) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyF', key: 'f', windowsVirtualKeyCode: 70 });
  await sleep(200);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyF', key: 'f', windowsVirtualKeyCode: 70 });
}
await waitFor('onFoot', s => s.onFoot, 120000);

// world-verify DISTRICTS; ford z = canalZ(-40)=3*sin(pi*-40/95)=-2.91, LOOP a=95 b=65
const DISTRICTS = [
  ['dakghar', -18, 50], ['chaupal-haveli', -2, 42], ['ford', -40, -2.9],
  ['culvert', 2, 0], ['bridge-e', 95, 0], ['field-inner', -38, -22],
  ['field-far-e', 126, -6], ['track-n', -18, 57], ['spawn-road-s', 0, 65],
];
const results = [];
async function shot(name, x, z, h) {
  const s0 = await state(); const fc0 = frameCount; const t0 = Date.now();
  await ev(`window.__shot(${x},${z},${h})`);
  let s = s0, settled = false;
  while (Date.now() - t0 < 600000) { s = await state();
    if (s && s0 && s.frames - s0.frames >= 10 && frameCount - fc0 >= 2 && lastFrame?.at > t0) { settled = true; break; }
    await sleep(400); }
  const buf = Buffer.from(lastFrame.data, 'base64');
  writeFileSync(join(OUT, `${label}-${name}.jpg`), buf);
  const st = await state();
  // Shipped-config VRAM for THIS frame: geo + tex(ex-512-shadow) +
  // shadow1024(8MB) + fb&MSAA at 1920x1080 with planRender pr. Pr is
  // derived from the FIXED plan base (61MB, mirror vram.ts
  // VRAM_BASE_MB — keep in sync), NOT from measured geo/tex, so the
  // gate still fails if the real pool grows past the base.
  // Drive49 w14: this mirror was stale w43 (base 58, shadow colour-
  // only 4MB, capture shadow subtracted at 4B/texel) while vram.ts
  // Drive34 counts shadow at 8B/texel (colour+depth) and base 61 —
  // the stale mirror overstated shipped VRAM by ~4MB (97 vs true
  // ~93 at geo25/tex35) and false-flagged OVER cap.
  // pr1080 = sqrt((96-61-8)MB/(1920*1080*16B)) ~= 0.924.
  const MB = 1024 * 1024;
  const pr1080 = Math.min(1.5, Math.sqrt((96 - 61 - 8) * MB / (1920 * 1080 * 16)));
  const fb1080 = Math.round(1920 * pr1080) * Math.round(1080 * pr1080) * 8 / MB;
  const vramShippedMB = st.vram
    ? +(st.vram.geoMB + (st.vram.texMB - 512 * 512 * 8 / MB) + 8 + 2 * fb1080).toFixed(1)
    : null;
  const rec = { label: name, district: name.replace(/-h\d+$/, ''), intent: [x, z, +h.toFixed(3)],
    settled, bytes: buf.length, fps: st.fps, draws: st.draws, tris: st.tris,
    vramMB: st.vramMB, vramShippedMB, vram: st.vram, x: st.x, z: st.z, heading: st.heading,
    cam: [st.camX, st.camY, st.camZ], onFoot: st.onFoot, surface: st.surface, frames: st.frames };
  console.log('SHOT', name, 'settled', settled, JSON.stringify(rec));
  results.push(rec);
}
for (const [name, x, z] of DISTRICTS)
  for (const deg of [0, 90, 180, 270])
    await shot(`${name}-h${deg}`, x, z, deg * Math.PI / 180);

// ---- summary vs caps (world-verify BUDGET) ----
const BUDGET = { tris: 300000, drawsAvg: 130, drawsMax: 150, vramMB: 96 };
const avg = k => results.reduce((s, f) => s + f[k], 0) / results.length;
const max = k => Math.max(...results.map(f => f[k]));
const worstTris = results.reduce((a, f) => f.tris > a.tris ? f : a);
const worstDraws = results.reduce((a, f) => f.draws > a.draws ? f : a);
console.log(`SUMMARY n=${results.length} settled=${results.filter(f => f.settled).length}/${results.length} draws avg=${avg('draws').toFixed(1)}/${BUDGET.drawsAvg} max=${max('draws')}/${BUDGET.drawsMax} (${worstDraws.label}) tris max=${max('tris')}/${BUDGET.tris} (${worstTris.label}) tris avg=${avg('tris').toFixed(0)} vramShippedMB max=${max('vramShippedMB')}/${BUDGET.vramMB}`);
for (const [name] of DISTRICTS) {
  const r = results.filter(f => f.district === name);
  console.log(`DISTRICT ${name} draws ${Math.min(...r.map(f=>f.draws))}-${Math.max(...r.map(f=>f.draws))} tris ${Math.min(...r.map(f=>f.tris))}-${Math.max(...r.map(f=>f.tris))} vramMB ${r[0].vramMB}`);
}
// Shipped-config VRAM reconstruction: measured geo + tex (tex incl
// 512 shadow =2MB at 8B/texel) -> swap in shipped shadow1024 (8MB)
// and framebuffer+MSAA (2*fb, antialias:true) at planRender pr for
// each reference viewport (fixed base 61MB mirror, as above). vram.ts
// totalMB includes MSAA (w12b), so shipped == __state.vramMB there.
const v = results[results.length - 1].vram;
const MB = 1024 * 1024;
const texExShadow = v.texMB - (512 * 512 * 8 / MB);
for (const [w, h] of [[1920, 1080], [1366, 768], [2560, 1440]]) {
  const pr = Math.max(.75, Math.min(1.5,
    Math.sqrt((96 - 61 - 8) * MB / (w * h * 16))));
  const fb = Math.round(w * pr) * Math.round(h * pr) * 8 / MB;
  const shipped = v.geoMB + texExShadow + 8 + 2 * fb;
  console.log(`VRAM shipped ${w}x${h} pr${pr.toFixed(3)}: geo=${v.geoMB} texExShadow=${texExShadow.toFixed(1)} shadow1024=8 fb+MSAA=${(2 * fb).toFixed(1)} shipped=${shipped.toFixed(1)}MB cap=${BUDGET.vramMB} ${shipped > BUDGET.vramMB ? 'OVER' : 'ok'}`);
}
writeFileSync(join(process.cwd(), `${label}-frames.json`), JSON.stringify(results, null, 1));
writeFileSync(join(process.cwd(), `${label}-manifest.json`), JSON.stringify({ label, patches, consoleErrs, exceptions, results,
  note: 'SwiftShader 480x270 capture copy (aa off, shadow512, pr1); draws/tris invariant, VRAM understated — see VRAM shipped lines; fps not representative; Gate0 unpassed' }, null, 1));
console.log('DONE consoleErrs=', consoleErrs.length, 'exceptions=', exceptions.length);
proc.kill(); server.close(); process.exit(0);
