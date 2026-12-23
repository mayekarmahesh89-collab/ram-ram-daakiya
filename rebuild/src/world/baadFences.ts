// Drive69 lane06: real baad (field fences) to jump. Audit at
// bc205f0: the ride law, HUD prompt ("Space = baad koodo") and
// canClearFence all shipped Drive58-68, but the WORLD contained
// no baad at all — the only jumpable colliders were the canal
// bridge parapet (.88 m, over water) and culvert parapet (.605);
// field bunds are steppable (.34) and never block the horse.
// Space-jump therefore had nowhere honest to be used, and a
// gallop entered standing sarson through a bund with no fence
// decision. These runs sit 1.7 m outside the bund crest on the
// grass margin of sarson fields, so the approach is firm grass,
// the landing is crop (cropSway shake/wake + ground cap price
// it), and every line keeps a >=3.5 m gate gap so foot, cycle,
// gaadi and villagers are never sealed out of the field.
// Heights .95-1.15 m: trot clears the low line, canter (the
// taught fence gait) clears all, none exceeds jumpClearMax
// 1.35 — and grounded, each one is a hard stop with impact
// scrub, not a ghost. Pure data (height.ts FIELD_RECTS is the
// single source for field geometry); testLoop builds the merged
// posts/rails and registers one capsule per run from this table.
import { FIELD_RECTS } from './height.ts';

export interface BaadRun {
  id: string; field: number;
  ax: number; az: number; bx: number; bz: number;
  /** Rail top above local ground (m) = collider y1. */
  topY: number;
}

/** Fence lines: [field, edge, topY, [[t0,t1] runs along edge]].
 *  Edge frame matches testLoop field corners: local (lx,ly) ->
 *  world (x + lx cos r - ly sin r, z - (lx sin r + ly cos r)).
 *  'east' = lx=+w/2+1.7, 'west' = lx=-w/2-1.7,
 *  'south' = ly=+d/2+1.7 (canal side).
 *  Trims keep clear of tracks: field3 east starts at t=.28
 *  (johad-sand track crosses its north end), field3 south ends
 *  at t=.68 (canal patri bends up to its east end). */
const LINES: [number, 'east' | 'west' | 'south', number, [number, number][]][] = [
  [0, 'east', .95, [[0, .44], [.60, 1]]],
  [3, 'south', 1.05, [[.06, .40], [.56, .68]]],
  [3, 'east', 1.15, [[.28, .62], [.78, 1]]],
  [7, 'east', 1.02, [[.05, .45], [.60, .95]]],
  [4, 'west', .98, [[.08, .42], [.58, .92]]],
];

export const BAAD_RUNS: BaadRun[] = LINES.flatMap(
  ([fi, edge, topY, runs]) => {
    const f = FIELD_RECTS[fi], cos = Math.cos(f.r), sin = Math.sin(f.r);
    const pt = (t: number): [number, number] => {
      const lx = edge === 'east' ? f.w / 2 + 1.7
        : edge === 'west' ? -f.w / 2 - 1.7
        : -f.w / 2 + f.w * t;
      const ly = edge !== 'south' ? -f.d / 2 + f.d * t
        : f.d / 2 + 1.7;
      return [f.x + lx * cos - ly * sin, f.z - (lx * sin + ly * cos)];
    };
    return runs.map(([t0, t1], i) => {
      const [ax, az] = pt(t0), [bx, bz] = pt(t1);
      return { id: `baad-f${fi}-${edge}-${i}`, field: fi,
        ax, az, bx, bz, topY };
    });
  });

export const baadLen = (r: BaadRun) =>
  Math.hypot(r.bx - r.ax, r.bz - r.az);

/** Post stations along a run (~2.2 m spacing, ends included).
 *  lean/tone are deterministic per station so the line reads
 *  hand-built (rusty theme) without Math.random at build. */
export function baadPosts(r: BaadRun):
    { x: number; z: number; lean: number; tone: number }[] {
  const n = Math.max(2, Math.round(baadLen(r) / 2.0) + 1);
  const seed = r.ax * 12.9898 + r.az * 78.233;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const h = Math.sin(seed + i * 39.7) * 43758.5453;
    const frac = h - Math.floor(h);
    return { x: r.ax + (r.bx - r.ax) * t,
      z: r.az + (r.bz - r.az) * t,
      lean: (frac - .5) * .07, tone: .82 + frac * .3 };
  });
}
