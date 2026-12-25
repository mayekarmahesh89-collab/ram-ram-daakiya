// Drive71 lane10: knockScrub graded by prop bulk/material for
// light gaadi (was cap-saturated 2.2 vs every knockable);
// heavy low-prop push scrub unchanged. Drive-over measured all
// 9 vehicles x 5 knockable kinds (real testLoop footprints).
// Run: node --experimental-strip-types src/sim/props71.test.ts
declare const process: any;
import { obstacleResponse, knockScrub } from './obstacle.ts';
import { wheelRockBumps } from './rockBump.ts';
import { Suspension, SUSP_PROFILES } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
// Real registrations (testLoop.ts): footprintR = hypot(hw,hd).
const KINDS: [string, any][] = [
  ['crate',   { cls:'climbable', y0:0, y1:.64, footprintR:.61, material:'wood', vehiclePushable:true, knockable:true }],
  ['charpai', { cls:'climbable', y0:0, y1:.53, footprintR:1.07, material:'wood', vehiclePushable:true, knockable:true }],
  ['sacks',   { cls:'hard', y0:0, y1:.85, footprintR:.90, material:'burlap', vehiclePushable:true, knockable:true }],
  ['parcels', { cls:'hard', y0:0, y1:1.28, footprintR:.96, material:'cardboard', vehiclePushable:true, knockable:true }],
  ['mailbags',{ cls:'hard', y0:0, y1:.85, footprintR:1.01, material:'burlap', vehiclePushable:true, knockable:true }],
];
const K = Object.fromEntries(KINDS);
const FP: Record<string, number> = { pickup:.95, cycle:.32, tractor:.95,
  scooter:.35, auto:.75, truck:1.1, sedan:.92, lorry:.88, bike:.36 };
const coast = (id: VehicleId, c: any, v0: number, accel = 0) => {
  const L = 2 * c.footprintR + 2 * FP[id];
  let v = v0, x = 0; const dt = 1 / 480;
  for (let t = 0; t < 30 && x < L && v > .001; t += dt) {
    v += (accel - knockScrub(id, c, v)) * dt; x += Math.max(0, v) * dt;
  }
  return x >= L ? v : 0;
};
// No saturation except cycle-vs-sacks; grading order per light gaadi.
for (const id of ['cycle','scooter','auto','bike','sedan'] as const) {
  const v = KINDS.map(([nm, c]) => `${nm}=${knockScrub(id, c).toFixed(2)}`);
  console.log(`  ${id} knockScrub ${v.join(' ')}`);
  chk(`${id}: crate < charpai < sacks (bulk/material graded)`,
    knockScrub(id, K.crate) < knockScrub(id, K.charpai)
    && knockScrub(id, K.charpai) < knockScrub(id, K.sacks));
  chk(`${id}: parcels (cardboard) < sacks (grain)`,
    knockScrub(id, K.parcels) < knockScrub(id, K.sacks));
}
chk('cycle/sacks near cap, auto graded low',
  knockScrub('cycle', K.sacks) > 2
  && knockScrub('auto', K.sacks) < 1 && knockScrub('auto', K.crate) < .5,
  `auto crate=${knockScrub('auto', K.crate).toFixed(2)} sacks=${knockScrub('auto', K.sacks).toFixed(2)}`);
// Heavy: graded shove below bulldoze pushScrub, mass-ordered.
for (const id of ['pickup','tractor','truck','lorry'] as const)
  for (const nm of ['crate','charpai','sacks','mailbags'])
    chk(`${id} ${nm} graded below push scrub`,
      knockScrub(id, K[nm]) > 0
      && knockScrub(id, K[nm]) < obstacleResponse(id, K[nm]).scrub);
chk('mass order crate: cycle>scooter>auto>sedan>pickup>truck',
  knockScrub('cycle',K.crate) > knockScrub('scooter',K.crate)
  && knockScrub('scooter',K.crate) > knockScrub('auto',K.crate)
  && knockScrub('auto',K.crate) > knockScrub('sedan',K.crate)
  && knockScrub('sedan',K.crate) > knockScrub('pickup',K.crate)
  && knockScrub('pickup',K.crate) > knockScrub('truck',K.crate));
// Parcels: over push cap, graded for everyone, truck barely pays.
chk('truck parcels small but nonzero',
  knockScrub('truck', K.parcels) > 0 && knockScrub('truck', K.parcels) < .3,
  `scrub=${knockScrub('truck', K.parcels).toFixed(2)}`);
// Drive-over: coast 3/5 m/s all vehicles through crate + sacks.
for (const nm of ['crate','sacks']) for (const v0 of [3, 5]) {
  const cells = (Object.keys(SPECS) as VehicleId[])
    .map(id => `${id}:${coast(id, K[nm], v0).toFixed(2)}`);
  console.log(`  coast ${v0} through ${nm}: ${cells.join(' ')}`);
}
chk('auto coast3 crate retains >85% (was 1.74/3)',
  coast('auto', K.crate, 3) > 2.55, `exit=${coast('auto', K.crate, 3).toFixed(2)}`);
chk('cycle coast3 charpai retains >75%',
  coast('cycle', K.charpai, 3) > 2.25, `exit=${coast('cycle', K.charpai, 3).toFixed(2)}`);
chk('sacks still stop cycle coast1 + scooter crawl (no ghost)',
  coast('cycle', K.sacks, 1) === 0 && coast('scooter', K.sacks, .5) < .45);
chk('auto crawl+throttle through sacks', coast('auto', K.sacks, 1, 1.55) > .8);
// Suspension measured (unchanged law): saturation is honest at
// cycle h.20 (50mm travel) / lorry h.29 (stone > axle .268).
for (const [id, h] of [['cycle', .20], ['lorry', .29], ['sedan', .20]] as const) {
  const sp = SPECS[id];
  const rk = { x: id === 'cycle' ? 0 : sp.track / 2, z: 6, r: h / .87,
    y0: 0, y1: h, material: 'stone', cls: 'steppable' };
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, false, false);
  let maxTr = 0, loss = 0;
  for (let t = 0; t < 3; t += 1 / 60) {
    const z = 5 * t;
    susp.setBumpInput(wheelRockBumps(id, sp, 0, z, 0, () => [rk]));
    const pose: any = susp.step(1 / 60, 0, z, 0, () => 0, 0, 0);
    if (t > .5) for (const w of pose.wheels) {
      maxTr = Math.max(maxTr, w.travel); if (!w.contact) loss++;
    }
  }
  console.log(`  susp ${id} rock h${h} @5 travel=${(maxTr*1000).toFixed(0)}mm loss=${loss}`);
  // Drive79 laneR: travel spec is per-axle (travF/travR split).
  chk(`${id} rock h${h} travel within spec`,
    maxTr <= sp.suspTravel * Math.max(SUSP_PROFILES[id].travF, SUSP_PROFILES[id].travR) + 1e-9);
}
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
