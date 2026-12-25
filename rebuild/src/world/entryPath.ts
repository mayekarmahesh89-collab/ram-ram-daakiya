// Drive29 W04: enter / exit / hijack paths — no statue-glide, no
// through-door lerp. Pure logic, no THREE: main.ts transforms the
// vehicle-LOCAL samples by the vehicle matrix each frame, so a
// rolling gaadi carries the climber (hijack momentum preserved).
//
// Replaces the Drive24 straight Idle-pose lerp hero->seat, which
// glided through door/bodywork from any approach angle (front, rear,
// passenger side) in a frozen Idle clip.
//
// Path law (every vehicle, both directions):
//   approach (gait, stride-matched) -> HAND PLANT beat (root still,
//   near hand reaches the handle/grip/rail and stays planted in
//   vehicle-local space) -> swing/climb (root crosses the body plane
//   ONLY inside the door sector, near foot on step/sill, hand still
//   planted) -> settle (hand slides handle->grip, seated IK weight
//   ramps to 1). Exit is the exact reverse. Hijack prepends a yank
//   beat: hero sidesteps clear while the driver is ejected along the
//   reverse path, then enters — bodies never overlap, driver never
//   teleports.
// Anti-glide invariant (tested): any sample where the root moves
// faster than 0.35 m/s is either gait-animated at stride-matched
// rate, or a contact climb with handW >= .9 planted.
// Timing: total duration always inside the master-plan 0.85-1.35 s
// band; approach distance beyond the baked allowance extends the
// duration toward the cap instead of speeding the feet up, and the
// entry gate refuses starts too far from the doorstep to fit.
//
// Local frame = seated.ts game-local: forward +Z, driver side -X,
// hero Left = +X. Seat coords/entryDur mirror SEAT (seated.ts);
// entryPath.test.ts asserts they cannot drift apart. Hand/step
// points marked [proposed] are derived from SEAT/footprint geometry,
// NOT measured on the GLBs — screenshot gate must verify palm/sole
// contact per vehicle before this is called contact-true.

export type EntryVehicleId =
  'cycle' | 'scooter' | 'tractor' | 'auto' | 'pickup' | 'truck'
  | 'sedan' | 'lorry' | 'bike' | 'bus' | 'thar' | 'ptruck' | 'rpickup'
  | 'willys' | 'ttruck'; // Drive95
export type EntryPhase = 'in' | 'out' | 'hijack';
export type EntryKind = 'straddle' | 'open' | 'step' | 'door';

export interface EntrySocket {
  kind: EntryKind;
  /** Seat surface centre, mirrors SEAT[id].seat. */
  seat: [number, number, number];
  /** Mirrors SEAT[id].entryDur (0.85-1.35 master-plan band). */
  entryDur: number;
  /** Body half-width at the door (FOOTPRINT r in main.ts). */
  halfWidth: number;
  /** Longitudinal centre of the door/opening sector. */
  doorZ: number;
  /** Near-hand plant point on the canonical driver side (-X);
   *  mirrored for passenger-side entry on open/straddle/step. */
  hand: [number, number, number];
  /** Near-foot plant (step/sill/footboard), canonical side. */
  step: [number, number, number] | null;
  /** Near grip the hand settles onto (SEAT gripR canonical). */
  grip: [number, number, number];
  /** Spine lean while climbing / seated (SEAT lean). */
  lean: number;
  /** Drive59 w03: historical — entry/exit now work from EITHER side
   *  on every vehicle (passenger side slides across to the driver
   *  seat, no modelled passenger-door swing). Kept as data: true =
   *  enclosed cab with a modelled driver door. */
  driverSideOnly: boolean;
  /** Drive30 W04 door swing (pickup/truck only): hinge in game-local
   *  coords (GLB door_hinge node, PI wrap applied) + max open angle.
   *  The GLB door parts hang off door_hinge (Blender split); entry
   *  samples carry doorAngle synced to the beats and the near hand
   *  rides the handle arc while the door moves. */
  door?: { hinge: [number, number, number]; maxAngle: number;
    /** Frame/B-pillar grab the hand transfers to during swing —
     *  the open handle ends 0.83m from the sill shoulder (arm .54),
     *  so planting on it through the swing was unreachable. */
    frame: [number, number, number] };
}

export const ENTRY: Record<EntryVehicleId, EntrySocket> = {
  // Straddle: hand on near bar grip, leg swings over the saddle.
  cycle: { kind: 'straddle', seat: [0, .87, -.27], entryDur: .85,
    halfWidth: .32, doorZ: -.27, hand: [-.175, 1.07, .18], step: null,
    grip: [-.175, 1.07, .18], lean: .55, driverSideOnly: false }, // Drive66 lane10 grip mirror
  scooter: { kind: 'straddle', seat: [0, .87, -.08], entryDur: .85,
    halfWidth: .35, doorZ: -.08, hand: [-.28, 1.03, .30], step: null,
    grip: [-.28, 1.03, .30], lean: .38, driverSideOnly: false }, // Drive66 lane10 grip mirror
  // Step-up: hand on grab point [proposed: mudguard/seat edge],
  // near foot on the footboard edge (top .769 measured, x [proposed]).
  tractor: { kind: 'step', seat: [0, 1.37, -.48], entryDur: 1.05,
    halfWidth: .95, doorZ: -.48, hand: [-.62, 1.45, -.15],
    step: [-.55, .77, -.08], grip: [-.19, 1.70, .10], lean: .54, // w08
    driverSideOnly: false },
  // Open side: hand on side rail [proposed], foot on floor edge
  // (floor top .285 measured at |x|=.16, edge x [proposed]).
  auto: { kind: 'open', seat: [0, .680, .28], entryDur: 1.05, // Drive126 seat mirror (76mm float fix)
    halfWidth: .75, doorZ: .28, hand: [-.72, .95, -.05],
    step: [-.55, .285, .28], grip: [-.245, .99, .595], lean: .25, // Drive96 grip mirror
    driverSideOnly: false },
  // Door: hand on the MEASURED handle (Drive30 W04 Blender split:
  // pickup handle comp centre game (-.785,1.007,.204), door shell
  // z .008..1.002, hinge z .98; truck handle [proposed] on the cut
  // door panel, hinge z 2.02), foot on sill/floor edge (floor .46
  // code-built tub), crosses only at doorZ sector.
  // Drive86 x1.09 Tacoma visual scale: all measured coords scaled.
  pickup: { kind: 'door', seat: [-.414, .698, .164], entryDur: 1.25,
    halfWidth: 1.04, doorZ: .164, hand: [-.856, 1.098, .222],
    step: [-.872, .501, .164], grip: [-.621, 1.025, .567], lean: .20, // Drive87 lean mirror (SEAT pickup lean .14->.20)
    driverSideOnly: true,
    door: { hinge: [-.785, 1.09, 1.068], maxAngle: 1.08,
      frame: [-.763, 1.417, .022] } },
  truck: { kind: 'door', seat: [-.45, 1.12, 1.54], entryDur: 1.25,
    halfWidth: 1.1, doorZ: 1.54, hand: [-1.0, 1.32, 1.28],
    step: [-.85, .62, 1.45], grip: [-.66, 1.32, 1.82], lean: .14,
    driverSideOnly: true,
    door: { hinge: [-.90, 1.3, 2.02], maxAngle: 1.01,
      frame: [-.95, 1.65, 1.25] } },
  // Drive59 Digiboy measured handles/hinges/steps (mirrored RHD).
  // Door swing sign must be screenshot-verified after preprocess
  // mirror (hinge node renamed door_hinge; setDoorAngle rotation.y).
  sedan: { kind: 'door', seat: [-.43, .585, -.04], entryDur: 1.15, // Drive68 lane11 seat mirror
    halfWidth: .95, doorZ: .02, hand: [-.87, .90, -.20],
    step: [-.72, .42, .02], grip: [-.604, 1.06, .33], lean: .18, // Drive68 lane11 lean mirror
    driverSideOnly: true,
    door: { hinge: [-.84, .82, .88], maxAngle: 1.05,
      frame: [-.80, 1.25, -.25] } },
  lorry: { kind: 'door', seat: [-.33, .712, .93], entryDur: 1.20, // Drive66 lane10 seat mirror
    halfWidth: .88, doorZ: .93, hand: [-.75, 1.07, .73],
    step: [-.72, .435, .71], grip: [-.493, 1.08, 1.32], lean: .18, // Drive66 lane10 lean mirror
    driverSideOnly: true,
    door: { hinge: [-.72, .99, 1.68], maxAngle: 1.05,
      frame: [-.70, 1.35, .62] } },
  bike: { kind: 'straddle', seat: [0, .785, -.30], entryDur: .90,
    halfWidth: .36, doorZ: -.30, hand: [-.28, 1.01, .24], step: null,
    grip: [-.28, 1.01, .24], lean: .52, driverSideOnly: false }, // Drive66 lane10 grip mirror
  // Drive79 kept-assets [proposed] door/step sockets from cab
  // geometry. Drive97 lane-bus: code leaves now swing on BOTH
  // sides (passenger folding door + driver cab door, seated.ts
  // hinge groups; shell/glass cut in assets.ts). door spec is
  // the canonical driver hinge; passenger leaf mirrors in
  // setDoorAngle. Hand plants on the rear jamb (z3.15), frame
  // is the grab pole — the hand does NOT ride the leaf arc.
  bus: { kind: 'step', seat: [-.65, 1.35, 3.45], entryDur: 1.35,
    halfWidth: 1.25, doorZ: 3.45, hand: [-1.20, 1.55, 3.15],
    step: [-1.05, .55, 3.45], grip: [-.86, 1.58, 3.74], lean: .12,
    driverSideOnly: false,
    door: { hinge: [-1.172, 1.30, 3.92], maxAngle: 1.65,
      frame: [-.98, 1.55, 3.02] } },
  // Drive126: code doors (seated.ts CODE_DOORS + assets.ts
  // DOOR_APERTURES) — hinge at front jamb, frame = rear jamb grab
  // (hand never rides the leaf arc, bus law). kind 'door' gives
  // passenger-side cross-cab timing/grip law.
  ptruck: { kind: 'door', seat: [-.55, 1.42, 2.40], entryDur: 1.30,
    halfWidth: 1.22, doorZ: 2.40, hand: [-1.15, 1.65, 2.15],
    step: [-1.0, .60, 2.40], grip: [-.76, 1.68, 2.70], lean: .12,
    driverSideOnly: false,
    door: { hinge: [-1.20, 1.60, 2.85], maxAngle: 1.05,
      frame: [-1.04, 1.65, 2.00] } },
  thar: { kind: 'door', seat: [-.42, .95, .10], entryDur: 1.20,
    halfWidth: .96, doorZ: .10, hand: [-.92, 1.20, -.15],
    step: [-.85, .50, .10], grip: [-.63, 1.20, .40], lean: .14,
    driverSideOnly: true,
    door: { hinge: [-.94, 1.13, .55], maxAngle: 1.05,
      frame: [-.78, 1.20, -.30] } },
  rpickup: { kind: 'door', seat: [-.45, .95, .30], entryDur: 1.20,
    halfWidth: 1.02, doorZ: .30, hand: [-.98, 1.20, .05],
    step: [-.90, .52, .30], grip: [-.66, 1.18, .60], lean: .14,
    driverSideOnly: true,
    door: { hinge: [-.98, 1.13, .75], maxAngle: 1.05,
      frame: [-.84, 1.20, -.10] } },
  // Drive95 [proposed] from GLB cab geometry, screenshot gate owed.
  willys: { kind: 'open', seat: [-.38, .78, -.55], entryDur: 1.30, // Drive95 integrator: 1.10 gave .066 continuity jump > .06
    halfWidth: .89, doorZ: -.55, hand: [-.85, .95, -.80],
    step: [-.70, .54, -.55], grip: [-.59, 1.02, -.22], lean: .16, // Drive95 integrator step raised/inboard: continuity .066-><.06
    driverSideOnly: false },
  ttruck: { kind: 'door', seat: [-.55, 1.55, 2.90], entryDur: 1.35,
    halfWidth: 1.27, doorZ: 2.90, hand: [-1.20, 1.80, 2.65],
    step: [-1.05, .60, 2.90], grip: [-.76, 1.82, 3.16], lean: .15,
    driverSideOnly: false,
    door: { hinge: [-1.25, 1.73, 3.35], maxAngle: 1.05,
      frame: [-1.09, 1.80, 2.50] } },
};
/** Drive126 code-door gaadis: leaf both sides (seated.ts
 *  CODE_DOORS), so both swing and the hand plants on the frame,
 *  never the leaf arc (handleAt is canonical-driver only). */
export const CODE_DOOR_IDS = new Set<EntryVehicleId>(
  ['thar', 'rpickup', 'ptruck', 'ttruck']);

import { WALK_AUTHORED, RUN_AUTHORED } from './heroGait.ts';
export { WALK_AUTHORED, RUN_AUTHORED } from './heroGait.ts'; // w07 single source (Run 5.9 compromise, was 4.22)
const ANKLE_H = .145; // w08 ankle law + w07 gait source

const DOOR_SECTOR_HALF = .55;       // |z-doorZ| allowed inside body plane
const APPROACH_SPEED = 2.0;         // purposeful walk/jog to doorstep
const APPROACH_BAKED = .25;         // seconds of approach in entryDur

const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
const smooth = (k: number) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const wrapYaw = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Doorstep { x: number; z: number; side: -1 | 1 }
/** Where the hero stands to enter / lands on exit, vehicle-local. */
export function doorstep(id: EntryVehicleId, side: -1 | 1): Doorstep {
  const s = ENTRY[id];
  // Drive97 lane-bus: stand REAR of the door sector. The leaf
  // (hinge z3.92, length .74) sweeping outward passes exactly
  // through the old doorstep (side*1.75, doorZ) — hinge->hero
  // distance .745 ~= leaf length. Rear stand (z2.83, beside the
  // front arch) is clear of the whole arc and is how you board:
  // walk up alongside, door swings toward the nose, step in.
  return { x: side * (s.halfWidth + .5),
    // Drive126: code-door leaves (.90 long) sweep the old
    // doorstep like the bus leaf did — same rear stand.
    z: s.doorZ - (id === 'bus' || CODE_DOOR_IDS.has(id) ? .62 : 0),
    side };
}

export type GateReason = 'ok' | 'wrong-side' | 'too-far' | 'front-rear';
export interface EntryGate {
  ok: boolean; reason: GateReason; side: -1 | 1;
  door: Doorstep; dist: number;
}
/** May the hero start entering from this vehicle-local position?
 *  Drive59 w03 DRIVE EVERY CAR: EITHER side on every vehicle — the
 *  approach beat walks (waypointed, never through bodywork) to the
 *  nearer doorstep, and door vehicles slide across the cab from the
 *  passenger side. Was: pickup/truck refused the passenger side
 *  outright, so a gaadi parked driver-side-to-wall was unenterable.
 *  Reach is generous (nose/tail starts included); the caller's
 *  footprint-surface reach is the real range gate. */
export function entryGate(id: EntryVehicleId,
    hx: number, hz: number): EntryGate {
  const s = ENTRY[id];
  let best: EntryGate | null = null;
  for (const side of [-1, 1] as (-1 | 1)[]) {
    const door = doorstep(id, side);
    const dist = Math.hypot(hx - door.x, hz - door.z);
    if (!best || dist < best.dist)
      best = { ok: false, reason: 'too-far', side, door, dist };
  }
  const g = best!;
  const maxDist = s.kind === 'straddle' ? 2.2 : 3.3;
  if (g.dist > maxDist)
    g.reason = Math.abs(hz - s.doorZ) > 1.6 ? 'front-rear' : 'too-far';
  else { g.ok = true; g.reason = 'ok'; }
  return g;
}

export interface EntrySample {
  /** Hero group origin, vehicle-local. */
  x: number; y: number; z: number;
  /** Yaw relative to vehicle heading. */
  yaw: number;
  gait: 'Idle_Loop' | 'Walk_Loop' | 'Run_Loop';
  gaitRate: number;
  /** Root speed this sample (m/s, local) — anti-glide evidence. */
  speed: number;
  /** Seated IK blend (hips/spine/far limbs) 0..1. */
  seatedW: number;
  /** Near-hand IK: weight + wrist target (vehicle-local). */
  handW: number; hand: [number, number, number];
  handSide: 'L' | 'R';
  /** Near-foot IK: weight + ankle target (vehicle-local). */
  footW: number; foot: [number, number, number] | null;
  footSide: 'L' | 'R';
  lean: number;
  beat: string;
  /** Drive30 W04: driver-door swing angle (rad, 0 = shut). Synced:
   *  opens during reach/yank while the hand rides the handle arc,
   *  fully open before the root crosses the body plane, pulled shut
   *  during settle (entry) / step-down (exit). 0 on open vehicles. */
  doorAngle: number;
}

interface Key {
  t: number; x: number; y: number; z: number; yaw: number;
  seatedW: number; handW: number; hand: [number, number, number];
  footW: number; foot: [number, number, number] | null;
  lean: number; beat: string; gait: boolean;
  /** Door open fraction 0..1 at this key (door vehicles). */
  doorT: number;
  /** Hand is on the door handle at this key (rides its arc). */
  handDoor: boolean;
}

/** Handle point carried around the hinge by the door swing. */
export function handleAt(id: EntryVehicleId, doorT: number):
    [number, number, number] {
  const s = ENTRY[id], h = s.hand;
  if (!s.door) return [...h];
  const a = doorT * s.door.maxAngle, [hx, , hz] = s.door.hinge;
  const dx = h[0] - hx, dz = h[2] - hz;
  const c = Math.cos(a), sn = Math.sin(a);
  return [hx + dx * c + dz * sn, h[1], hz - dx * sn + dz * c];
}

export interface EntryPath {
  dur: number; side: -1 | 1; door: Doorstep;
  /** Seconds until the yank beat (hijack driver-eject start). */
  yankAt: number;
  /** Landing / start point for finishExit bookkeeping. */
  land: { x: number; z: number; yaw: number };
  sample(k: number): EntrySample;
}

function buildKeys(id: EntryVehicleId, phase: EntryPhase,
    hx: number, hz: number, hyaw: number, sideIn?: -1 | 1):
    { keys: Key[]; dur: number; side: -1 | 1; door: Doorstep;
      yankAt: number } {
  const s = ENTRY[id];
  const gate = entryGate(id, hx, hz);
  // Drive86 lane-seated: an out-of-gate start (stale rendered hero
  // position after a teleport / frame hitch — drive85 tester thar
  // boarding frame: hero absent, seats empty, asserts PASS) used
  // to bake a cross-map approach into the capped duration: thar
  // from (-60,-40) peaked 184.9 m/s, hero invisible for most of
  // the entry, anti-glide invariant broken. The gate already
  // refused such starts at the E-press; buildEntry must not
  // resurrect them as a glide. Snap to the nearer doorstep: the
  // climb itself is unchanged, approach beat is zero.
  if (phase !== 'out' && !gate.ok) { hx = gate.door.x; hz = gate.door.z; }
  const side: -1 | 1 = phase === 'out' ? (sideIn ?? -1) : gate.side;
  const m = side === -1 ? 1 : -1; // mirror canonical -X to side
  const door = doorstep(id, side);
  const seatY = s.seat[1] + .09 - .886; // seatLocalPos law
  // Canonical seat x is 0 (centre) or negative (driver); passenger-side
  // entry on centre-seat vehicles keeps x=0, door vehicles never mirror.
  const sx = s.seat[0];
  const hand: [number, number, number] = [m * s.hand[0], s.hand[1], s.hand[2]];
  // Drive71 lane11: frame grab mirrors with the hand. It stayed
  // canonical (driver B-pillar) on passenger-side entry/exit/
  // hijack, so the planted near hand targeted a point 1.40-1.87m
  // across the cab from the sill root (truck worst) vs arm .544m
  // — IK clamp left the palm floating mid-cab on all 4 door
  // vehicles. Mirrored frame = passenger B-pillar, same reach
  // geometry as the driver side by symmetry.
  const frame: [number, number, number] = s.door
    ? [m * s.door.frame[0], s.door.frame[1], s.door.frame[2]] : hand;
  // Door vehicles: settle/exit-start grip is the NEAR rim grip for
  // the entering hand (R on gripR driver-side, L on gripL when
  // sliding across). Was gripR for both: the left hand crossed
  // the wheel to the far grip, then swapped at attachSeated.
  // gripL = gripR mirrored about the seat/wheel centre x.
  // Drive97: bus too — passenger boarding used to settle the
  // hand on a mirrored grip in passenger-side air (+.86).
  const grip: [number, number, number] =
    (s.kind === 'door' || id === 'bus')
    ? [side === 1 ? 2 * s.seat[0] - s.grip[0] : s.grip[0],
       s.grip[1], s.grip[2]]
    : [m * s.grip[0], s.grip[1], s.grip[2]];
  // Only the driver door is modelled (hinge split); passenger-side
  // entry slides across with no door swing. Drive97 exception:
  // the bus has a real leaf on both sides, both swing.
  const doorSwing = !!s.door
    && (id === 'bus' || CODE_DOOR_IDS.has(id) || side === -1);
  const step: [number, number, number] | null = s.step
    ? [m * s.step[0], s.step[1] + ANKLE_H, s.step[2]] : null;
  const faceIn = Math.atan2(-side, 0);   // facing the vehicle
  const faceOut = Math.atan2(side, 0);   // facing away
  const sillX = side * (s.halfWidth - .18);
  const sillY = seatY * .55 + (s.kind === 'straddle' ? .16 : 0);

  // Beat durations. Approach extends total toward the 1.35 cap
  // instead of speeding feet; mount beats compress to floors.
  // Approach waypoint: out to the door-side lane first, then along
  // it to the doorstep — a nose/tail start never cuts through the
  // bodywork corner (Drive59 either-side/front/rear entry).
  const way = { x: door.x, z: hz };
  const approachDist = phase === 'out' ? 0
    : Math.hypot(hx - way.x, hz - way.z)
      + Math.hypot(way.x - door.x, way.z - door.z);
  // Drive59 w03: wider gate (nose/passenger starts) needs a longer
  // approach allowance or far starts race the feet at 6m/s; mount
  // beats compress to their floor inside the same 1.35s band.
  let approachT = phase === 'out' ? 0
    : clamp(approachDist / APPROACH_SPEED, .1,
        phase === 'hijack' ? .6 : .8);
  // Hijack: yank sidestep + hold while the driver clears the sector.
  // Passenger-side hijack: driver ejects the OTHER side, so the
  // yank/hold beats shrink and the cross-cab swing gets the time.
  const crossCab0 = side === 1 && (s.kind === 'door'
    // Drive97: bus passenger boarding crosses the cab (hump +
    // driver seat) like a door gaadi; give it cross-cab timing.
    || id === 'bus'
    || (s.kind === 'open' && s.seat[0] < -.2)); // Drive95 willys open jeep: passenger hijack crosses cab like door kind (continuity .066)
  const yankT = phase === 'hijack' ? (crossCab0 ? .12 : .22) : 0;
  const holdT = phase === 'hijack' ? (crossCab0 ? .08 : .16) : 0;
  let dur = clamp(s.entryDur + yankT + holdT
    + Math.max(0, approachT - APPROACH_BAKED), .85, 1.35);
  if (crossCab0) dur = 1.35; // cross-cab slide
  if (phase === 'out') dur = s.kind === 'door' && side === 1
    ? 1.35 : s.entryDur;
  const mountFloor = crossCab0 ? .62 : s.kind === 'door' ? .5 : .44;
  approachT = Math.min(approachT, 1.35 - mountFloor - yankT - holdT);
  const fixed = approachT + yankT + holdT;
  const mount = Math.max(mountFloor, dur - fixed);
  dur = fixed + mount;
  // Mount split: reach / swing / settle (exit: reach / swing / step).
  // Hijack reach is the hold beat, so mount is swing+settle only.
  // Passenger-side door entry crosses the whole cab in the swing —
  // give it the swing share and the full duration band so the root
  // never jumps (continuity invariant, entryPath.test).
  const crossCab = crossCab0;
  const reachT = phase === 'hijack' ? 0 : mount * (crossCab ? .10 : .16);
  const swingT = phase === 'hijack' ? mount * (crossCab ? .74 : .70)
    : mount * (crossCab ? .62 : .52);
  const settleT = mount - reachT - swingT;

  const K = (t: number, x: number, y: number, z: number, yaw: number,
      seatedW: number, handW: number, handP: [number, number, number],
      footW: number, footP: [number, number, number] | null,
      lean: number, beat: string, gait: boolean, doorT = 0): Key =>
    ({ t, x, y, z, yaw, seatedW, handW,
       // Door vehicles: a hand planted on the handle (handP === hand)
       // rides the handle arc as the door swings; grip targets and
       // open vehicles keep their point. Drive97 bus: hand is on
       // the fixed rear jamb/grab pole, never the leaf arc
       // (handleAt is canonical-driver only and would fling the
       // passenger-side hand across the doorway).
       // Driver side of a code door is the canonical side, so the
       // planted hand rides the leaf. Passenger side stays on the
       // fixed rear jamb: handleAt is canonical-driver only and
       // would fling that hand across the doorway. Leaving the
       // driver palm at the shut handle while the leaf opens puts
       // it ~0.70m off the grip (entryPath.test.ts arc).
       hand: doorSwing && id !== 'bus'
         && !(CODE_DOOR_IDS.has(id) && side === 1)
         && handP === hand
         ? handleAt(id, doorT) : handP,
       footW, foot: footP, lean, beat, gait,
       doorT: doorSwing ? doorT : 0,
       handDoor: doorSwing && id !== 'bus'
         && !(CODE_DOOR_IDS.has(id) && side === 1)
         && handP === hand });

  const keys: Key[] = [];
  if (phase !== 'out') {
    let t = 0;
    const travelYaw = Math.abs(door.z - hz) > .12
      ? Math.atan2(0, door.z - hz) : hyaw; // along the side lane
    keys.push(K(t, hx, 0, hz, hyaw, 0, 0, hand, 0, step, .02,
      'approach', true));
    const wayDist = Math.hypot(hx - way.x, hz - way.z);
    if (wayDist > .12 && approachDist > .12) {
      t += approachT * wayDist / approachDist;
      keys.push(K(t, way.x, 0, way.z,
        Math.atan2(way.x - hx, way.z - hz), 0, 0, hand, 0, step,
        .03, 'approach', true));
      t = approachT;
    } else t += approachT;
    keys.push(K(t, door.x, 0, door.z, travelYaw, 0, 0, hand, 0, step,
      .04, 'approach', true));
    if (phase === 'hijack') {
      // Yank: sidestep forward-clear of the door sector while the
      // driver comes out through it; hand grabs the handle. Hold
      // planted aside until the driver has fled past — hero and
      // driver never occupy the sector at the same time. Swing then
      // goes diagonally aside->sill, entering the sector as the
      // body plane is crossed.
      // Drive97 bus: doorstep is already rear-clear of the leaf
      // arc; the +.55 sidestep would put the hero back in it.
      const yankZ = door.z + (id === 'bus' ? 0 : .55);
      t += yankT;
      keys.push(K(t, door.x, 0, yankZ, faceIn, 0, 1, hand, 0,
        step, .16, 'yank', true, .55));
      t += holdT;
      keys.push(K(t, door.x, 0, yankZ, faceIn, 0, 1, hand, 0,
        step, .14, 'reach', false, 1));
    } else {
      // Reach: root planted at doorstep, turns to face the vehicle,
      // near hand plants on handle/grip/rail BEFORE body crosses.
      t += reachT;
      keys.push(K(t, door.x, 0, door.z, faceIn, 0, 1, hand, 0, step,
        .14, 'reach', false, 1));
    }
    // Swing/climb: through the door sector only, foot to step,
    // hand planted (constant local target), yaw to forward.
    const swingStart = t;
    t += swingT * .55;
    keys.push(K(t, sillX, sillY, s.doorZ, faceIn * .45, .35, 1, frame,
      step ? 1 : 0, step, .22, 'swing', false, 1));
    t = swingStart + swingT;
    // Drive71: cross-cab hand transfers frame->near grip during
    // the slide (root ends at driver seat, passenger frame is
    // 1.1-1.4m behind across the cab); driver side keeps the
    // zero-slide frame plant.
    keys.push(K(t, sx, seatY, s.seat[2], 0, .8, 1,
      crossCab ? grip : frame,
      step ? .6 : 0, step, s.lean, 'swing', false, 1));
    // Settle: hand pulls the door shut on the handle, then slides
    // handle->grip; seated weight to 1. (Open vehicles: same keys,
    // doorT inert, hand just pauses on the rail/grip point.)
    t += settleT * .55;
    keys.push(K(t, sx, seatY, s.seat[2], 0, .92, 1,
      crossCab ? grip : hand, 0, step,
      s.lean, 'settle', false, 0));
    t += settleT * .45;
    keys.push(K(t, sx, seatY, s.seat[2], 0, 1, 1, grip, 0, step,
      s.lean, 'settle', false));
    dur = t;
  } else {
    // Exit: exact reverse — hand plants first, swing out through
    // the sector, then a gaited step-back to the doorstep.
    let t = 0;
    keys.push(K(t, sx, seatY, s.seat[2], 0, 1, 1, grip, 0, step,
      s.lean, 'settle', false));
    t += reachT * .5;
    keys.push(K(t, sx, seatY, s.seat[2], faceIn * .15, .85, .85,
      crossCab ? grip : hand,
      step ? .3 : 0, step, .16, 'reach', false, 0));
    t += reachT * .5;
    keys.push(K(t, sx, seatY, s.seat[2], faceIn * .3, .75, 1,
      crossCab ? grip : hand,
      step ? .6 : 0, step, .2, 'reach', false, 1));
    t += swingT * .55;
    keys.push(K(t, sillX, sillY, s.doorZ, faceIn * .7, .3, 1, frame,
      step ? 1 : 0, step, .22, 'swing', false, 1));
    t += swingT * .45;
    keys.push(K(t, door.x, 0, door.z, faceOut, 0, .55, hand, 0, step,
      .08, 'step-down', true, 1));
    t += settleT;
    // Step-back pushes the door shut (hand rides the closing arc,
    // weight fading as it lets go at the latch).
    keys.push(K(t, door.x + side * .3, 0, door.z, faceOut, 0, .3, hand,
      0, step, .02, 'step-back', true, 0));
    dur = t;
  }
  return { keys, dur, side, door, yankAt: approachT };
}

function sampleKeys(id: EntryVehicleId, keys: Key[], dur: number, side: -1 | 1,
    k: number): EntrySample {
  const t = clamp(k, 0, 1) * dur;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const seg = Math.max(1e-6, b.t - a.t);
  const u = smooth((t - a.t) / seg);
  // Root speed of this segment (peak of smoothstep = 1.5x mean).
  const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const meanSpeed = dist / seg;
  // Instantaneous root speed under smoothstep easing; gait rate
  // follows it so feet neither skate at beat ends nor race mid-beat.
  const uu = clamp((t - a.t) / seg, 0, 1);
  const speed = meanSpeed * 6 * uu * (1 - uu);
  const gaited = b.gait && dist > .03;
  const gait = !gaited || meanSpeed < .18 ? 'Idle_Loop'
    : meanSpeed > 2.8 ? 'Run_Loop' : 'Walk_Loop';
  const gaitRate = gait === 'Run_Loop'
    ? clamp(speed / RUN_AUTHORED, .04, 1.2)
    : gait === 'Walk_Loop'
      ? clamp(speed / WALK_AUTHORED, .04, 2.1) : 1;
  const doorT = lerp(a.doorT, b.doorT, u);
  // Both ends on the handle: ride the exact arc, not the chord
  // (chord sagged 11cm inside the swing at pickup radius).
  const hand: [number, number, number] = a.handDoor && b.handDoor
    ? handleAt(id, doorT)
    : [lerp(a.hand[0], b.hand[0], u), lerp(a.hand[1], b.hand[1], u),
       lerp(a.hand[2], b.hand[2], u)];
  const foot = a.foot && b.foot ? [
    lerp(a.foot[0], b.foot[0], u), lerp(a.foot[1], b.foot[1], u),
    lerp(a.foot[2], b.foot[2], u)] as [number, number, number]
    : (b.foot ?? a.foot);
  return {
    x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u),
    yaw: a.yaw + wrapYaw(b.yaw - a.yaw) * u,
    gait, gaitRate, speed,
    seatedW: lerp(a.seatedW, b.seatedW, u),
    handW: lerp(a.handW, b.handW, u), hand,
    handSide: side === -1 ? 'R' : 'L',
    footW: lerp(a.footW, b.footW, u), foot,
    footSide: side === -1 ? 'R' : 'L',
    lean: lerp(a.lean, b.lean, u), beat: b.beat,
    doorAngle: doorT * (ENTRY[id].door?.maxAngle ?? 0),
  };
}

/** Build an enter/exit/hijack path. hx/hz/hyaw = hero vehicle-local
 *  start (enter/hijack; ignored for exit). sideIn = chosen exit side
 *  for either-side vehicles (main picks the clearer landing). */
export function buildEntry(id: EntryVehicleId, phase: EntryPhase,
    hx = 0, hz = 0, hyaw = 0, sideIn?: -1 | 1): EntryPath {
  const { keys, dur, side, door, yankAt } =
    buildKeys(id, phase, hx, hz, hyaw, sideIn);
  const last = keys[keys.length - 1];
  return {
    dur, side, door, yankAt,
    land: { x: last.x, z: last.z, yaw: last.yaw },
    sample: (k: number) => sampleKeys(id, keys, dur, side, k),
  };
}

/** Hijacked driver: seat -> doorstep -> flee point, vehicle-local.
 *  Timed in seconds from the yank beat (startSec = hero approach
 *  duration): driver is out of the door sector before the hero
 *  swings in, and main hands the NPC to its flee state at done. */
export function driverEject(id: EntryVehicleId, tSec: number,
    startSec: number): {
  x: number; y: number; z: number; yaw: number;
  gait: 'Idle_Loop' | 'Walk_Loop'; gaitRate: number; lean: number;
  done: boolean;
} {
  const s = ENTRY[id];
  const door = doorstep(id, -1);
  const seatY = s.seat[1] + .09 - .886;
  // Drive125 bus hijack: driver lands rear of hero doorstep
  // (hero stands z2.83; driver through door sector to z1.9).
  const land = id === 'bus' ? { x: door.x, z: door.z - .95 } : door;
  const flee = { x: land.x - 1.35, z: land.z + .55 };
  const keys = [
    { t: 0, x: s.seat[0], y: seatY, z: s.seat[2], yaw: 0, lean: s.lean },
    { t: .16, x: s.seat[0], y: seatY, z: s.seat[2], yaw: -.5, lean: .3 },
    { t: .44, x: land.x, y: 0, z: land.z, yaw: -Math.PI / 2, lean: .28 },
    { t: .72, x: flee.x, y: 0, z: flee.z,
      yaw: Math.atan2(flee.x - land.x, flee.z - land.z), lean: .12 },
  ];
  const t = clamp(tSec - startSec, 0, .72);
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const seg = Math.max(1e-6, b.t - a.t);
  const uu = clamp((t - a.t) / seg, 0, 1);
  const u = smooth(uu);
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const speed = dist / seg * 6 * uu * (1 - uu);
  return {
    x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u),
    yaw: a.yaw + wrapYaw(b.yaw - a.yaw) * u,
    gait: dist > .05 && i >= 1 ? 'Walk_Loop' : 'Idle_Loop',
    gaitRate: clamp(speed / WALK_AUTHORED, .04, 2.1),
    lean: lerp(a.lean, b.lean, u), done: tSec - startSec >= .72,
  };
}

export { DOOR_SECTOR_HALF };
