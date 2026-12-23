// Drive44 w15 props core+outer chunking (perf cap: worst frame
// <=300k tris / <=130 draws). The merged village props were ONE
// frustumCulled=false mesh: all 43,536 tris submitted in the main
// pass AND the shadow pass from every viewpoint (87,072 tris, 29% of
// the tri cap, w02 census). Splitting the same triangles into spatial
// chunks with frustumCulled=true lets both passes cull whole chunks:
// the shadow pass in three r170 frustum-tests casters against the
// +-44 m shadow box (WebGLShadowMap), so a chunk outside the box
// cannot cast into it and is skipped exactly.
//
// Layout (triangle-centroid partition, world XZ; +z is the south /
// spawn side, the canal runs along z~0, village houses z~44-65):
//   core column |x| <= 42 (the dense village, ~34k of 43.5k tris):
//     north z < 0, mid 0 <= z < 45, south z >= 45.
//   outer west (x < -42) and outer east (x > 42), sparse:
//     north z < 0, mid 0 <= z < 30, south z >= 30.
// 9 chunks, one shared material. The partition is exact: every soup
// triangle lands in exactly one chunk, vertices/normals/colours are
// untouched, so the rendered image is identical; a culled chunk is
// wholly outside the frustum (bounding-sphere test is conservative),
// so there is no pop-in at any distance. No chunk is exempted with
// frustumCulled=false: the dense core must stay cullable or the
// shadow pass keeps paying for all of it (core+outer with an exempt
// core measured far worse).
//
// Measured (Node census, buildWorld, spawn-south): props submitted
// 87,072 -> 72,310 tris (-14,762), draws 2 -> 9 (+7); Drive45 w02
// census re-run confirmed delivery (72,214 / 8). The full-frame
// projection built on that (278,095 tris / 119 draws with the
// crop/canopy culls) is STALE: Drive45 w02 measured the Drive44
// bundle at 297,573 / 128 steady state — +19,478 / +9 over
// projection, margin only 2,427 / 2 under the 300k/130 cap. The
// culls delivered; the Drive43-era baseline moved. Budget below
// is re-baselined to the measurement (Drive45 w13).
// Worst of 64 sampled poses: +10 draws, props <= 76,890 tris; mean
// props submitted 87,072 -> ~45k. Uniform 96 m cells (w02 sim:
// -5,350 tris, +9 draws) slice the dense core into always-visible
// pieces while leaving big outer spheres intersecting the shadow
// box, so they lose on both axes. Boundary sensitivity: core
// half-width 42-43 m is a plateau (41 m: -11.8k, 44 m: -13.4k);
// z splits are insensitive at spawn-south.

export const PROPS_CORE_HALF_X = 42;  // m, core column |x| <= this
export const PROPS_CORE_MID_Z = 45;   // m, core mid/south split
export const PROPS_OUTER_MID_Z = 30;  // m, outer mid/south split
// North/mid split is z = 0 (canal line) for core and outer alike.

export type PropsChunk =
  | 'props-core-n' | 'props-core-mid' | 'props-core-s'
  | 'props-outer-wn' | 'props-outer-wm' | 'props-outer-ws'
  | 'props-outer-en' | 'props-outer-em' | 'props-outer-es';

export const PROPS_CHUNKS: PropsChunk[] = [
  'props-core-n', 'props-core-mid', 'props-core-s',
  'props-outer-wn', 'props-outer-wm', 'props-outer-ws',
  'props-outer-en', 'props-outer-em', 'props-outer-es',
];

/** Chunk for a triangle centroid (world x, z). Total partition. */
export function propsChunkKey(cx: number, cz: number): PropsChunk {
  if (cx < -PROPS_CORE_HALF_X)
    return cz < 0 ? 'props-outer-wn'
      : cz < PROPS_OUTER_MID_Z ? 'props-outer-wm' : 'props-outer-ws';
  if (cx > PROPS_CORE_HALF_X)
    return cz < 0 ? 'props-outer-en'
      : cz < PROPS_OUTER_MID_Z ? 'props-outer-em' : 'props-outer-es';
  return cz < 0 ? 'props-core-n'
    : cz < PROPS_CORE_MID_Z ? 'props-core-mid' : 'props-core-s';
}

// Census budget (spawn-south). Asserted in propsChunk.test.ts so a
// boundary tweak cannot silently rebase the saving away, and so a
// re-measured full frame cannot creep to the cap unnoticed: the
// measured frame must stay at or below cap minus a small reserve
// (427 tris / 1 draw of slack at the Drive44 measurement —
// effectively frozen; trim, don't raise the reserve).
export const PROPS_BUDGET = {
  // Drive51 w09: static dressing (1,896 tris) baked into the
  // props soup, so the partition total grows by exactly that;
  // spawn submitted props tris rise (dressing tris ride chunks)
  // while total frame draws fall 6 (perfCull SPAWN_DRAW_TRIM_W09).
  totalTris: 45432,          // 43,536 props + 1,896 dressing
  spawnSouthTris: 74002,     // submitted main+shadow, w09 census
  spawnSouthDraws: 9,        // main+shadow (was 2 pre-split)
  baselineTris: 90864,       // submitted before split (45,432 x 2)
  staleProjectedTris: 275995,  // Drive44-era projection, superseded
  staleProjectedDraws: 119,    // Drive44-era projection, superseded
  measuredTris: 259887,      // Drive59 w10 fresh-census delta estimate
  measuredDraws: 111,        // Drive59 w10: world census -532 tris / -1 draw vs Drive53
  triReserve: 15000,         // fail above triCap - 15,000
  drawReserve: 8,            // fail above drawCap - 8
  triCap: 300000,
  drawCap: 130,
} as const;
