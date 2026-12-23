// Drive71 lane01 (#5) self-test: census covers every shipped GLB and
// every seated vehicle; an uncensused GLB or a missing file fails.
import { cpSync, mkdtempSync, rmSync, copyFileSync, unlinkSync }
  from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { census, ASSETS, VEHICLES, PALE_EXEMPTIONS }
  from './material-census.mjs';

let fails = 0;
const check = (name, cond) => {
  console.log(cond ? 'ok' : 'FAIL', name); if (!cond) fails++;
};
const real = census('public/assets');
check(`17/17 GLBs censused (got ${real.coverage.censused}/${real.coverage.glbOnDisk})`,
  real.coverage.glbOnDisk === 17 && real.coverage.censused === 17);
check(`seated 9/9 incl Digiboy sedan/lorry/bike (got ${real.coverage.seatedVehicles}/${real.coverage.vehicles})`,
  real.coverage.seatedVehicles === 9 &&
  ['sedan', 'lorry', 'bike'].every(v =>
    real.rows.some(r => r.state === 'seated-' + v)));
check(`51 rows, zero errors (got ${real.rows.length}, ${real.errors})`,
  real.rows.length === 51 && real.errors.length === 0);
check('every asset row carries a sha256',
  real.assets.every(a => /^[0-9a-f]{64}$/.test(a.sha256)));
const pickup = real.assets.find(a => a.file === 'pickup.glb');
check(`pickup lamp-lens white verts exempted+counted, not hidden (${pickup.exemptWhiteVerts})`,
  pickup.exemptWhiteVerts === 355 && pickup.whiteVertFrac === 0 &&
  PALE_EXEMPTIONS.length === 3);
check('ASSETS table has no duplicates',
  new Set(ASSETS.map(a => a.file)).size === ASSETS.length &&
  VEHICLES.length === 9);
const tmp = mkdtempSync(join(tmpdir(), 'census-'));
try {
  cpSync('public/assets', tmp, { recursive: true });
  copyFileSync(join(tmp, 'hero.glb'), join(tmp, 'extra-uncensused.glb'));
  check('uncensused shipped GLB fails completeness',
    census(tmp).errors.some(e => /extra-uncensused.*no census row/.test(e)));
  unlinkSync(join(tmp, 'extra-uncensused.glb'));
  unlinkSync(join(tmp, 'sedan.glb'));
  check('missing sedan.glb fails (row + seated coverage)',
    census(tmp).errors.some(e => /sedan/.test(e)));
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(fails ? `CENSUS TEST FAIL ${fails}` : 'CENSUS TEST PASS');
process.exit(fails ? 1 : 0);
