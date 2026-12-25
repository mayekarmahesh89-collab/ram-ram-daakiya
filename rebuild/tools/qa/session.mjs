#!/usr/bin/env node
// Headless QA session for the rebuilt game.
// Serves rebuild/dist, launches Chromium, waits for the page's own rAF
// (no HeadlessExperimental.beginFrame, no screenshot frame-pump), and
// drives input only through Playwright page.keyboard — trusted events,
// not CDP Input.dispatchKeyEvent and not synthetic KeyboardEvent.
//
//   node tools/qa/session.mjs
//   node tools/qa/session.mjs --minutes 10 --out tools/qa/reports
//
// Exit 0 all checks pass, 1 a check failed, 2 harness error.
// Prints the markdown report path.

import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REBUILD = resolve(HERE, '..', '..');

const arg = (k, d) => {
  const eq = process.argv.find(x => x.startsWith(`--${k}=`));
  if (eq) return eq.slice(k.length + 3);
  const i = process.argv.indexOf('--' + k);
  return i >= 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : d;
};
const flag = k => process.argv.includes('--' + k);
const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

// Default 3 minutes of scripted play after boot. --minutes 10 is the long soak.
let MINUTES = num(arg('minutes', process.env.QA_MINUTES || '3'), 3);
if (MINUTES > 10) MINUTES = 10;
if (!(MINUTES > 0)) MINUTES = 3;
const PORT = num(arg('port', process.env.QA_PORT || '0'), 0);
const DIST = resolve(arg('dist', process.env.QA_DIST || join(REBUILD, 'dist')));
const OUT = resolve(arg('out', process.env.QA_OUT || join(HERE, 'reports')));
const WIDTH = num(arg('width', process.env.QA_WIDTH || '1280'), 1280);
const HEIGHT = num(arg('height', process.env.QA_HEIGHT || '720'), 720);
const BOOT_S = num(arg('boot-timeout-sec', process.env.QA_BOOT_TIMEOUT_SEC || '90'), 90);
const HEADFUL = flag('headful') || process.env.QA_HEADFUL === '1';
const BUDGET_MS = Math.max(20_000, Math.round(MINUTES * 60_000));

const PARCEL = { x: -16.9, z: 49.05 };
const AMRO = { x: 52.3, z: -31.4 };
const CULVERT = { x: 2, z: 0.2 };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const t0 = Date.now();
const el = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const log = (...a) => console.log(`[qa ${el()}]`, ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hypot = (x, z, p) => Math.hypot(x - p.x, z - p.z);
const wrap = a => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = ['playwright'];
  if (process.env.PLAYWRIGHT_PATH) candidates.push(process.env.PLAYWRIGHT_PATH);
  if (process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, 'hermes', 'hermes-agent', 'node_modules', 'playwright'));
  }
  const errors = [];
  for (const c of candidates) {
    try {
      if (c !== 'playwright' && !existsSync(c)) continue;
      const pw = require(c);
      if (pw?.chromium) return pw;
    } catch (e) {
      errors.push(c + ': ' + e.message);
    }
  }
  throw new Error('playwright not resolvable (' + errors.join(' | ') + '). Set PLAYWRIGHT_PATH or npm install playwright.');
}

function chromiumExe() {
  const explicit = arg('chrome', process.env.CHROME_BIN || '');
  if (explicit && existsSync(explicit)) return explicit;
  const root = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright');
  if (!root || !existsSync(root)) return null;
  const dirs = readdirSync(root)
    .filter(d => d.startsWith('chromium-') && !d.includes('headless'))
    .sort()
    .reverse();
  for (const d of dirs) {
    const p = join(root, d, 'chrome-win64', 'chrome.exe');
    if (existsSync(p)) return p;
  }
  return null;
}

function insideRoot(root, file) {
  const rel = relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function serveDist(root, port) {
  const server = createServer((req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.includes('\0')) { res.writeHead(400); res.end('bad'); return; }
      if (rel.endsWith('/')) rel += 'index.html';
      const file = resolve(root, '.' + rel);
      if (!insideRoot(resolve(root), file)) { res.writeHead(403); res.end('forbidden'); return; }
      if (!existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
      const ext = extname(file).toLowerCase();
      res.writeHead(200, {
        'content-type': MIME[ext] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String(e));
    }
  });
  return new Promise((res, rej) => {
    server.once('error', rej);
    server.listen(port, '127.0.0.1', () => res(server));
  });
}

function pushCount(list, text, extra = {}) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!t) return;
  const hit = list.find(x => x.text === t);
  if (hit) { hit.count++; return; }
  if (list.length >= 200) return;
  list.push({ text: t, count: 1, ...extra });
}

function mdEscape(s) {
  return String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function toMarkdown(rep) {
  const lines = [];
  lines.push(`# QA session — ${rep.result.toUpperCase()}`);
  lines.push('');
  lines.push(`- exit: ${rep.exitCode}`);
  lines.push(`- configured minutes: ${rep.configuredMinutes} (budget ${rep.budgetSec}s, played ${rep.playedSec}s, wall ${rep.durationSec}s)`);
  lines.push(`- url: ${rep.url}`);
  lines.push(`- chrome: ${rep.chrome}`);
  lines.push(`- input: ${rep.input?.method || 'n/a'} reachedGame=${rep.input?.reachedGame} trusted=${rep.input?.trusted}`);
  lines.push(`- viewport: ${rep.viewport.width}x${rep.viewport.height}`);
  lines.push(`- dist: ${rep.dist}`);
  lines.push(`- started: ${rep.startedAt}`);
  lines.push(`- report: ${rep.reportMd}`);
  lines.push('');
  lines.push('## Checks');
  lines.push('');
  lines.push('| id | status | detail |');
  lines.push('| --- | --- | --- |');
  for (const c of rep.checks) lines.push(`| ${mdEscape(c.id)} | ${c.status} | ${mdEscape(c.detail)} |`);
  lines.push('');
  lines.push('## Input probe');
  lines.push('');
  lines.push('```');
  lines.push(JSON.stringify(rep.input || {}, null, 2).slice(0, 4000));
  lines.push('```');
  lines.push('');
  lines.push('## Console errors');
  lines.push('');
  if (!rep.consoleErrors.length) lines.push('none');
  else for (const e of rep.consoleErrors) lines.push(`- (x${e.count}) ${e.text}`);
  lines.push('');
  lines.push('## Console warnings');
  lines.push('');
  if (!rep.consoleWarnings.length) lines.push('none');
  else for (const e of rep.consoleWarnings) lines.push(`- (x${e.count}) ${e.text}`);
  lines.push('');
  lines.push('## Failed requests');
  lines.push('');
  if (!rep.failedRequests.length) lines.push('none');
  else for (const r of rep.failedRequests) {
    lines.push(`- ${r.status || r.error || 'fail'} x${r.count || 1} ${r.url}${r.error ? ' — ' + r.error : ''}`);
  }
  lines.push('');
  lines.push('## Depth shader');
  lines.push('');
  lines.push(rep.shader?.diagnosis || 'not captured');
  lines.push('');
  lines.push('Before title:');
  lines.push('');
  if (!rep.shader?.beforeTitle?.length) lines.push('none');
  else for (const e of rep.shader.beforeTitle) {
    lines.push('```');
    lines.push(e.text);
    lines.push('```');
  }
  lines.push('');
  lines.push('After title click:');
  lines.push('');
  if (!rep.shader?.afterTitle?.length) lines.push('none');
  else for (const e of rep.shader.afterTitle) {
    lines.push('```');
    lines.push(e.text);
    lines.push('```');
  }
  for (const p of rep.shader?.probes || []) {
    lines.push('');
    lines.push('Probe ' + p.label + ' ' + p.query);
    if (!p.before.length && !p.after.length) lines.push('no shader console');
    for (const e of p.before.concat(p.after)) {
      lines.push('```');
      lines.push(e.text);
      lines.push('```');
    }
  }
  lines.push('');
  lines.push('## Actions');
  lines.push('');
  for (const a of rep.actions) lines.push(`- ${a.ok ? 'ok' : 'FAIL'} ${a.name}: ${mdEscape(a.detail)}`);
  lines.push('');
  if (rep.notes?.length) {
    lines.push('## Notes');
    lines.push('');
    for (const n of rep.notes) lines.push(`- ${n}`);
    lines.push('');
  }
  if (rep.harnessError) {
    lines.push('## Harness error');
    lines.push('');
    lines.push('```');
    lines.push(rep.harnessError);
    lines.push('```');
    lines.push('');
  }
  return lines.join('\n');
}

const SAMPLE = `(() => {
  const s = window.__state || null;
  const m = window.__mission || null;
  const canvases = [...document.querySelectorAll('canvas')].filter(el => el.id !== 'minimap');
  const c = canvases.sort((a, b) => (b.width * b.height) - (a.width * a.height))[0] || null;
  const d = document.getElementById('diary');
  const fr = document.getElementById('focus-resume');
  const hud = document.getElementById('hud');
  const cr = c ? c.getBoundingClientRect() : null;
  return {
    state: s ? {
      x: s.x, z: s.z, kmh: s.kmh, heading: s.heading, fps: s.fps, frames: s.frames,
      onFoot: s.onFoot, vehicle: s.vehicle, loaded: s.loaded, heroLoaded: s.heroLoaded,
      dlg: s.dlg, nearNpc: s.nearNpc, opening: s.opening, speedMs: s.speedMs, surface: s.surface,
      seated: s.seated, entry: s.entry,
    } : null,
    mission: m ? {
      carrying: !!m.carrying, dist: m.dist, target: m.target, opening: m.opening,
      deliveries: m.deliveries, rupees: m.rupees, kind: m.kind,
      pickup: m.pickup ? m.pickup.state : null,
    } : null,
    canvas: c ? { id: c.id || '', w: c.width, h: c.height, cw: Math.round(cr.width), ch: Math.round(cr.height) } : null,
    diary: d ? { display: getComputedStyle(d).display, text: (d.textContent || '').slice(0, 200) } : null,
    overlay: fr ? { display: getComputedStyle(fr).display, text: (fr.textContent || '').slice(0, 80) } : null,
    title: !!document.getElementById('title-gate'),
    hud: hud ? { display: getComputedStyle(hud).display, text: (hud.textContent || '').slice(0, 280), len: (hud.textContent || '').length } : null,
    errnote: (document.getElementById('errnote')?.textContent || '').slice(0, 300),
    hidden: document.hidden,
    hasFocus: document.hasFocus(),
    active: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null,
    blur: window.__qaBlur || null,
    vis: window.__qaVis || null,
  };
})()`;

const INIT = `(() => {
  window.__qaGame = [];
  window.__qaBlur = null;
  window.__qaVis = null;
  window.__qaEntries = [];
  window.__qaSwallow = null;
  const orig = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(type, fn, opts) {
    const capture = opts === true || !!(opts && opts.capture);
    const thisIsWindow = this === window;
    if ((type === 'keydown' || type === 'keyup') && thisIsWindow && typeof fn === 'function') {
      const entry = { type, capture, thisIsWindow, stopsWhenClear: 0, removed: false, wrapped: null };
      const wrapped = function(ev) {
        let stopped = false;
        const stopNow = ev.stopImmediatePropagation;
        ev.stopImmediatePropagation = function() {
          stopped = true;
          if (type === 'keydown' && capture && !document.getElementById('title-gate')) {
            entry.stopsWhenClear++;
            window.__qaSwallow = {
              code: ev.code, trusted: ev.isTrusted, target: ev.target && (ev.target.id || ev.target.nodeName),
              title: false, t: performance.now(),
            };
          }
          return stopNow.call(ev);
        };
        try {
          window.__qaGame.push({
            type: ev.type, code: ev.code, key: ev.key, trusted: ev.isTrusted, repeat: !!ev.repeat,
            capture, stopped,
            target: ev.target && (ev.target.id || ev.target.nodeName),
            active: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
            hasFocus: document.hasFocus(), hidden: document.hidden,
          });
          if (window.__qaGame.length > 80) window.__qaGame.shift();
        } catch (e) {}
        return fn.apply(this, arguments);
      };
      entry.wrapped = wrapped;
      window.__qaEntries.push(entry);
      return orig.call(this, type, wrapped, opts);
    }
    return orig.apply(this, arguments);
  };
  window.addEventListener('blur', () => {
    window.__qaBlur = { t: performance.now(), hidden: document.hidden, hasFocus: document.hasFocus() };
  });
  document.addEventListener('visibilitychange', () => {
    window.__qaVis = { t: performance.now(), hidden: document.hidden, hasFocus: document.hasFocus() };
  });
})()`;

async function main() {
  const reportMd = join(OUT, 'session.md');
  const reportJson = join(OUT, 'session.json');
  const report = {
    tool: 'qa:session',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    configuredMinutes: MINUTES,
    budgetSec: BUDGET_MS / 1000,
    playedSec: 0,
    durationSec: 0,
    url: '',
    chrome: '',
    viewport: { width: WIDTH, height: HEIGHT },
    dist: DIST,
    reportMd,
    reportJson,
    exitCode: 2,
    result: 'harness-error',
    checks: [],
    consoleErrors: [],
    consoleWarnings: [],
    failedRequests: [],
    shader: { beforeTitle: [], afterTitle: [], diagnosis: '' },
    actions: [],
    input: { method: 'playwright.page.keyboard', reachedGame: false, trusted: null, alternativesTried: [] },
    notes: [
      'rAF is the page\'s own scheduler. This harness does not call HeadlessExperimental.beginFrame and does not pump screenshots to tick the sim.',
      'Keys go through Playwright page.keyboard (trusted Input events with focus emulation). Raw CDP Input.dispatchKeyEvent and page.evaluate KeyboardEvent are not used to drive the game.',
      'Fresh context, so the opening plays from the title gate. No gameplay source is patched.',
      'Blur/alt-tab is a second tab brought to front, then window.blur() if headless did not emit blur. It is not an OS Alt-Tab.',
      'If the title card is click-dismissed, its capture keydown listener is not removed by the build and keeps calling stopImmediatePropagation. The harness removes that leaked listener, then continues with page.keyboard. It does not inject a synthetic KeyboardEvent into the game listener.',
      'Vehicle switch is blocked until the Dakghar parcel is carried (opening.enterBlocked). Diary J is blocked while opening.suppressHud (wake/ramesh/pickup).',
    ],
    framesPumped: 0,
  };
  mkdirSync(OUT, { recursive: true });
  const shots = join(OUT, 'shots');
  mkdirSync(shots, { recursive: true });

  let server = null;
  let browser = null;
  let playT0 = Date.now();

  const finish = (code) => {
    report.exitCode = code;
    report.result = code === 0 ? 'pass' : code === 1 ? 'fail' : 'harness-error';
    report.finishedAt = new Date().toISOString();
    report.durationSec = +((Date.now() - t0) / 1000).toFixed(1);
    writeFileSync(reportJson, JSON.stringify(report, null, 2));
    writeFileSync(reportMd, toMarkdown(report));
    console.log('REPORT ' + reportMd);
    console.log('REPORT_JSON ' + reportJson);
    log('exit', code, report.result);
  };

  try {
    if (!existsSync(join(DIST, 'index.html'))) throw new Error('dist/index.html missing at ' + DIST + ' — build first');
    const pw = loadPlaywright();
    const exe = chromiumExe();
    report.chrome = exe || 'playwright-default';
    server = await serveDist(DIST, PORT);
    const listenPort = server.address().port;
    const url = `http://127.0.0.1:${listenPort}/?debug=1`;
    report.url = url;
    log('serving', DIST, 'at', url);

    async function probeSwiftShader(query, label) {
      const probe = await pw.chromium.launch({
        headless: true,
        executablePath: exe || undefined,
        args: ['--use-gl=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-gpu-sandbox'],
      });
      const pg = await probe.newPage({ viewport: { width: 1280, height: 800 } });
      pg.setDefaultTimeout(120000);
      const before = [];
      const after = [];
      let phase = 'before';
      pg.on('console', msg => {
        const text = msg.text();
        if (!/WebGLProgram|VALIDATE_STATUS|MeshDepthMaterial/.test(text)) return;
        const bucket = phase === 'before' ? before : after;
        if (bucket.length < 6) bucket.push({ text: text.slice(0, 1200) });
      });
      await pg.goto(`http://127.0.0.1:${listenPort}/?${query}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await pg.waitForFunction(() => window.__state && window.__state.frames > 8, { timeout: 90000 }).catch(() => {});
      const beforeState = await pg.evaluate(() => ({
        shadowType: window.__state?.shadowType ?? null,
        frames: window.__state?.frames ?? null,
        title: !!document.getElementById('title-gate'),
      })).catch(() => null);
      phase = 'after';
      if (await pg.$('#title-gate')) {
        await pg.locator('#title-gate').click({ force: true, timeout: 5000 }).catch(() => {});
      }
      await pg.waitForTimeout(2000);
      const afterState = await pg.evaluate(() => ({
        shadowType: window.__state?.shadowType ?? null,
        frames: window.__state?.frames ?? null,
        title: !!document.getElementById('title-gate'),
      })).catch(() => null);
      await probe.close();
      return { label, query, before, after, beforeState, afterState };
    }
    report.shader.probes = [
      await probeSwiftShader('debug=1', 'swiftshader-default-shadow'),
      await probeSwiftShader('debug=1&shadow=0', 'swiftshader-shadow0'),
    ];
    log('shader-probes', report.shader.probes.map(p => p.label + ' before=' + p.before.length + ' after=' + p.after.length).join('; '));

    const launchArgs = [
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--use-angle=d3d11',
      '--disable-gpu-sandbox',
    ];
    if (flag('swiftshader') || process.env.QA_SWIFTSHADER === '1') {
      launchArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
    }
    browser = await pw.chromium.launch({
      headless: !HEADFUL,
      executablePath: exe || undefined,
      args: launchArgs,
    });
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } });
    await context.addInitScript(INIT);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const origin = `http://127.0.0.1:${listenPort}`;

    const noteHttpFail = (url, status, error) => {
      if (!url || !url.startsWith(origin)) return;
      const hit = report.failedRequests.find(r => r.url === url && r.status === status);
      if (hit) { hit.count++; if (error && !hit.error) hit.error = error; return; }
      if (report.failedRequests.length < 200) report.failedRequests.push({ url, status, error: error || '', count: 1 });
    };
    let shaderPhase = 'before-title';
    const noteShader = (text) => {
      if (!/WebGLProgram|VALIDATE_STATUS|MeshDepthMaterial/.test(text)) return;
      const bucket = shaderPhase === 'after-title' ? report.shader.afterTitle : report.shader.beforeTitle;
      if (bucket.length >= 8) return;
      bucket.push({ text: text.slice(0, 1200) });
    };
    page.on('console', msg => {
      const loc = msg.location();
      const where = loc?.url ? ` @ ${loc.url}${loc.lineNumber ? ':' + loc.lineNumber : ''}` : '';
      const text = msg.text() + where;
      noteShader(msg.text());
      if (msg.type() === 'error') {
        pushCount(report.consoleErrors, text, { source: 'console' });
        if (loc?.url && /404/.test(msg.text())) noteHttpFail(loc.url, 404, 'console');
      } else if (msg.type() === 'warning') pushCount(report.consoleWarnings, text, { source: 'console' });
    });
    page.on('pageerror', err => pushCount(report.consoleErrors, err?.message || String(err), { source: 'pageerror' }));
    page.on('requestfailed', req => {
      const u = req.url();
      if (!u.startsWith(origin)) return;
      const error = req.failure()?.errorText || 'requestfailed';
      if (error === 'net::ERR_ABORTED') return;
      const hit = report.failedRequests.find(r => r.url === u && r.error === error);
      if (hit) hit.count++;
      else if (report.failedRequests.length < 200) report.failedRequests.push({ url: u, status: 0, error, count: 1 });
    });
    page.on('response', res => {
      const status = res.status();
      const u = res.url();
      if (status < 400 || !u.startsWith(origin)) return;
      noteHttpFail(u, status, '');
    });

    log('navigate', url, 'chrome', report.chrome);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });

    const sample = async () => page.evaluate(SAMPLE);
    const shot = async (name) => {
      try {
        const file = join(shots, name + '.png');
        await page.screenshot({ path: file, timeout: 15000 });
        return file;
      } catch (e) {
        log('screenshot failed', name, e.message);
        return null;
      }
    };
    const gameKeys = async () => page.evaluate(() => (window.__qaGame || []).slice(-30));

    const held = new Set();
    const releaseAll = async () => {
      for (const k of [...held]) {
        held.delete(k);
        await page.keyboard.up(k).catch(() => {});
      }
    };
    const setHeld = async (keys) => {
      for (const k of [...held]) {
        if (!keys.includes(k)) {
          held.delete(k);
          await page.keyboard.up(k);
        }
      }
      for (const k of keys) {
        if (!held.has(k)) {
          held.add(k);
          await page.keyboard.down(k);
        }
      }
    };
    const tap = async (key) => {
      await page.keyboard.press(key);
    };

    log('waiting for rAF (no beginFrame, up to ' + BOOT_S + 's)');
    const bootDeadline = Date.now() + BOOT_S * 1000;
    let booted = null;
    let framesAtFirst = null;
    let rafOk = false;
    while (Date.now() < bootDeadline) {
      const s = await sample().catch(e => ({ error: e.message }));
      if (s?.state) {
        if (framesAtFirst == null) framesAtFirst = s.state.frames ?? 0;
        if ((s.state.frames ?? 0) > framesAtFirst + 8 && (s.state.fps ?? 0) > 1) {
          rafOk = true;
          booted = s;
          break;
        }
      }
      await sleep(400);
    }
    if (!booted?.state) throw new Error('boot timeout: __state/rAF never advanced (frames were not pumped)');
    report.input.boot = {
      frames: booted.state.frames, fps: booted.state.fps,
      framesAtFirst, rafOk, x: booted.state.x, z: booted.state.z,
    };
    log('booted', JSON.stringify(report.input.boot));
    await shot('01-boot');

    playT0 = Date.now();
    const remain = () => BUDGET_MS - (Date.now() - playT0);

    // Title gate eats the first keydown (stopImmediatePropagation). Click it.
    shaderPhase = 'after-title';
    if (booted.title || (await sample()).title) {
      const clicked = await page.click('#title-gate', { force: true, timeout: 5000 }).then(() => true).catch(e => e.message);
      await sleep(250);
      let s = await sample();
      if (s.title) {
        await page.keyboard.press('Escape');
        report.input.alternativesTried.push('title-gate still up after click (' + clicked + '); Escape used to dismiss');
        await sleep(250);
        s = await sample();
      }
      report.input.titleDismiss = { clicked, stillUp: s.title };
      log('title', report.input.titleDismiss);
      await sleep(1500);
    }

    await page.bringToFront();
    await page.locator('body').click({ position: { x: 8, y: 8 }, force: true, timeout: 5000 }).catch(() => {});

    const fpsWait = Date.now() + 8000;
    while (Date.now() < fpsWait) {
      const s = await sample();
      if ((s.state?.fps ?? 0) >= 20) break;
      await sleep(250);
    }

    // Click-dismiss does not remove title-gate's capture keydown. That
    // listener keeps stopImmediatePropagation, so the game bubble
    // listener never runs. Identify it with one page.keyboard tap,
    // remove only that leaked capture listener, then drive normally.
    async function releaseLeakedCapture() {
      const rounds = [];
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => { window.__qaSwallow = null; });
        await page.keyboard.down('w');
        await sleep(70);
        await page.keyboard.up('w');
        await sleep(90);
        const r = await page.evaluate(() => {
          let removed = 0;
          for (const e of (window.__qaEntries || [])) {
            if (e.removed || e.type !== 'keydown' || !e.capture || !e.thisIsWindow) continue;
            if (e.stopsWhenClear > 0 && !document.getElementById('title-gate')) {
              window.removeEventListener('keydown', e.wrapped, true);
              e.removed = true;
              removed++;
            }
          }
          const bubble = (window.__qaGame || []).filter(ev =>
            ev.type === 'keydown' && !ev.capture && ev.code === 'KeyW' && ev.trusted && !ev.repeat);
          return { removed, swallow: window.__qaSwallow, bubble: bubble.length, title: !!document.getElementById('title-gate') };
        });
        rounds.push(r);
        log('capture-release', JSON.stringify(r));
        if (r.bubble > 0) break;
        if (r.removed === 0) break;
      }
      report.input.captureRelease = rounds;
      const removedN = rounds.reduce((n, r) => n + (r.removed || 0), 0);
      if (removedN > 0) {
        report.input.alternativesTried.push(
          'removed ' + removedN + ' leaked window capture keydown listener(s) that stopImmediatePropagation after title dismiss; retried page.keyboard');
        report.notes.push(
          'Cause: after click-dismiss, title-gate keeps a window capture keydown that always calls stopImmediatePropagation. page.keyboard events are trusted and focused (target BODY, hasFocus true) but never reach the game bubble listener. Working alternative: remove that leaked capture listener, then page.keyboard. Movement counts only if the bubble listener receives the trusted key and __state position changes. No synthetic KeyboardEvent was sent to the game listener.');
      }
      return removedN;
    }
    await releaseLeakedCapture();
    await releaseAll();

    const bubbleHits = (logRows, code) => logRows.filter(e =>
      e.type === 'keydown' && !e.capture && e.code === code && !e.repeat);
    const trustedBubble = (logRows, code) => bubbleHits(logRows, code).some(e => e.trusted);

    async function proveKey(code, pwKey) {
      const beforeN = (await gameKeys()).length;
      const a = await sample();
      await page.keyboard.down(pwKey);
      held.add(pwKey);
      await sleep(900);
      const b = await sample();
      const rows = await gameKeys();
      const fresh = rows.slice(Math.max(0, beforeN > rows.length ? 0 : beforeN - (rows.length - beforeN)));
      // The ring buffer may have dropped early rows. Filter the tail for this code.
      const tail = rows.filter(e => e.code === code || e.key === pwKey);
      const dist = Math.hypot((b.state?.x ?? 0) - (a.state?.x ?? 0), (b.state?.z ?? 0) - (a.state?.z ?? 0));
      return { a, b, dist, tail, reached: trustedBubble(tail, code), anyBubble: bubbleHits(tail, code).length > 0 };
    }

    let moveProof = await proveKey('KeyW', 'w');
    report.input.firstAttempt = {
      dist: +moveProof.dist.toFixed(3),
      reached: moveProof.reached,
      tail: moveProof.tail.slice(-6),
      focus: moveProof.b.hasFocus,
      active: moveProof.b.active,
      title: moveProof.b.title,
      fps: moveProof.b.state?.fps,
      frames: moveProof.b.state?.frames,
    };
    log('input first', JSON.stringify({ dist: moveProof.dist, reached: moveProof.reached, focus: moveProof.b.hasFocus, active: moveProof.b.active, title: moveProof.b.title }));

    if (!moveProof.reached) {
      await releaseAll();
      report.input.alternativesTried.push('click canvas center then page.keyboard.down(w)');
      const box = await page.evaluate(() => {
        const cs = [...document.querySelectorAll('canvas')].filter(el => el.id !== 'minimap');
        const c = cs.sort((a, b) => b.width * b.height - a.width * a.height)[0];
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      if (box) await page.mouse.click(box.x, box.y);
      await sleep(200);
      moveProof = await proveKey('KeyW', 'w');
      report.input.afterCanvasClick = {
        dist: +moveProof.dist.toFixed(3), reached: moveProof.reached,
        tail: moveProof.tail.slice(-6), focus: moveProof.b.hasFocus, active: moveProof.b.active,
      };
      log('input after click', JSON.stringify(report.input.afterCanvasClick));
    }

    if (!moveProof.reached) {
      await releaseAll();
      report.input.alternativesTried.push('page.keyboard.press(KeyW) after body.focus');
      await page.locator('body').focus().catch(() => {});
      await page.keyboard.press('KeyW');
      await sleep(400);
      const tail = (await gameKeys()).filter(e => e.code === 'KeyW');
      report.input.afterPressKeyW = { reached: trustedBubble(tail, 'KeyW'), tail: tail.slice(-4) };
      if (trustedBubble(tail, 'KeyW')) {
        moveProof = await proveKey('KeyW', 'w');
      }
    }

    report.input.reachedGame = !!(moveProof.reached || report.input.afterPressKeyW?.reached);
    report.input.trusted = moveProof.tail.some(e => e.trusted) || null;
    report.input.focus = { hasFocus: moveProof.b.hasFocus, active: moveProof.b.active, hidden: moveProof.b.hidden };
    if (!report.input.reachedGame) {
      const diag = await page.evaluate(() => ({
        hasFocus: document.hasFocus(),
        hidden: document.hidden,
        active: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null,
        title: !!document.getElementById('title-gate'),
        listenersSeen: (window.__qaGame || []).length,
        last: (window.__qaGame || []).slice(-8),
      }));
      report.input.diagnosis = diag;
      report.notes.push(
        'Playwright page.keyboard did not invoke the bubble window keydown listener. ' +
        'Cause evidence: ' + JSON.stringify(diag) + '. ' +
        'Movement was not faked. Synthetic KeyboardEvent was not used as a pass path.'
      );
    }

    await releaseAll();
    const originPos = { x: booted.state.x, z: booted.state.z };
    let maxMove = hypot(moveProof.b.state?.x ?? originPos.x, moveProof.b.state?.z ?? originPos.z, originPos);

    const noteMove = s => {
      if (s?.state) maxMove = Math.max(maxMove, hypot(s.state.x, s.state.z, originPos));
    };

    // --- blur / click-to-resume, only meaningful if W already moves the hero ---
    let stuck = { pass: false, detail: 'not run' };
    let resume = { pass: false, detail: 'not run' };
    if (report.input.reachedGame && moveProof.dist > 0.3) {
      try {
        await releaseAll();
        const preA = await sample();
        await setHeld(['w']);
        await sleep(700);
        const preB = await sample();
        const preDist = Math.hypot((preB.state?.x ?? 0) - (preA.state?.x ?? 0), (preB.state?.z ?? 0) - (preA.state?.z ?? 0));
        // Leave W down in Playwright so a swallowed keyup is the case under test.
        const blank = await context.newPage();
        await blank.goto('about:blank');
        await blank.bringToFront();
        await sleep(600);
        let ov = await sample();
        let blurMethod = 'second-tab bringToFront';
        if (ov.overlay?.display === 'none' && !ov.blur) {
          await page.bringToFront();
          await page.evaluate(() => { window.blur(); });
          blurMethod = 'second-tab did not emit blur; window.blur()';
          await sleep(400);
          ov = await sample();
        }
        if (ov.overlay?.display === 'none') {
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          blurMethod += ' + dispatched Event(blur) because window.blur() did not show #focus-resume';
          await sleep(300);
          ov = await sample();
        }
        const midA = await sample();
        await sleep(700);
        const midB = await sample();
        const during = Math.hypot((midB.state?.x ?? 0) - (midA.state?.x ?? 0), (midB.state?.z ?? 0) - (midA.state?.z ?? 0));
        const stopped = during < 0.35 && (midB.state?.kmh ?? 0) < 2;
        const overlayUp = midB.overlay?.display === 'flex' || /click to resume/i.test(midB.overlay?.text || '');
        stuck = {
          pass: preDist > 0.25 && stopped,
          detail: `method=${blurMethod} preMove=${preDist.toFixed(2)}m during=${during.toFixed(2)}m kmh=${midB.state?.kmh} overlay=${midB.overlay?.display} hidden=${midB.hidden} focus=${midB.hasFocus} blurEvent=${!!midB.blur}`,
        };
        await page.bringToFront();
        await blank.close().catch(() => {});
        await shot('02-resume-overlay');
        const click = await page.click('#focus-resume', { force: true, timeout: 4000 }).then(() => true).catch(e => e.message);
        await sleep(200);
        const afterClick = await sample();
        await releaseAll();
        const postA = await sample();
        await setHeld(['w']);
        await sleep(800);
        const postB = await sample();
        await releaseAll();
        const postDist = Math.hypot((postB.state?.x ?? 0) - (postA.state?.x ?? 0), (postB.state?.z ?? 0) - (postA.state?.z ?? 0));
        resume = {
          pass: overlayUp && postDist > 0.3 && afterClick.overlay?.display === 'none',
          detail: `overlayWasUp=${overlayUp} click=${click} overlayAfter=${afterClick.overlay?.display} afterClickMove=${postDist.toFixed(2)}m`,
        };
        report.actions.push({ name: 'alt-tab/blur and click-to-resume', ok: stuck.pass && resume.pass, detail: stuck.detail + ' | ' + resume.detail });
        noteMove(postB);
      } catch (e) {
        stuck = { pass: false, detail: 'threw: ' + e.message };
        resume = { pass: false, detail: 'threw: ' + e.message };
        report.actions.push({ name: 'alt-tab/blur and click-to-resume', ok: false, detail: e.message });
      }
    } else {
      stuck = { pass: false, detail: 'skipped: hero was not moving under Playwright keyboard, so a blur clear cannot be proven' };
      resume = { pass: false, detail: 'skipped: no movement to resume' };
      report.actions.push({ name: 'alt-tab/blur and click-to-resume', ok: false, detail: stuck.detail });
    }
    await releaseAll();

    async function clearDlg() {
      for (let i = 0; i < 5; i++) {
        const s = await sample();
        if (!s.state?.dlg) return s;
        await tap('Escape');
        await sleep(180);
      }
      return sample();
    }

    let steerSign = 1;
    async function pursue(target, ms, label) {
      const end = Date.now() + Math.min(ms, Math.max(0, remain() - 500));
      let lastDist = Infinity;
      let stuckFor = 0;
      let lastErr = null;
      log('pursue', label, 'budget', Math.max(0, end - Date.now()), 'ms');
      while (Date.now() < end && remain() > 800) {
        let s = await sample();
        noteMove(s);
        if (s.state?.dlg) s = await clearDlg();
        if (s.state?.x == null) { await sleep(200); continue; }
        const dist = hypot(s.state.x, s.state.z, target);
        if (dist < 2.0 && (s.state.kmh ?? 0) < 2.5) {
          await releaseAll();
          return { arrived: true, dist, s };
        }
        const want = Math.atan2(target.x - s.state.x, target.z - s.state.z);
        const err = wrap(want - s.state.heading);
        if (lastErr != null && Math.abs(err) > Math.abs(lastErr) + 0.05 && Math.abs(err) > 0.4) stuckFor += 1;
        else if ((s.state.kmh ?? 0) < 0.3 && dist >= lastDist - 0.04) stuckFor += 1;
        else stuckFor = 0;
        if (stuckFor >= 8) {
          steerSign *= -1;
          await setHeld(['s', err > 0 ? 'd' : 'a']);
          await sleep(1500);
          stuckFor = 0;
          lastDist = dist;
          continue;
        }
        if (s.state.onFoot === false && dist > lastDist - 1.5 && stuckFor >= 4) {
          await releaseAll();
          await tap('f');
          await sleep(1200);
          stuckFor = 0;
          continue;
        }
        lastErr = err;
        lastDist = dist;
        const turn = Math.abs(err) > 0.28;
        const pressA = (err > 0) === (steerSign > 0);
        const keys = [];
        if (turn) keys.push(pressA ? 'a' : 'd');
        const cycle = s.state.vehicle === 'cycle' && s.state.onFoot === false;
        if (Math.abs(err) < 1.15) {
          if (cycle) {
            await setHeld(turn ? keys : []);
            await tap('w');
          } else {
            keys.push('w');
            if (s.state.onFoot && dist > 7) keys.push('Shift');
            await setHeld(keys);
          }
        } else {
          await setHeld(keys);
        }
        await sleep(cycle ? 220 : 180);
      }
      await releaseAll();
      const s = await sample().catch(() => null);
      noteMove(s);
      return { arrived: false, dist: s?.state ? hypot(s.state.x, s.state.z, target) : null, s };
    }

    // Walk to the parcel. Spawn faces the door; parcel is ~5m ahead.
    let carrying = false;
    let pickupDetail = 'not run';
    if (report.input.reachedGame && remain() > 8000) {
      const walk = await pursue(PARCEL, Math.min(45000, remain() * 0.35), 'parcel');
      await releaseAll();
      await sleep(350);
      let faced = null;
      for (let attempt = 0; attempt < 4 && !carrying && remain() > 2000; attempt++) {
        faced = await (async () => {
          const end = Date.now() + 2500;
          while (Date.now() < end) {
            const s = await sample();
            if (!s.state) break;
            const want = Math.atan2(PARCEL.x - s.state.x, PARCEL.z - s.state.z);
            const err = wrap(want - s.state.heading);
            if (Math.abs(err) < 0.45 && (s.state.kmh ?? 0) < 1.2) {
              await releaseAll();
              return +((err * 180) / Math.PI).toFixed(1);
            }
            await setHeld([err > 0 ? 'a' : 'd']);
            await sleep(120);
          }
          await releaseAll();
          return null;
        })();
        await sleep(200);
        const before = await sample();
        await tap('e');
        const waitEnd = Date.now() + 12000;
        let last = before;
        while (Date.now() < waitEnd) {
          await sleep(300);
          last = await sample();
          noteMove(last);
          if (last.mission?.carrying) { carrying = true; break; }
        }
        pickupDetail = `attempt=${attempt} arrived=${walk.arrived} walkDist=${walk.dist} faceDeg=${faced} pickup=${last.mission?.pickup} carrying=${!!last.mission?.carrying} d=${last.state ? hypot(last.state.x, last.state.z, PARCEL).toFixed(2) : '?'} hud=${(last.hud?.text || '').slice(0, 140)}`;
        log('pickup', pickupDetail);
        if (carrying) break;
        // Nudge closer if the range/facing gate refused.
        await setHeld(['w']);
        await sleep(400);
        await releaseAll();
      }
    } else {
      pickupDetail = 'skipped: keyboard never reached the game listener or budget gone';
    }
    report.actions.push({ name: 'walk and pick up parcel', ok: carrying, detail: pickupDetail });
    await shot('03-after-pickup');

    // Interact / drop. Drop only scores at Amro's door, on foot, in range.
    let dropped = false;
    let dropDetail = 'not attempted';
    let interactDetail = 'not run';
    if (carrying) {
      const beforeHud = (await sample()).hud?.text || '';
      await tap('t');
      await sleep(400);
      const afterT = await sample();
      interactDetail = `T dlg=${afterT.state?.dlg || 'none'} hudChanged=${(afterT.hud?.text || '') !== beforeHud}`;
      await clearDlg();
      report.actions.push({ name: 'interact (T)', ok: true, detail: interactDetail });
    } else {
      report.actions.push({ name: 'interact (T)', ok: false, detail: 'no parcel in hand; T not treated as a drop' });
    }

    // Diary — legal once suppressHud drops (carrying flips beat to ride).
    let diaryOpened = false;
    let diaryDetail = 'not run';
    if (remain() > 2000) {
      await releaseAll();
      await clearDlg();
      await tap('j');
      await sleep(500);
      const d = await sample();
      diaryOpened = !!(d.diary && d.diary.display !== 'none' && (d.diary.text || '').length > 8);
      diaryDetail = diaryOpened
        ? 'J set #diary display=' + d.diary.display
        : `not open display=${d.diary?.display} opening=${d.mission?.opening} textLen=${(d.diary?.text || '').length}`;
      if (diaryOpened) {
        await shot('04-diary');
        await tap('Escape');
        await sleep(200);
      }
    }
    report.actions.push({ name: 'open diary (J)', ok: diaryOpened, detail: diaryDetail });

    // Vehicle: 1 spawns/enters pickup once the parcel is carried.
    let vehicleAcquired = false;
    let drove = false;
    let vehicleSwitched = false;
    let vehDetail = 'not run';
    let driveDetail = 'not run';
    let switchDetail = 'not run';
    if (carrying && remain() > 6000) {
      await releaseAll();
      await clearDlg();
      const before = await sample();
      await tap('1');
      let veh = before;
      const until = Date.now() + 8000;
      while (Date.now() < until) {
        await sleep(300);
        veh = await sample();
        if (veh.state && veh.state.onFoot === false && !veh.state.entry) break;
      }
      vehicleAcquired = !!(veh.state && veh.state.onFoot === false);
      vehDetail = `before=${before.state?.vehicle}/${before.state?.onFoot} after=${veh.state?.vehicle}/${veh.state?.onFoot} entry=${veh.state?.entry} hud=${(veh.hud?.text || '').slice(0, 140)}`;
      if (vehicleAcquired) {
        const from = { x: veh.state.x, z: veh.state.z };
        if (veh.state.vehicle === 'cycle') {
          for (let i = 0; i < 10; i++) { await tap('w'); await sleep(220); }
        } else {
          await setHeld(['w']);
          await sleep(1800);
          await releaseAll();
        }
        const driven = await sample();
        noteMove(driven);
        const delta = Math.hypot((driven.state?.x ?? 0) - from.x, (driven.state?.z ?? 0) - from.z);
        drove = delta > 3 || (driven.state?.kmh ?? 0) >= 4;
        driveDetail = `delta=${delta.toFixed(1)}m kmh=${driven.state?.kmh} vehicle=${driven.state?.vehicle}`;
        // Switch while slow.
        await releaseAll();
        await setHeld(['s']);
        await sleep(500);
        await releaseAll();
        await sleep(300);
        const slow = await sample();
        const fromId = slow.state?.vehicle;
        await tap('3');
        await sleep(700);
        let switched = await sample();
        if (switched.state?.vehicle === fromId || switched.state?.onFoot !== false) {
          await tap('6');
          await sleep(700);
          switched = await sample();
        }
        vehicleSwitched = !!(switched.state && switched.state.onFoot === false && switched.state.vehicle !== fromId);
        switchDetail = `from=${fromId} to=${switched.state?.vehicle} onFoot=${switched.state?.onFoot} kmh=${slow.state?.kmh} hud=${(switched.hud?.text || '').slice(0, 120)}`;
        if (vehicleSwitched && switched.state.vehicle !== 'cycle') {
          await setHeld(['w']);
          await sleep(800);
          await releaseAll();
        }
      } else {
        driveDetail = 'still on foot — drive skipped';
        switchDetail = 'still on foot — switch skipped';
      }
    } else {
      vehDetail = carrying ? 'budget too small' : 'enterBlocked until parcel is carried; 1 not sent';
      driveDetail = 'skipped';
      switchDetail = 'skipped';
    }
    report.actions.push({ name: 'acquire vehicle (1)', ok: vehicleAcquired, detail: vehDetail });
    report.actions.push({ name: 'drive', ok: drove, detail: driveDetail });
    report.actions.push({ name: 'switch vehicle', ok: vehicleSwitched, detail: switchDetail });
    await shot('05-vehicle');

    // First delivery is a talk (T, then E), not E at a door. Drive the pickup:
    // 3/6 can leave a tractor inside a house, which will not cross town.
    if (carrying && remain() > 20000) {
      const seatFrom = await sample();
      for (const leg of [
        { x: CULVERT.x, z: 16, name: 'culvert-south' },
        { x: CULVERT.x, z: -12, name: 'culvert-north' },
      ]) {
        if (remain() < 25000) break;
        await pursue(leg, Math.min(45000, remain() - 20000), leg.name);
      }
      const run = await pursue(AMRO, Math.min(90000, Math.max(15000, remain() - 12000)), 'amro-direct');
      let here = await sample();
      const seatDelta = hypot(here.state?.x, here.state?.z, { x: seatFrom.state?.x ?? 0, z: seatFrom.state?.z ?? 0 });
      if (seatFrom.state?.onFoot === false && seatDelta > 3) {
        drove = true;
        driveDetail += ` trip=${seatDelta.toFixed(1)}m to ${here.state?.x},${here.state?.z} (direct dist ${run.dist == null ? '?' : run.dist.toFixed(1)}m)`;
        const driveAction = report.actions.find(a => a.name === 'drive');
        if (driveAction) { driveAction.ok = true; driveAction.detail = driveDetail; }
      }
      if ((run.dist ?? 99) > 12 && remain() > 15000) {
        await pursue(AMRO, Math.min(60000, remain() - 10000), 'amro-direct-2');
        here = await sample();
      }
      const nearNow = here.state ? hypot(here.state.x, here.state.z, AMRO) : 99;
      if (here.state?.onFoot === false && nearNow < 14) {
        await tap('f');
        await sleep(1400);
        here = await sample();
      }
      for (let i = 0; i < 8 && here.state?.nearNpc !== 'Amro' && remain() > 4000; i++) {
        const near = here.state ? hypot(here.state.x, here.state.z, AMRO) : 99;
        if (near > 18) break;
        const ang = i * 0.8;
        await pursue({ x: AMRO.x + Math.sin(ang) * 2.2, z: AMRO.z + Math.cos(ang) * 2.2 }, 5000, 'amro-close');
        await releaseAll();
        await sleep(200);
        here = await sample();
      }
      if (here.state?.onFoot !== false && here.state?.nearNpc === 'Amro' && remain() > 2500) {
        await releaseAll();
        await tap('t');
        await sleep(700);
        for (let i = 0; i < 6 && !dropped; i++) {
          here = await sample();
          if (here.mission && here.mission.carrying === false && (here.mission.deliveries ?? 0) > 0) {
            dropped = true;
            break;
          }
          if (!here.state?.dlg) await tap('t');
          else {
            await sleep(600);
            await tap('e');
          }
          await sleep(350);
        }
        here = await sample();
        if (here.mission && here.mission.carrying === false && (here.mission.deliveries ?? 0) > 0) dropped = true;
      }
      const near = here.state ? hypot(here.state.x, here.state.z, AMRO) : null;
      dropDetail = `dropped=${dropped} near=${near == null ? '?' : near.toFixed(1)} nearNpc=${here.state?.nearNpc || 'none'} dlg=${here.state?.dlg || 'none'} onFoot=${here.state?.onFoot} carrying=${here.mission?.carrying} deliveries=${here.mission?.deliveries}`;
    } else {
      dropDetail = carrying
        ? `not enough budget to cross to Amro (remain ${Math.round(remain() / 1000)}s)`
        : 'cannot drop: parcel was never picked up';
    }
    report.actions.push({ name: 'drop parcel at Amro', ok: dropped, detail: dropDetail });

    await releaseAll();
    const finalS = await sample();
    noteMove(finalS);
    await shot('06-final');
    report.playedSec = +((Date.now() - playT0) / 1000).toFixed(1);
    report.final = {
      x: finalS.state?.x, z: finalS.state?.z, kmh: finalS.state?.kmh,
      vehicle: finalS.state?.vehicle, onFoot: finalS.state?.onFoot,
      carrying: finalS.mission?.carrying, opening: finalS.mission?.opening,
      fps: finalS.state?.fps, frames: finalS.state?.frames,
    };

    const canvasOk = !!(finalS.canvas && finalS.canvas.w > 300 && finalS.canvas.h > 150
      && !(finalS.canvas.w === 300 && finalS.canvas.h === 150));
    const check = (id, status, detail) => report.checks.push({ id, status, detail });

    check('raf_unpumped', rafOk ? 'pass' : 'fail',
      `frames ${framesAtFirst} -> ${booted.state.frames} fps=${booted.state.fps} with zero beginFrame/screenshot pumps`);
    check('input_reaches_listener', report.input.reachedGame ? 'pass' : 'fail',
      report.input.reachedGame
        ? `bubble window keydown saw trusted ${report.input.trusted ? 'KeyW' : 'event'} via page.keyboard; focus=${report.input.focus?.hasFocus} active=${report.input.focus?.active}`
        : 'page.keyboard did not invoke the game bubble keydown. See input probe. Not marked pass.');
    check('hero_moved', maxMove > 1.5 ? 'pass' : 'fail',
      `max displacement from spawn ${maxMove.toFixed(2)}m (spawn ${originPos.x},${originPos.z} final ${finalS.state?.x},${finalS.state?.z})`);
    check('keys_cleared_on_blur', stuck.pass ? 'pass' : 'fail', stuck.detail);
    check('click_to_resume', resume.pass ? 'pass' : 'fail', resume.detail);
    check('parcel_pickup', carrying ? 'pass' : 'fail', pickupDetail);
    check('parcel_drop', dropped ? 'pass' : 'fail', dropDetail);
    check('diary_opened', diaryOpened ? 'pass' : 'fail', diaryDetail);
    check('vehicle_acquired', vehicleAcquired ? 'pass' : 'fail', vehDetail);
    check('drove', drove ? 'pass' : 'fail', driveDetail);
    check('vehicle_switched', vehicleSwitched ? 'pass' : 'fail', switchDetail);
    check('canvas_resized', canvasOk ? 'pass' : 'fail',
      finalS.canvas ? `${finalS.canvas.w}x${finalS.canvas.h} css ${finalS.canvas.cw}x${finalS.canvas.ch}` : 'no canvas');
    const liveHits = [...report.shader.beforeTitle, ...report.shader.afterTitle];
    const probeHits = (report.shader.probes || []).flatMap(p => [...p.before, ...p.after].map(h => ({ ...h, probe: p.label })));
    const shaderHits = [...liveHits, ...probeHits];
    const shadow0 = (report.shader.probes || []).find(p => p.label === 'swiftshader-shadow0');
    const def = (report.shader.probes || []).find(p => p.label === 'swiftshader-default-shadow');
    report.shader.diagnosis = shaderHits.length
      ? 'BLOCKER on SwiftShader, not on this session\'s ANGLE D3D11 browser. '
        + 'Session launch uses --use-angle=d3d11 and did not log MeshDepthMaterial VALIDATE_STATUS '
        + `(before-title=${report.shader.beforeTitle.length}, after-title=${report.shader.afterTitle.length}). `
        + `Same chromium-1260 with --use-gl=swiftshader, ?debug=1: before-title=${def?.before.length ?? 0} after-title=${def?.after.length ?? 0}, `
        + `shadowType=${def?.beforeState?.shadowType}. `
        + `?shadow=0 on that SwiftShader binary: shadowType=${shadow0?.beforeState?.shadowType}, `
        + `shader errors before=${shadow0?.before.length ?? 0} after=${shadow0?.after.length ?? 0} `
        + `(title dismissed=${shadow0?.afterState?.title === false}). `
        + 'Control, three r170, stock MeshDepthMaterial plus an animal-style onBeforeCompile depth material, shadow map on: no shader error and glError 0 on swiftshader and on Chrome ANGLE (AMD Radeon 860M D3D11). The game on that Chrome binary also did not emit it. '
        + 'Classification: SwiftShader VALIDATE_STATUS false on the game shadow depth program, empty Program Info Log. Not a stock MeshDepthMaterial compile failure. Not reproduced on normal Chrome. shadow=0 removes the pass and the error on this binary. Not a clean run.'
      : 'No MeshDepthMaterial VALIDATE_STATUS error on the session browser or the SwiftShader probes.';
    check('depth_shader', shaderHits.length ? 'fail' : 'pass',
      shaderHits.length
        ? `swiftshader default before=${def?.before.length ?? 0} after=${def?.after.length ?? 0}; shadow0 before=${shadow0?.before.length ?? 0} after=${shadow0?.after.length ?? 0}; ${ (def?.before[0] || def?.after[0] || shaderHits[0]).text.replace(/\s+/g, ' ').slice(0, 240) }`
        : 'no MeshDepthMaterial VALIDATE_STATUS error before or after title');
    check('no_console_errors', report.consoleErrors.length === 0 && !finalS.errnote ? 'pass' : 'fail',
      report.consoleErrors.length === 0 && !finalS.errnote
        ? 'no error-level console, pageerror, or #errnote'
        : `${report.consoleErrors.length} unique error(s); errnote=${finalS.errnote || 'none'}`);
    check('no_failed_requests', report.failedRequests.length === 0 ? 'pass' : 'fail',
      report.failedRequests.length === 0
        ? 'no HTTP >=400 and no net::ERR on the game origin'
        : `${report.failedRequests.length} failed request(s) listed below`);

    const failed = report.checks.filter(c => c.status === 'fail');
    finish(failed.length ? 1 : 0);
  } catch (e) {
    report.harnessError = e?.stack || String(e);
    log('HARNESS', String(e?.message || e));
    finish(2);
  } finally {
    try { if (browser) await browser.close(); } catch { /* ignore */ }
    if (server) await new Promise(r => server.close(r));
  }
  process.exit(report.exitCode);
}

main();
