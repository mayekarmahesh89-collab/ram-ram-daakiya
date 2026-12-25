// roadProps.ts — knockable road/village props. Pure, three-free.
// Drive59: a 3kg plastic cone is not a wall. Drive62 lane04: neither
// are crates, grain sacks or a charpai — they were merged static
// geometry + climbable/hard colliders, so light vehicles wall-stopped
// on them and heavy ones scrubbed THROUGH the visible prop. Now all
// four kinds share one dynamic state (testLoop InstancedMesh per
// kind, collider follows the state); mass feel comes from the
// per-kind profile: take (fraction of actor speed imparted), cap,
// slide friction, tip behaviour. Cones keep their exact Drive59
// numbers via the profile + makeCone/knockCone/stepCone wrappers.
export type PropKind = 'cone' | 'crate' | 'sacks' | 'charpai'
  | 'parcels' | 'mailbags';

export interface PropState {
  id: string; kind: PropKind;
  x: number; z: number; homeX: number; homeZ: number;
  /** Base height (stacked crate .64, chaupal charpai .32, else 0)
   *  and its home value; falls to groundY when knocked off support. */
  y: number; homeY: number; vy: number;
  vx: number; vz: number;
  tip: number; tipDirX: number; tipDirZ: number;
  spin: number; yaw: number; homeYaw: number; restT: number;
  scale: number;
  /** Collider OBB in prop frame (already scaled): centre offset +
   *  half extents + height, so testLoop can sync the registry
   *  collider to the moving visual. Cones: circle r=.32 as hw=hd. */
  colDx: number; colDz: number; colHw: number; colHd: number;
  top: number;
  /** InstancedMesh slot within its kind. */
  idx: number;
  /** Collider id of the prop this one rests on (stacked crate). */
  supportId?: string;
  /** Seconds at rest displaced before a villager rights it home
   *  (seat charpais shorter: seat anchors are static, seats.ts). */
  resetT: number;
}
/** Back-compat name (Drive59 cone code/tests). */
export type ConeState = PropState;

interface PropProfile {
  /** Prop mass kg (momentum transfer vs actor mass). */
  massKg: number;
  take: number; cap: number; friction: number;
  tipRate: number; maxTip: number; tipMinSpd: number;
  spin: number; resetT: number;
  /** Drive69 lane10: restitution off a hard wall (stepProp blocker). */
  bounce: number;
}
const PROFILES: Record<PropKind, PropProfile> = {
  // 3kg plastic: flies, tips instantly, long slide (Drive59 exact).
  cone:    { massKg: 3, take: .85, cap: 12,  friction: 3.5, tipRate: 4,   maxTip: 1,
             tipMinSpd: 0,   spin: 2.2, resetT: 25, bounce: .25 },
  // Slatted wood crate ~15kg: shoved/tumbled, tips at speed, a slow
  // bulldoze slides it upright.
  crate:   { massKg: 15, take: .5,  cap: 8.5, friction: 5,   tipRate: 2.6, maxTip: 1,
             tipMinSpd: 2.2, spin: 1.6, resetT: 25, bounce: .12 },
  // Two grain sacks ~100kg: barely moves, slumps instead of tipping,
  // stops in ~1m even off a truck hit. The scrub (obstacle.ts
  // knockScrub) is where the vehicle pays.
  sacks:   { massKg: 100, take: .28, cap: 4.5, friction: 7,   tipRate: .5,  maxTip: .12,
             tipMinSpd: 3.5, spin: .5,  resetT: 25, bounce: 0 },
  // Rope charpai ~12kg but 1.9m long: slides and flips, drags.
  charpai: { massKg: 12, take: .45, cap: 7.5, friction: 4.2, tipRate: 2.2, maxTip: 1,
             tipMinSpd: 1.8, spin: 1.2, resetT: 25, bounce: .1 },
  // Drive64 lane18: dakghar parcel stack (cardboard, ~20kg, 1.28m
  // tall) was static merged geometry + vehiclePushable flag only:
  // light gaadi wall-stopped, heavy scrubbed THROUGH the visual.
  // Now dynamic like crate: scatters/tips, never a wall.
  parcels: { massKg: 20, take: .55, cap: 8,   friction: 4.5, tipRate: 2.8, maxTip: 1,
             tipMinSpd: 1.6, spin: 1.8, resetT: 25, bounce: .15 },
  // Dakghar mail bags (burlap, lighter than grain sacks): slump-roll
  // a short way, hero can shove them like sacks.
  mailbags:{ massKg: 40, take: .35, cap: 5,   friction: 6.5, tipRate: .9,  maxTip: .35,
             tipMinSpd: 2.5, spin: .7,  resetT: 25, bounce: .05 },
};

export function makeProp(kind: PropKind, id: string, x: number, z: number,
  o: Partial<PropState> = {}): PropState {
  return { id, kind, x, z, homeX: x, homeZ: z,
    y: o.homeY ?? 0, homeY: o.homeY ?? 0, vy: 0,
    vx: 0, vz: 0, tip: 0, tipDirX: 0, tipDirZ: 1, spin: 0,
    yaw: o.yaw ?? 0, homeYaw: o.yaw ?? 0, restT: 0,
    scale: o.scale ?? 1,
    colDx: o.colDx ?? 0, colDz: o.colDz ?? 0,
    colHw: o.colHw ?? .32, colHd: o.colHd ?? .32,
    top: o.top ?? .75, idx: o.idx ?? 0,
    supportId: o.supportId,
    resetT: o.resetT ?? PROFILES[kind].resetT };
}
export const makeCone = (id: string, x: number, z: number): PropState =>
  makeProp('cone', id, x, z);

/** Impulse from an actor moving (avx,avz) m/s. Optional actor centre
 *  (ax,az): off-centre hits deflect along the actor->prop normal
 *  blended with travel direction, so a bumper clip spins the prop
 *  aside instead of surfing it dead ahead. `shove` = hero on foot:
 *  the prop keeps up with him (pushing sacks like a trolley) instead
 *  of him walking through the visual. Same keep-up floor applies to
 *  any slow actor (<=3.2 m/s creep bulldoze); at speed the prop
 *  takes only its profile fraction and the actor pays scrub. */
export function knockProp(c: PropState, avx: number, avz: number,
  o: { ax?: number; az?: number; shove?: boolean;
       /** Drive68 lane10: actor mass kg. Absent = reference car
        *  (1250kg, the mass profiles were tuned against), so
        *  legacy callers keep exact numbers. */
       actorMassKg?: number } = {}): void {
  const spd = Math.hypot(avx, avz);
  if (spd < .2) return;
  const p = PROFILES[c.kind];
  let dx = avx / spd, dz = avz / spd, cross = 0, crossKnown = false;
  if (o.ax !== undefined && o.az !== undefined) {
    const nx = c.x - o.ax, nz = c.z - o.az, nd = Math.hypot(nx, nz);
    if (nd > .01) {
      cross = (nx / nd) * dz - (nz / nd) * dx;
      crossKnown = true;
      dx = dx * .35 + nx / nd * .65; dz = dz * .35 + nz / nd * .65;
      const bd = Math.hypot(dx, dz) || 1; dx /= bd; dz /= bd;
    }
  }
  // Drive68 lane10 momentum: take was actor-mass-blind — a 95kg
  // cycle+rider imparted exactly a 5200kg truck's velocity to a
  // 100kg sack stack. Scale take by the momentum share
  // M/(M+m) normalised to the 1250kg reference car (so car/truck
  // numbers barely move, light gaadi impart honestly less):
  // cycle->sacks x.53, scooter->crate x.93, truck->sacks x1.05.
  const actorM = o.actorMassKg !== undefined
    && Number.isFinite(o.actorMassKg) && o.actorMassKg > 0
    ? o.actorMassKg : 1250;
  const momentumK = Math.max(.3, Math.min(1.05,
    (actorM / (actorM + p.massKg)) / (1250 / (1250 + p.massKg))));
  let target = Math.min(spd * p.take * momentumK, p.cap);
  // Sustained contact: already sliding and actor still on it = being
  // bulldozed; match actor speed (capped) so it stays ahead of the
  // bumper instead of the vehicle overtaking through the visual.
  if (Math.hypot(c.vx, c.vz) > .8 || spd <= 3.2 || o.shove)
    target = Math.max(target, Math.min(spd * (o.shove ? .98 : 1.02), p.cap));
  // Drive68 lane10: impulse, not velocity overwrite. A prop
  // already flying faster than this hit would impart (cone
  // launched by a truck, then clipped by a creeping cycle) was
  // slowed to the second hit's target — momentum deleted.
  // Add only the deficit along the knock direction; existing
  // motion (incl. sideways) is preserved, total capped.
  const along = c.vx * dx + c.vz * dz;
  if (target > along) {
    c.vx += dx * (target - along); c.vz += dz * (target - along);
    const tot = Math.hypot(c.vx, c.vz), capTot = p.cap * 1.15;
    if (tot > capTot) { c.vx *= capTot / tot; c.vz *= capTot / tot; }
  }
  if (spd >= p.tipMinSpd) { c.tipDirX = dx; c.tipDirZ = dz; }
  // Drive80 laneG: spin magnitude follows hit offset. A dead-centre
  // hit spun a cone/crate exactly as hard as a bumper clip (cross
  // only chose the sign) — the prop pirouetted while surfing the
  // bumper. Centre hit now keeps a .15 wobble, full clip (|cross|
  // ~1) keeps the profile spin. Legacy callers with no actor
  // centre keep the exact old numbers.
  c.spin = p.spin * (spd > 3 ? 1 : .32)
    * (crossKnown ? .15 + .85 * Math.min(1, Math.abs(cross)) : 1)
    * (cross !== 0 ? Math.sign(cross)
      : (c.id.charCodeAt(c.id.length - 1) % 2 ? 1 : -1));
  c.restT = 0;
}
export const knockCone = (c: PropState, avx: number, avz: number): void =>
  knockProp(c, avx, avz);

/** Advance one prop. groundY = support height under it now
 *  (terrain / chabutra / crate below; testLoop computes it, this
 *  module stays terrain-free). Returns true when the visual/collider
 *  moved and needs syncing. */
export interface PropBlock { nx: number; nz: number; pen: number }
export function stepProp(c: PropState, dt: number,
  groundY = c.homeY,
  /** Drive69 lane10: hard-world blocker (house/tree/postbox...).
   *  A knocked cone/crate slid in a straight line through walls,
   *  trees and houses until friction stopped it (~20m for a cone
   *  at cap) — the visual ghosted through solid geometry the
   *  vehicle itself cannot enter. Caller (testLoop) supplies the
   *  deepest hard contact at (x,z,r) excluding dynamic props and
   *  yield-role furniture; this module stays registry-free.
   *  Absent = legacy free slide (unit tests, reset path). */
  block?: (x: number, z: number, r: number) => PropBlock | null,
): boolean {
  const p = PROFILES[c.kind];
  let dirty = false;
  const spd = Math.hypot(c.vx, c.vz);
  if (spd > 0) {
    // Substep the slide when a blocker is present: a cone at cap
    // 12 m/s x frame dt .05 = .6m/step tunnels a thin wall
    // between contact checks. Step <= r/2, cap 8 (48 m/s covered).
    const r = Math.min(c.colHw, c.colHd) + .1;
    const n = block && spd > .25
      ? Math.max(1, Math.min(8, Math.ceil(spd * dt / (r * .5)))) : 1;
    for (let i = 0; i < n; i++) {
      c.x += c.vx * dt / n; c.z += c.vz * dt / n;
      if (!block || Math.hypot(c.vx, c.vz) <= .25) continue;
      const hit = block(c.x, c.z, r);
      if (!hit || !(hit.pen > 0)) continue;
      const nl = Math.hypot(hit.nx, hit.nz);
      if (!(nl > 1e-6) || !Number.isFinite(hit.pen)) continue;
      const nx = hit.nx / nl, nz = hit.nz / nl;
      c.x += nx * hit.pen; c.z += nz * hit.pen;
      const vn = c.vx * nx + c.vz * nz; // <0 = into the wall
      if (vn < 0) {
        // Kill into-wall motion, restitution by kind (plastic cone
        // bounces, grain sacks thud dead); tangential slide along
        // the wall is preserved, spin halved by the scrape.
        c.vx -= (1 + p.bounce) * vn * nx;
        c.vz -= (1 + p.bounce) * vn * nz;
        c.spin *= .5;
      }
    }
    // Slide friction on the post-hit velocity (legacy-identical
    // when no wall was touched: cur === spd).
    const cur = Math.hypot(c.vx, c.vz);
    if (cur > 0) {
      // Drive80 laneG tumble dissipation: friction ignored tip, so
      // a cone on its side slid 20.7m from cap like a puck and a
      // tumbling crate 5.7m. A tipped body digs in: friction
      // scales x(1+.6*tip) at speed — cone ~14m, crate ~4.3m,
      // parcels ~1.7m (inside the roadProps.test travel pins;
      // upright bulldoze/shove at tip 0 is bit-identical). The
      // boost fades under ~5m/s: a 1m/s nudge must still topple
      // and shift the cone (props67 pin moved>.15m; ungated
      // tumble friction froze it at .1m).
      const dig = .6 * c.tip * Math.min(1, Math.max(0, (cur - 1) / 4));
      const k = Math.max(0, cur - p.friction * (1 + dig) * dt) / cur;
      c.vx *= k; c.vz *= k;
    }
    c.yaw += c.spin * dt * Math.min(1, spd / 3);
    dirty = true;
  }
  // Tip starts only at speed, but past the balance point gravity
  // finishes the flip even as the slide dies.
  if (((spd >= p.tipMinSpd && spd > 0) || c.tip > .25) && c.tip < p.maxTip) {
    c.tip = Math.min(p.maxTip, c.tip + dt * p.tipRate);
    dirty = true;
  } else if (p.maxTip >= 1 && c.tip > 0 && c.tip <= .25) {
    // Drive80 laneG: below the balance point gravity rights the
    // prop. Was: a crate clipped at 2.3m/s (tip .087) or charpai
    // at 2.0 (tip .147) froze leaning 7-12deg in mid-air until
    // the 25s reset, collider top shrunk the whole time. Rock
    // back at 1.2/s. Slump kinds (sacks/mailbags, maxTip<1) keep
    // their settled slump — bags do not spring upright.
    c.tip = Math.max(0, c.tip - dt * 1.2);
    dirty = true;
  }
  // Vertical: knocked off a stack/chabutra edge = fall; sliding onto
  // higher support (shoved up the chabutra) steps up with it.
  if (c.y > groundY + .001 || c.vy < 0) {
    c.vy -= 9.8 * dt; c.y += c.vy * dt;
    if (c.y <= groundY) { c.y = groundY; c.vy = 0; }
    dirty = true;
  } else if (c.y < groundY - .001 && spd > 0) {
    c.y = groundY; dirty = true;
  }
  if (spd === 0 && c.vy === 0 && c.y <= groundY + .001) {
    const displaced = Math.hypot(c.x - c.homeX, c.z - c.homeZ) > .05
      || c.tip > .02 || Math.abs(c.y - c.homeY) > .02;
    if (displaced) {
      c.restT += dt;
      // Lying in the road a while: a villager rights it back home
      // (also restores seat-charpai anchors / the crate stack).
      if (c.restT > c.resetT) {
        c.x = c.homeX; c.z = c.homeZ; c.y = c.homeY; c.vy = 0;
        c.tip = 0; c.yaw = c.homeYaw; c.restT = 0; dirty = true;
      }
    } else c.restT = 0;
  }
  return dirty;
}
export const stepCone = (c: PropState, dt: number): void => {
  stepProp(c, dt);
};

/** Slalom cone authoring, single source (was an inline formula in
 *  testLoop buildWorld, invisible to any placement audit).
 *  Pairs sit 3.2m apart across the lane centreline, pair pitch
 *  14m: intentional slalom geometry. That VIOLATES density.ts
 *  roadProp MIN_GAP 6m by design — cones are knockable dressing
 *  on the carriageway, not congestion — so densityWiring audits
 *  and reports them, it does not gate/drop them. loopB = LOOP.b
 *  (south straight centreline z); passed in so sim/ does not
 *  import world/. */
export const CONE_R = .32;
export const coneSpots = (loopB: number): { id: string; x: number; z: number }[] =>
  Array.from({ length: 8 }, (_, i) => ({
    id: `cone-${i}`, x: (i % 2 ? 1.9 : -1.9) + (i - 3.5) * 7, z: -loopB }));
