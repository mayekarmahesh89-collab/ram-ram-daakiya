// Drive69 lane06: baad fences exist, are jumpable at canter,
// block grounded, keep gate gaps, and sit clear of tracks/roads
// on grass margins (landing in sarson shakes crops — cropSway).
// Run: node --experimental-strip-types src/world/baadFences.test.ts
declare const process: any;
import { BAAD_RUNS, baadPosts, baadLen } from './baadFences.ts';
import { FIELD_RECTS, surfaceAt, trackDist, roadDist }
  from './height.ts';
import { HORSE_RIDE, rideGait } from './horseRide.ts';
import { initAnimals } from './animals.ts';
import { ColliderRegistry } from './colliders.ts';
import { cropActorStrength, cropShake } from './cropSway.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

chk('Drive69 baad lines on sarson fields 0/3/4/7, 10 runs',
  BAAD_RUNS.length === 10
  && BAAD_RUNS.every(r => FIELD_RECTS[r.field].state === 'sarson'),
  BAAD_RUNS.map(r => r.id).join(' '));
chk('Drive69 rail tops .9-1.2m, under jumpClearMax with margin',
  BAAD_RUNS.every(r => r.topY >= .9 && r.topY <= 1.2
    && r.topY <= HORSE_RIDE.jumpClearMax - .15),
  BAAD_RUNS.map(r => r.topY).join(','));
chk('Drive69 total baad length >90m, each run >4m',
  BAAD_RUNS.reduce((a, r) => a + baadLen(r), 0) > 90
  && BAAD_RUNS.every(r => baadLen(r) > 4),
  `total=${BAAD_RUNS.reduce((a, r) => a + baadLen(r), 0).toFixed(0)}m`);

// Gate gaps: consecutive runs on one line leave >=3.5 m open so
// foot/cycle/gaadi/villagers are never sealed out of the field.
{
  let minGap = 1e9;
  for (let i = 1; i < BAAD_RUNS.length; i++) {
    const a = BAAD_RUNS[i - 1], b = BAAD_RUNS[i];
    if (a.id.slice(0, -1) !== b.id.slice(0, -1)) continue;
    minGap = Math.min(minGap, Math.hypot(b.ax - a.bx, b.az - a.bz));
  }
  chk('Drive69 every baad line keeps a >=3.5m gate gap',
    minGap >= 3.5, `minGap=${minGap.toFixed(1)}m`);
}

// Placement honesty: sampled along every run — grass margin
// (never crop/water/road surface), clear of track centrelines
// by half-width + .3 m, clear of the road loop.
{
  let worstTrack = 1e9, worstRoad = 1e9; const kinds = new Set<string>();
  for (const r of BAAD_RUNS) for (let i = 0; i <= 24; i++) {
    const t = i / 24, x = r.ax + (r.bx - r.ax) * t;
    const z = r.az + (r.bz - r.az) * t;
    kinds.add(surfaceAt(x, z).kind);
    const td = trackDist(x, z);
    if (td.d < 1e8) worstTrack = Math.min(worstTrack, td.d - td.half);
    worstRoad = Math.min(worstRoad, roadDist(x, z));
  }
  chk('Drive69 baad on grass margin, off crop/water/road',
    [...kinds].every(k => k === 'grass' || k === 'patri'),
    [...kinds].join(','));
  chk('Drive69 baad clears tracks >.3m and road loop >4m',
    worstTrack > .3 && worstRoad > 4,
    `track=${worstTrack.toFixed(2)} road=${worstRoad.toFixed(1)}`);
}

chk('Drive69 posts ~2.2m spacing, bounded lean/tone',
  BAAD_RUNS.every(r => {
    const ps = baadPosts(r);
    return ps.length >= 3
      && baadLen(r) / (ps.length - 1) < 2.6
      && ps.every(p => Math.abs(p.lean) <= .04
        && p.tone >= .8 && p.tone <= 1.15);
  }));

// Integration through Animals + registry exactly as testLoop
// registers it: canter + Space clears the tallest baad (1.15);
// grounded canter into it pins with speed scrubbed, no ghost.
{
  const trial = (jumpDist: number | null) => {
    const topY = Math.max(...BAAD_RUNS.map(r => r.topY));
    const reg = new ColliderRegistry();
    reg.register({ id: 'baad-test', x: 0, z: 20, y0: 0, y1: topY,
      cls: 'hard', material: 'fence',
      shape: { kind: 'capsule2d', ax: -10, az: 0, bx: 10, bz: 0,
        r: .12 },
      visual: { bounds: [-10, 19.88, 10, 20.12], src: 'baad test' } });
    const an = initAnimals({ add() {} } as any,
      { seed: 7, homes: { horse: [[0, -40], [60, 60]] },
        registry: reg });
    const h = an.snapshot().find(a => a.sp === 'horse')!;
    an.stage(h.id, 0, -40, 0); an.mountHorse(1, -40);
    let pose: any = null, jumped = false, peak = 0;
    for (let i = 0; i < 60 * 16; i++) {
      const gallop = !pose || pose.speed < 6.4;
      const jump = jumpDist !== null && !jumped && pose
        && 20 - pose.z <= jumpDist;
      if (jump) jumped = true;
      pose = an.rideStep(h.id, 1 / 60,
        { throttle: 1, steer: 0, gallop, jump });
      peak = Math.max(peak, pose.y);
      an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
        onFoot: true });
      if (pose.z > 27) break;
    }
    return { pose, peak };
  };
  const clr = trial(4);
  chk('Drive69 canter+Space clears tallest baad 1.15m, lands running',
    clr.pose.z > 22 && Math.abs(clr.pose.speed - 6.5) < .3
    && clr.peak > .9,
    `z=${clr.pose.z.toFixed(1)} v=${clr.pose.speed.toFixed(2)} apex=${clr.peak.toFixed(2)} gait=${rideGait(clr.pose.speed)}`);
  const hit = trial(null);
  chk('Drive69 grounded canter into baad: blocked, speed scrubbed',
    hit.pose.z < 19.6 && hit.pose.speed < .5,
    `z=${hit.pose.z.toFixed(2)} v=${hit.pose.speed.toFixed(2)}`);
}

// Landing side is sarson: at canter the crop actor is at full
// shake strength, so the jump lands in visibly shaking crop.
chk('Drive69 canter landing in sarson = full crop shake',
  cropActorStrength('horse', 6.5) > .7
  && cropShake(cropActorStrength('horse', 6.5)) > 0,
  `str=${cropActorStrength('horse', 6.5).toFixed(2)}`);

console.log(fail ? `baadFences.test: ${fail} FAIL` : 'baadFences.test: all ok');
process.exit(fail ? 1 : 0);
