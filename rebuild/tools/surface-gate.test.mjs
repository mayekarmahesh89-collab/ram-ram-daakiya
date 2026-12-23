// Drive71 lane01 (#64) self-test: planted mirrors MUST fail the gate,
// allowlisted presentation tables pass only at their exact file+name.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanSource, audit, ALLOWLIST } from './surface-gate.mjs';

let fails = 0;
const check = (name, cond) => {
  console.log(cond ? 'ok' : 'FAIL', name); if (!cond) fails++;
};
const planted = {
  'renamed grip/roll mirror': `const GRIPZ = {
    pucca: { grip: 1, roll: 0 }, mud: { grip: .45, roll: 1.25 },
    grass: { grip: .72, roll: .7 } };`,
  'SURFACE table in new file': `const SURFACE = {
    tarmac: { grip: 1 }, dirt: { grip: .8 }, mud: { grip: .45 } };`,
  'second surfaceAt': `export function surfaceAt(x, z) {
    return { kind: 'grass', grip: .72, roll: .7 }; }`,
  'mirrored FIELD_RECTS': `const FIELD_RECTS = [
    { x: -38, z: -22, w: 44, d: 26 }];`,
  'renamed rect list': `const KHET = [
    { x: -38, z: -22, w: 44, d: 26 }, { x: 34, z: -26, w: 40, d: 24 },
    { x: -36, z: 24, w: 42, d: 22 }];`,
  'kind-keyed presentation, unallowlisted': `const SHADES = {
    pucca: '#111', mud: '#222', grass: '#333', crop: '#444' };`,
  'drag/mu table': `const SLOW = { a: { drag: 1, mu: 1 },
    b: { drag: .5, mu: 1.3 } };`,
  'ellipse fallback': `const d = Math.abs(e - 1) * Math.min(LOOP.a, LOOP.b);`,
};
for (const [name, src] of Object.entries(planted))
  check(`planted ${name} caught`,
    scanSource('src/sim/planted.ts', src).length > 0);
// Allowlist is exact: same table at the wrong file still fails.
check('tyreScratch SURFACE only allowed in tyreScratch.ts',
  scanSource('src/ui/tyreScratch.ts',
    `const SURFACE = { tarmac: { gain: 1 }, dirt: { gain: .5 },
      mud: { gain: .3 } };`).length === 0 &&
  scanSource('src/sim/copy.ts',
    `const SURFACE = { tarmac: { gain: 1 }, dirt: { gain: .5 },
      mud: { gain: .3 } };`).length > 0);
check('CHARPAI_SURFACE scalar allowed only in seats.ts',
  scanSource('src/world/seats.ts',
    'export const CHARPAI_SURFACE = .529;').length === 0 &&
  scanSource('src/world/copy.ts',
    'export const CHARPAI_SURFACE = .529;').length > 0);
// Real tree: clean, every allowlist entry seen (no stale audit).
const real = audit('.');
check(`real tree clean (${real.scanned} files, ${real.seen.length}/${ALLOWLIST.length} allowlisted seen)`,
  real.errors.length === 0 && real.seen.length === ALLOWLIST.length);
// End-to-end: gate process exits 1 on a planted mirror in a copy.
const tmp = mkdtempSync(join(tmpdir(), 'surface-gate-'));
try {
  cpSync('src', join(tmp, 'src'), { recursive: true });
  writeFileSync(join(tmp, 'src/sim/planted-mirror.ts'),
    planted['renamed grip/roll mirror']);
  const r = spawnSync(process.execPath,
    [join(process.cwd(), 'tools/surface-gate.mjs')],
    { cwd: tmp, encoding: 'utf8' });
  check('gate exits 1 on planted mirror tree',
    r.status === 1 && /planted-mirror/.test(r.stdout));
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(fails ? `SURFACE GATE TEST FAIL ${fails}` : 'SURFACE GATE TEST PASS');
process.exit(fails ? 1 : 0);
