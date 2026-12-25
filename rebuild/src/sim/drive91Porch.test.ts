// Drive91 lane-porch (Ratin: houses must not act as walls, rear
// tyres naturally mount porch; small white rocks still walls;
// bridge stuck). Probe of all 13 gaadi x porch/rock/bridge at
// Drive90 e364a1d found the porch law itself sound (veranda
// .286 rear-mount pickup/truck+, exit law, peepal .39 wall) but
// ONE stale copy: pickup tyre in OBSTACLE_PROFILE was .364, the
// pre-Drive86 radius, while SPECS/assets/wheelBumps carry the
// x1.09-rescaled .397. Rear step cap read .298, so the chaupal
// chabutra (.32) wall-stopped a pickup reversing onto it though
// its shipped tyre mounts .82*.397=.326 — and veranda scrub was
// priced for a tyre the gaadi no longer has. Only mismatch of
// 13. Fix: sync .397; pin SPECS == profile so no rescale drifts
// again. Second identity hole: platformLiftAt gated on max step
// cap only, ignoring climbM — cycle/sedan/bike levitated full
// lift on a .21-.27 platform the contact law blocks (no shipped
// platform in that band; identity closed, shipped unchanged).
// Run: node --experimental-strip-types src/sim/drive91Porch.test.ts
declare const process: any;
import { OBSTACLE_PROFILE, obstacleResponse, stepCapM }
  from './obstacle.ts';
import { platformLiftAt, rockLiftAt } from './rockBump.ts';
import { SPECS } from './vehicles.ts';
import type { VehicleId } from './vehicles.ts';
import { registry, register, registryContacts, VEHICLE_STEP_OVER_M,
  visualBounds } from '../world/colliders.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const near = (a: number, b: number, eps = .01) => Math.abs(a - b) <= eps;
const ALL = Object.keys(OBSTACLE_PROFILE) as VehicleId[];
const plat = (h: number, material = 'concrete') => ({ cls: 'steppable',
  y0: 0, y1: h, footprintR: 5.62, material });
const platLike = (h: number, material = 'concrete') => ({ x: 0, z: 0,
  hw: 5.2, hd: 1.7, rot: 0, y0: 0, y1: h, material, cls: 'steppable' });

// 1. Tyre-radius identity: obstacle profile == SPECS, all 13.
for (const id of ALL) {
  const s = SPECS[id], p = OBSTACLE_PROFILE[id];
  chk(`${id} profile tyre == SPECS tyre`,
    p.wheelRF === (s.wheelRF ?? s.wheelR) && p.wheelRR === s.wheelR,
    `prof ${p.wheelRF}/${p.wheelRR} spec ${s.wheelRF ?? s.wheelR}/${s.wheelR}`);
}

// 2. Pickup porch truth after sync: rear mounts veranda +
// chabutra, nose still stops, plinth/peepal still walls, lift
// follows mount exactly. Truck (tyre .36) is the control.
chk('pickup caps front .270 / rear .326',
  near(stepCapM('pickup', 'front'), .270, .001)
  && near(stepCapM('pickup', 'rear'), .326, .001),
  `${stepCapM('pickup', 'front').toFixed(3)}/${stepCapM('pickup', 'rear').toFixed(3)}`);
for (const [h, mat, rearMount] of [[.286, 'concrete', true],
    [.32, 'mud', true], [.34, 'mud', false], [.39, 'brick', false]] as const) {
  const r = obstacleResponse('pickup', plat(h, mat), undefined, 'rear');
  const lift = platformLiftAt('pickup', [platLike(h, mat)], 0, 0, .397);
  chk(`pickup rear platform ${h} ${rearMount ? 'MOUNT+lift' : 'block, no lift'}`,
    (r.response === 'rollover') === rearMount
    && near(lift, rearMount ? h : 0, .001),
    `scrub=${r.scrub.toFixed(2)} lift=${lift.toFixed(3)}`);
  chk(`pickup nose-first platform ${h} still stops`,
    obstacleResponse('pickup', plat(h, mat), undefined, 'front')
      .response === 'block');
}
chk('pickup veranda scrub priced on shipped tyre (1.56, was 1.85)',
  near(obstacleResponse('pickup', plat(.286), undefined, 'rear').scrub, 1.56));
chk('truck chabutra .32 still blocks rear-first (control)',
  obstacleResponse('truck', plat(.32, 'mud'), undefined, 'rear')
    .response === 'block'
  && platformLiftAt('truck', [platLike(.32, 'mud')], 0, 0, .36) === 0);

// 3. Mount/lift identity scan, every gaadi, h .21-.39: blocked
// both axles => zero lift (no levitation); mountable either
// axle => full lift inside (no sink-through).
for (const id of ALL) {
  let bad = '';
  for (let hi = 21; hi <= 39 && !bad; hi++) {
    const h = hi / 100;
    const mount = obstacleResponse(id, plat(h), undefined, 'front')
        .response === 'rollover'
      || obstacleResponse(id, plat(h), undefined, 'rear')
        .response === 'rollover';
    const lift = platformLiftAt(id, [platLike(h)], 0, 0,
      OBSTACLE_PROFILE[id].wheelRR);
    if (!mount && lift !== 0) bad = `h${h} lift-but-block ${lift.toFixed(2)}`;
    if (mount && !near(lift, h, .001))
      bad = `h${h} mount-no-lift ${lift.toFixed(2)}`;
  }
  chk(`${id} platform mount/lift identity h.21-.39`, !bad, bad);
}
// The exact pre-fix levitation band, named:
for (const id of ['cycle', 'sedan', 'bike'] as const)
  chk(`${id} .25 platform blocks with zero lift (was full lift)`,
    obstacleResponse(id, plat(.25), undefined, 'rear').response === 'block'
    && platformLiftAt(id, [platLike(.25)], 0, 0,
      OBSTACLE_PROFILE[id].wheelRR) === 0);

// 4. Rocks + bridge probe pins (unchanged laws, regression):
// small stone .21 rolls+bump-lifts every gaadi; large boulder
// .33 blocks light with no lift, heavy climb; bridge wing kerb
// .30 mounts heavy, stops light; parapet walls everyone.
for (const id of ALL) {
  const stone = (h: number) => ({ cls: 'steppable', y0: 0, y1: h,
    footprintR: h / .87, material: 'stone', thinM: h / .87 });
  const lift = (h: number) => rockLiftAt(id,
    [{ x: 0, z: 0, r: h / .87, y0: 0, y1: h, material: 'stone',
      cls: 'steppable' }], 0, 0, OBSTACLE_PROFILE[id].wheelRR);
  chk(`${id} small rock .21 roll+lift`,
    obstacleResponse(id, stone(.21)).response === 'rollover'
    && lift(.21) > 0, `lift=${lift(.21).toFixed(3)}`);
  const heavy = ['tractor', 'truck', 'pickup', 'lorry', 'bus',
    'ptruck', 'thar', 'rpickup', 'willys', 'ttruck'].includes(id); // Drive95 big-tyre climb
  chk(`${id} boulder .33 ${heavy ? 'climbs+lift' : 'blocks, no lift'}`,
    (obstacleResponse(id, stone(.33)).response === 'rollover') === heavy
    && (lift(.33) > 0) === heavy);
  const wing = { cls: 'hard', y0: -.34, y1: .30, footprintR: 1.77,
    material: 'concrete', thinM: .22 };
  chk(`${id} bridge wing .30 ${heavy ? 'mounts' : 'stops (kerb)'}`,
    (obstacleResponse(id, wing).response === 'rollover') === heavy);
  chk(`${id} bridge parapet .88 walls`,
    obstacleResponse(id, { cls: 'hard', y0: .1, y1: .88,
      footprintR: 5.3, material: 'concrete', thinM: .25 })
      .response === 'block');
}

// 5. Registry trace: pickup footprint circles reverse onto the
// chaupal chabutra (hw5.2 hd1.7 top.32, testLoop haveli place)
// and drive forward off; nose-first still stops at the edge.
type Shape = Parameters<typeof visualBounds>[0];
const reg = (id: string, x: number, z: number, shape: Shape,
  y0: number, y1: number, cls: string, material: string) =>
  register({ id, x, z, shape, y0, y1, cls: cls as never, material,
    visual: { bounds: visualBounds(shape, x, z), src: 'drive91' },
    stepUp: .35 });
reg('chaupal:chabutra', 0, 0, { kind: 'obb', hw: 5.2, hd: 1.7, rot: 0 },
  0, .32, 'steppable', 'mud');
// Footprints (main.ts): pickup half 1.53 r 1.04, thar 1.1/.96.
const driveGaadi = (id: 'pickup' | 'thar', half: number, r: number,
  z0: number, z1: number, axle: 'front' | 'rear') => {
  let z = z0; const blocks = new Set<string>(); let scrubs = 0;
  const dir = Math.sign(z1 - z0);
  const k = Math.max(2, Math.ceil(2 * half / (.75 * r)));
  const offs = Array.from({ length: k + 1 },
    (_, i) => half - 2 * half * i / k);
  for (let s = 0, steps = Math.ceil(Math.abs(z1 - z0) / .02);
      s < steps; s++) {
    z += dir * .02;
    for (let pass = 0; pass < 12; pass++) {
      let pushed = false;
      for (const off of offs) {
        const cs = registryContacts(0, z + off, r, undefined, 1.7, {
          stepOverM: VEHICLE_STEP_OVER_M, vehicle: id,
          vehicleAxle: axle, vehicleSpeed: 1.5,
          vehicleTravel: { x: 0, z: dir },
          onScrub: () => { scrubs++; } });
        if (cs[0]) { blocks.add(cs[0].id);
          z += cs[0].nz * cs[0].pen; pushed = true; }
      }
      if (!pushed) break;
    }
  }
  return { z, blocks: [...blocks], scrubs };
};
// Heading +z abstracted as drive86 harness: travel +z onto the
// chabutra with rear-axle law = reversing on, tail first.
const on = driveGaadi('pickup', 1.53, 1.04, -6, 0, 'rear');
chk('pickup reverses onto chabutra, no wall, scrub paid',
  on.z > -.1 && on.blocks.length === 0 && on.scrubs > 0,
  `z=${on.z.toFixed(2)} blocks=${on.blocks} scrubs=${on.scrubs}`);
const off = driveGaadi('pickup', 1.53, 1.04, on.z, -6, 'front');
chk('pickup drives forward off chabutra, no exit trap',
  off.z < -5.9 && off.blocks.length === 0,
  `z=${off.z.toFixed(2)} blocks=${off.blocks}`);
// Thar trap pre-dates Drive91 (rear mounts chabutra, front
// blocks; deep platform flips the exit normal past midline).
const tharOn = driveGaadi('thar', 1.1, .96, -6, 0, 'rear');
const tharOff = driveGaadi('thar', 1.1, .96, tharOn.z, -6, 'front');
chk('thar reverses onto chabutra and drives off (deep-platform exit)',
  tharOn.z > -.1 && tharOn.blocks.length === 0
  && tharOff.z < -5.9 && tharOff.blocks.length === 0,
  `on z=${tharOn.z.toFixed(2)} ${tharOn.blocks} off z=${tharOff.z.toFixed(2)} ${tharOff.blocks}`);
// sd law units: centre-inside + travel = already-on rollover
// even with normal against travel; centre-outside mounting and
// no-travel classification still block nose-first.
chk('centre-inside platform + travel rolls (already on)',
  obstacleResponse('pickup', { ...plat(.32, 'mud'), nx: 0, nz: 1,
    travelX: 0, travelZ: -1, sd: -.5 }, undefined, 'front')
    .response === 'rollover');
chk('centre-outside mounting still blocks nose-first',
  obstacleResponse('pickup', { ...plat(.32, 'mud'), nx: 0, nz: -1,
    travelX: 0, travelZ: 1, sd: .5 }, undefined, 'front')
    .response === 'block');
chk('centre-inside without travel = mounting assumed (legacy)',
  obstacleResponse('pickup', { ...plat(.32, 'mud'), sd: -.5 },
    undefined, 'front').response === 'block');
chk('peepal .39 centre-inside still blocks (abs cap)',
  obstacleResponse('tractor', { ...plat(.39, 'brick'), nx: 0, nz: 1,
    travelX: 0, travelZ: -1, sd: -.5 }, undefined, 'rear')
    .response === 'block');
const nose = driveGaadi('pickup', 1.53, 1.04, -6, 0, 'front');
chk('pickup nose-first chabutra still stops at edge',
  nose.blocks.includes('chaupal:chabutra') && nose.z < -2,
  `z=${nose.z.toFixed(2)} blocks=${nose.blocks}`);
void registry;

console.log(fails ? `drive91Porch: ${fails} FAIL` : 'drive91Porch: ALL PASS');
process.exit(fails ? 1 : 0);
