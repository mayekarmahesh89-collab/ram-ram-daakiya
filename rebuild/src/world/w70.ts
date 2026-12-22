// Drive32 w70 — remaining Haryana detail sites (w61 audit minus the
// v07 pack: chaupal hookah/moodhas, peepal ring, johad dressing and
// tubewell+hauz are v07's, NOT rebuilt here). Single source for the
// testLoop builders, birds.ts bijuka perches and w70.test.ts.
// Sites audited vs haveli (-2,38, chabutra z44.7), johad (20,40
// rx9/rz7), Seth (-12,49.5) + crates (-12.5,52)/handpump (-10,51),
// house-a-ne (15,50), v07 tubewell (33,31, hauz local 3.15,.72) and
// FIELD_RECTS. Hash/hand-placed only: no rand() consumed anywhere.
export const W70_TOKA = { x: 6.1, z: 45.8, ry: -.5 } as const; // E of chaupal, W of johad (Drive35: -.7x, chaff pile pen 0.21m into house-a-ne corner)
export const W70_AKHARA = { x: 9, z: 30.5, r: 3.0 } as const; // SE of haveli, SW of johad
export const W70_KIRANA = { x: -12.6, z: 51.0, ry: 0 } as const; // front +z, Seth behind counter
export const W70_KHEL = { x: 29.5, z: 34.5, ry: .28 } as const; // cattle trough NW of v07 tubewell
export const W70_BIJUKA = [
  { x: -30, z: 26, ry: .4 },   // flooded field (-36,24)
  { x: 44, z: 18, ry: -.3 },   // sarson field (38,22), clear of v07 khal line
  { x: -32, z: -18, ry: .9 },  // sarson field (-38,-22)
] as const;
export const W70_BIJUKA_ARM_Y = 1.98; // crossbar height = bird perch feet

/** Sintex stand on a GLB house hip roof. Registry houses: hw6.5
 *  hd4.742 h5.27 cz0 (Drive42 w12 true GLB union incl. porch);
 *  silhouetteSpec eave = 2.84 m wall top, pyramid roof above it. Tank sits offset toward one eave corner on a steel
 *  stand whose legs land on that same pyramid, so the tank reads
 *  identically against full GLB (approx.) and silhouette LOD —
 *  it cannot float at the 120m swap. Local lx/lz are house-frame. */
export const W70_SINTEX = { lx: 4.3, lz: 1.6, standTop: 4.6, r: .58, h: 1.05 } as const;
export function w70RoofY(lx: number, lz: number): number {
  const eave = 2.84, roofH = 5.27 - eave;
  const t = Math.max(Math.abs(lx) / 6.5, Math.abs(lz) / 4.742);
  return eave + roofH * Math.max(0, 1 - t);
}
