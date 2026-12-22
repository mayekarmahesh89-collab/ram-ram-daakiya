// dialogue.ts — Drive32 w19: dialogue two-shot occlusion + nameplate.
//
// Pure (no three/DOM) so it runs under node --experimental-strip-types.
//
// What was wrong before (main.ts, Drive31 8ba9159):
//  - Side latch tested ONE sampled ray (camera -> pair midpoint, 0.4m
//    steps, circles r>.3 only). A pole/trunk/cart beside the midpoint
//    could hide the hero or the NPC while the midpoint ray was clear,
//    thin props (r<=.3) never counted, and a thin wall could fall
//    between samples. Parked/traffic vehicles and other villagers were
//    not occluders at all.
//  - If both sides were blocked it kept the first side and the push-out
//    shoved the lens out of the wall — still looking through it. No
//    azimuth search, no pull-in.
//  - The blend path (chase -> two-shot) was never pushed out, so the
//    transition could clip through a wall/trunk.
//  - Look height was fixed (.82/.68) while panel height varies with
//    subtitle scale, prev-line transcript, viewport and touch offset —
//    the panel/nameplate ate feet/shins (portrait + big subtitles:
//    most of the pair). The name chip could wrap to 2-3 lines and the
//    panel resized between speakers, so framing jumped mid-talk.
//  - Name/text went into innerHTML unescaped.
//
// This module: exact segment-vs-circle/OBB rays to BOTH speakers'
// head+torso, height-aware (a .32m chabutra never blocks a head ray; a
// 1.2m cart blocks torso, not head), candidate search over side /
// azimuth / distance with a composition penalty, panel-aware look
// height + distance scale, and an escaped, fixed-geometry nameplate
// model. main.ts owns three/DOM and the lerp; this owns the maths.

export interface DlgCircle { x: number; z: number; r: number; y1?: number; cls?: string }
export interface DlgBox { x: number; z: number; hw: number; hd: number; rot: number; y1?: number; cls?: string }
export interface DlgOccluders { circles: readonly DlgCircle[]; boxes: readonly DlgBox[] }
export interface DlgPoint { x: number; z: number }

export interface DlgPose {
  side: 1 | -1;          // which side of the hero->npc axis
  azDeg: number;         // azimuth offset from pure side view
  dist: number;          // camera distance from pair midpoint (m)
  camX: number; camZ: number; camY: number; // camY absolute (groundY + h, terrain-raised)
  score: number;         // 0 = both heads+torsos clear
  blocked: string[];     // e.g. ['hero-head', 'npc-torso']
  clear: boolean;
}

const TALL = 2.6; // y1 unknown (legacy snapshot): assume it can hide a head

/** Exact segment (x0,z0,h0)->(x1,z1,h1) vs vertical circle prism.
 *  Returns entry t in [0,1] if the ray passes within r of the axis at a
 *  height below the prism top y1, else -1. Endpoint slivers (t<.04 at
 *  the lens, t>.96 at the speaker) never count: the speaker's own
 *  neighbour prop / the lens push-out zone is not an occluder. */
export function rayCircleT(x0: number, z0: number, h0: number,
  x1: number, z1: number, h1: number, c: DlgCircle): number {
  const dx = x1 - x0, dz = z1 - z0, len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return -1;
  const t = Math.max(0, Math.min(1, ((c.x - x0) * dx + (c.z - z0) * dz) / len2));
  if (t < .04 || t > .96) return -1;
  const px = x0 + dx * t - c.x, pz = z0 + dz * t - c.z, rr = c.r + .05;
  const d2 = px * px + pz * pz;
  if (d2 > rr * rr) return -1;
  // Height over the whole chord, not just closest approach: a
  // descending ray can enter above a cart and exit through it.
  const tExit = Math.min(.96, t + Math.sqrt(rr * rr - d2) / Math.sqrt(len2));
  const rayH = Math.min(h0 + (h1 - h0) * t, h0 + (h1 - h0) * tExit);
  return (c.y1 ?? TALL) > rayH - .04 ? t : -1;
}

/** Exact segment vs vertical OBB prism (slab clip in the box frame,
 *  same local transform as circleBoxPush). Entry t or -1. */
export function rayBoxT(x0: number, z0: number, h0: number,
  x1: number, z1: number, h1: number, b: DlgBox): number {
  const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
  const toL = (x: number, z: number) => {
    const dx = x - b.x, dz = z - b.z;
    return [dx * cos - dz * sin, dx * sin + dz * cos] as const;
  };
  const [ax, az] = toL(x0, z0), [bx, bz] = toL(x1, z1);
  let t0 = 0, t1 = 1;
  for (const [a, d, half] of [[ax, bx - ax, b.hw + .05], [az, bz - az, b.hd + .05]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(a) > half) return -1; continue; }
    let ta = (-half - a) / d, tb = (half - a) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return -1;
  }
  if (t1 < .04 || t0 > .96) return -1;
  const t = Math.max(t0, .04);
  // Height over the whole overlap (see rayCircleT): entry above the
  // top edge does not clear a box the ray descends into.
  const rayH = Math.min(h0 + (h1 - h0) * t,
    h0 + (h1 - h0) * Math.min(t1, .96));
  return (b.y1 ?? TALL) > rayH - .04 ? t : -1;
}

export interface DlgScore { score: number; blocked: string[] }

/** Head (w3) + torso (w2) rays to each speaker. Feet/shins are not
 *  scored: the spec allows panel/laps over shins, never eyes/hands. */
export function scoreDialoguePose(camX: number, camZ: number, camH: number,
  hero: DlgPoint, npc: DlgPoint, occ: DlgOccluders,
  heroHeadH = 1.58, npcHeadH = 1.58): DlgScore {
  const targets: [string, DlgPoint, number, number][] = [
    ['hero-head', hero, heroHeadH, 3], ['hero-torso', hero, 1.02, 2],
    ['npc-head', npc, npcHeadH, 3], ['npc-torso', npc, Math.min(1.02, npcHeadH - .35), 2],
  ];
  let score = 0; const blocked: string[] = [];
  for (const [label, p, h, w] of targets) {
    let hit = false;
    for (const c of occ.circles)
      if (rayCircleT(camX, camZ, camH, p.x, p.z, h, c) >= 0) { hit = true; break; }
    if (!hit) for (const b of occ.boxes)
      if (rayBoxT(camX, camZ, camH, p.x, p.z, h, b) >= 0) { hit = true; break; }
    if (hit) { score += w; blocked.push(label); }
  }
  // Lens clearance: sitting inside a tall solid is worse than any ray
  // block (the frame fills with wall). Low solids under the lens
  // (chabutra/crate top below camH-.45) are fine to hover over.
  for (const c of occ.circles)
    if ((c.y1 ?? TALL) > camH - .45 && Math.hypot(camX - c.x, camZ - c.z) < c.r + .32)
      return { score: score + 100, blocked: [...blocked, 'lens'] };
  for (const b of occ.boxes) {
    if ((b.y1 ?? TALL) <= camH - .45) continue;
    const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
    const dx = camX - b.x, dz = camZ - b.z;
    if (Math.abs(dx * cos - dz * sin) < b.hw + .32 &&
        Math.abs(dx * sin + dz * cos) < b.hd + .32)
      return { score: score + 100, blocked: [...blocked, 'lens'] };
  }
  return { score, blocked };
}

export interface ChooseOpts {
  hero: DlgPoint; npc: DlgPoint;
  prefSide: 1 | -1;      // side the chase cam is already on (no crossing the pair)
  dist: number;          // authored distance before occlusion search
  camH?: number;         // lens height above pair ground (default 1.36)
  groundY?: number;      // pair ground height (default 0)
  groundAt?: (x: number, z: number) => number; // terrain at the lens
  occluders: DlgOccluders;
  heroHeadH?: number; npcHeadH?: number;
}

/** Candidate search: preferred side first, then azimuth swing, pull-in,
 *  widen, and only then the mirrored side — ordered by composition
 *  penalty so a clear authored side view always wins unchanged, and a
 *  blocked one degrades gracefully instead of looking through a wall.
 *  Drive36 (tester B1, P1): azimuth now reaches +-84deg (look ALONG a
 *  narrow gali, not across it) and pull-in reaches ~1.2m. Drive35
 *  capped azimuth at +-58deg and distance at max(1.9, dist*.68)=1.97m,
 *  so in a 3m gali (walls z=+-1.5) every candidate lens sat inside a
 *  wall's clearance zone and the search returned the authored pose
 *  behind the wall (score 10, clear:false); pushDlgLens then shoved
 *  the lens further out. Axial/pull-in poses are heavily penalised
 *  (nonlinear azimuth term past 58deg) so they only win when no
 *  side view is clear — a cramped two-shot beats a wall. */
export function chooseDialoguePose(o: ChooseOpts): DlgPose {
  const camH = o.camH ?? 1.36, groundY = o.groundY ?? 0;
  const mx = (o.hero.x + o.npc.x) / 2, mz = (o.hero.z + o.npc.z) / 2;
  let ax = o.npc.x - o.hero.x, az = o.npc.z - o.hero.z;
  const sep = Math.hypot(ax, az);
  if (sep > .2) { ax /= sep; az /= sep; } else { ax = 0; az = 1; }
  // Prefilter: nothing beyond the farthest candidate lens can occlude.
  const reach = o.dist * 1.45 + sep + 1;
  const occ: DlgOccluders = {
    circles: o.occluders.circles.filter(c => Math.hypot(c.x - mx, c.z - mz) < reach + c.r),
    boxes: o.occluders.boxes.filter(b =>
      Math.hypot(b.x - mx, b.z - mz) < reach + Math.hypot(b.hw, b.hd)),
  };
  let best: DlgPose | null = null, bestCost = Infinity;
  for (const side of [o.prefSide, (o.prefSide === 1 ? -1 : 1)] as const)
    for (const azDeg of [0, 14, -14, 28, -28, 42, -42, 58, -58, 72, -72, 84, -84])
      for (const ds of [1, .84, .68, .54, .42, 1.16, 1.34]) {
        const dist = Math.max(1.2, Math.min(7.5, o.dist * ds));
        // Base side direction (-az, ax)*side, rotated by azDeg.
        const th = azDeg * Math.PI / 180, cos = Math.cos(th), sin = Math.sin(th);
        const bx = -az * side, bz = ax * side;
        const camX = mx + (bx * cos - bz * sin) * dist;
        const camZ = mz + (bx * sin + bz * cos) * dist;
        // Terrain: never bury the lens in a rising bund/bank.
        const camY = Math.min(groundY + 2.2,
          Math.max(groundY + camH, (o.groundAt?.(camX, camZ) ?? groundY) + .5));
        const { score, blocked } = scoreDialoguePose(camX, camZ, camY - groundY,
          o.hero, o.npc, occ, o.heroHeadH, o.npcHeadH);
        // Past 58deg the pair foreshortens toward over-shoulder;
        // charge extra per degree so pull-in/mirror win first.
        const penalty = (side !== o.prefSide ? 40 : 0) + Math.abs(azDeg) * .55 +
          Math.max(0, Math.abs(azDeg) - 58) * 1.2 +
          Math.abs(ds - 1) * 55 + Math.max(0, 2.2 - dist) * 30;
        const cost = score * 1000 + penalty;
        if (cost < bestCost) {
          bestCost = cost;
          best = { side, azDeg, dist, camX, camZ, camY, score, blocked, clear: score === 0 };
          if (score === 0 && penalty === 0) return best; // authored pose, untouched
        }
      }
  return best as DlgPose; // loop always evaluates candidates
}

// ---- Panel / nameplate framing -------------------------------------
// The dialogue panel is a foreground occluder. Given how many px it
// occupies from the viewport bottom (panel + bottom offset + safe
// area), solve the look height that keeps the pair's feet just above
// the panel top, widening distance only if headroom then runs out.

export interface PanelFraming {
  lookY: number;      // look-target height above pair ground
  distScale: number;  // multiply authored distance by this
  panelFrac: number;  // occupied fraction of viewport height
  feetNdc: number; torsoNdc: number; headNdc: number; // -1 bottom .. 1 top, at final pose
  heroHeadNdc: number; npcHeadNdc: number; headsInFrame: boolean; // Drive35: both crowns
}

export function panelFraming(o: {
  viewportH: number; occupiedPx: number; fovDeg: number;
  dist: number; camH?: number; baseLookY?: number; headH?: number;
  heroHeadH?: number; npcHeadH?: number; // Drive35 crown heights
}): PanelFraming {
  const camH = o.camH ?? 1.36, baseLookY = o.baseLookY ?? .82;
  // Drive35: solve headroom against the TALLEST crown. Drive34 told
  // the solver only the seated NPC's 1.3m head, so the standing
  // hero's 1.72m crown cropped at y=-34px (Dadi two-shot).
  const heroHeadH = o.heroHeadH ?? o.headH ?? 1.72;
  const npcHeadH = o.npcHeadH ?? o.headH ?? 1.72;
  const headH = Math.max(heroHeadH, npcHeadH);
  const tanHalf = Math.tan(o.fovDeg * Math.PI / 360);
  const panelFrac = Math.max(0, Math.min(.6, o.occupiedPx / Math.max(1, o.viewportH)));
  const feetTarget = -1 + 2 * panelFrac + .05; // feet clear of panel top + margin
  const ndc = (h: number, dist: number, lookY: number) =>
    Math.tan(Math.atan((h - camH) / dist) - Math.atan((lookY - camH) / dist)) / tanHalf;
  let chosen: PanelFraming | null = null;
  for (const distScale of [1, 1.12, 1.25, 1.4, 1.6]) {
    const dist = o.dist * distScale;
    // Highest lookY whose feet still clear the panel (lower lookY
    // pitches down and lifts the pair in frame). Never raise above
    // the authored base: a small panel changes nothing.
    const pitchMax = Math.atan((0 - camH) / dist) - Math.atan(feetTarget * tanHalf);
    const feetLookY = Math.max(0, Math.min(baseLookY, camH + dist * Math.tan(pitchMax)));
    // Drive35: minimum lookY keeping tallest crown <=.88 NDC (6% top
    // margin); may rise above baseLookY only as far as heads require.
    const headPitch = Math.atan((headH - camH) / dist) - Math.atan(.88 * tanHalf);
    const headLookY = camH + dist * Math.tan(headPitch);
    const lookY = Math.max(feetLookY, Math.min(headLookY, headH));
    const feetNdc = ndc(0, dist, lookY), headNdc = ndc(headH, dist, lookY),
      torsoNdc = ndc(1.02, dist, lookY);
    const heroHeadNdc = ndc(heroHeadH, dist, lookY), npcHeadNdc = ndc(npcHeadH, dist, lookY);
    chosen = { lookY, distScale, panelFrac, feetNdc, torsoNdc, headNdc,
      heroHeadNdc, npcHeadNdc,
      headsInFrame: heroHeadNdc <= .88 && npcHeadNdc <= .88 };
    if (feetNdc >= feetTarget - .02 && headNdc <= .88) break;
  }
  return chosen!;
}

// ---- Nameplate model ------------------------------------------------

export const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Enamel nameplate per character (Gate0 spec §11): mustard / brick /
// indigo / leaf, all >=4.5:1 against their ink. Hero is always indigo
// so speaker identity survives colour-blindness together with the tick.
const PLATES: [string, string][] = [
  ['#ffc933', '#241a08'], ['#a63d2a', '#fff7e8'],
  ['#3f6b35', '#fff7e8'], ['#7a4a21', '#fff7e8'],
];
export interface Nameplate {
  label: string;      // escaped, ready for innerHTML
  bg: string; ink: string;
  tick: string;       // speaker marker (not colour alone)
}

export function nameplateModel(who: 'hero' | 'npc', npcName: string, npcRole: string): Nameplate {
  if (who === 'hero')
    return { label: escapeHtml('Daakiya (tum)'), bg: '#2e4a7a', ink: '#fff7e8', tick: '▶' };
  let h = 0;
  for (const ch of npcName) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  const [bg, ink] = PLATES[h % PLATES.length];
  return { label: escapeHtml(npcName + ' · ' + npcRole), bg, ink, tick: '▶' };
}

// Drive44 w12: who can be talked to. main.ts gated nearNpc on
// idle/scold only, so the three grass carriers — who carry authored
// lines/again and a role — could NEVER be talked to: their
// controller reclaims state='carry' every frame before nearNpc is
// computed. Dead dialogue. 'carry' is talkable (main freezes the
// carrier while dlg is open and the route resumes on close);
// flee/stagger/dodge villagers are mid-panic and stay untalkable.
export function talkableState(state: string): boolean {
  return state === 'idle' || state === 'scold' || state === 'carry';
}

// ---- Staging walk-to-mark (Drive51 w12) ------------------------------
// Talk opens inside DLG_TALK_RANGE; outside the comfortable band the
// hero walks to the DLG_STAGE_MARK separation before settling. The
// old fixed 1.2s timeout could not cover the worst legal start:
// sep just under 3.2m is a 1.8m walk = 1.64s at DLG_STAGE_SPEED, so
// staging gave up ~0.47m short (sep ~1.87m, w10 probe) and the
// two-shot framed a wider pair than authored. The timeout is an
// anti-stuck bound (mark inside/behind a collider), not pacing, so
// it scales with the walk distance plus detour slack; a separate
// no-progress stall give-up ends a genuinely pinned walk sooner
// than the old fixed timeout did. Speed stays 1.1 m/s: heroGait's
// gaitRate matches the Walk clip to exactly this root speed, so
// raising it here without the clip rate would skate.
export const DLG_TALK_RANGE = 3.2;   // nearNpc gate (main.ts)
export const DLG_STAGE_MARK = 1.4;   // authored talk separation (m)
export const DLG_STAGE_SPEED = 1.1;  // walk-to-mark root speed (m/s)
export const DLG_STAGE_ARRIVE = .05; // within this of the mark: done
export const DLG_STAGE_STALL = .45;  // s without >2cm progress: pinned

export interface DlgStagePlan { walk: number; timeout: number }

/** Null inside the comfortable band (no staging walk needed). */
export function dlgStagePlan(sep: number): DlgStagePlan | null {
  if (sep >= .9 && sep <= 2.0) return null;
  const walk = Math.abs(sep - DLG_STAGE_MARK);
  return { walk, timeout: Math.min(2.6,
    Math.max(1.2, walk / DLG_STAGE_SPEED + .6)) };
}

/** Authored two-shot distance for a speaker separation: 2.9m base,
 *  widening past sep 1.6 so the pair keeps its frame share, and a
 *  horizontal-fit floor (sep/2 + .5m shoulder margin inside 80% of
 *  the half-width) that binds in portrait. Pure form of main.ts
 *  dlgDist so the framing at the staged mark is testable. */
export function dlgAuthoredDist(sep: number, fovDeg: number,
  aspect: number): number {
  return Math.min(7.5, Math.max(
    2.9 + Math.max(0, sep - 1.6) * .95,
    (sep / 2 + .5) / (.8 * Math.tan(fovDeg * Math.PI / 360) * aspect)));
}
