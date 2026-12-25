// Drive82 lane11 collision design call: heavy porch-mount pricing.
// Stacks on Drive81 lane06 (stone scrub continuity). Law kept
// (.82R driven / .68R pushed, abs cap .36): bus/ptruck/thar DO mount
// veranda nose-first + chabutra/plinth — big tyres, wall behind still
// blocks. Price fixed: platform scrub was 3*(h/R)^2*sqrt(2100/mass),
// so an 11t bus mounted at raw .43 vs pickup 1.85. Lift work and KE
// both scale with mass (mass cancels in dv); mass discount belongs
// to impulse laws (baad/breakaway/stones, untouched). Now
// min(2.2, 3*(h/R)^2), anchored pickup-identical.
// Run: node --experimental-strip-types src/sim/drive82Collision.test.ts
declare const process: any;
import { obstacleResponse, stepCapM, OBSTACLE_PROFILE, knockScrub } from './obstacle.ts';
import { makeCone, knockProp, stepProp } from './roadProps.ts';
import { MASS } from './collision.ts';
import type { VehicleId } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const near = (a: number, b: number, eps = .02) => Math.abs(a - b) <= eps;
const ALL = Object.keys(OBSTACLE_PROFILE) as VehicleId[];
const plat = (h: number) => ({ cls: 'steppable', material: 'concrete',
  y0: 0, y1: h, footprintR: 1.2, thinM: .96 });
const scrub = (id: VehicleId, h: number, ax: 'front' | 'rear') =>
  obstacleResponse(id, plat(h) as any, undefined, ax);

// 1. Mass-neutral pricing pins, veranda .286 (before -> after).
const PRICE: [VehicleId, 'front' | 'rear', number][] = [
  ['pickup', 'rear', 1.56], // Drive91: tyre .364->.397 sync, 3*(.286/.397)^2
  ['bus', 'front', 1.00], ['bus', 'rear', 1.00],   // Drive96 tyre .50->.495 sync, 3*(.286/.495)^2
  ['ptruck', 'front', 1.00], ['ptruck', 'rear', 1.00], // was .50
  ['truck', 'rear', 1.89],                          // was 1.20
  ['tractor', 'rear', .36], ['tractor', 'front', .82], // was .32/.74
  ['thar', 'front', 1.27], ['thar', 'rear', 1.27],  // was 1.35
  ['rpickup', 'rear', 1.89],                        // was 2.07
];
for (const [id, ax, want] of PRICE) {
  const r = scrub(id, .286, ax);
  chk(`${id} ${ax} veranda priced ${want}`, r.response === 'rollover'
    && near(r.scrub, want), `scrub=${r.scrub.toFixed(2)}`);
}
// Heavy no longer cheaper than geometry: bus > half pickup price,
// chabutra/plinth graded up in h for every mounter.
chk('bus veranda > .5x pickup (was .23x)',
  scrub('bus', .286, 'rear').scrub > .5 * scrub('pickup', .286, 'rear').scrub);
for (const id of ['tractor', 'bus', 'ptruck', 'thar'] as VehicleId[])
  chk(`${id} rear scrub monotonic veranda<chabutra<plinth`,
    scrub(id, .286, 'rear').scrub < scrub(id, .32, 'rear').scrub
    && scrub(id, .32, 'rear').scrub < scrub(id, .34, 'rear').scrub);

// 2. Mount table truth (stale "tractor-only" comment corrected):
//    veranda/chabutra/plinth/peepal x front/rear, all 13 classes.
const MOUNT: Record<number, Record<string, string[]>> = {
  .286: { front: ['tractor', 'bus', 'ptruck', 'thar', 'willys', 'ttruck'], // Drive96 willys cap .289
          rear: ['tractor', 'truck', 'pickup', 'bus', 'ptruck', 'thar', 'rpickup', 'willys', 'ttruck'] }, // Drive95
  .32: { front: ['tractor', 'bus', 'ptruck'], // Drive96 ttruck cap .318 blocks
         rear: ['tractor', 'bus', 'ptruck', 'thar', 'pickup', 'willys', 'ttruck'] }, // Drive91 pickup tyre sync +Drive95
  .34: { front: ['tractor'], // Drive96 bus cap .337 blocks
         rear: ['tractor', 'bus', 'ptruck', 'thar', 'willys', 'ttruck'] }, // Drive95
  .39: { front: [], rear: [] }, // peepal blocks everyone
};
for (const h of [.286, .32, .34, .39]) for (const ax of ['front', 'rear'] as const)
  for (const id of ALL) {
    const want = MOUNT[h][ax].includes(id);
    chk(`${id} ${ax} platform ${h} ${want ? 'MOUNT' : 'block'}`,
      (scrub(id, h, ax).response === 'rollover') === want,
      `cap=${stepCapM(id, ax).toFixed(3)}`);
  }

// 3. Priced, not pinned: feather throttle mounts every mounter from
//    crawl, coast 3 m/s mounts with bounded dv (drive79 model, 2.5m).
for (const [id, ax] of PRICE.map(([i, a]) => [i, a] as const)) {
  const cross = (v0: number, accel: number) => {
    let v = v0, x = 0; const dt = 1 / 240;
    for (let t = 0; t < 30 && x < 2.5; t += dt) {
      const s = obstacleResponse(id, plat(.286) as any, v, ax).scrub;
      v += (accel - (v > 0 ? s : 0)) * dt; if (v < 0) v = 0; x += v * dt;
      if (v <= .001 && accel <= obstacleResponse(id, plat(.286) as any, .01, ax).scrub) break;
    }
    return { exit: v, through: x >= 2.5 };
  };
  const f = cross(.5, .8), c = cross(3, 0);
  chk(`${id} ${ax} feather mounts, coast3 bounded`,
    f.through && c.through && c.exit > 1,
    `featherExit=${f.exit.toFixed(2)} coastExit=${c.exit.toFixed(2)}`);
}

// 4. Nothing-walls regression at this base (lane06 invariants):
//    rock field coast, cone, baad — mass laws untouched by pricing.
const PR: Record<string, number> = { pickup: .95, cycle: .32, tractor: .95,
  scooter: .35, auto: .75, truck: 1.1, sedan: .92, lorry: .88, bike: .36,
  bus: 1.25, ptruck: 1.22, thar: .96, rpickup: 1.02, willys: .90, ttruck: 1.27 }; // Drive95
const stone = (h: number) => ({ cls: 'steppable', material: 'stone',
  y0: 0, y1: h, footprintR: h / .87, thinM: h / .87 });
for (const id of ALL) for (const v0 of [3, 8, 14]) {
  let v = v0;
  for (let i = 0; i < 12; i++) {
    const h = [.08, .14, .21, .11][i % 4];
    const r = obstacleResponse(id, stone(h) as any);
    v = r.response === 'block' ? 0
      : Math.max(0, v - r.scrub * (PR[id] + h / .87) / (v + 2));
  }
  chk(`${id} rock field @${v0} retained`, v / v0 > (v0 === 3 ? .60 : .9),
    `exit=${v.toFixed(2)}`);
}
for (const id of ALL) {
  const cone = makeCone('cone-x:cone', 0, 0);
  knockProp(cone, 0, 8, { actorMassKg: MASS[id] });
  const cs = Math.hypot(cone.vx, cone.vz);
  for (let t = 0; t < 3; t += 1 / 60) stepProp(cone, 1 / 60);
  const ks = knockScrub(id, { cls: 'hard', material: 'plastic', y0: 0,
    y1: .5, footprintR: .32 } as any, 8);
  chk(`${id} cone never walls`, cs > 6 && cone.tip > .9
    && Math.hypot(cone.x, cone.z) > 3 && ks * .64 / 8 < .02);
  const baad = obstacleResponse(id, { cls: 'hard', role: 'baad', y0: 0,
    y1: 1.05, footprintR: 2, thinM: .12 } as any);
  chk(`${id} baad`, MASS[id] >= 900
    ? baad.response === 'push' && baad.scrub > 0 && baad.scrub <= 2.2
    : baad.response === 'block', `${baad.response} ${baad.scrub.toFixed(2)}`);
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
