// haveliCompound.test.ts — Drive126 enterable proof (model level).
// Door-graph BFS outside->every room, capsule clearance at every
// door, stair support chain, per-room camera selection, ladder/
// roof hole, six house variants, porch-ramp vehicle truth table.
// NOT feel proof: Chrome walk/drive + screenshots still required.
// Run: node --experimental-strip-types src/world/haveliCompound.test.ts
declare const process: any;
import { ROOMS, ALL_DOORS, UPPER_DOORS, ALL_WALLS, SUPPORTS,
  HAVELI_LEAVES, FLOOR_Y, UPPER_Y, circleClear } from './haveli2.ts';
import { haveliRoomAt } from './dakghar.ts';
import { ladderByBuilding, roofYAt } from './ladders.ts';
import { HOUSES, HOUSE_VARIANTS, HOUSE_INNER,
  houseVariantColliders, houseInteriorBoxesFor }
  from './houseInterior.ts';
import { HOUSE_COLLIDERS } from './buildings.ts';
import { obstacleResponse } from '../sim/obstacle.ts';
import { platformLiftAt } from '../sim/rockBump.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
// 1. Door graph: every room reachable from outside on foot.
{
  const adj = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  };
  for (const d of ALL_DOORS) link(d.from, d.to);
  const seen = new Set(['outside']), q = ['outside'];
  while (q.length) for (const n of adj.get(q.pop()!) ?? [])
    if (!seen.has(n)) { seen.add(n); q.push(n); }
  for (const r of ROOMS)
    chk(`reachable ${r.id}`, seen.has(r.id));
  chk('courtyard+gallery reachable',
    seen.has('courtyard') && seen.has('gallery'));
}
// 2. Capsule (r=.35 hero) clear at every door centre, both floors:
// ground doors vs ground walls, upper doors vs upper walls.
for (const d of ALL_DOORS) {
  const upper = UPPER_DOORS.includes(d);
  const walls = ALL_WALLS.filter(w => upper
    ? w.y0 >= UPPER_Y - .01 : w.y1 <= UPPER_Y + .01);
  chk(`door clear ${d.id}`, circleClear(d.x, d.z, .35, walls),
    `at ${d.x},${d.z}`);
}
// 3. Stair chain: 16 treads + landing, tops monotonic, riser<=.35,
// flight2 top meets gallery slab top.
{
  // Support ids are stair-f1-*/stair-f2-* in haveli2.ts (8+8);
  // the old 'tread-' filter matched nothing and faked 0 treads.
  const treads = SUPPORTS.filter(s => /^stair-f[12]-/.test(s.id))
    .sort((a, b) => a.y1 - b.y1);
  const landing = SUPPORTS.find(s => s.id === 'stair-landing')!;
  const gallery = SUPPORTS.find(s => s.id === 'gallery-w')!;
  chk('16 treads', treads.length === 16, `${treads.length}`);
  let prev = FLOOR_Y, maxRise = 0;
  for (const t of [...treads.slice(0, 8), landing,
      ...treads.slice(8), gallery]) {
    maxRise = Math.max(maxRise, t.y1 - prev); prev = t.y1;
  }
  chk('stair risers <= .35, tops at gallery',
    maxRise <= .35 && Math.abs(gallery.y1 - UPPER_Y) < .001,
    `maxRise=${maxRise.toFixed(3)}`);
  // 12 = 11 original + back-1-west partition leaf (red-fix).
  chk('12 ground room leaves', HAVELI_LEAVES.length === 12);
}
// 4. Camera room selection by floor; courtyard/gallery = chase.
chk('ground baithak clamp', haveliRoomAt(-6, 40, .4)?.id === 'baithak');
chk('upper baithak clamp', haveliRoomAt(-6, 40, 3.51)?.id === 'upper-baithak');
chk('courtyard chase (null)', haveliRoomAt(-2, 36, .4) === null);
chk('gallery chase (null)', haveliRoomAt(-6.1, 36, 3.51) === null);
// 5. Ladder outside compound; roof hole over courtyard.
{
  const lad = ladderByBuilding('haveli')!;
  chk('ladder base outside back wall',
    lad.baseL[1] < -9.5, `${lad.baseL}`);
  chk('roof hole over courtyard', roofYAt(lad, 0, -2.5) === null);
  chk('roof solid over back range', roofYAt(lad, 5.5, -8) !== null);
}
// 6. Six houses: distinct variants, partition gap clear / wall hard.
{
  const keys = new Set(Object.values(HOUSE_VARIANTS).map(v =>
    `${v.px}|${v.doorZ}|${v.mirror}|${v.accent}`));
  chk('6 distinct house variants', keys.size === 6);
  for (const b of HOUSES) {
    const v = HOUSE_VARIANTS[b.id];
    const cols = houseVariantColliders(b);
    const inPart = (lx: number, lz: number) => cols.some(c =>
      c.name.startsWith('variant-partition') && c.cls === 'hard'
      && Math.abs(lx - c.cx) < c.hw! && Math.abs(lz - c.cz) < c.hd!);
    chk(`${b.id} partition door gap clear`,
      !inPart(v.px, v.doorZ));
    // Probe the midpoint of the longer partition segment inside
    // HOUSE_INNER z[-2.32,3.37]; the old fixed -2.5 probe sat
    // OUTSIDE the house for every doorZ>0 variant (false FAIL).
    const segA: [number, number] = [HOUSE_INNER.minZ, v.doorZ - .5];
    const segB: [number, number] = [v.doorZ + .5, HOUSE_INNER.maxZ];
    const seg = segA[1] - segA[0] > segB[1] - segB[0] ? segA : segB;
    chk(`${b.id} partition wall hard`,
      inPart(v.px, (seg[0] + seg[1]) / 2));
    chk(`${b.id} variant boxes > shared`,
      houseInteriorBoxesFor(b).length > 40);
  }
  chk('front door gap in shared colliders',
    !HOUSE_COLLIDERS.some(c => c.cls === 'hard' && c.cz > 3.2
      && Math.abs(c.cx + 2.17) < (c.hw ?? 0)));
}
// 7. Porch-ramp truth table: light vehicles mount authored tiers,
// still blocked by the square .286 veranda away from the bay.
{
  const bay = { cls: 'steppable', material: 'concrete',
    y0: 0, y1: .286, role: 'porch-ramp', footprintR: 1.5 };
  const square = { cls: 'steppable', material: 'concrete',
    y0: 0, y1: .286, footprintR: 1.5 };
  for (const id of ['scooter', 'auto', 'sedan', 'cycle', 'bike'] as const) {
    chk(`${id} mounts porch bay`,
      obstacleResponse(id, bay).response === 'rollover');
    chk(`${id} blocked square veranda`,
      obstacleResponse(id, square).response === 'block');
    const lift = platformLiftAt(id,
      [{ x: 0, z: 0, hw: 1.37, hd: .65, rot: 0, y0: 0, y1: .286,
        material: 'concrete', cls: 'steppable', role: 'porch-ramp' }],
      0, 0, .3);
    chk(`${id} tyre lifts on bay`, lift > .1, `lift=${lift.toFixed(3)}`);
  }
  // Haveli plinth bay top .34 riser .127: scooter honestly blocked,
  // sedan mounts. Chabutra tiers .107/.213/.32 all mount.
  const plinth = { ...bay, y1: .34 };
  chk('scooter blocked haveli plinth bay',
    obstacleResponse('scooter', plinth).response === 'block');
  chk('sedan mounts haveli plinth bay',
    obstacleResponse('sedan', plinth).response === 'rollover');
}
console.log(fail ? `haveliCompound: ${fail} FAIL`
  : 'haveliCompound: all PASS');
process.exit(fail ? 1 : 0);
