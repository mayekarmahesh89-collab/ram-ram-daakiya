// B35 build-fail gate (v2 law): a second surface lookup anywhere is a
// fail. Run: node tools/surface-gate.mjs  (exit 1 on violation)
// Bans outside world/height.ts: defining surfaceAt, a SURF table, a
// mirrored FIELD_RECTS, ellipse-distance off-road drag/grip fallbacks.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const BANS = [
  [/function surfaceAt\s*\(/, 'second surfaceAt definition'],
  [/const SURF\s*[:=]/, 'mirrored SURF table'],
  [/const FIELD_RECTS\s*[:=]/, 'mirrored FIELD_RECTS'],
  [/Math\.abs\(e\w* - 1\) \* Math\.min\(LOOP\.a/, 'ellipse-distance off-road drag/grip'],
];
let bad = 0;
const walk = d => readdirSync(d).flatMap(f => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
});
for (const f of walk('src')) {
  if (f.endsWith('world/height.ts') || f.endsWith('.test.ts')) continue;
  const src = readFileSync(f, 'utf8');
  for (const [re, what] of BANS)
    if (re.test(src)) { console.log('FAIL', f, what); bad++; }
}
console.log(bad ? `SURFACE GATE FAIL ${bad}` : 'SURFACE GATE PASS');
process.exit(bad ? 1 : 0);
