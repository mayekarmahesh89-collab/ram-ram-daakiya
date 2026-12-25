// Drive70 lane10: small roundish loose stones bump over (scrub +
// per-tyre lift) for light gaadi instead of house-wall stopping;
// kerb/slab/bund/big stones still block. Scripted drive-over per
// vehicle: coast exit speed + suspension travel/pitch/roll.
// Run: node --experimental-strip-types src/sim/props70.test.ts
declare const process: any;
import { obstacleResponse } from './obstacle.ts';
import { rockLiftAt, wheelRockBumps } from './rockBump.ts';
import { Suspension } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const stone = (h: number) => ({ cls: 'steppable', y0: 0, y1: h,
  footprintR: h / .87, thinM: h / .87, material: 'stone' }); // scattered-stone identity
const FP: Record<string, number> = { pickup: .95, cycle: .32, tractor: .95,
  scooter: .35, auto: .75, truck: 1.1, sedan: .92, lorry: .88, bike: .36 };
const coast = (id: VehicleId, c: any, v0: number) => {
  if (obstacleResponse(id, c).response === 'block') return -1;
  const L = 2 * c.footprintR + 2 * FP[id]; // leading-circle travel (main.ts)
  let v = v0, x = 0; const dt = 1 / 480;
  for (let t = 0; t < 30 && x < L && v > .001; t += dt) {
    v -= obstacleResponse(id, c, v).scrub * dt; x += Math.max(0, v) * dt;
  }
  return x >= L ? v : 0;
};

// Bump band: was WALL for every one of these.
for (const [id, h] of [['scooter', .14], ['scooter', .16], ['cycle', .20],
    ['bike', .20], ['sedan', .20], ['sedan', .24], ['auto', .26]] as const) {
  const r = obstacleResponse(id, stone(h));
  chk(`${id} bumps stone h${h} (was wall)`,
    r.response === 'rollover' && r.scrub > 0 && r.scrub <= 2.2,
    `scrub=${r.scrub.toFixed(2)}`);
}
// Guardrails: big stones, kerb, slab, bund, wide/unknown shape block.
for (const [nm, id, c] of [
  // Drive79 laneN: scooter .18/.20 small stones now bump (see
  // drive79Rocks.test.ts); large .25+ still blocks.
  ['scooter stone .25', 'scooter', stone(.25)],
  ['cycle stone .29', 'cycle', stone(.29)],
  ['auto stone .29', 'auto', stone(.29)],
  ['sedan stone .29', 'sedan', stone(.29)],
  ['scooter ford kerb .19', 'scooter', { cls: 'steppable', y0: 0, y1: .19,
    footprintR: Math.hypot(.17, .26), thinM: .17, material: 'stone' }],
  ['scooter wash slab .165', 'scooter', { cls: 'steppable', y0: 0, y1: .165,
    footprintR: Math.hypot(.58, .43), thinM: .43, material: 'stone' }],
  ['scooter bund .34', 'scooter', { cls: 'steppable', y0: 0, y1: .34,
    footprintR: 2, thinM: .3, material: 'earth' }],
  ['cycle wide stone .20 fp.6', 'cycle', { cls: 'steppable', y0: 0, y1: .20,
    footprintR: .6, thinM: .6, material: 'stone' }],
  ['cycle stone .20 no thinM', 'cycle', { cls: 'steppable', y0: 0, y1: .20,
    footprintR: .23, material: 'stone' }],
] as const)
  chk(`${nm} still blocks`, obstacleResponse(id as never, c as never).response === 'block');
// Heavy gaadi unchanged: biggest stone rolls, scrub as before.
for (const id of ['tractor', 'truck', 'pickup', 'lorry'] as const) {
  const r = obstacleResponse(id, stone(.29));
  chk(`${id} biggest stone unchanged`, r.response === 'rollover'
    && Math.abs(r.scrub - (2.6 * .09 + .5 * .29) * Math.sqrt(2100 /
      { tractor: 2600, truck: 5200, pickup: 2100, lorry: 2100 }[id])) < 1e-9,
    `scrub=${r.scrub.toFixed(2)}`);
}
// Coast drive-over: through at crawl and road speed, real dv paid.
for (const [id, h] of [['scooter', .14], ['cycle', .20], ['bike', .20],
    ['sedan', .20], ['auto', .26]] as const) {
  const e1 = coast(id, stone(h), 1), e3 = coast(id, stone(h), 3),
    e5 = coast(id, stone(h), 5);
  chk(`${id} coast stone h${h} through 1/3/5 m/s`,
    e1 > .3 && e3 > 2.5 && e5 > 4.6 && e5 < 5,
    `exit ${e1.toFixed(2)}/${e3.toFixed(2)}/${e5.toFixed(2)}`);
}
// Per-tyre lift follows the bump band; kerb still no lift (scooter).
{
  const rk = { x: 0, z: 0, r: .16, y0: 0, y1: .14, material: 'stone', cls: 'steppable' };
  chk('scooter tyre lifts over h.14 stone (was wall+0)',
    rockLiftAt('scooter', [rk], 0, 0, SPECS.scooter.wheelR) > .04,
    `lift=${(rockLiftAt('scooter', [rk], 0, 0, SPECS.scooter.wheelR) * 1000).toFixed(0)}mm`);
  const kerb = { x: 0, z: 0, r: Math.hypot(.17, .26), hw: .17, hd: .26,
    rot: 0, y0: 0, y1: .19, material: 'stone', cls: 'steppable' };
  chk('scooter ford kerb still no lift',
    rockLiftAt('scooter', [kerb], 0, 0, SPECS.scooter.wheelR) === 0);
}
// Suspension drive-over FL stone @5 m/s: travel + pitch (roll for
// 4-wheelers), no contact loss except cycle saturating honestly.
function driveOver(id: VehicleId, h: number, v0: number) {
  const sp = SPECS[id];
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, id === 'tractor', id === 'auto');
  const htF = id === 'auto' ? 0 : sp.track / 2;
  const rk = { x: htF, z: 6, r: h / .87, y0: 0, y1: h,
    material: 'stone', cls: 'steppable' };
  let maxTr = 0, maxPitch = 0, maxRoll = 0, loss = 0; const dt = 1 / 60;
  for (let t = 0; t < 4; t += dt) {
    const z = v0 * t;
    susp.setBumpInput(wheelRockBumps(id, sp, 0, z, 0, () => [rk]));
    const pose: any = susp.step(dt, 0, z, 0, () => 0, 0, 0);
    if (t > .5) {
      for (const w of pose.wheels) {
        maxTr = Math.max(maxTr, w.travel); if (!w.contact) loss++;
      }
      maxPitch = Math.max(maxPitch, Math.abs(pose.pitch));
      maxRoll = Math.max(maxRoll, Math.abs(pose.roll));
    }
  }
  return { maxTr, pitch: maxPitch * 57.3, roll: maxRoll * 57.3, loss };
}
for (const [id, h, minTr, minPitch] of [['scooter', .14, .04, 1],
    ['sedan', .20, .07, .7]] as const) {
  const r = driveOver(id, h, 5);
  chk(`${id} FL stone h${h} @5 travel/pitch`,
    r.maxTr >= minTr && r.pitch >= minPitch && r.loss === 0,
    `travel=${(r.maxTr * 1000).toFixed(0)}mm pitch=${r.pitch.toFixed(1)}deg roll=${r.roll.toFixed(1)}deg loss=${r.loss}`);
}
{
  const r = driveOver('sedan', .20, 5);
  chk('sedan FL stone rolls body', r.roll > .5, `roll=${r.roll.toFixed(1)}deg`);
  const a = driveOver('auto', .24, 5);
  chk('auto centre stone h.24 saturates travel (violent, not wall)',
    a.maxTr >= .09 && a.pitch > 2.5,
    `travel=${(a.maxTr * 1000).toFixed(0)}mm pitch=${a.pitch.toFixed(1)}deg loss=${a.loss}`);
  const c = driveOver('cycle', .20, 3);
  chk('cycle FL stone h.20 saturates travel (violent, not wall)',
    c.maxTr >= .045 && c.pitch > 3,
    `travel=${(c.maxTr * 1000).toFixed(0)}mm pitch=${c.pitch.toFixed(1)}deg loss=${c.loss}`);
}
console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
process.exit(fails ? 1 : 0);
