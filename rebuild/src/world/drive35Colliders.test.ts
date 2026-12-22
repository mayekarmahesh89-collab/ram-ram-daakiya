// Drive35 colliders probe (pure half; manifest half =
// tools/drive35-manifest-audit.mjs on the exported shipped registry).
// Run: node --experimental-strip-types src/world/drive35Colliders.test.ts
// PASS = contract holds; WARN lines are measured feel risks for the
// integrator queue (approach foot-race, johad walk-out time), printed
// with numbers instead of silently asserted away.
declare const process: any;
import { ENTRY, entryGate, buildEntry, doorstep,
  type EntryVehicleId } from './entryPath.ts';
import { BUILDING_REGISTRY, obbSeparation,
  SACRED_PEEPAL_COLLIDER } from './buildings.ts';
import { heightAt, waterDepthAt, mudDepthAt } from './height.ts';
import { wadeFactor } from '../sim/recovery.ts';
import { SPECS } from '../sim/vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IDS = Object.keys(ENTRY) as EntryVehicleId[];

// --- Enter/exit/hijack timing: every gate-legal start on a ring
// around each doorstep, not just the authored entryDur table.
let durMin = 9, durMax = 0, peakApproach = 0, peakGaitRate = 0, paths = 0;
for (const id of IDS) {
  const s = ENTRY[id];
  for (const phase of ['in', 'hijack', 'out'] as const) {
    const starts: [number, number][] = [];
    for (const side of (s.driverSideOnly ? [-1] : [-1, 1]) as (-1 | 1)[]) {
      const d = doorstep(id, side);
      for (let a = 0; a < 16; a++) for (const r of [0, .5, 1.0, 1.3])
        starts.push([d.x + Math.cos(a / 16 * 6.283) * r,
                     d.z + Math.sin(a / 16 * 6.283) * r]);
    }
    for (const [hx, hz] of starts) {
      if (phase !== 'out' && !entryGate(id, hx, hz).ok) continue;
      const p = buildEntry(id, phase, hx, hz, .6);
      paths++;
      durMin = Math.min(durMin, p.dur); durMax = Math.max(durMax, p.dur);
      if (p.dur < .85 - 1e-9 || p.dur > 1.35 + 1e-9)
        chk(`${id} ${phase} dur in 0.85-1.35`, false, p.dur.toFixed(3));
      let prev = p.sample(0);
      for (let i = 1; i <= 200; i++) {
        const cur = p.sample(i / 200);
        if (cur.beat === 'approach') {
          peakApproach = Math.max(peakApproach, cur.speed);
          peakGaitRate = Math.max(peakGaitRate, cur.gaitRate);
        }
        prev = cur;
      }
      // Endpoints: seated weight 1 in, 0 out; root at pelvis law
      // (seat.y + .09 - .886), never standing height on the seat.
      const end = p.sample(1), start = p.sample(0);
      const seatY = s.seat[1] + .09 - .886;
      if (phase !== 'out')
        chk(`${id} ${phase} ends seated on seat`, end.seatedW === 1
          && Math.abs(end.y - seatY) < 1e-9 && end.x === s.seat[0],
          `y=${end.y.toFixed(3)} seatY=${seatY.toFixed(3)}`);
      else
        chk(`${id} out starts seated, lands clear of body plane`,
          start.seatedW === 1 && end.seatedW === 0
          && Math.abs(end.x) >= s.halfWidth + .8 - 1e-9,
          `land x=${end.x.toFixed(2)} halfWidth=${s.halfWidth}`);
    }
  }
}
console.log(`INFO entry paths=${paths} dur range ${durMin.toFixed(3)}-` +
  `${durMax.toFixed(3)}s (band 0.85-1.35)`);
console.log(`WARN approach peak root speed ${peakApproach.toFixed(2)}m/s, ` +
  `peak gaitRate ${peakGaitRate.toFixed(2)}x at gate edge ` +
  `(approachT capped .55s: far starts race the feet, not extend dur)`);

// --- Houses: no registry building pair interpenetrates (visual OBBs).
let minSep = 1e9, minPair = '';
for (let i = 0; i < BUILDING_REGISTRY.length; i++)
  for (let j = i + 1; j < BUILDING_REGISTRY.length; j++) {
    const sep = obbSeparation(BUILDING_REGISTRY[i], BUILDING_REGISTRY[j]);
    if (sep < minSep) { minSep = sep;
      minPair = `${BUILDING_REGISTRY[i].id} x ${BUILDING_REGISTRY[j].id}`; }
  }
chk('building registry pairs all separated', minSep > 0,
  `min ${minSep.toFixed(2)}m (${minPair})`);
const enterable = BUILDING_REGISTRY.filter(b => b.enterable).map(b => b.id);
console.log(`INFO enterable buildings: ${enterable.join(', ')}; ` +
  `${BUILDING_REGISTRY.length - enterable.length} composite-collider houses ` +
  `(Drive44 w10: wall/porch/posts hard, veranda steppable, no door gap)`);

// --- Water on foot: depth slows, never walls; measure the trap feel.
chk('johad centre depth 1.00m', Math.abs(waterDepthAt(20, 40) - 1) < .01,
  waterDepthAt(20, 40).toFixed(2));
chk('canal centre depth ~0.62m', waterDepthAt(20, 1.12) > .55
  && waterDepthAt(20, 1.12) < .7, waterDepthAt(20, 1.12).toFixed(2));
const walkOut = (x0: number, z0: number, dx: number, dz: number,
    dist: number, cap: number) => {
  let x = x0, z = z0, v = 0, t = 0;
  while (Math.hypot(x - x0, z - z0) < dist && t < 180) {
    const target = cap * wadeFactor(waterDepthAt(x, z));
    v += Math.max(-9 / 60, Math.min(6 / 60, target - v));
    x += dx * v / 60; z += dz * v / 60; t += 1 / 60;
  }
  return t;
};
const johadWalk = walkOut(20, 40, 1, 0, 11, 1.6);
const johadSprint = walkOut(20, 40, 1, 0, 11, 4.6);
const canalWalk = walkOut(20, 1.12, 0, 1, 6.9, 1.6);
console.log(`WARN johad centre->shore+ (11m east): walk ` +
  `${johadWalk.toFixed(1)}s, sprint ${johadSprint.toFixed(1)}s; ` +
  `canal centre->bank (6.9m): walk ${canalWalk.toFixed(1)}s. ` +
  `No slope/mud term on foot: shore clay mud=${mudDepthAt(28.4, 40).toFixed(2)} ` +
  `depth=${waterDepthAt(28.4, 40).toFixed(2)} still wade=` +
  `${wadeFactor(waterDepthAt(28.4, 40)).toFixed(2)} (full speed in clay)`);
chk('water never walls hero (walk-out finite, wade floor >0)',
  johadWalk < 60 && wadeFactor(3) > 0,
  `wade(1m)=${wadeFactor(1).toFixed(2)} walk cap=` +
  `${(1.6 * wadeFactor(1)).toFixed(2)}m/s`);
chk('johad bed below water (feet -1.35, surface -0.35)',
  Math.abs(heightAt(20, 40) + 1.35) < .02, heightAt(20, 40).toFixed(2));

// --- Drive36 w04: sacred peepal stack (probe FAIL tree-88 x ring/
// shrine). Ring r1.65 top .39, shrine dx1.25 hw.38 (testLoop
// peepal-ring), whitewash visual r<=.76, hero r.35.
chk('sacred peepal collider = whitewash r.76, y0 = ring top .39',
  SACRED_PEEPAL_COLLIDER.r === .76 && SACRED_PEEPAL_COLLIDER.y0 === .39);
chk('sacred peepal clears shrine inner edge (.87)',
  SACRED_PEEPAL_COLLIDER.r < 1.25 - .38,
  `clearance=${(1.25 - .38 - SACRED_PEEPAL_COLLIDER.r).toFixed(2)}m`);
chk('hero can stand on peepal ring (push dist < ring r1.65)',
  SACRED_PEEPAL_COLLIDER.r + .35 < 1.65,
  `annulus ${(SACRED_PEEPAL_COLLIDER.r + .35).toFixed(2)}..1.65`);

// --- Drive36 w04 gate (tester B2): discrete 60Hz centre tunnelling
// through dakghar:postbox (0.64 wide) is arithmetically impossible
// while displacement/substep < overlap window 0.64+2r. FOOTPRINT r
// mirrors main.ts. Future speed/thinner collider breaks this loudly.
const FP_R = { pickup: .95, cycle: .32, tractor: .95, scooter: .35,
  auto: .75, truck: 1.1 } as const;
for (const id of Object.keys(FP_R) as (keyof typeof FP_R)[]) {
  const travel = SPECS[id].maxKmh / 3.6 / 60;
  chk(`${id} substep travel < postbox overlap window`,
    travel < .64 + 2 * FP_R[id],
    `${travel.toFixed(3)}m < ${(.64 + 2 * FP_R[id]).toFixed(2)}m ` +
    `@${SPECS[id].maxKmh}km/h`);
}

console.log(fail ? `drive35Colliders: ${fail} FAIL` : 'drive35Colliders: ALL PASS');
process.exit(fail ? 1 : 0);
