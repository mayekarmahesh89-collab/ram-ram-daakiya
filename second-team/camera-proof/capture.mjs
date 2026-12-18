// Team B camera proof capture via CDP (headless Chromium, SwiftShader).
// Usage: node capture.mjs <out.png> <url> <waitMs> [evalJsFile]
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
const [out, url, waitMs, evalFile] = process.argv.slice(2);
const chrome = spawn(process.env.HOME + '/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
  ['--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
   '--remote-debugging-port=19436','--window-size=960,540','--hide-scrollbars','--disable-dev-shm-usage','--user-data-dir=/tmp/camproof-p4','about:blank'],
  { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch('http://127.0.0.1:19436/json')).json(); break; }
  catch { await sleep(300); }
}
console.log('targets',targets&&targets.length); const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
console.log('navigating'); await send('Page.navigate', { url }); console.log('navigated');
await sleep(+waitMs || 9000);
if (evalFile) {
  const expr = readFileSync(evalFile, 'utf8');
  const r = await send('Runtime.evaluate',
    { expression: expr, awaitPromise: true, returnByValue: true });
  console.log(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails ?? r, null, 1).slice(0, 4000));
}
console.log('capturing'); const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: false, captureBeyondViewport: false });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('wrote', out);
ws.close(); chrome.kill('SIGKILL');
