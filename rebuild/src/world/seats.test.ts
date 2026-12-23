// Drive28 B45 trace: seat registry / Dadi migration / player sit.
// Run: node --experimental-strip-types src/world/seats.test.ts
declare const process: any;
import { SeatRegistry, PlayerSit, SeatedNpc, seedSeats, dadiPose,
  playerSitPose, shouldStand, PassengerRegistry, syncSeatSupport,
  seatSupportLost, DADI_ID, PLAYER_ID } from './seats.ts';
import { makeProp, knockProp, stepProp } from '../sim/roadProps.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// Registry seeded from shipped geometry: 1 Dadi + 3 charpais x2 + 3 chaupal.
const reg = new SeatRegistry();
chk('seed count', reg.seats.length === 13, String(reg.seats.length));
chk('moodha seats on chabutra surface .74 foot .32',
  reg.seats.filter(s => s.type === 'moodha').length === 3 &&
  reg.seats.filter(s => s.type === 'moodha')
    .every(s => near(s.surfaceH, .74) && near(s.footH, 0.32)));
chk('dadi seat reserved+occupied',
  reg.byId('dadi-charpai')?.occupant === DADI_ID &&
  reg.byId('dadi-charpai')?.reservedFor === DADI_ID);
chk('player cannot claim dadi seat',
  !reg.claim(reg.byId('dadi-charpai')!, PLAYER_ID));
chk('charpai surfaces: chabutra .849 / grass .529',
  reg.seats.filter(s => s.type === 'charpai' && s.id !== 'dadi-charpai')
    .every(s => near(s.surfaceH, .849) || near(s.surfaceH, .529)));
// Drive32 v06: no r=1.05 circle (invisible wall); seats name their
// collider-registry entity instead (climbable OBBs in testLoop).
chk('seat entity ids match testLoop place()',
  reg.byId('dadi-charpai')?.entity === 'seat:dadi' &&
  reg.seats.filter(x => x.entity === 'seat:chaupal-west').length === 2 &&
  reg.seats.filter(x => x.entity === 'seat:chaupal-east').length === 2 &&
  reg.seats.filter(x => x.entity === 'chaupal').length === 3);
chk('chaupal centre feet on steps (.16), sides on ground',
  reg.byId('chaupal-step--2')?.footH === .16 &&
  reg.byId('chaupal-step--6')?.footH === 0 &&
  reg.byId('chaupal-step-2')?.footH === 0);
{ // East chaupal charpai faces road/centre, not the haveli wall.
  const east = reg.seats.filter(x => x.entity === 'seat:chaupal-east');
  const west = reg.seats.filter(x => x.entity === 'seat:chaupal-west');
  chk('chaupal charpais face centre/phirni',
    east.every(x => Math.cos(x.facing) > .9) &&
    west.every(x => Math.sin(x.facing) > .9),
    `eastFacing=${east[0]?.facing.toFixed(2)} westFacing=${west[0]?.facing.toFixed(2)}`);
  // Feet (anchor + .45 fwd) stay on the chabutra top (x -7.2..3.2,
  // z 43.0..46.4) for every chaupal charpai slot.
  chk('chaupal charpai feet on chabutra',
    [...east, ...west].every(x => {
      const fx = x.x + Math.sin(x.facing) * .45;
      const fz = x.z + Math.cos(x.facing) * .45;
      return fx > -7.2 && fx < 3.2 && fz > 43 && fz < 46.4;
    }));
}
chk('registerSeat refuses duplicate id',
  !reg.registerSeat({ ...reg.byId('chaupal-step-2')! }) &&
  reg.seats.length === 13);

// Dadi migration is bit-identical to the old magic pin.
const dp = dadiPose();
chk('dadi pose = old pin (+.16y, -.42z, yaw PI)',
  dp.x === -11 && near(dp.z, 53.58) && dp.yOff === .16 && dp.yaw === Math.PI);
chk('dadi butt contact: pelvis .475+.16-.11 = rope .529',
  near(.475 + dp.yOff - .11, .525, .01));

// Player sit pose: butt on surface, feet planted, IK reach respected.
for (const s of seedSeats().filter(s => !s.reservedFor)) {
  const p = playerSitPose(s, 0);
  const pelvisY = p.y + .886;
  chk(`butt contact ${s.id}`, near(pelvisY - .09, s.surfaceH));
  const hip = [p.x, pelvisY, p.z];
  for (const f of [p.footL, p.footR]) {
    const d = Math.hypot(f[0] - hip[0], f[1] - hip[1], f[2] - hip[2]);
    chk(`leg reach ${s.id}`, d <= .776, d.toFixed(3));
    chk(`foot planted ${s.id}`, near(f[1] - .145, s.footH)); // w06 ANKLE_H
  }
  const shoulderY = s.surfaceH + .62; // hip .886->shoulder ~1.42 + pelvis .09
  for (const h of [p.handL, p.handR]) {
    const fx = Math.sin(s.facing), fz = Math.cos(s.facing); // lean .12 shifts shoulder fwd ~.06
    const d = Math.hypot(h[0] - (p.x + fx * .06), h[1] - shoulderY, h[2] - (p.z + fz * .06));
    chk(`arm reach ${s.id}`, d <= .544, d.toFixed(3));
  }
}

// Sit verb: nearest facing seat, claim, rest decay, stand on move.
const ps = new PlayerSit(reg);
const chaupal = reg.byId('chaupal-step--2')!;
const sat = ps.trySit(chaupal.x, chaupal.z + 1.2, Math.PI); // facing -z, seat ahead
chk('trySit claims chaupal seat', sat?.id === 'chaupal-step--2' &&
  chaupal.occupant === PLAYER_ID);
let decay = 0;
for (let i = 0; i < 120; i++) decay += ps.step(1 / 60, false, null);
chk('seated after ease, rest decay = 3/s x ~1.55s seated',
  ps.state === 'seated' && ps.weight === 1 && decay > 4 && decay < 5.2,
  decay.toFixed(2));
ps.step(1 / 60, true, null);
chk('move input stands', ps.state === 'standing-up');
for (let i = 0; i < 60; i++) ps.step(1 / 60, false, null);
chk('stand releases seat', ps.state === 'standing' && chaupal.occupant === null);
chk('no sit facing away', new PlayerSit(reg)
  .trySit(chaupal.x, chaupal.z + 1.2, 0) === null ||
  reg.seatOf(PLAYER_ID)?.id !== 'chaupal-step--2');
reg.release(PLAYER_ID);

// Scatter: fast closing vehicle stands Dadi; slow / receding does not.
const dadiSeat = reg.byId('dadi-charpai')!;
const fast = { x: -11, z: 49, speed: 8, heading: 0 }; // +z toward Dadi
chk('shouldStand fast closing', shouldStand(dadiSeat, fast));
chk('no stand slow', !shouldStand(dadiSeat, { ...fast, speed: 3 }));
chk('no stand receding', !shouldStand(dadiSeat, { ...fast, heading: Math.PI }));
chk('no stand far', !shouldStand(dadiSeat, { ...fast, z: 40 }));
const npc = new SeatedNpc(dadiSeat);
chk('dadi stands+scolds', npc.step(1 / 60, fast) === 'standing-scold' &&
  npc.clip === 'Idle_Loop');
for (let i = 0; i < 60 * 4; i++) npc.step(1 / 60, null);
chk('dadi re-seats', npc.state === 'seated' && npc.clip === 'Sitting_Idle_Loop');

// Drive32 v06: reversing fast into the seat is a threat too.
chk('shouldStand fast reversing into seat',
  shouldStand(dadiSeat, { x: -11, z: 58.5, speed: -8, heading: 0 }));
chk('no stand reversing away',
  !shouldStand(dadiSeat, { x: -11, z: 49, speed: -8, heading: 0 }));
chk('dadi lift: seated 1, standing 0',
  new SeatedNpc(dadiSeat).lift === 1 &&
  (() => { const n2 = new SeatedNpc(dadiSeat);
    n2.step(1 / 60, fast); return n2.lift === 0; })());
{ // forceSit/forceRelease (proof staging + vehicle-enter release).
  const ps2 = new PlayerSit(reg);
  const seat = reg.byId('chaupal-step-2')!;
  chk('forceSit claims at weight 1',
    ps2.forceSit(seat) && ps2.state === 'seated' && ps2.weight === 1 &&
    seat.occupant === PLAYER_ID);
  ps2.forceRelease();
  chk('forceRelease frees seat instantly',
    ps2.state === 'standing' && ps2.weight === 0 && seat.occupant === null);
}
// Passenger occupancy (geometry table = seated.ts, ids injected here
// exactly as main.ts does; counts mirror PASSENGER_SEATS).
{
  const pr = new PassengerRegistry({
    cycle: ['cycle-carrier'], scooter: ['scooter-pillion'],
    tractor: ['tractor-mudguard-l'],
    auto: ['auto-bench-l', 'auto-bench-r'],
    pickup: ['pickup-cab', 'pickup-bed-l', 'pickup-bed-r'],
    truck: ['truck-cab'],
  });
  chk('passenger capacity total 9',
    pr.vehicles().reduce((a, v) => a + pr.capacity(v), 0) === 9);
  chk('claim + conflict + unknown refused',
    pr.claim('auto', 'auto-bench-l', 'npc-a') &&
    !pr.claim('auto', 'auto-bench-l', 'npc-b') &&
    !pr.claim('auto', 'nope', 'npc-b') &&
    !pr.claim('hovercraft', 'x', 'npc-b'));
  chk('one seat per occupant across vehicles',
    pr.claim('pickup', 'pickup-bed-l', 'npc-a') &&
    pr.occupantOf('auto-bench-l') === null &&
    pr.seatOf('npc-a')?.seatId === 'pickup-bed-l');
  chk('claimFirstFree + release',
    pr.claimFirstFree('auto', 'npc-b') === 'auto-bench-l' &&
    (pr.release('npc-b'), pr.freeSeats('auto').length === 2));
  chk('snapshot covers every seat',
    Object.keys(pr.snapshot()).length === 9);
}

// Drive63 lane07: knocked charpai must not leave a floating seated
// pose. Real prop physics (roadProps) drives the seat support law.
{
  const r2 = new SeatRegistry();
  const dSeat = r2.byId('dadi-charpai')!;
  chk('lane07 every charpai seat names its prop',
    r2.seats.filter(x => x.type === 'charpai').every(x => !!x.propId) &&
    dSeat.propId === 'charpai-dadi@-11,54:bed' &&
    r2.seats.filter(x => x.type !== 'charpai').every(x => !x.propId));
  const prop = makeProp('charpai', dSeat.propId!, -11, 54,
    { yaw: Math.PI / 2, resetT: 12 });
  const npc2 = new SeatedNpc(dSeat);
  syncSeatSupport(r2, [prop]);
  chk('lane07 home charpai: seat not displaced, Dadi seated',
    !dSeat.displaced && npc2.step(1 / 60, null, !!dSeat.displaced) === 'seated');
  // Hero on foot shoves it (walk speed, shove) — no vehicle threat.
  for (let i = 0; i < 30; i++) {
    knockProp(prop, 1.4, 0, { shove: true }); stepProp(prop, 1 / 60, 0);
    syncSeatSupport(r2, [prop]); npc2.step(1 / 60, null, !!dSeat.displaced);
  }
  chk('lane07 hero shove stands Dadi (no float, lift 0)',
    dSeat.displaced === true && npc2.state === 'standing-scold' &&
    npc2.clip === 'Idle_Loop' && npc2.lift === 0,
    `propX=${prop.x.toFixed(2)}`);
  // Scold expires long before the 12s reset: must NOT reseat on air.
  for (let i = 0; i < 60 * 6; i++) {
    stepProp(prop, 1 / 60, 0); syncSeatSupport(r2, [prop]);
    npc2.step(1 / 60, null, !!dSeat.displaced);
  }
  chk('lane07 no reseat while charpai displaced',
    npc2.state === 'standing-scold' && npc2.lift === 0 && !!dSeat.displaced);
  // Reset rights it home -> displaced clears -> reseat -> seated.
  for (let i = 0; i < 60 * 12 && npc2.state !== 'seated'; i++) {
    stepProp(prop, 1 / 60, 0); syncSeatSupport(r2, [prop]);
    npc2.step(1 / 60, null, !!dSeat.displaced);
  }
  chk('lane07 reseats only after charpai home',
    npc2.state === 'seated' && !dSeat.displaced &&
    prop.x === -11 && prop.tip === 0);
  // Tiny nudge under thresholds: still seated (butt still on bed).
  const nudge = makeProp('charpai', dSeat.propId!, -11, 54, { yaw: Math.PI / 2 });
  nudge.x += .1; nudge.vx = .2;
  chk('lane07 10cm nudge is not support loss', !seatSupportLost(nudge));
  nudge.tip = .2;
  chk('lane07 tipping is support loss', seatSupportLost(nudge));

  // Player on chaupal charpai, traffic clips it (knock at 4 m/s):
  // stands via ease, seat released, cannot re-claim while displaced.
  const r3 = new SeatRegistry();
  const west = r3.seats.find(x => x.entity === 'seat:chaupal-west')!;
  const wprop = makeProp('charpai', west.propId!, -5.2, 44.7,
    { yaw: .12, homeY: .32, resetT: 12 });
  const ps3 = new PlayerSit(r3);
  chk('lane07 player sits west charpai', ps3.forceSit(west));
  knockProp(wprop, 4, 0); stepProp(wprop, 1 / 60, .32);
  syncSeatSupport(r3, [wprop]);
  chk('lane07 both slots of knocked charpai displaced',
    r3.seats.filter(x => x.propId === west.propId)
      .every(x => x.displaced));
  ps3.step(1 / 60, false, null, !!west.displaced);
  chk('lane07 knocked charpai stands player', ps3.state === 'standing-up');
  for (let i = 0; i < 60; i++) ps3.step(1 / 60, false, null, !!west.displaced);
  chk('lane07 player fully standing, seat released, no rest decay',
    ps3.state === 'standing' && ps3.weight === 0 && west.occupant === null);
  chk('lane07 displaced seat cannot be claimed / offered',
    !r3.claim(west, PLAYER_ID) &&
    r3.nearestFree(west.x, west.z + 1, Math.PI)?.propId !== west.propId);
  // Crates/sacks carry no seat/mission state: knocking them touches
  // no seat flag (missions.ts has no prop refs; props reset home).
  const crate = makeProp('crate', 'crate@-12.5,52:crate', -12.5, 52);
  knockProp(crate, 8, 0);
  for (let i = 0; i < 60 * 30; i++) stepProp(crate, 1 / 60, 0);
  syncSeatSupport(r3, [crate]);
  chk('lane07 crate knock/reset leaves seats untouched',
    crate.x === -12.5 && crate.tip === 0 &&
    r3.seats.filter(x => x.propId !== west.propId)
      .every(x => !x.displaced));
}
console.log(fail ? `${fail} FAIL (lane07)` : 'lane07 ALL PASS');
process.exit(fail ? 1 : 0);
