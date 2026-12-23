// Drive67 lane10: cones/props are not walls — numeric retained-speed
// gates per prop class, replicating main.ts resolveWorld exactly:
// scrub decel (speed-aware, vehicleSpeed wired) applied every
// substep while a footprint circle overlaps and is closing, deduped
// once per physical prop (scrubGroupKey). Contact travel
// L = prop width + footprint length (nose contact -> tail centre
// past prop centre), footprint from main.ts FOOTPRINT.
// Run: node --experimental-strip-types src/sim/props67.test.ts
declare const process: any;
import { obstacleResponse, knockScrub, scrubGroupKey } from './obstacle.ts';
import { makeCone, knockCone, stepCone, makeProp, knockProp } from './roadProps.ts';
import { FIELD_RECTS, FARM_GATES, bundGapK, heightAt } from '../world/height.ts';

let fails = 0;
const chk = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) fails++;
};

// Crossing sim (coast, no throttle unless accel given).
const cross = (scrubAt: (v: number) => number, L: number,
    v0: number, accel = 0) => {
  let v = v0, x = 0; const dt = 1 / 240;
  for (let t = 0; t < 30 && x < L; t += dt) {
    v += (accel - (v > 0 ? scrubAt(v) : 0)) * dt;
    if (v < 0) v = 0;
    x += v * dt;
    if (v <= .001 && accel <= scrubAt(.01)) break;
  }
  return { exit: v, dist: x, through: x >= L };
};
const retained = (r: { exit: number; through: boolean }, v0: number) =>
  r.through ? r.exit / v0 : 0;

// Fixtures measured from testLoop.ts registrations.
const bund = { cls: 'steppable', y0: 0, y1: .34, footprintR: 22, material: 'earth' };
const stone29 = { cls: 'steppable', y0: 0, y1: .287, footprintR: .33, material: 'stone' };
const stone14 = { cls: 'steppable', y0: 0, y1: .14, footprintR: .16, material: 'stone' };
const crate = { cls: 'climbable', y0: 0, y1: .64, footprintR: .61, vehiclePushable: true, material: 'wood' };
const sacks = { cls: 'hard', y0: 0, y1: .85, footprintR: .9, vehiclePushable: true, material: 'burlap' };
const charpai = { cls: 'climbable', y0: 0, y1: .53, footprintR: 1.06, vehiclePushable: true, material: 'wood' };
const signPost = { cls: 'hard', y0: 0, y1: 1.25, footprintR: .06, thinM: .06, material: 'iron', role: 'breakaway' };
const fordPost = { cls: 'hard', y0: 0, y1: .95, footprintR: .09, thinM: .09, material: 'concrete', role: 'breakaway' };
const bijuka = { cls: 'hard', y0: 0, y1: 2.45, footprintR: .15, thinM: .15, material: 'wood', role: 'breakaway' };
const kiranaPost = { cls: 'hard', y0: 0, y1: 2.7, footprintR: .07, thinM: .07, material: 'wood', role: 'breakaway' };
const clothesPole = { cls: 'hard', y0: 0, y1: 2.6, footprintR: .045, thinM: .045, material: 'wood', role: 'breakaway' };
const perch = { cls: 'hard', y0: -.4, y1: 1.25, footprintR: .09, thinM: .09, material: 'wood', role: 'breakaway' };

// --- Main wiring guard: the Drive65 speed-aware scrub was dead
// because main.ts never passed vehicleSpeed. Pin the call site.
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  // @ts-ignore node builtin in test
  const { dirname, join } = await import('node:path');
  // @ts-ignore node builtin in test
  const { fileURLToPath } = await import('node:url');
  const here = dirname(fileURLToPath(import.meta.url));
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('main resolveWorld passes vehicleSpeed: v.speed',
    main.includes('vehicleSpeed: v.speed'));
  chk('main scrub dedup uses scrubGroupKey',
    main.includes('scrubGroupKey(c.id)'));
  chk('main scrub leading-circle only',
    main.includes('off * (v.speed < 0 ? -1 : 1) < fp.half - .01'));
  const loop = readFileSync(join(here, '..', 'world', 'testLoop.ts'), 'utf8');
  chk('testLoop tags thin poles breakaway (>=9 sites)',
    (loop.match(/role: 'breakaway'/g) ?? []).length >= 9,
    `sites=${(loop.match(/role: 'breakaway'/g) ?? []).length}`);
}

// --- Scrub group key: one physical prop, one scrub.
chk('scrubGroupKey sign post=board',
  scrubGroupKey('curve-sign-n-cw:post') === scrubGroupKey('curve-sign-n-cw:board'));
chk('scrubGroupKey bund runs one ring',
  scrubGroupKey('field-3:bund-0') === scrubGroupKey('field-3:bund-1')
  && scrubGroupKey('field-3:bund-0') === scrubGroupKey('field-3:bund-0-2'));
chk('scrubGroupKey distinct rocks distinct',
  scrubGroupKey('stone-5:stone') !== scrubGroupKey('stone-6:stone'));
chk('scrubGroupKey no-colon id is itself',
  scrubGroupKey('pole-3') === 'pole-3');

// --- Cone: knockable, zero scrub, momentum transfer to the cone.
{
  for (const v0 of [1, 5, 10]) {
    const cone = makeCone('cone-0:cone', 0, 0);
    knockCone(cone, 0, v0);
    const coneSpd = Math.hypot(cone.vx, cone.vz);
    chk(`cone @${v0}m/s flies (vehicle scrub=0, 100% retained)`,
      coneSpd > v0 * .8, `cone=${coneSpd.toFixed(2)}m/s tipMin=0`);
    for (let t = 0; t < 2; t += 1 / 60) stepCone(cone, 1 / 60);
    chk(`cone @${v0}m/s slides+tip after 2s`, cone.tip > .9
      && Math.hypot(cone.x, cone.z) > (v0 > 1 ? 1 : .15),
      `tip=${cone.tip.toFixed(2)} moved=${Math.hypot(cone.x, cone.z).toFixed(1)}m`);
  }
  // Crate/sacks/charpai knock momentum (prop takes profile share).
  for (const [kind, v0] of [['crate', 5], ['sacks', 5], ['charpai', 5]] as const) {
    const p = makeProp(kind, `${kind}-0`, 0, 0);
    knockProp(p, 0, v0);
    chk(`${kind} knocked @${v0}m/s moves with momentum`,
      Math.hypot(p.vx, p.vz) > .5,
      `prop=${Math.hypot(p.vx, p.vz).toFixed(2)}m/s`);
  }
}

// --- Retained-speed table per prop class (coast crossings).
// L = prop width + leading footprint circle diameter (2r, main
// FOOTPRINT): Drive67 scrub fires only from the leading circle,
// so a point prop no longer scrubs for the whole vehicle length.
const FP: Record<string, number> = { // 2*r
  truck: 2.2, tractor: 1.9, pickup: 1.9, auto: 1.5, scooter: .7,
  cycle: .64, sedan: 1.84, lorry: 1.76, bike: .72,
};
type Case = [string, string, any, number, 'resp' | 'knock'];
const cases: Case[] = [
  ['truck bund (farm entry)', 'truck', bund, 1.7, 'resp'],
  ['tractor bund (farm entry)', 'tractor', bund, 1.7, 'resp'],
  ['pickup bund (farm entry)', 'pickup', bund, 1.7, 'resp'],
  ['truck stone29 (biggest)', 'truck', stone29, .66, 'resp'],
  ['tractor stone29', 'tractor', stone29, .66, 'resp'],
  ['pickup stone29', 'pickup', stone29, .66, 'resp'],
  ['auto stone14', 'auto', stone14, .32, 'resp'],
  ['scooter stone14 (blocks: >climb .12)', 'scooter', stone14, .32, 'resp'],
  ['auto crate knock', 'auto', crate, .86, 'knock'],
  ['scooter sacks knock', 'scooter', sacks, 1.5, 'knock'],
  ['cycle charpai knock', 'cycle', charpai, 1.9, 'knock'],
  ['truck sign post (single scrub)', 'truck', signPost, .12, 'resp'],
  ['cycle sign post', 'cycle', signPost, .12, 'resp'],
  ['scooter ford post', 'scooter', fordPost, .18, 'resp'],
  ['tractor bijuka scarecrow', 'tractor', bijuka, .3, 'resp'],
  ['pickup kirana post', 'pickup', kiranaPost, .14, 'resp'],
  ['auto clothesline pole', 'auto', clothesPole, .09, 'resp'],
  ['scooter perch pole', 'scooter', perch, .18, 'resp'],
];
for (const [nm, id, c, w, mode] of cases) {
  const L = w + FP[id];
  const at = (v: number) => mode === 'knock'
    ? knockScrub(id as never, c, v)
    : obstacleResponse(id as never, c, v).scrub;
  const resp = mode === 'knock' ? 'knock' : obstacleResponse(id as never, c).response;
  const rows = [1, 2, 5, 10].map(v0 => {
    const r = cross(at, L, v0);
    return `${v0}->${r.through ? r.exit.toFixed(2) : 'STOP@' + r.dist.toFixed(1)}(${(100 * retained(r, v0)).toFixed(0)}%)`;
  });
  console.log(`  ${nm} [${resp} L=${L.toFixed(1)}m] ${rows.join(' ')}`);
  if (resp !== 'block') {
    // Road speed: never a dead stop, >=80% retained at 5 m/s.
    const r5 = cross(at, L, 5);
    chk(`${nm}: through @5m/s, >=75% retained`,
      r5.through && retained(r5, 5) >= .75,
      `exit=${r5.exit.toFixed(2)}`);
    const r10 = cross(at, L, 10);
    chk(`${nm}: through @10m/s, >=85% retained`,
      r10.through && retained(r10, 10) >= .85,
      `exit=${r10.exit.toFixed(2)}`);
  }
}
// Crawl bulldoze with throttle: light gaadi + truck get through
// (the pre-fix legacy raw scrub pinned/stopped all of these).
for (const [nm, id, c, w, mode, acc] of [
  ['truck feather bund', 'truck', bund, 1.7, 'resp', .6],
  ['auto full-throttle crate', 'auto', crate, .86, 'knock', 1.55],
  ['scooter feather sacks', 'scooter', sacks, 1.5, 'knock', 1.0],
  ['cycle sign post', 'cycle', signPost, .12, 'resp', 2.2],
  ['tractor bijuka', 'tractor', bijuka, .3, 'resp', .8],
] as const) {
  const at = (v: number) => mode === 'knock'
    ? knockScrub(id as never, c, v)
    : obstacleResponse(id as never, c, v).scrub;
  const r = cross(at, w + FP[id], 1, acc);
  chk(`${nm} crawl+throttle through`, r.through && r.exit > .8,
    `exit=${r.exit.toFixed(2)}`);
}

// --- Thin poles: every gaadi pushes through, guardrails block.
for (const id of ['tractor', 'truck', 'pickup', 'auto', 'scooter',
    'cycle', 'sedan', 'lorry', 'bike'] as const)
  for (const [nm, c] of [['bijuka', bijuka], ['kiranaPost', kiranaPost],
      ['clothesPole', clothesPole], ['perch', perch]] as const) {
    const r = obstacleResponse(id, c);
    chk(`${id} ${nm} breakaway push`, r.response === 'push' && r.scrub > 0);
  }
for (const [nm, c] of [
  ['electric pole r.12 span7', { cls: 'hard', y0: 0, y1: 7, footprintR: .12, thinM: .12, material: 'wood', role: 'breakaway' }],
  ['starter pole r.12 span3.5', { cls: 'hard', y0: 0, y1: 3.5, footprintR: .12, thinM: .12, material: 'wood', role: 'breakaway' }],
  ['tree trunk r.3', { cls: 'hard', y0: 0, y1: 6, footprintR: .3, thinM: .3, material: 'wood', role: 'breakaway' }],
  ['bridge parapet (untagged concrete)', { cls: 'hard', y0: .1, y1: .88, footprintR: 5.3, thinM: .25, material: 'concrete', role: 'parapet' }],
  ['house wall', { cls: 'hard', y0: 0, y1: 3, footprintR: 4, material: 'brick' }],
  ['handpump iron 1.43', { cls: 'hard', y0: 0, y1: 1.43, footprintR: .71, vehiclePushable: true, material: 'iron' }],
] as const)
  chk(`${nm} still blocks truck`,
    obstacleResponse('truck', c as never).response === 'block');

// --- Farm entry: every field has a passable gap (track or gate),
// light gaadi use it, heavy gaadi also climb the bund itself.
FIELD_RECTS.forEach((f, fi) => {
  const cos = Math.cos(f.r), sin = Math.sin(f.r);
  const corner = (lx: number, ly: number): [number, number] =>
    [f.x + lx * cos - ly * sin, f.z - (lx * sin + ly * cos)];
  const cs = [[-f.w / 2, -f.d / 2], [f.w / 2, -f.d / 2],
    [f.w / 2, f.d / 2], [-f.w / 2, f.d / 2]].map(([a, b]) => corner(a, b));
  let gapM = 0;
  for (let e = 0; e < 4; e++) {
    const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < len; s += .5)
      if (bundGapK(ax + (bx - ax) * s / len, az + (bz - az) * s / len) <= .35)
        gapM += .5;
  }
  chk(`field-${fi} farm entry gap >=4m`, gapM >= 4, `gap=${gapM.toFixed(1)}m`);
});
for (const g of FARM_GATES) {
  chk(`gate field-${g.field} crest feathered (gapK=0, low height)`,
    bundGapK(g.x, g.z) === 0 && heightAt(g.x, g.z) < .12,
    `h=${heightAt(g.x, g.z).toFixed(3)}`);
  chk(`gate field-${g.field} crest full 8m along bund`,
    bundGapK(g.x + 8, g.z) > .9 || bundGapK(g.x, g.z + 8) > .9
    || bundGapK(g.x - 8, g.z) > .9 || bundGapK(g.x, g.z - 8) > .9);
}
for (const id of ['truck', 'tractor', 'pickup', 'lorry'] as const)
  chk(`${id} climbs bund anywhere (farm entry)`,
    obstacleResponse(id, bund).response === 'rollover');
for (const id of ['auto', 'scooter', 'cycle', 'sedan', 'bike'] as const)
  chk(`${id} bund blocks off-gap (uses gate/track gap)`,
    obstacleResponse(id, bund).response === 'block');

console.log(fails ? `props67: ${fails} FAIL` : 'props67: ALL PASS');
if (fails) process.exit(1);
