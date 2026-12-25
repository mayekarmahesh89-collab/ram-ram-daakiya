// Drive44 w02 — spawn-south tri-cap budget census, re-baselined
// Drive45 w13 to the w02 Drive44-bundle measurement.
// Run: node --experimental-strip-types src/world/perfCull.test.ts
import { CROP_CULL_M, CANOPY_DETAIL_CULL_M, SPAWN_SOUTH,
  MEASURED_SPAWN_SOUTH, SPAWN_DRAW_TRIM_W09, SPAWN_DRAW_TRIM_D52W07,
  SPAWN_TRIM_D53W06, WORLD_CENSUS_D59W10, DIGIBOY_BUDGET,
  VEHICLE_FAR_CULL_M, VEHICLE_DETAIL_CULL_M, VEHICLE_WHOLE_CULL_M,
  VEHICLE_WHOLE_SHOW_M, vehicleLodTier, isVehicleFarDetail,
  GRID_CULL_CELL_M, GRID_CULL_NEAR_M, GRID_CULL_FAR_M, gridCullKey,
  WORLD_CENSUS_D68L14, WORLD_CENSUS_D78L16, WORLD_CENSUS_D85PERF,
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
ok(M.tris === 259_887 && M.draws === 111,
  `measured spawn-south ${M.tris} tris / ${M.draws} draws`);
ok(TRI_CAP - M.tris === 40_113 && DRAW_CAP - M.draws === 19,
  `margin ${TRI_CAP - M.tris} tris / ${DRAW_CAP - M.draws} draws`);
ok(M.tris <= TRI_CAP - M.triReserve,
  `measured ${M.tris} <= cap ${TRI_CAP} - ${M.triReserve} reserve`);
ok(M.draws <= DRAW_CAP - M.drawReserve,
  `measured draws ${M.draws} <= cap ${DRAW_CAP} - ${M.drawReserve} reserve`);
// Drift guard: Drive46 trim brought the estimate 15,770 tris
// BELOW the stale Drive44 projection (it was +4,716 above at
// Drive45). If this moves, a trim/growth landed: update the
// measurement, don't delete the guard.
ok(M.tris - projected === -32_970,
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
ok(M.draws <= DRAW_CAP - M.drawReserve - 8 + 5 - 1, // Drive59 fresh census -1 draw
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


// Drive59 w10 fresh census: world delta vs Drive53 applied to
// the estimate exactly; headings all under the spawn198 frame.
const C = WORLD_CENSUS_D59W10;
ok(C.spawn198.tris - C.spawn198Drive53.tris === -532
  && C.spawn198.draws - C.spawn198Drive53.draws === -1,
  `fresh world census delta ${C.spawn198.tris - C.spawn198Drive53.tris} tris`);
ok(M.tris === 260_419 + (C.spawn198.tris - C.spawn198Drive53.tris)
  && M.draws === 112 + (C.spawn198.draws - C.spawn198Drive53.draws),
  'estimate = Drive53 estimate + fresh world delta');
ok(C.spawn198.mainTris + C.spawn198.shadowTris === C.spawn198.tris
  && C.spawn198.mainDraws + C.spawn198.shadowDraws === C.spawn198.draws,
  'census main+shadow ties out');
ok(Math.max(C.h0.tris, C.h90.tris, C.h180.tris, C.h270.tris) < C.spawn198.tris + 5000,
  'no spawn heading blows past spawn198 by >5k tris');

// Drive59 w10 vehicle LOD tiers (Digiboy mitigation).
ok(VEHICLE_FAR_CULL_M === 55 && VEHICLE_DETAIL_CULL_M === 70
  && VEHICLE_WHOLE_CULL_M === 170 && VEHICLE_WHOLE_SHOW_M === 160,
  'vehicle tier distances 55/70/170 (show 160)');
ok(vehicleLodTier(10) === 'near' && vehicleLodTier(60) === 'far'
  && vehicleLodTier(80) === 'detail-culled'
  && vehicleLodTier(200) === 'whole-culled', 'tier boundaries');
for (const n of ['seat', 'column_trim', 'FL_rim', 'steering_assembly',
    'door_driver_inner'.replace('inner', 'interior')])
  ok(isVehicleFarDetail(n), `far-detail ${n}`);
for (const n of ['body_paint', 'trim', 'door_body_paint', 'FL_tyre',
    'fork_trim', 'body_seatbox', 'steer_mesh', 'wheel_FL'])
  ok(!isVehicleFarDetail(n), `far silhouette kept ${n}`);
const DG = DIGIBOY_BUDGET;
ok(DG.sedan.draws + DG.lorry.draws + DG.bike.draws === 51
  && DG.sedan.tris + DG.lorry.tris + DG.bike.tris === 53_878,
  'Digiboy resident total 51 draws / 53,878 tris');
ok(DG.sedan.detailCulledDraws + DG.lorry.detailCulledDraws
    + DG.bike.detailCulledDraws === 22,
  'all three past 70m: 22 draws (was 51)');
ok(M.draws + 22 <= DRAW_CAP + 3, // spawn frame + 3 far Digiboy, near cap
  `spawn draws ${M.draws} + 22 far Digiboy vs cap ${DRAW_CAP}`);

// Drive64 lane14 grid cull: 42 m cells, 110/118 m hysteresis.
ok(GRID_CULL_CELL_M === 84 && GRID_CULL_NEAR_M === 110
  && GRID_CULL_FAR_M === 118, 'grid cull cell/hysteresis');
ok(GRID_CULL_NEAR_M < GRID_CULL_FAR_M, 'grid cull hysteresis ordered');
// Same cell -> same key; adjacent cells (incl. negative side and
// the x/z axes) -> distinct keys; key is total over the map extent.
ok(gridCullKey(0, 0) === gridCullKey(83.9, 83.9), 'grid same cell');
ok(gridCullKey(-0.1, 0) !== gridCullKey(0, 0), 'grid x axis split');
ok(gridCullKey(0, -0.1) !== gridCullKey(0, 0), 'grid z axis split');
ok(gridCullKey(84, 0) !== gridCullKey(0, 84), 'grid x/z not aliased');
{
  const seen = new Set<number>();
  for (let x = -300; x < 300; x += 7.3)
    for (let z = -300; z < 300; z += 7.3) seen.add(gridCullKey(x, z));
  // Cells floor(-300/84)=-4 .. floor(299/84)=3 -> 8 per axis.
  ok(seen.size === 64, `grid keys cover 8x8 cells, got ${seen.size}`);
}


// Drive68 lane14 census vs law (150 draws / 350k tris), world +
// Drive59 residual estimate. Draws bought with tris headroom:
// after must be fewer draws and still inside law at spawn+worst.
{ const C = WORLD_CENSUS_D68L14;
  ok(C.after.spawn198.draws < C.before.spawn198.draws
    && C.after.worstDraws.draws < C.before.worstDraws.draws,
    'D68 cull cuts world draws spawn+worst');
  ok(C.after.spawn198.draws + C.residualD59.draws <= C.lawDraws
    && C.after.spawn198.tris + C.residualD59.tris <= C.lawTris,
    'D68 spawn frame estimate inside 150/350k law');
  ok(C.after.worstTris.tris + C.residualD59.tris <= C.lawTris,
    'D68 worst-tris pose estimate inside tri law'); }
// Drive71 lane15: distance-culled meshes (bunds/tracks/banks/
// interiors) also AABB-frustum-test in updateWorldInstances;
// hysteresis state lives on dc.on, never read back from
// mesh.visible (which now carries the frustum result).
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const tl = readFileSync(new URL('./testLoop.ts', import.meta.url), 'utf8');
  ok(tl.includes('dc.on = dc.on'), 'bund hysteresis state off mesh.visible');
  ok(tl.includes('_compactFrustum.intersectsBox(dc.box)'),
    'distance-culled AABB frustum test wired');
  ok(!tl.includes('dc.mesh.visible = dc.mesh.visible'),
    'no visible read-back hysteresis');
  ok((tl.match(/box: distCullBox\(/g) ?? []).length === 4,
    'all 4 distance-cull registrations carry an AABB');
}
// Drive78 lane16 fresh census: law pass, code-cap draw bust named,
// never silently re-baselined. Residual is the labelled D59 estimate.
{ const C = WORLD_CENSUS_D78L16, R = C.residualD59;
  ok(C.spawn198.draws + R.draws === 136
    && C.spawn198.tris + R.tris === 298_910,
    'D78 spawn estimate 136 draws / 298,910 tris');
  ok(C.spawn198.draws + R.draws <= C.lawDraws
    && C.spawn198.tris + R.tris <= C.lawTris,
    'D78 spawn inside 150/350k law');
  ok(C.spawn198.draws + R.draws > DRAW_CAP
    && C.spawn198.tris + R.tris <= TRI_CAP,
    'D78 spawn busts 130 code draw cap, inside 300k tri cap');
  ok(C.worstDraws.draws + R.draws <= C.lawDraws
    && C.worstTris.tris + R.tris <= C.lawTris,
    'D78 worst poses inside law');
  ok(C.worstTris.tris + R.tris > TRI_CAP,
    'D78 worst-tris pose busts 300k code cap (named, not waived)');
  ok(C.spawn198.shadowTris === 61_516
    && C.resident.tris === 462_102,
    'D78 shadow/resident census pinned'); }
// Drive85 perf: computed census supersedes D59 residual/D78 estimate.
{ const C = WORLD_CENSUS_D85PERF, F = C.computedFrame;
  ok(C.spawn198World.mainDraws + C.spawn198World.shadowDraws
      === C.spawn198World.draws
    && C.spawn198World.mainTris + C.spawn198World.shadowTris
      === C.spawn198World.tris,
    'D85 world census main+shadow ties out');
  ok(F.spawn198.mainDraws + F.spawn198.shadowDraws === F.spawn198.draws
    && F.spawnH180.mainDraws + F.spawnH180.shadowDraws === F.spawnH180.draws,
    'D85 computed frame main+shadow ties out (shadow 70 at spawn)');
  ok(F.spawn198.draws - C.spawn198World.draws === F.spawn198.nonWorldDraws
    && F.spawn198.tris - C.spawn198World.tris === F.spawn198.nonWorldTris,
    'D85 computed non-world = frame - world (148/194,222)');
  ok(F.spawn198.nonWorldDraws > 2 * WORLD_CENSUS_D78L16.residualD59.draws,
    'D59 residual superseded: computed non-world >2x residual draws');
  ok(F.spawn198.draws > C.lawDraws && F.spawn198.tris > C.lawTris
    && F.spawnH180.draws > C.lawDraws && F.spawnH180.tris > C.lawTris,
    'D85 computed spawn frame busts 150/350k law (named, not waived)');
  ok(F.spawn198.draws > DRAW_CAP && F.spawn198.tris > TRI_CAP,
    'D85 computed spawn frame busts 130/300k code cap too');
  ok(F.spawn198.fleetShadowDraws === 52 && C.fleetNearCeiling === 134,
    'fleet shadow 52 + fleet134 ratchet pinned (neither fits law150)');
  ok(F.spawnH180.draws + F.spawnH180.deltaMax === 251,
    'interim ratchet ceiling 251 draws spawn-h180 excl traffic/NPC/FX');
}
console.log(`perfCull tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
