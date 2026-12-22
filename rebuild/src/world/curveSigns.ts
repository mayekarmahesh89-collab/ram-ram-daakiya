// Drive43 w06 curve-teaching signage placements (pure; testLoop
// renders them). Honest brake-for-curve: the tight ellipse ends
// are R44.5 m (LOOP 95x65); holding them needs 1.43 g at 90 km/h
// and 2.55 g at 120 — no tyre has that, grip is NOT raised, and
// the taught village limit stays 66 km/h (ui/brakeTeach.ts).
// Planning brake points to 66 (0.62 g + 0.8 s reaction, measured
// in brakeTeach.test.ts) sit 62 m (90), 76 m (100) and 108 m
// (120) of arc before each apex, so each of the 4 approaches
// (east/west end x both travel directions) gets:
//   - advance boards 125 m and 70 m before the apex, on the
//     approaching driver's left (India drives left): the 125 m
//     board is before even the 120 km/h brake point, the 70 m
//     board repeats the lesson just before the 90 km/h point;
//   - chevron boards on the OUTSIDE of the curve at 26 m and
//     13 m before the apex and mirrored after it, facing the
//     approaching traffic, chevrons pointing the way the road
//     bends. No board at the apex itself: that spot is the canal
//     bridge (canalOff ~0.5 m), so +-13 m keeps clear of it.
// Boards are 5.4 m from the centreline (roadHalf 4.0): off the
// tar with a 1.4 m shoulder gap, close enough to read at speed.
// No map expansion: every board sits on the existing loop verge.
import { LOOP } from './height.ts';

export interface CurveSign {
  id: string;
  kind: 'advance' | 'chevron';
  x: number; z: number;      // post position (world)
  yaw: number;               // board facing (normal = sin,cos yaw)
  turn: 'left' | 'right';    // way the road bends for this approach
  arcToApexM: number;        // signed: negative = before the apex
  boardW: number; boardH: number; boardY: number; // centre height
}

const arcRate = (t: number) =>
  Math.hypot(LOOP.a * Math.cos(t), LOOP.b * Math.sin(t));

/** Ellipse parameter `arcM` of arc from apexT along travel dir. */
function tAtArc(apexT: number, dir: number, arcM: number): number {
  let t = apexT, a = 0;
  const step = Math.sign(arcM) * dir * 0.0005;
  while (a < Math.abs(arcM)) { t += step; a += 0.0005 * arcRate(t); }
  return t;
}

export const CURVE_SIGN_OFFSET_M = 5.4;
export const ADVANCE_ARCS_M = [-125, -70] as const;
export const CHEVRON_ARCS_M = [-26, -13, 13, 26] as const;

export function curveSigns(): CurveSign[] {
  const out: CurveSign[] = [];
  for (const [end, apexT] of [['east', Math.PI / 2],
      ['west', -Math.PI / 2]] as const)
    for (const dir of [1, -1] as const) {
      // +t travel bends right (centre on the right at the north
      // straight); -t bends left. Chevron points with the bend.
      const turn = dir > 0 ? 'right' : 'left';
      const place = (kind: CurveSign['kind'], arcM: number,
          offM: number): CurveSign => {
        const t = tAtArc(apexT, dir, arcM);
        const cx = LOOP.a * Math.sin(t), cz = LOOP.b * Math.cos(t);
        let nx = cx / LOOP.a ** 2, nz = cz / LOOP.b ** 2;
        const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        // Unit tangent in travel direction; board faces traffic.
        const tx = dir * LOOP.a * Math.cos(t) / arcRate(t);
        const tz = dir * -LOOP.b * Math.sin(t) / arcRate(t);
        return { id: `curve-sign-${end}-${dir > 0 ? 'cw' : 'ccw'}`
            + `-${kind}${arcM}`,
          kind, x: cx + nx * offM, z: cz + nz * offM,
          yaw: Math.atan2(-tx, -tz), turn, arcToApexM: arcM,
          boardW: kind === 'advance' ? 1.7 : 1.25,
          boardH: kind === 'advance' ? 1.05 : 0.8,
          boardY: kind === 'advance' ? 1.55 : 1.25 };
      };
      // Advance: driver's left = outside for +t, inside for -t.
      for (const arcM of ADVANCE_ARCS_M)
        out.push(place('advance', arcM,
          dir > 0 ? CURVE_SIGN_OFFSET_M : -CURVE_SIGN_OFFSET_M));
      // Chevrons: always on the outside of the bend. Both travel
      // directions share these posts (back-to-back boards).
      for (const arcM of CHEVRON_ARCS_M)
        out.push(place('chevron', arcM, CURVE_SIGN_OFFSET_M));
    }
  return out;
}
