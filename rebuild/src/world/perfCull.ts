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
 * re-measure on the next bundle that boots and update). */
export const MEASURED_SPAWN_SOUTH = {
  tris: 260_419,
  draws: 112,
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
