// Drive29 W07 — persistent mud ruts (L4 §W4.6 / B27 §4): stamped
// segments help the next crossing (+grip, capped), never penalise.
// Pure store: main stamps on emission, updateSurface queries bonus
// per tyre through the canonical surface path. Session-only.
export interface RutSeg { x: number; z: number; dx: number; dz: number;
  halfW: number; birth: number; strength: number }
export const RUT_LIFE_S = 180;
export const RUT_GRIP_BONUS = .06;
export const RUT_GRIP_CAP = .68; // ford ceiling (whole-plan §11)
const MAX_SEGS = 2000;
export class RutStore {
  private segs: RutSeg[] = [];
  stamp(x: number, z: number, dx: number, dz: number, halfW: number,
      now: number, strength = 1) {
    const l = Math.hypot(dx, dz) || 1;
    this.segs.push({ x, z, dx: dx / l, dz: dz / l, halfW,
      birth: now, strength: Math.max(0, Math.min(1, strength)) });
    if (this.segs.length > MAX_SEGS) this.segs.splice(0,
      this.segs.length - MAX_SEGS);
  }
  /** Grip bonus at a patch: inside a live rut of compatible width,
   * decaying with age. 0 on virgin mud / after expiry. */
  bonusAt(x: number, z: number, now: number): number {
    let best = 0;
    for (const s of this.segs) {
      const age = now - s.birth;
      if (age < 0 || age > RUT_LIFE_S) continue;
      const px = x - s.x, pz = z - s.z;
      const along = px * s.dx + pz * s.dz;
      if (Math.abs(along) > .45) continue; // segment half-length
      const lat = Math.abs(-px * s.dz + pz * s.dx);
      if (lat > s.halfW + .06) continue;
      const k = s.strength * (1 - age / RUT_LIFE_S)
        * (1 - lat / (s.halfW + .06) * .5);
      if (k > best) best = k;
    }
    return RUT_GRIP_BONUS * best;
  }
  get size() { return this.segs.length; }
  clear() { this.segs.length = 0; }
}
