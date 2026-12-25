// Drive37 X07 — skid/drift mark truth (prep T1 §3 surface honesty).
// Pure logic only: main.ts owns the pooled ribbon geometry/shader and
// feeds this module per-tyre slip + canonical surface kind. Marks,
// screech and Shor read the same raw slip terms; each consumer applies
// its surface response exactly once (here: colour/alpha/life per kind).
// Never black rubber where rubber cannot mark: dirt gets a dark furrow,
// grass a pale flattened streak, wet kinds get nothing (spray + wet
// voice own water/mud; mud ruts stay on the Drive29 rut partition).
import type { SurfaceKind } from './height';

export interface MarkStyle {
  col: [number, number, number]; // linear-ish rgb, as skidCol stores
  maxAlpha: number;               // cap at full slip (prep §3 table)
  holdS: number;                  // full strength before fading starts
  lifeS: number;                  // gone by this age (hold + fade)
  tread: number;                  // 1 = tread streak bands, 0 = plain
}

export const MARK_STYLES: Record<SurfaceKind, MarkStyle | null> = {
  // Tarmac: black rubber, holds 45 s then fades 15 s (prep §3).
  pucca:    { col: [.015, .015, .015], maxAlpha: .85, holdS: 45, lifeS: 60, tread: 1 },
  // Brick paving: pale grey scuff, broken look via lower alpha.
  kharanja: { col: [.42, .40, .37], maxAlpha: .45, holdS: 20, lifeS: 40, tread: 1 },
  rocky:    { col: [.38, .36, .33], maxAlpha: .35, holdS: 20, lifeS: 40, tread: 0 },
  // Dirt: dark furrow, NOT black; long-lived (prep: dirt 90 s).
  kachcha:  { col: [.23, .17, .11], maxAlpha: .55, holdS: 60, lifeS: 90, tread: 0 },
  patri:    { col: [.26, .20, .13], maxAlpha: .50, holdS: 45, lifeS: 75, tread: 0 },
  bund:     { col: [.26, .20, .13], maxAlpha: .50, holdS: 45, lifeS: 75, tread: 0 },
  sand:     { col: [.45, .36, .24], maxAlpha: .40, holdS: 30, lifeS: 60, tread: 0 },
  // Grass/field: flattened pale streak / ploughed rut line.
  grass:    { col: [.45, .48, .30], maxAlpha: .30, holdS: 25, lifeS: 45, tread: 0 },
  crop:     { col: [.30, .23, .15], maxAlpha: .32, holdS: 40, lifeS: 70, tread: 0 },
  ploughed: { col: [.30, .23, .15], maxAlpha: .32, holdS: 40, lifeS: 70, tread: 0 },
  // Wet: no mark. Spray, wake, ruts and wet tracks own these.
  mud: null, ford: null, water: null, johad: null,
};

/** Soft ribbon edge width in u (0..1 across tyre). The shader mirrors
 *  edgeAlpha() with this constant; keep the two in step. */
export const MARK_EDGE = .30;
/** Strip breaks (no streak) when the tyre teleports/hitches past this. */
export const MARK_GAP_BREAK_M = 3;
/** Long segments subdivide to at most this chord length, so a low-fps
 *  drift arc stays an arc instead of cutting corners as one quad. */
export const MARK_SEG_MAX_M = .45;

const clamp01 = (x: number) => !isFinite(x) ? 0 : Math.max(0, Math.min(1, x));

/** Base alpha for a fresh segment. Graded by true-slip intensity with
 *  no floor pop (old code: .3 + .62*max(.25,inten) => every onset
 *  landed at >=.455 alpha in one frame), and feathered over the first
 *  1.2 m of a strip so starts read as the tyre biting, not a stamp. */
export function markBaseAlpha(style: MarkStyle, intensity: number,
                              stripDistM: number): number {
  const feather = clamp01((isFinite(stripDistM) ? stripDistM : 0) / 1.2);
  return style.maxAlpha * (.25 + .75 * clamp01(intensity)) * feather;
}

/** Hold-then-fade: full strength through holdS, linear to 0 at lifeS.
 *  Old code faded linearly from birth over 25 s, so the start of a
 *  donut was half-gone while still drifting it. */
export function markFadeAlpha(base: number, ageS: number,
                              holdS: number, lifeS: number): number {
  if (!isFinite(base) || base <= 0 || !isFinite(ageS)) return 0;
  if (ageS <= holdS) return base;
  if (ageS >= lifeS || lifeS <= holdS) return 0;
  return base * (1 - (ageS - holdS) / (lifeS - holdS));
}

/** Hysteresis (prep §3): a strip starts only on a real gate crossing
 *  at intensity >.25, then continues while intensity >.12 so the tail
 *  feathers out as the tyre regrips instead of stippling on/off at
 *  one binary threshold. */
export function nextMarking(prev: boolean, intensity: number,
                            gate: boolean, start = .25,
                            tail = .12): boolean {
  const i = clamp01(intensity);
  return prev ? i > tail : (gate && i > start);
}

export interface PaintGateInput {
  kind: SurfaceKind;
  spd: number;          // m/s, ground speed
  latPaint: boolean;    // Drive17 true-slip lateral gate (main.ts)
  longAt: number;       // per-tyre longitudinal slip 0..~1
  longSlip: boolean;    // hard brake pedal or launch (main.ts)
  launch: boolean;      // 1st-gear full-throttle launch specifically
  ws: number;           // friction-ellipse utilisation
  handbrake: boolean;
  rear: boolean;
  cycleFront: boolean;  // cycle front tyre: never paints (prep §5)
  burnout?: boolean;    // Drive58 w04 W+S rear wheelspin at crawl
  driven?: boolean;     // Drive63 lane12: THIS tyre is on the driven
                        // axle (sedan FWD front). Defaults to rear
                        // when omitted (rear-drive fleet unchanged).
  contact: boolean;     // Drive50 w16: THIS tyre on the ground
                        // (Suspension contacts[i]); a lifted corner
                        // lays nothing however high its lagged
                        // slip terms still read
}

/** Entry gate for a new strip. Surface honesty replaces the old
 *  grip>=.8 test, which painted pucca/kharanja/kachcha/rocky all pure
 *  black and left grass/patri/bund/crop with no trace at all.
 *  Thresholds inside are the proven Drive16/17/21/27 ones, unchanged;
 *  launch is the one addition: util .69-.75 never cleared ws>.78, so
 *  a wheelspin launch laid no rubber (prep §5: marks from standstill). */
export function paintGate(g: PaintGateInput): boolean {
  if (g.cycleFront || !g.contact || !MARK_STYLES[g.kind]) return false;
  if (!isFinite(g.spd)) return false;
  const driven = g.driven ?? g.rear; // Drive63 lane12
  if (g.launch && driven && g.spd > .8 && g.ws > .62) return true;
  // Drive58 w04: burnout driven tyre paints at any ground speed
  // (straight burnout is near-stationary; donut rear sweeps).
  // Drive63 lane12: driven, not rear — sedan FWD front spin
  // (longSlip .96) painted nothing before.
  if (g.burnout && driven && g.longAt > .6) return true;
  if (g.spd <= 2.2) return false; // crawl: no marks, no pivot bow-tie
  return g.latPaint || g.longAt > .78 || (g.longSlip && g.ws > .78)
    || (g.handbrake && g.rear && g.longAt > .40); // Drive42 w02: .60 was pickup-calibrated (rear long .75); scooter .51/auto .59/truck .64/tractor .41 locked silently with no marks
}

/** Effective half-width of the scrubbed trace. A drifting tyre sweeps
 *  its contact patch sideways: width = halfW*cos(alpha) +
 *  patchHalfLen*sin(alpha). Constant width made deep-drift arcs
 *  narrower than the tyre that laid them. */
export function scrubHalfW(halfW: number, alphaDeg: number): number {
  if (!isFinite(halfW) || halfW <= 0) return 0;
  const a = Math.min(40, Math.abs(isFinite(alphaDeg) ? alphaDeg : 0))
    * Math.PI / 180;
  return halfW * Math.cos(a) + .09 * Math.sin(a);
}

/** Sub-quads for one emit step: 1 normally, more after a hitch so
 *  chord error stays bounded. Caller breaks the strip instead when
 *  moved > MARK_GAP_BREAK_M (teleport/respawn, not a hitch). */
export function segmentCount(movedM: number): number {
  if (!isFinite(movedM) || movedM <= MARK_SEG_MAX_M) return 1;
  // Drive50 w16: cap was 6, so a 2.7-3.0m hitch step (just under
  // the gap break) subdivided to .45-.50m chords, breaking the
  // MARK_SEG_MAX_M bound above. ceil(3/.45)=7 covers every step
  // the caller will emit instead of breaking.
  return Math.min(7, Math.ceil(movedM / MARK_SEG_MAX_M));
}

/** Drive64 lane12 burnout stamp gate. Drive58's stationary patch
 *  stamped a .30 m quad on EVERY frame the driven tyre marked:
 *  60 seg/s/tyre at 60 fps (120/s both driven tyres, 4,000-seg
 *  ring recycled in ~33 s) with ~100x alpha overlap on a straight
 *  burnout, and a donut's rear tyre — translating ~3.5 m/s around
 *  the front pivot — stamped too, bypassing the .30 m spacing
 *  every other mark obeys. A stamp is due only when the tyre is
 *  essentially stationary since the last segment (straight creep
 *  moves ~.003 m/frame; donut rear ~.06) and at most ~8x/s, so
 *  the patch still darkens/grows under the contact patch while
 *  donut arcs keep normal .30 m segment spacing. */
export function burnoutStampDue(movedM: number,
                                sinceStampS: number): boolean {
  return isFinite(movedM) && movedM < .025
    && isFinite(sinceStampS) && sinceStampS >= .12;
}

/** Shader-mirrored soft edge: 0 at ribbon edge, 1 in the middle.
 *  Old marks were solid rectangles with hard edges — the single
 *  biggest "painted decal" tell. */
export function edgeAlpha(u: number): number {
  const s = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  return s(0, MARK_EDGE, u) * s(1, 1 - MARK_EDGE, u);
}

/** Drive72 lane09 offroad dust roost (Ratin: offroad slow / 80
 * doesn't feel 80). Was inline in main.ts: rate saturated at
 * spd/9 = 32 km/h and strength at spd/12 = 43 km/h, so a kachcha
 * run at 40 and at 80 threw the identical dust — the one cue that
 * should scale hardest offroad was flat exactly where it matters.
 * Rate now keeps rising to ~80 km/h (min(1.6, spd/14): 32kmh .64,
 * 50kmh .99, 80kmh 1.59 of the old ceiling), strength to spd/20
 * (50kmh .69, 80kmh 1.0). Wheelspin term unchanged. Pure so
 * drive72Speed.test gates the law main.ts actually calls. */
export function dustRoost(spd: number, dust: number, bump: number,
    wheelSlip: number): { rate: number; strength: number } {
  const v = isFinite(spd) ? Math.max(0, spd) : 0;
  const d = isFinite(dust) ? Math.max(0, dust) : 0;
  const b = isFinite(bump) ? Math.max(0, bump) : 0;
  const ws = isFinite(wheelSlip) ? wheelSlip : 0;
  return {
    rate: d * b * Math.min(1.6, v / 14) * 26
      + (ws > .55 ? 30 * d : 0),
    strength: Math.min(1, v / 20 + ws * .4),
  };
}
