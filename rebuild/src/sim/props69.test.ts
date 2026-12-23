// Drive69 lane10: traffic/parked pay scrub, sliding props hit
// hard world, down-body shove is impulse not overwrite.
// Run: node --experimental-strip-types src/sim/props69.test.ts
declare const process: any;
import { bodyScrubApplies, obstacleResponse, knockScrub } from './obstacle.ts';
import { makeCone, makeProp, stepProp } from './roadProps.ts';
import { downBodyShove } from './crush.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};

// A. Leading-circle gate (traffic/parked scrub).
{
  // pickup-ish half 1.45: nose circle off=+half leads forward,
  // tail/mid do not; reverse flips; lateral shove = glancing.
  chk('nose leads forward', bodyScrubApplies(1.45, 1.45, 8, 8));
  chk('tail no scrub forward', !bodyScrubApplies(-1.45, 1.45, 8, 8));
  chk('mid no scrub forward', !bodyScrubApplies(0, 1.45, 8, 8));
  chk('tail leads reverse', bodyScrubApplies(-1.45, 1.45, -3, 3));
  chk('nose no scrub reverse', !bodyScrubApplies(1.45, 1.45, -3, 3));
  chk('lateral shove glancing', !bodyScrubApplies(1.45, 1.45, 0, 4));
  chk('stationary no scrub', !bodyScrubApplies(1.45, 1.45, 0, 0));
  chk('NaN no scrub', !bodyScrubApplies(NaN, 1.45, 8, 8));
  // Scrub magnitude traffic now pays = player law (same fn):
  // truck through sacks contact scrub > 0, speed-aware at crawl.
  const sacks = { cls: 'hard', y0: 0, y1: .85, footprintR: .55,
    material: 'burlap', vehiclePushable: true };
  chk('truck sacks scrub >0 road speed',
    knockScrub('truck', sacks, 8) > .12 /* Drive71 graded shove, was >.5 */,
    `scrub=${knockScrub('truck', sacks, 8).toFixed(2)}`);
  chk('crawl scrub < road scrub (throttle wins)',
    knockScrub('truck', sacks, .5) < knockScrub('truck', sacks, 8) * .5);
  chk('sign breakaway scrub for traffic too',
    obstacleResponse('sedan', { cls: 'hard', y0: 0, y1: 2.45,
      footprintR: .15, thinM: .15, material: 'wood',
      role: 'breakaway' }, 8).scrub > 0);
}

// B. Sliding prop vs hard wall (blocker = wall plane x<=0 face,
// normal +x, pen = r - x when centre within r of face).
{
  const wall = (x: number, _z: number, r: number) =>
    x < r ? { nx: 1, nz: 0, pen: r - x } : null;
  // Cone at cap 12 m/s, frame dt .05: no tunnel, bounces back.
  const cone = makeCone('cone-wall', 2, 0);
  cone.vx = -12; cone.vz = 0;
  let minX = Infinity;
  for (let i = 0; i < 40; i++) {
    stepProp(cone, .05, 0, wall);
    minX = Math.min(minX, cone.x);
  }
  chk('cone 12m/s dt.05 never tunnels wall', minX >= .4,
    `minX=${minX.toFixed(3)} x=${cone.x.toFixed(2)} vx=${cone.vx.toFixed(2)}`);
  chk('cone bounced back +x', cone.vx > 0 || cone.x > 1,
    `x=${cone.x.toFixed(2)} vx=${cone.vx.toFixed(2)}`);
  // Tangential slide preserved: diagonal hit keeps z motion.
  const c2 = makeCone('cone-diag', .45, 0);
  c2.vx = -4; c2.vz = 3;
  stepProp(c2, 1 / 60, 0, wall);
  chk('diagonal: into killed/bounced, tangential kept',
    c2.vx > -0.5 && c2.vz > 2.5,
    `v=(${c2.vx.toFixed(2)},${c2.vz.toFixed(2)})`);
  // Sacks thud dead: no bounce.
  const sacks = makeProp('sacks', 'sacks-wall', .8, 0,
    { colHw: .55, colHd: .55 });
  sacks.vx = -3;
  for (let i = 0; i < 30; i++) stepProp(sacks, 1 / 60, 0, wall);
  chk('sacks stop at wall, no bounce/ghost',
    sacks.x >= .6 && Math.abs(sacks.vx) < .2,
    `x=${sacks.x.toFixed(2)} vx=${sacks.vx.toFixed(2)}`);
  // Resting prop overlapping blocker radius: no jitter ejection
  // (blocker only consulted above .25 m/s in stepProp/testLoop).
  const rest = makeCone('cone-rest', .1, 0);
  stepProp(rest, 1 / 60, 0, wall);
  chk('resting cone not ejected', rest.x === .1);
  // No blocker = legacy free slide unchanged.
  const free = makeCone('cone-free', 0, 0); free.vx = 5;
  stepProp(free, .1, 0);
  chk('no blocker legacy slide', Math.abs(free.x - .5) < 1e-9
    && Math.abs(free.vx - (5 - 3.5 * .1)) < 1e-9);
}

// C. Down-body shove impulse.
{
  // Fast sliding body clipped by creep: momentum preserved.
  const fast = downBodyShove(6, 1, 2, 0);
  chk('fast down body not slowed by creep clip',
    fast.vx === 6 && fast.vz === 1, JSON.stringify(fast));
  // Slow body: carried to .5 vehicle speed, sideways kept.
  const slow = downBodyShove(0, 1.5, 8, 0);
  chk('slow down body carried to half speed + sideways kept',
    slow.vx === 4 && slow.vz === 1.5, JSON.stringify(slow));
  // Legacy case (body at rest) identical to old overwrite.
  const rest = downBodyShove(0, 0, 6, 8);
  chk('rest = legacy .5 overwrite', rest.vx === 3 && rest.vz === 4);
  chk('NaN vehicle = no change',
    downBodyShove(1, 2, NaN, 0).vx === 1);
}

// Wiring guards.
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  // @ts-ignore node builtin in test
  const { dirname, join } = await import('node:path');
  // @ts-ignore node builtin in test
  const { fileURLToPath } = await import('node:url');
  const here = dirname(fileURLToPath(import.meta.url));
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('resolveBodyWorld collects scrubDv',
    main.includes('scrubDv += scrub * dt')
    && main.includes('bodyScrubApplies(off, fp.half'));
  chk('traffic+parked apply scrubDv',
    (main.match(/rw\.scrubDv > 0/g) ?? []).length === 2);
  chk('no down-body velocity overwrite left',
    !main.includes('b.vx = q.vx * .5')
    && !main.includes('b.vx = vel.vx * .5')
    && (main.match(/downBodyShove\(b\.vx/g) ?? []).length === 2);
  const loop = readFileSync(join(here, '..', 'world', 'testLoop.ts'), 'utf8');
  chk('testLoop prop blocker wired hard-only',
    loop.includes("h.cls === 'hard' && !propIds.has(h.id)")
    && loop.includes('stepProp(c, dt, propGroundY(c), block)'));
}
console.log(fails ? `props69: ${fails} FAIL` : 'props69: ALL PASS');
if (fails) process.exit(1);
