// Drive68 lane10: remaining small props are not walls, knock
// momentum is actor-mass-aware, OBB stones lift per-tyre.
// Run: node --experimental-strip-types src/sim/props68.test.ts
declare const process: any;
import { obstacleResponse } from './obstacle.ts';
import { makeCone, makeProp, knockProp } from './roadProps.ts';
import { rockLiftAt, wheelRockBumps } from './rockBump.ts';
import { SPECS } from './vehicles.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};

// Fixtures measured from testLoop.ts registrations.
const small: [string, any][] = [
  ['drum r.32/.88', { cls: 'hard', y0: 0, y1: .88, footprintR: .32, thinM: .32, material: 'iron', role: 'smallprop' }],
  ['ghadas r.55/.75', { cls: 'hard', y0: 0, y1: .75, footprintR: .55, thinM: .55, material: 'clay', role: 'smallprop' }],
  ['mugdar .55x.4/.75', { cls: 'hard', y0: 0, y1: .75, footprintR: Math.hypot(.55, .4), thinM: .4, material: 'wood', role: 'smallprop' }],
  ['chaff r.7/.52', { cls: 'climbable', y0: 0, y1: .52, footprintR: .7, thinM: .7, material: 'straw', role: 'smallprop' }],
  ['gada-rope .45x1.6/.55', { cls: 'climbable', y0: 0, y1: .55, footprintR: Math.hypot(.45, 1.6), thinM: .45, material: 'iron', role: 'smallprop' }],
];
const IDS = ['tractor', 'truck', 'pickup', 'auto', 'scooter',
  'cycle', 'sedan', 'lorry', 'bike'] as const;
for (const [nm, c] of small)
  for (const id of IDS) {
    const r = obstacleResponse(id, c);
    chk(`${id} ${nm} push not wall`, r.response === 'push'
      && r.scrub > 0 && r.scrub <= 2.2, `scrub=${r.scrub.toFixed(2)}`);
  }
// Heavier gaadi pays less scrub for the same prop (momentum).
chk('truck drum scrub < cycle drum scrub',
  obstacleResponse('truck', small[0][1]).scrub
    < obstacleResponse('cycle', small[0][1]).scrub * .6);
// Guardrails: mis-tagged big/tall solids still block.
for (const [nm, c] of [
  ['handpump span1.43 tagged', { cls: 'hard', y0: 0, y1: 1.43, footprintR: .71, thinM: .42, material: 'iron', role: 'smallprop' }],
  ['dung stack span1.2 tagged', { cls: 'hard', y0: 0, y1: 1.2, footprintR: 1.19, thinM: .45, material: 'dung', role: 'smallprop' }],
  ['haystack r1.69 tagged', { cls: 'hard', y0: 0, y1: .9, footprintR: 1.69, thinM: 1.69, material: 'straw', role: 'smallprop' }],
  ['khel trough untagged', { cls: 'hard', y0: 0, y1: .6, footprintR: 1.39, thinM: .48, material: 'concrete' }],
  ['house wall untagged', { cls: 'hard', y0: 0, y1: 3, footprintR: 4, thinM: 2, material: 'brick' }],
] as const)
  chk(`${nm} still blocks truck`,
    obstacleResponse('truck', c as never).response === 'block');
// Retained speed: coast crossing drum at 5 m/s, leading-circle
// travel L = .64 + 2r footprint (props67 model), >=75% retained.
{
  const cross = (id: string, c: any, L: number, v0: number) => {
    let v = v0, x = 0; const dt = 1 / 240;
    for (let t = 0; t < 30 && x < L && v > .001; t += dt) {
      v -= obstacleResponse(id as never, c, v).scrub * dt;
      x += Math.max(0, v) * dt;
    }
    return { v, through: x >= L };
  };
  for (const [id, fp] of [['truck', 2.2], ['cycle', .64], ['scooter', .7]] as const) {
    const r = cross(id, small[0][1], .64 + fp, 5);
    chk(`${id} coast drum @5 through >=70% retained`,
      r.through && r.v / 5 >= .7, `exit=${r.v.toFixed(2)}`);
    const crawl = cross(id, small[1][1], 1.1 + fp, 1);
    console.log(`  ${id} coast ghadas @1 -> ${crawl.through ? crawl.v.toFixed(2) : 'STOP'} (finite dv, no ghost)`);
  }
}

// Momentum knock: actor mass matters, reference car unchanged.
{
  const spd = (kind: 'sacks' | 'crate' | 'cone', mass?: number) => {
    const p = makeProp(kind, `${kind}-m`, 0, 0);
    knockProp(p, 0, 5, mass === undefined ? {} : { actorMassKg: mass });
    return Math.hypot(p.vx, p.vz);
  };
  chk('sacks: cycle imparts < truck', spd('sacks', 95) < spd('sacks', 5200) * .65,
    `cycle=${spd('sacks', 95).toFixed(2)} truck=${spd('sacks', 5200).toFixed(2)}`);
  chk('sacks: absent mass = 1250kg reference exactly',
    spd('sacks') === spd('sacks', 1250));
  chk('cone: cycle still launches it (3kg prop)',
    spd('cone', 95) > 5 * .75, `cone=${spd('cone', 95).toFixed(2)}`);
  chk('crate: scooter < pickup', spd('crate', 180) < spd('crate', 2100));
  // Impulse not overwrite: flying cone clipped by creep keeps speed.
  const cone = makeCone('cone-fly', 0, 0);
  knockProp(cone, 0, 10, { actorMassKg: 5200 });
  const v1 = Math.hypot(cone.vx, cone.vz);
  knockProp(cone, 0, 1, { actorMassKg: 95 });
  chk('flying cone not slowed by creep clip',
    Math.hypot(cone.vx, cone.vz) >= v1 - 1e-9,
    `${v1.toFixed(2)} -> ${Math.hypot(cone.vx, cone.vz).toFixed(2)}`);
  // Sideways existing motion preserved when knocked forward.
  const c2 = makeCone('cone-side', 0, 0); c2.vx = 3;
  knockProp(c2, 0, 5, { actorMassKg: 1250 });
  chk('sideways motion preserved + forward impulse', c2.vx === 3 && c2.vz > 3,
    `v=(${c2.vx.toFixed(2)},${c2.vz.toFixed(2)})`);
}

// OBB stone per-tyre lift: ford kerb + wash slab.
{
  const kerb = { x: 0, z: 0, r: Math.hypot(.17, .26), hw: .17, hd: .26,
    rot: 0, y0: 0, y1: .19, material: 'stone', cls: 'steppable' };
  const slab = { x: 0, z: 0, r: Math.hypot(.58, .43), hw: .58, hd: .43,
    rot: 0, y0: 0, y1: .165, material: 'stone', cls: 'steppable' };
  const pk = SPECS.pickup.wheelR;
  chk('ford kerb lifts pickup tyre at centre',
    rockLiftAt('pickup', [kerb], 0, 0, pk) > .05,
    `lift=${(rockLiftAt('pickup', [kerb], 0, 0, pk) * 1000).toFixed(0)}mm`);
  chk('wash slab lifts pickup tyre (was ghost)',
    rockLiftAt('pickup', [slab], 0, 0, pk) > .04,
    `lift=${(rockLiftAt('pickup', [slab], 0, 0, pk) * 1000).toFixed(0)}mm`);
  chk('slab plateau inside, zero far outside',
    rockLiftAt('pickup', [slab], .4, .3, pk)
      === rockLiftAt('pickup', [slab], 0, 0, pk)
    && rockLiftAt('pickup', [slab], 2, 0, pk) === 0);
  chk('slab edge falloff monotonic',
    rockLiftAt('pickup', [slab], .68, 0, pk)
      > rockLiftAt('pickup', [slab], .76, 0, pk)
    && rockLiftAt('pickup', [slab], .76, 0, pk) > 0);
  chk('scooter blocked by kerb height gets no lift',
    rockLiftAt('scooter', [kerb], 0, 0, SPECS.scooter.wheelR) === 0);
  // Per-tyre: kerb under FL only.
  const sp = SPECS.pickup;
  const b = wheelRockBumps('pickup', sp, 0, 0, 0,
    () => [{ ...kerb, x: sp.track / 2, z: sp.axleF }]);
  chk('kerb under FL lifts FL only',
    b[0] > .05 && b[1] === 0 && b[2] === 0 && b[3] === 0,
    `bumps=[${b.map(v => (v * 1000).toFixed(0)).join(',')}]mm`);
}

// Wiring guards (main/testLoop call sites).
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  // @ts-ignore node builtin in test
  const { dirname, join } = await import('node:path');
  // @ts-ignore node builtin in test
  const { fileURLToPath } = await import('node:url');
  const here = dirname(fileURLToPath(import.meta.url));
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('rocksNear includes obb stone',
    main.includes("c.shape.kind === 'obb'") && main.includes('hw:'));
  chk('resolveBodyWorld no fixed fx*4 knock', !main.includes('fx * 4'));
  chk('knock passes actor mass', main.includes('MASS[v.id]') &&
    main.includes('MASS[id]'));
  const loop = readFileSync(join(here, '..', 'world', 'testLoop.ts'), 'utf8');
  chk('testLoop smallprop tags >=5',
    (loop.match(/role: 'smallprop'/g) ?? []).length >= 5,
    `sites=${(loop.match(/role: 'smallprop'/g) ?? []).length}`);
}
console.log(fails ? `props68: ${fails} FAIL` : 'props68: ALL PASS');
if (fails) process.exit(1);
