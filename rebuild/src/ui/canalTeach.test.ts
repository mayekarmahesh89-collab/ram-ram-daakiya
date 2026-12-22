// Drive37 X01 canal-teach tests: the lesson must show for a heavy
// vehicle stopped in the canal (even while stall state reads
// 'running'), teach the probe-verified keys in the right steer
// order for the side already turned toward, switch to the
// diagonal-exit line once the nose is along the canal, and never
// promise extraction to light classes / ford / johad / a momentum
// crossing. Run: node --experimental-strip-types src/ui/canalTeach.test.ts
const assert = {
  equal: (a: any, b: any, m = '') => { if (a !== b) throw new Error(`expected ${b}, got ${a} ${m}`); },
  match: (a: string, r: RegExp) => { if (!r.test(a)) throw new Error(`no match ${r} in ${a}`); },
  ok: (a: any, m: string) => { if (!a) throw new Error(m); },
};
import { CanalTeach, angleToTangentDeg, canalTurnDir,
  CANAL_TEACH, pushDirectionLine, pushYawStep, pushSwingHero,
  pushExitReady, nearestCanalExit, inCanalPushBand,
  pushDirSign, pushEndSeek, lightCanalStuckLine }
  from './canalTeach.ts';
import { heightAt, waterDepthAt, mudDepthAt, canalOff, LOOP,
  FORD_X }
  from '../world/height.ts';
import { pushCreep, footingFactor } from '../sim/recovery.ts';

// Canal centre at x=30 (gate0 scenario): depth .65, off ~0,
// heading 0 = straight at the far bank.
const CTX = (o: any = {}) => ({
  driving: true, heavy: true, x: 30, heading: 0,
  depthM: .65, mudM: .12, canalOffM: 0, speedKmh: 0,
  coarse: false, forwardLabel: 'W', backLabel: 'S',
  leftLabel: 'A', rightLabel: 'D', ...o });
const settle = (t: CanalTeach, c: any, s = 2) => {
  for (let i = 0; i < s * 60; i++) t.update(1 / 60, c);
  return t.line(c);
};

// Geometry anchors: heading 0 at x=30 is ~85 deg off tangent
// (straight at bank); heading 80 deg is along the canal.
{
  const straight = angleToTangentDeg(0, 30);
  const diag = angleToTangentDeg(80 * Math.PI / 180, 30);
  console.log(`angleToTangent straight=${straight.toFixed(1)} diag80=${diag.toFixed(1)}`);
  assert.ok(straight > 80, 'bank-facing is near 90 off tangent');
  assert.ok(diag < CANAL_TEACH.exitAngleDeg, '80deg heading is exit-ready');
  assert.equal(canalTurnDir(0, 30), 1, 'default = probe direction');
  assert.equal(canalTurnDir(-.6, 30), -1, 'already turned mirror: keep side');
  assert.equal(canalTurnDir(.6, 30), 1, 'already turned probe side: keep');
}

// Trigger: stopped heavy in canal -> turn lesson with W+A / S+D.
{
  const t = new CanalTeach();
  assert.equal(t.line(CTX()), null, 'no line before dwell');
  const line = settle(t, CTX());
  console.log('turn line:', line);
  assert.match(line!, /3-point/);
  assert.match(line!, /W\+A aage, phir S\+D peeche/);
  assert.match(line!, /seedha kinara nahi chadhegi/);
  assert.ok(!/halki race/.test(line!), 'legs are full-throttle keys, no halki race');
  // Mirror: nose already swung the other way -> W+D / S+A.
  const line2 = settle(t, CTX({ heading: -.6 }));
  assert.match(line2!, /W\+D aage, phir S\+A peeche/);
  // Remapped keys + touch glyphs follow the labels.
  const line3 = settle(t, CTX({ forwardLabel: 'I', backLabel: 'K',
    leftLabel: 'J', rightLabel: 'L' }));
  assert.match(line3!, /I\+J aage, phir K\+L peeche/);
  const line4 = settle(t, CTX({ coarse: true }));
  assert.match(line4!, /▲\+◀ aage, phir ▼\+▶ peeche/);
}

// Stage flow: turn -> exit at diagonal -> back to turn if she
// slews straight again -> retire once dry and mud-free.
{
  const t = new CanalTeach();
  settle(t, CTX());
  const exit = settle(t, CTX({ heading: 1.3, depthM: .3, speedKmh: 4 }), .1);
  console.log('exit line:', exit);
  assert.match(exit!, /tedha \(diagonal\) chadho/);
  assert.match(exit!, /3-point mod dobara/);
  // Hysteresis band (28-40 deg off tangent) keeps the exit line.
  const hold = settle(t, CTX({ heading: .95, depthM: .3 }), .1);
  assert.match(hold!, /diagonal/);
  const back = settle(t, CTX({ heading: 0 }), .1);
  assert.match(back!, /3-point mod karo/);
  const out = settle(t, CTX({ heading: 1.3, depthM: 0, mudM: 0,
    canalOffM: 3.6, speedKmh: 9 }), .1);
  assert.equal(out, null, 'dry + mud-free retires the lesson');
}

// Drive44 w18 per-vehicle wording (w06 escape matrix, gate0
// pins): pickup/tractor straight full-throttle climbs out from
// a canal-centre stop (~17 s / ~13 s), truck straight stays
// stuck. So pickup/tractor hear straight-first, hedged, with
// the 3-point fallback in the same line — never the false law
// "seedha kinara nahi chadhegi"; truck keeps seedha-nahi +
// 3-point first; unknown id conservatively keeps seedha-nahi.
{
  for (const id of ['pickup', 'tractor']) {
    const t = new CanalTeach();
    const line = settle(t, CTX({ id }));
    console.log(`${id} turn line:`, line);
    assert.match(line!, /pehle seedha kinara try karo/);
    assert.match(line!, /W full race dabaye rakho, chadh sakti hai, pakka nahi/);
    assert.match(line!, /Ruk jaaye toh 3-point mod karo/);
    assert.match(line!, /W\+A aage, phir S\+D peeche/);
    assert.ok(!/seedha kinara nahi chadhegi/.test(line!),
      id + ' must not be taught the false straight-impossible law');
    assert.ok(!/halki race/.test(line!), id + ' straight try is full race');
    // Exit stage: diagonal still taught, no seedha prohibition.
    const exit = settle(t, CTX({ id, heading: 1.3, depthM: .3,
      speedKmh: 4 }), .1);
    assert.match(exit!, /tedha \(diagonal\) chadho/);
    assert.ok(!/seedha mat modo/.test(exit!),
      id + ' exit line drops seedha prohibition');
  }
  // Remapped/coarse labels follow into the straight-first line.
  const tp = new CanalTeach();
  assert.match(settle(tp, CTX({ id: 'pickup', forwardLabel: 'I',
    backLabel: 'K', leftLabel: 'J', rightLabel: 'L' }))!,
    /I full race dabaye rakho/);
  const tc = new CanalTeach();
  assert.match(settle(tc, CTX({ id: 'tractor', coarse: true }))!,
    /▲ full race dabaye rakho/);
  // Truck: seedha-nahi + 3-point first, no straight-first try,
  // exit stage keeps the seedha prohibition.
  const tt = new CanalTeach();
  const truck = settle(tt, CTX({ id: 'truck' }));
  console.log('truck turn line:', truck);
  assert.match(truck!, /seedha kinara nahi chadhegi/);
  assert.match(truck!, /3-point mod karo/);
  assert.match(truck!, /W\+A aage, phir S\+D peeche/);
  assert.ok(!/pehle seedha kinara try karo/.test(truck!),
    'truck must not be taught straight-first');
  const truckExit = settle(tt, CTX({ id: 'truck', heading: 1.3,
    depthM: .3, speedKmh: 4 }), .1);
  assert.match(truckExit!, /seedha mat modo/);
  // Unknown/no id: conservative seedha-nahi (legacy ctx shape).
  const tu = new CanalTeach();
  assert.match(settle(tu, CTX())!, /seedha kinara nahi chadhegi/);
}

// No false promises / no nagging.
{
  for (const [name, o] of [
    ['light class drowned', { heavy: false }],
    ['on foot', { driving: false }],
    ['ford depth', { depthM: .22 }],
    ['johad off-canal', { depthM: 1.0, canalOffM: 40 }],
    ['momentum crossing', { speedKmh: 25 }],
    ['dry bank', { depthM: 0, mudM: 0, canalOffM: 4.4 }],
  ] as const) {
    const t = new CanalTeach();
    assert.equal(settle(t, CTX(o)), null, name + ' stays quiet');
  }
  // Brief slow splash (< dwell) then moving again: no latch.
  const t = new CanalTeach();
  settle(t, CTX(), .5);
  assert.equal(settle(t, CTX({ speedKmh: 20 }), .5), null,
    'half-dwell then moving does not latch');
  // Getting out (foot/tow) clears an active lesson.
  const t2 = new CanalTeach();
  settle(t2, CTX());
  assert.equal(settle(t2, CTX({ driving: false }), .1), null,
    'leaving the seat clears the lesson');
}
// Drive43 w07 push direction: light gaadi nosed across the canal
// must be taught along-channel (straight up the bank fails for
// every light class at true grade), the auto helper need must be
// said out loud, ford/johad stay quiet, and the nose-swing the
// line promises must actually converge to the tangent.
{
  const P = (o: any = {}) => ({ x: 30, heading: 0, depthM: .65,
    canalOffM: 0, ...o });
  const across = pushDirectionLine(P());
  console.log('push across line:', across);
  assert.match(across!, /nahar ke saath ghumayega/);
  assert.match(across!, /seedha kinara mat chadhao/);
  const along = pushDirectionLine(P({ heading: 1.4 }));
  console.log('push along line:', along);
  assert.match(along!, /nahar ke saath-saath dhakka/);
  assert.match(pushDirectionLine(P({ heading: 1.4, id: 'auto' }))!,
    /tractor rassi hi niklegi/);
  assert.match(pushDirectionLine(P({ heading: 1.4, id: 'scooter' }))!,
    /madadgaar ya tractor rassi/);
  // Drive44 w06 destination: nearest shallow exit named with
  // direction+distance (x=30 -> culvert 28m west, not the 65m
  // east bridge; x=60 -> bridge east; x=-30 -> ford west).
  assert.match(across!, /puliya 28m paschim/);
  assert.match(pushDirectionLine(P({ x: 60 }))!, /pul 35m purab/);
  assert.match(pushDirectionLine(P({ x: -30 }))!, /ford 10m paschim/);
  assert.equal(nearestCanalExit(30).name, 'puliya', 'nearest exit x=30');
  assert.equal(pushDirectionLine(P({ depthM: .22 })), null,
    'ford push stays quiet');
  assert.equal(pushDirectionLine(P({ depthM: 1.0, canalOffM: 40 })), null,
    'johad push stays quiet');
  // Swing: heading 0 (at the bank) at auto rate .3 rad/s reaches
  // exit-ready (<28 deg off tangent) in ~4 s of held push, from
  // either bank-facing sense, and never overshoots the tangent.
  for (const h0 of [0, Math.PI, -0.4]) {
    let h = h0;
    for (let i = 0; i < 4 * 60; i++) h = pushYawStep(h, 30, 1 / 60, .3);
    console.log(`pushYaw h0=${h0.toFixed(2)} -> angle ${angleToTangentDeg(h, 30).toFixed(1)}deg`);
    assert.ok(angleToTangentDeg(h, 30) < CANAL_TEACH.exitAngleDeg,
      'nose swings along canal within 4s held push');
    const settled = pushYawStep(h, 30, 10, .3);
    assert.ok(angleToTangentDeg(settled, 30) < .01,
      'yaw settles on tangent, no overshoot oscillation');
  }
  assert.equal(pushYawStep(0, 30, 0, .3), 0, 'dt=0 no yaw');
  assert.equal(pushYawStep(0, 30, NaN, .3), 0, 'NaN dt no yaw');
  // Drive44 w06 end-to-end on real geography, main.ts push
  // wiring mirrored INCLUDING the hero (Drive43's version omitted
  // him and passed a route the facing gate broke ~1 m in):
  // hero at one end holding Q, facing gate, pushSwingHero arc,
  // creep held until nose exit-ready, grade sampled +-2 m,
  // footing at the hero's boots, sideK from hero position.
  const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
  const HALF: Record<string, number> = { cycle: .45, scooter: .55, auto: .6 };
  const pushSim = (id: 'cycle' | 'scooter' | 'auto', helpers: number,
      rate: number, heroEnd: 'rear' | 'front', secs: number) => {
    let x = 30, z = zc(30), h = 0, dist = 0, minFacing = 1, t = 0;
    let hero = { x, z: z + (heroEnd === 'rear' ? -1 : 1) * (HALF[id] + .5),
      heading: heroEnd === 'rear' ? 0 : Math.PI };
    for (t = 0; t < secs; t += 1 / 60) {
      let fx = Math.sin(h), fz = Math.cos(h);
      const sLong = (hero.x - x) * fx + (hero.z - z) * fz;
      const dirSign = sLong < 0 ? 1 : -1;
      const sideK = Math.abs(sLong) > HALF[id] * .5 ? 1 : .6;
      const facing = Math.sin(hero.heading) * fx * dirSign
        + Math.cos(hero.heading) * fz * dirSign;
      minFacing = Math.min(minFacing, facing);
      if (facing <= .2) break; // shipped gate: push stops dead
      let swinging = false;
      if (waterDepthAt(x, z) >= .35 && Math.abs(canalOff(x, z)) <= 3.4) {
        // Drive45 w06 mirror: swing/ready keyed to creep dirSign.
        const nh = pushYawStep(h, x, 1 / 60, rate, dirSign);
        hero = pushSwingHero(hero, { x, z }, nh - h); h = nh;
        fx = Math.sin(h); fz = Math.cos(h);
        swinging = !pushExitReady(h, x, dirSign);
      }
      const grade = (heightAt(x + fx * dirSign * 2, z + fz * dirSign * 2)
        - heightAt(x - fx * dirSign * 2, z - fz * dirSign * 2)) / 4;
      const out = swinging ? { speed: 0 }
        : pushCreep(id, mudDepthAt(x, z),
          footingFactor(waterDepthAt(hero.x, hero.z),
            mudDepthAt(hero.x, hero.z)), helpers, grade, sideK);
      x += fx * dirSign * out.speed / 60;
      z += fz * dirSign * out.speed / 60;
      hero.x += fx * dirSign * out.speed / 60;
      hero.z += fz * dirSign * out.speed / 60;
      dist += out.speed / 60;
      if (waterDepthAt(x, z) <= .22) break; // shallow: restart/drive
    }
    return { dist, t, x, off: canalOff(x, z),
      depth: waterDepthAt(x, z), ang: angleToTangentDeg(h, x), minFacing };
  };
  // 30 s WEST to the taught culvert (hero rear): Drive45 w06 —
  // pre-fix this same rear push crept EAST (cycle 25.7 m in 30 s)
  // toward the 65 m bridge while the line taught "puliya 28m
  // paschim"; swing now targets the nearest-exit creep sense.
  for (const [id, helpers, rate, minDist] of [
    ['cycle', 0, .5, 15], ['scooter', 0, .45, 15],
    ['auto', 1, .3, 2]] as const) {
    const r = pushSim(id, helpers, rate, 'rear', 30);
    console.log(`pushSim ${id} helpers=${helpers} dist=${r.dist.toFixed(1)}m x=${r.x.toFixed(1)} `
      + `off=${r.off.toFixed(2)} ang=${r.ang.toFixed(1)}deg minFacing=${r.minFacing.toFixed(2)}`);
    assert.ok(r.dist > minDist && r.x < 30 && Math.abs(r.off) <= 3.4
      && r.ang < 28 && r.minFacing > .2,
      `${id} rear push swings and creeps WEST to taught exit, facing holds`);
  }
  // Drive45 w06 unit: nose already along-canal EAST at x=30 is
  // angle-ready but NOT exit-ready for a rear push (creep east,
  // exit west); front push (creep west) is ready at once. Rear
  // swing hauls it round to west creep, never overshooting.
  {
    const east = Math.PI / 2;
    assert.ok(!pushExitReady(east, 30, 1), 'east nose, rear push: not exit-ready');
    assert.ok(pushExitReady(east, 30, -1), 'east nose, front push: exit-ready');
    let h = east;
    for (let i = 0; i < 12 * 60; i++) h = pushYawStep(h, 30, 1 / 60, .3, 1);
    console.log(`pushYawExit east->h=${h.toFixed(2)} ready=${pushExitReady(h, 30, 1)}`);
    assert.ok(pushExitReady(h, 30, 1) && Math.sin(h) < 0,
      'rear swing settles on west creep toward culvert');
  }
  const autoSolo = pushSim('auto', 0, .3, 'rear', 30);
  console.log(`pushSim auto solo dist=${autoSolo.dist.toFixed(1)}m ang=${autoSolo.ang.toFixed(1)}deg`);
  assert.ok(autoSolo.dist === 0 && autoSolo.ang < 28,
    'auto solo: nose aligns, no creep without helper/tow');
  // Long push WEST to the culvert (hero front, the taught
  // destination from x=30): cycle solo and scooter+helper reach
  // shallow water; scooter solo and auto+helper stall on the
  // culvert ramp in deep water — the ramp truth the prompt now
  // states (tow/helper), pinned so it cannot silently regress
  // into a false push promise.
  for (const [id, helpers, rate, reaches] of [
    ['cycle', 0, .5, true], ['scooter', 1, .45, true],
    ['scooter', 0, .45, false], ['auto', 1, .3, false]] as const) {
    const r = pushSim(id, helpers, rate, 'front', 240);
    console.log(`pushWest ${id} helpers=${helpers} t=${r.t.toFixed(0)}s x=${r.x.toFixed(1)} `
      + `depth=${r.depth.toFixed(2)} off=${r.off.toFixed(2)} minFacing=${r.minFacing.toFixed(2)}`);
    assert.ok(r.minFacing > .2, `${id} west push facing holds`);
    assert.ok(reaches ? r.depth <= .22 : r.depth > .35,
      `${id} helpers=${helpers} west push ${reaches ? 'reaches culvert shallow' : 'stalls deep on ramp (tow/helper truth)'}`);
  }
  // pushSwingHero unit: offset length + facing preserved.
  {
    const hero = { x: 30, z: zc(30) - 1, heading: 0 };
    const swung = pushSwingHero(hero, { x: 30, z: zc(30) }, 1.2);
    assert.ok(Math.abs(Math.hypot(swung.x - 30, swung.z - zc(30)) - 1) < 1e-9
      && Math.abs(swung.heading - 1.2) < 1e-9, 'hero arc preserves radius/heading delta');
  }
}

// Drive46 w07 shoulder band: a light gaadi whose crossing dies
// on the far shoulder (x=30, canalOff 2.2-2.5, depth .18-.32,
// mud .08, nose at the ~46% bank) sat under the old depth>=.35
// lesson/swing gate — pushCreep straight at the bank is 0 for
// cycle solo and scooter+helper (0.00 m in 120 s measured), no
// lesson, prompt fell back to "(paani se bahar)". The silt+water
// band (depth>=.10, mud>=.06, |off|<=3.4) must teach + swing
// there, while ford causeway (depth .22, mud .03), dry decks
// (depth 0, mud .12) and johad stay quiet; legacy callers with
// no mud sample keep the old centre-depth gate.
{
  const zc2 = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
  const HALF: Record<string, number> = { cycle: .45, scooter: .55, auto: .6 };
  for (const off of [2.2, 2.5]) {
    const z = zc2(30) + off;
    const line = pushDirectionLine({ x: 30, heading: 0,
      depthM: waterDepthAt(30, z), mudM: mudDepthAt(30, z),
      canalOffM: canalOff(30, z), id: 'cycle' });
    console.log(`shoulder off=${off} depth=${waterDepthAt(30, z).toFixed(2)} `
      + `mud=${mudDepthAt(30, z).toFixed(2)} line:`, line);
    assert.match(line!, /nahar ke saath ghumayega/);
    assert.match(line!, /puliya 28m paschim/);
  }
  assert.ok(!inCanalPushBand(.22, .03, 0), 'ford causeway: no push band');
  assert.equal(pushDirectionLine({ x: -40, heading: 0, depthM: .22,
    mudM: .03, canalOffM: 0, id: 'cycle' }), null, 'ford stays quiet');
  assert.ok(!inCanalPushBand(0, .12, 0), 'dry culvert deck: no push band');
  assert.ok(!inCanalPushBand(.65, .12, 40), 'johad: no push band');
  assert.ok(!inCanalPushBand(.003, .08, 2.8),
    'dry mud shoulder off 2.8, no station: legacy band, no clause');
  // Drive47 w07b: dry silt shoulder off the crossings IS push
  // band (push-up 0.00 m scooter/auto+helper, seated drive-up
  // under gradeA for auto — not restart territory); the same
  // offset on a deck/ford blend zone stays quiet.
  assert.ok(inCanalPushBand(.003, .08, 2.8, 30),
    'dry mud shoulder off 2.8 x=30: push band');
  assert.ok(!inCanalPushBand(0, .08, 2.8, 2),
    'culvert deck shoulder x=2: no push band');
  assert.ok(!inCanalPushBand(0, .08, 2.8, 95),
    'bridge deck shoulder x=95: no push band');
  assert.ok(!inCanalPushBand(0, .08, 2.8, -40),
    'ford shoulder x=-40: no push band');
  assert.ok(inCanalPushBand(.65, undefined, 0)
    && !inCanalPushBand(.32, undefined, 2.2),
    'legacy no-mud caller keeps centre-depth gate');
  // End-to-end shoulder push, main.ts wiring mirrored with the
  // shared band predicate: hero rear, nose at bank, hold Q.
  const shoulderSim = (id: 'cycle' | 'scooter' | 'auto',
      helpers: number, rate: number, off0: number, secs: number) => {
    let x = 30, z = zc2(30) + off0, h = 0, dist = 0, t = 0;
    let hero = { x, z: z - (HALF[id] + .5), heading: 0 };
    for (t = 0; t < secs; t += 1 / 60) {
      let fx = Math.sin(h), fz = Math.cos(h);
      const sLong = (hero.x - x) * fx + (hero.z - z) * fz;
      const dirSign = sLong < 0 ? 1 : -1;
      const sideK = Math.abs(sLong) > HALF[id] * .5 ? 1 : .6;
      const facing = Math.sin(hero.heading) * fx * dirSign
        + Math.cos(hero.heading) * fz * dirSign;
      if (facing <= .2) break;
      let swinging = false;
      if (inCanalPushBand(waterDepthAt(x, z), mudDepthAt(x, z),
          canalOff(x, z), x)) {
        const nh = pushYawStep(h, x, 1 / 60, rate, dirSign);
        hero = pushSwingHero(hero, { x, z }, nh - h); h = nh;
        fx = Math.sin(h); fz = Math.cos(h);
        swinging = !pushExitReady(h, x, dirSign);
      }
      const grade = (heightAt(x + fx * dirSign * 2, z + fz * dirSign * 2)
        - heightAt(x - fx * dirSign * 2, z - fz * dirSign * 2)) / 4;
      const out = swinging ? { speed: 0 }
        : pushCreep(id, mudDepthAt(x, z),
          footingFactor(waterDepthAt(hero.x, hero.z),
            mudDepthAt(hero.x, hero.z)), helpers, grade, sideK);
      x += fx * dirSign * out.speed / 60;
      z += fz * dirSign * out.speed / 60;
      hero.x += fx * dirSign * out.speed / 60;
      hero.z += fz * dirSign * out.speed / 60;
      dist += out.speed / 60;
      if ((waterDepthAt(x, z) <= .22 && x < 10)
        || (waterDepthAt(x, z) <= .05 && Math.abs(canalOff(x, z)) > 3.4))
        break; // culvert shallow, or swung out over the bank
    }
    return { dist, t, x, off: canalOff(x, z), depth: waterDepthAt(x, z) };
  };
  for (const off0 of [2.2, 2.5, 2.8])
    for (const [id, helpers, rate] of [
      ['cycle', 0, .5], ['scooter', 1, .45]] as const) {
      const r = shoulderSim(id, helpers, rate, off0, 90);
      console.log(`shoulderSim ${id}+${helpers}h off0=${off0} t=${r.t.toFixed(0)}s `
        + `x=${r.x.toFixed(1)} off=${r.off.toFixed(2)} depth=${r.depth.toFixed(2)} dist=${r.dist.toFixed(1)}`);
      assert.ok(r.dist > 4 && (r.depth <= .22),
        `${id} shoulder push swings and reaches shallow/out (was 0.00m)`);
    }
  // Auto+helper from the shoulder at least swings and creeps
  // along-channel (centre route still stalls on the ramp, pin
  // above; the tow line stays conservative for auto).
  const autoShoulder = shoulderSim('auto', 1, .3, 2.5, 120);
  console.log(`shoulderSim auto+1h off0=2.5 t=${autoShoulder.t.toFixed(0)}s `
    + `x=${autoShoulder.x.toFixed(1)} depth=${autoShoulder.depth.toFixed(2)} dist=${autoShoulder.dist.toFixed(1)}`);
  assert.ok(autoShoulder.dist > 4,
    'auto+helper shoulder push swings and creeps (was 0.00m)');
}

// Drive49 w07 beside-hero dead zone, canal centre x=30, nose at
// bank, hero 1 m east of centre facing along the nose, hold Q,
// main.ts wiring mirrored (pushDirSign + swing arc + pushEndSeek
// + sideK from live hero pos). Before: sLong=0 gate-blocked
// 60/60 s silently (0.00 m, all light classes); auto sLong=-0.15
// swung then crept 0.00 m/60 s even with helper (sideK .6 =
// 330 N < 459 N silt resistance, arc preserves sLong). After:
// beside hero pushes the way he faces and shuffles to the end,
// so auto+helper creeps west like the rear stance; auto solo
// beside still creeps 0 (helper/tow truth unchanged).
{
  const zc3 = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
  const HALF: Record<string, number> = { cycle: .45, scooter: .55, auto: .6 };
  assert.ok(pushDirSign(-1, .6, -1) === 1 && pushDirSign(1, .6, 1) === -1
    && pushDirSign(0, .6, 1) === 1 && pushDirSign(0, .6, -1) === -1,
    'pushDirSign: end hero by position, beside hero by facing');
  const endHero = { x: 30, z: zc3(30) - 1.1, heading: 0 };
  const sought = pushEndSeek(endHero, { x: 30, z: zc3(30) }, 0, 1, .6, 1 / 60);
  assert.ok(Math.abs(sought.x - endHero.x) < 1e-9
    && Math.abs(sought.z - endHero.z) < 1e-9,
    'pushEndSeek: end hero is a no-op');
  const besideSim = (id: 'cycle' | 'scooter' | 'auto',
      s0: number, helpers: number, secs = 60) => {
    let x = 30, z = zc3(30), h = 0, dist = 0, gateT = 0, t = 0;
    let hero = { x: x + 1, z: z + s0, heading: 0 };
    const rate = id === 'cycle' ? .5 : id === 'scooter' ? .45 : .3;
    for (t = 0; t < secs; t += 1 / 60) {
      let fx = Math.sin(h), fz = Math.cos(h);
      const sLong = (hero.x - x) * fx + (hero.z - z) * fz;
      const dirSign = pushDirSign(sLong, HALF[id],
        Math.sin(hero.heading) * fx + Math.cos(hero.heading) * fz);
      const sideK = Math.abs(sLong) > HALF[id] * .5 ? 1 : .6;
      const facing = Math.sin(hero.heading) * fx * dirSign
        + Math.cos(hero.heading) * fz * dirSign;
      if (facing <= .2) { gateT += 1 / 60; continue; }
      let swinging = false;
      if (inCanalPushBand(waterDepthAt(x, z), mudDepthAt(x, z),
          canalOff(x, z), x)) {
        const nh = pushYawStep(h, x, 1 / 60, rate, dirSign);
        hero = pushSwingHero(hero, { x, z }, nh - h); h = nh;
        hero = pushEndSeek(hero, { x, z }, h, dirSign, HALF[id], 1 / 60);
        fx = Math.sin(h); fz = Math.cos(h);
        swinging = !pushExitReady(h, x, dirSign);
      }
      const grade = (heightAt(x + fx * dirSign * 2, z + fz * dirSign * 2)
        - heightAt(x - fx * dirSign * 2, z - fz * dirSign * 2)) / 4;
      const out = swinging ? { speed: 0 }
        : pushCreep(id, mudDepthAt(x, z),
          footingFactor(waterDepthAt(hero.x, hero.z),
            mudDepthAt(hero.x, hero.z)), helpers, grade, sideK);
      x += fx * dirSign * out.speed / 60;
      z += fz * dirSign * out.speed / 60;
      hero.x += fx * dirSign * out.speed / 60;
      hero.z += fz * dirSign * out.speed / 60;
      dist += out.speed / 60;
      if (waterDepthAt(x, z) <= .22 && x < 10) break;
    }
    return { dist, gateT, x };
  };
  for (const [id, helpers, minDist] of [
    ['cycle', 0, 10], ['scooter', 0, 10], ['auto', 1, 2]] as const)
    for (const s0 of [0, -0.15]) {
      const r = besideSim(id, s0, helpers);
      console.log(`besideSim ${id} s0=${s0} helpers=${helpers} `
        + `dist=${r.dist.toFixed(2)}m x=${r.x.toFixed(1)} gate=${r.gateT.toFixed(1)}s`);
      assert.ok(r.dist > minDist && r.x < 30 && r.gateT === 0,
        `${id} beside push (s0=${s0}) shuffles to end and creeps west (was 0.00m)`);
    }
  const autoSoloBeside = besideSim('auto', 0, 0);
  console.log(`besideSim auto solo dist=${autoSoloBeside.dist.toFixed(2)}m`);
  assert.ok(autoSoloBeside.dist === 0,
    'auto beside solo still 0: helper/tow truth unchanged');
}

// Drive51 w05: seated light gaadi stuck at canal centre. Was:
// one 4 s direction-blind stall toast, no exit key, no
// persistent line (CanalTeach heavy-only). Now the prompt stack
// names why she will not drive out, the current exit binding,
// and the same along-channel push truth as the on-foot line.
{
  const L = (o: any = {}) => lightCanalStuckLine({
    driving: true, id: 'scooter', x: 30, heading: 0,
    depthM: .65, mudM: .12, canalOffM: 0, speedKmh: 0,
    stalled: true, coarse: false, exitLabel: 'F', ...o });
  const scooter = L();
  console.log('seated scooter centre:', scooter);
  assert.match(scooter!, /Engine band — paani intake se upar/);
  assert.match(scooter!, /race se nahi niklegi/);
  assert.match(scooter!, /F utro/);
  assert.match(scooter!, /Q dabaye rakho, dhakka naak ko nahar ke saath ghumayega/);
  assert.match(scooter!, /puliya 28m paschim/);
  assert.match(scooter!, /madadgaar ya tractor rassi/);
  // Auto: tow-only ramp truth rides along, never a push promise.
  const auto = L({ id: 'auto' });
  assert.match(auto!, /auto dhakke se puliya nahi chadhegi: tractor rassi hi niklegi/);
  assert.match(auto!, /F utro/);
  // Cycle: pedal bog, no fake engine story.
  const cycle = L({ id: 'cycle', stalled: false });
  assert.match(cycle!, /Cycle nahar mein phas gayi — pedal se nahi niklegi/);
  assert.ok(!/Engine band/.test(cycle!), 'cycle has no engine to stall');
  // Slow entry, not yet stalled: warning before the stall.
  assert.match(L({ stalled: false, speedKmh: 2 })!,
    /rukte hi engine band hoga/);
  // Remapped exit binding + coarse tap follow the labels.
  assert.match(L({ exitLabel: 'U' })!, /U utro/);
  assert.match(L({ coarse: true })!, /Tap F utro/);
  // Shoulder, engine alive, near-stop: straight bank refused,
  // exit + push taught (Drive46/47 geometry).
  const shoulder = L({ depthM: .25, mudM: .08, canalOffM: 2.3,
    stalled: false });
  assert.match(shoulder!, /Seedha kinara race se nahi chadhegi/);
  assert.match(shoulder!, /F utro/);
  // Quiet cases: momentum crossing, ford causeway (driveable),
  // heavy class (CanalTeach owns it), on foot (push line owns
  // it), live-engine creep along the bed below drown depth.
  assert.equal(L({ speedKmh: 15, stalled: false }), null,
    'momentum crossing stays quiet');
  assert.equal(L({ x: FORD_X, depthM: .22, mudM: .03,
    stalled: false }), null, 'ford never triggers');
  assert.equal(L({ id: 'pickup' }), null, 'heavy: not this line');
  assert.equal(L({ driving: false }), null, 'on foot: push line owns it');
  assert.equal(L({ depthM: .25, mudM: .08, canalOffM: 2.3,
    stalled: false, speedKmh: 3 }), null,
    'live-engine channel creep is not nagged to get out');
  // Seated line reuses the on-foot push truth verbatim.
  assert.ok(scooter!.endsWith(pushDirectionLine({ x: 30,
    heading: 0, depthM: .65, mudM: .12, canalOffM: 0,
    id: 'scooter' })!), 'push truth single-sourced');
}

console.log('canalTeach: ALL PASS');
