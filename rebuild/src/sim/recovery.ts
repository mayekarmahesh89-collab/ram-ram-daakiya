// Drive28 B26 (Lead L4 §W4.5): recovery gameplay model — hero push,
// tractor tow-rope, abandon, hero wading. Pure, no DOM/world imports:
// main.ts feeds depth/mud/footing samples (canonical waterDepthAt/
// mudDepthAt once W4.2 lands; until then main's documented fallback)
// and applies the returned speeds/forces to the parked fleet, whose
// stepParked friction/world-resolve stay the authority on walls.
//
// Numbers are L4 §2/§W4.5 consequences, not per-class if-chains:
// one hero push force vs mass x (rolling + mud suction + grade)
// gives cycle/scooter easy, auto needs a helper in canal silt,
// pickup marginal dry / hopeless in mud, truck immovable by hand.
// Tow is one tractor drawbar force vs the same resistance: every
// class extracts along the channel, pickup/tractor also on a
// diagonal, but nothing heavy straight up the canal bank (Drive43
// w07: the grade term is no longer clamped to half the bank, see
// RESIST_GRADE_MAX) — and only with a gentle pull.
import type { VehicleId } from './vehicles.ts';
import { MASS } from './collision.ts';

const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, isFinite(v) ? v : 0));
const G = 9.81;

/** Hero wading speed factor by water depth at the boots (L4 §W4.5:
 *  ankle .85x, knee .55x, thigh .35x). Past waist it keeps falling
 *  toward a struggle crawl — deep water slows the hero, it never
 *  walls him and never drowns him (no-swim default, L4 §W4.5). */
export function wadeFactor(depth: number): number {
  const d = clamp(depth, 0, 3);
  const pts: [number, number][] = [[0, 1], [.12, .85], [.45, .55],
    [.75, .35], [1.0, .22], [1.3, .12], [3, .12]];
  for (let i = 1; i < pts.length; i++) {
    if (d <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + (y1 - y0) * (d - x0) / (x1 - x0);
    }
  }
  return .12;
}

/** Wet-kurta state: soaks fast in water, dries over ~60 s (L4 §W4.5).
 *  Returns wetness 0..1; caller darkens hero materials by it. */
export function stepWet(wet: number, depth: number, dt: number): number {
  const w = clamp(wet, 0, 1), d = clamp(depth, 0, 3);
  if (d > .04) return clamp(w + dt * (0.25 + d), 0, 1); // wading soaks
  return clamp(w - dt / 60, 0, 1); // sun/wind dry, ~60 s full dry
}

/** Footing multiplier for pushing: mud/water under the boots halves
 *  the hero's force (L4 §W4.5), wet bank in between. */
export function footingFactor(depth: number, mud: number): number {
  if (depth > .1 || mud > .06) return .5;   // in the channel / silt
  if (depth > .02 || mud > .02) return .75; // wet edge
  return 1;
}

/** Grade cap for resistanceN. Drive43 w07: was .3, roughly HALF
 *  the canal inner bank (measured max local slope .588 at the
 *  profile shoulder, height.ts canal datum) — a straight-up-bank
 *  tow/push was priced at half its true grade force, so the model
 *  promised extractions the bank cannot give (pickup tow "worked"
 *  straight up; no light class could be pushed up even solo on
 *  paper once the real grade is charged). .6 covers every real
 *  profile slope in the world; the clamp now only guards nonsense
 *  sampled grades (wall/bridge sample pairs), it never discounts
 *  a real bank. Consequence, pinned in recovery.test.ts: tow
 *  straight up the bank fails for pickup/tractor/truck, diagonal
 *  (~.24 grade) works for pickup/tractor, truck needs the
 *  along-channel pull; push straight up fails for every light
 *  class even with a helper — push along the channel. */
export const RESIST_GRADE_MAX = .6;

/** Resistance force (N) to roll a vehicle at crawl: rolling +
 *  mud suction (mudDepth metres of soft layer) + grade along the
 *  push/tow direction (+ = uphill). Shared by push and tow so the
 *  two verbs can never disagree about what "bogged" means. */
export function resistanceN(id: VehicleId, mud: number, grade = 0): number {
  const m = MASS[id];
  return m * G * (0.018 + clamp(mud, 0, .5) * 0.45
    + clamp(grade, -RESIST_GRADE_MAX, RESIST_GRADE_MAX));
}

/** Pace factor for strain creep: .55 at full strain (resistance
 *  far above the pushers' force) rising to 1 as resistance falls
 *  to zero. Drive47 w02: resistance goes NEGATIVE on a steep
 *  downhill (gravity out-pulls rolling+mud), and the raw ratio
 *  force/(force+resist) then exceeds 1, blows up at
 *  resist = -force, and flips sign past it — scooter solo at
 *  grade -.46 crept at -1.76 m/s (backward into the hero), and
 *  near the singularity speeds reached +-10^5 m/s, which main.ts
 *  would apply verbatim as a teleport. Gravity helping can only
 *  saturate the pace at its easy end (1), never past it: clamp
 *  the resistance term at 0 so pace stays in [.55, 1] and speed
 *  in [0, 1] at every grade. Bit-exact vs the old formula
 *  wherever resist >= 0 (flat/uphill/w07 push band unchanged);
 *  the net-force term still credits gravity, so a downhill push
 *  breaks away easier — it just cannot launch or reverse. */
function pushPace(forceN: number, resistN: number): number {
  return 0.55 + 0.45 * clamp(forceN / (forceN + Math.max(0, resistN)), 0, 1);
}

export interface PushOut { speed: number; forceN: number; resistN: number }
/** Sustained hero push (hold-to-push). helpers = villagers who joined
 *  (each ~85% of the hero), sideK 1 behind / .6 beside the gaadi.
 *  speed is the creep the push can sustain, 0 = will not budge —
 *  the caller moves the vehicle at this speed along its heading
 *  (tyres roll, they do not slide sideways) and stepParked's world
 *  resolve still stops it at walls/banks. */
export function pushCreep(id: VehicleId, mud: number, footing: number,
    helpers = 0, grade = 0, sideK = 1): PushOut {
  const forceN = (600 + 500 * clamp(helpers, 0, 3))
    * clamp(footing, 0, 1) * clamp(sideK, 0, 1);
  const resistN = resistanceN(id, mud, grade);
  const net = forceN - resistN;
  // Strain creep, never a launch; pace also falls as resistance
  // approaches the pushers' limit (full strain = shuffle steps).
  const speed = net <= 0 ? 0
    : Math.min(1.0, net / MASS[id] * 1.1) * pushPace(forceN, resistN);
  return { speed, forceN, resistN };
}

export const ROPE_LEN = 5.5;      // m, tractor hitch to tow point
export const ROPE_SNAP_STRETCH = 2.2; // m past taut = abuse
export const TOW_FORCE_N = 9000;  // tractor drawbar pull at crawl

export interface TowOut {
  tensionN: number;   // rope tension right now (0 = slack)
  accel: number;      // m/s^2 on the towed vehicle toward the tractor
  reactAccel: number; // m/s^2 drag back on the tractor
  snapped: boolean;   // yanked: rope parts, comedy not punishment
}
/** Tow-rope as a stiff spring past ROPE_LEN, force-capped at the
 *  tractor's drawbar pull. dist = hitch-to-towpoint distance,
 *  radialSpeed = rate dist is growing (snatch detection: driving
 *  off hard against a slack rope snaps it; a gentle take-up with
 *  the same final stretch does not). accel is capped so a scooter
 *  is towed, not catapulted. accel is NET of mud resistance, so
 *  the caller creeps the gaadi along the rope at ~accel pace
 *  instead of adding dv that stepParked's 1.5 m/s^2 parked
 *  friction would eat — truck in johad clay (net ~.45) is
 *  exactly that marginal case: it moves, slowly, only by tow. */
export function towStep(id: VehicleId, dist: number, radialSpeed: number,
    mud: number, grade = 0): TowOut {
  const stretch = clamp(dist, 0, 60) - ROPE_LEN;
  if (stretch <= 0) return { tensionN: 0, accel: 0, reactAccel: 0, snapped: false };
  const snapped = stretch > ROPE_SNAP_STRETCH
    || (stretch > .8 && radialSpeed > 4.5);
  if (snapped) return { tensionN: 0, accel: 0, reactAccel: 0, snapped: true };
  const tensionN = Math.min(TOW_FORCE_N, stretch * 9000);
  const net = tensionN - resistanceN(id, mud, grade);
  const accel = clamp(net / MASS[id], 0, 2.2);
  return { tensionN, accel,
    reactAccel: tensionN / MASS.tractor, snapped: false };
}

/** Abandon verdict (L4 §W4.5): vehicle left in water/mud, hero walks
 *  away. 'left' = noted, still recoverable; 'failed' = carrying a
 *  parcel and past the walk-away radius, mission fails honestly.
 *  The vehicle itself always persists where it sits (save state) —
 *  abandon is never a delete and never a magic reset. */
export function abandonVerdict(distM: number, carrying: boolean,
    alreadyFailed: boolean): 'near' | 'left' | 'failed' {
  if (distM < 12) return 'near';
  if (carrying && distM > 30 && !alreadyFailed) return 'failed';
  return 'left';
}

// ---- Drive32 w79: bogged-state recovery (per w10 per-tyre sink) ----
// The B26 model above keys everything off mudDepthAt(centre): a
// vehicle dug in by wheelspin and one that just rolled in resist
// identically, and main.ts triggers abandon/tow prompts off centre
// water depth > .15 — so w10's headline case (one rear corner buried
// 25 cm in johad clay at the edge, centre shallow/dry) never enters
// the recovery loop at all, while a driveable ford (.22 m) does.
// This block is additive: bog === undefined/zero reproduces B26
// numbers exactly. main.ts must persist BogState on the parked
// vehicle (exit/switch/save) and restore it on re-entry — sinkage
// and stall are properties of the gaadi, not of the seat.

export interface BogState {
  sinkTyre: readonly number[]; // FL FR RL RR metres (w10 WaterOut)
  clearance: number;           // WADE[id].clearance, m
  bellyK?: number;             // 0..1 (w10)
  stalled?: boolean;           // engine drowned (stall.ts isStuck)
  bogged?: boolean;            // w10 WaterOut.bogged
}
/** Effective sink for extraction: mean dilutes one buried corner
 *  4x (the w10 root defect), so weight the worst corner in. */
export function sinkEff(bog?: BogState | null): number {
  if (!bog) return 0;
  const s = [0, 1, 2, 3].map(i => clamp(bog.sinkTyre[i] ?? 0, 0, .4));
  return Math.max((s[0] + s[1] + s[2] + s[3]) / 4, .6 * Math.max(...s));
}
/** Extra breakaway suction (N) from dug-in sinkage + belly.
 *  Incremental over resistanceN's mud term (which already prices
 *  uniform mud — full w10 suction on top double-counts and made a
 *  belly truck untowable: 13.9 kN vs 9 kN cap). It bites where
 *  centre-mud dilutes: pickup RR-only clay at the johad edge
 *  (centre mud ~.06) totals ~1.09 kN vs w10's measured .68 m/s^2
 *  suction + rolling ~1.43 kN. massK mirrors w10: light gaadis
 *  feel suction as more accel than heavies. */
export function suctionN(id: VehicleId, bog?: BogState | null): number {
  if (!bog) return 0;
  const frac = clamp(sinkEff(bog) / Math.max(.05, bog.clearance), 0, 1.2);
  const massK = clamp(900 / MASS[id], .5, 1.9);
  return MASS[id] * G * massK * (.025 * frac + .015 * clamp(bog.bellyK ?? 0, 0, 1));
}
export function resistanceN2(id: VehicleId, mud: number, grade = 0,
    bog?: BogState | null): number {
  return resistanceN(id, mud, grade) + suctionN(id, bog);
}
export function pushCreep2(id: VehicleId, mud: number, footing: number,
    helpers = 0, grade = 0, sideK = 1,
    bog?: BogState | null): PushOut & { strain: number } {
  const base = pushCreep(id, mud, footing, helpers, grade, sideK);
  const resistN = resistanceN2(id, mud, grade, bog);
  const net = base.forceN - resistN;
  const speed = net <= 0 ? 0
    : Math.min(1.0, net / MASS[id] * 1.1) * pushPace(base.forceN, resistN);
  // strain 0..1: how close the push is to breaking suction, so HUD/
  // audio can show progress instead of a binary wall, and
  // stepBogRelief can let a near-miss push slowly work it loose.
  return { speed, forceN: base.forceN, resistN,
    strain: clamp(base.forceN / Math.max(1, resistN), 0, 1) };
}
/** Tow with victim suction + tractor's own footing: drawbar force
 *  scales by the tractor's w10 driveScale (open-diff cap on its own
 *  sunk corner) — a bogged tractor cannot pull at full 9000 N. */
export function towStep2(id: VehicleId, dist: number, radialSpeed: number,
    mud: number, grade = 0, bog?: BogState | null,
    tractorDriveScale = 1): TowOut {
  const stretch = clamp(dist, 0, 60) - ROPE_LEN;
  if (stretch <= 0) return { tensionN: 0, accel: 0, reactAccel: 0, snapped: false };
  const snapped = stretch > ROPE_SNAP_STRETCH
    || (stretch > .8 && radialSpeed > 4.5);
  if (snapped) return { tensionN: 0, accel: 0, reactAccel: 0, snapped: true };
  const cap = TOW_FORCE_N * clamp(tractorDriveScale, 0, 1);
  const tensionN = Math.min(cap, stretch * 9000);
  const net = tensionN - resistanceN2(id, mud, grade, bog);
  return { tensionN, accel: clamp(net / MASS[id], 0, 2.2),
    reactAccel: tensionN / MASS.tractor, snapped: false };
}
/** Attach validation. B26 allowed attach at 9 m centre-distance
 *  with the tow point always at the victim's nose: hitch-to-point
 *  could already exceed ROPE_LEN+SNAP (instant snap on frame 1),
 *  and a tractor behind the victim pulled the rope through the
 *  body. Pick the nearer end; refuse geometry that cannot work. */
export function towAttach(hitch: { x: number; z: number },
    victim: { x: number; z: number; heading: number; halfLen: number }):
    { ok: boolean; end: 'front' | 'rear'; dist: number;
      reason: 'ok' | 'too-far' | 'too-close' } {
  const fx = Math.sin(victim.heading), fz = Math.cos(victim.heading);
  const dF = Math.hypot(hitch.x - (victim.x + fx * victim.halfLen),
    hitch.z - (victim.z + fz * victim.halfLen));
  const dR = Math.hypot(hitch.x - (victim.x - fx * victim.halfLen),
    hitch.z - (victim.z - fz * victim.halfLen));
  const end = dF <= dR ? 'front' : 'rear';
  const dist = Math.min(dF, dR);
  if (dist > ROPE_LEN + .8) return { ok: false, end, dist, reason: 'too-far' };
  if (dist < 1.6) return { ok: false, end, dist, reason: 'too-close' };
  return { ok: true, end, dist, reason: 'ok' };
}
export type RecoveryClass = 'firm' | 'wet' | 'bogged' | 'stuck';
/** What state is this parked gaadi in — replaces centre-depth>.15.
 *  Per-tyre truth: one corner in clay counts, a wet ford does not.
 *  'stuck' = push/tow territory (stalled or belly in deep clay);
 *  'bogged' = rocking/push may still win. */
export function recoveryClass(samples: readonly { water: number; mud: number }[],
    bog?: BogState | null): RecoveryClass {
  const maxMud = Math.max(0, ...samples.map(s => s.mud || 0));
  const maxWater = Math.max(0, ...samples.map(s => s.water || 0));
  if (bog?.stalled || ((bog?.bellyK ?? 0) > .5 && maxMud >= .20))
    return 'stuck';
  if (bog?.bogged || sinkEff(bog) > .04
      || (maxMud >= .12 && sinkEff(bog) > .015)) return 'bogged';
  if (maxWater > .05 || maxMud > .02) return 'wet';
  return 'firm';
}
/** Recovered = actually out, not centre-depth<.05: every tyre on
 *  firm-ish ground and the dug-in sink worked off. */
export function isRecovered(samples: readonly { water: number; mud: number }[],
    bog?: BogState | null): boolean {
  return samples.every(s => (s.water || 0) < .05 && (s.mud || 0) < .05)
    && sinkEff(bog) < .02 && !bog?.stalled;
}
/** Sink relief while external force works: rolling out sheds sink
 *  fast; a straining-but-immobile push/tow (strain>.75) breaks
 *  suction slowly so effort is never a pure binary wall. Returns
 *  new sinkTyre (caller stores it back on the parked vehicle). */
export function stepBogRelief(bog: BogState, dt: number,
    moving: boolean, strain: number): number[] {
  const rate = moving ? .30 : strain > .75 ? .05 : 0;
  const k = Math.exp(-clamp(dt, 0, .1) * rate);
  return [0, 1, 2, 3].map(i => clamp(bog.sinkTyre[i] ?? 0, 0, .4) * k);
}
