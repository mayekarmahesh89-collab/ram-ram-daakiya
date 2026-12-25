// Drive81 lane02: hero visibility proof math (pure, no THREE).
//
// Tester Drive80 ranks 7/8/10: hero invisible in walk/jump/seated
// frames while every staging check PASSed — checks gated gait and
// flags (heroVisible, seatedErr), never pixels. Root causes were
// framing (fixed-world stageCam losing a walking hero; bollard/HUD
// occlusion) and the cab-glass veil, not culling (skinned hero is
// frustumCulled=false, assets.ts) or the visibility flag
// (heroHiddenInView only hides hood/driver while driving).
//
// This module is the assertable half: a tracking proof-lens pose
// (main.ts __stage.followCam, ?proof=1 only) so staging cannot
// lose a moving hero, a screen-space in-frame check for
// __state.heroProof, and the glass-veil arithmetic behind the
// seated.ts opacity change. Headless framing evidence only —
// Gate0 stays unpassed until Ratin drives in real Chrome.

export interface FollowPose {
  p: [number, number, number]; // camera world pos
  t: [number, number, number]; // look target
}

/** Tracking proof lens: camera rigidly offset from the hero/vehicle
 *  pose every frame. Same convention as parseProofCam (?cam=):
 *  yaw = heading + yawOffset, camera at target - (sin,cos)(yaw)*dist,
 *  so offset 0 = rear, -90 = left flank (+X at heading 0, matching
 *  the capture harness sideCam), +90 = right flank, 180 = front.
 *  Unlike __stage.camAt (fixed world point), the lens follows a
 *  walking/jumping hero, so a slow headless frame rate cannot
 *  strand the camera at the staging spot while the hero walks out
 *  of frame (Drive80 rank 7: cam ended 15.7 m from the hero). */
export function followCamPose(x: number, z: number, heading: number,
    yawOffsetDeg: number, dist: number, camY: number,
    lookY: number): FollowPose {
  const yaw = heading + yawOffsetDeg * Math.PI / 180;
  return {
    p: [x - Math.sin(yaw) * dist, camY, z - Math.cos(yaw) * dist],
    t: [x, lookY, z],
  };
}

export interface FramePoint { x: number; y: number; behind: boolean }

/** Screen-space truth for one projected point: inside the viewport
 *  and in front of the lens. A capture asserts head+torso in frame
 *  (feet may crop at close flank distance) instead of trusting
 *  heroVisible=true while the hero is off-screen or behind HUD. */
export function pointInFrame(q: FramePoint, vw: number,
    vh: number): boolean {
  return !q.behind && q.x >= 0 && q.x <= vw && q.y >= 0 && q.y <= vh;
}

export function heroInFrame(head: FramePoint, torso: FramePoint,
    vw: number, vh: number): boolean {
  return pointInFrame(head, vw, vh) && pointInFrame(torso, vw, vh);
}

/** Effective alpha veil of `panes` DoubleSide glass panes at the
 *  given per-face opacity: each pane blends front+back face, and
 *  the chase camera looks through rear glass + windshield, so
 *  opacity .20 veiled the seated hero at alpha .59 (cab read
 *  empty, Drive80 rank 10). Opacity .11 restores the intended
 *  ~.37 veil: tinted glass, driver silhouette/pagdi readable. */
export function veilAlpha(opacity: number, panes: number): number {
  return 1 - (1 - opacity) ** (2 * panes);
}
