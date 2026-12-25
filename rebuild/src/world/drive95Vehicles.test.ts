// Drive95 Sketchfab keeps: tuk-tuk replaces auto asset, Willys jeep
// + de-badged 2515 truck join the fleet as drivable ids. Gates:
// GLB wheel nodes/pivots vs SPECS, fleet/entry/seat coverage,
// credits TASL present, sim steps finite and moves.
// Run: node --experimental-strip-types src/world/drive95Vehicles.test.ts
export {};
let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
// @ts-ignore node builtin in test
const { dirname, join } = await import('node:path');
// @ts-ignore node builtin in test
const { fileURLToPath } = await import('node:url');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

import { FLEET_IDS, PARKED_SEED, TRAFFIC_ROTATION, VEHICLE_LABEL } from './fleet.ts';
import { ENTRY } from './entryPath.ts';
import { SEAT } from './seated.ts';
import { SPECS, Vehicle } from '../sim/vehicles.ts';

function glbNodes(file: string) {
  const buf = readFileSync(join(root, 'public', 'assets', file));
  const clen = buf.readUInt32LE(12);
  const g = JSON.parse(buf.subarray(20, 20 + clen).toString('utf8'));
  let tris = 0;
  for (const m of g.meshes) for (const p of m.primitives)
    tris += g.accessors[p.indices].count / 3;
  return { g, tris, bytes: buf.length,
    wheels: g.nodes.filter((x: any) => /^wheel_/i.test(x.name)) };
}

const cases = [
  { id: 'auto', file: 'auto.glb', wheels: ['wheel_F', 'wheel_RL', 'wheel_RR'],
    author: 'bhagathartworks', maxTris: 12000 },
  { id: 'willys', file: 'willys.glb',
    wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'],
    author: 'flossycat', maxTris: 25000 },
  { id: 'ttruck', file: 'ttruck.glb',
    wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'wheel_RL2', 'wheel_RR2'],
    author: 'danieljorge435', maxTris: 25000 },
] as const;

for (const c of cases) {
  const { g, tris, bytes, wheels } = glbNodes(c.file);
  ok(JSON.stringify(wheels.map((w: any) => w.name).sort()) ===
     JSON.stringify([...c.wheels].sort()), c.id + ' wheel nodes ' + wheels.map((w: any) => w.name));
  ok(tris <= c.maxTris, c.id + ' tris ' + tris + ' <= ' + c.maxTris);
  ok(bytes < 1_200_000, c.id + ' bytes ' + bytes);
  ok(String(g.asset.extras.author).includes(c.author), c.id + ' GLB author credit');
  ok(!/tata/i.test(JSON.stringify(g.nodes.map((x: any) => x.name)) +
     JSON.stringify(g.materials.map((x: any) => x.name))),
     c.id + ' no maker badge in node/material names');
  // Front wheel pivots ahead (GLB nose -Z), pivot height = wheelR.
  const spec = SPECS[c.id];
  const front = wheels.filter((w: any) => /wheel_F/.test(w.name));
  for (const w of front) {
    ok(Math.abs(-w.translation[2] - spec.axleF) < .06,
      c.id + ' axleF pivot ' + w.translation[2] + ' vs spec ' + spec.axleF);
    ok(Math.abs(w.translation[1] - spec.wheelR) < .06,
      c.id + ' wheelR pivot y ' + w.translation[1] + ' vs ' + spec.wheelR);
  }
  ok((FLEET_IDS as string[]).includes(c.id), c.id + ' in fleet');
  ok(PARKED_SEED.some(s => s.id === c.id), c.id + ' seeded parked');
  ok((TRAFFIC_ROTATION as string[]).includes(c.id), c.id + ' in traffic rotation');
  ok(!!VEHICLE_LABEL[c.id] && !/tata/i.test(VEHICLE_LABEL[c.id]), c.id + ' label de-badged');
  ok(!!ENTRY[c.id], c.id + ' entry socket');
  // Drivable: full throttle 6 s from rest moves and stays finite.
  const v = new Vehicle(c.id);
  for (let i = 0; i < 360; i++) v.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false } as any);
  ok(isFinite(v.x) && isFinite(v.z) && Math.hypot(v.x, v.z) > 5,
    c.id + ' drives, dist ' + Math.hypot(v.x, v.z).toFixed(1));
}

// Drive96 TUK-HANDLEBAR: authored steering assembly contract. The
// Sketchfab tuk-tuk shipped with no handlebar; tools/tuk-handlebar.py
// adds steering (column node, local +Y = column axis) ->
// steering_assembly + grip_L/R. assets.ts re-parents assembly/grips
// under a pivot and seated.ts rotates pivot.y by steerRad while hands
// steerPoint about SEAT.auto pivot/pivotAxis -- if the GLB axis/grips
// and SEAT disagree, palms leave the bar at lock (Drive68 lesson).
{
  const { g } = glbNodes('auto.glb');
  const byName = Object.fromEntries(g.nodes.map((x: any) => [x.name, x]));
  for (const nm of ['steering', 'steering_assembly', 'grip_L', 'grip_R'])
    ok(!!byName[nm], 'auto has ' + nm + ' node');
  ok(byName.steering.children.length === 3, 'steering has 3 children');
  ok(byName.steering_assembly.mesh !== undefined, 'assembly is a mesh');
  const s = SEAT.auto;
  // GLB steering origin/axis mapped to game (rotY pi: (-x,y,-z)).
  const t = byName.steering.translation, q = byName.steering.rotation;
  ok(Math.hypot(-t[0] - s.pivot[0], t[1] - s.pivot[1], -t[2] - s.pivot[2]) < .002,
    'steering origin == SEAT.auto pivot (game-mapped) ' + t);
  // local +Y under quaternion q (x-axis rotation): (0, 1-2qx^2, 2qx*qw)
  const axisGlb = [0, 1 - 2 * q[0] * q[0], 2 * q[0] * q[3]];
  const axisGame = [-axisGlb[0], axisGlb[1], -axisGlb[2]];
  const pa = s.pivotAxis, pl = Math.hypot(...pa);
  const dot = axisGame.reduce((a: number, v: number, i: number) => a + v * pa[i] / pl, 0);
  ok(dot > .9999, 'GLB column axis vs SEAT pivotAxis dot ' + dot.toFixed(6));
  ok(s.steerRatio === 1, 'auto steerRatio 1 (direct column, glass clearance)');
  // Grip sockets: local -> GLB world (rotX rake about origin) -> game.
  const rake = 2 * Math.asin(q[0]);
  const toGame = (local: number[]) => {
    const y = local[1] * Math.cos(rake) - local[2] * Math.sin(rake) + t[1];
    const z = local[1] * Math.sin(rake) + local[2] * Math.cos(rake) + t[2];
    return [-(local[0] + t[0]), y, -z];
  };
  for (const [nm, grip] of [['grip_L', s.gripL], ['grip_R', s.gripR]] as const) {
    const w = toGame(byName[nm].translation);
    const err = Math.hypot(w[0] - grip[0], w[1] - grip[1], w[2] - grip[2]);
    ok(err < .002, nm + ' socket == SEAT grip, err ' + (err * 1000).toFixed(1) + 'mm');
  }
  // Assembly geometry spans both grips (bar) and reaches down the column.
  const prim = g.meshes[byName.steering_assembly.mesh].primitives[0];
  const bb = g.accessors[prim.attributes.POSITION];
  ok(bb.min[0] < -.30 && bb.max[0] > .30, 'assembly bar span x ' + bb.min[0] + '..' + bb.max[0]);
  ok(bb.min[1] < .35 && bb.max[1] > .90, 'assembly column extent y ' + bb.min[1] + '..' + bb.max[1]);
}

const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8');
for (const a of ['bhagathartworks', 'flossycat', 'danieljorge435'])
  ok(credits.includes(a), 'CREDITS.md has ' + a);
console.log('drive95Vehicles PASS', n, 'checks');
