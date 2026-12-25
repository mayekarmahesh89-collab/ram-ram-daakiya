// Drive95 lane-animals: Sketchfab horse/cow/dog/camel skins.
// Gates: clip law (horse gallop weight-blend, dog clip choice,
// cow leg overlay), shipped GLB census (tris/clips/credits/
// texture cap), dog follow trot in the sim.
// Run: node --experimental-strip-types src/world/drive95Animals.test.ts
declare const process: any;
// @ts-ignore node builtin in strip-types test
import { readFileSync } from 'node:fs';
import { horseClipLaw, dogClipLaw, cowLegSwing, skinLive,
  skinNearStep, farTickStep, camelPose, horsePose }
  from './animalSkinLaw.ts';
import { Animals } from './animals.ts';

let fails = 0;
const ok = (c: boolean, m: string) => {
  console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++;
};

// Horse: idle is bind (weight 0), gallop full weight at 60 km/h,
// weight/timeScale monotonic in speed, jump holds the pose.
ok(horseClipLaw(0).weight === 0, 'horse idle weight 0 (bind stand)');
ok(horseClipLaw(16.67).weight === 1, 'horse 60km/h gallop weight 1');
{
  let mono = true, prev = -1;
  for (const s of [0, .6, 1.2, 2.2, 3.2, 6.5, 10, 16.67, 20]) {
    const w = horseClipLaw(s).weight;
    if (w < prev) mono = false; prev = w;
  }
  ok(mono, 'horse weight monotonic in speed');
  const walk = horseClipLaw(1.0), trot = horseClipLaw(3.2);
  // Drive96: walk legs are procedural (drive96HorseWalk.test);
  // the gallop clip is only a whisper of spine/tail at walk.
  ok(walk.weight > 0 && walk.weight < .15,
    `horse walk clip whisper w=${walk.weight.toFixed(2)} (procedural legs)`);
  ok(trot.weight > walk.weight && trot.timeScale > walk.timeScale,
    'horse trot stronger/faster than walk');
  const air = horseClipLaw(6.5, true);
  ok(air.weight >= .9 && air.timeScale < .3,
    'horse jump holds gallop pose (no leg cycling in air)');
  ok(horseClipLaw(NaN).weight === 0, 'horse law NaN-safe');
}

// Dog: real clips by speed/state.
ok(dogClipLaw(0, 'idle', 0, 1).clip === 'idle', 'dog idle clip');
ok(dogClipLaw(0, 'graze', 0, 1).clip === 'sniff', 'dog sniff clip');
ok(dogClipLaw(1.1, 'walk', 0, 1).clip === 'walk', 'dog walk clip');
ok(dogClipLaw(2.6, 'walk', 0, 1).clip === 'trot', 'dog follow trot clip');
ok(dogClipLaw(4.6, 'flee', 0, 1).clip === 'gallop', 'dog flee gallop clip');
{
  let sit = 0;
  for (let seed = 1; seed < 40; seed++)
    if (dogClipLaw(0, 'idle', 20, seed).clip === 'sit') sit++;
  ok(sit > 3 && sit < 36, `dog sometimes sits on long idle (${sit}/39)`);
  ok(dogClipLaw(1.1, 'walk', 0, 1).timeScale >= .6
    && dogClipLaw(9, 'flee', 0, 1).timeScale <= 2.1,
    'dog timeScale clamped');
}

// Cow overlay: still at stand, lateral-sequence swing at walk.
ok(cowLegSwing(0, 1, 0).hip === 0, 'cow legs still at stand (idle clip)');
{
  const hips = [0, 1, 2, 3].map(l => cowLegSwing(l, 0, .6).hip);
  ok(hips.every(h => Math.abs(h) <= .35), 'cow hip swing bounded');
  ok(new Set(hips.map(h => h.toFixed(3))).size >= 3,
    'cow legs phase-offset (not lockstep)');
  ok(cowLegSwing(0, 1.05 * Math.PI * 2, .6).knee < 0 && cowLegSwing(2, .8 * Math.PI * 2, .6).knee > 0, 'cow knee fore-/hind+ (Drive125 probed)');
}
ok(skinLive(71, false) && !skinLive(73, false) && skinLive(500, true),
  'skin cull 72m, ridden always live');
ok(skinNearStep(true, 80, false) === false
  && skinNearStep(false, 70, false) === false
  && skinNearStep(false, 65, false) === true
  && skinNearStep(false, 500, true)
  && skinNearStep(false, NaN, false),
  'Drive126 far pause 78/66 hysteresis, ridden/NaN fail-visible');
{ let near = true, tr = 0;
  for (let i = 0; i <= 6000; i++) {
    const n = skinNearStep(near, 72 + 3 * Math.sin(i / 10), false);
    if (n !== near) tr++; near = n; }
  ok(tr === 0, 'Drive126 boundary hover zero transitions'); }
ok(farTickStep(0,.05,6.5).tick===true && farTickStep(0,.04,4.6).tick===false
  && farTickStep(0,.5,0).stepDt===.5 && farTickStep(.09,.05,1.5).acc>0,
  'Drive183 farTickStep travel-bounded/idle/remainder');
{ const p = camelPose(.65, 0);
  ok(Math.abs(2 * p.halfSweep / (p.duty / p.freq) - .65) < 1e-9,
    'camel pace no-skate identity');
  ok(p.legs[0].hip !== p.legs[1].hip, 'camel pace pairs offset'); }
{ const p = horsePose(16.67, 0);
  ok(p.halfSweep > .66 && p.halfSweep < .70,
    `gallop identity halfSweep uncapped (${p.halfSweep.toFixed(3)})`);
  ok(p.procWeight > .49 && p.procWeight < .51,
    'gallop proc floor .5 (Delta A sweep middle, unmeasured)'); }

// Shipped GLBs: census + clips + credits + texture cap.
function glbJson(file: string): any {
  const buf = readFileSync(new URL(`../../public/assets/${file}`,
    import.meta.url));
  return JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
}
function tris(g: any): number {
  let t = 0;
  for (const m of g.meshes) for (const p of m.primitives)
    t += Math.floor(g.accessors[p.indices].count / 3);
  return t;
}
const EXPECT: Record<string, { maxTris: number; clips: string[];
  author: string }> = {
  'horse.glb': { maxTris: 12000, clips: ['gallop'], author: 'Ayan' },
  'cow.glb': { maxTris: 10500, clips: ['idle'], author: 'kenchoo' },
  'camel.glb': { maxTris: 12500, clips: ['idle'], author: 'kenchoo' },
  'dog.glb': { maxTris: 35000,
    clips: ['idle', 'walk', 'trot', 'gallop', 'sniff', 'sit'],
    author: 'Animal Animator' },
};
for (const [file, exp] of Object.entries(EXPECT)) {
  const g = glbJson(file);
  ok(tris(g) <= exp.maxTris, `${file} tris ${tris(g)} <= ${exp.maxTris}`);
  const names = (g.animations ?? []).map((a: any) => a.name);
  ok(exp.clips.every(c => names.includes(c)),
    `${file} clips ${names.join(',')}`);
  ok((g.skins ?? []).length >= 1, `${file} skin/rig present (${(g.skins ?? []).length}; Drive95 meshopt quantize splits skin per primitive, same joints)`);
  ok(String(g.asset?.copyright ?? '').includes(exp.author)
    && (file === 'dog.glb' // Drive125 B3: CC BY 4.0 not asserted
      ? String(g.asset?.copyright ?? '').includes('Attribution License')
      : String(g.asset?.copyright ?? '').includes('CC-BY-4.0')),
    `${file} CC BY credit in GLB`);
  ok((g.images ?? []).every((im: any) =>
    !/1024|2048|4096/.test(im.name ?? '')),
    `${file} no >512 texture names`);
}

// Dog follow: a dog 12 m away trots toward an on-foot hero and
// closes distance (was: curiosity only inside 5 m).
{
  const a = new Animals({ seed: 7 });
  const before = a.snapshot().filter(s => s.sp === 'dog');
  // Stage hero 12 m east of dog-0's home area; step 6 s.
  const d0 = before[0];
  const px = d0.x + 12, pz = d0.z;
  let minD = 1e9;
  for (let i = 0; i < 360; i++) {
    a.step(1 / 60, { x: px, z: pz, speed: 1.4, onFoot: true });
    const d = a.snapshot().find(s => s.id === 'dog-0')!;
    minD = Math.min(minD, Math.hypot(d.x - px, d.z - pz));
  }
  ok(minD < 4, `dog follows hero from 12m (closest ${minD.toFixed(1)}m)`);
  a.dispose?.();
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
