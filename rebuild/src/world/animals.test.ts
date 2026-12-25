// Drive29 W09 headless trace: node --experimental-strip-types animals.test.ts
// (run where 'three' + './entities' resolve, e.g. copied into rebuild/src/world)
declare const process: { exit(code: number): never };
import { Animals, grassBundleGeometry, GRASS_CARRIERS,
  GrassCarrierRoute, animalGeometry, doorClearance, pushOutOfDoorPath,
  idlePose, animalGait, bovineGait, bovineLegPose, bovineRuminating,
  BOVINE_TOUCHDOWN, coatFor, COATS, boundBlend, swingLift,
  horseGait, horsePhaseOffsets, smallStockPhaseOffsets,
  swingClearance, slopePitchRoll, gaitDuty, quadrupedLegPose,
  horseDuty, horseLegPose, horseHeadNod, horseBodyRoll,
  BOVINE_HEAD_COUNTER, SMALL_STOCK_HEAD_COUNTER, smallStockBodyRoll, bovineBodyRoll,
  gaitBob, gaitAmpStep, gaitRateScale, herdSeparation,
  herdShare, separationCapSpeed, gripTurnCap, hornFleeDir, TURN_GRIP,
  smallStockAccel, SMALL_STOCK_DECEL, temperament, scrubClosing,
  horseBarrelShrink, saddleBlanketMotif, SADDLE_BLANKET, hairStrandShade,
  ANIMAL_HOMES }
  from './animals.ts';
import { insideHaveli, insideDakghar } from './dakghar.ts';
import { ColliderRegistry, circleContact } from './colliders.ts';
import { capsuleContact } from './horseRide.ts';
import { themeGradeHex } from './theme.ts';
let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const run = (a: Animals, secs: number, p = { x: -60, z: 90, speed: 0, onFoot: false }) => {
  for (let t = 0; t < secs; t += 1 / 60) a.step(1 / 60, p); };

const sounds: string[] = [];
const a = new Animals({ seed: 29009, onSound: id => sounds.push(id) });
const s0 = a.stats(); console.log('stats', s0);
// Drive37 V04 perf budget (hidden_files/drive37/V04-perf/REPORT.md):
// submitted at spawn = 5 draws / 17,504 tris; fodder hidden until dropped.
// Caps are the Drive37 animal allocation inside 130 draws / 300k tris:
// any realism addition must stay net-neutral past these numbers or bring
// its own offset (culling/LOD) — spawn headroom is only ~18k tris total.
ok('draws=5 at spawn (fodder hidden, not a phantom 6th)', s0.draws === 5);
ok('tris budget <=18k submitted at spawn', s0.tris > 1000 && s0.tris <= 18000, `tris=${s0.tris}`);
// caps: A02+A03 geometry, total submitted 17326 < 17504 V04 baseline / 18k cap
for (const [sp, cap] of [['buffalo', 1400], ['cow', 1250], ['horse', 1300], // Drive67 lane11 +48 stirrup tris
    ['goat', 950], ['dog', 850]] as const)
  ok(`per-instance tris ${sp} <= ${cap}`,
    animalGeometry(sp).attributes.position.count / 3 <= cap,
    `tris=${animalGeometry(sp).attributes.position.count / 3}`);
// Drive67 lane11 tack contact on the BUILT horse geometry:
// saddle top at the sit point, rein reaching the hand socket,
// stirrup tread under the sole. Before: seatY 1.48 vs saddle
// top 1.62 (butt buried 14cm), rein ended 24.6cm from the
// hand, nearest vertex 15cm from the sole (no stirrups).
{
  const { HORSE_RIDE } = await import('./horseRide.ts');
  const g = animalGeometry('horse');
  const pos = g.attributes.position;
  let saddleTop = -9, reinNear = 1e9, treadTop = -9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(x) < .12 && Math.abs(z) < .06)
      saddleTop = Math.max(saddleTop, y);
    reinNear = Math.min(reinNear, Math.hypot(
      x - HORSE_RIDE.reinX, y - HORSE_RIDE.reinY, z - HORSE_RIDE.reinZ));
    // tread box footprint under the sole (face centre has no
    // vertex, so gate the top face height in the footprint)
    if (x > .28 && x < .38 && Math.abs(z - HORSE_RIDE.stirrupZ) < .09
        && y > .9 && y < 1.02) treadTop = Math.max(treadTop, y);
  }
  console.log(`  horse saddleTop ${saddleTop.toFixed(3)} seatY ${HORSE_RIDE.seatY} reinNear ${(reinNear*100).toFixed(1)}cm treadTop ${treadTop.toFixed(3)} sole ${(HORSE_RIDE.stirrupY - .145).toFixed(3)} (lane11)`);
  ok('saddle top within 2cm over seatY (lane11)',
    saddleTop - HORSE_RIDE.seatY >= 0 && saddleTop - HORSE_RIDE.seatY <= .02,
    `top=${saddleTop.toFixed(3)}`);
  ok('rein geometry reaches hand socket <3cm (lane11)', reinNear < .03,
    `near=${(reinNear*100).toFixed(1)}cm`);
  ok('stirrup tread top = sole plane +-5mm (lane11)',
    Math.abs(treadTop - (HORSE_RIDE.stirrupY - .145)) <= .005,
    `treadTop=${treadTop.toFixed(3)}`);
}
ok('17 animals, all 5 species', s0.animals === 17 &&
  ['buffalo', 'cow', 'horse', 'goat', 'dog'].every(sp =>
    a.snapshot().some(o => o.sp === sp)));
ok('spawn-visible grazing stock', s0.grazing >= 8, `grazing=${s0.grazing}`);
ok('colliders for all', a.colliders().length === 17 &&
  a.colliders().filter(c => c.profile === 'animal-immovable').length === 6);
ok('grass bundle geometry + 3 carriers',
  grassBundleGeometry().attributes.position.count > 100 && GRASS_CARRIERS.length === 3);

// Determinism
const b = new Animals({ seed: 29009 }); run(a, 5); run(b, 5);
ok('deterministic seeded sim', JSON.stringify(a.snapshot()) === JSON.stringify(b.snapshot()));

// Horn: goats/dogs bolt, buffalo only looks up (never flees)
const goat = a.snapshot().find(o => o.sp === 'goat')!;
const moved = a.honk(goat.x - 3, goat.z, 6, false); run(a, .5);
ok('horn scatters goat', moved >= 1 && a.snapshot().some(o => o.sp === 'goat' &&
  (o.state === 'flee' || Math.hypot(o.x - goat.x, o.z - goat.z) > 1)));
const buf = a.snapshot().find(o => o.sp === 'buffalo')!;
a.honk(buf.x - 3, buf.z, 8, false); run(a, 2);
ok('buffalo never flees horn', a.snapshot().filter(o => o.sp === 'buffalo')
  .every(o => o.state !== 'flee'));

// Vehicle hit: buffalo stops vehicle (closing cancelled), goat scatters
const buf2 = a.snapshot().find(o => o.sp === 'buffalo')!;
const hitB = a.hitTest(buf2.x - 1.2, buf2.z, 8, 0, 900);
ok('buffalo hit stops vehicle + shor/izzat', !!hitB && hitB.sp === 'buffalo' &&
  hitB.vehicleDvx < -6 && hitB.shor >= 10 && hitB.izzat === -2 && hitB.tier === 'stagger', // wB: shoved, not launched
  JSON.stringify(hitB));
ok('hit cooldown gates repeat', a.hitTest(buf2.x - 1.2, buf2.z, 8, 0, 900) === null);
const goat2 = a.snapshot().find(o => o.sp === 'goat')!;
const hitG = a.hitTest(goat2.x - .8, goat2.z, 6, 0, 900);
ok('goat hit scatters, light vehicle loss', !!hitG && hitG.moved &&
  Math.abs(hitG.vehicleDvx) < 2 && hitG.sound === 'goat-bleat', JSON.stringify(hitG));
// Drive61 wB: creeping contact no longer passes through — goat darts.
const creepA = new Animals({ seed: 61 }); const creepGoat = creepA.snapshot().find(o => o.sp === 'goat')!;
const creep = creepA.hitTest(creepGoat.x - .5, creepGoat.z, .2, 0, 900);
ok('wB creep goat darts, no shor', !!creep && creep.tier === 'nudge' && creep.moved && creep.shor === 0, JSON.stringify(creep));

// Fodder drop: grazers converge and eat. Drive126 compound keep-out
// (insideHaveli = whole haveli, world x -10..6 z 28.5..41.5) made
// cow.x+4 land inside a room; the cow was ejected to the veranda
// and never ate. Drop west of the compound, still 4m from the cow.
const cow = a.snapshot().find(o => o.sp === 'cow')!;
const called = a.dropFodder(cow.x - 4, cow.z);
run(a, 16);
ok('fodder calls grazers, some eat', called >= 1 &&
  a.snapshot().some(o => o.state === 'eat' && o.graze > .8),
  `called=${called} states=${a.snapshot().map(o => o.state).join(',')}`);

// Dog approaches player on foot
const dog = a.snapshot().find(o => o.sp === 'dog')!;
run(a, 3, { x: dog.x + 3.5, z: dog.z, speed: 0, onFoot: true });
const dog2 = a.snapshot().find(o => o.id === dog.id)!;
ok('dog trots to player on foot', Math.hypot(dog2.x - (dog.x + 3.5), dog2.z - dog.z) < 2.2,
  `d=${Math.hypot(dog2.x - (dog.x + 3.5), dog2.z - dog.z).toFixed(2)}`);

// Long run: nobody escapes home range wildly, no NaN
run(a, 60);
ok('60s stable, finite, near homes', a.snapshot().every(o =>
  isFinite(o.x) && isFinite(o.z) && Math.abs(o.x) < 70 && Math.abs(o.z) < 100));

// Drive30 w01 staged buffalo: pinned graze/look, never wanders/flees.
const c = new Animals({ seed: 7 });
// Drive32 w02: OPENING_STAGE.buffalo spot (off the door path)
ok('stage buffalo-0', c.stage('buffalo-0', -21.3, 51.2, 1.2));
c.honk(-24, 51.2, 9, false); run(c, 20, { x: -16.2, z: 54.6, speed: 0, onFoot: true });
const staged = c.snapshot().find(o => o.id === 'buffalo-0')!;
ok('pinned buffalo unmoved after horn+20s', staged.pinned &&
  staged.x === -21.3 && staged.z === 51.2 && staged.state !== 'flee',
  JSON.stringify(staged));
ok('notice looks up', c.notice('buffalo-0') &&
  c.snapshot().find(o => o.id === 'buffalo-0')!.state === 'look');
const hitP = c.hitTest(-22.6, 51.2, 8, 0, 900);
ok('pinned buffalo still immovable hit', !!hitP && !hitP.moved && hitP.vehicleDvx < -6);
ok('release resumes wander', c.release('buffalo-0') &&
  !c.snapshot().find(o => o.id === 'buffalo-0')!.pinned);
// --- Drive30 w03: registry colliders ---
{
  const reg = new ColliderRegistry();
  // A house wall across the goat pen + a steppable bund animals cross.
  reg.register({ id: 'test:wall', x: 5, z: 48, y0: 0, y1: 3, cls: 'hard',
    material: 'brick', shape: { kind: 'obb', hw: .3, hd: 6, rot: 0 },
    visual: { bounds: [4.7, 42, 5.3, 54], src: 'test' } });
  const c3 = new Animals({ seed: 7, registry: reg });
  const animalCols = reg.all().filter(k => k.role === 'animal');
  ok('w03 17 animal capsules registered', animalCols.length === 17 &&
    animalCols.every(k => k.shape.kind === 'capsule2d' && k.entity));
  ok('w03 immovable=hard scatter=pushable, all vehiclePushable',
    animalCols.filter(k => k.cls === 'hard').length === 6 &&
    animalCols.filter(k => k.cls === 'pushable').length === 11 &&
    animalCols.every(k => k.vehiclePushable));
  ok('w03 animals absent from legacy view (camera snapshot safety)',
    !reg.legacyCircles().some(k => k.id.startsWith('animal:')) &&
    reg.legacyBoxes().some(k => k.id === 'test:wall'));
  // Hero-sized circle at a buffalo centre contacts; 3m away clears.
  const buf = c3.snapshot().find(o => o.sp === 'buffalo')!;
  const bufCol = reg.get(`animal:${buf.id}`)!;
  ok('w03 hero blocked by buffalo capsule',
    !!circleContact(bufCol, buf.x, buf.z, .35) &&
    !circleContact(bufCol, buf.x + 3, buf.z + 3, .35));
  // Sync: registry pose follows the animal after stepping.
  run(c3, 10);
  const buf2 = c3.snapshot().find(o => o.id === buf.id)!;
  const synced = reg.get(`animal:${buf.id}`)!;
  ok('w03 registry syncs to animal pose',
    Math.abs(synced.x - buf2.x) < 1e-9 && Math.abs(synced.z - buf2.z) < 1e-9);
  // No animal penetrates the test wall after 30s of wander/flee.
  c3.honk(4, 48, 8, false); run(c3, 30);
  const wall = reg.get('test:wall')!;
  ok('w03 animals never inside static wall',
    c3.snapshot().every(o => !circleContact(wall, o.x, o.z, .2)),
    c3.snapshot().filter(o => circleContact(wall, o.x, o.z, .2))
      .map(o => o.id).join(','));
  c3.dispose();
  ok('w03 dispose removes animal colliders',
    reg.all().every(k => k.role !== 'animal') && reg.size === 1);
}

// --- Drive30 w03: grass carrier routing ---
{
  ok('w03 carriers have names/waypoints/stagger',
    GRASS_CARRIERS.length === 3 && GRASS_CARRIERS.every(d =>
      d.name && d.waypoints.length >= 4 &&
      d.waypoints[0][0] === d.from[0] && d.waypoints[0][1] === d.from[1] &&
      d.waypoints.at(-1)![0] === d.to[0] && d.waypoints.at(-1)![1] === d.to[1]));
  // Simulate each route at its own speed: full cycle must drop once,
  // pick up once, loaded only on the home leg, and return to start leg.
  for (const def of GRASS_CARRIERS) {
    const route = new GrassCarrierRoute(def);
    let [x, z] = route.startPose();
    let drops = 0, pickups = 0, loadedWrong = 0, dist = 0;
    for (let t = 0; t < 400 && (drops < 1 || pickups < 1); t += 1 / 30) {
      const st = route.step(1 / 30, x, z);
      if (st.event === 'drop') drops++;
      if (st.event === 'pickup') pickups++;
      if (st.loaded !== (st.phase === 'toHome')) loadedWrong++;
      const d = Math.hypot(st.tx - x, st.tz - z);
      if (d > 0 && st.speed > 0) {
        const move = Math.min(d, st.speed / 30);
        x += (st.tx - x) / d * move; z += (st.tz - z) / d * move; dist += move;
      }
    }
    ok(`w03 route ${def.id} full cycle drop+pickup`, drops === 1 && pickups >= 1 &&
      loadedWrong === 0 && dist > 35, `drops=${drops} pickups=${pickups} dist=${dist.toFixed(0)}`);
  }
}

// --- Drive30 w03: ambient vocalisations sparse + near only ---
{
  const heard: string[] = [];
  const near = new Animals({ seed: 11, onSound: id => heard.push(id) });
  const buf = near.snapshot().find(o => o.sp === 'buffalo')!;
  run(near, 60, { x: buf.x + 6, z: buf.z, speed: 0, onFoot: true });
  const voices = heard.filter(id => !id.startsWith('step-'));
  const steps = heard.filter(id => id.startsWith('step-'));
  ok('w03 ambient voices near player, sparse', voices.length >= 1 && voices.length <= 40,
    `heard=${voices.length} ${[...new Set(voices)].join(',')}`);
  ok('X09 footfalls emitted near, bounded (audio budgets audibility)',
    steps.length >= 10 && steps.length <= 600, `steps=${steps.length}`);
  const farHeard: string[] = [];
  const far = new Animals({ seed: 11, onSound: id => farHeard.push(id) });
  run(far, 60, { x: -120, z: -80, speed: 0, onFoot: true });
  ok('w03 no ambient voices far away', farHeard.length === 0, `heard=${farHeard.length}`);
}

// --- Drive32 w01: dog (and every animal) off the Dakghar counter ---
{
  const d = new Animals({ seed: 32001 });
  const inside = (o: { x: number; z: number }) =>
    o.x > -23 && o.x < -13 && o.z > 39.52 && o.z < 48.10;
  ok('Drive32 no animal spawns inside Dakghar',
    d.snapshot().every(o => !inside(o)),
    d.snapshot().filter(inside).map(o => o.id).join(','));
  // Hero stands inside at the counter for 30s: dogs trot to the door
  // and wait; nobody crosses the threshold to the counter run.
  run(d, 30, { x: -18, z: 44.8, speed: 0, onFoot: true });
  ok('Drive32 no animal enters Dakghar after hero (dog off counter)',
    d.snapshot().every(o => !inside(o)),
    d.snapshot().filter(inside).map(o => `${o.id}@${o.x.toFixed(1)},${o.z.toFixed(1)}`).join(' '));
  ok('Drive32 dogs finite after threshold stops',
    d.snapshot().filter(o => o.sp === 'dog')
      .every(o => isFinite(o.x) && isFinite(o.z)));
  if (fails) process.exit(1);
  console.log('animals Drive32 tests PASS');
}

// --- Drive74: no animal inside the haveli (Drive73 tester frame 01:
// cow in the room, hero teleport (-2,37) pushed out to (-2,34.1)) ---
{
  // Every SPEC home incl. spares beyond n: cow [-8,39.5]/[-6,37]
  // and goat spare [2,36] were inside the hall (inner faces
  // x[-9.65,5.65] z[34.85,41.15]).
  const badHomes = Object.entries(ANIMAL_HOMES).flatMap(([sp, hs]) =>
    hs.filter(([x, z]) => insideHaveli(x, z) || insideDakghar(x, z))
      .map(([x, z]) => `${sp}@${x},${z}`));
  ok('Drive74 every animal home outside haveli+dakghar',
    badHomes.length === 0, badHomes.join(' '));
  const h = new Animals({ seed: 74001 });
  ok('Drive74 no animal spawns inside haveli',
    h.snapshot().every(o => !insideHaveli(o.x, o.z)),
    h.snapshot().filter(o => insideHaveli(o.x, o.z))
      .map(o => `${o.id}@${o.x.toFixed(1)},${o.z.toFixed(1)}`).join(' '));
  // Hero stands at the tester teleport point inside the hall for
  // 60s: dogs trot to the darwaza and wait, stock grazes west,
  // nobody crosses the threshold (was: cow-0/1 already inside).
  run(h, 60, { x: -2, z: 37, speed: 0, onFoot: true });
  ok('Drive74 no animal enters haveli after hero (60s inside)',
    h.snapshot().every(o => !insideHaveli(o.x, o.z)),
    h.snapshot().filter(o => insideHaveli(o.x, o.z))
      .map(o => `${o.id}@${o.x.toFixed(1)},${o.z.toFixed(1)}`).join(' '));
  // Stock capsule + hero r.35 must clear the teleport point, or
  // heroFinalResolve shoves the hero into the back wall again.
  const stockNear = h.colliders().filter(c => c.r >= .9
    && Math.hypot(c.x + 2, c.z - 37) < c.capHalf + c.capR + .35);
  ok('Drive74 no stock capsule reaches hero point (-2,37)',
    stockNear.length === 0, stockNear.map(c => c.id).join(' '));
  ok('Drive74 animals finite after haveli threshold stops',
    h.snapshot().every(o => isFinite(o.x) && isFinite(o.z)));
  if (fails) process.exit(1);
  console.log('animals Drive74 haveli tests PASS');
}

// --- Drive32 w16: hit / dodge / scold (cow/horse/goat/dog) ---
{
  const homes = { buffalo: [[-80, -80]] as [number, number][],
    cow: [[0, 0]] as [number, number][], horse: [[60, 0]] as [number, number][],
    goat: [[0, 60]] as [number, number][], dog: [[60, 60]] as [number, number][] };
  const mk = () => new Animals({ seed: 32016, homes });
  const near = (a: Animals, sp: string) => a.snapshot().find(o => o.sp === sp)!;
  const face = (fx: number, fz: number, tx: number, tz: number) =>
    Math.atan2(tx - fx, tz - fz);

  // Dodge: horse sidesteps a fast vehicle early, cow barely shifts
  // (roadblock at speed), slow/offset vehicle triggers nothing.
  for (const [sp, minLat, maxLat] of [['horse', 1.5, 9], ['cow', .15, 1.2],
      ['goat', .8, 9], ['dog', .8, 9]] as const) {
    const a = mk(), t0 = near(a, sp);
    let dodged = false;
    for (let t = 0; t < 1.2; t += 1 / 60) {
      const px = t0.x - 14 + 10 * t, pz = t0.z;
      a.step(1 / 60, { x: px, z: pz, speed: 10, onFoot: false, vx: 10, vz: 0 });
      if (near(a, sp).state === 'dodge') dodged = true;
    }
    const t1 = a.snapshot().find(o => o.id === t0.id)!;
    const lat = Math.abs(t1.z - t0.z);
    ok(`w16 ${sp} dodges fast vehicle`, dodged && lat >= minLat && lat <= maxLat,
      `lat=${lat.toFixed(2)} state=${t1.state}`);
  }
  { const a = mk(), h = near(a, 'horse');
    for (let t = 0; t < 2; t += 1 / 60)
      a.step(1 / 60, { x: h.x - 8 + 2.5 * t, z: h.z, speed: 2.5,
        onFoot: false, vx: 2.5, vz: 0 });
    ok('w16 slow vehicle no dodge', near(a, 'horse').state !== 'dodge'); }
  { const a = mk(), h = near(a, 'horse');
    for (let t = 0; t < 1.2; t += 1 / 60)
      a.step(1 / 60, { x: h.x - 14 + 10 * t, z: h.z + 4, speed: 10,
        onFoot: false, vx: 10, vz: 0 });
    ok('w16 offset vehicle (4m miss) no dodge',
      a.snapshot().filter(o => o.sp === 'horse').every(o => o.state !== 'dodge')); }
  { const a = mk(); a.stage('buffalo-0', -80, -80, 0);
    for (let t = 0; t < 1; t += 1 / 60)
      a.step(1 / 60, { x: -94 + 10 * t, z: -80, speed: 10,
        onFoot: false, vx: 10, vz: 0 });
    const b = a.snapshot().find(o => o.id === 'buffalo-0')!;
    ok('w16 pinned buffalo never dodges', b.x === -80 && b.state !== 'dodge'); }

  // Scold: cow ambles aside by voice (+izzat once), repeat = stubborn;
  // dog bolts; buffalo needs persistence; facing away = nobody.
  { const a = mk(), cow = near(a, 'cow');
    const px = cow.x - 5, pz = cow.z;
    const out = a.scold(px, pz, face(px, pz, cow.x, cow.z))!;
    ok('w16 scold moves cow, +izzat, moo', !!out && out.moved && !out.stubborn &&
      out.izzat === 1 && out.sound === 'cow-moo', JSON.stringify(out));
    const again = a.scold(px, pz, face(px, pz, cow.x, cow.z))!;
    ok('w16 re-scold inside cooldown = stubborn, no farm',
      again.stubborn && !again.moved && again.izzat === 0);
    run(a, 9);
    const cow2 = a.snapshot().find(o => o.id === cow.id)!;
    ok('w16 scolded cow actually clears sideways >2.5m',
      Math.hypot(cow2.x - cow.x, cow2.z - cow.z) > 2.5,
      `moved=${Math.hypot(cow2.x - cow.x, cow2.z - cow.z).toFixed(1)}`);
    ok('w16 scold facing away = null',
      a.scold(cow2.x + 5, cow2.z, face(cow2.x + 5, cow2.z, cow2.x + 20, cow2.z)) === null); }
  { const a = mk(); a.stage(near(a, 'dog').id, 120, 120, 0);
    const dog = near(a, 'dog'); a.release(dog.id);
    const out = a.scold(dog.x - 4, dog.z, face(dog.x - 4, dog.z, dog.x, dog.z))!;
    run(a, 1);
    const d2 = a.snapshot().find(o => o.id === dog.id)!;
    ok('w16 scold bolts dog', out.moved && out.sound === 'dog-bark' &&
      Math.hypot(d2.x - dog.x, d2.z - dog.z) > 1.5); }
  { const a = mk(), buf = near(a, 'buffalo');
    const px = buf.x - 5, pz = buf.z, hd = face(px, pz, buf.x, buf.z);
    const first = a.scold(px, pz, hd)!;
    run(a, 6.5);
    const buf2 = a.snapshot().find(o => o.id === buf.id)!;
    const second = a.scold(buf2.x - 5, buf2.z,
      face(buf2.x - 5, buf2.z, buf2.x, buf2.z))!;
    ok('w16 buffalo yields only to 2nd scold',
      !first.moved && first.stubborn && second.moved,
      `${first.line} | ${second.line}`); }

  // Shove (on-foot hit): dog yelps/flees, horse kicks from behind
  // only, cow costs izzat + witness scolds, repeat = stubborn.
  { const a = mk(), dog = near(a, 'dog');
    const out = a.shove(dog.x - 1.4, dog.z, face(dog.x - 1.4, dog.z, dog.x, dog.z))!;
    ok('w16 shove dog yelp+flee+shor', out.moved && out.sound === 'dog-yelp' &&
      out.shor === 5 && out.witness === 'look', JSON.stringify(out));
    ok('w16 shove repeat stubborn',
      a.shove(dog.x - 1.4, dog.z, face(dog.x - 1.4, dog.z, dog.x, dog.z))?.stubborn === true); }
  { const a = mk(); a.stage(near(a, 'horse').id, 120, 0, 0);
    const h = near(a, 'horse'); a.release(h.id);
    // player behind horse facing its rump: heading = horse yaw
    const bx = h.x - Math.sin(h.yaw) * 1.6, bz = h.z - Math.cos(h.yaw) * 1.6;
    const out = a.shove(bx, bz, h.yaw)!;
    ok('w16 horse rear kick knockback', out.moved &&
      Math.hypot(out.playerDvx, out.playerDvz) > 3 && out.witness === 'scold',
      JSON.stringify(out)); }
  { const a = mk(), h = near(a, 'horse');
    const fx2 = h.x + Math.sin(h.yaw) * 1.6, fz2 = h.z + Math.cos(h.yaw) * 1.6;
    const out = a.shove(fx2, fz2, h.yaw + Math.PI)!;
    ok('w16 horse front shove sidesteps, no kick', out.moved &&
      out.playerDvx === 0 && out.playerDvz === 0); }
  { const a = mk(), cow = near(a, 'cow');
    const out = a.shove(cow.x - 1.6, cow.z, face(cow.x - 1.6, cow.z, cow.x, cow.z))!;
    run(a, 3);
    const c2 = a.snapshot().find(o => o.id === cow.id)!;
    ok('w16 shove cow: izzat-2, witness scold, barely shifts',
      out.izzat === -2 && out.witness === 'scold' &&
      Math.hypot(c2.x - cow.x, c2.z - cow.z) < 2.2, JSON.stringify(out)); }

  // Vehicle hit: species mass (horse >> goat), witness, glancing.
  { const a = mk(), h = near(a, 'horse'), g = near(a, 'goat');
    const hitH = a.hitTest(h.x - 1.2, h.z, 8, 0, 900)!;
    const hitG = a.hitTest(g.x - .8, g.z, 8, 0, 900)!;
    ok('w16 horse hit mass/shor/witness >> goat',
      Math.abs(hitH.vehicleDvx) > Math.abs(hitG.vehicleDvx) * 3 &&
      hitH.shor >= 12 && hitH.witness === 'scold' && !hitH.glancing,
      `horse dv=${hitH.vehicleDvx.toFixed(2)} goat dv=${hitG.vehicleDvx.toFixed(2)}`); }
  { const a = mk(), h = near(a, 'horse');
    for (let t = 0; t < .3; t += 1 / 60)
      a.step(1 / 60, { x: h.x - 12 + 10 * t, z: h.z, speed: 10,
        onFoot: false, vx: 10, vz: 0 });
    const h2 = a.snapshot().find(o => o.id === h.id)!;
    const hit = a.hitTest(h2.x - 1, h2.z, 8, 0, 900)!;
    ok('w16 hit mid-dodge is glancing (halved shor)',
      h2.state === 'dodge' && hit.glancing && hit.shor <= 8,
      `state=${h2.state} shor=${hit.shor}`); }
}
// --- Drive61 wB crush: tiers in the live animal sim ---
{
  const mk2 = () => new Animals({ seed: 61061 });
  const find = (a: Animals, sp: string) => a.snapshot().find(o => o.sp === sp)!;
  const far = { x: -200, z: 200, speed: 0, onFoot: false };
  // Goat at 29 km/h pickup: severe, down, travels, rises, flees.
  { const a = mk2(), g = find(a, 'goat');
    const hit = a.hitTest(g.x - .8, g.z, 8, 0, 2100)!;
    const g1 = find(a, 'goat');
    ok('wB goat severe + down state', hit.tier === 'severe' && g1.state === 'down'
      && g1.crushPhase === 'air', JSON.stringify(hit));
    let maxStep = 0, prev = { x: g1.x, z: g1.z };
    for (let t = 0; t < 20; t += 1 / 60) { a.step(1 / 60, far);
      const q = a.snapshot().find(o => o.id === g.id)!;
      maxStep = Math.max(maxStep, Math.hypot(q.x - prev.x, q.z - prev.z)); prev = q; }
    const g2 = a.snapshot().find(o => o.id === g.id)!;
    ok('wB goat travelled metres, no teleport step', Math.hypot(g2.x - g.x, g2.z - g.z) > 2
      && maxStep < .35, `moved=${Math.hypot(g2.x - g.x, g2.z - g.z).toFixed(1)} maxStep=${maxStep.toFixed(2)}`);
    ok('wB goat eventually up (flee/look, crush cleared)',
      g2.crushPhase === null && g2.state !== 'down', g2.state); }
  // Buffalo at 18 km/h pickup: stagger shove, never down.
  { const a = mk2(), b = find(a, 'buffalo');
    const hit = a.hitTest(b.x - 1.2, b.z, 5, 0, 2100)!;
    ok('wB buffalo stagger, stays up', hit.tier === 'stagger'
      && find(a, 'buffalo').crushTier === 'stagger');
    for (let t = 0; t < 4; t += 1 / 60) a.step(1 / 60, far);
    const b2 = a.snapshot().find(o => o.id === b.id)!;
    ok('wB buffalo recovered upright', b2.crushPhase === null && b2.state !== 'down'); }
  // Creep into buffalo: blocked (closing cancelled), no shor.
  { const a = mk2(), b = find(a, 'buffalo');
    const hit = a.hitTest(b.x - 1.2, b.z, .3, 0, 2100)!;
    ok('wB creep buffalo blocks gaadi', !!hit && hit.tier === 'nudge' && hit.shor === 0
      && hit.vehicleDvx < -.1, JSON.stringify(hit)); }
  // Low-speed approach: goat sidesteps before contact at 7 km/h.
  { const a = mk2(), g = find(a, 'goat');
    for (let t = 0; t < 1.2; t += 1 / 60)
      a.step(1 / 60, { x: g.x - 5 + 2 * t, z: g.z, speed: 2, onFoot: false, vx: 2, vz: 0 });
    const g2 = a.snapshot().find(o => o.id === g.id)!;
    ok('wB low-speed goat avoidance', Math.abs(g2.z - g.z) > .5 || g2.state === 'dodge' || g2.state === 'flee',
      `dz=${(g2.z - g.z).toFixed(2)} state=${g2.state}`); }
}
// --- Drive32 w03: buffalo/horse readable, off door path, idle life ---
{
  // Readability gate: vertex-colour census per species. A readable
  // animal needs >=4 distinct tones with real coverage (body, flank/
  // belly, dark, pale marking) — the old buffalo was 3 near-blacks.
  const census = (sp: 'buffalo' | 'horse') => {
    const g = animalGeometry(sp), col = g.attributes.color;
    const part = g.attributes.aPart, tones = new Map<string, number>();
    let earVerts = 0, minY = 9, maxY = -9, minZ = 9, maxZ = -9, minX = 9, maxX = -9;
    const pos = g.attributes.position;
    for (let i = 0; i < col.count; i++) {
      const k = [0, 1, 2].map(j => Math.round(col.getComponent(i, j) * 20)).join(',');
      tones.set(k, (tones.get(k) ?? 0) + 1);
      if (part.getX(i) === 7) earVerts++;
      minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i));
      minZ = Math.min(minZ, pos.getZ(i)); maxZ = Math.max(maxZ, pos.getZ(i));
      minX = Math.min(minX, pos.getX(i)); maxX = Math.max(maxX, pos.getX(i));
    }
    const lum = [...tones.keys()].map(k =>
      k.split(',').reduce((t, v) => t + +v, 0) / 60);
    return { tris: col.count / 3, tones: tones.size, earVerts,
      lumRange: Math.max(...lum) - Math.min(...lum), width: maxX - minX,
      pale: lum.filter(l => l > .55).length, h: maxY - minY, len: maxZ - minZ };
  };
  for (const sp of ['buffalo', 'horse'] as const) {
    const c = census(sp); console.log('w03 census', sp, c);
    ok(`w03 ${sp} >=5 tones, pale marking, wide luminance`, c.tones >= 5
      && c.pale >= 1 && c.lumRange > .45, JSON.stringify(c));
    ok(`w03 ${sp} ears/head are part 7`, c.earVerts > 20);
    ok(`w03 ${sp} grounded, real height/length`, c.h > 1.3 && c.len > 2.2,
      `h=${c.h.toFixed(2)} len=${c.len.toFixed(2)}`);
    // Drive33: upper bounds too — lower-bound-only gate passed a
    // 2.28m-tall, 3.38m-long buffalo (SPEC 1.45/2.3) for two drives.
    if (sp === 'buffalo') ok('Drive33 buffalo within real proportions',
      c.h <= 1.95 && c.len <= 3.05, `h=${c.h.toFixed(2)} len=${c.len.toFixed(2)}`);
    if (sp === 'buffalo') ok('Drive40 buffalo barrel not slab (width>=.60)',
      c.width >= .60, `width=${c.width.toFixed(2)}`);
    // Drive34: horse was 2.58m tall / 3.44m long (SPEC 1.62/2.35).
    if (sp === 'horse') ok('Drive34 horse within real proportions',
      c.h <= 2.25 && c.len <= 3.15, `h=${c.h.toFixed(2)} len=${c.len.toFixed(2)}`);
  }
  // Door corridor: push-out math + staged spots already clear.
  ok('w03 door push-out reaches clearance',
    doorClearance(...pushOutOfDoorPath(-18, 51, 2.6)) >= 2.59);
  ok('w03 staged buffalo/horse clear of corridor',
    doorClearance(-21.3, 51.2) > 2.6 && doorClearance(-23.8, 52) > 2.6,
    `${doorClearance(-21.3, 51.2).toFixed(2)}/${doorClearance(-23.8, 52).toFixed(2)}`);
  // Released buffalo/horse never re-enter the corridor in 3 min,
  // even staged ON the path then released (worst case).
  const d = new Animals({ seed: 32 });
  d.stage('buffalo-0', -17.6, 51.5, 1.45); d.stage('horse-1', -17.2, 53, 1.85);
  d.release('buffalo-0'); d.release('horse-1');
  let minClear = 99;
  for (let t = 0; t < 180; t += 1 / 30) {
    d.step(1 / 30, { x: -60, z: 90, speed: 0, onFoot: false });
    for (const o of d.snapshot())
      if (o.sp === 'buffalo' || o.sp === 'horse')
        minClear = Math.min(minClear, doorClearance(o.x, o.z));
  }
  ok('w03 buffalo/horse never block door corridor (180s)',
    minClear >= 1.5, `minClear=${minClear.toFixed(2)}`);
  // Horn-fleeing horse also respects the corridor.
  const h1 = d.snapshot().find(o => o.id === 'horse-1')!;
  d.honk(h1.x - 3, h1.z, 8, false);
  let fleeClear = 99;
  for (let t = 0; t < 20; t += 1 / 30) {
    d.step(1 / 30, { x: -60, z: 90, speed: 0, onFoot: false });
    const o = d.snapshot().find(q => q.id === 'horse-1')!;
    fleeClear = Math.min(fleeClear, doorClearance(o.x, o.z));
  }
  ok('w03 fleeing horse keeps corridor clear', fleeClear >= 1.5,
    `minClear=${fleeClear.toFixed(2)}`);
  // Idle life: tail bursts while grazing, chew bob, stamp envelope.
  const rates = Array.from({ length: 200 }, (_, i) =>
    idlePose('buffalo', 'graze', i * .1, 3).tailRate);
  ok('w03 graze tail rate bursts (fly swish)',
    Math.max(...rates) > Math.min(...rates) * 1.5,
    `${Math.min(...rates).toFixed(2)}..${Math.max(...rates).toFixed(2)}`);
  ok('w03 look tail slower than graze burst',
    idlePose('buffalo', 'look', 0, 3).tailRate < Math.max(...rates));
  const chews = Array.from({ length: 100 }, (_, i) =>
    idlePose('horse', 'eat', i * .07, 5).chew);
  // Drive55 w04: graze chew is tear-lift only — never positive,
  // so full graze + chew cannot pass the tuned bite point; the
  // lift pulse still reaches ~-.055 and dwells at 0 between tears.
  ok('w04 graze chew lift-only, dwells at bite', Math.max(...chews) <= 0
    && Math.min(...chews) < -.04
    && chews.filter(v => v === 0).length > chews.length * .3,
    `min=${Math.min(...chews).toFixed(3)} max=${Math.max(...chews).toFixed(3)}`);
  const stamps = Array.from({ length: 400 }, (_, i) =>
    idlePose('buffalo', 'idle', i * .05, 3).stamp);
  ok('w03 stamp occasional + bounded', Math.max(...stamps) > .05
    && Math.max(...stamps) <= .10
    && stamps.filter(v => v > 0).length < stamps.length * .2);
  ok('w03 no stamp while walking/fleeing',
    idlePose('buffalo', 'walk', 1, 3).stamp === 0
    && idlePose('horse', 'flee', 1, 3).stamp === 0);
}

// --- Drive35: cow/goat/dog real size + clay pass ---
{
  // Targets (real village stock): desi cow withers 1.32, hump ~1.45,
  // horn tip <=1.70, nose-tailhead ~2.4; goat withers .76, head/horn
  // <=1.02, nose-tail ~1.25; pariah dog withers .56, head <=.78,
  // nose-tail ~1.1. Was cow 2.00x2.83, goat 1.16x1.45, dog .86x1.32.
  const bounds = { cow: [1.45, 1.70, 2.20, 2.50], goat: [.85, 1.02, 1.10, 1.35],
    dog: [.62, .78, 1.0, 1.20] } as const;
  for (const sp of ['cow', 'goat', 'dog'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart, col = g.attributes.color;
    let mnY = 9, mxY = -9, mnZ = 9, mxZ = -9, bodyW = 0, earVerts = 0;
    const tones = new Set<string>();
    let nose: [number, number] = [0, -9]; // [y,z] of foremost vertex
    for (let i = 0; i < pos.count; i++) {
      tones.add([0, 1, 2].map(j => Math.round(col.getComponent(i, j) * 20)).join(','));
      if (part.getX(i) === 7) earVerts++;
      if (part.getX(i) === 9) continue; // contact disc is not the animal
      mnY = Math.min(mnY, pos.getY(i)); mxY = Math.max(mxY, pos.getY(i));
      mnZ = Math.min(mnZ, pos.getZ(i)); mxZ = Math.max(mxZ, pos.getZ(i));
      if (part.getX(i) === 0) bodyW = Math.max(bodyW, Math.abs(pos.getX(i)) * 2);
      if (pos.getZ(i) > nose[1]) nose = [pos.getY(i), pos.getZ(i)];
    }
    const [hLo, hHi, lLo, lHi] = bounds[sp];
    console.log('Drive35 census', sp, { h: +(mxY - mnY).toFixed(2),
      len: +(mxZ - mnZ).toFixed(2), bodyW: +bodyW.toFixed(2), tones: tones.size });
    ok(`Drive35 ${sp} within real proportions`,
      mxY - mnY >= hLo && mxY - mnY <= hHi && mxZ - mnZ >= lLo && mxZ - mnZ <= lHi,
      `h=${(mxY - mnY).toFixed(2)} len=${(mxZ - mnZ).toFixed(2)}`);
    ok(`Drive35 ${sp} grounded, ears flick part, >=6 tones`,
      mnY >= -.01 && earVerts > 20 && tones.size >= 6,
      `minY=${mnY.toFixed(3)} ears=${earVerts} tones=${tones.size}`);
    // Graze: CPU replica of the shader rotation + Drive35 drop; the
    // nose must reach near the grass (was cow .70m / goat .36m up).
    const [py, pz] = g.userData.neckPivot as number[];
    const a = g.userData.grazeAngle as number, drop = g.userData.grazeDrop as number;
    // Drive45: bovine head counter-rotates about the poll first.
    const [hy2, hz2] = g.userData.headPivot as number[];
    const ca = -(g.userData.headCounter as number) * a;
    const ny2 = hy2 + (nose[0] - hy2) * Math.cos(ca)
      - (nose[1] - hz2) * Math.sin(ca);
    const nz2 = hz2 + (nose[0] - hy2) * Math.sin(ca)
      + (nose[1] - hz2) * Math.cos(ca);
    const dy = ny2 - py, dz = nz2 - pz;
    const grazeNoseY = py + dy * Math.cos(a) - dz * Math.sin(a)
      - drop * Math.min(1, Math.hypot(dy, dz) / .5);
    if (sp !== 'dog') ok(`Drive35 ${sp} grazing nose near grass`,
      grazeNoseY > .02 && grazeNoseY < .45, `noseY=${grazeNoseY.toFixed(2)}`);
  }
}

// --- Drive51 w01: trio eyes on the head, not a floating blade ---
{
  // Regression: a trailing comment swallowed the eye x argument, so
  // cow/goat/dog eyes merged into one ~0.82m-long black blade at
  // x +0.63..+1.41m beside the animal (both eyes coincident, no
  // eyes on the head). Eye/nostril colour 0x14100c is the only
  // near-black (lum <.02) on these species. Assert both sides
  // present, compact, and no non-disc vertex beyond the widest
  // legitimate feature (cow horn/ear, goat ear, dog ear).
  const xCap = { cow: .42, goat: .20, dog: .15 } as const; // cow horn tip .396
  for (const sp of ['cow', 'goat', 'dog'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart, col = g.attributes.color;
    let maxX = 0; const side: Record<string, number[]> = { '-1': [], '1': [] };
    for (let i = 0; i < pos.count; i++) {
      if (part.getX(i) === 9) continue; // contact disc
      maxX = Math.max(maxX, Math.abs(pos.getX(i)));
      const lum = col.getX(i) + col.getY(i) + col.getZ(i);
      if (lum < .02 && Math.abs(pos.getX(i)) > .03)
        side[pos.getX(i) < 0 ? '-1' : '1'].push(pos.getZ(i));
    }
    const span = (v: number[]) => v.length ? Math.max(...v) - Math.min(...v) : 9;
    ok(`Drive51 ${sp} eyes both sides, compact, on head`,
      side['-1'].length > 0 && side['1'].length > 0 &&
      span(side['-1']) < .40 && span(side['1']) < .40 && maxX <= xCap[sp],
      `maxX=${maxX.toFixed(3)} zSpan=${span(side['-1']).toFixed(3)}/${span(side['1']).toFixed(3)}`);
  }
}

// --- Drive36 w07: gait stride-match + buffalo/horse graze nose ---
{
  // leg lengths mirror SPEC; speeds = walk + flee/dodge per species.
  const gaitCases = [['buffalo', .72, [.55, .9]], ['cow', .68, [.6, 1.5]],
    ['horse', .92, [.8, 6.5]], ['goat', .42, [.7, 3.8]],
    ['dog', .34, [1.1, 4.6]]] as const;
  for (const [sp, leg, speeds] of gaitCases) for (const v of speeds) {
    const g = animalGait(v, leg);
    // Drive44: rate carries duty; stance ground = v*duty*T.
    const sweep = 2 * leg * Math.sin(g.amp),
      ground = v * g.duty * 2 * Math.PI / g.rate;
    ok(`Drive36 ${sp} gait stride-match @${v}m/s`,
      Math.abs(sweep - ground) / ground < .01,
      `sweep=${sweep.toFixed(3)} ground=${ground.toFixed(3)} amp=${g.amp.toFixed(2)}`);
  }
  for (const sp of ['buffalo', 'horse'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart;
    let nose: [number, number] = [0, -9];
    for (let i = 0; i < pos.count; i++) {
      if (part.getX(i) === 9) continue;
      if (pos.getZ(i) > nose[1]) nose = [pos.getY(i), pos.getZ(i)]; }
    const [py, pz] = g.userData.neckPivot as number[];
    const a = g.userData.grazeAngle as number, drop = g.userData.grazeDrop as number;
    // Drive45: bovine head counter-rotates about the poll first.
    const [hy2, hz2] = g.userData.headPivot as number[];
    const ca = -(g.userData.headCounter as number) * a;
    const ny2 = hy2 + (nose[0] - hy2) * Math.cos(ca)
      - (nose[1] - hz2) * Math.sin(ca);
    const nz2 = hz2 + (nose[0] - hy2) * Math.sin(ca)
      + (nose[1] - hz2) * Math.cos(ca);
    const dy = ny2 - py, dz = nz2 - pz;
    const grazeNoseY = py + dy * Math.cos(a) - dz * Math.sin(a)
      - drop * Math.min(1, Math.hypot(dy, dz) / .5);
    ok(`Drive36 ${sp} grazing nose near grass`,
      grazeNoseY > .02 && grazeNoseY < .45, `noseY=${grazeNoseY.toFixed(2)}`);
  }
}
// --- Drive37 A02: bovine realism (buffalo/cow) ---
{
  // Gait law: duty ~.61 walk (3 feet down), stance ground = sweep.
  for (const [sp, leg, v] of [['buffalo', .72 * 1.02, .55],
      ['cow', .68 * 1.02, .6], ['cow-dodge', .68 * 1.02, 1.5]] as const) {
    const g = bovineGait(v, leg);
    const sweep = 2 * leg * Math.sin(g.amp);
    const ground = v * g.duty * 2 * Math.PI / g.rate;
    ok(`Drive37 ${sp} bovine stride-match @${v}m/s`,
      Math.abs(sweep - ground) / ground < .01,
      `sweep=${sweep.toFixed(3)} ground=${ground.toFixed(3)} duty=${g.duty.toFixed(2)} freq=${(g.rate / 6.283).toFixed(2)}Hz`);
    if (v < 1) ok(`Drive37 ${sp} walk duty .58-.64 (not trot .5)`,
      g.duty > .58 && g.duty < .64, `duty=${g.duty.toFixed(3)}`);
  }
  // 4-beat lateral sequence: footfalls LH,LF,RH,RF quarter-cycle apart,
  // diagonal pairs NOT synchronised; 2-3 feet in stance all cycle.
  ok('Drive37 bovine touchdown order LH LF RH RF',
    BOVINE_TOUCHDOWN[2] === 0 && BOVINE_TOUCHDOWN[0] === .25
    && BOVINE_TOUCHDOWN[3] === .5 && BOVINE_TOUCHDOWN[1] === .75);
  let minStance = 9, maxStance = 0;
  for (let i = 0; i < 200; i++) { const u = i / 200;
    const n = BOVINE_TOUCHDOWN.filter(f =>
      bovineLegPose(u - f, .433).stance).length;
    minStance = Math.min(minStance, n); maxStance = Math.max(maxStance, n); }
  ok('Drive37 bovine walk 2-3 feet planted all cycle',
    minStance >= 2 && maxStance === 3, `stance ${minStance}-${maxStance}`);
  // Stance hoof offset linear in u (constant hoof speed = no skate);
  // fold zero in stance, peaks mid-swing (leg folds to clear).
  const duty = bovineLegPose(0, .433).duty;
  let maxLinErr = 0;
  for (let i = 0; i <= 20; i++) { const u = duty * i / 20;
    const off = -Math.sin(bovineLegPose(u, .433).rot);
    const lin = Math.sin(.433) * (1 - 2 * u / duty);
    maxLinErr = Math.max(maxLinErr, Math.abs(off - lin)); }
  ok('Drive37 bovine stance hoof linear (zero skate)', maxLinErr < 1e-9,
    `err=${maxLinErr.toExponential(1)}`);
  // Stance extension plants hoof: y = hip-(hip)*cos(rot)*stretch = 0.
  let maxHoofY = 0;
  for (let i = 0; i < 40; i++) { const pose = bovineLegPose(duty * i / 40, .433); // i=40 is liftoff
    maxHoofY = Math.max(maxHoofY,
      Math.abs(.734 - .734 * Math.cos(pose.rot) * pose.stretch)); }
  ok('Drive37 bovine hoof planted through stance (no arc float)',
    maxHoofY < .002, `maxHoofY=${maxHoofY.toFixed(4)}m`);
  const midSwing = bovineLegPose(duty + (1 - duty) / 2, .433);
  ok('Drive37 bovine knee/hock fold peaks mid-swing, zero in stance',
    midSwing.fold > .45 && bovineLegPose(duty / 2, .433).fold === 0
    && !midSwing.stance, `fold=${midSwing.fold.toFixed(2)}rad`);
  // Ruminate cycle: head-up chew window exists every 15s.
  const rum = Array.from({ length: 150 }, (_, i) =>
    bovineRuminating(i * .1, 7)).filter(Boolean).length;
  ok('Drive37 ruminate window ~1/3 of graze cycle',
    rum > 40 && rum < 70, `rum=${rum}/150`);
  // Geometry: lower-leg parts 12-15 + eye part 8 exist, tris down.
  for (const sp of ['buffalo', 'cow'] as const) {
    const g = animalGeometry(sp), part = g.attributes.aPart;
    let lower = 0, eyes = 0;
    for (let i = 0; i < part.count; i++) {
      if (part.getX(i) >= 12) lower++;
      if (part.getX(i) === 8) eyes++; }
    ok(`Drive37 ${sp} two-segment legs + blink eyes in geometry`,
      lower > 200 && eyes > 40, `lowerVerts=${lower} eyeVerts=${eyes} tris=${part.count / 3}`);
  }
  // Mass motion: scolded cow turns <=.8rad/s and accelerates, not pivots.
  const homes = { buffalo: [[-80, -80]] as [number, number][],
    cow: [[0, 0]] as [number, number][], horse: [[60, 0]] as [number, number][],
    goat: [[0, 60]] as [number, number][], dog: [[60, 60]] as [number, number][] };
  const a = new Animals({ seed: 37002, homes });
  a.stage('cow-0', 0, 0, 0); a.release('cow-0'); // isolate: herd mates away
  a.stage('cow-1', 40, 40, 0); a.stage('cow-2', -40, 40, 0);
  const cow0 = a.snapshot().find(o => o.id === 'cow-0')!;
  const px = cow0.x - 5, pz = cow0.z;
  a.scold(px, pz, Math.atan2(cow0.x - px, cow0.z - pz));
  let maxYawRate = 0, prevYaw = a.snapshot().find(o => o.id === cow0.id)!.yaw;
  for (let t = 0; t < 3; t += 1 / 60) {
    a.step(1 / 60, { x: -60, z: 90, speed: 0, onFoot: false });
    const y = a.snapshot().find(o => o.id === cow0.id)!.yaw;
    let dy = y - prevYaw; while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    maxYawRate = Math.max(maxYawRate, Math.abs(dy) * 60); prevYaw = y; }
  const cow1 = a.snapshot().find(o => o.id === cow0.id)!;
  ok('Drive37 cow walk yaw rate <=.8rad/s (was 2.4 spin)',
    maxYawRate <= .81, `max=${maxYawRate.toFixed(2)}rad/s`);
  ok('Drive37 cow accel ramp reaches walk speed, no teleport start',
    cow1.curSpd > .4 && cow1.curSpd <= .61
    && Math.hypot(cow1.x - cow0.x, cow1.z - cow0.z) < 1.8,
    `curSpd=${cow1.curSpd.toFixed(2)} moved=${Math.hypot(cow1.x - cow0.x, cow1.z - cow0.z).toFixed(2)}m/3s`);
  // Head life: staged buffalo notices player to its side -> head turns.
  const b = new Animals({ seed: 37003, homes });
  b.stage('buffalo-0', 0, 0, 0); b.notice('buffalo-0');
  run(b, 1.2, { x: 4, z: 2, speed: 0, onFoot: true });
  const buf = b.snapshot().find(o => o.id === 'buffalo-0')!;
  ok('Drive37 buffalo head turns toward player on notice',
    Math.abs(buf.headYaw) > .25, `headYaw=${buf.headYaw.toFixed(2)}rad`);
  // Dodge accel: cow lateral shift still clears (w16 contract) but
  // velocity ramps — first 100ms displacement < instant-burst value.
  const d = new Animals({ seed: 37004, homes });
  const dcow = d.snapshot().find(o => o.sp === 'cow')!;
  let dodged = false;
  for (let t = 0; t < 1.2; t += 1 / 60) {
    d.step(1 / 60, { x: dcow.x - 14 + 10 * t, z: dcow.z, speed: 10,
      onFoot: false, vx: 10, vz: 0 });
    if (d.snapshot().find(o => o.id === dcow.id)!.state === 'dodge')
      dodged = true; }
  const dcow1 = d.snapshot().find(o => o.id === dcow.id)!;
  ok('Drive37 cow dodge still clears with accel ramp',
    dodged && Math.abs(dcow1.z - dcow.z) > .15,
    `lat=${Math.abs(dcow1.z - dcow.z).toFixed(2)}`);
}
// --- Drive37 S04: coat variation (no clone herd) ---
{
  const herd = new Animals({ seed: 29009 });
  for (const sp of ['buffalo', 'cow', 'horse', 'goat', 'dog'] as const) {
    const coats = herd.snapshot().filter(o => o.sp === sp).map(o => o.coat);
    ok(`S04 ${sp} every animal a different coat`,
      new Set(coats).size === coats.length, coats.join(','));
    ok(`S04 ${sp} palette >=4 coats, params in range`,
      COATS[sp].length >= 4 && COATS[sp].every((c, i) => {
        const f = coatFor(sp, i);
        return f.name === c.name && f.seed >= 0 && f.seed < 1 &&
          f.patchAmt > 0 && f.patchAmt <= 1 && f.dust > 0 && f.dust <= 1; }));
    const g = animalGeometry(sp), tone = g.attributes.aTone;
    const tones = new Set<number>();
    if (tone) for (let i = 0; i < tone.count; i++) tones.add(tone.getX(i));
    ok(`S04 ${sp} aTone roles present (base/belly/mark/keep)`,
      !!tone && [0, 1, 4, 5].every(t => tones.has(t)),
      [...tones].sort().join(','));
  }
  ok('S04 coatFor deterministic + wraps',
    coatFor('cow', 1).name === coatFor('cow', 1).name &&
    coatFor('cow', 4).name === coatFor('cow', 0).name);
  ok('S04 draws unchanged (5 species, fodder hidden per V04)', herd.stats().draws === 5);
}

// --- Drive37 A03: dog/goat realism ---
{
  // bound/pronk blend + swing fold envelopes (shader mirrors)
  ok('A03 trot at walk amp, bound at flee amp',
    boundBlend(.42) === 0 && boundBlend(.62) === 1 &&
    boundBlend(.56) > .3 && boundBlend(.56) < .7); // Drive93 bound retimed .44->.50 start (trot pairs were smeared)
  ok('A03 knee fold zero in stance, peak mid-swing',
    swingLift(0) === 0 && swingLift(Math.PI / 2) === 0 &&
    Math.abs(swingLift(Math.PI) - 1) < 1e-9 &&
    swingLift(3 * Math.PI / 2) < 1e-9);
  // dog flee tail tucked vs idle wag; goat flee tail wags hard
  ok('A03 dog tail tucked fleeing, wagging idle; goat opposite',
    idlePose('dog', 'flee', 5, 3).tailRate < idlePose('dog', 'idle', 5, 3).tailRate &&
    idlePose('goat', 'flee', 5, 3).tailRate > idlePose('goat', 'idle', 5, 3).tailRate);
  for (const sp of ['dog', 'goat'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart;
    let earTop = 0, headTop = 0, nose: [number, number] = [0, -9],
      tailTop = 0, hornBackZ = 9, pollZ = -9;
    const hoofX = new Set<number>();
    for (let i = 0; i < pos.count; i++) { const p = part.getX(i),
        x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (p === 7) earTop = Math.max(earTop, y);
      if (p === 1 || p === 16) { headTop = Math.max(headTop, y); // Drive49 head=16
        if (z > nose[1]) nose = [y, z];
        if (y > .88) { hornBackZ = Math.min(hornBackZ, z);
          pollZ = Math.max(pollZ, z); } }
      if (p === 6) tailTop = Math.max(tailTop, y);
      if (p >= 2 && p <= 5 && y < .06 && z > 0) hoofX.add(Math.round(x * 50)); }
    if (sp === 'dog') {
      ok('A03 pariah ears erect above skull, total H in bound',
        earTop > headTop && earTop <= .78,
        `ear=${earTop.toFixed(2)} skull=${headTop.toFixed(2)}`);
      ok('A03 sickle tail carried over back line', tailTop > .62,
        `tailTop=${tailTop.toFixed(2)}`);
      // sniff: graze pose puts the nose near the ground
      const [py, pz] = g.userData.neckPivot as number[];
      const a = g.userData.grazeAngle as number,
        drop = g.userData.grazeDrop as number;
      // Drive49: head counter-rotates about the poll first.
      const [hy3, hz3] = g.userData.headPivot as number[];
      const ca = -(g.userData.headCounter as number) * a;
      const ny3 = hy3 + (nose[0] - hy3) * Math.cos(ca)
        - (nose[1] - hz3) * Math.sin(ca);
      const nz3 = hz3 + (nose[0] - hy3) * Math.sin(ca)
        + (nose[1] - hz3) * Math.cos(ca);
      const dy = ny3 - py, dz = nz3 - pz;
      const sniffY = py + dy * Math.cos(a) - dz * Math.sin(a)
        - drop * Math.min(1, Math.hypot(dy, dz) / .5);
      ok('A03 dog sniff nose near ground', sniffY > 0 && sniffY < .30,
        `noseY=${sniffY.toFixed(2)}`);
    } else {
      ok('A03 goat horns sweep back behind poll', hornBackZ < pollZ - .08,
        `hornBack=${hornBackZ.toFixed(2)} poll=${pollZ.toFixed(2)}`);
      ok('A03 goat split hoof (two toe clusters per front foot)',
        hoofX.size >= 4, `clusters=${hoofX.size}`);
      ok('A03 goat up-tail above back line', tailTop > .82,
        `tailTop=${tailTop.toFixed(2)}`);
    }
  }
  // goat herd cohesion: over 60s goats stay nearer each other than
  // solo home-jitter wander would leave them (mean pair distance).
  const a = new Animals({ seed: 7 });
  for (let i = 0; i < 1200; i++)
    a.step(1 / 20, { x: 0, z: 20, speed: 0, onFoot: true });
  const goats = a.snapshot().filter(o => o.sp === 'goat');
  let pair = 0, np = 0;
  for (let i = 0; i < goats.length; i++)
    for (let j = i + 1; j < goats.length; j++) {
      pair += Math.hypot(goats[i].x - goats[j].x, goats[i].z - goats[j].z); np++; }
  ok('A03 goats herd (mean pair dist < 14m after 60s)', pair / np < 14,
    `mean=${(pair / np).toFixed(1)}m`);
  const dogs = a.snapshot().filter(o => o.sp === 'dog');
  ok('A03 dogs finite after sniff/idle cycle',
    dogs.every(o => Number.isFinite(o.x) && Number.isFinite(o.z)));
}

// --- Drive38 A05: life wiring (animalLife.ts into animals.ts) ---
{
  // Geometry/shader contract: life pivots present, ears part 7 on
  // both x sides (shader picks earL/earR by sign — verts must never
  // cross x=0), aLifeB/aLifeC bound on every species mesh, bovine
  // keeps its A02 aLife, expanded GLSL clean.
  const herd = new Animals({ seed: 29009 });
  for (const sp of ['buffalo', 'cow', 'horse', 'goat', 'dog'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart;
    let earL = 0, earR = 0, earCross = 0;
    for (let i = 0; i < part.count; i++) if (part.getX(i) === 7
        && (sp !== 'horse' || pos.getY(i) > 1.93)) { // A01: head=7, ears above skull
      if (pos.getX(i) < -.01) earL++;
      else if (pos.getX(i) > .01) earR++; else earCross++; }
    const lf = g.userData.life as Record<string, number>;
    // Drive44: horse ear cones contribute 5 tip verts/side above
    // 1.93 (the >9 count included skull-top verts before the head
    // shrink); other species keep the fuller ear ellipsoids.
    ok(`A05 ${sp} ears both sides, no x=0 crossing, life pivots`,
      earL > (sp === 'horse' ? 4 : 9) && earR > (sp === 'horse' ? 4 : 9)
      && earCross === 0
      && lf && lf.tailReach > 0 && lf.breathAmp > 0,
      `earL=${earL} earR=${earR} cross=${earCross}`);
  }
  let shaderOk = true, shaderWhy = '';
  herd.group.traverse((o: any) => {
    if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
    const at = o.geometry.attributes;
    if (!at.aLifeB || !at.aLifeC) { shaderOk = false; shaderWhy = o.name; }
    const bovine = o.name === 'animals-buffalo' || o.name === 'animals-cow';
    if (bovine !== !!at.aLife) { shaderOk = false; shaderWhy = o.name + ' aLife'; }
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    o.material.onBeforeCompile(sh);
    const vs = sh.vertexShader;
    const braces = (vs.match(/\{/g) || []).length
      - (vs.match(/\}/g) || []).length;
    if (!vs.includes('aLifeB') || !vs.includes('aLifeC') || braces !== 0
      || vs.includes('${') || vs.includes('NaN')
      || vs.includes('undefined')) { shaderOk = false; shaderWhy = o.name + ' glsl'; }
  });
  ok('A05 aLifeB/aLifeC bound all species, A02 aLife bovine-only, GLSL clean',
    shaderOk, shaderWhy);
  ok('A05+A01 draws/tris at spawn (incl. w05 mane +128)',
    herd.stats().draws === 5 && herd.stats().tris === 17394,
    JSON.stringify(herd.stats()));
  // Spawn bit-identical to pre-A05 (life seeds off idx+species, herd
  // rng untouched): seed 29009 homes measured at Drive38 HEAD.
  const b0 = herd.snapshot().find(o => o.id === 'buffalo-0')!;
  const d3 = herd.snapshot().find(o => o.id === 'dog-3')!;
  ok('A05 spawn homes bit-identical to pre-wiring',
    Math.abs(b0.x - 8.6821) < 1e-3 && Math.abs(b0.z - 36.5372) < 1e-3
    && Math.abs(d3.x - 7.9418) < 1e-3 && Math.abs(d3.z - 48.7804) < 1e-3,
    `buf0=${b0.x.toFixed(4)},${b0.z.toFixed(4)} dog3=${d3.x.toFixed(4)},${d3.z.toFixed(4)}`);
  // No statues: 30s idle, every animal's life pose keeps changing;
  // breath/ear/tail ranges are real, per species.
  const seen = new Map<string, Set<string>>();
  const range = new Map<string, [number, number, number]>();
  for (let t = 0; t < 30; t += 1 / 20) {
    herd.step(1 / 20, { x: -60, z: 90, speed: 0, onFoot: false });
    if (Math.round(t * 20) % 10) continue; // sample 2Hz
    for (const o of herd.snapshot()) {
      if (!seen.has(o.id)) seen.set(o.id, new Set());
      seen.get(o.id)!.add([o.life.headYaw, o.life.earL, o.life.tailSway,
        o.life.breath].map(v => v.toFixed(2)).join(','));
      const r = range.get(o.sp) ?? [0, 0, 0];
      r[0] = Math.max(r[0], o.life.breath); r[1] = Math.max(r[1],
        Math.abs(o.life.earL), Math.abs(o.life.earR));
      r[2] = Math.max(r[2], Math.abs(o.life.tailSway));
      range.set(o.sp, r); } }
  ok('A05 no statue window: every animal >40 distinct poses/30s',
    [...seen.values()].every(s => s.size > 40),
    [...seen.entries()].map(([k, v]) => `${k}:${v.size}`).join(' '));
  ok('A05 breath/ear/tail ranges real per species',
    [...range.values()].every(r => r[0] > .7 && r[1] > .25 && r[2] > .08),
    [...range.entries()].map(([k, r]) =>
      `${k} br${r[0].toFixed(2)} ear${r[1].toFixed(2)} tail${r[2].toFixed(2)}`).join(' '));
  // Alert wiring: notice pricks ears + raises alert envelope; honk
  // flee tucks the dog tail (lift negative) vs aroused wag near player.
  const homes = { buffalo: [[-80, -80]] as [number, number][],
    cow: [[0, 0]] as [number, number][], horse: [[60, 0]] as [number, number][],
    goat: [[0, 60]] as [number, number][], dog: [[60, 60]] as [number, number][] };
  const a = new Animals({ seed: 38005, homes });
  a.stage('buffalo-0', 0, 0, 0); a.notice('buffalo-0');
  run(a, .3, { x: 4, z: 2, speed: 0, onFoot: true });
  const buf = a.snapshot().find(o => o.id === 'buffalo-0')!;
  ok('A05 notice alert: envelope up, ears pricked, head turns (A02 yaw)',
    buf.life.alert > .3 && buf.life.earL < -.15 && Math.abs(buf.headYaw) > .1,
    `alert=${buf.life.alert.toFixed(2)} earL=${buf.life.earL.toFixed(2)} headYaw=${buf.headYaw.toFixed(2)}`);
  a.stage('dog-0', 10, 0, 0); a.release('dog-0');
  let wagMin = 9, wagMax = -9;
  for (let t = 0; t < 2; t += 1 / 60) {
    a.step(1 / 60, { x: 12, z: 1, speed: 0, onFoot: true });
    const dg = a.snapshot().find(o => o.id === 'dog-0')!;
    wagMin = Math.min(wagMin, dg.life.tailSway);
    wagMax = Math.max(wagMax, dg.life.tailSway); }
  ok('A05 dog wags wide near player on foot', wagMax - wagMin > .5,
    `wag=${(wagMax - wagMin).toFixed(2)}rad`);
  const dg0 = a.snapshot().find(o => o.id === 'dog-0')!;
  a.honk(dg0.x - 3, dg0.z, 8, false); // fast vehicle honk: bolt
  run(a, .8, { x: -60, z: 90, speed: 0, onFoot: false });
  const dg1 = a.snapshot().find(o => o.id === 'dog-0')!;
  ok('A05 honk flee: dog tail tucked (lift<0), alert fired',
    dg1.life.tailLift < -.1 && dg1.life.alert > 0,
    `lift=${dg1.life.tailLift.toFixed(2)} alert=${dg1.life.alert.toFixed(2)} state=${dg1.state}`);
}

// --- Drive38 A01 horse realism (rebased Drive37 A01) ---
{
  for (const v of [1.0, 3.2, 6.5]) { const g = horseGait(v);
    const sweep = 2 * .95 * Math.sin(g.amp), ground = v * g.duty / g.freq;
    ok(`A01 horse gait no-skate @${v}m/s`, Math.abs(sweep / ground - 1) < .06,
      `amp=${g.amp} freq=${g.freq} sweep=${sweep.toFixed(3)} ground=${ground.toFixed(3)}`); }
  ok('A01 horse gait monotonic + idle zero',
    horseGait(0).amp === 0 && horseGait(1).freq < horseGait(3.2).freq
    && horseGait(3.2).freq < horseGait(6.5).freq && horseGait(6.5).freq < 2.1);
  const offs = horsePhaseOffsets(horseGait(1).amp);
  ok('A01 walk is 4-beat (no diagonal pair in phase)',
    new Set(offs.map(o => o.toFixed(2))).size === 4, offs.join(','));
  // Drive62 lane08: 6.5 m/s is canter (rideGait), not gallop —
  // 3-beat: RL first, RR+FL diagonal pair together, FR lead last.
  const canter = horsePhaseOffsets(horseGait(6.5).amp);
  ok('lane08 canter 3-beat (RL, RR+FL pair, FR lead)',
    canter[2] === 0 && Math.abs(canter[3] - canter[0]) < 1e-9
    && canter[0] > .3 && canter[1] > .6, canter.join(','));
  const trot = horsePhaseOffsets(horseGait(3.2).amp);
  ok('lane08 trot diagonal pairs at 3.2m/s',
    trot[0] === trot[3] && trot[1] === trot[2]
    && Math.abs(trot[1] - trot[0]) > .4, trot.join(','));
  const gallop = horsePhaseOffsets(horseGait(16.67).amp);
  ok('A01 gallop phases transverse (hinds lead, fronts follow)',
    gallop[2] < gallop[0] && gallop[3] < gallop[1]
    && gallop[0] === .45 && gallop[1] === .55, gallop.join(','));
  const g = animalGeometry('horse'), pos = g.attributes.position,
    part = g.attributes.aPart, tone = g.attributes.aTone;
  let mnY = 9, mxY = -9, mnX = 9, mxX = -9, lower = 0, blaze = 0, head = 0;
  for (let i = 0; i < pos.count; i++) { const pt = part.getX(i);
    if (pt >= 10 && pt <= 13) lower++;
    if (pt === 7) { head++; if (tone.getX(i) === 4) blaze++; }
    if (pt === 9) continue;
    mnY = Math.min(mnY, pos.getY(i)); mxY = Math.max(mxY, pos.getY(i));
    mnX = Math.min(mnX, pos.getX(i)); mxX = Math.max(mxX, pos.getX(i)); }
  ok('A01 horse ear top 1.95-2.06m (was 2.42 Drive31)',
    mxY > 1.95 && mxY < 2.06, `top=${mxY.toFixed(3)}`);
  ok('A01 horse hooves grounded, width <=.72m, lower legs parts 10-13',
    mnY > -.02 && mnY < .02 && (mxX - mnX) <= .72 && lower > 200,
    `minY=${mnY.toFixed(3)} w=${(mxX - mnX).toFixed(3)} lowerVerts=${lower}`);
  ok('A01 horse head part 7 with S04 blaze tone preserved',
    head > 100 && blaze > 0, `headVerts=${head} blazeVerts=${blaze}`);
  // Graze chain replica: neck 1.38 about (1.42,.70), head -.55 about
  // poll (1.78,1.18); muzzle centre (1.40,1.70) must reach grass.
  const rot = (y: number, z: number, py: number, pz: number, a: number) =>
    [py + (y - py) * Math.cos(a) - (z - pz) * Math.sin(a),
     pz + (y - py) * Math.sin(a) + (z - pz) * Math.cos(a)] as const;
  const [hy1, hz1] = rot(1.34, 1.84, 1.78, 1.18, -.55); // muzzle front-low
  const [noseY] = rot(hy1, hz1, 1.42, .70, 1.38);
  ok('A01 graze chain nose near grass (no grazeDrop)',
    noseY > .10 && noseY < .35 && g.userData.grazeDrop === 0,
    `noseY=${noseY.toFixed(3)}`);
  const h = new Animals({ seed: 3 });
  const horse = h.snapshot().find(o => o.sp === 'horse')!;
  h.honk(horse.x - 3, horse.z, 8, false); run(h, .25);
  const h1 = h.snapshot().find(o => o.id === horse.id)!;
  ok('A01 horse flee accel-limited (no teleport gallop)',
    h1.spd > .3 && h1.spd < 1.2, `spd=${h1.spd.toFixed(2)}`);
  run(h, 5);
  const h2 = h.snapshot().find(o => o.id === horse.id)!;
  ok('A01 horse decelerates to rest after flee (glide, no skate-stop)',
    h2.spd < 1.1 && h2.state !== 'flee', `spd=${h2.spd.toFixed(2)} state=${h2.state}`);
}

// --- Drive42 w09: small-stock gait phase + coat points/dust ---
{
  // Walk = 4-beat lateral sequence at real walk amps (goat .7m/s,
  // dog 1.1m/s), not the diagonal trot every speed used to get.
  for (const [sp, leg, v] of [['goat', .42, .7], ['dog', .34, 1.1]] as const) {
    const offs = smallStockPhaseOffsets(sp, animalGait(v, leg).amp);
    ok(`w09 ${sp} walk 4-beat lateral (LH LF RH RF)`,
      new Set(offs.map(o => o.toFixed(2))).size === 4
      && offs[2] < offs[0] && offs[0] < offs[3] && offs[3] < offs[1],
      offs.map(o => o.toFixed(2)).join(','));
  }
  const gallop = smallStockPhaseOffsets('dog', animalGait(4.6, .34).amp);
  ok('w09 dog flee transverse gallop (hinds lead, fronts stagger)',
    gallop[2] < gallop[3] && gallop[3] < gallop[0] && gallop[0] < gallop[1],
    gallop.map(o => o.toFixed(2)).join(','));
  const pronk = smallStockPhaseOffsets('goat', animalGait(3.8, .42).amp);
  ok('w09 goat flee pronk (all four near-together)',
    Math.max(...pronk) - Math.min(...pronk) < .05,
    pronk.map(o => o.toFixed(2)).join(','));
  // Hoof clearance: walk lift is centimetres, bound keeps full fold.
  ok('w09 swing clearance walk<<bound, goat walk lift <5cm',
    swingClearance(animalGait(.7, .42).amp) === .30
    && swingClearance(.62) === 1
    && .42 * .30 * swingClearance(animalGait(.7, .42).amp) < .05,
    `clrWalk=${swingClearance(animalGait(.7, .42).amp)}`);
  // Coat points: patch colour is a plausible points colour per coat
  // (darker than base on horse; chestnut patch is not near-black).
  const lum = (h: number) => .2126 * (h >> 16 & 255) / 255
    + .7152 * (h >> 8 & 255) / 255 + .0722 * (h & 255) / 255;
  ok('w09 horse coat points darker than body, chestnut not black',
    COATS.horse.every(c => lum(c.patch) < lum(c.base))
    && (COATS.horse[1].patch >> 16 & 255) / 255 > .3);
  // Shader wiring: no flee amp multiplier, phase offsets + clearance
  // in vertex; dark-points branch + lower-leg dust in fragment.
  const herd = new Animals({ seed: 29009 });
  let vsOk = true, fsOk = true, why = '';
  herd.group.traverse((o: any) => {
    if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    o.material.onBeforeCompile(sh);
    if ((o.name === 'animals-goat' || o.name === 'animals-dog')
      && (sh.vertexShader.includes('1. + .25 * bound')
        || !sh.vertexShader.includes('trotB')
        || !sh.vertexShader.includes('clr'))) { vsOk = false; why = o.name; }
    if (!sh.fragmentShader.includes('tone > 1.5 && tone < 2.5')
      || !sh.fragmentShader.includes('part > 9.5 && part < 15.5'))
      { fsOk = false; why = o.name + ' frag'; }
  });
  ok('w09 shader: phase blend + clearance, no amp multiplier', vsOk, why);
  ok('w09 shader: coat points branch + lower-leg dust, all species', fsOk, why);
  ok('w09 shader-only then; tris now incl. w05 mane mirror (+128)',
    herd.stats().draws === 5 && herd.stats().tris === 17394,
    JSON.stringify(herd.stats()));
}


// --- Drive43 w05 cheap P1 (buffalo shade / mane / patches / shadow / slope) ---
{
  const lum = (h: number) => .2126 * (h >> 16 & 255) / 255
    + .7152 * (h >> 8 & 255) / 255 + .0722 * (h & 255) / 255;
  // Buffalo never near-black: darkest base lum was .155 (jet), now >=.22;
  // sheen at least .14 on every coat (rim separates shade side).
  ok('w05 buffalo coats lifted out of black-slab range',
    COATS.buffalo.every(c => lum(c.base) >= .22 && lum(c.belly) >= .35
      && c.sheen >= .14),
    COATS.buffalo.map(c => `${c.name}:${lum(c.base).toFixed(2)}/${c.sheen}`).join(' '));
  // Horse mane both flanks (was -x only, R=0 verts), tri cap held.
  { const g = animalGeometry('horse'), pos = g.attributes.position,
      part = g.attributes.aPart, tone = g.attributes.aTone;
    let mL = 0, mR = 0;
    for (let i = 0; i < pos.count; i++)
      if (part.getX(i) === 1 && tone.getX(i) === 2)
        (pos.getX(i) < -.01 ? mL++ : pos.getX(i) > .01 ? mR++ : 0);
    ok('w05 horse mane both flanks, tris <=1300 cap (lane11 stirrups)',
      mL > 100 && mR > 100 && pos.count / 3 <= 1300,
      `maneL=${mL} maneR=${mR} tris=${pos.count / 3}`); }
  // Cow patches sunk/flattened: max |x| was .270 (plate), now <=.26
  // but still present at the flank (not buried to invisibility).
  { const g = animalGeometry('cow'), pos = g.attributes.position,
      part = g.attributes.aPart, tone = g.attributes.aTone;
    let maxX = 0, verts = 0;
    for (let i = 0; i < pos.count; i++)
      if (part.getX(i) === 0 && tone.getX(i) === 4) {
        verts++; maxX = Math.max(maxX, Math.abs(pos.getX(i))); }
    ok('w05 cow patches sunk (max|x| .270 -> <=.26), still present',
      verts > 100 && maxX <= .26 && maxX >= .22,
      `patchVerts=${verts} maxX=${maxX.toFixed(3)}`); }
  // castShadow big stock only + depth material disc-discard wired;
  // goat/dog/fodder stay shadowless. Shadow-pass delta = +3 draws,
  // 3*1166 + 3*1178 + 2*1224 = 9480 tris (disc frag-discarded).
  { const herd = new Animals({ seed: 29009 });
    const flags: Record<string, boolean> = {};
    let depthOk = true, shadowTris = 0, shadowDraws = 0;
    herd.group.traverse((o: any) => {
      if (!o.isInstancedMesh) return;
      flags[o.name] = o.castShadow;
      if (o.castShadow) { shadowDraws++;
        shadowTris += o.count * o.geometry.attributes.position.count / 3;
        const sh = { vertexShader: '#include <begin_vertex>',
          fragmentShader: '#include <clipping_planes_fragment>' };
        if (!o.customDepthMaterial) depthOk = false;
        else { o.customDepthMaterial.onBeforeCompile(sh);
          if (!sh.vertexShader.includes('aPart')
            || !sh.fragmentShader.includes('discard')) depthOk = false; } } });
    ok('w05 castShadow buffalo/cow/horse only, depth disc-discard',
      flags['animals-buffalo'] && flags['animals-cow']
      && flags['animals-horse'] && !flags['animals-goat']
      && !flags['animals-dog'] && !flags['fodder-bundles'] && depthOk,
      JSON.stringify(flags));
    ok('w05 shadow delta +3 draws / 9480 tris, main draws still 5',
      shadowDraws === 3 && shadowTris === 9616
      && herd.stats().draws === 5 && herd.stats().tris === 17394,
      `shadowDraws=${shadowDraws} shadowTris=${shadowTris} stats=${JSON.stringify(herd.stats())}`); }
  // Slope pitch/roll: flat = 0; rising ahead (yaw 0, +z) nose-up =
  // negative pitch; rising right (+x) positive roll; yaw 90deg
  // forward is +x so x-slope pitches, not rolls; steep clamps 6deg.
  { const flat = slopePitchRoll(() => 2, 0, 0, 1.3, .72, .46);
    const ahead = slopePitchRoll((x, z) => z * .1, 0, 0, 0, .72, .46);
    const right = slopePitchRoll(x => x * .1, 0, 0, 0, .72, .46);
    const turned = slopePitchRoll(x => x * .1, 0, 0, Math.PI / 2, .72, .46);
    const steep = slopePitchRoll((x, z) => z * 2 + x * 2, 0, 0, 0, .72, .46);
    ok('w05 slope pitch/roll signs, yaw frame, 6deg clamp',
      flat.pitch === 0 && flat.roll === 0
      && Math.abs(ahead.pitch + Math.atan(.1)) < 1e-9 && ahead.roll === 0
      && Math.abs(right.roll - Math.atan(.1)) < 1e-9 && right.pitch === 0
      && Math.abs(turned.pitch + Math.atan(.1)) < 1e-9
      && Math.abs(turned.roll) < 1e-9
      && steep.pitch === -.105 && steep.roll === .105,
      `ahead=${ahead.pitch.toFixed(3)} right=${right.roll.toFixed(3)} turned=${turned.pitch.toFixed(3)}/${turned.roll.toFixed(3)}`); }
  // Buffalo emissive floor in fragment; other species unchanged.
  { const herd = new Animals({ seed: 29009 });
    let bufFloor = false, othersClean = true;
    herd.group.traverse((o: any) => {
      if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
      const sh = { vertexShader: '#include <begin_vertex>',
        fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
      o.material.onBeforeCompile(sh);
      const has = sh.fragmentShader.includes('diffuseColor.rgb * .08');
      if (o.name === 'animals-buffalo') bufFloor = has;
      else if (has) othersClean = false; });
    ok('w05 buffalo shade emissive floor, buffalo-only',
      bufFloor && othersClean); }
}


// --- Drive44 w07: shared linear-stance gait + horse proportions ---
{
  // Duty: walk .60 (3 feet down), trot ~.47, bound .30; horse duty
  // recovers the HORSE_GAIT table at its amp points.
  ok('w07 gaitDuty walk/trot/bound',
    gaitDuty(animalGait(.7, .42).amp) === .60
    && Math.abs(gaitDuty(.50) - .468) < .01
    && gaitDuty(.62) === .30,
    `goatWalk=${gaitDuty(animalGait(.7, .42).amp)} trot=${gaitDuty(.50).toFixed(3)}`);
  ok('w07 horseDuty recovers gait table (.60/.40/.28)',
    Math.abs(horseDuty(horseGait(1).amp) - .60) < 1e-9
    && Math.abs(horseDuty(horseGait(3.2).amp) - .40) < 1e-9
    && Math.abs(horseDuty(horseGait(6.5).amp) - .28) < 1e-9
    && Math.abs(horseDuty(horseGait(16.67).amp) - .18) < 1e-9);
  // Stance hoof offset linear in u for horse walk + goat walk
  // (constant hoof speed = zero skate; sinusoid varied +-57%).
  for (const [name, amp, duty] of [['horse-walk', horseGait(1).amp, .60],
      ['goat-walk', animalGait(.7, .42).amp, .60],
      ['dog-bound', animalGait(4.6, .34).amp, .30]] as const) {
    let err = 0;
    for (let i = 0; i <= 20; i++) { const u = duty * i / 20;
      const off = -Math.sin(quadrupedLegPose(u, amp, duty).rot);
      err = Math.max(err, Math.abs(off - Math.sin(amp) * (1 - 2 * u / duty))); }
    ok(`w07 ${name} stance hoof linear (zero skate)`, err < 1e-9,
      `err=${err.toExponential(1)} duty=${duty}`); }
  // Stance stretch plants hoof through stance (horse hip 1.02):
  // y = hip - hip*cos(rot)*stretch = 0 (was ~10cm arc float).
  { let maxY = 0; const amp = horseGait(1).amp;
    for (let i = 0; i < 40; i++) { const pose = horseLegPose(.60 * i / 40, amp);
      maxY = Math.max(maxY, Math.abs(1.02 - 1.02 * Math.cos(pose.rot) * pose.stretch)); }
    ok('w07 horse hoof planted through stance (no arc float)',
      maxY < .002, `maxHoofY=${maxY.toFixed(4)}m`); }
  // Fold zero in stance, peaks mid-swing; walk support 2-3 feet
  // (horse 4-beat offsets, touchdown u = cyc-off+.25, Drive66).
  { const amp = horseGait(1).amp, offs = horsePhaseOffsets(amp);
    let minStance = 9, maxStance = 0;
    for (let i = 0; i < 200; i++) { const cyc = i / 200;
      const n = offs.filter(o => horseLegPose(cyc - o + .25, amp).stance).length;
      minStance = Math.min(minStance, n); maxStance = Math.max(maxStance, n); }
    const midSwing = horseLegPose(.60 + .40 / 2, amp);
    ok('w07 horse walk 2-3 feet planted, fold mid-swing only',
      minStance >= 2 && maxStance === 3 && midSwing.fold > .4
      && horseLegPose(.30, amp).fold === 0,
      `stance ${minStance}-${maxStance} fold=${midSwing.fold.toFixed(2)}`); }
  // Drive66 lane03: u=0 at cyc=off+.25. Was cyc=.75-off, which
  // reversed the authored tables: walk FR RR FL RL is diagonal-
  // sequence (primate), canter lead fore landed before the
  // diagonal pair, gallop/bound ran the un-authored lead. Now
  // every gait lands as authored; fore walk touchdowns (FR@0,
  // FL@.5) are unchanged so roll/nod timing holds.
  { const tdOf = (offs: number[]) =>
      offs.map(o => ((o + .25) % 1 + 1) % 1);
    const order = (td: number[]) => td.map((t, i) => [t, i] as const)
      .sort((a, b) => a[0] - b[0]).map(([, i]) => 'FL FR RL RR'.split(' ')[i]).join(' ');
    const walk = tdOf(horsePhaseOffsets(horseGait(1).amp));
    ok('Drive66 horse walk lateral sequence FR RL FL RR',
      order(walk) === 'FR RL FL RR' && walk[1] === 0 && walk[0] === .5,
      `${order(walk)} td=${walk.join(',')}`);
    const canter = tdOf(horsePhaseOffsets(horseGait(6.5).amp));
    ok('Drive66 canter 3-beat RL, RR+FL pair, FR lead last',
      order(canter) === 'RL FL RR FR' || order(canter) === 'RL RR FL FR',
      `${order(canter)} td=${canter.map(t => t.toFixed(2)).join(',')}`);
    const gallop = tdOf(horsePhaseOffsets(horseGait(16.67).amp));
    ok('Drive66 gallop transverse RL RR FL FR (hinds lead)',
      order(gallop) === 'RL RR FL FR',
      `${order(gallop)} td=${gallop.map(t => t.toFixed(2)).join(',')}`);
    for (const [sp, leg, v] of [['goat', .42, .7], ['dog', .34, 1.1]] as const) {
      const td = tdOf(smallStockPhaseOffsets(sp, animalGait(v, leg).amp));
      ok(`Drive66 ${sp} walk lateral sequence FR RL FL RR`,
        order(td) === 'FR RL FL RR', `${order(td)} td=${td.join(',')}`); }
    const bound = tdOf(smallStockPhaseOffsets('dog', animalGait(4.6, .34).amp));
    ok('Drive66 dog bound transverse RL RR FL FR',
      order(bound) === 'RL RR FL FR',
      `${order(bound)} td=${bound.map(t => t.toFixed(2)).join(',')}`);
    // Gallop head nod peaks between fore touchdowns (FL@.70,
    // FR@.80 cyc => ph 4.40-5.03), not between the hinds.
    let argmax = 0, best = -9;
    for (let i = 0; i < 720; i++) { const ph = i / 720 * Math.PI * 2;
      const n = horseHeadNod(horseGait(16.67).amp, ph);
      if (n > best) { best = n; argmax = ph; } }
    ok('Drive66 gallop nod max between fore touchdowns',
      argmax > 4.4 && argmax < 5.03, `argmax=${argmax.toFixed(2)}`);
    // Shader wiring: flipped u in horse + goat/dog, bovine keeps
    // its own (already lateral) convention.
    const herd = new Animals({ seed: 66003 });
    const vs: Record<string, string> = {};
    herd.group.traverse((o: any) => {
      if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
      const sh = { vertexShader: '#include <begin_vertex>',
        fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
      o.material.onBeforeCompile(sh); vs[o.name] = sh.vertexShader; });
    ok('Drive66 flipped u wired horse/goat/dog, bovine untouched',
      vs['animals-horse'].includes('- off + .25')
      && vs['animals-goat'].includes('- off + .25')
      && vs['animals-dog'].includes('- off + .25')
      && !vs['animals-buffalo'].includes('- off + .25')
      && !vs['animals-cow'].includes('- off + .25')); }
  // Walk head nod exists (was trot/gallop only), idle zero.
  { let walkMax = 0, idleMax = 0;
    for (let i = 0; i < 64; i++) { const ph = i / 64 * Math.PI * 2;
      walkMax = Math.max(walkMax, Math.abs(horseHeadNod(horseGait(1).amp, ph)));
      idleMax = Math.max(idleMax, Math.abs(horseHeadNod(0, ph))); }
    ok('w07 horse walk head nod ~.04rad, idle still',
      walkMax > .035 && walkMax < .045 && idleMax === 0,
      `walkNod=${walkMax.toFixed(3)}`); }
  // Horse proportions from geometry: barrel width/depth up, legs
  // thicker, head shorter, tris unchanged (resize only).
  { const g = animalGeometry('horse'), pos = g.attributes.position,
      part = g.attributes.aPart;
    let barrelW = 0, barrelTop = 0, barrelBot = 9, cannonW = 0,
      headLen = 0, headMnZ = 9, headMxZ = -9, foreW = 0;
    const mn = (a: number, b: number) => Math.min(a, b);
    let cMnX = 9, cMxX = -9, fMnX = 9, fMxX = -9;
    for (let i = 0; i < pos.count; i++) { const pt = part.getX(i),
        x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (pt === 0) { barrelW = Math.max(barrelW, Math.abs(x) * 2);
        if (Math.abs(z + .02) < .1) { barrelTop = Math.max(barrelTop, y);
          barrelBot = mn(barrelBot, y); } }
      if (pt === 10) { cMnX = mn(cMnX, x); cMxX = Math.max(cMxX, x); }
      if (pt === 2) { fMnX = mn(fMnX, x); fMxX = Math.max(fMxX, x); }
      if (pt === 7) { headMnZ = mn(headMnZ, z); headMxZ = Math.max(headMxZ, z); } }
    cannonW = cMxX - cMnX; foreW = fMxX - fMnX; headLen = headMxZ - headMnZ;
    ok('w07 horse barrel deeper/wider (depth>=.74, width>=.55)',
      barrelTop - barrelBot >= .74 && barrelW >= .55,
      `depth=${(barrelTop - barrelBot).toFixed(2)} width=${barrelW.toFixed(2)} bellyY=${barrelBot.toFixed(2)}`);
    ok('w07 horse forearm/cannon thicker, head shorter, tris held',
      foreW >= .26 && cannonW >= .105 && headLen <= .75
      && pos.count / 3 === 1292,
      `foreW=${foreW.toFixed(3)} cannonW=${cannonW.toFixed(3)} headLen=${headLen.toFixed(3)} tris=${pos.count / 3}`); }
  // Shader wiring: linear stance + duty in horse/goat/dog, no
  // sinusoid swing left in any species shader.
  { const herd = new Animals({ seed: 44007 });
    const vs: Record<string, string> = {};
    herd.group.traverse((o: any) => {
      if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
      const sh = { vertexShader: '#include <begin_vertex>',
        fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
      o.material.onBeforeCompile(sh); vs[o.name] = sh.vertexShader; });
    ok('w07 shaders: duty+linear stance horse/goat/dog, no sinusoid',
      vs['animals-horse'].includes('mix(.60, .40')
      && vs['animals-goat'].includes('1.168 - 1.4')
      && vs['animals-dog'].includes('1.168 - 1.4')
      && !vs['animals-horse'].includes('amp * sin(lp)')
      && !vs['animals-goat'].includes('sin(ph) * aAnim.z')
      && vs['animals-horse'].includes('sin(ph * 2. + 1.1)')); }
}

// --- Drive45 w07: bovine head/neck graze articulation ---
{
  for (const sp of ['buffalo', 'cow'] as const) {
    const g = animalGeometry(sp), part = g.attributes.aPart;
    let head = 0, neck = 0;
    for (let i = 0; i < part.count; i++) {
      if (part.getX(i) === 16) head++;
      if (part.getX(i) === 1) neck++; }
    const net = (g.userData.grazeAngle as number)
      * (1 - BOVINE_HEAD_COUNTER);
    ok(`Drive45 ${sp} head part 16, net graze pitch ~41deg not 63`,
      head > 200 && neck > 50 && net > .6 && net < .78
      && g.userData.headCounter === BOVINE_HEAD_COUNTER,
      `headVerts=${head} neckVerts=${neck} netPitch=${net.toFixed(2)}rad`);
  }
  const herd = new Animals({ seed: 45007 });
  const vs: Record<string, string> = {};
  herd.group.traverse((o: any) => {
    if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    o.material.onBeforeCompile(sh); vs[o.name] = sh.vertexShader; });
  // Drive49 supersedes the Drive45 'goat untouched' clause: goat/dog
  // joined the same mechanism (asserted in the Drive49 block below).
  ok('Drive45 counter-rot in buffalo/cow shader',
    vs['animals-buffalo'].includes('Drive45/49 head articulation')
    && vs['animals-cow'].includes('Drive45/49 head articulation'));
}

// --- Drive46 w08: goat/dog gait trunk roll (was level trunk moving) ---
{
  // Walk amps from animalGait table: goat .389, dog .417.
  const gPeak = smallStockBodyRoll('goat', Math.PI, .389);
  const gTrough = smallStockBodyRoll('goat', 0, .389);
  const dPeak = smallStockBodyRoll('dog', Math.PI, .417);
  ok('Drive46 goat walk roll +-1.7deg, dog +-1.0deg (was 0 moving)',
    Math.abs(gPeak - .030) < 1e-9 && Math.abs(gTrough + .030) < 1e-9
    && Math.abs(dPeak - .018) < 1e-9,
    `goat=${gPeak.toFixed(4)}/${gTrough.toFixed(4)} dog=${dPeak.toFixed(4)}`);
  // Peak phase = FL touchdown: walk offset FL .25, shader
  // u=fract(ph/2pi-off+.25)=0 => ph=pi. Sampled argmax must sit there.
  let argmax = 0, best = -1;
  for (let i = 0; i < 720; i++) { const ph = i / 720 * Math.PI * 2;
    const r = smallStockBodyRoll('goat', ph, .389);
    if (r > best) { best = r; argmax = ph; } }
  ok('Drive46 roll peaks at FL touchdown phase pi',
    Math.abs(argmax - Math.PI) < .02
    && smallStockPhaseOffsets('goat', .389)[0] === .25,
    `argmax=${argmax.toFixed(3)}`);
  // Bound/pronk fade: amp .62 => 25% (spine flex owns that gait).
  ok('Drive46 bound/pronk roll faded to 25%',
    Math.abs(smallStockBodyRoll('goat', Math.PI, .62) - .0075) < 1e-9
    && Math.abs(smallStockBodyRoll('dog', Math.PI, .62) - .0045) < 1e-9);
  // Rest = 0 (standing roll owns it), ramp monotonic in amp.
  let mono = true, prev = -1;
  for (let amp = 0; amp <= .62; amp += .02) {
    const r = Math.abs(smallStockBodyRoll('goat', Math.PI, amp));
    if (amp <= .44 && r < prev - 1e-12) mono = false; prev = r; }
  ok('Drive46 roll zero at rest, ramps in with amp',
    smallStockBodyRoll('goat', Math.PI, 0) === 0
    && smallStockBodyRoll('dog', 1, 0) === 0 && mono);
  // Bounded everywhere (no matrix blowup at any phase/amp).
  let bounded = true;
  for (const sp of ['goat', 'dog'] as const)
    for (let amp = 0; amp <= .7; amp += .05)
      for (let i = 0; i < 64; i++)
        if (Math.abs(smallStockBodyRoll(sp, i / 64 * 6.283, amp)) > .0301)
          bounded = false;
  ok('Drive46 roll bounded <=.030rad all phase/amp', bounded);
}

// --- Drive47 w05b: horse gait barrel roll (was 0 while moving) ---
{
  // Gait-table amps: walk .46 / trot .55 / gallop .62.
  const walk = horseBodyRoll(.46, Math.PI);
  const trot = horseBodyRoll(.55, Math.PI);
  const gallop = horseBodyRoll(.62, Math.PI);
  ok('Drive47 horse roll +-1.4deg walk, .012 trot, .004 gallop (was 0)',
    Math.abs(walk - .024) < 1e-9 && Math.abs(trot - .012) < 1e-9
    && Math.abs(gallop - .004) < 1e-9
    && Math.abs(horseBodyRoll(.46, 0) + .024) < 1e-9,
    `walk=${walk.toFixed(4)} trot=${trot.toFixed(4)} gallop=${gallop.toFixed(4)}`);
  // Peak phase = FL touchdown: walk offset FL .25, shader
  // u=fract(ph/2pi-off+.25)=0 => ph=pi. Sampled argmax must sit there.
  let argmax = 0, best = -1;
  for (let i = 0; i < 720; i++) { const ph = i / 720 * Math.PI * 2;
    const r = horseBodyRoll(.46, ph);
    if (r > best) { best = r; argmax = ph; } }
  ok('Drive47 horse roll peaks at FL touchdown phase pi',
    Math.abs(argmax - Math.PI) < .02
    && horsePhaseOffsets(.46)[0] === .25,
    `argmax=${argmax.toFixed(3)}`);
  // Rest = 0 (standing roll owns it); amplitude fades monotonically
  // walk -> gallop past the walk amp (no gait-transition bump).
  let mono = true, prev = Infinity;
  for (let amp = .46; amp <= .7001; amp += .01) {
    const r = Math.abs(horseBodyRoll(amp, Math.PI));
    if (r > prev + 1e-12) mono = false; prev = r; }
  ok('Drive47 horse roll zero at rest, fades walk->gallop',
    horseBodyRoll(0, Math.PI) === 0 && horseBodyRoll(0, 1) === 0 && mono);
  // Bounded everywhere (no barrel blowup at any phase/amp).
  let bounded = true;
  for (let amp = 0; amp <= .7; amp += .02)
    for (let i = 0; i < 64; i++)
      if (Math.abs(horseBodyRoll(amp, i / 64 * Math.PI * 2)) > .0241)
        bounded = false;
  ok('Drive47 horse roll bounded <=.024rad all phase/amp', bounded);
  // Shader wiring: gait term in horse part-0 roll only; other
  // species shaders carry no horseBodyRoll term.
  const herd = new Animals({ seed: 47005 });
  const vs: Record<string, string> = {};
  herd.group.traverse((o: any) => {
    if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    o.material.onBeforeCompile(sh); vs[o.name] = sh.vertexShader; });
  ok('Drive47 gait roll in horse shader only, others untouched',
    vs['animals-horse'].includes('mirror horseBodyRoll')
    && vs['animals-horse'].includes('.024 * (1. - trotB)')
    && ['buffalo', 'cow', 'goat', 'dog'].every(sp =>
      !vs[`animals-${sp}`].includes('horseBodyRoll')));
}

// Drive48 bovine roll blend: zero at standstill, full .032 at walk
// speed, peak at FL touchdown phase pi/2, continuous in speed.
{
  ok('Drive48 bovine roll 0 at standstill',
    bovineBodyRoll(Math.PI / 2, 0).roll === 0
    && bovineBodyRoll(Math.PI / 2, 0).moveB === 0);
  ok('Drive48 bovine roll full at walk, peak FL touchdown',
    Math.abs(bovineBodyRoll(Math.PI / 2, 1).roll - .032) < 1e-12
    && Math.abs(bovineBodyRoll(3 * Math.PI / 2, 1).roll + .032) < 1e-12);
  let maxStep = 0, prev = bovineBodyRoll(1, 0).roll;
  for (let v = .01; v <= 1; v += .01) {
    const r = bovineBodyRoll(1, v).roll;
    maxStep = Math.max(maxStep, Math.abs(r - prev)); prev = r;
  }
  ok('Drive48 bovine roll continuous in speed (no snap)',
    maxStep < .002, `maxStep=${maxStep.toFixed(4)}rad per .01m/s`);
}
// Drive56 w04 gait bob blend: breath bob at standstill, full gait
// bob at walk speed, continuous in speed (was state-boolean switch
// snapping up to ~13mm at walk start/stop).
{
  ok('Drive56 gait bob = breath bob at standstill',
    Math.abs(gaitBob(Math.PI / 4, 0, 1, .010) - .0035) < 1e-12
    && Math.abs(gaitBob(Math.PI / 4, 0, 0, .008) + .0035) < 1e-12);
  ok('Drive56 gait bob full +-amp at walk speed, breath-free',
    Math.abs(gaitBob(Math.PI / 4, .7, 1, .010) - .010) < 1e-12
    && Math.abs(gaitBob(3 * Math.PI / 4, .6, 0, .008) + .008) < 1e-12);
  let maxStep = 0, prev = gaitBob(Math.PI / 4, 0, 0, .010);
  for (let v = .01; v <= 1; v += .01) {
    const b = gaitBob(Math.PI / 4, v, 0, .010);
    maxStep = Math.max(maxStep, Math.abs(b - prev)); prev = b;
  }
  ok('Drive56 gait bob continuous in speed (no snap)',
    maxStep < .001, `maxStep=${(maxStep * 1000).toFixed(2)}mm per .01m/s`);
}
// --- Drive49 w03: goat/dog head/neck graze articulation ---
{
  // Was: head part 1 rigid with neck — goat net head pitch 61.9deg
  // (horns/beard swung down), dog 35.5deg. Now part 16 counter-
  // rotates about the poll; grazeDrop compensation holds nose Y
  // (goat .168->.164m, dog .235->.234m, CPU replica as Drive35).
  // Drive53 w03 deepened the dog sniff (graze .62->.68, drop
  // .15->.19): dog net .403->.442rad, replica nose .234->.186m.
  const want = { goat: { net: .648, nose: .164, head: 546 },
    dog: { net: .442, nose: .186, head: 348 } } as const;
  for (const sp of ['goat', 'dog'] as const) {
    const g = animalGeometry(sp), part = g.attributes.aPart,
      pos = g.attributes.position;
    let head = 0, neck = 0, nose: [number, number] = [0, -9];
    for (let i = 0; i < part.count; i++) {
      if (part.getX(i) === 16) head++;
      if (part.getX(i) === 1) neck++;
      if (part.getX(i) !== 9 && pos.getZ(i) > nose[1])
        nose = [pos.getY(i), pos.getZ(i)]; }
    const a = g.userData.grazeAngle as number,
      drop = g.userData.grazeDrop as number,
      hc = g.userData.headCounter as number;
    const [py, pz] = g.userData.neckPivot as number[];
    const [hy2, hz2] = g.userData.headPivot as number[];
    const ca = -hc * a;
    const ny2 = hy2 + (nose[0] - hy2) * Math.cos(ca)
      - (nose[1] - hz2) * Math.sin(ca);
    const nz2 = hz2 + (nose[0] - hy2) * Math.sin(ca)
      + (nose[1] - hz2) * Math.cos(ca);
    const dy = ny2 - py, dz = nz2 - pz;
    const noseY = py + dy * Math.cos(a) - dz * Math.sin(a)
      - drop * Math.min(1, Math.hypot(dy, dz) / .5);
    ok(`Drive49 ${sp} head part 16, net graze pitch ${(a * (1 - hc) * 57.3).toFixed(0)}deg, nose held`,
      head === want[sp].head && neck > 100
      && hc === SMALL_STOCK_HEAD_COUNTER[sp]
      && Math.abs(a * (1 - hc) - want[sp].net) < .01
      && Math.abs(noseY - want[sp].nose) < .01,
      `headVerts=${head} neckVerts=${neck} net=${(a * (1 - hc)).toFixed(3)}rad noseY=${noseY.toFixed(3)}`);
  }
  const herd = new Animals({ seed: 49003 });
  const vs: Record<string, string> = {};
  herd.group.traverse((o: any) => {
    if (!o.isInstancedMesh || !String(o.name).startsWith('animals-')) return;
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
    o.material.onBeforeCompile(sh); vs[o.name] = sh.vertexShader; });
  // Baked counter coefficients: goat 1.08*.40=.432, dog .68*.35=.238 (Drive53);
  // horse keeps its own A01 chain (no Drive45/49 block).
  ok('Drive49 counter-rot baked in goat/dog shader, horse untouched',
    vs['animals-goat'].includes('Drive45/49 head articulation')
    && vs['animals-goat'].includes('-aAnim.y * 0.432')
    && vs['animals-dog'].includes('-aAnim.y * 0.238')
    && !vs['animals-horse'].includes('Drive45/49 head articulation')
    && vs['animals-goat'].includes('part > 15.5')); // spine flex rides head
}
// --- Drive51 w23: buffalo/horse stance under the barrel ---
{
  // Measured pre-fix: buffalo leg outer .90m vs barrel .65m, horse
  // .71m vs .56m — splayed table legs (real: thigh outer ~flush
  // with flank, cannon stance narrower than barrel). Leg x tucked;
  // same parts, tris exact (zero tris/draws change).
  const want = { buffalo: { tris: 1166, slack: .08, cannon: .60 },
    horse: { tris: 1292, slack: .12, cannon: .52 } } as const; // Drive60 tack +24 net
  for (const sp of ['buffalo', 'horse'] as const) {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart, tone = g.attributes.aTone;
    let barrelW = 0, legOuter = 0, cannonOuter = 0;
    for (let i = 0; i < pos.count; i++) { const pt = part.getX(i),
        ax = Math.abs(pos.getX(i)) * 2;
      // Drive67 lane11: tone-5 tack (stirrup tread outer .71m)
      // is not barrel width.
      if (pt === 0 && tone.getX(i) !== 5) barrelW = Math.max(barrelW, ax);
      if ((pt >= 2 && pt <= 5) || (pt >= 10 && pt <= 15))
        legOuter = Math.max(legOuter, ax);
      if (pt >= 10 && pt <= 15) cannonOuter = Math.max(cannonOuter, ax); }
    ok(`Drive51 w23 ${sp} stance tucked (legs ~flush, cannon < barrel)`,
      legOuter >= barrelW && legOuter <= barrelW + want[sp].slack
      && cannonOuter <= want[sp].cannon && cannonOuter < barrelW
      && pos.count / 3 === want[sp].tris,
      `barrel=${barrelW.toFixed(3)} legOuter=${legOuter.toFixed(3)} cannonOuter=${cannonOuter.toFixed(3)} tris=${pos.count / 3}`);
  }
}
// --- Drive52 w04: buffalo/horse/goat silhouette (resize only) ---
{
  // Measured pre-fix: buffalo horn top 1.76m / part0 top 1.58m /
  // nose z 1.79m / leg outer .72m; horse croup 1.61m ~ withers,
  // mane top 2.01m, head span .74m; goat top 1.00m, length
  // 1.32m, leg outer .36m on .29m barrel. Zero tris change.
  const m = (sp: 'buffalo' | 'horse' | 'goat') => {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart, tone = g.attributes.aTone;
    let top = 0, noseZ = -9, tailZ = 9, barrelW = 0, legOuter = 0,
      bodyTop = 0, croupTop = 0, maneTop = 0, headMnZ = 9, headMxZ = -9;
    for (let i = 0; i < pos.count; i++) { const pt = part.getX(i),
        x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (pt === 9) continue;
      top = Math.max(top, y); noseZ = Math.max(noseZ, z);
      tailZ = Math.min(tailZ, z);
      if (pt === 0) { barrelW = Math.max(barrelW, Math.abs(x) * 2);
        bodyTop = Math.max(bodyTop, y);
        if (z < -.4) croupTop = Math.max(croupTop, y); }
      if ((pt >= 2 && pt <= 5) || (pt >= 10 && pt <= 15))
        legOuter = Math.max(legOuter, Math.abs(x) * 2);
      if (pt === 1 && tone.getX(i) === 2) maneTop = Math.max(maneTop, y);
      if (pt === 7) { headMnZ = Math.min(headMnZ, z);
        headMxZ = Math.max(headMxZ, z); } }
    return { top, noseZ, len: noseZ - tailZ, barrelW, legOuter,
      bodyTop, croupTop, maneTop, headLen: headMxZ - headMnZ,
      tris: pos.count / 3 };
  };
  const b = m('buffalo'), h = m('horse'), gt = m('goat');
  ok('Drive52 w04 buffalo low carriage + flat topline + tapered legs',
    b.top <= 1.70 && b.bodyTop <= 1.55 && b.noseZ <= 1.78
    && b.legOuter >= b.barrelW && b.legOuter <= b.barrelW + .05
    && b.tris === 1166,
    `top=${b.top.toFixed(2)} bodyTop=${b.bodyTop.toFixed(2)} noseZ=${b.noseZ.toFixed(2)} legOuter=${b.legOuter.toFixed(2)} barrel=${b.barrelW.toFixed(2)} tris=${b.tris}`);
  ok('Drive52 w04 horse croup below withers, mane on crest, face shorter',
    h.croupTop <= 1.58 && h.maneTop <= 2.01 && h.headLen <= .71
    && h.noseZ <= 1.81 && h.tris === 1292,
    `croup=${h.croupTop.toFixed(2)} maneTop=${h.maneTop.toFixed(2)} headLen=${h.headLen.toFixed(2)} noseZ=${h.noseZ.toFixed(2)} tris=${h.tris}`);
  ok('Drive52 w04 goat shorter head/horns, stance under barrel',
    gt.top <= .98 && gt.len <= 1.30
    && gt.legOuter <= gt.barrelW + .04 && gt.legOuter >= gt.barrelW - .04
    && gt.tris === 938,
    `top=${gt.top.toFixed(2)} len=${gt.len.toFixed(2)} legOuter=${gt.legOuter.toFixed(2)} barrel=${gt.barrelW.toFixed(2)} tris=${gt.tris}`);
}
// --- Drive53 w03: cow stance, neck tip, face plates, dog sniff ---
{
  const m = (sp: 'buffalo' | 'cow' | 'goat' | 'dog') => {
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart;
    let top = -9, neckTop = -9, barrelW = 0, legOuter = 0;
    let nose: [number, number] = [0, -9];
    for (let i = 0; i < pos.count; i++) {
      const pt = part.getX(i), x = pos.getX(i), y = pos.getY(i),
        z = pos.getZ(i);
      if (pt === 9) continue;
      top = Math.max(top, y);
      if (pt === 1) neckTop = Math.max(neckTop, y);
      if (pt === 0) barrelW = Math.max(barrelW, Math.abs(x) * 2);
      if ((pt >= 2 && pt <= 5) || (pt >= 12 && pt <= 15))
        legOuter = Math.max(legOuter, Math.abs(x) * 2);
      if (z > nose[1]) nose = [y, z]; }
    // Graze-nose replica (same math as Drive35 block).
    const [py, pz] = g.userData.neckPivot as number[];
    const [hy2, hz2] = g.userData.headPivot as number[];
    const a = g.userData.grazeAngle as number,
      drop = g.userData.grazeDrop as number,
      ca = -(g.userData.headCounter as number) * a;
    const ny2 = hy2 + (nose[0] - hy2) * Math.cos(ca)
      - (nose[1] - hz2) * Math.sin(ca);
    const nz2 = hz2 + (nose[0] - hy2) * Math.sin(ca)
      + (nose[1] - hz2) * Math.cos(ca);
    const dy = ny2 - py, dz = nz2 - pz;
    const grazeNoseY = py + dy * Math.cos(a) - dz * Math.sin(a)
      - drop * Math.min(1, Math.hypot(dy, dz) / .5);
    return { top, neckTop, barrelW, legOuter, grazeNoseY,
      tris: pos.count / 3 };
  };
  const cw = m('cow'), bf = m('buffalo'), gt = m('goat'), dg = m('dog');
  // Was hind leg outer .80m on a .56m barrel (table stance).
  ok('Drive53 cow stance tucked under barrel, tris held',
    cw.legOuter <= cw.barrelW + .09 && cw.legOuter >= cw.barrelW
    && cw.tris === 1178,
    `legOuter=${cw.legOuter.toFixed(2)} barrel=${cw.barrelW.toFixed(2)} tris=${cw.tris}`);
  // Was neck-capsule tip above the poll: buffalo 1.63 / cow 1.53 /
  // goat .91; buffalo star was its tallest point at 1.66.
  ok('Drive53 neck tips tucked inside skull, star not tallest',
    bf.neckTop <= 1.60 && bf.top <= 1.655 && cw.neckTop <= 1.51
    && gt.neckTop <= .90 && bf.tris === 1166 && gt.tris === 938,
    `neckTop bf=${bf.neckTop.toFixed(2)} cw=${cw.neckTop.toFixed(2)} gt=${gt.neckTop.toFixed(2)} bfTop=${bf.top.toFixed(2)}`);
  // Was ear tip .77m, sniff replica nose .234m over the ground.
  ok('Drive53 dog ears shorter, sniff nose reaches down',
    dg.top <= .75 && dg.grazeNoseY > .05 && dg.grazeNoseY < .20
    && dg.tris === 772,
    `top=${dg.top.toFixed(2)} grazeNoseY=${dg.grazeNoseY.toFixed(2)} tris=${dg.tris}`);
}
// --- Drive54 w01: dog stance tucked under barrel ---
{
  // Measured pre-fix: leg outer .225m on a .183m barrel (+23%,
  // worst remaining splay after buffalo/horse/goat/cow tucks),
  // hind paw centres .15m apart. Leg x only; tris exact.
  const g = animalGeometry('dog'), pos = g.attributes.position,
    part = g.attributes.aPart;
  let barrelW = 0, legOuter = 0, pawOuter = 0;
  for (let i = 0; i < pos.count; i++) { const pt = part.getX(i),
      ax = Math.abs(pos.getX(i)) * 2, y = pos.getY(i);
    if (pt === 0) barrelW = Math.max(barrelW, ax);
    if (pt >= 2 && pt <= 5) { legOuter = Math.max(legOuter, ax);
      if (y < .06) pawOuter = Math.max(pawOuter, ax); } }
  ok('Drive54 dog stance tucked (thigh ~flush, paws under barrel)',
    legOuter <= barrelW + .02 && legOuter >= barrelW - .02
    && pawOuter <= barrelW && pos.count / 3 === 772,
    `legOuter=${legOuter.toFixed(3)} barrel=${barrelW.toFixed(3)} pawOuter=${pawOuter.toFixed(3)} tris=${pos.count / 3}`);
}
// --- Drive57 w02: anatomical barrel shaping (buffalo/cow/horse) ---
{
  // Pre-shape measured: waist was the widest plan station
  // (buffalo waist .654 > chest .613/hip .630; cow .566 > .523/
  // .538; horse waist .533, chest .525), upper flank 87-98% of
  // mid width (round tube), topline flat (mid within .01-.04 of
  // the ends), belly bottom flat. shapeBarrel: waist pinches,
  // chest/hip fill to the old barrel width (never past it, so
  // stance/capsule geometry holds), teardrop section, topline
  // dip, belly sag. Zero tris: exact counts held.
  const P = { buffalo: { cy: 1.0996, ry: .4088, hl: 1.058, tris: 1166,
      barrel: .654, belly: .62 },
    cow: { cy: 1.0128, ry: .3584, hl: .8188, tris: 1178,
      barrel: .566, belly: .575 },
    horse: { cy: 1.21, ry: .38, hl: .81, tris: 1292,
      barrel: .562, belly: .745 } } as const;
  for (const sp of ['buffalo', 'cow', 'horse'] as const) {
    const { cy, ry, hl } = P[sp];
    const g = animalGeometry(sp), pos = g.attributes.position,
      part = g.attributes.aPart, nor = g.attributes.normal,
      tone = g.attributes.aTone;
    let barrelW = 0, upW = 0, waistW = 0, chestW = 0, hipW = 0;
    let topMid = -9, topFront = -9, topRear = -9, bellyMid = 9;
    let badNormal = 0;
    for (let i = 0; i < pos.count; i++) {
      if (part.getX(i) !== 0) continue;
      if (tone.getX(i) > 4.5) continue; // Drive60/91 tack (tone>=5, blanket 6) is not barrel
      const x = Math.abs(pos.getX(i)), y = pos.getY(i),
        z = pos.getZ(i), t = (y - cy) / ry, zn = z / hl;
      barrelW = Math.max(barrelW, x * 2);
      if (t > .45 && t < .95 && Math.abs(zn) < .85)
        upW = Math.max(upW, x * 2);
      if (Math.abs(t) < .45) {
        if (Math.abs(zn) < .25) waistW = Math.max(waistW, x * 2);
        if (zn > .45 && zn < .9) chestW = Math.max(chestW, x * 2);
        if (zn < -.45 && zn > -.95) hipW = Math.max(hipW, x * 2); }
      if (x < .16) {
        if (Math.abs(zn) < .3) topMid = Math.max(topMid, y);
        if (zn > .45 && zn < .95) topFront = Math.max(topFront, y);
        if (zn < -.45 && zn > -.95) topRear = Math.max(topRear, y);
        if (Math.abs(zn) < .3 && y > .45)
          bellyMid = Math.min(bellyMid, y); }
      const nl = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (!(nl > .99 && nl < 1.01)) badNormal++; }
    ok(`Drive57 w02 ${sp} plan: waist pinched, chest/hip widest, barrel cap held`,
      waistW < chestW - .008 && waistW < hipW - .015
      && barrelW <= P[sp].barrel + .002
      && barrelW >= P[sp].barrel - .01
      && pos.count / 3 === P[sp].tris,
      `waist=${waistW.toFixed(3)} chest=${chestW.toFixed(3)} hip=${hipW.toFixed(3)} barrel=${barrelW.toFixed(3)} tris=${pos.count / 3}`);
    ok(`Drive57 w02 ${sp} teardrop section + topline dip + belly sag`,
      upW <= barrelW * .85 && topFront - topMid >= (sp === 'horse' ? -.02 : .05) // Drive60 saddle seat = mid topline
      && topRear - topMid >= (sp === 'horse' ? -.08 : .015) && bellyMid <= P[sp].belly
      && badNormal === 0,
      `up=${upW.toFixed(3)}/${barrelW.toFixed(3)} dipF=${(topFront - topMid).toFixed(3)} dipR=${(topRear - topMid).toFixed(3)} belly=${bellyMid.toFixed(3)} badN=${badNormal}`);
  }
}

// --- Drive64 lane09: gait-amp envelope (start/stop leg teleport) ---
{
  // Old law: amp floor .403 bovine / .389 goat written raw the frame
  // gs crossed .05 = up to .28m/.16m hoof fore-aft in ONE frame.
  // Envelope: per-frame amp step capped, full walk amp in ~.12s,
  // settle to neutral in ~.2s, never overshoots either way.
  const dt = 1 / 60;
  let amp = 0, maxStep = 0, tFull = -1;
  for (let i = 0; i < 60; i++) { const n = gaitAmpStep(amp, .433, dt);
    maxStep = Math.max(maxStep, n - amp); amp = n;
    if (tFull < 0 && amp >= .433) tFull = (i + 1) * dt; }
  ok('Drive64 amp attack capped, walk amp in ~.12s, no overshoot',
    maxStep <= 3.5 * dt + 1e-9 && amp === .433 && tFull > .08 && tFull < .16,
    `maxStep=${maxStep.toFixed(4)}rad tFull=${tFull.toFixed(3)}s hoofStep<=${(.72 * maxStep).toFixed(3)}m (was .282m)`);
  let tSettle = -1; maxStep = 0;
  for (let i = 0; i < 60; i++) { const n = gaitAmpStep(amp, 0, dt);
    maxStep = Math.max(maxStep, amp - n); amp = n;
    if (tSettle < 0 && amp === 0) tSettle = (i + 1) * dt; }
  ok('Drive64 amp release capped, settles neutral ~.2s',
    maxStep <= 2.2 * dt + 1e-9 && amp === 0 && tSettle > .14 && tSettle < .26,
    `maxStep=${maxStep.toFixed(4)}rad tSettle=${tSettle.toFixed(3)}s`);
  // Stride-match through the ramp: stance hoof speed with displayed
  // amp + scaled rate equals ground speed at every envelope point
  // (buffalo walk + goat walk + dog flee laws).
  let worstSkate = 0;
  for (const [v, leg, law] of [[.55, .72 * 1.02, bovineGait(.55, .72 * 1.02)],
      [.7, .42, animalGait(.7, .42)]] as const) { // walk laws; flee below
    const dutyOf = (a: number) => leg > .5
      ? Math.max(.52, Math.min(.64, 1.04 - a)) : gaitDuty(a);
    for (let k = 12; k <= 20; k++) { const disp = law.amp * k / 20; // disp>=.6law: scale uncapped
      const rate = law.rate * gaitRateScale(disp, law.amp,
        dutyOf(disp), dutyOf(law.amp));
      const hoof = 2 * leg * Math.sin(disp) * rate
        / (2 * Math.PI * dutyOf(disp));
      worstSkate = Math.max(worstSkate, Math.abs(hoof - v) / v); } }
  // Exact no-skate once disp >= ~law/1.8 (scale uncapped); below
  // that the 1.8x cap leaves ~1cm integrated slide at near-neutral
  // amp — measured, not asserted away.
  let slide = 0; { let disp = 0; const law = bovineGait(.55, .72 * 1.02);
    const dutyOf = (a: number) => Math.max(.52, Math.min(.64, 1.04 - a));
    for (let i = 0; i < 60 && disp < law.amp; i++) {
      disp = gaitAmpStep(disp, law.amp, dt);
      const rate = law.rate * gaitRateScale(disp, law.amp,
        dutyOf(disp), dutyOf(law.amp));
      const hoof = 2 * .72 * 1.02 * Math.sin(disp) * rate
        / (2 * Math.PI * dutyOf(disp));
      slide += Math.abs(.55 - hoof) * dt; } }
  // Flee: duty recovery .60->.30 makes exact no-skate need >3x
  // cadence (frantic blur); capped scale + fast attack bounds the
  // integrated slide instead (body velocity itself teleports on
  // bolt — pre-existing, not this lane).
  let fleeSlide = 0; { let disp = 0; const law = animalGait(4.6, .34);
    for (let i = 0; i < 60 && disp < law.amp; i++) {
      disp = gaitAmpStep(disp, law.amp, dt);
      const rate = law.rate * gaitRateScale(disp, law.amp,
        gaitDuty(disp), gaitDuty(law.amp));
      const hoof = 2 * .34 * Math.sin(disp) * rate
        / (2 * Math.PI * gaitDuty(disp));
      fleeSlide += Math.abs(4.6 - hoof) * dt; } }
  ok('Drive64 stance hoof = ground speed through amp ramp (no skate)',
    worstSkate < .01 && slide < .02 && fleeSlide < .15
      && gaitRateScale(.433, .433, .607, .607) === 1
      && gaitRateScale(0, .433, .64, .607) === 1.8,
    `worstSkate(uncapped)=${(worstSkate * 100).toFixed(2)}% rampSlide=${(slide * 100).toFixed(1)}cm fleeSlide=${(fleeSlide * 100).toFixed(1)}cm`);
  // Fold proportional at ramp amp (was .35rad floor = high-step
  // shuffle while amp unfolded); walk-amp fold unchanged.
  const duty = bovineLegPose(0, .433).duty;
  const foldAt = (a: number) => bovineLegPose(
    bovineLegPose(0, a).duty + (1 - bovineLegPose(0, a).duty) / 2, a).fold;
  ok('Drive64 swing fold scales with amp, walk fold unchanged',
    foldAt(.05) < .07 && foldAt(.433) > .5 && duty > .58,
    `fold(.05)=${foldAt(.05).toFixed(3)} fold(.433)=${foldAt(.433).toFixed(3)}`);
  // Integration: live herd, displayed amp never jumps > attack cap
  // in a frame across wander starts/stops (snapshot probe).
  const herd = new Animals({ seed: 7 });
  let prev = new Map<string, number>(), worstJump = 0, sawWalkAmp = 0;
  for (let i = 0; i < 60 * 25; i++) {
    herd.step(dt, { x: -60, z: 90, speed: 0, onFoot: false });
    for (const a of herd.snapshot()) {
      const p0 = prev.get(a.id);
      if (p0 !== undefined)
        worstJump = Math.max(worstJump, Math.abs(a.gaitAmp - p0));
      prev.set(a.id, a.gaitAmp);
      if (a.state === 'walk') sawWalkAmp = Math.max(sawWalkAmp, a.gaitAmp);
    } }
  ok('Drive64 live herd amp continuous across start/stop, reaches walk amp',
    worstJump <= 3.5 * dt + 1e-9 && sawWalkAmp > .35,
    `worstJump=${worstJump.toFixed(4)}rad/frame sawWalkAmp=${sawWalkAmp.toFixed(3)}`);
}

// --- Drive67 lane04: capsule herd separation + small-stock accel ---
{ // Head-on buffalo at 1.6m centres: old circle law (min 1.06m)
  // did nothing while bodies overlapped ~.76m of capsule; capsule
  // separation engages with pen ~.90m (inflated radii). Side-by-
  // side keeps the old 15% margin and is continuous at contact.
  const A = { x: 0, z: 0, yaw: 0, capHalf: .72, capR: .46 };
  const headOn = herdSeparation(A, { x: 0, z: 1.6, yaw: Math.PI,
    capHalf: .72, capR: .46 });
  const side = herdSeparation(A, { x: 1.0, z: 0, yaw: 0,
    capHalf: .72, capR: .46 });
  const touch = herdSeparation(A, { x: 1.05, z: 0, yaw: 0,
    capHalf: .72, capR: .46 });
  const clear = herdSeparation(A, { x: 1.10, z: 0, yaw: 0,
    capHalf: .72, capR: .46 });
  ok('Drive67 herd separation capsule head-on/side/continuous',
    !!headOn && headOn.pen > .8 && headOn.nz < -.99
    && !!side && Math.abs(side.pen - .058) < .005 && side.nx < -.99
    && !!touch && touch.pen < .02 && clear === null,
    `headOn=${headOn?.pen.toFixed(3)} side=${side?.pen.toFixed(3)} touch=${touch?.pen.toFixed(3)}`);
  // Live herd: capsule interpenetration was 27.2% of sampled
  // frames (worst .40m) over 90s; now zero.
  const herd = new Animals({ seed: 29009 });
  let worstPen = 0, penFrames = 0, sampled = 0;
  for (let i = 0; i < 60 * 45; i++) {
    herd.step(1 / 60, { x: -60, z: 90, speed: 0, onFoot: false });
    if (i % 6) continue; sampled++;
    const cs = herd.colliders(); let fp = 0;
    for (let a = 0; a < cs.length; a++)
      for (let b = a + 1; b < cs.length; b++) {
        const h = capsuleContact(cs[a].x, cs[a].z, cs[a].yaw,
          cs[a].capHalf, cs[a].capR, cs[b].x, cs[b].z, cs[b].yaw,
          cs[b].capHalf, cs[b].capR);
        if (h) fp = Math.max(fp, h.pen); }
    if (fp > .01) penFrames++;
    worstPen = Math.max(worstPen, fp); }
  ok('Drive67 live herd no capsule interpenetration (45s)',
    penFrames === 0 && worstPen <= .01,
    `penFrames=${penFrames}/${sampled} worst=${worstPen.toFixed(3)}m (was 27.2%, worst .40m)`);
  // Dog bolt: was 0->4.6m/s + 7.7cm displacement frame 1 under
  // near-neutral legs; now accel-ramped, flee reached in ~.7s,
  // arrival glide decays at SMALL_STOCK_DECEL, never dead-stops.
  const homes = { buffalo: [[-80, -80]] as [number, number][],
    cow: [[-70, -70]] as [number, number][],
    horse: [[-60, -60]] as [number, number][],
    goat: [[0, 60]] as [number, number][],
    dog: [[0, 0]] as [number, number][] };
  const h2 = new Animals({ seed: 5, homes });
  for (let i = 0; i < 30; i++)
    h2.step(1 / 60, { x: 50, z: 50, speed: 0, onFoot: true });
  const d0 = h2.snapshot().find(o => o.id === 'dog-0')!;
  h2.honk(d0.x + 1, d0.z, 5, false);
  let firstSpd = -1, firstDisp = -1, maxSpd = 0, maxDrop = 0, prevSpd = 0;
  let px = d0.x, pz = d0.z;
  for (let i = 0; i < 60 * 3; i++) {
    h2.step(1 / 60, { x: 50, z: 50, speed: 0, onFoot: false });
    const n = h2.snapshot().find(o => o.id === 'dog-0')!;
    if (i === 0) { firstSpd = n.spd;
      firstDisp = Math.hypot(n.x - px, n.z - pz); }
    maxSpd = Math.max(maxSpd, n.spd);
    maxDrop = Math.max(maxDrop, prevSpd - n.spd); prevSpd = n.spd;
    px = n.x; pz = n.z; }
  ok('Drive67 dog flee accel-ramped, glide-out (no velocity teleport)',
    firstSpd > 0 && firstSpd <= .15 && firstDisp <= .005
    && maxSpd > 4.2 && maxDrop <= SMALL_STOCK_DECEL.dog / 60 + .02
    && smallStockAccel('dog', 'flee') === 7
    && smallStockAccel('goat', 'flee') === 5.5,
    `frame1 spd=${firstSpd.toFixed(2)} disp=${(firstDisp * 100).toFixed(1)}cm maxSpd=${maxSpd.toFixed(2)} maxDrop/frame=${maxDrop.toFixed(3)} (was spd 4.60 disp 7.7cm)`);
  // Palette cohesion measured: every coat base, theme-graded +
  // shader pale compression, stays in the hero warm family
  // (Lab hue 52-91deg, nearest hero anchor dE <= 24.7, pale lum
  // capped at hero-cream level). No recolour: greys are real
  // Murrah/Hariana/grey-horse coats, dust+grade carry cohesion.
  const lab = (r: number, g: number, b: number) => {
    const X = (.4124 * r + .3576 * g + .1805 * b) / .95047;
    const Y = .2126 * r + .7152 * g + .0722 * b;
    const Z = (.0193 * r + .1192 * g + .9505 * b) / 1.08883;
    const f = (v: number) => v > .008856 ? Math.cbrt(v)
      : 7.787 * v + 16 / 116;
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
  const anchors = [[.58, .40, .27], [.45, .23, .11],
    ...[0x8a6a4a, 0x6e4a2c, 0x6e7a3a].map(h => {
      const c = themeGradeHex(h); return [c.r, c.g, c.b]; })];
  let hueMin = 999, hueMax = -999, worstDE = 0, worstLum = 0;
  for (const coats of Object.values(COATS)) for (const coat of coats) {
    const c = themeGradeHex(coat.base);
    let rgb = [c.r, c.g, c.b];
    const hl = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
    if (hl > .34) rgb = rgb.map(v => v * (.34 + (hl - .34) * .45) / hl); // Drive67 knee
    worstLum = Math.max(worstLum,
      .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]);
    const L = lab(rgb[0], rgb[1], rgb[2]);
    const hue = (Math.atan2(L[2], L[1]) * 180 / Math.PI + 360) % 360;
    hueMin = Math.min(hueMin, hue); hueMax = Math.max(hueMax, hue);
    worstDE = Math.max(worstDE, Math.min(...anchors.map(a => {
      const la = lab(a[0], a[1], a[2]);
      return Math.hypot(L[0] - la[0], L[1] - la[1], L[2] - la[2]); }))); }
  ok('Drive67 coat palette in hero rusty family (measured dE/hue)',
    hueMin >= 45 && hueMax <= 100 && worstDE <= 26 && worstLum <= .45,
    `hue ${hueMin.toFixed(0)}-${hueMax.toFixed(0)}deg worstNearestAnchor dE=${worstDE.toFixed(1)} maxLum=${worstLum.toFixed(3)}`);
}

// --- Drive68 lane04: horn lateral flee/habituation/bovine yield,
// inverse-mass capped herd separation, grip-capped flee turn,
// vehicle-width dodge corridor, all-tone palette hue. ---
{
  const homes68 = { buffalo: [[-80, -80]] as [number, number][],
    cow: [[0, 0]] as [number, number][],
    horse: [[-60, -60]] as [number, number][],
    goat: [[0, 60]] as [number, number][],
    dog: [[40, 60]] as [number, number][] };
  const far68 = { x: -60, z: 90, speed: 0, onFoot: false };
  // Pure lateral dir: dead-ahead animal darts sideways, slight fwd.
  const dir68 = hornFleeDir(6, 0, 0, 0, Math.PI / 2, 0, 1);
  ok('Drive68 hornFleeDir lateral, never down-road/back',
    Math.abs(dir68.dz) > .9 && dir68.dx > 0 && dir68.dx < .35,
    `dir=${dir68.dx.toFixed(2)},${dir68.dz.toFixed(2)}`);
  // Live: honk from behind (heading east) — was +4.80 fwd/0.01 lat.
  const h68 = new Animals({ seed: 5, homes: homes68 });
  run(h68, .5, far68);
  const g68 = h68.snapshot().find(o => o.id === 'goat-0')!;
  h68.honk(g68.x - 4, g68.z, 6, false, Math.PI / 2);
  run(h68, 1.6, far68);
  const g68b = h68.snapshot().find(o => o.id === 'goat-0')!;
  ok('Drive68 horn flee clears the lane sideways',
    Math.abs(g68b.z - g68.z) > 3 && Math.abs(g68b.x - g68.x) < 2.5,
    `disp=${(g68b.x - g68.x).toFixed(2)},${(g68b.z - g68.z).toFixed(2)} (was 4.80,-0.01)`);
  // Habituation: 1s honk spam for 10s — was herded 36.7m.
  const s68 = new Animals({ seed: 5, homes: homes68 });
  run(s68, .5, far68);
  const sg0 = s68.snapshot().find(o => o.id === 'goat-0')!;
  for (let k = 0; k < 10; k++) {
    const sg = s68.snapshot().find(o => o.id === 'goat-0')!;
    s68.honk(sg.x - 3, sg.z, 6, false, Math.PI / 2);
    run(s68, 1, far68); }
  const sg1 = s68.snapshot().find(o => o.id === 'goat-0')!;
  const spamD = Math.hypot(sg1.x - sg0.x, sg1.z - sg0.z);
  ok('Drive68 honk spam habituates (no 36m herding)',
    spamD < 16, `disp=${spamD.toFixed(1)}m/10s (was 36.7)`);
  // Bovine yield: cow 2nd close honk ambles aside, buffalo 3rd.
  const c68 = new Animals({ seed: 5, homes: homes68 });
  run(c68, .5, far68);
  const cow68 = c68.snapshot().find(o => o.id === 'cow-0')!;
  c68.honk(cow68.x - 3, cow68.z, 6, false, Math.PI / 2);
  const cowLook = c68.snapshot().find(o => o.id === 'cow-0')!.state;
  run(c68, 1, far68);
  const cow68b = c68.snapshot().find(o => o.id === 'cow-0')!;
  c68.honk(cow68b.x - 3, cow68b.z, 6, false, Math.PI / 2);
  const cowWalk = c68.snapshot().find(o => o.id === 'cow-0')!.state;
  run(c68, 4, far68);
  const cow68c = c68.snapshot().find(o => o.id === 'cow-0')!;
  ok('Drive68 cow yields to 2nd horn, ambles off line',
    cowLook === 'look' && cowWalk === 'walk'
      && Math.abs(cow68c.z - cow68.z) > 1,
    `look=${cowLook} then=${cowWalk} lat=${(cow68c.z - cow68.z).toFixed(2)}m`);
  const b68 = new Animals({ seed: 5, homes: homes68 });
  run(b68, .5, far68);
  let bufState = '';
  for (let k = 0; k < 3; k++) {
    const bf = b68.snapshot().find(o => o.id === 'buffalo-0')!;
    b68.honk(bf.x - 3, bf.z, 6, false, Math.PI / 2);
    bufState = b68.snapshot().find(o => o.id === 'buffalo-0')!.state;
    if (k < 2) { ok(`Drive68 buffalo holds vs horn ${k + 1}`,
      bufState !== 'walk' && bufState !== 'flee', bufState);
      run(b68, 1, far68); } }
  ok('Drive68 buffalo yields (walk, never flee) on 3rd horn',
    bufState === 'walk', bufState);
  // Herd collision: inverse-mass share + rate cap.
  ok('Drive68 herdShare goat-vs-buffalo >90% on the goat',
    herdShare(38, 650) > .9 && herdShare(650, 38) < .1
      && Math.abs(herdShare(450, 650) - .59) < .02,
    `goat=${herdShare(38, 650).toFixed(3)}`);
  ok('Drive68 separation cap stock eases, small stock darts',
    separationCapSpeed(650) <= .56 && separationCapSpeed(38) >= 3,
    `buffalo=${separationCapSpeed(650)} goat=${separationCapSpeed(38)}`);
  const sep68 = new Animals({ seed: 5, homes: {
    buffalo: [[0, 0]] as [number, number][],
    cow: [[-70, -70]] as [number, number][],
    horse: [[-60, -60]] as [number, number][],
    goat: [[.8, 0]] as [number, number][],
    dog: [[40, 60]] as [number, number][] } });
  const sb0 = sep68.snapshot().find(o => o.id === 'buffalo-0')!;
  sep68.step(1 / 60, far68);
  const sb1 = sep68.snapshot().find(o => o.id === 'buffalo-0')!;
  const bufPush = Math.hypot(sb1.x - sb0.x, sb1.z - sb0.z);
  run(sep68, 2, far68);
  const cs68 = sep68.colliders();
  const bf68 = cs68.find(o => o.id === 'buffalo-0')!;
  let worst68 = 0;
  for (const o of cs68) { if (o.id === 'buffalo-0') continue;
    const hit = herdSeparation(
      { x: bf68.x, z: bf68.z, yaw: bf68.yaw, capHalf: bf68.capHalf, capR: bf68.capR },
      { x: o.x, z: o.z, yaw: o.yaw, capHalf: o.capHalf, capR: o.capR });
    if (hit) worst68 = Math.max(worst68, hit.pen); }
  ok('Drive68 goat cannot teleport buffalo; overlap still resolves',
    bufPush <= .03 && worst68 <= .01,
    `buffalo frame1=${(bufPush * 100).toFixed(1)}cm (was 40.7) pen@2s=${worst68.toFixed(3)}m`);
  // Grip: flee/dodge yaw lat accel capped, walk untouched.
  ok('Drive68 gripTurnCap flee lat accel <= grip, walk free',
    Math.abs(gripTurnCap(2.4, 3.8, TURN_GRIP.goat) * 3.8
      - TURN_GRIP.goat) < 1e-9
      && gripTurnCap(5, 4.2, TURN_GRIP.dog) * 4.2 <= TURN_GRIP.dog + 1e-9
      && gripTurnCap(2.4, .7, TURN_GRIP.goat) === 2.4
      && gripTurnCap(1.2, 6.5, TURN_GRIP.horse) < 1,
    `goatFlee=${gripTurnCap(2.4, 3.8, TURN_GRIP.goat).toFixed(2)}rad/s (was 2.4, lat 9.1)`);
  // Dodge corridor by gaadi width: cycle passes a 1.2m-offset
  // goat without panic, truck (halfWidth 1.1) triggers the dart.
  for (const [hw, want] of [[.32, false], [1.1, true]] as const) {
    const d68 = new Animals({ seed: 5, homes: homes68 });
    run(d68, .5, far68);
    const dg = d68.snapshot().find(o => o.id === 'goat-0')!;
    for (let i = 0; i < 10; i++) d68.step(1 / 60,
      { x: dg.x - 6, z: dg.z + 1.2, speed: 8, onFoot: false,
        vx: 8, vz: 0, halfWidth: hw });
    const dst = d68.snapshot().find(o => o.id === 'goat-0')!.state;
    ok(`Drive68 dodge corridor halfWidth=${hw} dodge=${want}`,
      (dst === 'dodge') === want, `state=${dst}`); }
  // Palette: every coat tone (not just base) in the rusty family.
  let hueBad = '';
  for (const [sp, coats] of Object.entries(COATS))
    for (const coat of coats)
      for (const k of ['base', 'belly', 'mark', 'patch'] as const) {
        const c = themeGradeHex(coat[k]);
        const X = (.4124 * c.r + .3576 * c.g + .1805 * c.b) / .95047;
        const Y = .2126 * c.r + .7152 * c.g + .0722 * c.b;
        const Z = (.0193 * c.r + .1192 * c.g + .9505 * c.b) / 1.08883;
        const f = (v: number) => v > .008856 ? Math.cbrt(v)
          : 7.787 * v + 16 / 116;
        const A = 500 * (f(X) - f(Y)), B = 200 * (f(Y) - f(Z));
        const hue = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
        if (hue < 40 || hue > 110) hueBad += `${sp}/${coat.name}/${k}=${hue.toFixed(0)} `; }
  ok('Drive68 all coat tones in rusty hue family (no recolour)',
    hueBad === '', hueBad || 'hue 40-110deg all tones');
}

// --- Drive70 lane03: temperament variety + herd velocity scrub ---
{
  // Pure bounds + real spread across seeds (was clone speeds).
  let wMin = 9, wMax = 0, cMin = 9, cMax = 0, gMin = 9, gMax = -9;
  for (let s = 0; s < 100; s += 3.7) { const t = temperament(s);
    wMin = Math.min(wMin, t.walkMul); wMax = Math.max(wMax, t.walkMul);
    cMin = Math.min(cMin, t.cycleMul); cMax = Math.max(cMax, t.cycleMul);
    gMin = Math.min(gMin, t.grazeBias); gMax = Math.max(gMax, t.grazeBias); }
  ok('Drive70 temperament bounded but spread',
    wMin >= .86 && wMax <= 1.14 && wMax - wMin > .2
      && cMin >= .7 && cMax <= 1.45 && cMax - cMin > .5
      && gMin >= -.12 && gMax <= .12 && gMax - gMin > .18,
    `walkMul ${wMin.toFixed(2)}-${wMax.toFixed(2)} cycle ${cMin.toFixed(2)}-${cMax.toFixed(2)}`);
  // Live: same-species walk speeds differ per individual (90s probe
  // was goat .700/cow .600 for every animal; now spread >15%).
  const v70 = new Animals({ seed: 7 });
  const maxWalk: Record<string, number> = {};
  for (let i = 0; i < 60 * 60; i++) { v70.step(1 / 60,
      { x: -60, z: 90, speed: 0, onFoot: false });
    if (i % 10 === 0) for (const o of v70.snapshot())
      if (o.state === 'walk')
        maxWalk[o.id] = Math.max(maxWalk[o.id] ?? 0, o.curSpd || o.spd); }
  const goats70 = Object.entries(maxWalk)
    .filter(([id]) => id.startsWith('goat')).map(([, v]) => v);
  ok('Drive70 goat walk speeds individual, not clones',
    goats70.length >= 3
      && Math.max(...goats70) / Math.min(...goats70) > 1.12,
    `goats=${goats70.map(v => v.toFixed(2)).join('/')}`);
  // Scrub pure: closing removed, tangential kept, separating free.
  const sc70 = scrubClosing(3, 1, -1, 0); // moving +x into body, outward -x
  const scSep = scrubClosing(-3, 1, -1, 0);
  ok('Drive70 scrubClosing kills closing, keeps slide',
    Math.abs(sc70.vx - .45) < 1e-9 && sc70.vz === 1 && sc70.closing === 3
      && scSep.vx === -3 && scSep.closing === 0,
    `vx 3->${sc70.vx} vz=${sc70.vz}`);
  // Live ram: sprinting player drives goat east into buffalo; goat
  // deflects/scrubs instead of tunnelling at flee speed (probe:
  // end curSpd .10 at the buffalo, buffalo disp .41m was .87m,
  // goat stopped short x=3.74 vs through to 9.10).
  const r70 = new Animals({ seed: 5, homes: {
    buffalo: [[6, 0]] as [number, number][],
    cow: [[-70, -70]] as [number, number][],
    horse: [[-60, -60]] as [number, number][],
    goat: [[0, 0]] as [number, number][],
    dog: [[40, 60]] as [number, number][] } });
  run(r70, .5);
  const rb0 = r70.snapshot().find(o => o.id === 'buffalo-0')!;
  let pen70 = 0;
  for (let i = 0; i < 60 * 4; i++) {
    const g = r70.snapshot().find(o => o.id === 'goat-0')!;
    r70.step(1 / 60, { x: g.x - 3, z: g.z, speed: 5, onFoot: true });
    const cs = r70.colliders();
    const bf = cs.find(o => o.id === 'buffalo-0')!;
    const gt = cs.find(o => o.id === 'goat-0')!;
    const hit = herdSeparation(
      { x: bf.x, z: bf.z, yaw: bf.yaw, capHalf: bf.capHalf, capR: bf.capR },
      { x: gt.x, z: gt.z, yaw: gt.yaw, capHalf: gt.capHalf, capR: gt.capR });
    if (hit) pen70 = Math.max(pen70, hit.pen); }
  const rb1 = r70.snapshot().find(o => o.id === 'buffalo-0')!;
  const rg1 = r70.snapshot().find(o => o.id === 'goat-0')!;
  ok('Drive70 flee ram scrubs at stock, no tunnel/shove',
    pen70 <= .01 && rg1.x < rb1.x
      && Math.hypot(rb1.x - rb0.x, rb1.z - rb0.z) < .7,
    `pen=${pen70.toFixed(3)} goatX=${rg1.x.toFixed(2)} bufX=${rb1.x.toFixed(2)} bufDisp=${Math.hypot(rb1.x - rb0.x, rb1.z - rb0.z).toFixed(2)}`);
}

// --- Drive91 lane-animals ---
{
  // Gallop shrink: barrel-only mirror values (was part>8.5 legs/disc,
  // fore hoof dragged ~10cm). Walk/trot and wrong half-cycle = 1.
  ok('Drive91 barrel shrink gallop peak .88',
    Math.abs(horseBarrelShrink(.65, Math.PI * 1.5) - .88) < 1e-9,
    `sc=${horseBarrelShrink(.65, Math.PI * 1.5).toFixed(3)}`);
  ok('Drive91 barrel shrink off at walk + fore-swing half',
    horseBarrelShrink(.46, Math.PI * 1.5) === 1
    && horseBarrelShrink(.65, Math.PI / 2) === 1);
  // Blanket motif samples on the side face (x=.30).
  ok('Drive91 blanket border/trim/diamond/field',
    saddleBlanketMotif(.30, 1.20, -.02) === 'border'
    && saddleBlanketMotif(.30, 1.25, -.02) === 'trim'
    && saddleBlanketMotif(.30, 1.36, -.02) === 'trim'
    && saddleBlanketMotif(.30, 1.36, .05) === 'diamond'
    && saddleBlanketMotif(.30, 1.47, -.14) === 'field'
    && saddleBlanketMotif(.30, 1.36, .35) === 'border');
  // Built geometry: tone-6 blanket exists, bottom tapered to flank,
  // top unchanged, tris unchanged (1292, cap 1300).
  const g = animalGeometry('horse');
  const pos = g.attributes.position, tone = g.attributes.aTone;
  let n6 = 0, botX = 0, topX = 0;
  for (let i = 0; i < pos.count; i++) {
    if (tone.getX(i) !== 6) continue;
    n6++;
    if (pos.getY(i) < 1.30) botX = Math.max(botX, Math.abs(pos.getX(i)));
    if (pos.getY(i) > 1.50) topX = Math.max(topX, Math.abs(pos.getX(i))); }
  ok('Drive91 blanket tone6 + drape taper, zero tris',
    n6 > 0 && Math.abs(botX - SADDLE_BLANKET.bottomHalfW) < .002
    && Math.abs(topX - SADDLE_BLANKET.halfW) < .002
    && pos.count / 3 === 1292,
    `n6=${n6} botX=${botX.toFixed(3)} topX=${topX.toFixed(3)} tris=${pos.count / 3}`);
  // Shader generation (onBeforeCompile never runs headless):
  // build horse+cow programs by hand, assert pattern/strand GLSL
  // is emitted fully interpolated (no leftover template holes).
  const mk = (name: string) => {
    const m = new Animals({ seed: 7 }).group.children
      .find(c => c.name === name) as unknown as
      { material: { onBeforeCompile: (s: object) => void } };
    const sh = { vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n'
        + '#include <emissivemap_fragment>' };
    m.material.onBeforeCompile(sh); return sh; };
  const hs = mk('animals-horse'), cs = mk('animals-cow');
  ok('Drive91 horse GLSL blanket+strand+barrel-shrink emitted',
    hs.fragmentShader.includes('tone > 5.5')
    && hs.fragmentShader.includes('sin(vCoatLocal.z * 110.')
    && hs.vertexShader.includes('part < .5 && aTone < 4.5')
    && !hs.fragmentShader.includes('${')
    && !hs.vertexShader.includes('part > 8.5) { float sc'),
    `frag=${hs.fragmentShader.length}B`);
  ok('Drive91 cow GLSL strand only, no blanket',
    cs.fragmentShader.includes('sin(vCoatLocal.z * 110.')
    && !cs.fragmentShader.includes('tone > 5.5')
    && !cs.fragmentShader.includes('${'));
  // Strand shade bounded + actually varies along the fall.
  let mn = 9, mx = -9;
  for (let i = 0; i <= 40; i++) {
    const v = hairStrandShade(.4 + i * .017, -1 + i * .011); // non-aliasing steps
    mn = Math.min(mn, v); mx = Math.max(mx, v); }
  ok('Drive91 hair strand shade .86..1.0 varying',
    mn >= .86 && mx <= 1.0 && mx - mn > .08,
    `range=${mn.toFixed(3)}..${mx.toFixed(3)}`);
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
