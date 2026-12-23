// Drive32 v06: seats registry WIRED (main.ts player sit / Dadi scatter /
// prompt / __state) + passenger occupancy unified. Drive28 B45 origin:
// seat registry + Dadi migration + player sit.
// Pure logic, no THREE, no main.ts edits (L7 shared rule 1): the integrator
// wires prompts/IK/colliders from the data + controllers below. Geometry
// facts are read from the shipped world, not invented:
//  - charpai (testLoop): rope top y=.529, bed .97 x 1.9, legs .48.
//  - PROP_SPOTS charpais: (-5.2,44.7,ry.12,y.32) (1.2,44.9,ry1.42,y.32)
//    on the chaupal chabutra (top .32), (-48,-20,ry.9) on grass.
//  - Dadi charpai (-11,54,ry PI/2) r=0 no collider; Dadi pinned with
//    group offset (+.16 y, -.42 z), yaw PI (FK probe, main.ts ~3036).
//  - chaupal chabutra: box (-2,44.7) hw5.2 hd1.7, top y=.32, front z=46.4.
// Hero has NO sitting clip (hero.glb: Idle/Walk/Run only), so player sit
// reuses the vehicle IK path (assets setSeated): pelvis = surface+.09,
// group origin = pelvis-.886 (seated.ts seatLocalPos law), hands on knees,
// feet planted. Butt contact is therefore by construction; the side-view
// screenshot gate still has to prove it in Chrome (L7 acceptance).
import { PROP_SPOTS, CHAUPAL_MOODHAS, MOODHA_H } from './buildings.ts';

export type SeatType = 'charpai' | 'moodha' | 'bench' | 'chaupal-step'
  | 'tapri-bench' | 'bus-stop' | 'vehicle-passenger';
export type SeatIdle = 'none' | 'gossip' | 'hookah' | 'chai' | 'newspaper';

export interface Seat {
  id: string; type: SeatType;
  /** Occupant group-origin anchor (world x/z). */
  x: number; z: number;
  /** Facing yaw; forward = (sin, cos), the game heading convention. */
  facing: number;
  /** Seat surface height above local ground (butt contact plane). */
  surfaceH: number;
  /** Height of the surface feet plant on (chabutra top, else 0). */
  footH: number;
  /** Extra Shor decay /s while the player rests here (base is 1.5). */
  restRate: number;
  idle: SeatIdle;
  /** Collider-registry entity id for this seat's geometry, if named
   *  (testLoop place(): seat:dadi / seat:chaupal-west|east / chaupal). */
  entity?: string;
  /** Drive63 lane07: knockable prop id backing this seat (testLoop
   *  propStates id, e.g. 'charpai@-5.2,44.7:bed'). Charpai seats only;
   *  chaupal-step/moodha geometry is static, no prop. */
  propId?: string;
  /** Drive63 lane07: backing charpai knocked away from its home
   *  anchor (syncSeatSupport). Displaced seats cannot be claimed and
   *  eject their occupant — the anchor is static, so a seated pose
   *  over a moved/flipped charpai is a floating pose. */
  displaced?: boolean;
  /** Only this occupant id may claim it (Dadi's charpai). */
  reservedFor?: string;
  occupant: string | null;
}

export const CHARPAI_SURFACE = .529; // rope strips .515 + .014
const HERO_PELVIS_ABOVE_SEAT = .09, HERO_HIP_REST = .886; // seated.ts law
export const DADI_ID = 'dadi-phoolwati';
export const PLAYER_ID = 'player';

function charpaiSeats(): Seat[] {
  const out: Seat[] = [];
  for (const p of PROP_SPOTS.filter(s => s.kind === 'charpai')) {
    // Long axis local +Z rotated by ry; two slots along the 1.9m bed on
    // ONE long edge, side by side (gossip pair). Drive32 v06 edge choice:
    // on the chaupal chabutra (p.y set) sit facing the chaupal centre /
    // phirni, not the haveli wall — the east charpai (ry1.42) raw normal
    // (.15,-.99) faced the wall; flipped it faces (-.15,+.99) road-side,
    // feet still on the chabutra (z~45.6 < front 46.4). Grass charpai
    // keeps the raw normal (no centre to face).
    const ax = Math.sin(p.ry), az = Math.cos(p.ry);       // long axis
    let nx = Math.cos(p.ry), nz = -Math.sin(p.ry);        // edge normal
    if (p.y && (nx * (-2 - p.x) + nz * (46.4 - p.z)) < 0) { nx = -nx; nz = -nz; }
    const facing = Math.atan2(nx, nz);
    for (const [i, along] of [-.45, .45].entries())
      out.push({
        id: `charpai-${p.x}-${p.z}-${i}`, type: 'charpai',
        x: p.x + nx * .30 + ax * along, z: p.z + nz * .30 + az * along,
        facing, surfaceH: (p.y ?? 0) + CHARPAI_SURFACE, footH: p.y ?? 0,
        restRate: 1.5, idle: 'gossip', occupant: null,
        entity: p.y ? (p.x < 0 ? 'seat:chaupal-west' : 'seat:chaupal-east')
          : undefined,
        propId: `charpai@${p.x},${p.z}:bed`,
      });
  }
  return out;
}

/** Every seat that exists in shipped geometry. moodha/tapri/bus-stop have
 *  no geometry yet (L7 Task 6) — registerSeat() adds them when built;
 *  no fake placements here. */
export function seedSeats(): Seat[] {
  return [
    { // Dadi migrated off the magic pin: anchor/yaw/surface are the exact
      // FK-probed values main.ts hardcodes today, now as data.
      id: 'dadi-charpai', type: 'charpai', x: -11, z: 54 - .42,
      facing: Math.PI, surfaceH: CHARPAI_SURFACE, footH: 0,
      restRate: 0, idle: 'none', entity: 'seat:dadi',
      propId: 'charpai-dadi@-11,54:bed',
      reservedFor: DADI_ID, occupant: DADI_ID,
    },
    ...charpaiSeats(),
    // Chaupal chabutra front edge: sit facing the phirni (+z), surface
    // .32 (chabutra top, front z=46.4, anchor .25 inside the edge).
    // Drive32 v06: centre seat feet land on the centre steps (top .16,
    // x -3.1..-0.9, z 46.4..47.1 — testLoop chabutra-steps), NOT ground
    // 0; side seats' feet (z~46.6) are on open ground. Resting here
    // calms Shor fastest (whole-plan §9).
    ...[-6, -2, 2].map((x): Seat => ({
      id: `chaupal-step-${x}`, type: 'chaupal-step', x, z: 46.15,
      facing: 0, surfaceH: .32, footH: x === -2 ? .16 : 0,
      restRate: 3, idle: 'hookah', entity: 'chaupal', occupant: null,
    })),
    ...CHAUPAL_MOODHAS.map((m, i): Seat => ({
      id: `chaupal-moodha-${i}`, type: 'moodha', x: m.x, z: m.z,
      facing: m.facing, surfaceH: .32 + MOODHA_H, footH: .32,
      restRate: 3, idle: 'hookah', occupant: null,
    })),
  ];
}

// Drive32 v06: SEAT_COLLIDERS deleted — Dadi's charpai already ships as
// a climbable OBB entity ('seat:dadi', testLoop place charpai-dadi@-11,54,
// bed .97x1.9 top .53); the old r=1.05 circle was the invisible-wall
// mismatch class buildings.ts documents (.56m beyond the bed). Likewise
// the B45 PASSENGER_SEATS stub is deleted: seated.ts PASSENGER_SEATS is
// the ONE passenger geometry table (B32: auto bench x2, pickup bed x2,
// cycle carrier, truck cab; the stub also put the tractor passenger on
// the wrong side, x=-.62 = driver side). Occupancy lives here, pure:
// main.ts injects the seated.ts seat ids per vehicle.
export interface PassengerClaim { vehicle: string; seatId: string }
/** Who sits in which vehicle passenger seat. One seat per occupant
 *  across all vehicles; unknown vehicle/seat ids refuse, never invent. */
export class PassengerRegistry {
  private table: Record<string, string[]>;
  private occ = new Map<string, string>(); // seatId -> occupant
  constructor(table: Record<string, string[]>) {
    this.table = Object.fromEntries(
      Object.entries(table).map(([v, ids]) => [v, [...ids]]));
  }
  capacity(vehicle: string): number { return this.table[vehicle]?.length ?? 0; }
  vehicles(): string[] { return Object.keys(this.table); }
  occupantOf(seatId: string): string | null { return this.occ.get(seatId) ?? null; }
  seatOf(who: string): PassengerClaim | null {
    for (const [vehicle, ids] of Object.entries(this.table))
      for (const seatId of ids)
        if (this.occ.get(seatId) === who) return { vehicle, seatId };
    return null;
  }
  freeSeats(vehicle: string): string[] {
    return (this.table[vehicle] ?? []).filter(id => !this.occ.has(id));
  }
  claim(vehicle: string, seatId: string, who: string): boolean {
    if (!(this.table[vehicle] ?? []).includes(seatId)) return false;
    const cur = this.occ.get(seatId);
    if (cur && cur !== who) return false;
    this.release(who); this.occ.set(seatId, who); return true;
  }
  /** Claim the first free seat on a vehicle (proof staging / NPC ride). */
  claimFirstFree(vehicle: string, who: string): string | null {
    const id = this.freeSeats(vehicle)[0];
    return id && this.claim(vehicle, id, who) ? id : null;
  }
  release(who: string) {
    const c = this.seatOf(who); if (c) this.occ.delete(c.seatId);
  }
  snapshot(): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    for (const ids of Object.values(this.table))
      for (const id of ids) out[id] = this.occ.get(id) ?? null;
    return out;
  }
}

export class SeatRegistry {
  readonly seats: Seat[];
  constructor(seats: Seat[] = seedSeats()) { this.seats = [...seats]; }
  /** False on duplicate id — two truths for one seat is the B32 bug. */
  registerSeat(s: Seat): boolean {
    if (this.byId(s.id)) return false;
    this.seats.push(s); return true;
  }
  snapshot() {
    return this.seats.map(s => ({ id: s.id, type: s.type,
      occupant: s.occupant, entity: s.entity ?? null,
      displaced: !!s.displaced }));
  }
  byId(id: string) { return this.seats.find(s => s.id === id) ?? null; }
  seatOf(occupant: string) {
    return this.seats.find(s => s.occupant === occupant) ?? null;
  }
  claim(seat: Seat, who: string): boolean {
    if (seat.displaced) return false; // charpai knocked away: no air-sit
    if (seat.occupant && seat.occupant !== who) return false;
    if (seat.reservedFor && seat.reservedFor !== who) return false;
    this.release(who); seat.occupant = who; return true;
  }
  release(who: string) {
    const s = this.seatOf(who); if (s) s.occupant = null;
  }
  /** Nearest free, unreserved seat within range, preferring seats the
   *  player is roughly facing (dot > -0.2) so E never sits you backwards
   *  through a charpai you walked past. */
  nearestFree(x: number, z: number, heading: number, range = 1.8): Seat | null {
    let best: Seat | null = null, bestD = range;
    for (const s of this.seats) {
      if (s.occupant || s.reservedFor || s.displaced) continue;
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
      if (d >= bestD) continue;
      if (d > .01 && (dx * Math.sin(heading) + dz * Math.cos(heading)) / d < -.2)
        continue;
      best = s; bestD = d;
    }
    return best;
  }
}

/** Drive63 lane07: structural slice of sim/roadProps PropState (kept
 *  import-free so seats.ts stays pure). */
export interface SeatPropState {
  id: string; x: number; z: number; homeX: number; homeZ: number;
  y: number; homeY: number; vx: number; vz: number;
  tip: number; yaw: number; homeYaw: number;
}
/** Support lost = the charpai is no longer under the static seat
 *  anchor: slid >0.18m (butt anchor sits .30 off centre, bed
 *  half-width .485 — past .18 the butt is at/past the edge), tipping
 *  (tip .08 = ~7deg), dropped/raised off its base, spun >~10deg, or
 *  still moving >0.35 m/s (catches the knock frame itself, before
 *  displacement accrues — hero shove and slow vehicle creep included,
 *  neither trips shouldStand's >3.5 m/s vehicle threat). */
export function seatSupportLost(p: SeatPropState): boolean {
  let dyaw = Math.abs(p.yaw - p.homeYaw) % (Math.PI * 2);
  if (dyaw > Math.PI) dyaw = Math.PI * 2 - dyaw;
  return Math.hypot(p.x - p.homeX, p.z - p.homeZ) > .18
    || p.tip > .08 || Math.abs(p.y - p.homeY) > .05 || dyaw > .18
    || Math.hypot(p.vx, p.vz) > .35;
}
/** Hysteresis for re-seat / re-claim: strictly home again (the prop
 *  reset snap lands exactly home; a shoved-back charpai within 6cm
 *  upright also counts). Between lost and home the seat stays
 *  displaced so occupants do not flicker sit/stand on the boundary. */
export function seatSupportHome(p: SeatPropState): boolean {
  let dyaw = Math.abs(p.yaw - p.homeYaw) % (Math.PI * 2);
  if (dyaw > Math.PI) dyaw = Math.PI * 2 - dyaw;
  return Math.hypot(p.x - p.homeX, p.z - p.homeZ) < .06
    && p.tip < .02 && Math.abs(p.y - p.homeY) < .02 && dyaw < .06
    && Math.hypot(p.vx, p.vz) < .05;
}
/** Refresh every seat's displaced flag from live prop states.
 *  Seats with no prop (chaupal/moodha) are never displaced; a seat
 *  whose prop is missing (world not built yet) keeps its flag. */
export function syncSeatSupport(reg: SeatRegistry,
  props: readonly SeatPropState[]): void {
  for (const s of reg.seats) {
    if (!s.propId) continue;
    const p = props.find(k => k.id === s.propId);
    if (!p) continue;
    if (seatSupportLost(p)) s.displaced = true;
    else if (seatSupportHome(p)) s.displaced = false;
  }
}

export interface VehicleThreat { x: number; z: number; speed: number; heading: number }

/** Seated NPCs (Dadi included — she was exempt from dodge) stand when a
 *  vehicle approaches fast AND closing: >3.5 m/s (existing dodge law),
 *  within 7m, velocity aimed at the seat (dot > .5). */
export function shouldStand(seat: Seat, v: VehicleThreat): boolean {
  if (Math.abs(v.speed) <= 3.5) return false;
  const dx = seat.x - v.x, dz = seat.z - v.z, d = Math.hypot(dx, dz);
  if (d > 7 || d < .01) return false;
  // Velocity vector, not heading: reversing fast INTO the seat is the
  // same threat (Drive32 v06; old code required forward speed only).
  const vx = Math.sin(v.heading) * v.speed, vz = Math.cos(v.heading) * v.speed;
  const closing = (vx * dx + vz * dz) / (Math.abs(v.speed) * d);
  return closing > .5;
}

/** Exact Dadi pose, replacing main.ts magic offsets. yOff is group-origin
 *  height above ground: pelvis .475 (Sitting clip) + .16 puts buttock
 *  underside (~pelvis-.11) on the .529 rope. Bit-identical to today. */
export function dadiPose() {
  return { x: -11, z: 54 - .42, yOff: .16, yaw: Math.PI,
    clip: 'Sitting_Idle_Loop', talkClip: 'Sitting_Talking_Loop' };
}

export type NpcSeatState = 'seated' | 'standing-scold' | 'reseating';
/** Dadi scatter loop: fast approach -> stand + scold 2.5s (existing scold
 *  duration) -> re-seat. Standing pose = Idle_Loop at the seat anchor;
 *  she never translates (no walk clip — statue-glide law). */
export class SeatedNpc {
  state: NpcSeatState = 'seated'; private t = 0;
  readonly seat: Seat;
  constructor(seat: Seat) { this.seat = seat; }
  /** supportLost (Drive63 lane07): backing charpai knocked away —
   *  stand at once whatever the threat picture (hero shove / slow
   *  creep / side clip never trip shouldStand), and hold standing
   *  past the scold until the charpai is home again: re-seating on
   *  the static anchor while it lies flipped metres away was the
   *  floating-seated-pose bug. Seat reset (12s) rights it home. */
  step(dt: number, threat: VehicleThreat | null,
    supportLost = false): NpcSeatState {
    if (supportLost && this.state !== 'standing-scold') {
      this.state = 'standing-scold'; this.t = 2.5;
    } else if (this.state === 'seated' && threat && shouldStand(this.seat, threat)) {
      this.state = 'standing-scold'; this.t = 2.5;
    } else if (this.state === 'standing-scold') {
      this.t -= dt;
      if (this.t <= 0 && !supportLost) { this.state = 'reseating'; this.t = .45; }
      else if (this.t < 0) this.t = 0; // scold done, waiting on charpai
    } else if (this.state === 'reseating') {
      this.t -= dt; if (this.t <= 0) this.state = 'seated';
    }
    return this.state;
  }
  get clip() {
    return this.state === 'seated' ? 'Sitting_Idle_Loop' : 'Idle_Loop';
  }
  /** Group-lift fraction for main.ts: 1 = seated on the charpai
   *  (dadiPose yOff), 0 = standing on the ground in front of it.
   *  Reseating eases back up over the same .45s. */
  get lift(): number {
    if (this.state === 'seated') return 1;
    if (this.state === 'reseating') return 1 - this.t / .45;
    return 0;
  }
}

export interface SitPose {
  /** Group origin world pos (groundY supplied by integrator heightAt). */
  x: number; y: number; z: number; yaw: number;
  /** IK targets, world space: hands on knees, feet planted. */
  handL: [number, number, number]; handR: [number, number, number];
  footL: [number, number, number]; footR: [number, number, number];
  left: [number, number, number]; fwd: [number, number, number];
  lean: number;
}

/** Player seated pose for assets.setSeated (weight eased by controller).
 *  Knee/hand/foot offsets checked against hero reach: leg .776, arm .544;
 *  hip->ankle = hypot(.45 fwd, surface+.09-.11 vert) <= .70 on every
 *  seeded seat; shoulder(~surface+.62, lean shifts fwd .06)->knee hand ~.49. */
export function playerSitPose(seat: Seat, groundY: number): SitPose {
  const fx = Math.sin(seat.facing), fz = Math.cos(seat.facing);
  const lx = fz, lz = -fx; // left = up x fwd in game axes (seated.ts)
  const at = (lat: number, h: number, fwd: number): [number, number, number] =>
    [seat.x + lx * lat + fx * fwd, groundY + h, seat.z + lz * lat + fwd * fz];
  return {
    x: seat.x, z: seat.z, yaw: seat.facing,
    y: groundY + seat.surfaceH + HERO_PELVIS_ABOVE_SEAT - HERO_HIP_REST,
    handL: at(.18, seat.surfaceH + .22, .30),
    handR: at(-.18, seat.surfaceH + .22, .30),
    footL: at(.17, seat.footH + .145, .45), // ankle ANKLE_H above sole (w06: was stale .11)
    footR: at(-.17, seat.footH + .145, .45),
    left: [lx, 0, lz], fwd: [fx, 0, fz], lean: .12,
  };
}

export type PlayerSitState = 'standing' | 'sitting-down' | 'seated' | 'standing-up';
/** Player sit/rest verb controller. Integrator: E (or touch prompt) near
 *  nearestFree -> trySit; any move input / horn-danger / talk target lost
 *  -> stand. weight eases 0..1 over .45s for setSeated blend + group pos
 *  lerp. Shor: integrator adds seat.restRate to the 1.5/s base decay
 *  while state==='seated' (chaupal 4.5/s total, charpai 3/s). */
export class PlayerSit {
  state: PlayerSitState = 'standing'; seat: Seat | null = null;
  weight = 0;
  private reg: SeatRegistry;
  constructor(reg: SeatRegistry) { this.reg = reg; }
  trySit(x: number, z: number, heading: number): Seat | null {
    if (this.state !== 'standing') return null;
    const s = this.reg.nearestFree(x, z, heading);
    if (!s || !this.reg.claim(s, PLAYER_ID)) return null;
    this.seat = s; this.state = 'sitting-down'; return s;
  }
  stand() {
    if (this.state === 'seated' || this.state === 'sitting-down')
      this.state = 'standing-up';
  }
  /** Proof staging (?sit=<seatId>): claim + fully seated, no ease. */
  forceSit(seat: Seat): boolean {
    if (!this.reg.claim(seat, PLAYER_ID)) return false;
    this.seat = seat; this.state = 'seated'; this.weight = 1; return true;
  }
  /** Vehicle enter / switch / teleport: release NOW, no stand-up ease
   *  (the hero is no longer at the seat to ease from). */
  forceRelease() {
    this.reg.release(PLAYER_ID);
    this.seat = null; this.state = 'standing'; this.weight = 0;
  }
  /** Returns extra Shor decay this frame. move=true forces stand-up.
   *  supportLost (Drive63 lane07): charpai knocked out from under
   *  the player (traffic clip / animal / rolling gaadi) — stand via
   *  the normal .45s ease onto the anchor ground, never hover in
   *  the seated IK pose over where the charpai used to be. */
  step(dt: number, move: boolean, threat: VehicleThreat | null,
    supportLost = false): number {
    if (move || supportLost
      || (this.seat && threat && shouldStand(this.seat, threat)))
      this.stand();
    const dir = this.state === 'sitting-down' || this.state === 'seated' ? 1 : -1;
    this.weight = Math.max(0, Math.min(1, this.weight + dir * dt / .45));
    if (this.state === 'sitting-down' && this.weight >= 1) this.state = 'seated';
    if (this.state === 'standing-up' && this.weight <= 0) {
      this.reg.release(PLAYER_ID); this.seat = null; this.state = 'standing';
    }
    return this.state === 'seated' && this.seat ? this.seat.restRate * dt : 0;
  }
  get prompt(): string | null {
    if (this.state === 'seated') return 'E · Utho (stand)';
    return null; // sit prompt comes from nearestFree at prompt time
  }
}
