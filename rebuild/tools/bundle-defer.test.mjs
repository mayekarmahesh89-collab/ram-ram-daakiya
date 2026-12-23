// Drive71 lane15 + Drive72 lane11: panel bundle init must yield
// past DOMContentLoaded, and the ~4.4MB GLB payload must stay out
// of the JS parser entirely (JSON data block, parsed in start()).
// The classic inline script used to assign the GLB base64 map and
// run main.ts top-level world build synchronously at parse time,
// so DCL waited for full init and the panel audit (15s DCL
// timeout) timed out. bundle.mjs now emits: zero-fetch guard,
// <script type="application/json" id="__GLB_JSON__"> payload, and
// a starter that registers for DCL (or schedules at once when
// injected after it) and runs payload-parse + game IIFE inside
// start(), exactly once, after a paint yield.
// Run: node tools/bundle-defer.test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../bundle.mjs', import.meta.url), 'utf8');
let n = 0;
const ok = (c, label) => { n++; if (!c) throw new Error(`bundle-defer FAIL ${label}`); };

// ---- structural: starter + data-block shape in bundle.mjs ----
ok(src.includes('function start(){if(started)return;started=true;'),
  'start once-guard');
ok(src.includes("var el=document.getElementById('__GLB_JSON__');")
  && src.includes('window.__GLB_B64=JSON.parse(el.textContent);el.remove();'),
  'starter parses GLB data block, assigns map, frees node');
ok(src.indexOf('JSON.parse(el.textContent)') < src.indexOf('${classicJs}}'),
  'GLB map assigned before game IIFE');
ok(src.includes('<script type="application/json" id="__GLB_JSON__">'),
  'GLB payload emitted as JSON data block');
ok(!src.includes('window.__GLB_B64=${JSON.stringify(glbs)}'),
  'no GLB payload literal inside JS (pre-DCL parse)');
ok(!src.includes('<script>window.__GLB_B64='),
  'no sync GLB script tag');
ok(src.includes('script-breakout sequence'),
  'bundler refuses payload that could break out of data block');
ok(src.includes("if(document.readyState==='loading')"),
  'readyState branch (post-DCL injection still boots)');
ok(src.includes("addEventListener('DOMContentLoaded',schedule,{once:true})"),
  'DCL listener once');
ok(src.includes('requestAnimationFrame(function(){requestAnimationFrame(go);})')
  && src.includes('setTimeout(go,120)'),
  'paint yield with throttled-tab timeout race');
ok(src.includes('deferred init wrapper missing'),
  'bundle output assertion present');
ok(src.includes('GLB payload not in exactly one JSON data block'),
  'data-block output assertion present');
ok(src.indexOf('const inject = guard') < src.indexOf('const deferredJs'),
  'zero-fetch guard precedes deferred script');

// ---- behavioural: emitted guard + starter in a stub DOM ----
// Fragments below are asserted present in bundle.mjs above, so a
// shape change there fails this test instead of drifting silently.
const payload = { 'hero.glb': 'H4sIAAAA+/8=', 'cycle.glb': 'H4sIAAAA' };
const payloadJson = JSON.stringify(payload);
ok(!/<\/script|<!--/i.test(payloadJson), 'payload JSON has no breakout');
ok(JSON.stringify(JSON.parse(payloadJson)) === payloadJson,
  'payload JSON round-trips byte-identical');

function boot(readyState) {
  const events = [];
  const timers = [];
  const rafQ = [];
  let dclListener = null;
  const el = { textContent: payloadJson,
    remove() { events.push('payload-node-removed'); } };
  const sandbox = {
    console,
    document: { readyState,
      getElementById: id => (id === '__GLB_JSON__' ? el : null) },
    navigator: {},
    XMLHttpRequest: class { open() {} },
    URL,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    requestAnimationFrame: fn => { rafQ.push(fn); return rafQ.length; },
    addEventListener: (type, fn) => {
      if (type === 'DOMContentLoaded') dclListener = fn;
    },
    fetch: () => Promise.resolve('network'),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // Zero-fetch guard, as emitted (fragments asserted in src).
  for (const frag of ['window.__PANEL_BUNDLE__=true',
    'zero-fetch panel bundle: blocked fetch ',
    'zero-fetch panel bundle: blocked XHR ',
    'zero-fetch panel bundle: blocked sendBeacon'])
    ok(src.includes(frag), `guard fragment in bundle.mjs: ${frag}`);
  vm.runInContext(`window.__PANEL_BUNDLE__=true;(()=>{`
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
    + `throw new Error('zero-fetch panel bundle: blocked sendBeacon');};})();`,
    sandbox);
  // Starter with a fake game IIFE recording boot order.
  const game = `(function(){'use strict';/*__GAME_CLASSIC_IIFE__*/`
    + `window.__bootOrder=(window.__GLB_B64&&window.__GLB_B64['hero.glb']`
    + `?'glb-before-game':'GAME-BEFORE-GLB');`
    + `window.__bootCount=(window.__bootCount||0)+1;}).call(undefined);`;
  vm.runInContext(`(function(){var started=false;`
    + `function start(){if(started)return;started=true;`
    + `var el=document.getElementById('__GLB_JSON__');`
    + `if(!el)throw new Error('panel bundle: GLB payload block missing');`
    + `window.__GLB_B64=JSON.parse(el.textContent);el.remove();${game}}`
    + `function schedule(){var fired=false;`
    + `function go(){if(fired)return;fired=true;setTimeout(start,0);}`
    + `if(window.requestAnimationFrame){`
    + `requestAnimationFrame(function(){requestAnimationFrame(go);});`
    + `setTimeout(go,120);}else go();}`
    + `if(document.readyState==='loading')`
    + `addEventListener('DOMContentLoaded',schedule,{once:true});`
    + `else schedule();})();`, sandbox);
  const flushTimers = () => { while (timers.length) timers.shift().fn(); };
  const flushRaf = () => { while (rafQ.length) rafQ.shift()(); };
  return { sandbox, events, timers, rafQ, flushTimers, flushRaf,
    fireDcl: () => { const f = dclListener; dclListener = null; f?.(); },
    hasDcl: () => !!dclListener };
}

{ // loading: nothing boots before DCL; DCL + paint yield boots once
  const b = boot('loading');
  ok(b.sandbox.__PANEL_BUNDLE__ === true, 'guard sets panel flag first');
  ok(b.hasDcl(), 'DCL listener registered at parse time');
  ok(b.sandbox.__GLB_B64 === undefined, 'GLB map unset before DCL');
  ok(b.sandbox.__bootCount === undefined, 'game not run before DCL');
  b.fireDcl();
  ok(b.sandbox.__bootCount === undefined,
    'game still deferred after DCL (paint yield)');
  b.flushRaf(); b.flushRaf(); b.flushTimers();
  ok(b.sandbox.__bootCount === 1, 'game booted exactly once');
  ok(b.sandbox.__bootOrder === 'glb-before-game',
    'GLB map assigned before game code reads it');
  ok(b.sandbox.__GLB_B64['hero.glb'] === payload['hero.glb']
    && b.sandbox.__GLB_B64['cycle.glb'] === payload['cycle.glb'],
    'GLB payload values intact');
  ok(b.events.includes('payload-node-removed'), 'payload node freed');
  // Timeout race + repeat DCL cannot double-boot.
  b.fireDcl(); b.flushRaf(); b.flushTimers();
  ok(b.sandbox.__bootCount === 1, 'no double boot from race/repeat');
  // Zero-fetch guard behaviour.
  let fetchErr = null;
  await b.sandbox.fetch('https://example.com/x.glb')
    .catch(e => { fetchErr = e; });
  ok(/blocked fetch/.test(fetchErr?.message ?? ''), 'guard blocks fetch');
  let xhrErr = null;
  try { new b.sandbox.XMLHttpRequest().open('GET', 'https://example.com'); }
  catch (e) { xhrErr = e; }
  ok(/blocked XHR/.test(xhrErr?.message ?? ''), 'guard blocks XHR');
  let wsErr = null;
  try { new b.sandbox.WebSocket('wss://example.com'); }
  catch (e) { wsErr = e; }
  ok(/blocked WebSocket/.test(wsErr?.message ?? ''), 'guard blocks WebSocket');
}
{ // injected after DCL: readyState branch still boots, once
  const b = boot('complete');
  ok(!b.hasDcl(), 'no DCL listener when already parsed');
  b.flushRaf(); b.flushRaf(); b.flushTimers();
  ok(b.sandbox.__bootCount === 1, 'post-DCL injection boots once');
  ok(b.sandbox.__bootOrder === 'glb-before-game',
    'post-DCL injection GLB order');
}
{ // hidden/throttled tab: 120ms timeout race boots without rAF
  const b = boot('loading');
  b.fireDcl();
  ok(b.timers.some(t => t.ms === 120), 'throttled-tab timeout armed');
  b.flushTimers(); // fires 120ms go() -> setTimeout(start,0) -> start
  ok(b.sandbox.__bootCount === 1, 'boots without rAF via timeout race');
}
console.log(`bundle-defer tests: ${n} PASS / 0 FAIL`);
