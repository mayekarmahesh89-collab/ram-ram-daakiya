// Drive59 w03 DRIVE EVERY CAR: every vehicle INSTANCE in the world —
// parked fleet + traffic loop, all nine types — is enterable (E),
// drivable and exitable, with an explicit occupant claim per instance.
// Pure logic, no THREE: main.ts owns meshes/poses and feeds candidates
// here; tryEnter, the contextual prompt, trySeat and tryHorse all read
// the SAME picker, so the prompt can never promise an E that another
// verb steals or that tryEnter refuses (the old code had three copies
// of the legality rules and they disagreed: seat/horse stole E from a
// hijackable traffic gaadi, pickup/truck refused the passenger side).
import { entryGate, type EntryVehicleId } from './entryPath.ts';

export type FleetVehicleId = EntryVehicleId;
export const FLEET_IDS: FleetVehicleId[] =
  ['pickup', 'cycle', 'tractor', 'scooter', 'auto', 'truck',
  'sedan', 'lorry', 'bike']; // Drive59 w07 Digiboy fleet 9

/** Parked cap: 9 seeded/staged instances (one per type) + the player's
 *  own leftovers. Was 6 total, so seeding a full fleet would have made
 *  the first exit despawn the oldest seeded gaadi. */
export const PARKED_MAX = 13;
/** Enter reach: footprint-surface metres (main.ts footprintSurfaceDist). */
export const ENTER_REACH = 2.3;
/** Parked rolling faster than this (m/s) is not enterable yet. */
export const PARKED_ENTER_MAX_MS = 3.5;
/** Traffic faster than this (km/h, total velocity) cannot be hijacked. */
export const HIJACK_MAX_KMH = 15;

export const PLAYER_OCCUPANT = 'player';
export const npcOccupant = (uid: string) => 'npc:' + uid;

let uidSeq = 0;
/** Unique per-instance id, stable for the instance's life in a session. */
export const nextVehicleUid = (id: FleetVehicleId) =>
  id + '#' + (++uidSeq);

/** Anything that can be claimed: a parked entry, a traffic entry, or
 *  the player's current gaadi record. occupant null = empty/parked,
 *  'player' = hero driving, 'npc:<uid>' = traffic driver aboard. */
export interface Claimable { uid: string; occupant: string | null }

/** Claim the driver seat. Succeeds when empty, already yours, or —
 *  hijack only — held by an NPC driver who gets ejected. A second
 *  claim by anyone else while the player holds it always refuses:
 *  one instance, one driver, no double-enter. */
export function claimDriver(c: Claimable, who: string,
    opts: { hijack?: boolean } = {}): boolean {
  if (c.occupant === who) return true;
  if (c.occupant === null) { c.occupant = who; return true; }
  if (opts.hijack && c.occupant.startsWith('npc:')) {
    c.occupant = who; return true;
  }
  return false;
}
/** Release only your own claim (exit/bail/switch-away). */
export function releaseDriver(c: Claimable, who: string): boolean {
  if (c.occupant !== who) return false;
  c.occupant = null; return true;
}
export const isHijackable = (c: Claimable) =>
  !!c.occupant && c.occupant.startsWith('npc:');

/** Seeded parked fleet: one enterable instance of every type standing
 *  in the village from boot (was: only the staged postal cycle — a
 *  truck/scooter/auto existed only if the player spawned one with
 *  1-6). Spots are off the traffic loop (ellipse norm << 1), clear of
 *  buildings/johad/chaupal by registry geometry; main.ts still
 *  poseClear-checks each spot at boot and nudges/skips if a restored
 *  save already occupies it. A type the player already has parked
 *  (or is driving) is not re-seeded. */
export interface SeedSpot { id: FleetVehicleId; x: number; z: number; heading: number }
export const PARKED_SEED: SeedSpot[] = [
  { id: 'cycle',   x: -13.2, z: 52.6, heading: Math.PI / 2 },  // Dakghar forecourt east
  { id: 'scooter', x: -27.5, z: 54.5, heading: Math.PI / 2 },  // west of Dakghar
  { id: 'auto',    x: 9,     z: 41, heading: Math.PI / 2 },  // chaupal east, johad west edge clear
  { id: 'tractor', x: -44,   z: -26,  heading: .6 },           // field by the grass charpai
  { id: 'pickup',  x: 30,    z: 18,   heading: Math.PI },      // sarson field track
  { id: 'truck',   x: -38,   z: -44,  heading: Math.PI / 2 },  // south-west open ground
  { id: 'sedan',   x: 34,    z: 52,   heading: Math.PI / 2 },  // Drive59 w07 east open ground
  { id: 'lorry',   x: -52,   z: 18,   heading: .6 },           // Drive59 w07 west field edge
  { id: 'bike',    x: -20,   z: 50,   heading: Math.PI / 2 },  // Drive59 w07 Dakghar west
];

/** Traffic roster: the loop keeps TRAFFIC_MAX instances; replacements
 *  rotate through ALL nine types (was: respawn copied the hijacked id,
 *  and the initial four never included truck/cycle, so those types
 *  could never be hijacked from traffic). Cruise m/s per type. */
export const TRAFFIC_CRUISE: Record<FleetVehicleId, number> = {
  auto: 7, scooter: 9, tractor: 5.5, pickup: 10, truck: 8, cycle: 4.5,
  sedan: 10, lorry: 7, bike: 9, // Drive59 w07 cruise m/s
};
export const TRAFFIC_INITIAL: FleetVehicleId[] =
  ['sedan', 'bike', 'tractor', 'lorry']; // Drive59 w07 initial loop
/** Rotation order for replacements: truck/cycle first so both missing
 *  types reach the loop within two hijacks, then the initial four. */
export const TRAFFIC_ROTATION: FleetVehicleId[] =
  ['truck', 'cycle', 'auto', 'scooter', 'pickup', 'sedan', 'bike', 'lorry', 'tractor'];
export const trafficReplacement = (seq: number): FleetVehicleId =>
  TRAFFIC_ROTATION[((seq % TRAFFIC_ROTATION.length)
    + TRAFFIC_ROTATION.length) % TRAFFIC_ROTATION.length];

export interface EnterCandidate<T> {
  ref: T;
  kind: 'parked' | 'traffic';
  id: FleetVehicleId;
  /** Vehicle pose (traffic: knocked pose the player sees). */
  x: number; z: number; heading: number;
  /** Footprint-surface distance hero->vehicle, metres. */
  surfaceDist: number;
  /** Total speed: parked m/s, traffic km/h (caller converts). */
  speed: number;
  losBlocked: boolean;
  occupant: string | null;
}
export type EnterRefusal = 'too-fast' | 'rolling' | 'wall' | 'door' | 'occupied';
export interface EnterPick<T> {
  best: (EnterCandidate<T> & { side: -1 | 1 }) | null;
  /** Nearest refusal when nothing is legal (prompt/say teaching). */
  refusal: { reason: EnterRefusal; id: FleetVehicleId; kmh: number } | null;
}

const toLocal = (qx: number, qz: number, qh: number,
    wx: number, wz: number) => {
  const dx = wx - qx, dz = wz - qz;
  return { x: dx * Math.cos(qh) - dz * Math.sin(qh),
           z: dx * Math.sin(qh) + dz * Math.cos(qh) };
};

/** The one enter-legality picker. Legal = within reach, slow enough,
 *  no wall between, at a door sector (EITHER side, Drive59 — the
 *  entry path walks to the nearer doorstep and slides across on
 *  door vehicles), and claimable (empty parked, or NPC-driven
 *  traffic = hijack). Nearest legal candidate wins; a too-fast
 *  traffic gaadi never blocks entering your own parked one. */
export function pickEnterCandidate<T>(cands: EnterCandidate<T>[],
    heroX: number, heroZ: number): EnterPick<T> {
  let best: EnterPick<T>['best'] = null;
  let refusal: EnterPick<T>['refusal'] = null, refusalD = Infinity;
  const refuse = (c: EnterCandidate<T>, reason: EnterRefusal, kmh = 0) => {
    if (c.surfaceDist < refusalD) {
      refusalD = c.surfaceDist;
      refusal = { reason, id: c.id, kmh };
    }
  };
  for (const c of cands) {
    if (c.surfaceDist > ENTER_REACH) continue;
    if (c.kind === 'parked' && c.speed > PARKED_ENTER_MAX_MS) {
      refuse(c, 'rolling'); continue;
    }
    if (c.kind === 'traffic' && c.speed > HIJACK_MAX_KMH) {
      refuse(c, 'too-fast', c.speed); continue;
    }
    if (c.occupant === PLAYER_OCCUPANT) { refuse(c, 'occupied'); continue; }
    if (c.kind === 'parked' && c.occupant !== null) {
      refuse(c, 'occupied'); continue;
    }
    if (c.losBlocked) { refuse(c, 'wall'); continue; }
    const loc = toLocal(c.x, c.z, c.heading, heroX, heroZ);
    const g = entryGate(c.id, loc.x, loc.z);
    if (!g.ok) { if (g.reason !== 'too-far') refuse(c, 'door'); continue; }
    if (!best || c.surfaceDist < best.surfaceDist)
      best = { ...c, side: g.side };
  }
  return { best, refusal: best ? null : refusal };
}

/** Contextual prompt line for a legal candidate. Prompt = E (the
 *  enter binding label main.ts passes; default binding is KeyE). */
export function enterPrompt(label: string, id: FleetVehicleId,
    kind: 'parked' | 'traffic', coarse: boolean): string {
  const tap = coarse ? 'Tap ' : '';
  return kind === 'traffic'
    ? tap + label + ' — ' + id + ' hijack karo!'
    : tap + label + ' — ' + id + ' mein baitho';
}
export function refusalPrompt(r: NonNullable<EnterPick<unknown>['refusal']>,
    label: string): string {
  switch (r.reason) {
    case 'too-fast':
      return 'hijack? ' + Math.round(r.kmh)
        + ' km/h, pehle roko (raaste mein khade ho)';
    case 'rolling': return r.id + ' ludhak rahi hai, rukne do';
    case 'wall': return 'deewar beech mein hai, dusri taraf se aao';
    case 'door': return 'gaadi ke darwaze ki taraf aao, phir ' + label + ' dabao';
    case 'occupied': return r.id + ' mein koi baitha hai';
  }
}
