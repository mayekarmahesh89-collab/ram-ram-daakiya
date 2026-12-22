// Drive28 B59 (L9 B5): stamp minimap + track/landmark layer.
// Heading-up by default, north-up toggle (diary setting, persisted).
// Tracks come from the SAME single source the world is built from
// (world/height TRACKS/FIELD_RECTS/canal centreline) — the map can
// never show a kachcha/patri/bund the tyres don't feel. Callers may
// override/extend via MinimapState.tracks/places (world-lead API);
// defaults are derived here so main.ts needs no new data plumbing.
// Objective = amber ring-dot, Dakghar = post-red stamp square: the
// two reds that read identical at a glance are now distinct shapes
// AND colours (colourblind-safe by shape, not hue alone).
// .ts extensions (w21): node --experimental-strip-types must be able
// to import this module for minimap.test.ts (height.ts precedent).
import { LOOP, TRACKS, FIELD_RECTS, FORD_X, CULVERT_X, CANAL_X } from '../world/height.ts';
import { HAVELI } from '../world/buildings.ts';
import { objectivePalette, motionProfile } from './settings.ts'; // Drive29 w10

export interface MapDot { x: number; z: number }
export type TrackKind = 'kachcha' | 'kharanja' | 'patri' | 'sand' | 'bund';
export interface MapTrack { kind: TrackKind; pts: [number, number][] }
export interface MapPlace { x: number; z: number; name: string }
export interface MinimapState {
  px: number; pz: number; heading: number; kmh: number;
  tx: number; tz: number; carrying: boolean; // objective
  dakghar: MapDot; parked: MapDot[]; traffic: MapDot[];
  t: number; // sim seconds, objective pulse
  northUp?: boolean; // B59: diary toggle; default heading-up
  colourblindSafe?: boolean; // w10 unified settings
  reducedMotion?: boolean;   // w10: static objective pulse
  tracks?: MapTrack[]; // B59: world-lead override; default derived
  places?: MapPlace[]; // B59: named-place ticks; default derived
}

const canalZ = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
/** Canal centreline, built once (w21: was re-allocated every 10Hz draw). */
const CANAL_PTS: [number, number][] = Array.from(
  { length: Math.ceil(2 * CANAL_X / 10) + 1 }, (_, i) => {
    const x = -CANAL_X + i * 10; return [x, canalZ(x)] as [number, number];
  });

/** Clamp a screen point to radius r of (cx,cy) — rim markers keep
 *  their true direction, only the distance is lied about. Pure. */
export function clampRimPoint(cx: number, cy: number,
    x: number, y: number, r: number): [number, number] {
  const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
  return d <= r || d === 0 ? [x, y] : [cx + dx / d * r, cy + dy / d * r];
}

/** Default track layer, derived once from world truth. Patri = canal
 *  bank paths (dirt band |canalOff|<=5.6, water <=2.15 in height.ts,
 *  so ±3.4 sits on the bank); bund = field perimeter rings. */
export const DEFAULT_TRACKS: MapTrack[] = [
  ...TRACKS.map(t => ({
    kind: (['kachcha', 'kharanja', 'patri', 'sand', 'bund'].includes(t.kind)
      ? t.kind : 'kachcha') as TrackKind,
    pts: t.pts,
  })),
  ...FIELD_RECTS.map(f => {
    const c = Math.cos(f.r), s = Math.sin(f.r);
    // Inverse of height.ts fieldLocal frame.
    const corner = (lx: number, ly: number): [number, number] =>
      [f.x + lx * c - ly * s, f.z - lx * s - ly * c];
    const hw = f.w / 2, hd = f.d / 2;
    return { kind: 'bund' as const,
      pts: [corner(-hw, -hd), corner(hw, -hd), corner(hw, hd),
            corner(-hw, hd), corner(-hw, -hd)] };
  }),
];

/** Named places from real placements (buildings.ts / height.ts). */
export const DEFAULT_PLACES: MapPlace[] = [
  { x: HAVELI.x, z: HAVELI.z, name: 'Haveli' },
  { x: FORD_X, z: canalZ(FORD_X), name: 'Ford' },
  { x: CULVERT_X, z: 0.2, name: 'Puliya' },
];

const TRACK_STYLE: Record<TrackKind, { stroke: string; width: number; dash: number[] }> = {
  kachcha: { stroke: 'rgba(146,104,32,.85)', width: 2.4, dash: [5, 3] },
  kharanja: { stroke: 'rgba(168,74,52,.9)', width: 2.2, dash: [] },
  sand:    { stroke: 'rgba(196,164,96,.9)', width: 1.8, dash: [1.5, 2] },
  patri:   { stroke: 'rgba(94,140,160,.9)',  width: 1.6, dash: [2, 2.5] },
  bund:    { stroke: 'rgba(96,116,52,.75)',  width: 1.4, dash: [6, 4] },
};

export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private el: HTMLCanvasElement;
  private range = 0; // w21 smoothed zoom range (0 = unsnapped)
  constructor(el: HTMLCanvasElement) {
    this.el = el;
    this.ctx = el.getContext('2d')!;
  }
  draw(s: MinimapState): void {
    const size = this.el.clientWidth;
    if (!size) return;
    // w21: a NaN pose used to paint NaN geometry (blank stamp, no
    // error). Skip the frame; the last good map stays up.
    if (![s.px, s.pz, s.heading, s.tx, s.tz].every(Number.isFinite)) return;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2); // w21 node-testable
    const px = Math.round(size * dpr);
    if (this.el.width !== px) { this.el.width = px; this.el.height = px; }
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2, cy = size / 2, R = size / 2 - 3;
    // w21: ease the speed zoom — raw kmh at 10Hz made the whole map
    // breathe/pump on every accel/brake wobble.
    const wantRange = Math.max(58, Math.min(118,
      58 + Math.abs(Number.isFinite(s.kmh) ? s.kmh : 0) * .5));
    this.range = this.range === 0 ? wantRange
      : this.range + (wantRange - this.range) * .18;
    const range = this.range;
    const scale = (R - 4) / range;
    // North-up: map rotation 0 (north +z = screen up); the player
    // wedge then rotates by heading instead of pointing up.
    const rot = s.northUp ? 0 : s.heading;
    const sinH = Math.sin(rot), cosH = Math.cos(rot);
    const proj = (x: number, z: number): [number, number] => {
      const dx = x - s.px, dz = z - s.pz;
      return [cx - (dx * cosH - dz * sinH) * scale,
              cy - (dx * sinH + dz * cosH) * scale];
    };
    const clampRim = (x: number, y: number, r: number) =>
      clampRimPoint(cx, cy, x, y, r);
    const polyline = (pts: [number, number][]) => {
      c.beginPath();
      pts.forEach(([x, z], i) => {
        const [sx, sy] = proj(x, z);
        i === 0 ? c.moveTo(sx, sy) : c.lineTo(sx, sy);
      });
      c.stroke();
    };

    c.clearRect(0, 0, size, size);
    c.save();
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
    const bg = c.createRadialGradient(cx, cy, 4, cx, cy, R);
    bg.addColorStop(0, 'rgba(246,231,196,.92)');
    bg.addColorStop(1, 'rgba(226,199,141,.88)');
    c.fillStyle = bg; c.fillRect(0, 0, size, size);
    // Bund rings under everything (field edges, quietest layer).
    for (const tr of s.tracks ?? DEFAULT_TRACKS) {
      if (tr.kind !== 'bund') continue;
      const st = TRACK_STYLE.bund;
      c.strokeStyle = st.stroke; c.lineWidth = st.width; c.setLineDash(st.dash);
      polyline(tr.pts);
    }
    c.setLineDash([]);
    // Canal under the road (as before).
    c.strokeStyle = 'rgba(94,140,160,.75)'; c.lineWidth = 3;
    polyline(CANAL_PTS);
    // Patri (canal banks) then kachcha (dirt tracks) over fields,
    // under the tar ellipse so junctions read tar-first.
    for (const kind of ['patri', 'sand', 'kachcha', 'kharanja'] as const) {
      const st = TRACK_STYLE[kind];
      c.strokeStyle = st.stroke; c.lineWidth = st.width; c.setLineDash(st.dash);
      for (const tr of s.tracks ?? DEFAULT_TRACKS)
        if (tr.kind === kind) polyline(tr.pts);
    }
    c.setLineDash([]);
    // Road ellipse band.
    c.strokeStyle = 'rgba(74,64,54,.85)';
    c.lineWidth = Math.max(3, LOOP.roadHalf * 2 * scale);
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const t = i / 72 * Math.PI * 2;
      const [sx, sy] = proj(Math.sin(t) * LOOP.a, Math.cos(t) * LOOP.b);
      i === 0 ? c.moveTo(sx, sy) : c.lineTo(sx, sy);
    }
    c.stroke();
    c.strokeStyle = 'rgba(255,201,51,.8)'; c.lineWidth = 1;
    c.setLineDash([4, 5]); c.stroke(); c.setLineDash([]);
    // Named-place ticks: small brass diamond + label when in range
    // (never rim-clamped — a clamped label lies about direction).
    c.font = '700 8px system-ui'; c.textBaseline = 'middle';
    for (const p of s.places ?? DEFAULT_PLACES) {
      const [sx, sy] = proj(p.x, p.z);
      if (Math.hypot(sx - cx, sy - cy) > R - 14) continue;
      c.fillStyle = '#6d4c12';
      c.beginPath();
      c.moveTo(sx, sy - 3); c.lineTo(sx + 3, sy); c.lineTo(sx, sy + 3);
      c.lineTo(sx - 3, sy); c.closePath(); c.fill();
      // w21: labels near the right rim ran off the stamp and clipped.
      const flip = sx > cx + R - 36;
      c.textAlign = flip ? 'right' : 'left';
      c.fillText(p.name, sx + (flip ? -4.5 : 4.5), sy);
    }
    const dot = (x: number, z: number, r: number, fill: string) => {
      const [sx, sy] = proj(x, z);
      if (Math.hypot(sx - cx, sy - cy) > R) return;
      c.fillStyle = fill; c.beginPath();
      c.arc(sx, sy, r, 0, Math.PI * 2); c.fill();
    };
    for (const p of s.parked) dot(p.x, p.z, 2.2, 'rgba(146,104,32,.9)');
    for (const p of s.traffic) dot(p.x, p.z, 2.2, 'rgba(90,90,90,.75)');
    // Objective + Dakghar markers (w21 separation): when not carrying
    // the objective IS the Dakghar point, so the ring-dot was drawn
    // exactly over the stamp square and hid it; two distinct rim
    // markers on the same bearing also coincided. Now: coincident =
    // ring around the stamp (stamp on top); same-bearing rim pair =
    // Dakghar pulled one ring inward, objective keeps the rim.
    const objPt = clampRim(...proj(s.tx, s.tz), R - 9);
    const coincident = Math.hypot(s.tx - s.dakghar.x, s.tz - s.dakghar.z) < 1.5;
    let dakPt = clampRim(...proj(s.dakghar.x, s.dakghar.z), R - 8);
    if (!coincident && Math.hypot(dakPt[0] - objPt[0], dakPt[1] - objPt[1]) < 15)
      dakPt = clampRim(dakPt[0], dakPt[1], R - 24);
    const drawDakghar = () => {
      const [sx, sy] = coincident ? objPt : dakPt;
      c.fillStyle = objectivePalette(!!s.colourblindSafe).dakghar;
      const pal = objectivePalette(!!s.colourblindSafe);
      c.fillRect(sx - 4, sy - 4, 8, 8);
      c.strokeStyle = pal.outline; c.lineWidth = 1.2; // w82 C1b/C2
      c.strokeRect(sx - 4, sy - 4, 8, 8);
      c.fillStyle = '#fff7e8'; c.font = '700 7px system-ui';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('✉', sx, sy + .5);
    };
    if (!coincident) drawDakghar();
    // Objective: amber ring-dot with dark core — distinct from the
    // Dakghar square by shape, ring and colour (was post-red too).
    {
      const [sx, sy] = objPt;
      const pal = objectivePalette(!!s.colourblindSafe);
      const pulse = 3.5 + motionProfile(!!s.reducedMotion).pulse
        * Math.sin((Number.isFinite(s.t) ? s.t : 0) * 4) * 1.1;
      c.strokeStyle = pal.ring; c.lineWidth = 2;
      c.beginPath();
      c.arc(sx, sy, pulse + (coincident ? 5 : 3), 0, Math.PI * 2); c.stroke();
      if (!coincident) {
        c.fillStyle = s.carrying ? pal.carrying : pal.target;
        c.beginPath(); c.arc(sx, sy, pulse, 0, Math.PI * 2); c.fill();
        c.strokeStyle = pal.outline; c.lineWidth = 1.4; // w82 outline
        c.beginPath(); c.arc(sx, sy, pulse, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#241a08';
        c.beginPath(); c.arc(sx, sy, 1.4, 0, Math.PI * 2); c.fill();
      }
    }
    if (coincident) drawDakghar(); // stamp inside its objective ring
    // Player wedge: up in heading-up; rotated by heading in north-up.
    // Screen angle of forward (sin h, cos h) under rot=0 proj:
    // dx=sin h -> sx=cx-sin h*k, dz=cos h -> sy=cy-cos h*k.
    const wa = s.northUp ? -s.heading : 0; // R(-h)*(0,-1) = (-sin h,-cos h)
    c.save(); c.translate(cx, cy); c.rotate(wa);
    c.fillStyle = '#241a08';
    c.beginPath();
    c.moveTo(0, -7); c.lineTo(-4.5, 5); c.lineTo(4.5, 5);
    c.closePath(); c.fill();
    c.strokeStyle = '#ffc933'; c.lineWidth = 1.2; c.stroke();
    c.restore();
    c.restore();
    // Brass rings + perforated stamp edge + N tick.
    c.strokeStyle = 'rgba(146,104,32,.95)'; c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, R - 1, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(146,104,32,.55)'; c.lineWidth = 2.5;
    c.setLineDash([2.5, 3.5]);
    c.beginPath(); c.arc(cx, cy, R + 1.5, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    // w21: N stepped inward when it would sit on a rim marker.
    let [nx, ny] = clampRim(...proj(s.px, s.pz + range), R - 9);
    if (Math.hypot(nx - objPt[0], ny - objPt[1]) < 13
        || Math.hypot(nx - dakPt[0], ny - dakPt[1]) < 13)
      [nx, ny] = clampRim(nx, ny, R - 24);
    c.fillStyle = '#6d4c12'; c.font = '800 10px system-ui';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', nx, ny);
  }
}
