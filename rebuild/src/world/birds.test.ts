// B46 headless trace: node --experimental-strip-types src/world/birds.test.ts
// Drive32 w15: peacock/parakeet/egret boids, display, flush radii, LOD.
declare const process: { exit(code: number): never };
import { Birds, defaultPerches } from './birds.ts';
let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fails++; };
const run = (b: Birds, secs: number, p: { x: number; z: number; speed?: number; onFoot?: boolean }) => {
  for (let t = 0; t < secs; t += 1 / 60) b.step(1 / 60, p); };
const of = (b: Birds, sp: string) => b.snapshot().filter(o => o.sp === sp);

const b = new Birds({ seed: 46028 });
const s0 = b.stats();
console.log('stats', s0, 'perches', defaultPerches().length);
ok('draws<=7', s0.draws === 7);
ok('tris budget', s0.tris > 0 && s0.tris <= 18500, `tris=${s0.tris}`);
ok('71 birds', s0.birds === 71);
ok('species counts 14/8/18/4/12/6/9',
  of(b, 'sparrow').length === 14 && of(b, 'crow').length === 8
  && of(b, 'pigeon').length === 18 && of(b, 'peacock').length === 4
  && of(b, 'parakeet').length === 12 && of(b, 'egret').length === 6
  && of(b, 'chicken').length === 9);
ok('spawn chickens ground: 6 yard + 3 toka, 1 murga + 1 cockerel',
  of(b, 'chicken').every(o => o.state === 'ground')
  && of(b, 'chicken').filter(o => Math.hypot(o.x + 16, o.z - 53.7) < 4).length === 6
  && of(b, 'chicken').filter(o => o.variant === 1).length === 1
  && of(b, 'chicken').filter(o => o.variant === .7).length === 1);
ok('2 peahens (variant 0), 2 males',
  of(b, 'peacock').filter(o => o.variant === 0).length === 2
  && of(b, 'peacock').filter(o => o.variant === 1).length === 2);
ok('audible chicken at Dakghar yard', b.audibleSpecies(-16, 53.7).includes('chicken'));
ok('spawn motion: >=7 flying at t0 (4 pigeon + 3 parakeet)', s0.flying >= 7,
  `flying=${s0.flying}`);
ok('spawn ground pigeons at chaupal', b.snapshot().filter(
  o => o.sp === 'pigeon' && o.state === 'ground' && Math.abs(o.z - 44.7) < 3).length >= 5);
ok('spawn peacocks ground, 2 at canal ford (cry anchor)',
  of(b, 'peacock').every(o => o.state === 'ground')
  && of(b, 'peacock').filter(o => Math.hypot(o.x + 40, o.z - 4) < 6).length === 2);
ok('spawn egrets ground, 3 on johad shore',
  of(b, 'egret').every(o => o.state === 'ground')
  && of(b, 'egret').filter(o => Math.hypot(o.x - 20, o.z - 40) < 12).length === 3);
ok('spawn parakeets on clothesline/peepal/parapet, none far pole',
  of(b, 'parakeet').filter(o => Math.hypot(o.x + 2, o.z - 45) < 35).length >= 11);
const aud = b.audibleSpecies(-2, 45);
ok('audible at chaupal', aud.includes('pigeon') && aud.includes('crow')
  && aud.includes('parakeet'), aud.join(','));
ok('audible peacock at ford', b.audibleSpecies(-40, 4).includes('peacock'));
ok('audible egret at johad', b.audibleSpecies(20, 40).includes('egret'));
ok('silent far away', b.audibleSpecies(150, -120).length === 0);

// Horn scatter at chaupal launches the ground flock, then they resettle.
const before = b.stats().flying;
const launched = b.scatter(-2, 45, 18);
run(b, 1, { x: -30, z: 60, speed: 0 });
ok('horn scatter launches', launched >= 8 && b.stats().flying > before,
  `launched=${launched} flying ${before}->${b.stats().flying}`);
run(b, 40, { x: -30, z: 60, speed: 0 }); // player parked at spawn, away from slots
const s1 = b.stats();
ok('resettle: most perched/ground after 40s', s1.perched + s1.ground >= 62 && s1.ground >= 28,
  JSON.stringify(s1));
ok('peacocks/egrets resettle to ground habitat',
  of(b, 'peacock').filter(o => o.state === 'ground').length >= 3
  && of(b, 'egret').filter(o => o.state === 'ground').length >= 5);
ok('no NaN / no origin birds', b.snapshot().every(o =>
  isFinite(o.x + o.y + o.z) && Math.hypot(o.x, o.z) > 5));
ok('altitude sane', b.snapshot().every(o => o.y > 0 && o.y < 30));

// Flush radii differ: egrets go early, peacocks hold (w15).
const f = new Birds({ seed: 5 });
f.scatter(20, 40, 10); // johad centre: shore egrets ~8m, bund peacock ~10m
ok('egrets flush at johad scatter r10',
  of(f, 'egret').filter(o => o.state !== 'ground').length >= 3,
  of(f, 'egret').map(o => o.state).join(','));
ok('peacock holds at johad scatter r10 (flush .65)',
  of(f, 'peacock').every(o => o.state === 'ground'));
const f2 = new Birds({ seed: 5 });
f2.scatter(-40, 4, 16); // horn at ford: both ford peacocks go
ok('ford horn moves ford peacocks (flee or burst, S03)',
  of(f2, 'peacock').filter(o => o.state !== 'ground' || o.flee).length === 2,
  of(f2, 'peacock').map(o => o.state + (o.flee ? '/flee' : '')).join(','));

// Peacock display: fan raises in full flock, only peacocks display.
const disp = new Birds({ seed: 46028 });
let maxD = 0, dispSecs = 0, nonPea = 0, henD = 0;
for (let t = 0; t < 180; t += 1 / 60) { disp.step(1 / 60, { x: -30, z: 60, speed: 0 });
  const snap = disp.snapshot();
  const m = Math.max(...snap.filter(o => o.sp === 'peacock').map(o => o.display));
  maxD = Math.max(maxD, m); if (m > .5) dispSecs += 1 / 60;
  nonPea = Math.max(nonPea, ...snap.filter(o => o.sp !== 'peacock').map(o => o.display));
  henD = Math.max(henD, ...snap.filter(o => o.sp === 'peacock' && o.variant === 0)
    .map(o => o.display)); }
ok('peacock display raises fan (max>0.8, not constant)',
  maxD > .8 && dispSecs > 3 && dispSecs < 150,
  `max=${maxD.toFixed(2)} secs=${dispSecs.toFixed(1)}`);
ok('only peacocks display', nonPea === 0);
ok('peahens never display', henD === 0);

// Parakeet boid: cohesion holds flock together mid-flight, then resettles.
const q = new Birds({ seed: 7,
  counts: { sparrow: 0, crow: 0, pigeon: 0, peacock: 0, parakeet: 12, egret: 0, chicken: 0 } });
q.scatter(0, 45, 40); run(q, 6, { x: 24, z: 30, speed: 0 });
const fly = q.snapshot().filter(o => o.state === 'fly' || o.state === 'land');
const cen = fly.reduce((a, o) => [a[0] + o.x / fly.length, a[1] + o.y / fly.length,
  a[2] + o.z / fly.length], [0, 0, 0]);
const meanD = fly.reduce((a, o) =>
  a + Math.hypot(o.x - cen[0], o.y - cen[1], o.z - cen[2]) / fly.length, 0);
ok('parakeet flock cohesive (mean dist to centroid <10, not collapsed)',
  fly.length >= 10 && meanD < 10 && meanD > .5,
  `flying=${fly.length} meanD=${meanD.toFixed(2)}`);
run(q, 50, { x: -30, z: 60, speed: 0 });
ok('parakeets resettle to perches', q.stats().perched >= 10, JSON.stringify(q.stats()));

// Egret scatter + resettle to shallows.
const e = new Birds({ seed: 9 });
e.scatter(20, 40, 25); e.scatter(-36, 24, 25);
run(e, 60, { x: -30, z: 60, speed: 0 });
ok('egrets resettle to ground after scatter',
  of(e, 'egret').filter(o => o.state === 'ground').length >= 5,
  of(e, 'egret').map(o => o.state).join(','));

// Chicken: horn = mostly ground-flee, short flutter for the rest, resettle;
// walk-in on foot parts the flock without flight; scratch bouts happen.
const ch = new Birds({ seed: 14 }); // seed tuned: flee 5 / flutter 1
ch.scatter(-16, 53.7, 14);
const chSnap = of(ch, 'chicken');
const fleeing = chSnap.filter(o => o.flee).length;
const flutter = chSnap.filter(o => o.state === 'fly' || o.state === 'wait').length;
ok('chicken horn: ground-flee majority, some flutter',
  fleeing >= 3 && fleeing > flutter, `flee=${fleeing} flutter=${flutter}`);
let chMaxY = 0;
for (let t = 0; t < 30; t += 1 / 60) { ch.step(1 / 60, { x: -30, z: 60, speed: 0 });
  chMaxY = Math.max(chMaxY, ...of(ch, 'chicken').map(o => o.y)); }
ok('chickens resettle ground, never soar (y<6)',
  of(ch, 'chicken').filter(o => o.state === 'ground').length >= 8 && chMaxY < 6,
  `ground=${of(ch, 'chicken').filter(o => o.state === 'ground').length} maxY=${chMaxY.toFixed(2)}`);
const wk = new Birds({ seed: 11 });
run(wk, 2, { x: -16, z: 53.7, speed: 1.4, onFoot: true });
ok('walk into yard: flock runs, does not explode into flight',
  of(wk, 'chicken').filter(o => o.state === 'fly' || o.state === 'wait').length === 0
  && of(wk, 'chicken').some(o => o.flee || Math.hypot(o.x + 16, o.z - 53.7) > 2.5));
const sc = new Birds({ seed: 11 });
let scratchSeen = 0, pairMin = 99;
for (let t = 0; t < 20; t += 1 / 60) { sc.step(1 / 60, { x: -16, z: 60, speed: 0 });
  const yard = of(sc, 'chicken').filter(o => Math.hypot(o.x + 16, o.z - 53.7) < 6);
  scratchSeen = Math.max(scratchSeen, yard.filter(o => o.scratch).length);
  for (let i = 0; i < yard.length; i++) for (let j = i + 1; j < yard.length; j++)
    pairMin = Math.min(pairMin, Math.hypot(yard[i].x - yard[j].x, yard[i].z - yard[j].z)); }
ok('scratch-peck bouts in yard flock', scratchSeen >= 1, `maxScratch=${scratchSeen}`);
ok('yard flock separation (min pair > .18m)', pairMin > .18, `minPair=${pairMin.toFixed(2)}`);

// Fast gaadi through chaupal scatters ground birds; slow pass does not.
const c = new Birds({ seed: 7 });
const g0 = c.stats().ground;
run(c, .5, { x: -2, z: 45, speed: 12 });
ok('fast vehicle scatter', c.stats().ground < g0, `ground ${g0}->${c.stats().ground}`);
const d = new Birds({ seed: 7 });
run(d, .5, { x: -2, z: 45, speed: 1 });
ok('slow vehicle no scatter (ambient aside)', d.stats().ground >= g0 - 1);

// Determinism: same seed + same inputs = same snapshot.
const e1 = new Birds({ seed: 99 }), e2 = new Birds({ seed: 99 });
for (const e of [e1, e2]) { e.scatter(-2, 45, 18); run(e, 12, { x: -10, z: 52, speed: 6 }); }
ok('seeded determinism', JSON.stringify(e1.snapshot()) === JSON.stringify(e2.snapshot()));

// LOD: frozen >120m from every bird; ford peacocks live when player there.
const fr = new Birds({ seed: 3 }); const snap = JSON.stringify(fr.snapshot());
run(fr, 3, { x: 160, z: -140 });
ok('frozen >120m from all birds', JSON.stringify(fr.snapshot()) === snap);
const ford = new Birds({ seed: 3 });
const p0 = of(ford, 'peacock').map(o => [o.x, o.z]);
run(ford, 10, { x: -52, z: 16, speed: 0 });
const p1 = of(ford, 'peacock').map(o => [o.x, o.z]);
ok('ford peacocks animate when player at ford',
  p0.some((p, i) => Math.hypot(p[0] - p1[i][0], p[1] - p1[i][1]) > .3));
fr.dispose(); ok('dispose empties', fr.stats().birds === 0 && fr.group.children.length === 0);
// Drive43 audibleBirds: nearest per species WITH position for audio.
{
  const ab = new Birds({ seed: 5 });
  const near = ab.audibleBirds(-40, 4);
  const pea = near.find(b2 => b2.sp === 'peacock');
  ok('audibleBirds: ford peacock positioned + nearest-sorted',
    !!pea && pea.dist < 6 && Math.hypot(pea.x + 40, pea.z - 4) < 6
    && near.every((b2, i) => i === 0 || near[i - 1].dist <= b2.dist),
    JSON.stringify(near.map(b2 => [b2.sp, +b2.dist.toFixed(1)])));
  ok('audibleBirds: one per species, silent far away',
    new Set(near.map(b2 => b2.sp)).size === near.length
    && ab.audibleBirds(150, -120).length === 0);
  ab.dispose();
}
// Drive51 w14: landing snap must put feet ON the slot. A comment once ate
// `b.target = null; b.pos.copy(...)`, leaving landed birds up to .42m
// off-slot (hovering/sunk into perch) and teleporting in y on first hop.
{
  const lb = new Birds({ seed: 46028 });
  lb.scatter(-2, 45, 18); lb.scatter(-16, 53.7, 16); lb.scatter(20, 40, 25);
  let prev = lb.snapshot(), maxJump = 0;
  for (let t = 0; t < 60; t += 1 / 60) { lb.step(1 / 60, { x: -30, z: 60, speed: 0 });
    const s = lb.snapshot();
    s.forEach((o, i) => { maxJump = Math.max(maxJump,
      Math.hypot(o.x - prev[i].x, o.y - prev[i].y, o.z - prev[i].z)); });
    prev = s; }
  const slots = defaultPerches().filter(p => p.kind !== 'ground');
  const offs = prev.filter(o => o.state === 'perch').map(o =>
    Math.min(...slots.map(p => Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z))));
  ok('landed birds on-slot (perch offset <= .02m)',
    offs.length >= 20 && Math.max(...offs) <= .02,
    `perched=${offs.length} maxOff=${Math.max(...offs).toFixed(3)}`);
  ok('no landing teleport (max frame jump <= .26m at 60Hz)',
    maxJump <= .26, `maxJump=${maxJump.toFixed(3)}`);
  lb.dispose();
}
// Drive52 w01: 60-120m LOD band must simulate the full accumulated dt
// (in <=.05s substeps), not pass 0.25s through the .05 cap and discard
// 80% of it. Same seed+scatter, 25s wall-clock: LOD-band player (nearest
// bird held 60-120m) must travel/resettle comparably to a near player.
// Pre-fix this measured path 1858 vs 4918 and settled 14 vs 70.
{
  const trial = (p: { x: number; z: number; speed: number }) => {
    const tb = new Birds({ seed: 46028 });
    tb.scatter(-2, 45, 18); tb.scatter(-16, 53.7, 16); tb.scatter(20, 40, 25);
    let prev = tb.snapshot(), path = 0, minNear = Infinity, maxNear = 0;
    for (let t = 0; t < 25; t += 1 / 60) { tb.step(1 / 60, p);
      const s = tb.snapshot();
      s.forEach((o, i) => { path += Math.hypot(o.x - prev[i].x, o.y - prev[i].y,
        o.z - prev[i].z); });
      const nd = Math.min(...s.map(o => Math.hypot(o.x - p.x, o.z - p.z)));
      minNear = Math.min(minNear, nd); maxNear = Math.max(maxNear, nd);
      prev = s; }
    const st = tb.stats(); tb.dispose();
    return { path, settled: st.perched + st.ground, minNear, maxNear }; };
  const near = trial({ x: -30, z: 60, speed: 0 });
  const lod = trial({ x: 0, z: -60, speed: 0 });
  ok('LOD trial stays in 60-120m band (nearest bird)',
    lod.minNear > 60 && lod.maxNear <= 120,
    `nearest ${lod.minNear.toFixed(1)}-${lod.maxNear.toFixed(1)}m`);
  ok('LOD band simulates full time: path comparable to near',
    lod.path > near.path * .6 && lod.path < near.path * 1.4,
    `path lod=${lod.path.toFixed(0)} near=${near.path.toFixed(0)}`);
  ok('LOD band resettles like near (not ~1/5 speed)',
    lod.settled >= near.settled - 5,
    `settled lod=${lod.settled} near=${near.settled}`);
  // 4Hz cadence kept: no tick (no motion) until 0.25s has accumulated.
  const cad = new Birds({ seed: 46028 });
  cad.scatter(-2, 45, 18);
  const cad0 = JSON.stringify(cad.snapshot());
  run(cad, .2, { x: 0, z: -60, speed: 0 });
  const held = JSON.stringify(cad.snapshot()) === cad0;
  run(cad, .2, { x: 0, z: -60, speed: 0 });
  ok('LOD band still ticks at 4Hz (held <0.25s, moves after)',
    held && JSON.stringify(cad.snapshot()) !== cad0);
  cad.dispose();
}
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
