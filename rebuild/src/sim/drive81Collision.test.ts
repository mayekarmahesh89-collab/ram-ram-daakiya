// Drive81 lane06 combined collision probe pins (base 48ee6ea):
// rock field at speed per vehicle, cone hit, porch rear-tyre mount,
// baad fence. Ratin: small rocks/cones/road objects never walls,
// rear tyres mount porch, tractor over rocks acid test.
// Defect fixed here: stone scrub fell 62-94% crossing climbM
// (bump band lacked the climb band's .5h base term).
// Run: node --experimental-strip-types src/sim/drive81Collision.test.ts
declare const process: any;
import { obstacleResponse, stepCapM, OBSTACLE_PROFILE, knockScrub } from './obstacle.ts';
import { makeCone, knockProp, stepProp } from './roadProps.ts';
import { MASS } from './collision.ts';
import type { VehicleId } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const ALL = Object.keys(OBSTACLE_PROFILE) as VehicleId[];
const PR: Record<string, number> = { pickup: .95, cycle: .32, tractor: .95,
  scooter: .35, auto: .75, truck: 1.1, sedan: .92, lorry: .88, bike: .36,
  bus: 1.25, ptruck: 1.22, thar: .96, rpickup: 1.02, willys: .90, ttruck: 1.27 }; // main FOOTPRINT r +Drive95
const stone = (h: number) => ({ cls: 'steppable', material: 'stone',
  y0: 0, y1: h, footprintR: h / .87, thinM: h / .87 });
// dv over closing travel L = leading-circle r + stone r (main gate)
const dv = (id: VehicleId, h: number, v: number) => {
  const r = obstacleResponse(id, stone(h) as any);
  return r.response === 'block' ? v : r.scrub * (PR[id] + h / .87) / (v + 2);
};

// 1. Rock field: 12 small stones coast, never a wall, graded cost.
for (const id of ALL) for (const v0 of [3, 8, 14]) {
  let v = v0;
  for (let i = 0; i < 12; i++) v = Math.max(0, v - dv(id, [.08, .14, .21, .11][i % 4], v));
  chk(`${id} rock field @${v0} retained`, v / v0 > (v0 === 3 ? .60 : .9),
    `exit=${v.toFixed(2)} ${(100 * v / v0).toFixed(1)}%`);
}
// Tractor acid: 20 mixed incl 10 large boulders @8.
{ let v = 8;
  for (let i = 0; i < 20; i++) v -= dv('tractor', [.21, .33, .14, .26][i % 4], v);
  chk('tractor acid field @8', v / 8 > .9, `exit=${v.toFixed(2)}`); }
// Large boulders: heavy climb, light block (visible, by design).
for (const id of ALL) {
  const heavy = MASS[id] >= 1400 || id === 'auto' || id === 'willys'; // Drive95 jeep climbM .46 climbs .33 boulder at 1150kg
  const r33 = obstacleResponse(id, stone(.33) as any).response;
  chk(`${id} boulder .33 ${heavy && id !== 'auto' ? 'climb' : 'block'}`,
    heavy && id !== 'auto' ? r33 === 'rollover' : r33 === 'block', r33);
}
// 2. Scrub continuous + monotonic in h across climbM (the fix).
for (const id of ALL) {
  let prev = -1, mono = true;
  for (let h = .04; h <= OBSTACLE_PROFILE[id].stoneBumpM; h += .01) {
    const r = obstacleResponse(id, stone(h) as any);
    if (r.response !== 'rollover' || r.scrub < prev - 1e-9) mono = false;
    prev = r.scrub;
  }
  chk(`${id} stone scrub monotonic in h`, mono);
}
// 3. Cone @8: flies/tips/slides, vehicle dv negligible, never wall.
for (const id of ALL) {
  const cone = makeCone('cone-x:cone', 0, 0);
  knockProp(cone, 0, 8, { actorMassKg: MASS[id] });
  const cs = Math.hypot(cone.vx, cone.vz);
  for (let t = 0; t < 3; t += 1 / 60) stepProp(cone, 1 / 60);
  const ks = knockScrub(id, { cls: 'hard', material: 'plastic', y0: 0,
    y1: .5, footprintR: .32 } as any, 8);
  chk(`${id} cone hit`, cs > 6 && cone.tip > .9
    && Math.hypot(cone.x, cone.z) > 3 && ks * .64 / 8 < .02,
    `cone=${cs.toFixed(2)} moved=${Math.hypot(cone.x, cone.z).toFixed(1)} dv=${(ks * .64 / 8).toFixed(3)}`);
}
// 4. Porch: veranda .286 rear mount for pickup-class+, nose block
//    except big-tyre bus/ptruck/thar/tractor; peepal .39 all block.
const plat = (h: number) => ({ cls: 'steppable', material: 'concrete',
  y0: 0, y1: h, footprintR: 1.2, thinM: .96 });
const REAR_MOUNT: VehicleId[] = ['tractor', 'truck', 'pickup', 'bus', 'ptruck', 'thar', 'rpickup', 'willys', 'ttruck']; // Drive95 big-tyre rear mount
for (const id of ALL) {
  const rear = obstacleResponse(id, plat(.286) as any, undefined, 'rear').response;
  const peepal = obstacleResponse(id, plat(.39) as any, undefined, 'rear').response;
  chk(`${id} porch rear ${REAR_MOUNT.includes(id) ? 'MOUNT' : 'kerb'} + peepal wall`,
    (rear === 'rollover') === REAR_MOUNT.includes(id) && peepal === 'block',
    `capR=${stepCapM(id, 'rear').toFixed(3)} rear=${rear}`);
}
for (const id of ['pickup', 'truck', 'rpickup'] as VehicleId[])
  chk(`${id} porch nose-first stops (reverse on)`,
    obstacleResponse(id, plat(.286) as any, undefined, 'front').response === 'block');
// 5. Baad: mass>=900 crash through, light stopped, mis-tags block.
const baad = { cls: 'hard', role: 'baad', y0: 0, y1: 1.05, footprintR: 2, thinM: .12 };
for (const id of ALL) {
  const r = obstacleResponse(id, baad as any);
  chk(`${id} baad`, MASS[id] >= 900
    ? r.response === 'push' && r.scrub > 0 && r.scrub <= 2.2
    : r.response === 'block', `${r.response} scrub=${r.scrub.toFixed(2)}`);
}
chk('baad mis-tag thick blocks',
  obstacleResponse('truck', { ...baad, thinM: .3 } as any).response === 'block');
chk('baad mis-tag tall blocks',
  obstacleResponse('truck', { ...baad, y1: 1.6 } as any).response === 'block');

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
