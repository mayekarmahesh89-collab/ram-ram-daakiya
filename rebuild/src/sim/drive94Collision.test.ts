// Drive94 lane COLLISION (Ratin: small white rocks/cones not walls,
// houses not walls rear tyres mount porch, bridge no invisible
// wall, momentum collisions, truck enters farm). Census of the
// shipped registry (buildWorld manifest, 1121 colliders x
// obstacleResponse, rear axle) at Drive93 b18c09d9: truck/pickup
// rollover 514 / push 116 / block 320, scooter block 536 — the
// Drive59-91 laws hold; remaining low blocks were mostly honest
// (parapets, walls, peepal ring, handpump/postbox, large boulders
// for light gaadi, bund for light gaadi). Worst remaining walls:
//  1. DOOR LEAVES: 14 hinged leaves untagged hard wood (hd .05,
//     leaf .84-1.72m) dead-stopped every gaadi incl. 11t bus —
//     mount the porch, meet a house wall. Now role 'doorleaf':
//     >=900kg snaps it (porchpost mass/scrub), light gaadi solid.
//  2. UNTAGGED LOOSE PROPS: chaupal moodha/hookah/chai-tray/lota
//     + house/haveli/far-hut charpai/trunk/chauki/matka blocked
//     even a bus (woven stool, clay pot). Tagged 'smallprop';
//     caps widened to shipped band only (span 1.05 hookah, long-
//     thin .55 haveli charpai; dung 1.2/handpump 1.43/haystack
//     thin 1.69 stay walls).
// Registry-drive traces below use the real registryContacts law.
// Run: node --experimental-strip-types src/sim/drive94Collision.test.ts
declare const process: any;
// @ts-ignore node builtin
import { readFileSync } from 'node:fs';
import { register, registryContacts, VEHICLE_STEP_OVER_M,
  visualBounds } from '../world/colliders.ts';
import { obstacleResponse, scrubFx } from './obstacle.ts';
import type { VehicleId } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const tl = readFileSync(new URL('../world/testLoop.ts', import.meta.url), 'utf8');
const bd = readFileSync(new URL('../world/buildings.ts', import.meta.url), 'utf8');
const hi = readFileSync(new URL('../world/houseInterior.ts', import.meta.url), 'utf8');
const fh = readFileSync(new URL('../world/farHuts.ts', import.meta.url), 'utf8');
const mn = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
chk('doorleaf role wired in main addHouseDoor',
  mn.includes("role: 'doorleaf'"));
chk('chaupal smallprop tags pinned',
  (tl.match(/role: 'smallprop'/g) ?? []).length >= 9,
  `sites=${(tl.match(/role: 'smallprop'/g) ?? []).length}`);
chk('house + far-hut furniture tags pinned',
  // House charpai/trunk/matka moved from buildings.ts into
  // houseInterior.ts (still 3). Far-hut stays 3. Count both.
  (bd.match(/role: 'smallprop'/g) ?? []).length
    + (hi.match(/role: 'smallprop'/g) ?? []).length === 3
  && (fh.match(/role: 'smallprop'/g) ?? []).length === 3
  && tl.includes('role: sp.role'));

// --- Classification truth table (shipped sizes) ---
const leaf = { cls: 'hard', y0: .3, y1: 2.22, footprintR: .58,
  thinM: .05, material: 'wood', role: 'doorleaf' }; // house leaf 1.16x1.92
const haveliLeaf = { ...leaf, y0: .34, y1: 3.12, footprintR: .42 };
const dakLeaf = { ...leaf, y0: .14, y1: 2.34, footprintR: .86 };
for (const id of ['sedan', 'pickup', 'tractor', 'truck', 'bus',
    'ptruck', 'thar', 'rpickup', 'lorry'] as const)
  chk(`${id} door leaf snaps (push, scrub>0)`,
    obstacleResponse(id, leaf).response === 'push'
    && obstacleResponse(id, leaf).scrub > 0
    && obstacleResponse(id, haveliLeaf).response === 'push'
    && obstacleResponse(id, dakLeaf).response === 'push');
for (const id of ['cycle', 'scooter', 'bike', 'auto'] as const)
  chk(`${id} door leaf still solid`, obstacleResponse(id, leaf).response === 'block');
chk('mis-tagged wall still blocks bus (thin/fp/span caps)',
  obstacleResponse('bus', { ...leaf, thinM: .14, footprintR: 4 }).response === 'block'
  && obstacleResponse('bus', { ...leaf, y1: 3.4 }).response === 'block'
  && obstacleResponse('bus', { ...leaf, role: undefined }).response === 'block');
chk('doorleaf snap FX burst', scrubFx(leaf, 'push', 8)?.intervalS === .6);

const props: [string, object][] = [
  ['moodha .42/r.30 cane', { cls: 'climbable', y0: .32, y1: .74, footprintR: .3, thinM: .3, material: 'cane', role: 'smallprop' }],
  ['hookah .97/r.42 brass', { cls: 'hard', y0: .32, y1: 1.29, footprintR: .42, thinM: .42, material: 'brass', role: 'smallprop' }],
  ['chai-tray .36/r.30', { cls: 'hard', y0: .32, y1: .68, footprintR: .3, thinM: .3, material: 'brass', role: 'smallprop' }],
  ['lota .27/r.14 iron', { cls: 'hard', y0: .32, y1: .59, footprintR: .14, thinM: .14, material: 'iron', role: 'smallprop' }],
  ['matka .60 mud (far s1.05)', { cls: 'hard', y0: .13, y1: .76, footprintR: .36, thinM: .25, material: 'mud', role: 'smallprop' }],
  ['house charpai', { cls: 'climbable', y0: .29, y1: .73, footprintR: 1.12, thinM: .5, material: 'wood', role: 'smallprop' }],
  ['haveli charpai thin.52', { cls: 'climbable', y0: .4, y1: .95, footprintR: 1.145, thinM: .52, material: 'wood', role: 'smallprop' }],
  ['house trunk', { cls: 'hard', y0: .29, y1: .97, footprintR: .83, thinM: .34, material: 'wood', role: 'smallprop' }],
];
for (const [name, c] of props)
  for (const id of ['scooter', 'sedan', 'pickup', 'truck', 'bus'] as const) {
    const r = obstacleResponse(id, c as never, 3);
    chk(`${id} ${name}: push not wall`, r.response === 'push' && r.scrub > 0,
      `scrub@3=${r.scrub.toFixed(3)}`);
  }
// Honest solids unchanged.
chk('dung 1.2 / handpump 1.43 / haystack thin1.69 stay walls (bus)',
  obstacleResponse('bus', { cls: 'hard', y0: 0, y1: 1.2, footprintR: 1.19, thinM: .45, material: 'dung', role: 'smallprop' }).response === 'block'
  && obstacleResponse('bus', { cls: 'hard', y0: 0, y1: 1.43, footprintR: .71, thinM: .42, material: 'iron', role: 'smallprop' }).response === 'block'
  && obstacleResponse('bus', { cls: 'hard', y0: 0, y1: .9, footprintR: 1.69, thinM: 1.69, material: 'straw', role: 'smallprop' }).response === 'block');
chk('house wall / parapet / peepal ring still block bus',
  obstacleResponse('bus', { cls: 'hard', y0: 0, y1: 2.838, footprintR: 6.26, thinM: .09, material: 'brick' }).response === 'block'
  && obstacleResponse('bus', { cls: 'hard', y0: .1, y1: .88, footprintR: 5.55, thinM: .25, material: 'concrete', role: 'parapet' }).response === 'block'
  && obstacleResponse('bus', { cls: 'steppable', y0: 0, y1: .39, footprintR: 1.65, thinM: 1.65, material: 'brick' }, undefined, 'rear').response === 'block');

// --- Registry drive: real contacts, footprint circles, push-out ---
type Shape = Parameters<typeof visualBounds>[0];
const reg = (id: string, x: number, z: number, shape: Shape,
  y0: number, y1: number, cls: string, material: string, o: object = {}) =>
  register({ id, x, z, shape, y0, y1, cls: cls as never, material,
    visual: { bounds: visualBounds(shape, x, z), src: 'drive94' }, ...o });
const obb = (hw: number, hd: number): Shape => ({ kind: 'obb', hw, hd, rot: 0 });
const circ = (r: number): Shape => ({ kind: 'circle', r });
const cap = (ax: number, az: number, bx: number, bz: number, r: number): Shape =>
  ({ kind: 'capsule2d', ax: ax - (ax + bx) / 2, az: az - (az + bz) / 2,
     bx: bx - (ax + bx) / 2, bz: bz - (az + bz) / 2, r });
// Bridge x=0, porch x=400, rock x=300, bund x=500, door x=600,
// chaupal props x=700, cone x=800 (shipped specs, spaced apart).
reg('bridge:deck', 0, 0, obb(4.45, 5.3), 0, .1, 'steppable', 'concrete', { stepUp: .35 });
for (const e of [-1, 1]) {
  reg(`bridge:parapet-${e}`, e * 4.35, 0, cap(e * 4.35, -5.3, e * 4.35, 5.3, .25),
    .1, .88, 'hard', 'concrete', { role: 'parapet' });
  for (const zs of [-1, 1]) {
    reg(`bridge:abutment-${e},${zs}`, e * 4.45, zs * 4.95, obb(.35, .425),
      -.52, -.02, 'hard', 'concrete');
    const dx = e * .52, dz = zs * .855, wx = e * 4.65 + dx * 1.45, wz = zs * 5.05 + dz * 1.45;
    reg(`bridge:wingwall-${e},${zs}`, wx, wz,
      cap(wx - dx * 1.55, wz - dz * 1.55, wx + dx * 1.55, wz + dz * 1.55, .22),
      -.34, .3, 'hard', 'concrete');
  }
}
reg('house:veranda', 400.655, -3.56, obb(5.535, .96), 0, .286, 'steppable', 'concrete', { stepUp: .35 });
reg('house:wall-back-e', 402.087, -2.46, obb(3.997, .14), 0, 2.838, 'hard', 'brick');
reg('stone:stone', 300, 0, circ(.21 / .87), 0, .21, 'steppable', 'stone', { stepUp: .35 });
reg('field:bund', 500, 0, cap(490, 0, 510, 0, .85), 0, .34, 'steppable', 'earth', { stepUp: .35 });
reg('door:house:leaf-0', 600, 0, obb(.58, .05), .3, 2.22, 'hard', 'wood', { role: 'doorleaf' });
reg('chaupal-detail:moodha-0', 700, 0, circ(.3), .32, .74, 'climbable', 'cane',
  { stepUp: .45, role: 'smallprop' });
reg('chaupal-detail:hookah', 710, 0, circ(.42), .32, 1.29, 'hard', 'brass', { role: 'smallprop' });
reg('cone-0:cone', 800, 0, circ(.32), 0, .75, 'pushable', 'plastic', { vehiclePushable: true });

const FOOT: Record<string, { half: number; r: number }> = {
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 }, bus: { half: 3.31, r: 1.25 },
  ptruck: { half: 2.44, r: 1.22 }, thar: { half: 1.1, r: .96 },
  rpickup: { half: 1.35, r: 1.02 }, willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 } }; // Drive95
const offs = (half: number, r: number) => {
  const k = Math.max(2, Math.ceil(2 * half / (.75 * r))), o: number[] = [];
  for (let i = 0; i <= k; i++) o.push(half - 2 * half * i / k);
  return o;
};
function drive(id: VehicleId, x: number, z0: number, z1: number,
  axle: 'front' | 'rear' = 'front', speed = 3) {
  const fp = FOOT[id];
  let cx = x, z = z0;
  const blocks = new Set<string>(), knocks = new Set<string>();
  let scrub = 0;
  const dir = Math.sign(z1 - z0), steps = Math.ceil(Math.abs(z1 - z0) / .02);
  for (let s = 0; s < steps; s++) {
    z += dir * .02;
    for (let pass = 0; pass < 12; pass++) {
      let pushed = false;
      for (const off of offs(fp.half, fp.r)) {
        const cs = registryContacts(cx, z + off, fp.r, undefined, 1.7, {
          stepOverM: VEHICLE_STEP_OVER_M, vehicle: id, vehicleAxle: axle,
          vehicleSpeed: speed, vehicleTravel: { x: 0, z: dir },
          onScrub: () => { scrub++; },
          onPushable: (cid: string) => { knocks.add(cid); } });
        if (cs[0]) { blocks.add(cs[0].id);
          cx += cs[0].nx * cs[0].pen; z += cs[0].nz * cs[0].pen; pushed = true; }
      }
      if (!pushed) break;
    }
  }
  return { x: cx, z, blocks: [...blocks], knocks: [...knocks], scrub };
}
// Ratin list re-proof: bridge / porch / rock / farm bund / cone.
for (const id of Object.keys(FOOT) as VehicleId[]) {
  const b = drive(id, 0, -12, 12);
  chk(`${id} crosses bridge, no invisible wall`, b.z > 11.9 && !b.blocks.length,
    `z=${b.z.toFixed(2)} ${b.blocks}`);
  const r = drive(id, 300, -3, 3);
  chk(`${id} small white rock h.21 not a wall`, r.z > 2.9 && !r.blocks.length && r.scrub > 0);
  const c = drive(id, 800, -4, 4);
  chk(`${id} cone knocked, not a wall`, c.z > 3.9 && !c.blocks.length
    && c.knocks.includes('cone-0:cone'));
}
for (const id of ['pickup', 'truck', 'tractor', 'bus'] as const) {
  const on = drive(id, 402.2, -10, -1, 'rear', 1.5);
  chk(`${id} rear tyres mount porch, wall stops it`,
    on.blocks.includes('house:wall-back-e') && !on.blocks.includes('house:veranda'),
    `z=${on.z.toFixed(2)} ${on.blocks}`);
  const off = drive(id, 402.2, on.z, -11, 'front', 1.5);
  chk(`${id} drives forward off porch (no exit trap)`,
    off.z < -10.9 && !off.blocks.includes('house:veranda'), `z=${off.z.toFixed(2)}`);
  const f = drive(id, 500, -4, 4, 'front', 2);
  chk(`${id} enters farm over bund .34`, f.z > 3.9 && !f.blocks.length && f.scrub > 0,
    `z=${f.z.toFixed(2)} ${f.blocks}`);
}
// New: door leaf + chaupal props crossed, light gaadi door-solid.
for (const id of ['sedan', 'pickup', 'truck', 'bus'] as const) {
  const d = drive(id, 600, -4, 4);
  chk(`${id} through door leaf (snap+scrub, not wall)`,
    d.z > 3.9 && !d.blocks.length && d.scrub > 0, `z=${d.z.toFixed(2)} ${d.blocks}`);
}
for (const id of ['scooter', 'auto'] as const) {
  const d = drive(id, 600, -4, 4);
  chk(`${id} door leaf still solid`, d.z < 0 && d.blocks.includes('door:house:leaf-0'));
}
for (const id of ['scooter', 'sedan', 'pickup', 'truck', 'bus'] as const) {
  const m = drive(id, 700, -3, 3);
  const h = drive(id, 710, -3, 3);
  chk(`${id} moodha + hookah shoved aside, not walls`,
    m.z > 2.9 && h.z > 2.9 && !m.blocks.length && !h.blocks.length
    && m.scrub > 0 && h.scrub > 0, `m=${m.z.toFixed(2)} h=${h.z.toFixed(2)}`);
}
chk('hero door leaf + moodha solid (no vehicle law)',
  registryContacts(600, 0, .35, .3, 1.7, {})[0]?.id === 'door:house:leaf-0'
  && registryContacts(700, 0, .35, .32, 1.7, {})
    .some(c => c.id === 'chaupal-detail:moodha-0'));

for (const id of ['cycle', 'scooter', 'sedan', 'pickup', 'tractor',
    'truck', 'bus', 'ttruck'] as const)
  chk(`${id} haveli floor skin rollover, no scrub`,
    obstacleResponse(id, { cls: 'steppable', y0: .34, y1: .40,
      footprintR: 7.65, material: 'mud' }).response === 'rollover'
    && obstacleResponse(id, { cls: 'steppable', y0: .34, y1: .40,
      footprintR: 7.65, material: 'mud' }).scrub === 0);
chk('thick stacked slab still blocks pickup',
  obstacleResponse('pickup', { cls: 'steppable', y0: .34, y1: .60,
    footprintR: 7.65, material: 'mud' }).response === 'block');
console.log(fails ? `drive94Collision: ${fails} FAIL` : 'drive94Collision: ALL PASS');
process.exit(fails ? 1 : 0);
