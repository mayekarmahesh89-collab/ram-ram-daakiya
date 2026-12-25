// Drive44 w02 — far-detail cull distances + spawn-south tri budget.
// Pure (no three import) so the budget test runs under strip-types;
// testLoop.ts consumes the distances in registerCompactable calls.
//
// Why: Drive43 w08 measured spawn-south at 309,927 tris / 112 draws
// (cap 300k / 130, main+shadow submissions) and its house-trim cull
// (shipped Drive43) cuts 5,586 -> ~304,341, still ~4,341 over cap.
// Analytic census (buildWorld in Node, spawn-south camera, steady
// state) sized the next trim with zero extra draws and no near-field
// change: crop plants and canopy detail are alpha/detail shells whose
// mass (field texture rows / cluster canopy) already carries past
// these distances; fog starts at 115 m.
//   crops 96 -> 90 m:        1,222 plants x 6 tris        = 7,332
//   leafCards 110 -> 100 m:    883 cards x 2 tris x 2 passes
//                              (castShadow, frustumCulled=false,
//                              so shadow submits the whole count;
//                              >100 m from camera is outside the
//                              +-44 m shadow box, no shadow-keep) = 3,532
//   branches 110 -> 100 m:      62 x 10 tris              =   620
//   total saved at spawn-south                            = 11,484
// Projected spawn-south: 304,341 - 11,484 = 292,857 tris, draws
// unchanged (every pool stays non-empty). This is a census
// projection from the Drive43 measurement, not a re-measure.
// SUPERSEDED as a budget (Drive45 w02 re-measure, w13 re-baseline):
// the Drive44 bundle actually measured 297,573 tris / 128 draws
// steady state at spawn-south — see MEASURED_SPAWN_SOUTH below.
// The projection arithmetic above is kept only as cull-delivery
// evidence (the 11,484 saving landed in full per the w02 census);
// it must never again be asserted as the current frame budget,
// because everything else added since Drive43 ate the margin
// while the projection-based tests stayed green.
export const CROP_CULL_M = 90;
export const CANOPY_DETAIL_CULL_M = 100;

// Drive64 lane14 grid cull for flat world-spanning ribbons (dirt
// tracks, canal banks): exact 42 m cell partition by triangle
// centroid + nearest-point distance cull with hysteresis (bund
// precedent 95/103, set wider here — these ribbons carry the
// ground read further than furrow relief). Node partition model on
// real buildWorld geometry, spawn proof cam: dirt tracks
// 14,352 tris/3 draws (Drive63 quadrants) -> 6,583/9; canal banks
// 6,364/3 (x-thirds, all submit at spawn) -> 2,614/5. Pose sweep
// (37 poses) mean tracks 5,205, banks 1,779. Same triangles and
// material; a culled chunk is wholly outside the frustum or its
// bounding sphere's nearest point is past the far threshold, so
// no near-field change. Fog near is 85 m (goldenLight).
export const GRID_CULL_CELL_M = 84; // Drive68 lane14: was 42 (see below)
// Drive68 lane14 re-balance: draws now bind, tris do not. Fresh
// Node census (tools/perf-census.mjs, 41 poses, buildWorld
// main+shadow) at Drive67 HEAD: world spawn198 93 draws/224,821
// tris, worst pose 99/249,445 (bridge-e-h270); + Drive59 non-world
// residual (~54 draws/67.9k tris, labelled estimate) the frame is
// ~147 draws/292.7k tris at spawn vs the 150/350k law — 3 draws
// of headroom, 57k tris. The 42 m ribbon grid was the worst draw
// efficiency in the world (tracks+banks mean 15.2 draws for 8.5k
// tris, max 25). Coarsening the cell 42 -> 84 m (same exact
// partition, same 110/118 m distance cull, same materials):
// sim on real geometry spawn 22 -> 12 draws / 12,580 -> 17,462
// tris; mean 15.2 -> 8.5 draws / 8,521 -> 12,168 tris; max draws
// 25 -> 12. No visual change: a chunk still hides only when its
// bounding sphere's nearest point is past 118 m or wholly outside
// the frustum. AABB cull (testLoop collectAabbCullables) adds
// mean -0.4 draws/-311 tris, max -2/-1,972, also exact.
export const GRID_CULL_NEAR_M = 110; // show at/below this nearest m
export const GRID_CULL_FAR_M = 118;  // hide past this nearest m
/** Cell key for a triangle centroid; total partition of the plane. */
export function gridCullKey(cx: number, cz: number): number {
  return (Math.floor(cx / GRID_CULL_CELL_M) + 16)
    + 32 * (Math.floor(cz / GRID_CULL_CELL_M) + 16);
}

/** Drive43 w08 spawn-south measurement and shipped trim saving. */
export const SPAWN_SOUTH = {
  measuredTris: 309_927,       // Drive42 dist, headless __state
  measuredDraws: 112,
  houseTrimSaving: 5_586,      // 2 band houses x 2,793 trim tris
  cropPlantsBeyond90: 1_222,   // 674 sarson + 548 wheat (census)
  cropTrisPerPlant: 6,         // 3 crossed alpha quads
  leafCardsBeyond100: 883,
  leafTrisPerCard: 2,
  branchesBeyond100: 62,
  branchTrisPerInstance: 10,
} as const;

export function spawnSouthSaving(): number {
  const s = SPAWN_SOUTH;
  return s.cropPlantsBeyond90 * s.cropTrisPerPlant
    + s.leafCardsBeyond100 * s.leafTrisPerCard * 2 // main + shadow
    + s.branchesBeyond100 * s.branchTrisPerInstance;
}

export function projectedSpawnSouthTris(): number {
  return SPAWN_SOUTH.measuredTris - SPAWN_SOUTH.houseTrimSaving
    - spawnSouthSaving();
}

/** Spawn-south frame vs the 300k/130 cap. Drive45 w02 measured
 * the Drive44 bundle at 297,573 tris / 128 draws steady state
 * (margin 2,427/2, boot 129 draws). Drive46 w02 trim (large-field
 * strip chunking, canal/bridge x-bands, ground+apron merge,
 * shoulder-into-tracks, static dressing merge, inner field/bund
 * merges, disc compaction, sky/apron/disc tessellation) cut the
 * Node buildWorld census at spawn-south by exactly 20,486 tris /
 * 7 draws (213,943/63 -> 193,457/56), so the frame estimate is
 * 277,087 / 121, margin 22,913 tris / 9 draws. This is a
 * census-delta estimate on the Drive44 measurement, NOT a bundle
 * re-measure: re-measure on the next bundle and update. Reserve
 * is the Drive46 target margin (15k/8): a re-measure eating past
 * it FAILS the budget tests; fix is a trim, not lowering reserve.
 * Drive51 w09: spawn draws had crept to a reported 123-127 (over
 * the 122 reserve line); trim below cut the Node buildWorld
 * census at spawn-looking-north by exactly 6 draws / 1,036 tris
 * (60/206,279 -> 54/205,243), so the estimate moves by that
 * delta: 276,051 / 115. Worst reported 127 - 6 = 121 <= 122.
 * Drive52 w07: bridge conc/asph x-band chunks and canal-bank
 * bands deleted (all chunks submitted in every spawn heading);
 * census delta exactly -8 draws / 0 tris at spawn-north
 * (71/239,011 -> 63/239,011, shadow projection updated as the
 * renderer does on first shadow render), so the estimate moves
 * to 276,051 / 107. Census-delta estimate, not a re-measure.
 * Drive53 w06 margin trim (ground centre+outer chunking, bund
 * per-field un-merge, bridge-asph into road, water step trim):
 * Node buildWorld census at spawn (hero -16.2,54 heading 198deg,
 * main+shadow) 208,175/53 -> 192,543/58, delta -15,632 tris /
 * +5 draws, so the estimate moves to 260,419 / 112 (margin
 * 39,581 / 18). All 12 census poses tris down >=8,768, draws
 * up 3-7 — tris were the thinner margin in absolute headroom
 * growth terms, draws stay 10 under the reserve line. Still a
 * census-delta estimate, NOT a bundle re-measure (headless
 * SwiftShader boot did not reach __state in 270 s, Drive53 w06;
 * re-measure on the next bundle that boots and update).
 * Drive59 w10 FRESH census (Node buildWorld, main+shadow, hero
 * spawn -16.2,54 heading 198deg, cam 5m behind at h2.5 look+4m,
 * fov58 16:9, sun snapped to hero as main.ts does; deterministic
 * across runs): world 192,011 tris / 57 draws vs Drive53 census
 * 192,543 / 58 (delta -532 / -1; Drive57 golden sun offset moved
 * the shadow frustum, testLoop otherwise unchanged since
 * Drive53). Other spawn headings fresh-process: h0 154,678/42,
 * h90 179,524/50, h180 196,957/60, h270 186,959/48 (Drive53:
 * 154,341/45, 180,232/52, 196,456/60, 186,173/51). Applying the
 * spawn198 world delta to the estimate: 259,887 / 111, margin
 * 40,113 tris / 19 draws. Non-world remainder (hero/vehicles/
 * NPCs/animals/FX) is still the Drive44-anchored residual, NOT
 * re-measured; a booted-bundle renderer.info frame remains owed. */
export const MEASURED_SPAWN_SOUTH = {
  tris: 259_887,
  draws: 111,
  triReserve: 15_000, // fail above TRI_CAP - 15,000
  drawReserve: 8,     // fail above DRAW_CAP - 8
} as const;

/** Drive51 w09 spawn draw trim (merges only, no visual loss):
 * static dressing baked into props chunks (-1 main -1 shadow),
 * w>=90 field planes unchunked (-2, +1 false-positive sphere
 * for the south field = -1 net), canal water 4 bands -> 1 mesh
 * (-2), canal banks 4 bands -> 3 (-1). Node buildWorld census,
 * spawn-looking-north camera, main+shadow submission. */
export const SPAWN_DRAW_TRIM_W09 = {
  censusBefore: { draws: 60, tris: 206_279 },
  censusAfter: { draws: 54, tris: 205_243 },
  worstReportedDrawsBefore: 127, // reported range 123-127
} as const;

/** Drive52 w07 spawn draw trim (unchunking only, no visual loss):
 * bridge-conc 3 x-bands -> 1 (-2 main -2 shadow), bridge-asph
 * 3 -> 1 (-2 main), canal-banks 3 bands -> 1 (-2 main). Every
 * chunk submitted in all four spawn headings, so spawn tris are
 * unchanged; worst elsewhere +1,460 (bridges) / ~+1.3k (banks)
 * submitted tris where a far chunk used to cull. Node buildWorld
 * census, spawn-looking-north, main+shadow, shadow camera
 * projection updated (renderer does this on first shadow render;
 * without it the census shadow frustum is the 10 m default). */
export const SPAWN_DRAW_TRIM_D52W07 = {
  censusBefore: { draws: 71, tris: 239_011 },
  censusAfter: { draws: 63, tris: 239_011 },
} as const;

/** Drive53 w06 margin trim census (buildWorld, main+shadow,
 * spawn hero pose heading 198deg; 12 poses in REPORT). */
export const SPAWN_TRIM_D53W06 = {
  censusBefore: { draws: 53, tris: 208_175 },
  censusAfter: { draws: 58, tris: 192_543 },
} as const;

/** Drive59 w10 fresh world census (see MEASURED_SPAWN_SOUTH). */
export const WORLD_CENSUS_D59W10 = {
  spawn198: { tris: 192_011, draws: 57, mainTris: 153_727, mainDraws: 51,
    shadowTris: 38_284, shadowDraws: 6 },
  spawn198Drive53: { tris: 192_543, draws: 58 },
  h0: { tris: 154_678, draws: 42 },
  h90: { tris: 179_524, draws: 50 },
  h180: { tris: 196_957, draws: 60 },
  h270: { tris: 186_959, draws: 48 },
} as const;

// Drive59 w10 vehicle draw mitigation (Digiboy sedan/lorry 19
// draws, bike 13, preprocessed GLBs; caps 130 draws / 300k tris).
// Three tiers, all distance-only, sim/colliders untouched:
//  - far detail (seat/column/interior/rim prims) hidden past
//    VEHICLE_FAR_CULL_M and never castShadow (interior + hub
//    shadows land inside body/tyre shadows at every distance);
//  - detail (glass/lamps/mirrors, pre-existing Wave3 rule)
//    hidden past VEHICLE_DETAIL_CULL_M, also no shadow;
//  - whole parked/traffic mesh hidden past
//    VEHICLE_WHOLE_CULL_M (main.ts, hysteresis; player gaadi is
//    never in those lists). Fog is 85-340 m, so a culled gaadi
//    is already ~1/3 fogged; it reappears on approach.
// Sedan/lorry: 19 -> 13 draws past 55 m -> 8 past 70 m
// (body/trim/door pair + 4 tyres). Bike: 13 -> 10 -> 6.
// Shadow draws fall further: far/detail prims cast nothing, so
// a sedan submits at most 8 shadow draws (body/trim/door/tyres)
// instead of 14. Worst case all three Digiboy gaadis resident
// and visible past 70 m: 8+8+6 = 22 draws (was 51), tris still
// submit in full for the kept prims — tri cap relies on the
// 40k margin + whole-cull, not on this tier. Near-field (<55 m)
// cost is unchanged: caps are a spawn/typical-frame budget, and
// 11 gaadis nose-to-tail in frame would break them with any
// fleet, Digiboy or not.
export const VEHICLE_FAR_CULL_M = 55;
export const VEHICLE_DETAIL_CULL_M = 70;
// Drive86 lane-perf: parked-role gaadis swap to the decimated far
// proxy at 35 m (player/traffic keep 70 — a moving gaadi popping
// at 35 m reads, a parked one at 35 m in a village street does
// not; chase cam is <14 m so a hijacked parked gaadi is core
// again long before it moves). Far-detail (seat/rim/interior)
// hides at 30 m parked. D85 modelled -25 main draws at spawn198
// for parked proxy 70->35; shadow part superseded by the shadow
// proxy below (do not double-count).
export let PARKED_PROXY_CULL_M = 35;
export let PARKED_FAR_CULL_M = 30;
/** Governor rung. assets.ts reads the live binding inside tier(). */
export function setParkedProxyCull(proxyM: number, farM: number) {
  PARKED_PROXY_CULL_M = proxyM;
  PARKED_FAR_CULL_M = farM;
}
// Drive86: sole vehicle shadow caster = decimated proxy geometry
// on this layer. Main camera stays layer 0 (never draws it);
// sun.shadow.camera enables 0+1 (testLoop) so world casters on
// layer 0 and vehicle shadow proxies on layer 1 both submit.
// three r170 WebGLShadowMap tests object.layers vs the shadow
// camera's layers (verified in node_modules source). Geometry is
// shared with the far proxy: +0 VRAM for the shadow copy.
export const SHADOW_PROXY_LAYER = 1;
export const VEHICLE_WHOLE_CULL_M = 170;
export const VEHICLE_WHOLE_SHOW_M = 160; // hysteresis re-show

export type VehicleLodTier = 'near' | 'far' | 'detail-culled' | 'whole-culled';
export function vehicleLodTier(distM: number): VehicleLodTier {
  if (distM > VEHICLE_WHOLE_CULL_M) return 'whole-culled';
  if (distM > VEHICLE_DETAIL_CULL_M) return 'detail-culled';
  if (distM > VEHICLE_FAR_CULL_M) return 'far';
  return 'near';
}

/** Far-detail prim test on mesh+material name (assets.ts).
 *  Rim but never tyre; seat/column/interior/dash. Deliberately
 *  excludes body/trim/door/tyre/fork so the far silhouette and
 *  grounded tyres survive every tier. */
const VEHICLE_FAR_DETAIL = /seat|column|interior|dashboard|dash_|steering_assembly|(^|_)rim(_|$)/i; // rim bounded: 'trim' is bodywork
export function isVehicleFarDetail(name: string): boolean {
  return VEHICLE_FAR_DETAIL.test(name)
    && !/tyre|tire|seatbox|seat_box/i.test(name); // tractor seatbox is bodywork
}

/** Digiboy preprocessed GLB budget (measured, drive59/digiboy
 *  preprocessed REPORT) with the tier draw counts above. */
export const DIGIBOY_BUDGET = {
  sedan: { draws: 19, tris: 14_540, farDraws: 13, detailCulledDraws: 8 },
  lorry: { draws: 19, tris: 20_956, farDraws: 13, detailCulledDraws: 8 },
  bike: { draws: 13, tris: 18_382, farDraws: 10, detailCulledDraws: 6 },
} as const;

/** Drive68 lane14 fresh world census (Node buildWorld, main+shadow,
 *  tools/perf-census.mjs; spawn hero -16.2,54 heading 198deg, cam
 *  5 m behind h2.5, fov58 16:9, sun snapped to hero). World only:
 *  hero/vehicles/NPCs/animals/FX are main.ts. Full-frame estimate
 *  adds the Drive59 residual (54 draws/67,876 tris) and is labelled
 *  an estimate — SwiftShader bundle boot timed out at 900 s in
 *  this lane (perf-districts), as in Drive53. Law: <=150 draws /
 *  <=350k tris. Code caps in vram.ts remain stricter (130/300k);
 *  spawn estimate passes the law, not the code draw cap. */
export const WORLD_CENSUS_D68L14 = {
  lawDraws: 150, lawTris: 350_000,
  before: { spawn198: { draws: 93, tris: 224_821 },
    worstDraws: { pose: 'track-n-h180', draws: 99, tris: 228_959 },
    worstTris: { pose: 'bridge-e-h270', draws: 97, tris: 249_445 },
    meanDraws: 78.7, meanTris: 192_825 },
  after: { spawn198: { draws: 83, tris: 229_834 },
    worstDraws: { pose: 'bridge-e-h270', draws: 86, tris: 253_236 },
    worstTris: { pose: 'bridge-e-h270', draws: 86, tris: 253_236 },
    meanDraws: 71.6, meanTris: 196_171 },
  residualD59: { draws: 54, tris: 67_876 },
} as const;

// Drive78 lane16 fresh census (Node buildWorld, tools/perf-census.mjs,
// base f62b966, 41 poses, main+shadow). World only; full-frame adds
// the SAME Drive59 residual (54 draws/67,876 tris) — still an
// estimate, a booted-bundle renderer.info frame remains owed
// (SwiftShader FPS invalid; counts would be scene facts).
// Spawn estimate 136 draws/298,910 tris: inside Master Plan law
// (150/350k, headroom 14/51,090) but 6 draws OVER the stricter
// vram.ts code cap (130) and only 1,090 tris under its 300k.
// Worst-draws pose estimate 139/303,151 and worst-tris 135/306,536
// bust both code caps, still inside law. MEASURED_SPAWN_SOUTH
// (111/259,887) is therefore stale as a current budget — kept only
// as Drive59 delivery evidence; do not quote it as today's frame.
// Worst spawn offenders (main+shadow): props-core-mid 39,756 tris
// (19,878 x2 passes), props-core-s 26,840, trees-leafCards 20,024
// (10,012 x2); shadow pass alone 18 draws/61,516 tris (27%).
// Experiment rejected: splitting props-core W/E saved 1,780 spawn
// tris but cost +5 draws (87/229,254) — draws bind, not tris.
export const WORLD_CENSUS_D78L16 = {
  lawDraws: 150, lawTris: 350_000,
  resident: { draws: 111, tris: 462_102, meshes: 111 },
  spawn198: { draws: 82, tris: 231_034, mainDraws: 64,
    mainTris: 169_518, shadowDraws: 18, shadowTris: 61_516 },
  worstDraws: { pose: 'spawn-h180', draws: 85, tris: 235_275 },
  worstTris: { pose: 'bridge-e-h270', draws: 81, tris: 238_660 },
  meanDraws: 68.3, meanTris: 194_982,
  residualD59: { draws: 54, tris: 67_876 },
} as const;

// Drive85 perf (lane-perf PATCH-SPEC, applied by integrator):
// Drive83 computed census (shadows ON, NOT booted renderer.info;
// excl traffic/NPC/animals/birds/FX) + Drive84 delta (cab-glass
// +1 main bus/ptruck/rpickup, bus door panel +1 main, tris
// ~conserved; proxy-tier behaviour unverified, hence deltaMax).
// residualD59 (54/67,876) is superseded as a budget — computed
// non-world is 148/194,222 at spawn198, ~2.7x residual draws.
// Computed frame busts law 150/350k and code cap 130/300k;
// fleet134 is a near-model main-only ratchet, not a frame budget.
// Booted census still owed; D68/D78 blocks above are delivery
// evidence only, never quote 136/298,910 as today's frame.
export const WORLD_CENSUS_D85PERF = {
  lawDraws: 150, lawTris: 350_000,
  codeDraws: 130, codeTris: 300_000,
  fleetNearCeiling: 134, // perf-gate.mjs; main-only ratchet, accept owed
  resident: { draws: 111, tris: 462_678, meshes: 111 },
  spawn198World: { draws: 82, tris: 231_610, mainDraws: 64,
    mainTris: 170_094, shadowDraws: 18, shadowTris: 61_516 },
  // Computed frame at D83 base; D84 adds deltaMax draws (cab-glass/
  // bus-door, tris ~conserved). Interim ratchet ceiling = draws +
  // deltaMax at worst pose; lower it in the commit that lands a
  // measured reduction, never raise silently.
  computedFrame: {
    spawn198: { draws: 230, tris: 425_832, deltaMax: 2,
      mainDraws: 160, shadowDraws: 70,
      nonWorldDraws: 148, nonWorldTris: 194_222,
      fleetShadowDraws: 52, fleetShadowTris: 60_912 },
    spawnH180: { draws: 249, tris: 448_043, deltaMax: 2,
      mainDraws: 179, shadowDraws: 70,
      nonWorldDraws: 164, nonWorldTris: 212_192 },
    dakgharH180: { draws: 237, tris: 446_620, deltaMax: 2 },
    bridgeEH270: { draws: 129, tris: 397_680, deltaMax: 2 },
    spawnH0: { draws: 160, tris: 271_569, deltaMax: 0 },
  },
} as const;

// Drive86 lane-perf measured reduction (Node, real GLBs through
// treatVehicle+mergeSameMaterial+buildFarProxy, variant 0):
// BUG FOUND: buildFarProxy shared src attributes; normalized-
// uint16 TEXCOORD_0 (Digiboy/Mint) beside float32 uv made
// mergeGeometries fail and the proxy silently never built for
// sedan/lorry/bus/thar/ptruck/rpickup/tractor — full core prims
// submitted to the 170 m whole-cull. Float-copying attributes
// fixes it; core<3 gate replaced by proxyTris<coreTris.
// Shadow: decimated proxy (.22 m cell) on SHADOW_PROXY_LAYER is
// the sole vehicle caster; parked-role proxy/detail at 35 m,
// far-detail 30 m (player/traffic 70/55 unchanged).
// One-of-each 13 types, shadow pass: 51 draws/152,386 tris ->
// 24/21,059. Spawn198 projection applies those ratios to the
// D85 computed fleet shadow (52/60,912) and the D85 parked-35
// main model (-25 draws, tris unpriced there): ~178 draws,
// tris <= ~373k. PROJECTION, not a census — booted renderer.info
// still owed; law 150/350k still bust, caps unchanged.
export const PERF_D86 = {
  shadowOneOfEachBefore: { draws: 51, tris: 152_386 },
  shadowOneOfEachAfter: { draws: 24, tris: 21_059 },
  weldSaveMB: 1.32, // bus+ptruck soup weld, cache-shared
  spawn198Projected: { draws: 178, trisCeiling: 373_000 },
} as const;

// Drive87 lane-perf: next levers after D86 (spawn198 projected
// ~178 draws / <=~373k tris, law 150/350k still bust; tester VRAM
// 192.8MB vs 96 cap). Measured on base 2eb57bf (Node census
// tools/perf-census.mjs spawn198 world 82/231,610 = D85 record;
// vram-measure GLB pool 53.32MB, world scene bytes geo 10.50 +
// tex 9.92MB, so VRAM_BASE_MB=61 is stale by ~20MB — honest-base
// re-plan is Ratin's call, not shipped silently here):
//  - dakghar shadow exact-merge proxy: 12 cast prims -> 1 shadow
//    draw, identical tris/depth (position-only merge, FrontSide).
//  - props shadow decimation .12m cell (~1.4 shadow texels at
//    1024/88m): spawn props shadow 39,652 -> 19,339 tris;
//    resident props shadow 51,966 -> 26,099. Main props cast off;
//    proxy on SHADOW_PROXY_LAYER, AABB cull still applies.
//  - leafCards shadow subsample 1-in-3 instanced proxy: spawn
//    leaf shadow 10,012 -> ~3,338 tris; main cards cast off (also
//    drops shadow-keep instances from the main pass).
//  - Mint vehicle texture cap at load: ptruck/thar diffuse
//    1024->512, bus/ptruck/thar normal+orm 512->256 = -14.0MB
//    VRAM (bus diffuse kept 1024: Haryana livery text; hero
//    basecolor + dakghar fascia kept). Visual A/B owed in Chrome
//    for props/leaf shadow density + texture softness.
// Measured after (tools/perf-census.mjs, layer-aware since this
// lane): world spawn198 82/231,610 -> 82/197,109 (main
// 64/170,094 -> 64/164,000, shadow 18/61,516 -> 18/33,109);
// every pose tris down 10.4k-54.0k, draws equal or -1/-2.
// Spawn198 projection: draws 178-11 = ~167, tris <=~373k-34.5k
// = <=~338.5k. Law draws still bust, tris inside law on
// projection only — booted census still owed.
export const PROPS_SHADOW_CELL_M = .12;
export const LEAF_SHADOW_EVERY = 3;
export const PERF_D87 = {
  dakgharShadowDrawsBefore: 12, dakgharShadowDrawsAfter: 1,
  propsShadowSpawnBefore: 39_652, propsShadowSpawnAfter: 19_339,
  propsShadowResidentBefore: 51_966, propsShadowResidentAfter: 26_099,
  leafShadowSpawnBefore: 10_012, leafShadowSpawnAfter: 3_338,
  worldSpawn198Before: { draws: 82, tris: 231_610 },
  worldSpawn198After: { draws: 82, tris: 197_109 },
  textureCapSaveMB: 14.0,
  spawn198Projected: { draws: 167, trisCeiling: 338_500 },
} as const;

// Drive94 lane-perf: measured with tools/perf-vehicles.mjs (real
// GLBs through treatVehicle+attachTruckPaint+mergeSameMaterial+
// buildFarProxy, dummy decoded maps so merge eligibility matches
// the browser; weldSoup omitted, draw-neutral). One-of-each 13
// types: near 133 -> 128 draws (pickup lamp merge majority-parent
// fix, 22 -> 17; tris identical 171,464), shadow 34 -> 14 draws
// (one merged position-only shadow mesh per vehicle, alpha-test
// groups excepted — truck stays 2; shadow tris identical
// 20,877), far proxy 40 -> 38 (truck/lorry side decals share a
// material). Truck-paint decal textures: per-panel map+bump
// clones uploaded the 2048x1024 side canvas 4x + 1536x1024 rear
// 2x PER INSTANCE (~58.7MB); UV-baked crop + singleton materials
// = 2 uploads total (~18.7MB), saving >=40MB resident, more with
// truck+lorry+traffic co-resident. Shadow geometry bytes
// one-of-each 532,438 -> 246,594. Spawn198 projection from
// PERF_D87's ~167: shadow -1 per gaadi in the shadow frustum
// (tractor -8) and pickup detail -5 when shown puts it at
// ~142-149 draws, tris ceiling unchanged <=338.5k — inside the
// 150/350k law on projection only, still over the 130/300k code
// caps; booted renderer.info census still owed, caps unchanged.
export const PERF_D94 = {
  fleetNearBefore: 133, fleetNearAfter: 128,
  fleetNearTris: 171_464,
  pickupNearBefore: 22, pickupNearAfter: 17,
  fleetShadowBefore: 34, fleetShadowAfter: 14,
  fleetShadowTris: 20_877,
  fleetProxyBefore: 40, fleetProxyAfter: 38,
  shadowBytesBefore: 532_438, shadowBytesAfter: 246_594,
  decalTexMBBefore: 58.7, decalTexMBAfter: 18.7,
  spawn198ProjectedDraws: [142, 149],
} as const;
