// Drive177 W1: NPC ground law — villagers feel the same terrain and
// water the hero does. Pure + trace-tested (no three import), like
// npcGait. Before this, the NPC loop read only heightAt() for group
// Y: a fleeing villager crossed canal (depth .65 m) / johad (1.00 m)
// / sarson at full road cadence, dry and silent, while the crop wake
// parted for a person feeling no resistance (drive172/world).
//
// The factor scales COMMANDED cruise/caps only. Stride-match still
// derives clip rate from actual displacement, so legs slow with the
// body instead of skating. Knockback/crush/stagger are momentum and
// are never scaled here (main exempts them).
import type { SurfaceKind } from './height.ts';
import { wadeFactor } from '../sim/recovery.ts';

// Per-surface walk factor. Anchored to SURFACES grip ordering in
// height.ts (pucca 1 … johad .40) but compressed: a person picks
// footing a tyre cannot, so feet lose less than wheels — except in
// crop/ploughed where stalk/ridge resistance is real for legs too.
export const NPC_SURFACE_FACTOR: Record<SurfaceKind, number> = {
  pucca: 1, kharanja: .97, kachcha: .95, patri: .95, bund: .85,
  crop: .72, ploughed: .72, sand: .8, mud: .6, rocky: .9,
  ford: .8, johad: .6, grass: .92, water: .6,
};

// Safety floor for dodge/flee: escaping a gaadi through sarson or
// ankle water must still clear the corridor. 1.7 m/s cap x .55 =
// .94 m/s lateral — clears a 1.6 m corridor half-width in ~1.7 s,
// inside the .8 s dodge + damp tail only if started at corridor
// edge; pin in test, do not lower without a corridor sim.
export const NPC_DODGE_GROUND_FLOOR = .55;

/** Ground speed factor 0..1 for an NPC standing on `kind` with
 *  `waterDepth`/`mudDepth` (metres, canonical waterDepthAt/
 *  mudDepthAt). Water reuses the hero wadeFactor curve verbatim —
 *  one wading law for hero and villager, never two tunings.
 *  `loaded` = grass carrier under bundle: extra x.92 only where
 *  footing is already soft (crop/ploughed/mud/johad/water). */
export function npcGroundFactor(kind: SurfaceKind, waterDepth: number,
    mudDepth: number, loaded = false): number {
  let f = NPC_SURFACE_FACTOR[kind] ?? .92;
  if (waterDepth > .02) f = Math.min(f, wadeFactor(waterDepth));
  if (mudDepth > .04) f = Math.min(f, .6); // flooded paddy silt
  if (loaded && (kind === 'crop' || kind === 'ploughed'
      || kind === 'mud' || kind === 'johad' || kind === 'water'))
    f *= .92;
  return Math.max(.12, Math.min(1, f)); // deep water = crawl, never wall
}

/** Dodge/flee cap on this ground: factor applied, floor held. */
export function npcDodgeCap(baseCap: number, factor: number): number {
  return baseCap * Math.max(NPC_DODGE_GROUND_FLOOR, factor);
}

export interface NpcSlopePose { pitch: number; roll: number; feetY: number }

/** Slope pose from ground gradient over a .5 m baseline in the
 *  facing frame. `h(x,z)` is heightAt (injected: pure + testable).
 *  Pitch/roll capped +-0.16 rad (~9 deg) so canal bank (59% inner
 *  slope) leans the body without toppling the clip. feetY = max of
 *  centre + two stride samples (+-0.3 m along facing) instead of
 *  the centre point alone: crossing a 12-17 cm furrow ridge steps
 *  over it instead of popping the whole body at stride frequency. */
export function npcSlopePose(h: (x: number, z: number) => number,
    x: number, z: number, yaw: number): NpcSlopePose {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);   // facing
  const rx = fz, rz = -fx;                        // right
  const B = .25;                                  // half-baseline
  const hF = h(x + fx * B, z + fz * B), hB = h(x - fx * B, z - fz * B);
  const hR = h(x + rx * B, z + rz * B), hL = h(x - rx * B, z - rz * B);
  const cap = (v: number) => Math.max(-.16, Math.min(.16, v));
  // rotation.x positive = pitch forward-down in main's YXZ group;
  // ground rising ahead (hF>hB) pitches the body back: negative.
  const pitch = cap(-Math.atan2(hF - hB, 2 * B));
  const roll = cap(Math.atan2(hR - hL, 2 * B));
  const feetY = Math.max(h(x, z),
    h(x + fx * .3, z + fz * .3), h(x - fx * .3, z - fz * .3));
  return { pitch, roll, feetY };
}

/** May an NPC be sent to (x,z)? Rejects targets inside a building
 *  OBB (signed dist < .6 m), in water deeper than .25 m, or on
 *  open water/johad surface. Samplers injected (pure). Stroll,
 *  home-return detour and flee targets all pass through here —
 *  the unvalidated random-disc target sliding along a house wall
 *  for 3-13 s (drive172 defect 1) ends at the source. */
export function npcTargetOk(x: number, z: number,
    s: { obbDist: (x: number, z: number) => number;
         waterDepth: (x: number, z: number) => number;
         kind: (x: number, z: number) => SurfaceKind }): boolean {
  if (s.obbDist(x, z) < .6) return false;
  if (s.waterDepth(x, z) > .25) return false;
  const k = s.kind(x, z);
  return k !== 'water' && k !== 'johad';
}

export interface NpcStuck { t: number; detourX: number; detourZ: number;
  detourT: number }
export const npcStuckInit = (): NpcStuck =>
  ({ t: 0, detourX: 0, detourZ: 0, detourT: 0 });

/** Anti march-against-wall law. Feed commanded speed (what steering
 *  asked for) and actual displacement speed (post collider push)
 *  each frame. Commanded >.3 but actual <.05 for 1.2 s => emit a
 *  lateral detour waypoint (perpendicular to target dir, side by
 *  `phase` parity so two stuck neighbours split), held <=4 s or
 *  until reached within .4 m. Returns the waypoint to steer to
 *  instead of (tx,tz), or null. Pure state machine; main owns one
 *  NpcStuck per NPC on (n as any).stuck. */
export function npcStuckStep(st: NpcStuck, dt: number,
    x: number, z: number, tx: number, tz: number,
    commanded: number, actual: number, phase: number):
    { tx: number; tz: number } | null {
  if (st.detourT > 0) {
    st.detourT -= dt;
    if (Math.hypot(st.detourX - x, st.detourZ - z) < .4 || st.detourT <= 0)
      { st.detourT = 0; st.t = 0; return null; }
    return { tx: st.detourX, tz: st.detourZ };
  }
  if (commanded > .3 && actual < .05) st.t += dt; else st.t = 0;
  if (st.t < 1.2) return null;
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1;
  const side = Math.sin(phase) >= 0 ? 1 : -1; // same parity law as dodge
  st.detourX = x + (dz / d) * side * 2.2;
  st.detourZ = z - (dx / d) * side * 2.2;
  st.detourT = 4; st.t = 0;
  return { tx: st.detourX, tz: st.detourZ };
}

/** Carrier sidestep ground check: is the escape landing cell safe?
 *  `dvx/dvz` = dodge velocity; landing = pos + dv * .8 s (dodge
 *  duration). Unsafe if landing water >.25 m or inside a hard
 *  collider (obbDist < .35). Caller flips side once, else braces. */
export function npcSidestepOk(x: number, z: number,
    dvx: number, dvz: number,
    s: { obbDist: (x: number, z: number) => number;
         waterDepth: (x: number, z: number) => number }): boolean {
  const lx = x + dvx * .8, lz = z + dvz * .8;
  return s.waterDepth(lx, lz) <= .25 && s.obbDist(lx, lz) >= .35;
}
