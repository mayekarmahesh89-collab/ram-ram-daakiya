// finiteGuard.ts — Drive64 lane19 (P0 NaN freeze).
// One NaN in hero/vehicle state used to throw inside the collider
// query every frame: rAF was re-queued first, so the loop "ran" but
// died at the same line before render forever — a permanent freeze
// with error spam. Defence in depth, all pure/DOM-free for tests:
//  1. boundaries reject/clamp non-finite input (__stage hooks),
//  2. collider queries return empty instead of throwing,
//  3. the frame loop repairs poisoned state to the last good pose
//     and swallows a body throw after recovery, so the next frame
//     starts from finite state and can render again.

export const isFiniteNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

export interface PoseState {
  x: number; z: number; heading: number; speed: number;
  slideX: number; slideZ: number; steer?: number; slip?: number;
}
export type PoseSnapshot = Required<PoseState>;

export const snapshotPose = (s: PoseState): PoseSnapshot => ({
  x: s.x, z: s.z, heading: s.heading, speed: s.speed,
  slideX: s.slideX, slideZ: s.slideZ,
  steer: s.steer ?? 0, slip: s.slip ?? 0,
});

/** Repair non-finite fields in place. Position/heading restore from
 *  the last good pose; velocity-like fields zero (restoring a stale
 *  speed would re-launch the gaadi). Returns repaired field names;
 *  empty = state was already finite (the per-frame fast path). */
export function sanitizePose(s: PoseState, fallback: PoseSnapshot): string[] {
  const bad: string[] = [];
  if (!isFiniteNum(s.x)) { s.x = fallback.x; bad.push('x'); }
  if (!isFiniteNum(s.z)) { s.z = fallback.z; bad.push('z'); }
  if (!isFiniteNum(s.heading)) { s.heading = fallback.heading; bad.push('heading'); }
  for (const k of ['speed', 'slideX', 'slideZ', 'steer', 'slip'] as const) {
    if (s[k] !== undefined && !isFiniteNum(s[k])) { s[k] = 0; bad.push(k); }
  }
  return bad;
}

/** __stage.teleport boundary: all three must be finite numbers. */
export const validTeleport = (x: unknown, z: unknown, heading: unknown): boolean =>
  isFiniteNum(x) && isFiniteNum(z) && isFiniteNum(heading);

/** __stage.velocity boundary: reject non-finite (null), clamp finite
 *  extremes to a band no proof shot legitimately exceeds. */
export function validVelocityKmh(kmh: unknown): number | null {
  if (!isFiniteNum(kmh)) return null;
  return Math.max(-40, Math.min(260, kmh));
}

/** Runs one frame body; a throw triggers recover() and is swallowed
 *  so the already-queued next rAF starts repaired instead of dying
 *  at the same line forever. Logging is throttled (first + every
 *  60th consecutive) — recovery must not become error spam. */
export class FrameGuard {
  errors = 0;
  consecutive = 0;
  private log: (msg: string, err: unknown) => void;
  constructor(log: (msg: string, err: unknown) => void =
    (m, e) => console.error(m, e)) { this.log = log; }
  run(body: () => void, recover: (err: unknown, consecutive: number) => void): boolean {
    try {
      body();
      this.consecutive = 0;
      return true;
    } catch (err) {
      this.errors++;
      this.consecutive++;
      try { recover(err, this.consecutive); } catch { /* recovery must never throw */ }
      if (this.consecutive === 1 || this.consecutive % 60 === 0)
        this.log(`[frame-guard] frame threw, recovered (consecutive=${this.consecutive}, total=${this.errors})`, err);
      return false;
    }
  }
}
