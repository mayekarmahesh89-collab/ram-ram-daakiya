// B42 (Drive28 L7 Task 1) — entity & reaction core. Pure, three-free,
// deterministic (no Math.random): the integrator owns meshes, colliders,
// audio, dialogue and Shor/Izzat totals; this module owns reaction math.
// Person numbers reproduce main.ts stepPeople/stepNpcVehicles/tryShove/
// honk/proximity-dodge bit-for-bit (see entities.test.ts). Animal/prop
// profile numbers are provisional data for L7 Tasks 2/6 to tune — adding
// a profile or entity is data only, no new code path.
// DEVIATION (flagged for integrator): main.ts/collision.ts compute
// closing = -(v·n) with n pointing vehicle->person, so traffic/hero knock
// only fires while separating. Here closing = v·n (toward the entity);
// every magnitude/threshold is unchanged, the sign is corrected.

export type NpcState = 'idle' | 'dodge' | 'stagger' | 'flee' | 'scold';
export type EntityKind = 'person' | 'animal' | 'prop';
export type MaterialKind = 'flesh' | 'mud' | 'brick' | 'fence' | 'hay'
  | 'charpai' | 'wood' | 'metal' | 'straw' | 'clay';
export type ProfileId = 'person' | 'animal-immovable' | 'animal-scatter'
  | 'prop-soft' | 'prop-hard' | 'prop-pushable' | (string & {});
/** Collider is consumed, never re-derived (L3 owns the registry): a ref
 *  into it, or explicitly soft/pass-through with a reason. */
export type ColliderRef =
  | { shape: 'circle'; r: number; registryId?: string }
  | { shape: 'box'; hw: number; hd: number; rot: number; registryId?: string }
  | { shape: 'soft'; reason: string };

export interface ReactionProfile {
  id: ProfileId; kind: EntityKind; massKg: number; movable: boolean;
  knockVelScale: number; knockNormal: number; knockCap: number;
  hitCd: number; staggerBase: number; staggerPerSpeed: number;
  staggerCap: number; scoldT: number; // 0 = no scold phase
  shorBase: number; shorPerSpeedCap: number; izzat: number;
  trafficShor: number; shoveShor: number; shoveIzzat: number;
  vehicleLossCap: number; // player vehicle dv fraction cap (mass ratio)
  vehicleStop: number;    // 0..1 of closing speed cancelled (immovable/hard)
  fleeSpeed: number;      // scatter profiles; 0 = knock instead
  witness: 'none' | 'look' | 'gasp' | 'scold';
  anim: Partial<Record<NpcState, string>>;
}
const P = (p: Partial<ReactionProfile> & Pick<ReactionProfile, 'id' | 'kind' | 'massKg'>): ReactionProfile => ({
  movable: true, knockVelScale: .55, knockNormal: 1.6, knockCap: 8, hitCd: 1.2,
  staggerBase: .8, staggerPerSpeed: .06, staggerCap: 2, scoldT: 2.5,
  shorBase: 8, shorPerSpeedCap: 17, izzat: -3, trafficShor: 8,
  shoveShor: 12, shoveIzzat: -2, vehicleLossCap: .25, vehicleStop: 0,
  fleeSpeed: 0, witness: 'gasp', anim: {}, ...p,
});
export const PROFILES: Record<string, ReactionProfile> = {
  // Exact current NPC semantics. massKg 75 = stepPeople mass ratio.
  person: P({ id: 'person', kind: 'person', massKg: 75,
    anim: { idle: 'Idle_Loop', dodge: 'Idle_Loop', stagger: 'Idle_Loop', flee: 'Walk_Loop', scold: 'Idle_Talking_Loop' } }),
  // Buffalo: never knocked, never scolds; vehicle loses its closing speed.
  'animal-immovable': P({ id: 'animal-immovable', kind: 'animal', massKg: 600,
    movable: false, scoldT: 0, shorBase: 10, shorPerSpeedCap: 0, izzat: -2,
    trafficShor: 4, shoveShor: 6, shoveIzzat: -1, vehicleStop: 1, witness: 'look' }),
  // Goats/dogs/hens: bolt away instead of staggering; light consequence.
  'animal-scatter': P({ id: 'animal-scatter', kind: 'animal', massKg: 25,
    scoldT: 0, shorBase: 5, shorPerSpeedCap: 5, izzat: -1, trafficShor: 3,
    shoveShor: 4, shoveIzzat: 0, fleeSpeed: 3.6, witness: 'look' }),
  'prop-soft': P({ id: 'prop-soft', kind: 'prop', massKg: 40, scoldT: 0,
    shorBase: 2, shorPerSpeedCap: 3, izzat: 0, trafficShor: 1, shoveShor: 1,
    shoveIzzat: 0, vehicleLossCap: .1, witness: 'look' }),
  'prop-hard': P({ id: 'prop-hard', kind: 'prop', massKg: 900, movable: false,
    scoldT: 0, shorBase: 3, shorPerSpeedCap: 5, izzat: 0, trafficShor: 1,
    shoveShor: 0, shoveIzzat: 0, vehicleStop: 1, witness: 'look' }),
  'prop-pushable': P({ id: 'prop-pushable', kind: 'prop', massKg: 30, scoldT: 0,
    shorBase: 3, shorPerSpeedCap: 4, izzat: 0, trafficShor: 1, shoveShor: 2,
    shoveIzzat: 0, witness: 'look' }),
};
/** Material response as data (whole-plan §6): what a hit does to the thing
 *  and to the vehicle's speed. speedKeep applies to the closing component. */
export interface MaterialResponse { action: 'stagger' | 'dent' | 'stop' | 'break'
  | 'absorb' | 'flip' | 'slide' | 'shatter'; speedKeep: number;
  breakSpeed: number; debris: 'none' | 'dust' | 'straw' | 'splinters' | 'shards';
  sound: string }
export const MATERIALS: Record<MaterialKind, MaterialResponse> = {
  flesh:   { action: 'stagger', speedKeep: 1,   breakSpeed: Infinity, debris: 'dust',      sound: 'shove' },
  mud:     { action: 'dent',    speedKeep: .55, breakSpeed: Infinity, debris: 'dust',      sound: 'thud-soft' },
  brick:   { action: 'stop',    speedKeep: 0,   breakSpeed: Infinity, debris: 'dust',      sound: 'crash' },
  fence:   { action: 'break',   speedKeep: .8,  breakSpeed: 2.5,      debris: 'splinters', sound: 'wood-break' },
  hay:     { action: 'absorb',  speedKeep: .45, breakSpeed: Infinity, debris: 'straw',     sound: 'thud-soft' },
  charpai: { action: 'flip',    speedKeep: .75, breakSpeed: 6,        debris: 'dust',      sound: 'wood-clatter' },
  wood:    { action: 'break',   speedKeep: .7,  breakSpeed: 4,        debris: 'splinters', sound: 'wood-break' },
  metal:   { action: 'dent',    speedKeep: .35, breakSpeed: Infinity, debris: 'none',      sound: 'metal-clang' },
  straw:   { action: 'absorb',  speedKeep: .8,  breakSpeed: 1.5,      debris: 'straw',     sound: 'rustle' },
  clay:    { action: 'shatter', speedKeep: .9,  breakSpeed: 1.2,      debris: 'shards',    sound: 'pot-break' },
};

export interface EntityDef { id: string; kind: EntityKind; profile: ProfileId;
  material: MaterialKind; collider: ColliderRef; x: number; z: number;
  name?: string; pinned?: boolean; canWalk?: boolean; // Dadi pin / walk-clip law
  shorScale?: number; izzatScale?: number }
export interface Entity extends EntityDef { vx: number; vz: number;
  state: NpcState; t: number; hitCd: number; vehCd: number;
  lookUntil: number; greetUntil: number; waveCd: number; broken: boolean }
export type Stimulus =
  | { type: 'player-vehicle'; vx: number; vz: number; nx: number; nz: number;
      vehicleMass: number; talking?: boolean }
  | { type: 'traffic-vehicle'; vx: number; vz: number; nx: number; nz: number;
      talking?: boolean }
  | { type: 'hero-vehicle'; vx: number; vz: number; nx: number; nz: number }
  | { type: 'shove'; heading: number; fromX: number; fromZ: number }
  | { type: 'horn'; fromX: number; fromZ: number; onFoot: boolean; speed: number }
  | { type: 'approach'; fromX: number; fromZ: number; onFoot: boolean;
      speed: number; talking?: boolean };
export type ReactionEvent =
  | { type: 'sound'; id: string } | { type: 'close-dialogue'; id: string }
  | { type: 'material'; id: string; action: MaterialResponse['action'];
      debris: MaterialResponse['debris'] }
  | { type: 'witness'; id: string; witnessOf: string;
      reaction: 'look' | 'gasp' | 'scold' }
  | { type: 'say'; id: string; key: 'knocked' | 'shoved' | 'already-upset'
      | 'no-one-in-reach' | 'hero-knocked' };
export interface Outcome { applied: boolean; reason?: string; id: string;
  state: NpcState; stateT: number; vx: number; vz: number;
  shor: number; izzat: number; vehicleDvx: number; vehicleDvz: number;
  carryVx?: number; carryVz?: number; events: ReactionEvent[] }

const capVec = (x: number, z: number, cap: number): [number, number] => {
  const s = Math.hypot(x, z); return s > cap ? [x * cap / s, z * cap / s] : [x, z];
};
export class EntityRegistry {
  private profiles = new Map(Object.entries(PROFILES));
  private entities = new Map<string, Entity>();
  private honkCd = 0; private shoveCd = 0; now = 0;
  private losBlocked: (x0: number, z0: number, x1: number, z1: number) => boolean;
  constructor(losBlocked: EntityRegistry['losBlocked'] = () => false) {
    this.losBlocked = losBlocked;
  }
  init(defs: EntityDef[] = []): this { defs.forEach(d => this.register(d)); return this; }
  dispose(): void { this.entities.clear(); this.honkCd = this.shoveCd = this.now = 0; }
  registerProfile(p: ReactionProfile): void { this.profiles.set(p.id, p); }
  profile(id: ProfileId): ReactionProfile {
    const p = this.profiles.get(id); if (!p) throw new Error(`unknown profile ${id}`); return p;
  }
  register(d: EntityDef): Entity {
    if (this.entities.has(d.id)) throw new Error(`duplicate entity ${d.id}`);
    this.profile(d.profile);
    const e: Entity = { ...d, vx: 0, vz: 0, state: 'idle', t: 0, hitCd: 0,
      vehCd: 0, lookUntil: 0, greetUntil: 0, waveCd: -Infinity, broken: false };
    this.entities.set(d.id, e); return e;
  }
  get(id: string): Entity | undefined { return this.entities.get(id); }
  list(): Entity[] { return [...this.entities.values()]; }
  remove(id: string): boolean { return this.entities.delete(id); }
  /** Fixed-step tick: cooldowns + stagger→scold→idle, exactly as main.ts. */
  step(dt: number): void {
    this.now += dt;
    if (this.honkCd > 0) this.honkCd -= dt;
    if (this.shoveCd > 0) this.shoveCd -= dt;
    for (const e of this.entities.values()) {
      if (e.vehCd > 0) e.vehCd -= dt; // stepNpcVehicles ticks only when >0
      e.hitCd -= dt;                   // stepPeople decrements unconditionally
      if (e.t > 0) { e.t -= dt;
        if (e.t <= 0) { const p = this.profile(e.profile);
          if (e.state === 'stagger' && p.scoldT > 0) { e.state = 'scold'; e.t = p.scoldT; }
          else e.state = 'idle'; } }
    }
  }
  private out(e: Entity, applied: boolean, extra: Partial<Outcome> = {}): Outcome {
    return { applied, id: e.id, state: e.state, stateT: e.t, vx: e.vx, vz: e.vz,
      shor: 0, izzat: 0, vehicleDvx: 0, vehicleDvz: 0, events: [], ...extra };
  }
  private witnesses(target: Entity): ReactionEvent[] {
    const ev: ReactionEvent[] = [];
    for (const w of this.entities.values()) {
      if (w.id === target.id || w.kind !== 'person') continue;
      const d = Math.hypot(w.x - target.x, w.z - target.z);
      if (d > 12 || this.losBlocked(w.x, w.z, target.x, target.z)) continue;
      const r = this.profile(w.profile).witness;
      if (r === 'none') continue;
      w.lookUntil = this.now + 2.2;
      ev.push({ type: 'witness', id: w.id, witnessOf: target.id,
        reaction: d <= 6 && r === 'gasp' ? 'gasp' : 'look' });
    }
    return ev;
  }
  private knock(e: Entity, p: ReactionProfile, vx: number, vz: number,
      nx: number, nz: number, speedForStagger: number): void {
    if (!p.movable) return;
    if (p.fleeSpeed > 0) { const d = Math.hypot(nx, nz) || 1;
      e.vx = nx / d * p.fleeSpeed; e.vz = nz / d * p.fleeSpeed;
      e.state = 'flee'; e.t = Math.min(p.staggerCap, p.staggerBase + speedForStagger * p.staggerPerSpeed);
      return; }
    [e.vx, e.vz] = capVec(vx * p.knockVelScale + nx * p.knockNormal,
      vz * p.knockVelScale + nz * p.knockNormal, p.knockCap);
    e.state = 'stagger';
    e.t = Math.min(p.staggerCap, p.staggerBase + speedForStagger * p.staggerPerSpeed);
  }
  react(id: string, s: Stimulus): Outcome {
    const e = this.entities.get(id);
    if (!e) throw new Error(`unknown entity ${id}`);
    const p = this.profile(e.profile), mat = MATERIALS[e.material];
    const shorW = e.shorScale ?? 1, izzatW = e.izzatScale ?? 1;
    switch (s.type) {
      case 'player-vehicle': { // stepPeople: no closing gate, spd<.4 gated by caller
        const spd = Math.hypot(s.vx, s.vz);
        if (spd < .4 || e.hitCd > 0 || s.talking) return this.out(e, false, { reason: 'gated' });
        e.hitCd = p.hitCd; this.knock(e, p, s.vx, s.vz, s.nx, s.nz, spd);
        const k = Math.min(p.vehicleLossCap, p.massKg / (s.vehicleMass + p.massKg));
        const closing = s.vx * s.nx + s.vz * s.nz;
        const stop = p.vehicleStop > 0 ? closing * p.vehicleStop : 0;
        if (spd >= mat.breakSpeed && mat.action !== 'stagger') e.broken = true;
        return this.out(e, true, {
          shor: (p.shorBase + Math.min(p.shorPerSpeedCap, spd)) * shorW,
          izzat: p.izzat * izzatW,
          vehicleDvx: -s.vx * k - s.nx * stop, vehicleDvz: -s.vz * k - s.nz * stop,
          events: [{ type: 'sound', id: mat.sound },
            { type: 'material', id: e.id, action: mat.action, debris: mat.debris },
            ...(e.kind === 'person' ? [{ type: 'say', id: e.id, key: 'knocked' } as ReactionEvent] : []),
            ...this.witnesses(e)] });
      }
      case 'traffic-vehicle': { // stepNpcVehicles + personVehicleKnock
        const closing = s.vx * s.nx + s.vz * s.nz;
        if (closing <= 1.2) { const qs = Math.hypot(s.vx, s.vz);
          const carry = qs > .1 && e.vx * s.vx + e.vz * s.vz < qs * qs * .6;
          return this.out(e, false, { reason: 'slow-bumper',
            ...(carry ? { carryVx: s.vx * .6, carryVz: s.vz * .6 } : {}) }); }
        if (e.vehCd > 0) return this.out(e, false, { reason: 'cooldown' });
        e.vehCd = p.hitCd; this.knock(e, p, s.vx, s.vz, s.nx, s.nz, closing);
        return this.out(e, true, { shor: p.trafficShor * shorW, izzat: 0,
          events: [...(s.talking ? [{ type: 'close-dialogue', id: e.id } as ReactionEvent] : []),
            { type: 'sound', id: mat.sound }, ...this.witnesses(e)] });
      }
      case 'hero-vehicle': { // pushHeroOutOfVehicles knock branch
        const toward = s.vx * s.nx + s.vz * s.nz;
        if (toward <= 1.2) { const qs = Math.hypot(s.vx, s.vz);
          const carry = qs > .1 && e.vx * s.vx + e.vz * s.vz < qs * qs * .6;
          return this.out(e, false, { reason: 'slow-bumper',
            ...(carry ? { carryVx: s.vx * .6, carryVz: s.vz * .6 } : {}) }); }
        if (e.hitCd > 0) return this.out(e, false, { reason: 'cooldown' });
        e.hitCd = .8;
        const [kx, kz] = capVec(s.vx * .7 + s.nx * 1.4, s.vz * .7 + s.nz * 1.4, 7);
        e.vx += kx; e.vz += kz;
        return this.out(e, true, { shor: 6,
          events: [{ type: 'sound', id: 'shove' }, { type: 'say', id: e.id, key: 'hero-knocked' }] });
      }
      case 'shove': { // tryShove: range/facing/anti-farm; caller picks nearest
        const dx = e.x - s.fromX, dz = e.z - s.fromZ, d = Math.hypot(dx, dz);
        const facing = d < .01 || (dx * Math.sin(s.heading) + dz * Math.cos(s.heading)) / d > .2;
        if (this.shoveCd > 0) return this.out(e, false, { reason: 'cooldown' });
        this.shoveCd = .45;
        if (d >= 2.6 || !facing) return this.out(e, false, { reason: 'out-of-reach',
          events: [{ type: 'say', id: e.id, key: 'no-one-in-reach' }] });
        if (e.state !== 'idle') return this.out(e, false, { reason: 'not-idle',
          events: [{ type: 'say', id: e.id, key: 'already-upset' }] });
        if (p.movable) { e.vx = Math.sin(s.heading) * 3.4; e.vz = Math.cos(s.heading) * 3.4;
          e.state = 'stagger'; e.t = 1.1; }
        return this.out(e, true, { shor: p.shoveShor * shorW, izzat: p.shoveIzzat * izzatW,
          events: [{ type: 'sound', id: 'shove' }, { type: 'say', id: e.id, key: 'shoved' },
            ...this.witnesses(e)] });
      }
      case 'horn': { // honk(): per-entity slice; use hornAll for the cd gate
        const dx = e.x - s.fromX, dz = e.z - s.fromZ, d = Math.hypot(dx, dz);
        if (d > 20 || e.state === 'flee') return this.out(e, false, { reason: 'out-of-earshot' });
        e.lookUntil = this.now + 2.2;
        if (e.state === 'idle' && d < 6.5 && !s.onFoot && Math.abs(s.speed) > 2 && p.movable) {
          if (p.fleeSpeed > 0) { e.vx = dx / (d || 1) * p.fleeSpeed;
            e.vz = dz / (d || 1) * p.fleeSpeed; e.state = 'flee'; e.t = .7; }
          else { e.vx += dx / (d || 1) * 1.6; e.vz += dz / (d || 1) * 1.6;
            e.state = 'dodge'; e.t = .7; }
        } else if (e.state === 'idle' && d >= 3.5 && this.now > e.waveCd) {
          e.greetUntil = this.now + 1.8; e.waveCd = this.now + 9;
        }
        return this.out(e, true);
      }
      case 'approach': { // proximity dodge; pinned (Dadi) exempt, as today
        const dx = e.x - s.fromX, dz = e.z - s.fromZ, d = Math.hypot(dx, dz);
        if (e.pinned || e.state !== 'idle' || s.talking || s.onFoot
          || d >= 6 || Math.abs(s.speed) <= 3.5 || d <= .01)
          return this.out(e, false, { reason: 'gated' });
        const dv = e.canWalk ? 2.6 : 1.5;
        e.state = 'dodge'; e.t = .8; e.vx = dx / d * dv; e.vz = dz / d * dv;
        return this.out(e, true);
      }
    }
  }
  /** honk() whole-cast slice with its 1.2 s anti-spam gate. */
  hornAll(fromX: number, fromZ: number, onFoot: boolean, speed: number): Outcome[] {
    if (this.honkCd > 0) return [];
    this.honkCd = 1.2;
    return this.list().map(e => this.react(e.id,
      { type: 'horn', fromX, fromZ, onFoot, speed }));
  }
  animFor(id: string): string {
    const e = this.entities.get(id); if (!e) throw new Error(`unknown entity ${id}`);
    return this.profile(e.profile).anim[e.state] ?? 'Idle_Loop';
  }
}
