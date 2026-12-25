// Drive59 w03 DRIVE EVERY CAR: N/N enumeration — every vehicle type,
// parked AND traffic, enterable from either side + nose, prompt=E,
// occupant claim exclusive/transferable, drivable in the real sim,
// exitable both sides and re-enterable. Plus seed/roster coverage
// (all nine types exist parked; traffic rotation reaches truck/cycle)
// and main.ts wiring guards (picker shared by E/prompt/seat/horse).
// Run: node --experimental-strip-types src/world/fleet.test.ts
export {};
let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
// @ts-ignore node builtin in test
const { dirname, join } = await import('node:path');
// @ts-ignore node builtin in test
const { fileURLToPath } = await import('node:url');
const here = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(join(here, '..', 'main.ts'), 'utf8');

import { FLEET_IDS, PARKED_SEED, PARKED_MAX, TRAFFIC_INITIAL,
  TRAFFIC_ROTATION, TRAFFIC_CRUISE, trafficReplacement,
  pickEnterCandidate, enterPrompt, refusalPrompt, claimDriver,
  releaseDriver, nextVehicleUid, npcOccupant, PLAYER_OCCUPANT,
  type EnterCandidate } from './fleet.ts';
import { ENTRY, doorstep, buildEntry } from './entryPath.ts';
import { Vehicle } from '../sim/vehicles.ts';
import { roadDist } from './height.ts';
import { BUILDINGS, HAVELI } from './buildings.ts';

// Footprint surface distance, same law as main.ts (dense circles).
const FOOT: Record<string, { half: number; r: number }> = {
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 }, bike: { half: .60, r: .36 },
  bus: { half: 3.6, r: 1.25 }, ptruck: { half: 2.7, r: 1.22 }, thar: { half: 1.2, r: .95 }, rpickup: { half: 1.5, r: 1.0 },
  willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 } }; // Drive95 fleet GLB lengths
const surf = (hx: number, hz: number, id: string) => {
  const f = FOOT[id]; let best = Infinity;
  for (let o = -f.half; o <= f.half + 1e-9; o += .18)
    best = Math.min(best, Math.hypot(hx, hz - o) - f.r);
  return best;
};

// ---- N/N: 6 types x {parked, traffic} x 4 approaches ----
let combos = 0;
for (const id of FLEET_IDS) {
  for (const kind of ['parked', 'traffic'] as const) {
    const uid = nextVehicleUid(id);
    const inst = { uid, occupant: kind === 'traffic'
      ? npcOccupant(uid) : null as string | null };
    const approaches: [string, number, number][] = [
      ['driver-side', doorstep(id, -1).x, doorstep(id, -1).z],
      ['passenger-side', doorstep(id, 1).x, doorstep(id, 1).z],
      ['nose', 0, FOOT[id].half + FOOT[id].r + .5],
      ['tail-cab-side', doorstep(id, -1).x, ENTRY[id].doorZ - 1.4],
    ];
    for (const [name, hx, hz] of approaches) {
      combos++;
      const cand: EnterCandidate<typeof inst> = {
        ref: inst, kind, id, x: 0, z: 0, heading: 0,
        surfaceDist: surf(hx, hz, id),
        speed: kind === 'traffic' ? 8 : 0, // hijackable crawl / parked
        losBlocked: false, occupant: inst.occupant };
      const pick = pickEnterCandidate([cand], hx, hz);
      ok(!!pick.best && pick.best.ref === inst,
        `${id} ${kind} enterable from ${name} (d=${cand.surfaceDist.toFixed(2)})`);
      const prompt = enterPrompt('E', id, kind, false);
      ok(prompt.startsWith('E — ') && prompt.length > 12, // display label, not id (Drive79 fleet names)
        `${id} ${kind} prompt=E: ${prompt}`);
      ok(enterPrompt('E', id, kind, true).startsWith('Tap E — '),
        `${id} ${kind} touch prompt=Tap E`);
      // entry path from that approach ends seated at the driver seat
      const path = buildEntry(id, kind === 'traffic' ? 'hijack' : 'in',
        hx, hz, 0);
      const end = path.sample(1);
      ok(end.seatedW === 1 && Math.abs(end.x - ENTRY[id].seat[0]) < 1e-9,
        `${id} ${kind} ${name} path ends in driver seat`);
      ok(path.dur >= .849999 && path.dur <= 1.350001,
        `${id} ${kind} ${name} dur in band ${path.dur.toFixed(2)}`);
    }
    // occupant claim: parked empty->player; traffic npc->player hijack;
    // second claim by another driver refused; release; re-claim.
    ok(claimDriver(inst, PLAYER_OCCUPANT, { hijack: kind === 'traffic' }),
      `${id} ${kind} claim transfers to player`);
    ok(!claimDriver(inst, 'npc:other', { hijack: true }),
      `${id} ${kind} double-claim refused while player drives`);
    ok(claimDriver(inst, PLAYER_OCCUPANT),
      `${id} ${kind} re-claim by owner idempotent`);
    ok(releaseDriver(inst, PLAYER_OCCUPANT) && inst.occupant === null,
      `${id} ${kind} exit releases claim (parked, re-enterable)`);
    ok(!releaseDriver(inst, PLAYER_OCCUPANT),
      `${id} ${kind} double-release refused`);
    // drivable in the real sim: throttle moves it, steer turns it
    const v = new Vehicle(id);
    for (let i = 0; i < 60 * 4; i++) {
      if (id === 'cycle' && i % 30 === 0) v.tap(i / 60);
      v.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
    }
    ok(Math.abs(v.speed) > 1.5,
      `${id} drivable: ${(v.speed * 3.6).toFixed(1)} km/h after 4s W`);
    const h0 = v.heading;
    for (let i = 0; i < 60 * 2; i++) {
      if (id === 'cycle' && i % 30 === 0) v.tap(4 + i / 60);
      v.step(1 / 60, { throttle: 1, steer: 1, brake: false, handbrake: false });
    }
    ok(Math.abs(v.heading - h0) > .15,
      `${id} steerable: heading Δ${Math.abs(v.heading - h0).toFixed(2)} rad`);
    // exitable both sides, lands at that side's doorstep
    for (const side of [-1, 1] as const) {
      const out = buildEntry(id, 'out', 0, 0, 0, side);
      const land = out.sample(1);
      ok(Math.sign(land.x) === side && land.seatedW === 0,
        `${id} exit side ${side} lands outside, unseated`);
      ok(out.dur >= .849999 && out.dur <= 1.350001, `${id} exit dur band`);
    }
  }
}
ok(combos === FLEET_IDS.length * 8, `N/N combos enumerated: ${combos}/${FLEET_IDS.length * 8}`);

// ---- refusals stay honest (speed / wall / occupied / far tail) ----
{
  const mk = (over: Partial<EnterCandidate<string>>): EnterCandidate<string> => ({
    ref: 'x', kind: 'traffic', id: 'pickup', x: 0, z: 0, heading: 0,
    surfaceDist: .5, speed: 8, losBlocked: false,
    occupant: 'npc:x', ...over });
  const d = doorstep('pickup', -1);
  ok(pickEnterCandidate([mk({ speed: 40 })], d.x, d.z).refusal?.reason
    === 'too-fast', 'fast traffic refused too-fast');
  ok(pickEnterCandidate([mk({ kind: 'parked', speed: 9, occupant: null })],
    d.x, d.z).refusal?.reason === 'rolling', 'rolling parked refused');
  ok(pickEnterCandidate([mk({ losBlocked: true })], d.x, d.z)
    .refusal?.reason === 'wall', 'through-wall refused');
  ok(pickEnterCandidate([mk({ kind: 'parked', occupant: 'player', speed: 0 })],
    d.x, d.z).refusal?.reason === 'occupied', 'player-claimed refused');
  // nearest legal wins; fast traffic never blocks own parked gaadi
  const parkedCand = mk({ ref: 'mine', kind: 'parked', occupant: null,
    surfaceDist: 1.2, speed: 0 });
  const fastCand = mk({ ref: 'fast', surfaceDist: .4, speed: 50 });
  ok(pickEnterCandidate([fastCand, parkedCand], d.x, d.z).best?.ref
    === 'mine', 'legal parked beats nearer fast traffic');
  ok(refusalPrompt({ reason: 'too-fast', id: 'auto', kmh: 33 }, 'E')
    .includes('33 km/h'), 'refusal prompt teaches speed');
}

// ---- seed fleet + traffic roster coverage ----
ok(PARKED_SEED.length === FLEET_IDS.length
  && FLEET_IDS.every(id => PARKED_SEED.some(s => s.id === id)),
  'seeded parked fleet covers all types (Drive79 fleet)');
ok(PARKED_MAX >= PARKED_SEED.length + 4,
  `parked cap ${PARKED_MAX} leaves room for player leftovers`);
for (const s of PARKED_SEED) {
  ok(roadDist(s.x, s.z) > 6,
    `seed ${s.id} off traffic loop (roadDist ${roadDist(s.x, s.z).toFixed(1)}m)`);
  for (const b of [...BUILDINGS, HAVELI]) {
    const dx = Math.abs(s.x - b.x), dz = Math.abs(s.z - b.z);
    ok(dx > b.hw + 1.2 || dz > b.hd + 1.2,
      `seed ${s.id} clear of ${b.id}`);
  }
  ok(Math.hypot(s.x - 20, s.z - 40) > 10, `seed ${s.id} clear of johad`);
}
ok(TRAFFIC_INITIAL.length === 4, 'traffic loop keeps 4 instances');
ok(FLEET_IDS.every(id => TRAFFIC_ROTATION.includes(id)),
  'traffic replacement rotation covers all types');
ok([0, 1].map(trafficReplacement).join() === 'truck,cycle',
  'truck+cycle reach traffic within two hijacks');
ok(FLEET_IDS.every(id => TRAFFIC_CRUISE[id] > 0 && TRAFFIC_CRUISE[id] <= 10),
  'every type has a village cruise speed');

// ---- main.ts wiring guards ----
for (const [name, needle] of [
  ['picker shared by tryEnter/prompt/seat/horse', 'pickEnter()'],
  ['seeded fleet spawns at boot', 'for (const spot of PARKED_SEED)'],
  ['traffic rotation on hijack respawn', 'trafficReplacement(trafficSeq++)'],
  ['hijack claim transfer', 'claimDriver(t, PLAYER_OCCUPANT, { hijack: true })'],
  ['parked claim on enter', 'claimDriver(p, PLAYER_OCCUPANT)'],
  ['prompt=E via fleet', 'enterPrompt(enterLbl()'],
  ['exit either side', 'const sides: (-1 | 1)[] = [-1, 1];'],
  ['fleet __state probe', 'fleet: { playerUid,'],
] as const)
  ok(mainSrc.includes(needle), `main.ts wiring: ${name}`);
ok((mainSrc.match(/pickEnter\(\)/g) ?? []).length >= 4,
  'pickEnter used by tryEnter + prompt + trySeat + tryHorse');

console.log(`fleet.test: ${n}/${n} PASS (${combos} enter combos)`);
