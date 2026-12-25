// Drive94 camel placement pins; Drive95: animated kenchoo camel
// replaces the static Mint mesh (idle clip in GLB, phase-offset
// per camel — no camelIdle whole-body law any more).
import { CAMELS, CAMEL_DIMS } from './camelAmbient.ts';
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++; };

ok(CAMELS.length === 2, 'two ambient camels');
for (const c of CAMELS) {
  ok(c.x > -15 && c.x < -10, `camel x ${c.x} in west grazing strip`);
  ok(!(c.x > -9.65 && c.x < 5.65 && c.z > 34.85 && c.z < 41.15),
    'camel outside haveli hall rect');
  ok(Math.hypot(c.x + 12, c.z - 32) > 3 && Math.hypot(c.x + 11, c.z - 27) > 3,
    'camel clear of cow homes');
  ok(c.scale > .85 && c.scale < 1.1, 'camel scale near real size');
}
ok(CAMEL_DIMS.h > 2 && CAMEL_DIMS.h < 2.4, 'dromedary head height real metres');
ok(CAMEL_DIMS.len > 2 && CAMEL_DIMS.len < 2.6, 'dromedary length real metres');
// Idle clip phase offsets differ (no lockstep statues).
ok(CAMELS[0].phase !== CAMELS[1].phase, 'camel idle phases differ');
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
if (fails) throw new Error(`${fails} camel test failures`);
