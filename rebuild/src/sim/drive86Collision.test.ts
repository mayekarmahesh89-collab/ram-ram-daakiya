// Drive86 lane COLLISION (Ratin: bridge wall/stuck, small white
// rocks still walls, cones/objects not walls, rear tyres mount the
// porch, collisions everything realistic, enter every house/drive
// every car). Audit at HEAD 1d63808: bridge abutment (Drive79),
// small-stone bump band (Drive79/81), cone knock (Drive59/62) and
// porch rear mount (Drive72/79/82) already held in classification;
// three holes remained and are fixed here:
//  1. PORCH EXIT TRAP: platform axle cap applied to every circle
//     overlapping the veranda, so pickup/truck/rpickup reversing ON
//     (rear cap .298>.286) met a wall driving forward OFF (front
//     cap .248). Descending law (obstacle.ts): contact normal with
//     travel = leaving/already-on = rollover; normal against
//     travel = mounting, cap unchanged.
//  2. NPC CONE PIN: villagers had no onPushable, so a 3kg cone was
//     a solid wall for them (hero/gaadi/horse knock it). NPCs now
//     knock cones only; declined knock (crate/sacks) stays solid.
//  3. MILESTONE GHOST: the 6 whitewashed milestone stones (.42x.78
//     x.3, top +.69) had NO collider — every actor ghosted through
//     the white rock. Registered hard concrete in main.ts.
// This test traces the REAL registryContacts law (footprint
// circles, push-out, step-over, axle, travel, knock) end to end,
// not a re-model. Specs mirror testLoop.ts/buildings.ts/main.ts;
// source asserts pin them so the trace cannot drift silently.
// Run: node --experimental-strip-types src/sim/drive86Collision.test.ts
declare const process: any;
// @ts-ignore node builtin, no @types/node in this repo
import { readFileSync } from 'node:fs';
import { registry, register, registryContacts, VEHICLE_STEP_OVER_M,
  visualBounds } from '../world/colliders.ts';
import { obstacleResponse } from './obstacle.ts';
import { makeProp, knockProp, stepProp } from './roadProps.ts';
import { isClimbContact } from '../world/stepUp.ts';
import type { VehicleId } from './vehicles.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const tl = readFileSync(new URL('../world/testLoop.ts', import.meta.url), 'utf8');
const bd = readFileSync(new URL('../world/buildings.ts', import.meta.url), 'utf8');
const mn = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
// Source pins: registered sizes this trace mirrors.
chk('bridge parapet/abutment stubs pinned',
  tl.includes("regCapsule(`${g}:parapet-${e}`, bx + e * 4.35, -5.15, bx + e * 4.35, 5.15,")
  && tl.includes("regObb(`${g}:abutment-${e},${zs}`, bx + e * 4.45, zs * 4.95,"));
chk('culvert parapet pinned', tl.includes("regCapsule(`culvert:parapet-${e}`, CULVERT_X + e * 2.2,"));
chk('stone small/large census pinned',
  tl.includes("const large = stones % 14 === 13;")
  && tl.includes("shape: { kind: 'circle', r: 1 }, y0: 0, y1: .87,"));
chk('cone pushable pinned',
  tl.includes("[{ name: 'cone', shape: { kind: 'circle', r: CONE_R }, y0: 0, y1: .75,"));
chk('house veranda/wall/post pinned',
  // Porch was one 11m slab (cx 0.655 hw 5.535). Shipped split:
  // open bay + solid slab + wall return, same step height.
  bd.includes("{ name: 'veranda', cx: 2.515, cz: -3.56, hw: 3.675, hd: 0.96,")
  && bd.includes("y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete'")
  && bd.includes("{ name: 'wall-back-w', cx: -4.7925, cz: -2.46, hw: 1.6425, hd: 0.14,")
  && bd.includes("name: `veranda-post-${i}`"));
chk('milestone collider registered (was ghost)',
  mn.includes("registry.register({ id: `milestone-${i}`")
  && mn.includes("cls: 'hard', material: 'concrete',"));
chk('travel + NPC cone wired in main',
  mn.includes('vehicleTravel:') && mn.includes("id.endsWith(':cone')"));

// --- Registry mirroring shipped specs (local frames, spaced apart) ---
type Shape = Parameters<typeof visualBounds>[0];
const reg = (id: string, x: number, z: number, shape: Shape,
  y0: number, y1: number, cls: string, material: string, o: object = {}) =>
  register({ id, x, z, shape, y0, y1, cls: cls as never,
    material, visual: { bounds: visualBounds(shape, x, z), src: 'drive86' }, ...o });
const obb = (hw: number, hd: number, rot = 0): Shape => ({ kind: 'obb', hw, hd, rot });
const circ = (r: number): Shape => ({ kind: 'circle', r });
const cap = (ax: number, az: number, bx: number, bz: number, r: number): Shape =>
  ({ kind: 'capsule2d', ax: ax - (ax + bx) / 2, az: az - (az + bz) / 2,
     bx: bx - (ax + bx) / 2, bz: bz - (az + bz) / 2, r });
// Bridge at x=0 (testLoop: deck hw4.45 hd5.3 top.10, parapet cap
// r.25 @|dx|4.35 y[.10,.88], abutment stubs, wing walls).
reg('bridge-e:deck', 0, 0, obb(4.45, 5.3), 0, .1, 'steppable', 'concrete', { stepUp: .35 });
for (const e of [-1, 1]) {
  reg(`bridge-e:parapet-${e}`, e * 4.35, 0, cap(e * 4.35, -5.3, e * 4.35, 5.3, .25),
    .1, .88, 'hard', 'concrete', { role: 'parapet' });
  for (const zs of [-1, 1]) {
    reg(`bridge-e:abutment-${e},${zs}`, e * 4.45, zs * 4.95, obb(.35, .425),
      -.52, -.02, 'hard', 'concrete');
    const dx = e * .52, dz = zs * .855;
    const wx = e * 4.65 + dx * 1.45, wz = zs * 5.05 + dz * 1.45;
    reg(`bridge-e:wingwall-${e},${zs}`, wx, wz,
      cap(wx - dx * 1.55, wz - dz * 1.55, wx + dx * 1.55, wz + dz * 1.55, .22),
      -.34, .3, 'hard', 'concrete');
  }
}
// Culvert at x=100 (deck hw2.2, parapet r.21 @|dx|2.2 inner 1.99).
reg('culvert:deck', 100, .2, obb(2.2, 6.5), 0, .1, 'steppable', 'concrete', { stepUp: .35 });
for (const e of [-1, 1])
  reg(`culvert:parapet-${e}`, 100 + e * 2.2, .2,
    cap(100 + e * 2.2, -5.2, 100 + e * 2.2, 5.6, .21), .1, .605, 'hard', 'concrete',
    { role: 'parapet' });
// Cone x=200, crate x=210, milestone x=220 (main.ts measured box).
reg('cone-0:cone', 200, 0, circ(.32), 0, .75, 'pushable', 'plastic', { vehiclePushable: true });
reg('crate@210,0:crate', 210, 0, obb(.43, .43), 0, .64, 'climbable', 'wood',
  { vehiclePushable: true, knockable: true, stepUp: .64 });
reg('milestone-0', 220, 0, obb(.21, .15), -.03, .75, 'hard', 'concrete', { role: 'milestone' }); // Drive87 heavy-push role
// Stones x=300.. (h=.87*sc; small sc<=.24 h<=.21, large h.26-.33).
for (const [i, h] of [.06, .14, .21, .26, .33].entries())
  reg(`stone-${i}:stone`, 300 + i * 10, 0, circ(h / .87), 0, h, 'steppable', 'stone',
    { stepUp: .35 });
// House at x=400 (buildings.ts HOUSE_COLLIDERS veranda/walls/posts).
reg('house:veranda', 400.655, -3.56, obb(5.535, .96), 0, .286, 'steppable', 'concrete',
  { stepUp: .35 });
reg('house:wall-back-e', 402.087, -2.46, obb(3.997, .14), 0, 2.838, 'hard', 'brick');
reg('house:wall-back-w', 395.2075, -2.46, obb(1.6425, .14), 0, 2.838, 'hard', 'brick');
for (const [i, cx] of [.85, 3.53, 5.97].entries())
  reg(`house:veranda-post-${i}`, 400 + cx, -4.375, circ(.06), .286, 2.407, 'hard', 'wood', { role: 'porchpost' }); // Drive89

const FOOT: Record<VehicleId, { half: number; r: number }> = { // main.ts
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 }, bus: { half: 3.31, r: 1.25 },
  ptruck: { half: 2.44, r: 1.22 }, thar: { half: 1.1, r: .96 },
  rpickup: { half: 1.35, r: 1.02 }, willys: { half: .85, r: .90 },
  ttruck: { half: 3.19, r: 1.27 } }; // Drive95 main FOOTPRINT
const ALL = Object.keys(FOOT) as VehicleId[];
const offs = (half: number, r: number) => { // sim/collision.ts law
  const k = Math.max(2, Math.ceil(2 * half / (.75 * r))), o: number[] = [];
  for (let i = 0; i <= k; i++) o.push(half - 2 * half * i / k);
  return o;
};
/** Drive centre along z at constant intent, main.ts resolve law:
 *  footprint circles, deepest push-out, 12 passes, step-over,
 *  axle by travel, scrub/knock recorded. Returns end + blockers. */
function drive(id: VehicleId, x: number, z0: number, z1: number,
  axle: 'front' | 'rear' = 'front', speed = 3) {
  const fp = FOOT[id];
  let cx = x, z = z0;
  const blocks = new Set<string>(), knocks = new Set<string>();
  let scrubEvents = 0;
  const dir = Math.sign(z1 - z0), steps = Math.ceil(Math.abs(z1 - z0) / .02);
  for (let s = 0; s < steps; s++) {
    z += dir * .02;
    for (let pass = 0; pass < 12; pass++) {
      let pushed = false;
      for (const off of offs(fp.half, fp.r)) {
        const cs = registryContacts(cx, z + off, fp.r, undefined, 1.7, {
          stepOverM: VEHICLE_STEP_OVER_M, vehicle: id, vehicleAxle: axle,
          vehicleSpeed: speed, vehicleTravel: { x: 0, z: dir },
          onScrub: () => { scrubEvents++; },
          onPushable: (cid: string) => { knocks.add(cid); } });
        if (cs[0]) {
          blocks.add(cs[0].id);
          cx += cs[0].nx * cs[0].pen; z += cs[0].nz * cs[0].pen; pushed = true;
        }
      }
      if (!pushed) break;
    }
  }
  return { x: cx, z, blocks: [...blocks], knocks: [...knocks], scrubEvents };
}

// --- 1. Bridge + culvert drivable end to end, every gaadi ---
for (const id of ALL) for (const lat of [-2, 0, 2]) {
  const r = drive(id, lat, -12, 12);
  chk(`${id} bridge lat${lat} crosses end-to-end`,
    r.z > 11.9 && r.blocks.length === 0, `z=${r.z.toFixed(2)} ${r.blocks}`);
}
for (const id of ALL) for (const lat of [0, .7]) {
  const r = drive(id, 100 + lat, -12, 12);
  chk(`${id} culvert lat${lat} crosses end-to-end`,
    r.z > 11.9 && r.blocks.length === 0, `z=${r.z.toFixed(2)} ${r.blocks}`);
}
// Parapets still solid sideways; hero walks the bridge clear.
chk('parapet blocks truck sideways',
  registryContacts(3.2, 0, FOOT.truck.r, undefined, 1.7,
    { stepOverM: VEHICLE_STEP_OVER_M, vehicle: 'truck' })[0]?.id === 'bridge-e:parapet-1');
chk('culvert parapet blocks bus sideways',
  registryContacts(101.2, 0, FOOT.bus.r, undefined, 1.7,
    { stepOverM: VEHICLE_STEP_OVER_M, vehicle: 'bus' })[0]?.id === 'culvert:parapet-1');
{
  let blocked = 0;
  for (let z = -12; z <= 12; z += .05) {
    const fy = Math.abs(z) <= 5.3 ? .105 : .06;
    const cs = registryContacts(0, z, .35, fy, 1.7, { onPushable: () => {} })
      .filter(c => !isClimbContact(c, fy));
    if (cs.length) blocked++;
  }
  chk('hero walks bridge centreline clear', blocked === 0, `blocked=${blocked}`);
}

// --- 2. Cones knockable for every actor, never a wall ---
for (const id of ALL) {
  const r = drive(id, 200, -4, 4);
  chk(`${id} cone knocked, not wall`,
    r.z > 3.9 && r.blocks.length === 0 && r.knocks.includes('cone-0:cone'));
}
{
  const cone = makeProp('cone', 'cone-0:cone', 0, 0);
  knockProp(cone, 0, 8, { actorMassKg: 1100 });
  for (let i = 0; i < 300; i++) stepProp(cone, 1 / 60, .06);
  chk('knocked cone flies/tips/slides metres', cone.z > 3 && cone.tip > .9,
    `z=${cone.z.toFixed(2)} tip=${cone.tip.toFixed(2)}`);
  let knocked: string[] = [];
  const npcCone = registryContacts(200, 0, .35, undefined, 1.7, {
    skipLowSteppable: true,
    onPushable: (id: string) => id.endsWith(':cone')
      ? (knocked.push(id), true) : false });
  chk('NPC knocks cone (was pin)', npcCone.length === 0 && knocked.length === 1);
  const npcCrate = registryContacts(210, 0, .35, undefined, 1.7, {
    skipLowSteppable: true,
    onPushable: (id: string) => id.endsWith(':cone') ? true : false });
  chk('NPC crate stays solid (declined knock)',
    npcCrate[0]?.id === 'crate@210,0:crate');
}

// --- 3. Small rocks passable for every gaadi; large boulders honest ---
for (const id of ALL) for (let i = 0; i < 3; i++) {
  const r = drive(id, 300 + i * 10, -3, 3);
  chk(`${id} small rock h${[.06, .14, .21][i]} roll/bump not wall`,
    r.z > 2.9 && r.blocks.length === 0 && r.scrubEvents > 0);
}
for (const id of ['tractor', 'truck', 'pickup', 'lorry', 'bus', 'ptruck', 'thar', 'rpickup'] as const) {
  const r = drive(id, 340, -3, 3);
  chk(`${id} large boulder h.33 climbs`, r.z > 2.9 && r.blocks.length === 0);
}
for (const id of ['scooter', 'cycle', 'bike', 'sedan'] as const) {
  const r = drive(id, 340, -3, 3);
  chk(`${id} large boulder h.33 blocks (visible, by design)`,
    r.z < 0 && r.blocks.includes('stone-4:stone'), `z=${r.z.toFixed(2)}`);
}
// Milestone: solid white stone now. Drive87 momentum split:
// light gaadi + sedan block; heavy (>=1750kg) crack/topple it
// with scrub instead of dead-stopping (bus on a .42m stone).
for (const id of ['cycle','scooter','auto','bike','sedan'] as const) {
  const r = drive(id, 220, -4, 4);
  chk(`${id} milestone solid (was ghost)`,
    r.z < 0 && r.blocks.includes('milestone-0'), `z=${r.z.toFixed(2)}`);
}
for (const id of ['pickup','tractor','truck','lorry','bus','ptruck','thar','rpickup'] as const) {
  const r = drive(id, 220, -4, 4);
  chk(`${id} milestone heavy-push, not wall (Drive87)`,
    r.z > 3.9 && r.blocks.length === 0 && r.scrubEvents > 0, `z=${r.z.toFixed(2)}`);
}
chk('hero milestone solid',
  registryContacts(220, 0, .35, .06, 1.7, {})[0]?.id === 'milestone-0');

// --- 4. Porch: rear mount, forward exit, nose/wall/post honest ---
const veranda = { cls: 'steppable', y0: 0, y1: .286, footprintR: 5.62,
  material: 'concrete' };
chk('descending law: normal with travel rolls off',
  obstacleResponse('pickup', { ...veranda, nx: 0, nz: -1, travelX: 0, travelZ: -1 },
    undefined, 'front').response === 'rollover');
chk('mounting law: normal against travel still blocks nose-first',
  obstacleResponse('pickup', { ...veranda, nx: 0, nz: -1, travelX: 0, travelZ: 1 },
    undefined, 'front').response === 'block');
chk('no travel info = mounting assumed (legacy callers unchanged)',
  obstacleResponse('pickup', veranda, undefined, 'front').response === 'block');
chk('peepal ring .39 blocks even descending',
  obstacleResponse('tractor', { ...veranda, y1: .39, material: 'brick',
    nx: 0, nz: -1, travelX: 0, travelZ: -1 }, undefined, 'rear').response === 'block');
for (const id of ['pickup', 'truck', 'rpickup', 'tractor', 'thar', 'bus', 'ptruck'] as const) {
  const on = drive(id, 402.2, -10, -1, 'rear', 1.5);
  chk(`${id} reverses onto veranda, wall stops it`,
    on.blocks.includes('house:wall-back-e') && !on.blocks.includes('house:veranda'),
    `z=${on.z.toFixed(2)} ${on.blocks}`);
  const off = drive(id, 402.2, on.z, -11, 'front', 1.5);
  chk(`${id} drives forward OFF veranda (exit trap fixed)`,
    off.z < -10.9 && off.blocks.length === 0, `z=${off.z.toFixed(2)} ${off.blocks}`);
}
for (const id of ['pickup', 'truck', 'rpickup'] as const) {
  const r = drive(id, 402.2, -10, -1, 'front', 1.5);
  chk(`${id} nose-first veranda still stops (reverse on, Drive79)`,
    r.blocks.includes('house:veranda') && r.z < -6, `z=${r.z.toFixed(2)}`);
}
for (const id of ['sedan', 'lorry', 'auto', 'scooter', 'cycle', 'bike'] as const) {
  const r = drive(id, 402.2, -10, -1, 'rear', 1.5);
  chk(`${id} veranda .286 kerb blocks (small tyre, by design)`,
    r.blocks.includes('house:veranda'), `z=${r.z.toFixed(2)}`);
}
chk('veranda post yields to pickup, solid for cycle (Drive89)',
  !registryContacts(400.85, -4.375, FOOT.pickup.r, undefined, 1.7,
    { stepOverM: VEHICLE_STEP_OVER_M, vehicle: 'pickup', vehicleAxle: 'rear',
      vehicleTravel: { x: 0, z: 1 } })
    .some(c => c.id === 'house:veranda-post-0')
  && registryContacts(400.85, -4.375, FOOT.cycle.r, undefined, 1.7,
    { stepOverM: VEHICLE_STEP_OVER_M, vehicle: 'cycle' })
    .some(c => c.id === 'house:veranda-post-0'));
chk('house wall solid for tractor at speed',
  drive('tractor', 402.2, -10, -1, 'front', 8).blocks.includes('house:wall-back-e'));

console.log(fails ? `drive86Collision: ${fails} FAIL` : 'drive86Collision: ALL PASS');
process.exit(fails ? 1 : 0);
