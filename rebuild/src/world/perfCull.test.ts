// Drive44 w02 — spawn-south tri-cap budget census, re-baselined
// Drive45 w13 to the w02 Drive44-bundle measurement.
// Run: node --experimental-strip-types src/world/perfCull.test.ts
import { CROP_CULL_M, CANOPY_DETAIL_CULL_M, SPAWN_SOUTH,
  MEASURED_SPAWN_SOUTH, SPAWN_DRAW_TRIM_W09, SPAWN_DRAW_TRIM_D52W07,
  SPAWN_TRIM_D53W06,
  spawnSouthSaving, projectedSpawnSouthTris } from './perfCull.ts';
import { TRI_CAP, DRAW_CAP } from './vram.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };

// Cull distances: inside fog start (115 m), outside near field.
ok(CROP_CULL_M === 90 && CANOPY_DETAIL_CULL_M === 100,
  `cull distances crop ${CROP_CULL_M} canopy ${CANOPY_DETAIL_CULL_M}`);
ok(CANOPY_DETAIL_CULL_M < 115 && CROP_CULL_M < CANOPY_DETAIL_CULL_M,
  'both culls land before fog, crops first');

// Cull delivery (Drive43 census arithmetic; Drive45 w02 census
// confirmed the saving lands in full: buildWorld 228,705 ->
// 213,943 with props chunking on top). Kept as delivery evidence,
// NOT as the current budget — the projection is stale.
ok(spawnSouthSaving() === 11_484,
  `spawn-south saving ${spawnSouthSaving()} (7332+3532+620)`);
const projected = projectedSpawnSouthTris();
ok(projected === 292_857, `stale projected spawn-south ${projected}`);
// The pre-trim state really was over: guard against quietly
// rebasing the baseline to make the budget pass.
ok(SPAWN_SOUTH.measuredTris - SPAWN_SOUTH.houseTrimSaving > TRI_CAP,
  'Drive43 trim alone still over cap (304,341) — this trim is load-bearing');

// Budget: Drive45 w02 measured 297,573/128 on the Drive44 bundle;
// Drive46 w02 trim cut the buildWorld census by 20,486 tris /
// 7 draws (277,087/121); Drive51 w09 trim cut it a further
// 1,036 tris / 6 draws (276,051/115); Drive52 w07 unchunking
// cut 8 more draws / 0 tris (276,051/107); Drive53 w06 trim
// cut a further 15,632 tris for +5 draws, giving the estimate
// below (margin 39,581/18). Census-delta estimate, not a
// bundle re-measure.
// Reserve = target margin 15k/8; a re-measure past it FAILS.
// Fix is a trim — never lower the reserve or re-baseline upward
// without a new measurement and a named trim paying for it.
const M = MEASURED_SPAWN_SOUTH;
ok(M.tris === 260_419 && M.draws === 112,
  `measured spawn-south ${M.tris} tris / ${M.draws} draws`);
ok(TRI_CAP - M.tris === 39_581 && DRAW_CAP - M.draws === 18,
  `margin ${TRI_CAP - M.tris} tris / ${DRAW_CAP - M.draws} draws`);
ok(M.tris <= TRI_CAP - M.triReserve,
  `measured ${M.tris} <= cap ${TRI_CAP} - ${M.triReserve} reserve`);
ok(M.draws <= DRAW_CAP - M.drawReserve,
  `measured draws ${M.draws} <= cap ${DRAW_CAP} - ${M.drawReserve} reserve`);
// Drift guard: Drive46 trim brought the estimate 15,770 tris
// BELOW the stale Drive44 projection (it was +4,716 above at
// Drive45). If this moves, a trim/growth landed: update the
// measurement, don't delete the guard.
ok(M.tris - projected === -32_438,
  `measured vs stale projection ${M.tris - projected}`);

// Drive51 w09: census delta is >=4 draws and brings even the
// worst reported spawn frame (127) under the reserve line.
const W = SPAWN_DRAW_TRIM_W09;
ok(W.censusBefore.draws - W.censusAfter.draws === 6,
  `w09 census draws ${W.censusBefore.draws} -> ${W.censusAfter.draws}`);
ok(W.censusBefore.tris - W.censusAfter.tris === 1_036,
  `w09 census tris ${W.censusBefore.tris} -> ${W.censusAfter.tris}`);
ok(W.worstReportedDrawsBefore
    - (W.censusBefore.draws - W.censusAfter.draws)
    <= DRAW_CAP - M.drawReserve,
  `worst reported ${W.worstReportedDrawsBefore} - 6 <= reserve line ${DRAW_CAP - M.drawReserve}`);

// Drive52 w07: unchunking delta is exactly 8 draws / 0 tris at
// spawn-north, and the estimate sits under the reserve line by
// more than the w09 worst-reported margin.
const D = SPAWN_DRAW_TRIM_D52W07;
ok(D.censusBefore.draws - D.censusAfter.draws === 8,
  `d52w07 census draws ${D.censusBefore.draws} -> ${D.censusAfter.draws}`);
ok(D.censusBefore.tris === D.censusAfter.tris,
  `d52w07 census tris unchanged ${D.censusAfter.tris}`);
ok(M.draws <= DRAW_CAP - M.drawReserve - 8 + 5,
  `d52w07+d53w06 estimate ${M.draws} <= reserve line - 3`);

// Drive53 w06: census delta is -15,632 tris / +5 draws at spawn
// and the estimate keeps >=2x the tri reserve and >2x the draw
// reserve of margin.
const T = SPAWN_TRIM_D53W06;
ok(T.censusBefore.tris - T.censusAfter.tris === 15_632,
  `d53w06 census tris ${T.censusBefore.tris} -> ${T.censusAfter.tris}`);
ok(T.censusAfter.draws - T.censusBefore.draws === 5,
  `d53w06 census draws ${T.censusBefore.draws} -> ${T.censusAfter.draws}`);
ok(TRI_CAP - M.tris >= 2 * M.triReserve
  && DRAW_CAP - M.draws >= 2 * M.drawReserve,
  `margin ${TRI_CAP - M.tris}/${DRAW_CAP - M.draws} >= 2x reserve`);

console.log(`perfCull tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
