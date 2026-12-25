// Drive79 laneN rocks: Ratin "small white rocks still walls".
// Census (f62b966): ~240 scattered stones sc .09-.33 => h .08-.29,
// r=sc, tones .44-.66 linear (white in sun). Scooter walled on
// h>.17 (~34% of stones), cycle/bike >.20, sedan >.24, auto >.26;
// scrub was 0 under h.20. Fix: small band h<=.21 bumps for EVERY
// gaadi (per-tyre lift + graded scrub), ~1/14 large boulders
// h .26-.33 block light / climb heavy, rusty grey-brown tones.
// Run: node --experimental-strip-types src/sim/drive79Rocks.test.ts
declare const process: any;
// @ts-ignore node builtin, no @types/node in this repo
import { readFileSync } from 'node:fs';
import { obstacleResponse } from './obstacle.ts';
import { rockLiftAt, wheelRockBumps } from './rockBump.ts';
import { Suspension } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const ALL: VehicleId[] = ['tractor','truck','pickup','lorry','auto','sedan','scooter','cycle','bike'];
const LIGHT: VehicleId[] = ['auto','sedan','scooter','cycle','bike'];
const HEAVY: VehicleId[] = ['tractor','truck','pickup','lorry'];
const stone = (h: number) => ({ cls: 'steppable', y0: 0, y1: h,
  footprintR: h / .87, thinM: h / .87, material: 'stone' });

// SMALL rocks: never a wall, any vehicle, scrub paid, tyre lifts.
for (const id of ALL) for (const h of [.06, .14, .21]) {
  const r = obstacleResponse(id, stone(h));
  const lift = rockLiftAt(id, [{ x: 0, z: 0, r: h / .87, y0: 0, y1: h,
    material: 'stone', cls: 'steppable' }], 0, 0, SPECS[id].wheelR);
  chk(`${id} small rock h${h} roll/bump not wall`,
    r.response === 'rollover' && r.scrub > 0 && r.scrub <= 2.2 && lift > .01,
    `scrub=${r.scrub.toFixed(2)} lift=${(lift * 1000).toFixed(0)}mm`);
}
// Crawl: speed-aware scrub stays under any gaadi's drive accel
// (throttle wins, no pin); road speed pays real dv (not ghost).
for (const id of ALL) {
  const crawl = obstacleResponse(id, stone(.21), .5).scrub;
  const road = obstacleResponse(id, stone(.21), 8).scrub;
  chk(`${id} h.21 crawl scrub wins / road dv real`,
    crawl < .45 && road > crawl * 2, `crawl=${crawl.toFixed(2)} road=${road.toFixed(2)}`);
}
// LARGE boulders: light block (auto may bump the .26 low end),
// heavy climb with lift + scrub. Kerb/slab shapes unchanged.
for (const id of LIGHT) {
  chk(`${id} large boulder h.33 blocks`,
    obstacleResponse(id, stone(.33)).response === 'block');
  chk(`${id} large boulder h.33 no levitation`,
    rockLiftAt(id, [{ x: 0, z: 0, r: .38, y0: 0, y1: .33,
      material: 'stone', cls: 'steppable' }], 0, 0, SPECS[id].wheelR) === 0);
}
for (const id of HEAVY) for (const h of [.26, .33]) {
  const r = obstacleResponse(id, stone(h));
  const lift = rockLiftAt(id, [{ x: 0, z: 0, r: h / .87, y0: 0, y1: h,
    material: 'stone', cls: 'steppable' }], 0, 0, SPECS[id].wheelR);
  chk(`${id} large boulder h${h} climbs`,
    r.response === 'rollover' && r.scrub > .1 && lift > .03,
    `scrub=${r.scrub.toFixed(2)} lift=${(lift * 1000).toFixed(0)}mm`);
}
chk('scooter ford kerb .19 (obb shape) still blocks',
  obstacleResponse('scooter', { cls: 'steppable', y0: 0, y1: .19,
    footprintR: Math.hypot(.17, .26), thinM: .17, material: 'stone' }).response === 'block');
// Per-tyre: FL-only small rock compresses FL, opposite stays calm,
// for the light gaadi that used to wall-stop (suspension solver).
for (const id of ['scooter','cycle','bike','sedan','auto'] as VehicleId[]) {
  const sp = SPECS[id], DT = 1 / 60, v0 = 5;
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, false, id === 'auto');
  const wx = id === 'auto' || sp.track === 0 ? 0 : sp.track / 2;
  const rk = [{ x: wx, z: 6, r: .24, y0: 0, y1: .21,
    material: 'stone', cls: 'steppable' }];
  let tr = [0, 0, 0, 0], pitch = 0;
  for (let t = 0; t < 3; t += DT) {
    susp.setBumpInput(wheelRockBumps(id, sp, 0, v0 * t, 0, () => rk));
    const pose: any = susp.step(DT, 0, v0 * t, 0, () => 0, 0, 0);
    pose.wheels.forEach((w: any, i: number) =>
      tr[i] = Math.max(tr[i], Math.abs(w.travel)));
    pitch = Math.max(pitch, Math.abs(pose.pitch));
  }
  chk(`${id} FL h.21 @5m/s per-tyre bump`,
    tr[0] > .03 && pitch > .01,
    `travel=[${tr.map(x => (x * 1000).toFixed(0)).join(',')}]mm pitch=${(pitch * 57.3).toFixed(1)}deg`);
}
// Colour + size census in source: tones rusty grey-brown (linear
// max <=.24, warm r>=b), small/large bands as designed.
{
  const src = readFileSync(new URL('../world/testLoop.ts', import.meta.url), 'utf8');
  const m = src.match(/stoneTones: RGB\[\] = \[(.*)\];/);
  const tones = [...(m?.[1].matchAll(/\[([\d.]+), ([\d.]+), ([\d.]+)\]/g) ?? [])]
    .map(x => x.slice(1).map(Number));
  chk('stone tones rusty/grey not white',
    tones.length === 4 && tones.every(t => Math.max(...t) <= .24 && t[0] >= t[2]),
    JSON.stringify(tones));
  chk('small/large size bands in scatter',
    src.includes('stones % 14 === 13') && src.includes('.30 + hash2(i, 136.3) * .08')
    && src.includes('.07 + Math.pow(hash2(i, 136.3), 2) * .17'));
  chk('ford kerb + wash slab not white',
    src.includes('[.20, .17, .13]') && src.includes('[.18, .16, .13]')
    && !src.includes('[.62, .58, .50]'));
}
console.log(fails ? `drive79Rocks: ${fails} FAIL` : 'drive79Rocks: ALL PASS');
if (fails) process.exit(1);
