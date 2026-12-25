// Drive82 lane05 self-test: ratchet covers every shipped GLB; an
// uncensused GLB or a missing file fails; fleet model is pinned.
import { cpSync, mkdtempSync, rmSync, copyFileSync, unlinkSync }
  from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { census, CEILINGS, FLEET_NEAR_DRAWS, FLEET_NEAR_CEILING }
  from './perf-gate.mjs';

let fails = 0;
const check = (name, cond) => {
  console.log(cond ? 'ok' : 'FAIL', name); if (!cond) fails++;
};
const real = census('public/assets');
check(`27/27 GLBs under ceiling (rows ${real.rows.length}, errors ${real.errors})`,
  real.rows.length === 27 && real.errors.length === 0 &&
  Object.keys(CEILINGS).length === 27); // Drive95 +horse/cow/dog/camel/willys/ttruck
check(`fleet near model pinned ${FLEET_NEAR_CEILING} (got ${real.fleetNearDraws})`,
  real.fleetNearDraws === FLEET_NEAR_CEILING &&
  Object.keys(FLEET_NEAR_DRAWS).length === 15);
check('single-atlas kept vehicles 5-6 draws / ~19k tris (Drive84 cab-glass +1 bus/ptruck/rpickup)',
  ['bus.glb', 'thar.glb', 'ptruck.glb', 'rpickup.glb'].every(f => {
    const r = real.rows.find(x => x.file === f);
    return r.draws === (f === 'thar.glb' ? 5 : 6) && r.tris > 19_000 && r.tris < 19_600;
  }));
const tmp = mkdtempSync(join(tmpdir(), 'perf-gate-'));
try {
  cpSync('public/assets', tmp, { recursive: true });
  copyFileSync(join(tmp, 'hero.glb'), join(tmp, 'extra-uncensused.glb'));
  check('uncensused shipped GLB fails',
    census(tmp).errors.some(e => /extra-uncensused.*uncensused/.test(e)));
  unlinkSync(join(tmp, 'extra-uncensused.glb'));
  unlinkSync(join(tmp, 'bus.glb'));
  check('missing bus.glb fails',
    census(tmp).errors.some(e => /bus\.glb.*missing/.test(e)));
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(`perf-gate tests: ${fails ? fails + ' FAIL' : 'PASS'}`);
if (fails) process.exit(1);
