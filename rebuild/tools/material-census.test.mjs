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
check(`27/27 GLBs censused (got ${real.coverage.censused}/${real.coverage.glbOnDisk})`,
  real.coverage.glbOnDisk === 27 && real.coverage.censused === 27);
check(`seated 15/15 incl Digiboy + Drive79/95 kept-assets (got ${real.coverage.seatedVehicles}/${real.coverage.vehicles})`,
  real.coverage.seatedVehicles === 15 &&
  ['sedan', 'lorry', 'bike'].every(v =>
    real.rows.some(r => r.state === 'seated-' + v)));
check(`67 rows, zero errors (got ${real.rows.length}, ${real.errors})`,
  real.rows.length === 67 && real.errors.length === 0);
check('every asset row carries a sha256',
  real.assets.every(a => /^[0-9a-f]{64}$/.test(a.sha256)));
const pickup = real.assets.find(a => a.file === 'pickup.glb');
check(`pickup lamp-lens white verts exempted+counted, not hidden (${pickup.exemptWhiteVerts})`,
  pickup.exemptWhiteVerts === 355 && pickup.whiteVertFrac === 0 &&
  PALE_EXEMPTIONS.length === 3);
check('ASSETS table has no duplicates',
  new Set(ASSETS.map(a => a.file)).size === ASSETS.length &&
  VEHICLES.length === 15);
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
