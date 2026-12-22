// Drive28 B45 trace: seat registry / Dadi migration / player sit.
// Run: node --experimental-strip-types src/world/seats.test.ts
declare const process: any;
import { SeatRegistry, PlayerSit, SeatedNpc, seedSeats, dadiPose,
  playerSitPose, shouldStand, PassengerRegistry,
  DADI_ID, PLAYER_ID } from './seats.ts';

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

console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
