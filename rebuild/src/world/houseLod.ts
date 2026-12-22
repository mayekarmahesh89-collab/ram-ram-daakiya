// Drive29 w08 — house far-LOD silhouette (L2 T5). Pure: the switch
// state machine + silhouette spec from the registry OBB. testLoop
// builds the silhouette (wall box + roof prism, 1 merged draw,
// castShadow so the shadow silhouette survives) and toggles
// full/silhouette visibility from updateHouseLod(camX, camZ).
// Distances copy the crop-chunk hysteresis pattern (15 m band):
// full -> silhouette at >=120 m, silhouette -> full at <=105 m, so a
// player orbiting at the switch distance never sees flicker.
// Drive42 w12: was 90/80 on the claim day fog (then 105-320 m)
// haze-masked the swap — day fog is actually 115-360 m (testLoop /
// main FOG_DAY), so at 90 m fog factor was 0% and the 13 m-wide
// house (~8 deg) popped porch/texture/colour in clear air; dawn fog
// (26-145 m) only reached 54% there. 120 m is past fog start and
// ~6 deg wide; across-village sightlines are <=~140 m, so the
// silhouette now only serves far-field views. Cost: <=6 houses x
// 3,813 tris (main+shadow) stay full longer, frustum compaction culls
// off-screen instances (testLoop updateHouseInstances).
export type LodState = 'full' | 'silhouette';
export const LOD_FAR_M = 120, LOD_NEAR_M = 105;

export function nextLod(cur: LodState, distM: number): LodState {
  if (cur === 'full' && distM >= LOD_FAR_M) return 'silhouette';
  if (cur === 'silhouette' && distM <= LOD_NEAR_M) return 'full';
  return cur;
}

/** Drive43 w08 trim-prim far cull. Measured house-a/b GLBs: 3,309
 *  tris/house, of which the trim prim (doors/windows/columns) is
 *  2,793 (84%) and never casts shadow (B13). Spawn looking south
 *  measured 309,927 submitted tris vs the 300k cap (112 draws) with
 *  two band houses full at 102/113 m from camera; their trim alone
 *  is 5,586 of that. Wall/roof/glass stay full to the 120 m
 *  silhouette swap (Drive42 porch/colour pop fix untouched); only
 *  trim detail drops past 90 m, back at 82 m (hysteresis, same
 *  pattern as LOD). testLoop sorts live instances trim-first so the
 *  trim InstancedMesh count is a prefix of the live set. */
export const TRIM_FAR_M = 90, TRIM_NEAR_M = 82;
export function nextTrim(cur: boolean, distM: number): boolean {
  if (cur && distM >= TRIM_FAR_M) return false;
  if (!cur && distM <= TRIM_NEAR_M) return true;
  return cur;
}

/** Silhouette dims from a registry entry: wall box + pyramid roof to
 *  full height. Roof base = visual OBB exactly (SAT/census truth
 *  unchanged at any LOD, far house never shrinks inside its
 *  collider); wall box = measured GLB wall rect x[-6.44,6.19]
 *  z[-4.52,3.64] to wall top 2.84 m (Drive42 w12: was full-OBB box
 *  to 62% height = 3.27 m, i.e. walls 0.30 m proud of the real front
 *  wall, 0.43 m too tall, yet porch front 0.80 m short — the swap
 *  visibly fattened walls while deleting the porch). Wall offsets
 *  are house-a/b-specific; only those entries carry 'silhouette'. */
export function silhouetteSpec(b: { hw: number; hd: number; h: number;
    cx?: number; cz?: number;
    visualHw?: number; visualHd?: number; visualH?: number }) {
  const hw = b.visualHw ?? b.hw, hd = b.visualHd ?? b.hd, h = b.visualH ?? b.h;
  // Carry the OBB centre offset: the silhouette mesh must sit at
  // placement+rotated offset like the placeholder/collider, or the
  // far house shifts at the swap. Wall rect is in the same local
  // frame (mesh origin = placement + offset).
  const eaveH = 2.84;
  return { hw, hd, h, cx: b.cx ?? 0, cz: b.cz ?? 0,
    wallHw: 6.315, wallHd: 4.08, wallCx: -0.125, wallCz: -0.44,
    eaveH, roofH: h - eaveH, tris: 12 + 8 };
}
/** Draw/tris accounting, measured from the shipped house-a/b GLB
 *  accessors (Drive43 w08; was 4,318, which overstated every LOD
 *  estimate by ~1k/house): wall 426 + roof 78 + glass 12 + trim
 *  2,793 = 3,309 main tris/house. Shadow casters are wall+roof
 *  only (B13) = 504; instanced prims are frustumCulled=false, so a
 *  live house submits those 504 to the shadow pass even when kept
 *  only for the camera frustum far outside the +-44 m shadow box.
 *  Silhouette = 1 draw, 20 tris, shadow-culled when far. */
export const LOD_BUDGET = {
  houses: 6, fullDrawsPerHouse: 4, fullTrisPerHouse: 3309,
  shadowTrisPerHouse: 504, trimTrisPerHouse: 2793,
  silDrawsPerHouse: 1, silTrisPerHouse: 20,
  allFarDrawsSaved: 6 * (4 - 1),
  allFarTrisSaved: 6 * (3309 + 504 - 20),
} as const;
