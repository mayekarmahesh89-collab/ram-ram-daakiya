// Drive79 laneK collision: porch rear-tyre mount for pickup/truck
// (Ratin: houses act as walls, rear tyres onto porch naturally) +
// baad fence crash-through for heavy gaadi + wall/vehicle-vehicle
// regression pins. Run:
// node --experimental-strip-types src/sim/drive79Collision.test.ts
declare const process: any;
import { obstacleResponse, stepCapM } from './obstacle.ts';
import { platformLiftAt, wheelBumps } from './rockBump.ts';
import { vehicleImpact, buildingSpeedKeep, wallTangentialKeep, MASS }
  from './collision.ts';
import { SPECS } from './vehicles.ts';
import { registry, registryContacts, VEHICLE_STEP_OVER_M }
  from '../world/colliders.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

const veranda = { cls: 'steppable', y0: 0, y1: .286, footprintR: 5.62,
  material: 'concrete' };
const chabutra = { ...veranda, y1: .32, material: 'mud' };
const haveliPlinth = { ...veranda, y1: .34, material: 'mud' };
const peepal = { ...veranda, y1: .39, material: 'brick' };

// --- Porch law: who mounts the .286 veranda, which axle first ---
for (const id of ['pickup', 'truck'] as const) {
  const r = obstacleResponse(id, veranda, undefined, 'rear');
  chk(`${id} rear-first mounts veranda, heavy scrub`,
    r.response === 'rollover' && r.scrub > 1 && r.scrub <= 2.2,
    `scrub=${r.scrub.toFixed(2)} cap=${stepCapM(id, 'rear').toFixed(3)}`);
  chk(`${id} nose-first still stops at veranda (reverse on)`,
    obstacleResponse(id, veranda, undefined, 'front').response === 'block');
  // Drive91 lane-porch pin move: pickup tyre synced .364->.397
  // (Drive86 rescale), rear cap .326 mounts chabutra .32
  // rear-first; haveli .34 / peepal .39 still block. Truck
  // (tyre .36, cap .295) unchanged: all three block.
  chk(`${id} haveli .34 / peepal .39 still block rear-first`,
    [haveliPlinth, peepal].every(c =>
      obstacleResponse(id, c, undefined, 'rear').response === 'block'));
}
chk('pickup chabutra .32 mounts rear-first (Drive91 tyre sync), truck blocks',
  obstacleResponse('pickup', chabutra, undefined, 'rear').response === 'rollover'
  && obstacleResponse('truck', chabutra, undefined, 'rear').response === 'block');
for (const id of ['lorry', 'sedan', 'auto', 'scooter', 'bike', 'cycle'] as const)
  chk(`${id} veranda blocks both axles (small tyre / low clearance)`,
    obstacleResponse(id, veranda, undefined, 'rear').response === 'block'
    && obstacleResponse(id, veranda, undefined, 'front').response === 'block');
chk('tractor mounts veranda/chabutra/haveli, peepal blocks',
  obstacleResponse('tractor', veranda, undefined, 'rear').response === 'rollover'
  && obstacleResponse('tractor', haveliPlinth, undefined, 'rear').response === 'rollover'
  && obstacleResponse('tractor', peepal, undefined, 'rear').response === 'block');

// Crawl-reverse mount: feather throttle wins, coast pays bounded dv.
// Scrub charged over the veranda depth (2.5m model, as drive72Porch).
{
  const cross = (id: 'pickup' | 'truck', v0: number, accel: number) => {
    let v = v0, x = 0; const dt = 1 / 240;
    for (let t = 0; t < 30 && x < 2.5; t += dt) {
      const scrub = obstacleResponse(id, veranda, v, 'rear').scrub;
      v += (accel - (v > 0 ? scrub : 0)) * dt;
      if (v < 0) v = 0;
      x += v * dt;
      if (v <= .001 && accel <= obstacleResponse(id, veranda, .01, 'rear').scrub) break;
    }
    return { exit: v, through: x >= 2.5 };
  };
  for (const id of ['pickup', 'truck'] as const) {
    chk(`${id} feather throttle (0.8 m/s2) reverses onto porch from crawl`,
      cross(id, .5, .8).through, `exit=${cross(id, .5, .8).exit.toFixed(2)}`);
    chk(`${id} coast 3 m/s mounts porch, bounded dv (no dead stop)`,
      cross(id, 3, 0).through && cross(id, 3, 0).exit > 1,
      `exit=${cross(id, 3, 0).exit.toFixed(2)}`);
  }
}

// --- Registry scene: house veranda + wall behind + baad fence ---
registry.clear();
registry.register({ id: 'house:veranda', x: 0, z: -3.56,
  shape: { kind: 'obb', hw: 5.535, hd: .96, rot: 0 },
  y0: 0, y1: .286, cls: 'steppable', material: 'concrete', stepUp: .35,
  visual: { bounds: [-5.535, -4.52, 5.535, -2.6], src: 'test veranda' } } as any);
registry.register({ id: 'house:wall-back-e', x: 2.087, z: -2.46,
  shape: { kind: 'obb', hw: 3.997, hd: .14, rot: 0 },
  y0: 0, y1: 2.838, cls: 'hard', material: 'brick', stepUp: 0,
  visual: { bounds: [-1.91, -2.6, 6.084, -2.32], src: 'test wall' } } as any);
registry.register({ id: 'baad-f0-east-0', x: 20, z: 0,
  shape: { kind: 'capsule2d', ax: 0, az: -10, bx: 0, bz: 10, r: .06 },
  y0: 0, y1: 1.05, cls: 'hard', material: 'fence', stepUp: 0,
  role: 'baad',
  visual: { bounds: [19.94, -10, 20.06, 10], src: 'test baad' } } as any);
const veh = (vehicle: string, axle: 'front' | 'rear', onScrub?: any) =>
  ({ stepOverM: VEHICLE_STEP_OVER_M, vehicle, vehicleAxle: axle,
     vehicleSpeed: -1, onScrub });
let scrubs = 0;
chk('registry: pickup tail on veranda edge = scrub, no wall',
  registryContacts(2, -4.52, .95, undefined, 1.7,
    veh('pickup', 'rear', () => scrubs++)).length === 0 && scrubs === 1);
chk('registry: pickup body stops at wall behind veranda (mount porch, not house)',
  registryContacts(2, -3.2, .95, undefined, 1.7, veh('pickup', 'rear'))
    .some(h => h.id === 'house:wall-back-e'));
chk('registry: sedan tail on veranda = wall kerb',
  registryContacts(2, -4.52, .92, undefined, 1.7, veh('sedan', 'front')).length === 1);
for (const id of ['tractor', 'truck', 'pickup', 'lorry', 'sedan'] as const) {
  let s = 0;
  chk(`registry: ${id} crashes through baad fence (scrub, no wall)`,
    registryContacts(20, 0, .95, undefined, 1.7,
      veh(id, 'front', () => s++)).length === 0 && s === 1);
}
for (const id of ['auto', 'scooter', 'bike', 'cycle'] as const)
  chk(`registry: ${id} stopped by baad fence (use gate gap)`,
    registryContacts(20, 0, .75, undefined, 1.7, veh(id, 'front')).length === 1);
chk('registry: hero on foot stopped by baad fence (no ghost)',
  registryContacts(20, 0, .35, 0, 1.7, {}).length === 1);
registry.clear();

// Baad mis-tag guards: thick / tall solids keep blocking everyone.
const baad = { cls: 'hard', y0: 0, y1: 1.05, footprintR: 14, thinM: .12,
  material: 'fence', role: 'baad' };
chk('baad scrub graded by mass (truck < pickup < sedan)',
  obstacleResponse('truck', baad).scrub < obstacleResponse('pickup', baad).scrub
  && obstacleResponse('pickup', baad).scrub < obstacleResponse('sedan', baad).scrub);
chk('mis-tagged thick baad (thin .4) blocks truck',
  obstacleResponse('truck', { ...baad, thinM: .4 }).response === 'block');
chk('mis-tagged tall baad (span 2.8) blocks truck',
  obstacleResponse('truck', { ...baad, y1: 2.8 }).response === 'block');
chk('untagged fence capsule blocks truck (role gate)',
  obstacleResponse('truck', { ...baad, role: undefined }).response === 'block');

// --- Per-tyre lift follows the new cap (no sink, no levitation) ---
const plat = { x: 0, z: 0, hw: 5.535, hd: .96, rot: 0,
  y0: 0, y1: .286, material: 'concrete', cls: 'steppable' };
chk('pickup tyre full lift .286 inside veranda edge',
  near(platformLiftAt('pickup', [plat], 0, 0, .364), .286));
const aPick = Math.sqrt(2 * .364 * .286 - .286 * .286);
chk('pickup lift zero before corner contact, monotonic over it',
  platformLiftAt('pickup', [plat], 0, -.96 - aPick - .01, .364) === 0
  && platformLiftAt('pickup', [plat], 0, -.96 - .2, .364)
     < platformLiftAt('pickup', [plat], 0, -.96 - .05, .364));
chk('sedan/lorry get no veranda lift (blocked = no levitation)',
  platformLiftAt('sedan', [plat], 0, 0, .31) === 0
  && platformLiftAt('lorry', [plat], 0, 0, .268) === 0);
{
  // Pickup reversing: rear tyres on veranda, front off -> pitch pose.
  const sp = SPECS.pickup;
  // Drive87: z derived from axleR (x1.09: -1.505) so rear tyre
  // centres sit .08 inside the veranda edge as at Drive79
  // (z .5 + axleR -1.38 = -.88); stale z .5 left them .045
  // outside the edge, partial lift .283 -- geometry, not law.
  const b = wheelBumps('pickup', sp, 0, -.88 - sp.axleR, 0, () => [], () => [plat]);
  chk('pickup rear tyres lifted .286, front clear (pitch onto porch)',
    near(b[2], .286) && near(b[3], .286) && b[0] === 0 && b[1] === 0,
    `bumps=[${b.map(v => v.toFixed(3)).join(',')}]`);
}

// --- Regression pins: wall + vehicle-vehicle laws unchanged ---
{
  const keep = (deg: number) => {
    const i = Math.sin(deg * Math.PI / 180);
    return Math.hypot(i * buildingSpeedKeep(i, true, 1 / 60),
      Math.cos(deg * Math.PI / 180) * wallTangentialKeep(i, true, 1 / 60));
  };
  chk('wall glancing 16deg keeps ~97% speed, head-on keeps 5%',
    keep(16) > .95 && near(keep(90), .05, .01),
    `16deg=${keep(16).toFixed(3)} 90deg=${keep(90).toFixed(3)}`);
  const A = { x: 0, z: 0, heading: 0, vx: 0, vz: 11.1,
    mass: MASS.pickup, yawVel: 0, halfLen: 2.35 };
  const B = { x: 0, z: 4.7, heading: 0, vx: 0, vz: 0,
    mass: MASS.pickup, yawVel: 0, halfLen: 2.35 };
  const hit = vehicleImpact(A, B, 0, 2.35, 0, 1)!;
  chk('rear-end 40km/h equal pickup: both roll ~18/22km/h, no dead stop',
    near(11.1 + hit.dvz, 5.11, .15) && near(hit.ovz, 5.99, .15),
    `A=${((11.1 + hit.dvz) * 3.6).toFixed(1)} B=${(hit.ovz * 3.6).toFixed(1)} km/h`);
}

console.log(fails ? `drive79Collision: ${fails} FAIL` : 'drive79Collision: ALL PASS');
if (fails) process.exit(1);
