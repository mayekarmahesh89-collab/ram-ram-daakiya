// B54 (Drive28, L8/T6) — drop-in replacement for rebuild/bundle.mjs.
// Single-file ZERO-FETCH bundle hardening + hard size budget.
//
// What changed vs the old 21-line bundler (which inlined EVERY .glb in
// public/assets, had one regex check, and no budget):
//   1. Inline ONLY referenced GLBs. Authority, in order:
//        a. rebuild/asset-manifest.json if present (T2's manifest; accepted
//           shapes: ["hero.glb",...] | {assets:[{file|name|path|url}]} |
//           {assets:["hero.glb"]} | {"hero.glb":{...}}), cross-checked
//           against src references;
//        b. otherwise the set of quoted 'assets/<name>.glb' literals scanned
//           from src/**/*.ts (today: main.ts, world/assets.ts,
//           world/buildings.ts — all 15 public GLBs).
//   2. FAIL LOUDLY, write nothing, on: referenced-but-missing GLB,
//      present-but-unreferenced GLB (the dakghar.glb class — wire it or
//      delete it, it does not silently ship), duplicate basename, bad GLB
//      header (magic/version/declared length != file size), !=1 JS chunk,
//      any other dist asset (css/wasm/font) that would be left external,
//      module-script replacement not happening exactly once.
//   3. Assert zero external refs in the HTML SHELL (tags/attrs/<style>):
//      no src=/href=/poster=/action= to anything but data:/blob:/#, no
//      <link>, no CSS url()/@import except data:. (Scanning inside the JS
//      for "fetch("/"https://" would false-positive on three.js internals
//      and licence strings, so runtime is enforced instead — point 4.)
//   4. Inject a runtime zero-fetch guard BEFORE the GLB map and module:
//      window.__PANEL_BUNDLE__=true; fetch only allows blob:/data: (the
//      assets.ts shim serves captured texture blobs from memory on top of
//      this), XHR/WebSocket/EventSource/sendBeacon throw. Paired with the
//      assets.ts patch (assets-panel-guard.patch): a GLB missing from the
//      map in a panel build rejects loudly instead of loadAsync(url)
//      network fallback -> CSP failure + fallback box. Dev builds (no
//      __GLB_B64) keep the URL load + retry path untouched.
//   5. Print size breakdown (shell / JS / per-GLB raw->base64, sorted) and
//      enforce a HARD total-HTML budget. Default 11 MiB: today is
//      ~11,100,181 B (10.59 MiB; 7,640,736 B GLB -> 10,187,672 B base64 +
//      905,652 B JS + ~6.9 KB shell), so headroom is ~434 KB (~4%) — any
//      new GLB over ~325 KB raw fails until the integrator explicitly
//      raises the budget (--budget-mib / BUNDLE_BUDGET_MIB) or T2
//      decimation / meshopt+KTX2 buys the space back. Raising it must be
//      a deliberate, visible act, never a silent side effect of adding
//      an asset.
//   6. Atomic output: all checks pass before anything is written; write to
//      <out>.tmp then rename, so a failed bundle never clobbers the last
//      good panel HTML.
//
// Drive46 w03: the game JS is emitted as a CLASSIC script, not
// type="module" — the panel platform refuses module scripts in private
// rendering (Drive45 install needed a manual 14-byte attribute removal,
// so the installed file was not the verbatim bundle). The Vite chunk has
// no imports/exports; wrapping it in a strict IIFE preserves module
// scope/strict semantics (incl. undefined top-level `this`), and the
// bundler now FAILS if the chunk ever stops parsing as a classic script
// (import/export/import.meta/top-level await) instead of shipping a
// bundle the panel silently refuses. Guard/GLB order, before-</body>
// placement and appendToBody DOMContentLoaded queueing are unchanged.
//
// Usage: node bundle.mjs <out.html> [--budget-mib <n>]   (npm run build first)
import {
  readFileSync, writeFileSync, readdirSync, existsSync, renameSync, statSync,
} from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { Script } from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = args.find(a => !a.startsWith('--'));
const budgetArg = args.find(a => a.startsWith('--budget-mib='));
const BUDGET = Math.floor(
  Number(budgetArg?.split('=')[1] ?? process.env.BUNDLE_BUDGET_MIB ?? 11) * 1048576);
if (!out || !(BUDGET > 0)) {
  console.error('usage: node bundle.mjs <out.html> [--budget-mib <n>]');
  process.exit(1);
}
const fail = msg => { console.error(`\nBUNDLE FAIL: ${msg}\n`); process.exit(1); };
const kib = n => `${(n / 1024).toFixed(1)} KiB`;

// ---------- 1. referenced set (manifest, else src scan) ----------
function scanSrcRefs() {
  const refs = new Set();
  const walk = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      // Test files are not shipped; their dynamic fixture paths must not
      // trip the shipped-code dynamic-GLB guard (Drive63 lane15 tyreWhite).
      else if (/\.(ts|tsx|js|mjs|html)$/.test(e.name) && !/\.test\.(ts|tsx|js|mjs)$/.test(e.name)) {
        const text = readFileSync(p, 'utf8');
        for (const m of text.matchAll(/['"`](?:\.?\/)?assets\/([\w.-]+\.glb)['"`]/g))
          refs.add(m[1]);
        // A dynamically-built GLB path cannot be manifest-checked: refuse it
        // rather than guess (comment mentions like "hero.glb" are unquoted
        // or not assets/-prefixed, so they do not trip this).
        for (const m of text.matchAll(/['"`][^'"`]*assets\/[^'"`]*\$\{[^'"`]*\.glb/g))
          fail(`dynamic GLB path in ${p}: ${m[0]} — use a literal 'assets/<name>.glb' so the bundle can verify it`);
      }
    }
  };
  walk(join(root, 'src'));
  return refs;
}
function manifestRefs() {
  const p = join(root, 'asset-manifest.json');
  if (!existsSync(p)) return null;
  let data;
  try { data = JSON.parse(readFileSync(p, 'utf8')); }
  catch (e) { fail(`asset-manifest.json is not valid JSON: ${e.message}`); }
  const list = Array.isArray(data) ? data
    : Array.isArray(data.assets) ? data.assets
    : data.assets && typeof data.assets === 'object' ? Object.keys(data.assets)
    : Object.keys(data);
  const refs = new Set();
  for (const item of list) {
    const raw = typeof item === 'string' ? item
      : item?.file ?? item?.name ?? item?.path ?? item?.url;
    if (typeof raw !== 'string' || !raw.endsWith('.glb'))
      fail(`asset-manifest.json entry has no .glb file/name/path/url: ${JSON.stringify(item)}`);
    refs.add(basename(raw));
  }
  return refs;
}
const srcRefs = scanSrcRefs();
const manRefs = manifestRefs();
if (manRefs) {
  const unlisted = [...srcRefs].filter(r => !manRefs.has(r));
  if (unlisted.length)
    fail(`src references GLB(s) absent from asset-manifest.json: ${unlisted.join(', ')} — add them to the manifest (with tri/byte budget) or remove the reference`);
}
const referenced = manRefs ?? srcRefs;
if (!referenced.size) fail('no referenced GLBs found (src scan + manifest both empty) — refusing to bundle blind');

// ---------- 2. public/ cross-check: missing + unreferenced ----------
const pubDir = join(root, 'public/assets');
const present = existsSync(pubDir)
  ? readdirSync(pubDir).filter(f => f.endsWith('.glb')) : [];
const missing = [...referenced].filter(r => !present.includes(r));
if (missing.length)
  fail(`referenced GLB(s) MISSING from public/assets: ${missing.join(', ')} — build stopped instead of shipping a panel fallback box (L8/T6 accept)`);
const unreferenced = present.filter(f => !referenced.has(f));
if (unreferenced.length)
  fail(`unreferenced GLB(s) in public/assets: ${unreferenced.join(', ')} — wire them up (src literal + manifest) or delete them; unreferenced assets do not ship`);

// ---------- 3. dist shape: exactly one JS, nothing else external ----------
const distAssets = readdirSync(join(root, 'dist/assets'));
const jsFiles = distAssets.filter(f => f.endsWith('.js'));
if (jsFiles.length !== 1)
  fail(`expected exactly 1 JS chunk in dist/assets, found ${jsFiles.length}: ${jsFiles.join(', ') || '(none)'} — code-splitting breaks the single-file panel bundle`);
const stray = distAssets.filter(f => !f.endsWith('.js') && !f.endsWith('.glb'));
if (stray.length)
  fail(`dist/assets contains non-inlinable file(s): ${stray.join(', ')} — css/wasm/fonts would be external fetches in the panel`);
let html = readFileSync(join(root, 'dist/index.html'), 'utf8');
const shellBytes = Buffer.byteLength(html);
const js = readFileSync(join(root, 'dist/assets', jsFiles[0]), 'utf8');

// ---------- 4. shell external-ref assertion (pre + post inject) ----------
function assertShellClean(doc, when) {
  // Strip inline script/style bodies; what remains is tags + attributes.
  const shell = doc
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>')
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (m, css) => {
      for (const u of css.matchAll(/url\(\s*['"]?([^'")]+)/gi))
        if (!u[1].startsWith('data:')) fail(`${when}: CSS url() external ref: ${u[1]}`);
      if (/@import/i.test(css)) fail(`${when}: CSS @import is an external fetch`);
      return '<style></style>';
    });
  if (/<link\b/i.test(shell)) fail(`${when}: <link> in shell — external fetch in panel`);
  for (const m of shell.matchAll(/\b(?:src|href|poster|action|data|background)\s*=\s*["']([^"']*)["']/gi)) {
    const v = m[1].trim();
    if (v && !/^(data:|blob:|#)/i.test(v))
      fail(`${when}: external reference in shell: ${m[0]} — panel bundle must need zero network`);
  }
}
assertShellClean(html.replace(/<script type="module"[^>]*src="[^"]*"><\/script>/, ''), 'dist/index.html');
// Licence gate (w53): footer is the only credits the single-file bundle
// carries — refuse to bundle without MIT permission text or with the false
// "CREDITS.md shipped" claim. Full TASL gate: tools/credits-gate.mjs.
if (/CREDITS\.md shipped with the game/.test(html)) fail('dist/index.html footer falsely claims CREDITS.md ships in the single-file bundle');
if (!html.includes('Permission is hereby granted') || !html.includes('three.js authors'))
  fail('dist/index.html missing three.js MIT copyright+permission notice — restore credits footer (see CREDITS.md)');

// ---------- 5. inline referenced GLBs (header-checked) + breakdown ----------
const glbs = {};
const rows = [];
for (const f of [...referenced].sort()) {
  const buf = readFileSync(join(pubDir, f));
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF')
    fail(`${f}: not a GLB (bad magic) — refusing to inline`);
  const version = buf.readUInt32LE(4), declared = buf.readUInt32LE(8);
  if (version !== 2 || declared !== buf.length)
    fail(`${f}: GLB header version=${version} declared=${declared}B actual=${buf.length}B — corrupt/truncated asset`);
  // Licence gate (Drive32 w22/w25): a Blender re-export once stripped
  // asset.copyright/extras from pickup/truck/tractor (all CC BY). Refuse to
  // bundle extractable models with notices removed; exact TASL text is
  // checked by `npm run credits:check` (tools/restore-glb-credits.py).
  try {
    const jlen = buf.readUInt32LE(12);
    const asset = JSON.parse(buf.toString('utf8', 20, 20 + jlen)).asset ?? {};
    if (!asset.copyright || !asset.extras?.license || !asset.extras?.source)
      fail(`${f}: GLB licence metadata missing (asset.copyright/extras) — run: python3 tools/restore-glb-credits.py public/assets /tmp/glb-credits && cp /tmp/glb-credits/*.glb public/assets/`);
  } catch (e) {
    if (String(e.message).includes('licence metadata')) throw e;
    fail(`${f}: GLB JSON chunk unparseable (${e.message}) — corrupt asset`);
  }
  // Drive62 lane10: gzip before base64. GLB JSON (NPC animation
  // accessor/bufferView tables) and unquantised float attributes
  // compress hard; measured (Drive62, 17 GLBs after house-b dedup)
  // 6,669,460 raw -> 3,273,802 gzip, base64 8,892,632 -> 4,365,088 B
  // (see breakdown print). Runtime inflates via
  // DecompressionStream('gzip') (assets.ts embeddedBytesAsync) —
  // no fetch/XHR/eval, zero-fetch guard unchanged. Header/licence
  // checks above run on the RAW bytes; sha is of the raw GLB.
  // mtime:0 keeps the bundle byte-reproducible.
  const gz = gzipSync(buf, { level: 9, mtime: 0 });
  const b64 = gz.toString('base64');
  glbs[f] = b64;
  rows.push({ f, raw: buf.length, gz: gz.length, b64: b64.length,
    sha: createHash('sha256').update(buf).digest('hex').slice(0, 12) });
}
const guard = `<script>window.__PANEL_BUNDLE__=true;(()=>{`
  + `const of=window.fetch.bind(window);`
  + `window.fetch=(i,init)=>{const u=typeof i==='string'?i:i instanceof URL?i.href:i.url;`
  + `if(/^(blob:|data:)/.test(u))return of(i,init);`
  + `return Promise.reject(new Error('zero-fetch panel bundle: blocked fetch '+u));};`
  + `const xo=XMLHttpRequest.prototype.open;`
  + `XMLHttpRequest.prototype.open=function(m,u){if(!/^(blob:|data:)/.test(String(u)))`
  + `throw new Error('zero-fetch panel bundle: blocked XHR '+u);return xo.apply(this,arguments);};`
  + `for(const k of['WebSocket','EventSource'])window[k]=class{constructor(u){`
  + `throw new Error('zero-fetch panel bundle: blocked '+k+' '+u);}};`
  + `if(navigator.sendBeacon)navigator.sendBeacon=()=>{`
  + `throw new Error('zero-fetch panel bundle: blocked sendBeacon');};})();</script>`;
// Drive72 lane11: GLB payload as a JSON DATA BLOCK, not JS. Lane15
// deferred execution past DOMContentLoaded but kept ~4.4MB of base64
// string literals inside the starter script, so the JS parser still
// scanned all of it before DCL (cold Node vm compile of the Drive70
// payloads: lane15 wrapper 163-203ms vs 133-143ms with the payload
// out of JS; old sync GLB script alone ~18ms compile + exec, game
// init execution on top was the audit-timeout mechanism). Browsers
// do not JS-parse <script type="application/json"> data blocks; the
// starter JSON.parse()s it inside start() after DCL + paint (30-63ms
// here, behind the loading card), assigns window.__GLB_B64 (the
// assets.ts contract, unchanged) and removes the node so the 4.4MB
// DOM text is freed. Base64 + filenames cannot contain </script or
// <!--; assert anyway so a future payload shape fails the bundle
// instead of breaking out of the data block.
const glbJson = JSON.stringify(glbs);
if (/<\/script|<!--/i.test(glbJson))
  fail('GLB JSON payload contains a script-breakout sequence — refusing to inline as a data block');
const inject = guard
  + `<script type="application/json" id="__GLB_JSON__">${glbJson}</script>`;
// Drive45 w12: Vite hoists the module tag into <head>. Replacing it in
// place put the inline module in <head> too; a panel host that executes
// inline scripts non-deferred then ran it before <body> existed and boot
// died at document.body.append (null) on the loading screen. Remove the
// tag wherever it is and inject guard + GLB map + module just before
// </body>, after all body markup, so init order never depends on
// module-defer semantics or host script handling.
let replaced = 0;
html = html.replace(/<script type="module"[^>]*src="[^"]*"><\/script>/g,
  () => { replaced++; return ''; });
if (replaced !== 1)
  fail(`module script tag replaced ${replaced} times (expected 1) — dist/index.html shape changed, bundle would be broken`);
if (!/<\/body>/.test(html))
  fail('no </body> in dist/index.html — cannot place bundle scripts after body markup');
// Drive46 w03: classic-script emission (see header). Strict IIFE keeps
// module scope/strict mode and undefined top-level `this`; the marker
// comment lets tooling/coordinator grep the game script unambiguously.
//
// Drive71 lane15 init yield: the classic script used to run the whole
// ~5.9MB bundle synchronously at parse time — GLB base64 assignment,
// JS parse, then main.ts top-level world build — so DOMContentLoaded
// could not fire until init finished and the panel audit (15s DCL
// timeout) timed out on slow CPUs. Now the inline script only
// registers a starter: GLB payload parse + game IIFE sit inside
// start() (Drive72 lane11: payload itself is a JSON data block,
// see inject above), which
// runs after DOMContentLoaded plus a paint yield (double rAF, 120ms
// timeout race so a hidden/throttled tab still boots). DCL therefore
// fires as soon as the HTML parses; the static loading card paints
// before init blocks the main thread. Semantics preserved: classic
// script, strict IIFE, undefined `this`, guard still first, GLB map
// still assigned before game code reads it, start runs exactly once
// (readyState branch covers hosts that inject after DCL already
// fired — a listener added then would never run).
const classicJs = `(function(){'use strict';/*__GAME_CLASSIC_IIFE__*/\n${js}\n}).call(undefined);`;
const deferredJs = `(function(){var started=false;`
  + `function start(){if(started)return;started=true;`
  + `var el=document.getElementById('__GLB_JSON__');`
  + `if(!el)throw new Error('panel bundle: GLB payload block missing — rebuild with bundle.mjs (zero-fetch)');`
  + `window.__GLB_B64=JSON.parse(el.textContent);el.remove();${classicJs}}`
  + `function schedule(){var fired=false;`
  + `function go(){if(fired)return;fired=true;setTimeout(start,0);}`
  + `if(window.requestAnimationFrame){`
  + `requestAnimationFrame(function(){requestAnimationFrame(go);});`
  + `setTimeout(go,120);}else go();}`
  + `if(document.readyState==='loading')`
  + `addEventListener('DOMContentLoaded',schedule,{once:true});`
  + `else schedule();})();`;
try { new Script(deferredJs); } // parse-only; never executed here
catch (e) {
  fail(`game JS does not parse as a classic script (${e.message}) — it likely gained import/export/import.meta/top-level await; the panel refuses type="module", so fix the chunk (single-file IIFE) instead of re-adding the attribute`);
}
html = html.replace(/<\/body>/, () => inject
  + `<script>${deferredJs.replace(/<\/script>/g, '<\\/script>')}</script></body>`);
if (/type\s*=\s*["']module["']/i.test(html))
  fail('bundled output still contains type="module" — panel platform refuses module scripts, bundle would not install verbatim');
const modAt = html.indexOf('/*__GAME_CLASSIC_IIFE__*/');
if (!(modAt > html.indexOf('id="loading"') && modAt < html.indexOf('</body>')))
  fail('bundle classic script not positioned after body markup / before </body> — boot would race DOM parsing');
if (!(html.indexOf('__PANEL_BUNDLE__') < html.indexOf('id="__GLB_JSON__"')
    && html.indexOf('id="__GLB_JSON__"') < modAt
    && html.indexOf('__GLB_B64') < modAt))
  fail('injection order broken: zero-fetch guard and GLB payload must precede the game script');
// Drive72 lane11: payload must stay OUT of the JS (data block) — a
// regression to an inline __GLB_B64={...} literal re-adds ~4.4MB to
// the pre-DOMContentLoaded JS parse.
if ((html.match(/id="__GLB_JSON__"/g) ?? []).length !== 1
    || /__GLB_B64\s*=\s*\{/.test(html)
    || !html.includes("window.__GLB_B64=JSON.parse(el.textContent)"))
  fail('GLB payload not in exactly one JSON data block parsed by the starter');
// Drive71 lane15: init must stay deferred past DOMContentLoaded —
// a regression to synchronous execution re-breaks the panel audit.
const dclAt = html.indexOf("addEventListener('DOMContentLoaded',schedule");
if (!(dclAt > modAt && html.includes('function start(){if(started)return;')))
  fail('deferred init wrapper missing — game script would run synchronously and block DOMContentLoaded');
if (!html.includes('__GLB_B64') || !html.includes('__PANEL_BUNDLE__'))
  fail('injection markers missing from output');
assertShellClean(html, 'bundled output');

// ---------- 6. size budget (hard) + breakdown ----------
const total = Buffer.byteLength(html);
const glbRaw = rows.reduce((s, r) => s + r.raw, 0);
const glbB64 = rows.reduce((s, r) => s + r.b64, 0);
console.log(`bundle size breakdown (${referenced.size} GLBs, ${manRefs ? 'manifest' : 'src-scan'} authority):`);
for (const r of [...rows].sort((a, b) => b.raw - a.raw))
  console.log(`  ${r.f.padEnd(22)} raw ${kib(r.raw).padStart(10)}  gzip ${kib(r.gz).padStart(10)}  base64 ${kib(r.b64).padStart(10)}  sha256:${r.sha}`);
console.log(`  ${'GLB subtotal'.padEnd(22)} raw ${kib(glbRaw).padStart(10)}  gzip ${kib(rows.reduce((s, r) => s + r.gz, 0)).padStart(10)}  base64 ${kib(glbB64).padStart(10)}`);
console.log(`  ${jsFiles[0].padEnd(22)} JS  ${kib(Buffer.byteLength(js)).padStart(10)}`);
console.log(`  ${'HTML shell'.padEnd(22)}     ${kib(shellBytes).padStart(10)}`);
console.log(`  TOTAL ${total.toLocaleString()} B (${(total / 1048576).toFixed(2)} MiB) / budget ${(BUDGET / 1048576).toFixed(2)} MiB`
  + ` — headroom ${((BUDGET - total) / 1024).toFixed(0)} KiB`);
if (total > BUDGET)
  fail(`HTML size ${total.toLocaleString()} B exceeds hard budget ${BUDGET.toLocaleString()} B by ${(total - BUDGET).toLocaleString()} B. `
    + `Decimate/compress (T2, meshopt+KTX2) or have the integrator explicitly raise --budget-mib. Nothing written.`);

// ---------- 7. atomic write ----------
const tmp = `${out}.tmp`;
writeFileSync(tmp, html);
renameSync(tmp, out);
console.log(`bundled ${out} ${(total / 1048576).toFixed(2)}MiB, ${rows.length} GLBs inlined, zero-fetch guard on, classic IIFE script deferred past DOMContentLoaded, GLB payload in JSON data block (no type=module), budget OK (${statSync(out).size.toLocaleString()} B on disk)`);
