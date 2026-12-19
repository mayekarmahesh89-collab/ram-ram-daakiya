// Building placements, single source for testLoop visuals/colliders and
// the trace road-clearance audit. Drive7: shop was at (-18,63) — 0.82m
// from the road centreline (ellipse south edge at x=-18 is z=63.8), i.e.
// ON the road. Now (-18,44), inside the loop behind the Dakghar.
export interface BuildingPlacement {
  url: string; x: number; z: number; rotY: number; targetW?: number;
  // Measured GLB footprint half-extents (house-a/b 13.0x9.48m at scale 1;
  // shop scaled to targetW=10). placeGLB re-measures from the loaded
  // model and overwrites the collider, these are the pre-load values.
  hw: number; hd: number;
}
export const BUILDINGS: BuildingPlacement[] = [
  { url: 'assets/shop.glb', x: -18, z: 44, rotY: Math.PI, targetW: 10, hw: 5, hd: 4.2 },
  { url: 'assets/house-a.glb', x: 15, z: 50, rotY: Math.PI + .15, hw: 6.5, hd: 4.74 },
  { url: 'assets/house-b.glb', x: -34, z: 47, rotY: Math.PI - .3, hw: 6.5, hd: 4.74 },
  { url: 'assets/house-b.glb', x: 38, z: 45, rotY: Math.PI + .4, hw: 6.5, hd: 4.74 },
  { url: 'assets/house-a.glb', x: -58, z: -34, rotY: .7, hw: 6.5, hd: 4.74 },
  { url: 'assets/house-a.glb', x: 60, z: -36, rotY: -.7, hw: 6.5, hd: 4.74 },
  { url: 'assets/house-b.glb', x: 0, z: -53, rotY: 0, hw: 6.5, hd: 4.74 },
];

/** Exact distance from a point to the ellipse centreline (a sin t, b cos t)
 *  by coarse scan + local refinement. Audit-only, not per-frame. */
export function ellipseDist(x: number, z: number, a: number, b: number): number {
  let best = 1e9, bt = 0;
  for (let i = 0; i < 720; i++) {
    const t = i / 720 * Math.PI * 2;
    const d = Math.hypot(x - Math.sin(t) * a, z - Math.cos(t) * b);
    if (d < best) { best = d; bt = t; }
  }
  for (let step = .01; step > 1e-6; step /= 2) {
    for (const s of [-step, step]) {
      const t = bt + s;
      const d = Math.hypot(x - Math.sin(t) * a, z - Math.cos(t) * b);
      if (d < best) { best = d; bt = t; }
    }
  }
  return best;
}

/** Minimum centreline distance over a rotated box's perimeter.
 *  THREE rotation.y=rot maps local (lx,lz) -> world
 *  (lx cos rot + lz sin rot, -lx sin rot + lz cos rot). */
export function boxRoadClearance(b: BuildingPlacement, a: number, bb: number): number {
  const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
  let min = 1e9;
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const u = -1 + 2 * i / N;
    for (const [lx, lz] of [[u * b.hw, -b.hd], [u * b.hw, b.hd],
                            [-b.hw, u * b.hd], [b.hw, u * b.hd]] as const) {
      const wx = b.x + lx * cos + lz * sin;
      const wz = b.z - lx * sin + lz * cos;
      min = Math.min(min, ellipseDist(wx, wz, a, bb));
    }
  }
  return min;
}
