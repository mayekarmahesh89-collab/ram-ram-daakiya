#!/usr/bin/env node
// Drive43 w09 — worst-first TRUE-CLOSEUP capture harness.
// Fixes Drive41/42-plan defects: animal "closeups" were ~4.7m rear-cam
// with hero occluding; checks were tautological (chk(...,true));
// curve/ford were static on-foot look shots presented beside physics
// claims. Here: rigid proof lens (camAt) 1.3-3.2m from the subject
// with the hero parked away, every check reads real probe state, and
// velocity frames use entry-speed injection + real held keys — or are
// labelled static+trace. Nothing is faked: pinned/injected/teleport/
// static staging is named in the manifest per shot.
//
// Hook modes (manifest.hookMode):
//  - native-proof: bundle built from source with the Drive43 w09 patch
//    (?proof=1 installs window.__stage + window.__probe43 in main.ts).
//  - inmemory-baseline: older bundle (e.g. Drive42) — the same API is
//    injected into an in-memory copy only (bundle on disk untouched),
//    minified names derived from anchors, every anchor fails loud.
// Either way the served copy also gets aa-off + frozen 512 PCF shadow
// in memory (SwiftShader survival, Drive41 history: pr=0.75 and
// screencast/framerate flags starved evaluate under parallel load).
//
// SwiftShader headless = framing/contact/presence ONLY, never feel/FPS.
// Gate0 UNPASSED. Eyeball gate (subject >=40% frame width, occlusion,
// seated-not-hovering) is recorded as eyeball:'pending' per shot for a
// human/agent visual pass — staging checks cannot see pixels.
// Exit: 0 staging ok / 3 required staging check failed / 2 anchor drift
// / 4 boot-or-calm timeout (partial manifest) / 6 low mem / 7 no Chrome.
// Usage: node capture-drive43.mjs --bundle PATH [--label drive43]
//   [--out DIR] [--only animals,side,velocity,interior]
//   [--deadline-sec 3600] [--calm-cap-sec 600] [--static-only]
//   [--shadow-off] [--force-inmemory] [--dry-run]
//   [--boot-timeout-sec 420] [--probe-timeout-ms 120000]
//   [--ranks 1,2,10,14]  (bounded worst-first subset; staging for
//   excluded ranks is skipped, manifest records only shot ranks)
//
// Drive44 w01 capture-fix: Drive43 integrator capture died at 65.3s on
// 'CDP timeout Runtime.evaluate' while the same harness on the Drive42
// bundle booted at 75.4s (w09 side3 log: probe timeout 60.7s, boot
// 76.2s, shots PASS). Root cause: probe() had a hard 30s CDP timeout,
// but first boot blocks the renderer main thread (9MB bundle parse +
// SwiftShader first frames) far longer than that under load, so every
// Runtime.evaluate queues behind the long task. Timing out client-side
// does not cancel the queued evaluate; the old loop then stacked a
// second evaluate 1.5s later and logged nothing distinguishing a slow
// boot from a dead renderer, so an outer ~65s budget killed a boot
// that would have succeeded. Fix: cheap boot probe (primitives only,
// no animalList JSON), one in-flight evaluate with a 120s per-attempt
// budget inside an explicit 420s boot budget, 15s heartbeat that
// checks Chrome-process/DevTools-HTTP liveness (browser process, not
// the blocked renderer) and classifies SLOW-BOOT vs DEAD, late CDP
// responses logged as proof the main thread freed, WS-close rejects
// pending immediately instead of serial 30s timeouts.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, loadavg } from 'node:os';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => {
  const eq = process.argv.find(x => x.startsWith(`--${k}=`));
  if (eq) return eq.slice(k.length + 3);
  const i = process.argv.indexOf('--' + k);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : d;
};
const flag = k => process.argv.includes('--' + k);
const LABEL = arg('label', 'drive43');
const OUT = resolve(arg('out', HERE));
const DEADLINE_S = +arg('deadline-sec', '3600');
const CALM_CAP_S = +arg('calm-cap-sec', '600');
const MIN_FREE_MB = +arg('min-free-mb', '400');
const DRY = flag('dry-run');
const SHADOW_OFF = flag('shadow-off');
const STATIC_ONLY = flag('static-only');
const ONLY = (arg('only', '') || '').split(',').map(s => s.trim()).filter(Boolean);
const want = n => !ONLY.length || ONLY.includes(n);
const BOOT_TIMEOUT_S = +arg('boot-timeout-sec', '420');
const PROBE_TIMEOUT_MS = +arg('probe-timeout-ms', '120000');
const RANKS = (arg('ranks', '') || '').split(',').map(s => +s.trim()).filter(Boolean);
const wantRank = r => !RANKS.length || RANKS.includes(r);
const BUNDLE = resolve(arg('bundle',
  join(HERE, '..', '..', 'drive42', 'ram-ram-gate0-drive42.html')));
mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const el = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const log = (...a) => console.log(`[${el()}]`, ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
log('load1', loadavg()[0].toFixed(2), 'bundle', BUNDLE);

if (!DRY) try {
  const availMb = Math.round(+readFileSync('/proc/meminfo', 'utf8')
    .match(/MemAvailable:\s+(\d+) kB/)?.[1] / 1024);
  log(`MemAvailable ${availMb} MB (floor ${MIN_FREE_MB} MB)`);
  if (availMb < MIN_FREE_MB) { console.error('ABORT low memory'); process.exit(6); }
} catch { /* non-Linux */ }

const srcText = readFileSync(BUNDLE, 'utf8');
const srcSha = createHash('sha256').update(srcText).digest('hex');
const NATIVE = !flag('force-inmemory') &&
  srcText.includes('__stage') && srcText.includes('__probe43');
const HOOK_MODE = NATIVE ? 'native-proof' : 'inmemory-baseline';

// ---- in-memory world variant (fail loud on anchor drift) ------------------
function buildWorld() {
  let s = srcText; const patches = [];
  const patch = (from, to, name, needle) => {
    if (typeof from === 'string') {
      const n = s.split(from).length - 1;
      if (n !== 1) { console.error(`ANCHOR FAIL ${name}: ${n} matches`); process.exit(2); }
      s = s.replace(from, to);
    } else {
      // Drive71 #14 hardening: needle need not be unique in the bundle
      // (e.g. a second light adds another .shadow.mapSize.set(); minifier
      // renames broke the old literal shadow512 anchor in Drive66+).
      // Try the regex in a bounded window around EVERY needle hit and
      // require exactly one window to match — still fail loud (exit 2)
      // on 0 or >1, never guess. Windows stay bounded: no unbounded
      // regex over the multi-MB bundle / base64 GLBs.
      const hits = [];
      for (let at = s.indexOf(needle); at >= 0; at = s.indexOf(needle, at + 1)) {
        const lo = Math.max(0, at - 96), win = s.slice(lo, at + 256);
        if (from.test(win)) hits.push([lo, win]);
      }
      if (hits.length !== 1) {
        console.error(`ANCHOR FAIL ${name}: ${hits.length} regex windows ` +
          `at needle ${JSON.stringify(needle)} (want exactly 1)`);
        process.exit(2);
      }
      const [lo, win] = hits[0];
      s = s.slice(0, lo) + win.replace(from, to) + s.slice(lo + win.length);
    }
    patches.push(name);
  };
  // Drive71 #14: was literal 'antialias:!0' (minifier/spacing brittle).
  patch(/antialias\s*:\s*(?:!0|true)/, 'antialias:!1', 'aa-off', 'antialias');
  // Drive71 #14: was literal 'const a=t.shadowMapSize...n.shadow...'
  // — minifier renamed a/n to s/i by Drive66, anchor matched 0 and
  // every capture died exit 2. Match names generically, backref the
  // size var into set(), allow const/let/var + spacing drift.
  patch(/(?:const|let|var) (\w+)\s*=\s*\w+\.shadowMapSize\s*===\s*2048\s*\?\s*2048\s*:\s*1024\s*;\s*(\w+)\.shadow\.mapSize\.set\(\1,\s*\1\)/,
    'const $1=512;$2.shadow.mapSize.set($1,$1)', 'shadow512',
    '.shadow.mapSize.set(');
  if (SHADOW_OFF) {
    patch(/(\w+)\.shadowMap\.enabled=!0;\1\.shadowMap\.type=\w+/,
      '$1.shadowMap.enabled=!1;window.__shadowDirty=()=>{}',
      'shadow-off', 'shadowMap.enabled=!0');
  } else {
    patch(/(\w+)\.shadowMap\.enabled=!0;\1\.shadowMap\.type=\w+/,
      '$1.shadowMap.enabled=!0;$1.shadowMap.type=1;' +
      '$1.shadowMap.autoUpdate=!1;$1.shadowMap.needsUpdate=!0;' +
      'window.__shadowDirty=()=>{$1.shadowMap.needsUpdate=!0}',
      'shadow-frozen-pcf', 'shadowMap.enabled=!0');
  }
  if (!NATIVE) {
    // Derive minified names from unique anchors (Drive42 bundle shape).
    const atState = s.indexOf('window.__state={x:+');
    const vName = s.slice(atState, atState + 80)
      .match(/window\.__state=\{x:\+(\w+)\.x\.toFixed\(1\)/)?.[1];
    let chaseName = null;
    for (let at = s.indexOf('/1e3,'); at >= 0 && !chaseName; at = s.indexOf('/1e3,', at + 1))
      chaseName = s.slice(Math.max(0, at - 64), at + 8)
        .match(/(\w+)\.update\(\w+,\w+\/1e3,/)?.[1] ?? null;
    // Bounded window + bounded name length: unbounded \w+ over the
    // 9MB bundle backtracks catastrophically in the base64 GLBs.
    const tail = s.slice(Math.max(0, atState - 400000));
    const animalsName = tail.match(/animals:(\w{1,8})\.stats\(\)/)?.[1];
    const birdsName = tail.match(/(\w{1,8})\.scatter\(\w{1,8}\.x,\w{1,8}\.z,16\)/)?.[1];
    const camName = tail.match(/camX:\+(\w{1,8})\.position\.x/)?.[1];
    const readoutName = tail.match(/kmh:\+(\w{1,8})\.kmh\.toFixed\(1\)/)?.[1];
    const parcelName = tail.match(/!(\w{1,8})\.visible\?-1:\(\w{1,8}\.getWorldPosition/)?.[1];
    // Render call immediately before __state: RENDER.render(SCENE,CAM)
    const before = s.slice(Math.max(0, atState - 4000), atState);
    const renders = [...before.matchAll(/(\w+)\.render\((\w+),(\w+)\)/g)];
    const lastRender = renders[renders.length - 1];
    if (!vName || !chaseName || !animalsName || !birdsName || !camName ||
        !readoutName || !parcelName || !lastRender || lastRender[3] !== camName) {
      console.error('ANCHOR FAIL inmemory names', { vName, chaseName, animalsName,
        birdsName, camName, readoutName, parcelName,
        render: lastRender?.[0] }); process.exit(2);
    }
    const renderCall = lastRender[0];
    // Proof lens override immediately before the render call.
    patch(renderCall,
      `window.__camAt43&&(${camName}.position.set(...window.__camAt43.p),` +
      `${camName}.lookAt(...window.__camAt43.t)),${renderCall}`,
      'inmemory-camat');
    // __probe43 + __stage, refreshed every frame before __state.
    // (resetInterp is not reachable minified; teleport leaves interp
    // prev stale for one frame — same limitation as Drive41 __shot.)
    const hook =
      `window.__probe43={animalList:${animalsName}.snapshot().map(a=>({id:a.id,sp:a.sp,` +
      `x:+a.x.toFixed(2),z:+a.z.toFixed(2),state:a.state,yaw:+a.yaw.toFixed(2),` +
      `pinned:a.pinned,spd:+(a.curSpd??0).toFixed(2)})),` +
      `birdList:${birdsName}.snapshot().filter(b=>b.sp==="peacock"||b.sp==="chicken"),` +
      `parcel:{x:+${parcelName}.position.x.toFixed(2),y:+${parcelName}.position.y.toFixed(2),` +
      `z:+${parcelName}.position.z.toFixed(2),visible:${parcelName}.visible},` +
      `steer:+${vName}.steer.toFixed(3),latG:+${readoutName}.latG.toFixed(3),` +
      `speedMs:+${vName}.speed.toFixed(2),gear:${readoutName}.gear,` +
      `slip:+${vName}.slip.toFixed(3),water:window.__water??null},` +
      `window.__stage={teleport:(a,b,c)=>{${vName}.x=a;${vName}.z=b;${vName}.heading=c;` +
      `${vName}.speed=0;${vName}.slideX=0;${vName}.slideZ=0;${chaseName}.yaw=c;` +
      `window.__shadowDirty&&window.__shadowDirty()},` +
      `velocity:k=>{${vName}.speed=k/3.6;${vName}.slideX=0;${vName}.slideZ=0;` +
      `${vName}.gear=k<25?2:k<45?3:k<70?4:5;return +(${vName}.speed*3.6).toFixed(1)},` +
      `camAt:(a,b,c,d,e,f)=>{window.__camAt43={p:[a,b,c],t:[d,e,f]}},` +
      `clearCam:()=>{window.__camAt43=null},` +
      `stageAnimal:(i,a,b,c)=>${animalsName}.stage(i,a,b,c),` +
      `releaseAnimal:i=>${animalsName}.release(i)},`;
    patch(`window.__state={x:+${vName}.x.toFixed(1)`,
      hook + `window.__state={x:+${vName}.x.toFixed(1)`, 'inmemory-stage+probe43');
  }
  return { text: s, patches };
}
const WORLD = buildWorld();
log('source', basename(BUNDLE), 'bytes', srcText.length, 'sha256', srcSha,
  'hookMode', HOOK_MODE, 'patches', WORLD.patches.join(','));
if (DRY) { log('DRY RUN ok: anchors match, nothing executed.'); process.exit(0); }

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(WORLD.text);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const cache = join(homedir(), '.cache/ms-playwright');
  const dirs = existsSync(cache) ? readdirSync(cache).sort().reverse() : [];
  for (const d of dirs) for (const rel of
    ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/chrome', 'chrome-linux64/chrome']) {
    const p = join(cache, d, rel);
    if (existsSync(p)) return p;
  }
  return null;
}
const CHROME = findChrome();
if (!CHROME) { console.error('no playwright chromium; set CHROME_BIN'); process.exit(7); }
log('chrome', CHROME);

const manifest = {
  label: LABEL, startedAt: new Date().toISOString(),
  source: BUNDLE, sourceFile: basename(BUNDLE), sourceSha256: srcSha,
  hookMode: HOOK_MODE, staticOnly: STATIC_ONLY,
  viewport: '640x360 pr=0.5 jpeg92->PNG', patches: WORLD.patches,
  bootTimeoutS: BOOT_TIMEOUT_S, probeTimeoutMs: PROBE_TIMEOUT_MS,
  ranks: RANKS.length ? RANKS : 'all',
  note: 'SwiftShader headless: framing/contact/presence only, NOT feel/FPS/shipped shadow quality. Gate0 unpassed. Checks gate staging, not quality. eyeball=pending means a visual pass still owes subject-size/occlusion verdicts. Staging labels: pinned=graze-in-place form shot; injected-velocity=entry speed set once, keys+physics real after; teleport=position staged; static+trace=no velocity evidence, trace numbers only.',
  results: [], status: 'running',
};
const mPath = join(OUT, `${LABEL}-manifest.json`);
// Resume/merge only within the same bundle sha + hook mode; a rerun
// must never erase earlier boots nor merge across bundles.
try {
  const prev = JSON.parse(readFileSync(mPath, 'utf8'));
  if (prev.label === LABEL && prev.sourceSha256 === srcSha &&
      prev.hookMode === HOOK_MODE &&
      Array.isArray(prev.results) && prev.results.length) {
    manifest.results = prev.results;
    manifest.resumedFrom = prev.startedAt;
    log('manifest resume: keeping', prev.results.length, 'prior results');
  }
} catch {}
const flush = () => {
  manifest.results.sort((a, b) => a.rank - b.rank);
  writeFileSync(mPath, JSON.stringify(manifest, null, 1));
};
flush();
const chk = (name, value, pass) => ({ name, value, pass: !!pass });
const pick = p => p && ({
  x: p.s?.x, z: p.s?.z, kmh: p.s?.kmh, heading: p.s?.heading, onFoot: p.s?.onFoot,
  vehicle: p.s?.vehicle, heroClip: p.s?.heroClip, opening: p.s?.opening,
  dlg: p.s?.dlg, entry: p.s?.entry,
  cam: [p.s?.camX, p.s?.camY, p.s?.camZ], camProof: p.s?.camProof,
  groundY: p.s?.groundY, footY: p.s?.footY, surface: p.s?.surface,
  animals: p.s?.animals, frames: p.s?.frames, simT: p.s?.simT,
  draws: p.s?.draws, tris: p.s?.tris, fpsSwiftShaderOnly: p.s?.fps,
  heroLoaded: p.s?.heroLoaded, loaded: p.s?.loaded, loadErrors: p.s?.loadErrors,
  seatedErr: p.s?.seatedErr, contactErr: p.s?.contactErr,
  steer: p.p43?.steer ?? p.s?.steer, latG: p.p43?.latG ?? p.s?.latG,
  speedMs: p.p43?.speedMs ?? p.s?.speedMs, gear: p.p43?.gear ?? p.s?.gear,
  slip: p.p43?.slip ?? p.s?.slip, parcel: p.p43?.parcel ?? null,
  water: p.p43?.water ?? p.w ?? null,
  b5foot: p.b, mission: p.m,
});
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function runLoad({ query, width = 640, height = 360, body }) {
  const userDir = `/tmp/cap-d43-${Date.now()}`;
  const proc = spawn(CHROME, ['--no-sandbox', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--mute-audio',
    '--disable-extensions', '--renderer-process-limit=1',
    '--remote-debugging-port=0', `--user-data-dir=${userDir}`,
    `--window-size=${width},${height}`,
    'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const loadT0 = Date.now();
  const ctx = { consoleErrs: [], exceptions: [], bootSec: null };
  try {
    let dbg = null, errTail = '';
    proc.stderr.on('data', d => {
      errTail = (errTail + d).slice(-2000);
      const m = String(d).match(/DevTools listening on ws:\/\/127\.0\.0.1:(\d+)/);
      if (m) dbg = +m[1];
    });
    for (let i = 0; i < 150 && !dbg; i++) await sleep(200);
    if (!dbg) throw new Error('no DevTools port: ' + errTail);
    const targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json();
    const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
    let wsOpened = false;
    await Promise.race([
      new Promise((r, j) => { ws.onopen = () => { wsOpened = true; r(); }; ws.onerror = j; }),
      sleep(30000).then(() => { if (!wsOpened) throw new Error('WS open timeout'); }),
    ]);
    let id = 0; const pending = new Map(); const tombstones = new Map();
    let wsClosed = false;
    const send = (method, params = {}, tmo = 120000) => new Promise((res, rej) => {
      if (wsClosed) { rej(new Error('CDP DEAD: websocket closed before ' + method)); return; }
      const i = ++id; const sentAt = Date.now();
      const timer = setTimeout(() => {
        if (pending.delete(i)) {
          // Client timeout does NOT cancel the queued CDP command; keep
          // a tombstone so its late response is logged (main thread
          // freed = slow, not dead) instead of silently discarded.
          tombstones.set(i, { method, sentAt });
          rej(new Error(`CDP timeout ${method} after ${tmo}ms (command may still be queued in renderer)`));
        }
      }, tmo);
      pending.set(i, { res, rej, timer, method, sentAt });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    ws.onclose = () => {
      wsClosed = true;
      for (const [i, p] of pending) {
        clearTimeout(p.timer);
        p.rej(new Error(`CDP DEAD: websocket closed during ${p.method}`));
        pending.delete(i);
      }
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); clearTimeout(p.timer);
        pending.delete(m.id); p.res(m);
      } else if (m.id && tombstones.has(m.id)) {
        const t = tombstones.get(m.id); tombstones.delete(m.id);
        log(`late CDP response ${t.method} after ${((Date.now() - t.sentAt) / 1000).toFixed(1)}s ` +
          '(renderer main thread freed; that was slow, not dead)');
      }
      if (m.method === 'Runtime.exceptionThrown' && ctx.exceptions.length < 10)
        ctx.exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' && ctx.consoleErrs.length < 10)
        ctx.consoleErrs.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    };
    const ev = async (expr, tmo = PROBE_TIMEOUT_MS) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, tmo);
      if (r.result?.exceptionDetails)
        throw new Error(r.result.exceptionDetails.exception?.description || 'eval fail');
      return r.result?.result?.value;
    };
    const probe = async (tmo = PROBE_TIMEOUT_MS, quiet = false) => {
      try {
        return JSON.parse(await ev(
          'window.__state?JSON.stringify({s:window.__state,b:window.__b5foot||null,' +
          'm:window.__mission||null,p43:window.__probe43||null,w:window.__water||null,' +
          'stage:typeof window.__stage}):null', tmo));
      } catch (e) {
        if (!quiet) log('probe() failed:', e.message);
        ctx.lastProbeErr = e.message; return null;
      }
    };
    // Cheap boot probe: primitives only. The full probe stringifies
    // __state+__probe43 (animal/bird lists) — pointless before boot and
    // extra main-thread work exactly when the thread is the bottleneck.
    const bootProbe = async tmo => {
      const r = await ev(
        "(()=>{const s=window.__state;return s?[s.loaded?1:0,s.heroLoaded?1:0," +
        "s.frames|0,typeof window.__stage,s.onFoot?1:0,s.opening||''," +
        "JSON.stringify(s.camProof||null)].join('|'):'nostate|'+document.readyState})()",
        tmo);
      if (typeof r !== 'string' || r.startsWith('nostate'))
        return { ready: false, detail: String(r) };
      const [loaded, hero, frames, stage, onFoot, opening, camProof] = r.split('|');
      return { ready: loaded === '1' && hero === '1' && +frames >= 3,
        loaded: loaded === '1', heroLoaded: hero === '1', frames: +frames,
        stage, onFoot: onFoot === '1', opening,
        camProof: JSON.parse(camProof || 'null') };
    };
    ctx.bootProbe = bootProbe;
    ctx.chromeAlive = async () => {
      if (proc.exitCode !== null) return `chrome exited code=${proc.exitCode}`;
      try {
        const r = await fetch(`http://127.0.0.1:${dbg}/json/version`,
          { signal: AbortSignal.timeout(3000) });
        return r.ok ? 'chrome+devtools-http alive' : `devtools-http ${r.status}`;
      } catch (e) { return 'devtools-http unreachable: ' + e.message; }
    };
    const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68],
      KeyE: ['e', 69], KeyF: ['f', 70], Digit1: ['1', 49], Digit2: ['2', 50],
      Digit3: ['3', 51], Digit4: ['4', 52], Digit5: ['5', 53], Digit6: ['6', 54] };
    const key = async (code, down) => {
      const [k, vk] = KEYS[code];
      await send('Input.dispatchKeyEvent',
        { type: down ? 'keyDown' : 'keyUp', code, key: k, windowsVirtualKeyCode: vk }, 60000);
    };
    const tap = async code => { await key(code, true); await sleep(300); await key(code, false); };
    ctx.ev = ev; ctx.probe = probe; ctx.key = key; ctx.tap = tap;
    ctx.stage = {
      teleport: (x, z, h) => ev(`window.__stage.teleport(${x},${z},${h})`),
      velocity: kmh => ev(`window.__stage.velocity(${kmh})`),
      camAt: (px, py, pz, tx, ty, tz) =>
        ev(`window.__stage.camAt(${px},${py},${pz},${tx},${ty},${tz})`),
      clearCam: () => ev('window.__stage.clearCam()'),
      stageAnimal: (id, x, z, yaw) =>
        ev(`window.__stage.stageAnimal(${JSON.stringify(id)},${x},${z},${yaw})`),
      releaseAnimal: id =>
        ev(`window.__stage.releaseAnimal(${JSON.stringify(id)})`),
    };
    ctx.waitFor = async (desc, fn, capMs = 180000) => {
      const wT0 = Date.now(); let p = null, lastBeat = 0;
      while (Date.now() - wT0 < capMs && (Date.now() - t0) / 1000 < DEADLINE_S) {
        const remain = capMs - (Date.now() - wT0);
        p = await probe(Math.max(5000, Math.min(PROBE_TIMEOUT_MS, remain)), true);
        if (p && fn(p)) { log('waitFor ok:', desc,
          `simT=${p.s.simT} kmh=${p.s.kmh} x=${p.s.x} z=${p.s.z}`); return p; }
        if (Date.now() - lastBeat > 30000) {
          lastBeat = Date.now();
          log(`waitFor pending: ${desc} elapsed=${((Date.now() - wT0) / 1000).toFixed(0)}s/` +
            `${(capMs / 1000).toFixed(0)}s lastSimT=${p?.s?.simT ?? 'n/a'} ` +
            `lastProbeErr=${ctx.lastProbeErr || 'none'}`);
        }
        await sleep(1500);
      }
      log('waitFor TIMEOUT:', desc, 'last', JSON.stringify(pick(p)),
        'lastProbeErr', ctx.lastProbeErr || 'none');
      return p;
    };
    ctx.waitCamStable = async (capMs = 240000) => {
      let prev = null, stable = 0, p = null; const wT0 = Date.now();
      while (Date.now() - wT0 < capMs && (Date.now() - t0) / 1000 < DEADLINE_S) {
        p = await probe(Math.max(5000,
          Math.min(PROBE_TIMEOUT_MS, capMs - (Date.now() - wT0))), true);
        if (p?.s) {
          const cam = [p.s.camX, p.s.camY, p.s.camZ];
          if (prev && Math.hypot(cam[0] - prev[0], cam[1] - prev[1], cam[2] - prev[2]) < 0.02) stable++;
          else stable = 0;
          prev = cam;
          if (stable >= 2) break;
        }
        await sleep(1000);
      }
      return p;
    };
    ctx.shoot = async (rank, name, note, checksFn, optional = false) => {
      if (!wantRank(rank)) {
        log('SKIP rank', rank, name, '(--ranks filter)');
        return { rank, name, file: null, pass: true, skipped: true,
          checks: [], state: null };
      }
      await ev('window.__shadowDirty&&window.__shadowDirty()').catch(() => {});
      // JPEG capture (Drive41-proven): PNG captureScreenshot timed
      // out 240s+180s on SwiftShader under load (Drive43 baseline
      // attempt 1, zero frames). Transcode to PNG locally after;
      // manifest via records exactly that. No PNG, no fake extension.
      let buf = null, via = 'captureScreenshot-jpeg92';
      try {
        const r = await send('Page.captureScreenshot',
          { format: 'jpeg', quality: 92, fromSurface: true }, 150000);
        if (r.result?.data) buf = Buffer.from(r.result.data, 'base64');
      } catch (e) { log('captureScreenshot failed:', e.message); }
      if (!buf) {
        via = 'captureScreenshot-jpeg92-retry';
        await sleep(3000);
        const r = await send('Page.captureScreenshot',
          { format: 'jpeg', quality: 92, fromSurface: true }, 120000);
        if (!r.result?.data) throw new Error('no frame for ' + name);
        buf = Buffer.from(r.result.data, 'base64');
      }
      let file = `${LABEL}-${String(rank).padStart(2, '0')}-${name}.jpg`;
      writeFileSync(join(OUT, file), buf);
      const pngFile = file.replace(/\.jpg$/, '.png');
      const tc = spawnSync('python3', ['-c',
        'import sys;from PIL import Image;' +
        'Image.open(sys.argv[1]).save(sys.argv[2])',
        join(OUT, file), join(OUT, pngFile)], { timeout: 60000 });
      if (tc.status === 0 && existsSync(join(OUT, pngFile))) {
        file = pngFile; via += '->png-transcode(PIL)';
        buf = readFileSync(join(OUT, file));
      } else log('PNG transcode unavailable, keeping JPEG:', file);
      const p = await probe();
      const checks = checksFn(p);
      const rec = {
        rank, name, file, note, optional, eyeball: 'pending',
        capturedAt: new Date().toISOString(),
        elapsedS: +((Date.now() - t0) / 1000).toFixed(1),
        bytes: buf.length, via, bootSec: ctx.bootSec, hookMode: HOOK_MODE,
        pass: checks.every(c => c.pass), checks, state: pick(p),
        consoleErrs: ctx.consoleErrs, exceptions: ctx.exceptions,
      };
      manifest.results = manifest.results.filter(r => r.rank !== rank);
      manifest.results.push(rec); flush();
      log(rec.pass ? 'PASS' : 'FAIL', file,
        checks.map(c => `${c.name}=${c.value}${c.pass ? '' : ' ✗'}`).join(' '));
      return rec;
    };
    ctx.missed = (rank, name, note, reason, optional = true) => {
      if (!wantRank(rank)) { log('SKIP rank', rank, name, '(--ranks filter)'); return null; }
      const rec = { rank, name, file: null, note, optional,
        eyeball: 'n/a-missed', capturedAt: new Date().toISOString(),
        elapsedS: +((Date.now() - t0) / 1000).toFixed(1),
        bootSec: ctx.bootSec, hookMode: HOOK_MODE, pass: false,
        checks: [chk('captured', reason, false)], state: null,
        consoleErrs: ctx.consoleErrs, exceptions: ctx.exceptions };
      manifest.results = manifest.results.filter(r => r.rank !== rank);
      manifest.results.push(rec); flush();
      log('MISSED', rank, name, reason);
      return rec;
    };
    await send('Runtime.enable', {}, 60000);
    await send('Page.enable', {}, 60000);
    await send('Emulation.setDeviceMetricsOverride',
      { width, height, deviceScaleFactor: 1, mobile: false }, 60000);
    const url = `http://127.0.0.1:${PORT}/?${query}`;
    log('load', url, `bootBudget=${BOOT_TIMEOUT_S}s probeTimeout=${PROBE_TIMEOUT_MS}ms`);
    await send('Page.navigate', { url }, 60000);
    // Boot wait: ONE in-flight cheap probe at a time (never stack
    // evaluates behind a blocked main thread), long per-attempt
    // budget, heartbeat liveness via the browser process so a slow
    // boot is visibly SLOW-BOOT, not indistinguishable from dead.
    const waitT0 = Date.now(); let bp = null, attempt = 0, lastErr = 'none';
    const heartbeat = setInterval(async () => {
      let avail = '?';
      try { avail = Math.round(+readFileSync('/proc/meminfo', 'utf8')
        .match(/MemAvailable:\s+(\d+) kB/)?.[1] / 1024); } catch {}
      log(`boot heartbeat: elapsed=${((Date.now() - waitT0) / 1000).toFixed(0)}s/` +
        `${BOOT_TIMEOUT_S}s attempt=${attempt} ${await ctx.chromeAlive()} ` +
        `load1=${loadavg()[0].toFixed(2)} MemAvailable=${avail}MB ` +
        `exceptions=${ctx.exceptions.length} lastErr=${lastErr} ` +
        '(SLOW-BOOT if chrome alive; renderer main thread busy)');
    }, 15000);
    try {
      while ((Date.now() - waitT0) / 1000 < BOOT_TIMEOUT_S &&
             (Date.now() - t0) / 1000 < DEADLINE_S) {
        if (proc.exitCode !== null)
          throw new Error(`boot DEAD: chrome exited code=${proc.exitCode}`);
        attempt++;
        const remainMs = BOOT_TIMEOUT_S * 1000 - (Date.now() - waitT0);
        try {
          bp = await bootProbe(Math.max(5000, Math.min(PROBE_TIMEOUT_MS, remainMs)));
          lastErr = 'none';
        } catch (e) {
          lastErr = e.message; bp = null;
          if (/CDP DEAD/.test(e.message)) throw new Error('boot DEAD: ' + e.message);
          log(`boot probe attempt ${attempt} not answered (${e.message}); ` +
            `${await ctx.chromeAlive()} — retrying within boot budget, not aborting`);
          await sleep(2000); continue;
        }
        if (bp?.ready) {
          ctx.bootSec = +((Date.now() - loadT0) / 1000).toFixed(1);
          log('boot loaded+hero at', ctx.bootSec + 's frames', bp.frames,
            'onFoot', bp.onFoot, 'opening', bp.opening, 'stage', bp.stage,
            'camProof', JSON.stringify(bp.camProof), `attempts=${attempt}`);
          break;
        }
        await sleep(1500);
      }
    } finally { clearInterval(heartbeat); }
    if (!ctx.bootSec)
      throw new Error(`boot timeout after ${BOOT_TIMEOUT_S}s ` +
        `(attempts=${attempt}, ${await ctx.chromeAlive()}, ` +
        `exceptions=${JSON.stringify(ctx.exceptions)}, lastErr=${lastErr}, ` +
        `lastBootProbe=${JSON.stringify(bp)})`);
    if (bp.stage !== 'object')
      throw new Error(`__stage hook missing at runtime (typeof=${bp.stage}, hookMode=${HOOK_MODE})`);
    await body(ctx);
    ws.close();
  } finally {
    try { process.kill(-proc.pid, 'SIGKILL'); } catch { try { proc.kill('SIGKILL'); } catch {} }
    try { rmSync(userDir, { recursive: true, force: true }); } catch {}
  }
}

// Side-profile proof lens for a subject at (x,z) facing yaw:
// camera on the subject's left flank, dist metres away.
function sideCam(x, z, yaw, dist, camY, lookY) {
  const lx = Math.cos(yaw), lz = -Math.sin(yaw); // left normal
  return [x + lx * dist, camY, z + lz * dist, x, lookY, z];
}
// Distance from point (px,pz) to segment (ax,az)-(bx,bz): lens corridor
// occlusion check for known probe entities (animals/parcel/hero).
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
const animalOf = (p, id) => (p?.p43?.animalList || []).find(a => a.id === id);
const speciesOf = (p, sp) => (p?.p43?.animalList || []).filter(a => a.sp === sp);

// ---- boot 1: animals true closeups (worst first) ---------------------------
async function animalsStage() {
  await runLoad({
    query: 'fresh&pr=0.5&proof=1',
    body: async ctx => {
      // Hero parks at spawn; proof lens does the approaching so the
      // hero never occludes or flushes the subject.
      // Drive45 w01: validate the lens ACTUALLY arrived before shooting.
      // Drive44 cow-close shot a brown wall interior (camDist 18.84 vs
      // <=3.2, pinned=true): waitCamStable only proved the camera had
      // stopped moving — at ~0.3 SwiftShader fps, repeated stale probes
      // fake "stable" before any frame renders with the new lens, and a
      // dialogue/interior/chase camera parked elsewhere is also stable.
      // Buffalo-close lens sat in the Dakghar porch (opening spot
      // -21.3,51.2, cam ~-20.9,48.2) occluded by building/parcel/pillar.
      // Fix: stage every closeup subject on open south ground (z=60,
      // clear of Dakghar/house-a-ne/house-b-nw footprints), then per
      // attempt re-pin + re-aim and require, on a probe whose frame
      // counter advanced past the camAt: cam within 0.4m of the asked
      // pose, camDist<=dist+0.4, subject pinned at the staged spot,
      // dlg closed, and no other animal/parcel/hero in the lens
      // corridor. Retry other flank, then offset spot; if the lens
      // never validates, record missed — never shoot the wall.
      const closeAnimal = async (rank, name, id, dist, camY, lookY, note, spot) => {
        if (!wantRank(rank)) { log('SKIP rank', rank, name, '(--ranks filter)'); return; }
        let validated = null, lastWhy = 'no attempt';
        for (let attempt = 0; attempt < 3 && !validated; attempt++) {
          const sx = spot[0], sz = spot[1] + (attempt === 2 ? 4 : 0);
          const okStage = await ctx.stage.stageAnimal(id, sx, sz, Math.PI / 2);
          log('stageAnimal', id, okStage, 'at', sx, sz, 'attempt', attempt + 1);
          let p = await ctx.probe();
          let a = animalOf(p, id);
          if (!a) { lastWhy = `${id} absent from probe43`; continue; }
          const frames0 = p?.s?.frames ?? 0;
          // attempt 1: right flank (negated dist flips the left normal)
          const pose = sideCam(sx, sz, Math.PI / 2,
            attempt === 1 ? -dist : dist, camY, lookY);
          await ctx.stage.camAt(...pose);
          const capMs = 90000, wT0 = Date.now();
          while (Date.now() - wT0 < capMs && (Date.now() - t0) / 1000 < DEADLINE_S) {
            p = await ctx.probe(30000, true);
            a = animalOf(p, id);
            if (p?.s && a) {
              const camErr = Math.hypot(p.s.camX - pose[0],
                p.s.camY - pose[1], p.s.camZ - pose[2]);
              const camD = Math.hypot(p.s.camX - a.x, p.s.camZ - a.z);
              const spotErr = Math.hypot(a.x - sx, a.z - sz);
              const blockers = (p.p43?.animalList || [])
                .filter(o => o.id !== id &&
                  segDist(o.x, o.z, pose[0], pose[2], a.x, a.z) < 0.8)
                .map(o => o.id);
              if (p.p43?.parcel?.visible &&
                  segDist(p.p43.parcel.x, p.p43.parcel.z,
                    pose[0], pose[2], a.x, a.z) < 0.6) blockers.push('parcel');
              if (segDist(p.s.x, p.s.z, pose[0], pose[2], a.x, a.z) < 1.0)
                blockers.push('hero');
              lastWhy = `frames ${p.s.frames}>${frames0} camErr=${camErr.toFixed(2)} ` +
                `camDist=${camD.toFixed(2)} spotErr=${spotErr.toFixed(2)} ` +
                `pinned=${a.pinned} dlg=${p.s.dlg ?? 'null'} blockers=[${blockers}]`;
              if ((p.s.frames ?? 0) > frames0 && camErr <= 0.4 &&
                  camD <= dist + 0.4 && spotErr <= 0.5 && a.pinned &&
                  !p.s.dlg && !blockers.length) { validated = p; break; }
              // Corridor blocked by a known entity: other flank/spot
              // may clear it; waiting will not move a pinned neighbour.
              if (blockers.length && camErr <= 0.4) break;
            }
            await sleep(1500);
          }
          log('closeAnimal', name, 'attempt', attempt + 1,
            validated ? 'lens validated' : 'NOT validated:', lastWhy);
        }
        if (!validated) {
          ctx.missed(rank, name, note,
            `lens never validated in 3 attempts (last: ${lastWhy})`, false);
          return;
        }
        await ctx.shoot(rank, name, note, p2 => {
          const a2 = animalOf(p2, id);
          const camD = a2 ? Math.hypot(p2.s.camX - a2.x, p2.s.camZ - a2.z) : 99;
          const heroD = a2 ? dist2(p2.s, a2) : 0;
          return [
            chk('subject', a2 ? `${a2.id} ${a2.sp}` : null, !!a2),
            chk('subject state', a2?.state, a2 && a2.state !== 'flee' && a2.state !== 'dodge'),
            chk('subject pinned', a2?.pinned, a2?.pinned === true),
            chk(`camDist<=${dist + 0.4}`, +camD.toFixed(2), camD <= dist + 0.4),
            chk('heroDist>=3 (no occlusion/flush)', +heroD.toFixed(1), heroD >= 3),
            chk('hero onFoot idle kmh<1', p2?.s?.kmh, p2?.s?.onFoot && p2.s.kmh < 1),
            chk('dlg closed', p2?.s?.dlg, !p2?.s?.dlg),
            chk('fleeing count', p2?.s?.animals?.fleeing, (p2?.s?.animals?.fleeing ?? 99) === 0),
          ];
        });
      };
      // All closeups staged on open south ground z=60, 4m apart
      // (Drive45 w01: buffalo/horse opening spots put the lens in the
      // Dakghar porch; hero spawn -16.2,54 stays >=6m from every
      // subject, behind the z~57 lens line). Worst first.
      for (const [rank, name, id, x, dist, camY, lookY] of [
        [1, 'buffalo-close', 'buffalo-0', -16, 3.0, 1.15, 0.85],
        [2, 'horse-close', 'horse-1', -20, 3.2, 1.3, 1.0],
        [3, 'cow-close', 'cow-0', -12, 2.8, 1.1, 0.8],
        [4, 'goat-close', 'goat-0', -8, 1.4, 0.65, 0.45],
        [5, 'dog-close', 'dog-0', -4, 1.3, 0.55, 0.35],
      ]) {
        await closeAnimal(rank, name, id, dist, camY, lookY,
          `pinned graze form shot (stageAnimal ${x},60 open ground, ` +
          `lens validated pre-shot); proof lens ${dist}m`, [x, 60]);
      }
      // Gait frames: release and track with the proof lens until the
      // animal actually walks. Optional: a graze-only outcome is a
      // recorded miss, never relabelled as gait proof.
      for (const [rank, name, id, dist, camY, lookY] of [
        [6, 'goat-walk', 'goat-0', 1.6, 0.65, 0.45],
        [7, 'dog-walk', 'dog-0', 1.5, 0.55, 0.35],
      ]) {
        if (!wantRank(rank)) { log('SKIP rank', rank, name, '(--ranks filter)'); continue; }
        await ctx.stage.releaseAnimal(id);
        const wT0 = Date.now(); let shot = false;
        while (Date.now() - wT0 < 90000 && (Date.now() - t0) / 1000 < DEADLINE_S) {
          const p = await ctx.probe();
          const a = animalOf(p, id);
          if (!a) break;
          await ctx.stage.camAt(...sideCam(a.x, a.z, a.yaw, dist, camY, lookY));
          if (a.state === 'walk' && a.spd > 0.15) {
            await ctx.shoot(rank, name,
              'released, proof lens tracking; real wander gait', p2 => {
                const a2 = animalOf(p2, id);
                const camD = a2 ? Math.hypot(p2.s.camX - a2.x, p2.s.camZ - a2.z) : 99;
                return [
                  chk('subject state walk', a2?.state, a2?.state === 'walk'),
                  chk('subject spd>0.1', a2?.spd, (a2?.spd ?? 0) > 0.1),
                  chk('subject not pinned', a2?.pinned, a2?.pinned === false),
                  chk(`camDist<=${dist + 0.7}`, +camD.toFixed(2), camD <= dist + 0.7),
                ];
              }, true);
            shot = true; break;
          }
          await sleep(700);
        }
        if (!shot) ctx.missed(rank, name, 'released gait attempt',
          'no walk state within 90s wall (SwiftShader sim is slow)', true);
      }
      // Birds: hero must stay >=6m away (on-foot flush radius 5m).
      const closeBird = async (rank, name, sp, dist, camY, lookY, heroPark) => {
        if (!wantRank(rank)) { log('SKIP rank', rank, name, '(--ranks filter)'); return; }
        await ctx.stage.teleport(heroPark[0], heroPark[1], 0);
        await sleep(1500);
        let p = await ctx.probe();
        const birds = (p?.p43?.birdList || [])
          .filter(b => b.sp === sp && b.state === 'ground' && !b.flee)
          .sort((a, b) => dist2(p.s, b) - dist2(p.s, a)); // farthest from hero first
        const b = birds[0];
        if (!b) { ctx.missed(rank, name, 'ground bird closeup',
          `no ground ${sp} in probe43`, false); return; }
        await ctx.stage.camAt(...sideCam(b.x, b.z, b.yaw, dist, camY, lookY));
        await ctx.waitCamStable(120000);
        await ctx.shoot(rank, name,
          `proof lens ${dist}m; hero parked ${heroPark} (flush radius)`, p2 => {
            const near = (p2?.p43?.birdList || [])
              .filter(x => x.sp === sp)
              .sort((a2, b2) => Math.hypot(p2.s.camX - a2.x, p2.s.camZ - a2.z) -
                Math.hypot(p2.s.camX - b2.x, p2.s.camZ - b2.z))[0];
            const camD = near ? Math.hypot(p2.s.camX - near.x, p2.s.camZ - near.z) : 99;
            const heroD = near ? dist2(p2.s, near) : 0;
            return [
              chk('nearest bird state', near?.state, near?.state === 'ground'),
              chk('nearest bird flee', near?.flee, near?.flee === false),
              chk(`camDist<=${dist + 0.5}`, +camD.toFixed(2), camD <= dist + 0.5),
              chk('heroDist>=6 (no flush)', +heroD.toFixed(1), heroD >= 6),
              chk('display/variant', near ? `${near.display}/${near.variant}` : null, !!near),
            ];
          });
      };
      await closeBird(8, 'peacock-close', 'peacock', 2.0, 0.75, 0.45, [-16.2, 54]);
      await closeBird(9, 'chicken-close', 'chicken', 1.4, 0.5, 0.3, [-30, 62]);
      await ctx.stage.clearCam();
    },
  });
}

// ---- boot 2: side walk + pickup grasp --------------------------------------
async function sideStage() {
  await runLoad({
    query: 'fresh&pr=0.5&proof=1&cam=side,4.2',
    body: async ctx => {
      let p0 = await ctx.probe();
      for (let i = 0; i < 2 && !p0?.s?.onFoot; i++) {
        await ctx.tap('KeyF');
        p0 = await ctx.waitFor('onFoot after F', p => p.s.onFoot, 120000);
      }
      if (!p0?.s?.onFoot) throw new Error('dismount failed: still mounted');
      const walkChecks = extra => p => [
        chk('camProof side/4.2', JSON.stringify(p?.s?.camProof),
          p?.s?.camProof?.label === 'side' && p.s.camProof.dist === 4.2),
        chk('heroClip Walk_Loop', p?.s?.heroClip, p?.s?.heroClip === 'Walk_Loop'),
        chk('b5.gait Walk_Loop', p?.b?.gait, p?.b?.gait === 'Walk_Loop'),
        chk('b5.effSpeed>=0.8', p?.b?.effSpeed, (p?.b?.effSpeed ?? 0) >= 0.8),
        chk('kmh displacement>=2.5', p?.s?.kmh, p?.s?.kmh >= 2.5),
        chk('b5.slidePct<=15', p?.b?.slidePct, (p?.b?.slidePct ?? 99) <= 15),
        chk('b5.clampHit=false', p?.b?.clampHit, p?.b?.clampHit === false),
        chk('plantW', JSON.stringify(p?.b?.plantW),
          Array.isArray(p?.b?.plantW) && Math.max(...p.b.plantW) > 0.8),
        chk('cadenceSpm recorded', p?.b?.cadenceSpm, (p?.b?.cadenceSpm ?? 0) > 0),
        chk('dlg closed', p?.s?.dlg, !p?.s?.dlg),
        ...extra(p),
      ];
      // Plain walk a/b, south runway heading 0 (+z), clear of props z>=52.8.
      await ctx.stage.teleport(-16.2, 50.5, 0);
      await ctx.waitCamStable();
      await ctx.key('KeyW', true);
      await ctx.waitFor('walk Walk_Loop eff>=0.8 z>=53',
        p => p.s.heroClip === 'Walk_Loop' && (p.b?.effSpeed ?? 0) >= 0.8 && p.s.z >= 53,
        120000);
      const recA = await ctx.shoot(10, 'walk-a', 'plain walk, side proof cam 4.2m',
        walkChecks(p => [chk('carrying=false', p?.m?.carrying,
          p?.m?.carrying === false)]));
      const pA = await ctx.probe();
      await ctx.waitFor('walk +0.65 sim-s (half cycle, opposite foot)',
        p => p.s.simT >= (pA?.s?.simT ?? 0) + 0.65, 90000);
      const recB = await ctx.shoot(11, 'walk-b', 'plain walk, +0.65 sim-s from walk-a',
        walkChecks(() => []));
      const plantSide = r => {
        const w = r.state?.b5foot?.plantW;
        return Array.isArray(w) ? (w[0] > w[1] ? 'L' : 'R') : null;
      };
      recB.checks.push(chk('opposite planted foot vs walk-a',
        `${plantSide(recA)}->${plantSide(recB)}`,
        plantSide(recA) && plantSide(recB) && plantSide(recA) !== plantSide(recB)));
      recB.pass = recB.checks.every(c => c.pass); flush();
      await ctx.key('KeyW', false);
      // Pickup E sequence.
      await ctx.stage.teleport(-16.9, 50.7, Math.PI);
      await ctx.waitCamStable();
      await ctx.waitFor('pickup staging kmh<1 carrying=false',
        p => p.s.kmh < 1 && p.m && !p.m.carrying, 60000);
      await ctx.shoot(12, 'pickup-before-e', 'teleport staging facing parcel', p => [
        chk('onFoot', p?.s?.onFoot, p?.s?.onFoot),
        chk('carrying=false', p?.m?.carrying, p?.m && !p.m.carrying),
        chk('hero at staging', `${p?.s?.x},${p?.s?.z}`,
          Math.hypot(p.s.x - -16.9, p.s.z - 50.7) < 1.0),
        chk('b5.carryW<0.1', p?.b?.carryW, (p?.b?.carryW ?? 9) < 0.1),
        chk('parcel visible', p?.p43?.parcel?.visible, p?.p43?.parcel?.visible === true),
        chk('dlg closed', p?.s?.dlg, !p?.s?.dlg),
      ]);
      await ctx.tap('KeyE');
      // Mid-lift attempt: poll fast, shoot inside 0.3<carryW<0.7.
      let midShot = !wantRank(13);
      const mT0 = Date.now();
      while (Date.now() - mT0 < 60000 && (Date.now() - t0) / 1000 < DEADLINE_S) {
        const p = await ctx.probe();
        const cw = p?.b?.carryW ?? 0;
        if (p?.m?.carrying && cw > 0.3 && cw < 0.7) {
          await ctx.shoot(13, 'pickup-mid-lift', 'real E lift, no teleport', p2 => [
            chk('carrying=true', p2?.m?.carrying, p2?.m?.carrying),
            chk('0.3<carryW<0.7', p2?.b?.carryW,
              (p2?.b?.carryW ?? 0) > 0.3 && (p2?.b?.carryW ?? 9) < 0.7),
          ], true);
          midShot = true; break;
        }
        if (p?.m?.carrying && cw >= 0.9) break;
        await sleep(250);
      }
      if (!midShot) ctx.missed(13, 'pickup-mid-lift', 'real E lift attempt',
        'carryW window missed at SwiftShader fps (never faked)', true);
      await ctx.waitFor('carrying=true carryW>=0.9',
        p => p.m?.carrying && (p.b?.carryW ?? 0) >= 0.9, 90000);
      // Grasp closeup: proof lens 1.15m from the parcel, side-front.
      const pG = await ctx.probe();
      const par = pG?.p43?.parcel;
      if (par) {
        const h = pG.s.heading;
        const fx = Math.sin(h), fz = Math.cos(h);
        const lx = Math.cos(h), lz = -Math.sin(h);
        await ctx.stage.camAt(par.x + lx * 0.95 + fx * 0.55, par.y + 0.25,
          par.z + lz * 0.95 + fz * 0.55, par.x, par.y, par.z);
        await ctx.waitCamStable(120000);
      }
      await ctx.shoot(14, 'grasp-carry-idle-close',
        'proof lens ~1.1m from parcel; hands/parcel contact', p => {
          const camD = p?.p43?.parcel
            ? Math.hypot(p.s.camX - p.p43.parcel.x, p.s.camY - p.p43.parcel.y,
                p.s.camZ - p.p43.parcel.z) : 99;
          return [
            chk('carrying=true', p?.m?.carrying, p?.m?.carrying),
            chk('b5.carryW>=0.9', p?.b?.carryW, (p?.b?.carryW ?? 0) >= 0.9),
            chk('b5.handParcelMm<=150', p?.b?.handParcelMm,
              (p?.b?.handParcelMm ?? 9999) <= 150),
            chk('b5.handParcelExcessMm<=40 (field must exist)',
              p?.b?.handParcelExcessMm,
              p?.b?.handParcelExcessMm !== undefined &&
              p.b.handParcelExcessMm >= 0 && p.b.handParcelExcessMm <= 40),
            chk('b5.carryErrMm<=20', p?.b?.carryErrMm,
              (p?.b?.carryErrMm ?? 9999) >= 0 && p.b.carryErrMm <= 20),
            chk('camDistToParcel<=1.35', +camD.toFixed(2), camD <= 1.35),
            chk('onFoot kmh<1', p?.s?.kmh, p?.s?.onFoot && p.s.kmh < 1),
          ];
        });
      await ctx.stage.clearCam();
      if (!wantRank(15) && !wantRank(16)) {
        log('SKIP ranks 15,16 carry-walk (--ranks filter)'); return;
      }
      // Carry-walk a/b south runway.
      const pc = await ctx.probe();
      await ctx.stage.teleport(pc.s.x, pc.s.z, 0);
      await ctx.waitCamStable();
      await ctx.key('KeyW', true);
      await ctx.waitFor('carry-walk Walk_Loop eff>=0.8 z>=52.8',
        p => p.m?.carrying && p.s.heroClip === 'Walk_Loop' &&
          (p.b?.effSpeed ?? 0) >= 0.8 && p.s.z >= 52.8, 120000);
      const carryExtra = p => [
        chk('carrying=true', p?.m?.carrying, p?.m?.carrying),
        chk('b5.carryW>=0.9', p?.b?.carryW, (p?.b?.carryW ?? 0) >= 0.9),
        chk('b5.handParcelMm<=150', p?.b?.handParcelMm,
          (p?.b?.handParcelMm ?? 9999) <= 150),
        chk('b5.handParcelExcessMm<=40', p?.b?.handParcelExcessMm,
          p?.b?.handParcelExcessMm !== undefined &&
          p.b.handParcelExcessMm >= 0 && p.b.handParcelExcessMm <= 40),
      ];
      await ctx.shoot(15, 'carry-walk-a', 'side proof cam, south runway',
        walkChecks(carryExtra));
      const pCA = await ctx.probe();
      await ctx.waitFor('carry-walk +0.65 sim-s',
        p => p.s.simT >= (pCA?.s?.simT ?? 0) + 0.65, 90000);
      await ctx.shoot(16, 'carry-walk-b', '+0.65 sim-s from carry-walk-a',
        walkChecks(carryExtra));
      await ctx.key('KeyW', false);
    },
  });
}

// ---- boot 3: velocity (curve / ford / stuck) or static+trace ---------------
const TRACE = 'Drive42b curve trace: grip boundary 71.5km/h; 90km/h R71.9m dev +9.58m off road; 120km/h R127.9m dev +25.40m. Physics, not a bug; never raise grip.';
async function velocityStage() {
  await runLoad({
    query: 'fresh&pr=0.5&proof=1&cam=rear,7',
    body: async ctx => {
      await ctx.tap('Digit1'); // pickup
      await ctx.waitFor('seated pickup', p => !p.s.onFoot && p.s.vehicle === 'pickup',
        120000);
      const curveShot = async (rank, kmh) => {
        if (STATIC_ONLY) {
          await ctx.stage.teleport(74.4, 40.4, 2.28);
          await ctx.waitCamStable();
          await ctx.shoot(rank, `curve-${kmh}-static`,
            `static+trace (NOT velocity evidence). ${TRACE}`, p => [
              chk('vehicle pickup', p?.s?.vehicle, p?.s?.vehicle === 'pickup'),
              chk('at curve anchor', `${p?.s?.x},${p?.s?.z}`,
                Math.hypot(p.s.x - 74.4, p.s.z - 40.4) < 1.5),
              chk('surface pucca', p?.s?.surface, p?.s?.surface === 'pucca'),
              chk('kmh static (<2)', p?.s?.kmh, p?.s?.kmh < 2),
            ]);
          return;
        }
        await ctx.stage.teleport(74.4, 40.4, 2.28);
        await ctx.stage.velocity(kmh);
        const entry = await ctx.waitFor(`curve entry kmh~${kmh}`,
          p => Math.abs(p.s.kmh - kmh) <= 6, 30000);
        const entryKmh = entry?.s?.kmh;
        const entrySimT = entry?.s?.simT ?? 0;
        const entryHeading = entry?.s?.heading;
        await ctx.key('KeyW', true); await ctx.key('KeyA', true); // full lock toward centre
        await ctx.waitFor('curve +1.0 sim-s full lock',
          p => p.s.simT >= entrySimT + 1.0, 120000);
        await ctx.shoot(rank, `curve-${kmh}`,
          `injected-velocity entry ${kmh}km/h, W+A held, real physics after. ${TRACE}`,
          p => {
            const e = Math.hypot(p.s.x / 95, p.s.z / 65);
            return [
              chk('vehicle pickup', p?.s?.vehicle, p?.s?.vehicle === 'pickup'),
              chk('onFoot=false', p?.s?.onFoot, p?.s?.onFoot === false),
              chk(`entry kmh ${kmh}±6`, entryKmh,
                entryKmh !== undefined && Math.abs(entryKmh - kmh) <= 6),
              chk('at-shot kmh recorded >55', p?.s?.kmh, p?.s?.kmh > 55),
              chk('steer sign + (A held)', p?.p43?.steer ?? p?.s?.steer,
                (p?.p43?.steer ?? p?.s?.steer ?? 0) > 0.02),
              chk('|latG|>0.3', p?.p43?.latG ?? p?.s?.latG,
                Math.abs(p?.p43?.latG ?? p?.s?.latG ?? 0) > 0.3),
              chk('heading turned from entry', `${entryHeading}->${p?.s?.heading}`,
                entryHeading !== undefined &&
                Math.abs(p.s.heading - entryHeading) > 0.05),
              chk('ellipse e (1=road centre approx)', +e.toFixed(3), e > 0.8),
              chk('surface recorded', p?.s?.surface, !!p?.s?.surface),
            ];
          });
        await ctx.key('KeyA', false); await ctx.key('KeyW', false);
        await ctx.stage.teleport(74.4, 40.4, 2.28); // stop before next staging
      };
      await curveShot(17, 90);
      await curveShot(18, 120);
      // Ford crossing: approach north bank heading south (+z), 30km/h.
      if (STATIC_ONLY) {
        await ctx.stage.teleport(-40, 5, Math.PI);
        await ctx.waitCamStable();
        await ctx.shoot(19, 'canal-ford-static',
          'static+trace (NOT crossing evidence); ford sink <=2cm, all cross rolling (Drive42b canal)',
          p => [
            chk('at ford anchor', `${p?.s?.x},${p?.s?.z}`,
              Math.hypot(p.s.x - -40, p.s.z - 5) < 1.5),
            chk('surface recorded', p?.s?.surface, !!p?.s?.surface),
          ]);
      } else {
        await ctx.stage.teleport(-40, -16, 0);
        await ctx.stage.velocity(30);
        await ctx.key('KeyW', true);
        await ctx.waitFor('ford band z in [-7,0]',
          p => p.s.z >= -7 && p.s.z <= 0 && Math.abs(p.s.x + 40) < 4, 120000);
        await ctx.shoot(19, 'ford-crossing',
          'injected-velocity 30km/h entry, W held, real water/ford sim', p => [
            chk('vehicle pickup', p?.s?.vehicle, p?.s?.vehicle === 'pickup'),
            chk('in ford band z[-8,2]', p?.s?.z, p?.s?.z >= -8 && p.s.z <= 2),
            chk('|x+40|<4 (spur)', p?.s?.x, Math.abs(p.s.x + 40) < 4),
            chk('kmh>5 crossing', p?.s?.kmh, p?.s?.kmh > 5),
            chk('surface ford/water/mud/patri', p?.s?.surface,
              ['ford', 'water', 'mud', 'patri'].includes(p?.s?.surface)),
            chk('sinkage recorded', p?.p43?.water?.sinkage ?? p?.w?.sinkage,
              (p?.p43?.water?.sinkage ?? p?.w?.sinkage) !== undefined),
          ]);
        await ctx.key('KeyW', false);
      }
      // Canal stuck: scooter teleported into canal centre, throttle held.
      await ctx.stage.teleport(-40, -2.91, 0);
      await ctx.tap('Digit4'); // scooter (speed gate: stopped)
      await ctx.waitFor('seated scooter', p => !p.s.onFoot && p.s.vehicle === 'scooter',
        120000);
      await ctx.stage.teleport(-40, -2.91, 0);
      await ctx.key('KeyW', true);
      const dwell0 = await ctx.probe();
      await ctx.waitFor('stuck dwell +2 sim-s',
        p => p.s.simT >= (dwell0?.s?.simT ?? 0) + 2, 180000);
      await ctx.shoot(20, 'canal-stuck-scooter',
        'teleport into canal centre + W held; dwell is the proof', p => {
          const moved = dwell0 ? dist2(p.s, dwell0.s) : 99;
          const water = p?.p43?.water ?? p?.w;
          return [
            chk('vehicle scooter', p?.s?.vehicle, p?.s?.vehicle === 'scooter'),
            chk('kmh<4 with throttle held', p?.s?.kmh, p?.s?.kmh < 4),
            chk('dwell move<0.6m over 2 sim-s', +moved.toFixed(2), moved < 0.6),
            chk('surface mud/water/ford', p?.s?.surface,
              ['mud', 'water', 'ford'].includes(p?.s?.surface)),
            chk('bogged or sinkage>0.02', JSON.stringify(water),
              !!water && (water.bogged === true || water.sinkage > 0.02)),
          ];
        });
      await ctx.key('KeyW', false);
    },
  });
}

// ---- boot 4: haveli interior (teleport-labelled) + seated palm -------------
async function interiorStage() {
  await runLoad({
    query: 'fresh&pr=0.5&proof=1&cam=rear,4.2',
    body: async ctx => {
      let p0 = await ctx.probe();
      for (let i = 0; i < 2 && !p0?.s?.onFoot; i++) {
        await ctx.tap('KeyF');
        p0 = await ctx.waitFor('onFoot after F', p => p.s.onFoot, 120000);
      }
      // NOTE: teleport entry does NOT prove the portal glide (Drive42
      // plan rank 15); this frame is interior framing only, labelled.
      await ctx.stage.teleport(-2, 38, Math.PI);
      await ctx.stage.camAt(3.5, 1.7, 40.2, -2, 1.0, 38);
      await ctx.waitCamStable(120000);
      await ctx.shoot(21, 'haveli-interior',
        'teleport interior framing (NOT entry-glide proof)', p => {
          const inB = (x, z) => x >= -9.39 && x <= 5.39 && z >= 35.13 && z <= 40.88;
          const lensHero = Math.hypot(p.s.camX - p.s.x, p.s.camZ - p.s.z);
          return [
            chk('hero inside haveli bounds', `${p?.s?.x},${p?.s?.z}`, inB(p.s.x, p.s.z)),
            chk('cam inside haveli bounds', `${p?.s?.camX},${p?.s?.camZ}`,
              inB(p.s.camX, p.s.camZ)),
            chk('lens-hero>=0.55m', +lensHero.toFixed(2), lensHero >= 0.55),
            chk('onFoot', p?.s?.onFoot, p?.s?.onFoot),
            chk('dlg closed', p?.s?.dlg, !p?.s?.dlg),
          ];
        });
      await ctx.stage.clearCam();
      await ctx.stage.teleport(-16.2, 56, 0);
      await ctx.tap('Digit1');
      await ctx.waitFor('seated pickup entry done',
        p => !p.s.onFoot && p.s.vehicle === 'pickup' && !p.s.entry, 120000);
      const pS = await ctx.probe();
      await ctx.stage.camAt(pS.s.x + 2.3, 1.45, pS.s.z + 0.9, pS.s.x, 1.0, pS.s.z);
      await ctx.waitCamStable(120000);
      await ctx.shoot(22, 'seated-pickup-palm',
        'proof lens cab side-front; palm placement eyeball-pending', p => [
          chk('vehicle pickup', p?.s?.vehicle, p?.s?.vehicle === 'pickup'),
          chk('onFoot=false', p?.s?.onFoot, p?.s?.onFoot === false),
          chk('kmh<1 static', p?.s?.kmh, p?.s?.kmh < 1),
          chk('seatedErr recorded <0.05', p?.s?.seatedErr,
            p?.s?.seatedErr !== undefined && p.s.seatedErr < 0.05),
          chk('contactErr<=0.015', p?.s?.contactErr,
            p?.s?.contactErr !== undefined && p.s.contactErr <= 0.015),
          chk('heroVisible', p?.s?.heroVisible, p?.s?.heroVisible === true),
        ]);
      await ctx.stage.clearCam();
    },
  });
}

const infraErrors = [];
class CalmAbort extends Error {}
async function waitCalm(label) {
  const w0 = Date.now();
  while ((Date.now() - w0) / 1000 < CALM_CAP_S) {
    let avail = 9999;
    try { avail = Math.round(+readFileSync('/proc/meminfo', 'utf8')
      .match(/MemAvailable:\s+(\d+) kB/)?.[1] / 1024); } catch {}
    const l1 = loadavg()[0];
    log(`pre-boot gate ${label}: load1=${l1.toFixed(2)} MemAvailable=${avail}MB`);
    if (l1 < 5 && avail > 650) return;
    await sleep(20000);
  }
  // Drive42 plan: cap-hit is abort-and-report, never proceed into a
  // starved capture that produces staging theatre.
  throw new CalmAbort(`calm gate cap ${CALM_CAP_S}s hit before ${label} (load/mem)`);
}
for (const [name, stage] of [['animals', animalsStage], ['side', sideStage],
    ['velocity', velocityStage], ['interior', interiorStage]]) {
  if (!want(name)) continue;
  try { await waitCalm(name); await stage(); }
  catch (e) {
    infraErrors.push(`${name}: ${e.message}`); log('INFRA FAIL', name, e.message);
    if (e instanceof CalmAbort) break;
  }
  manifest.infraErrors = infraErrors; flush();
  if ((Date.now() - t0) / 1000 > DEADLINE_S) { log('deadline hit, stopping boots'); break; }
}
const infraError = infraErrors.length ? infraErrors.join('; ') : null;
manifest.status = infraError ? 'infra-error' : 'done';
manifest.elapsedS = +((Date.now() - t0) / 1000).toFixed(1);
manifest.summary = manifest.results.map(r =>
  `${r.pass ? 'PASS' : r.optional ? 'MISS-OPT' : 'FAIL'} ${r.file ?? r.name} ` +
  `boot=${r.bootSec}s eyeball=${r.eyeball} ` +
  r.checks.filter(c => !c.pass).map(c => `${c.name}=${c.value}`).join(' '));
flush(); server.close();
log('DONE', manifest.elapsedS + 's');
for (const line of manifest.summary) log(line);
process.exit(infraError ? 4
  : manifest.results.some(r => !r.pass && !r.optional) ? 3 : 0);
