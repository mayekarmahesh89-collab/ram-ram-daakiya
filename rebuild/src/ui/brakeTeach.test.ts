// Drive35 brake-for-curve teaching tests: the taught envelope must
// be honest — warning early enough that obeying it on the ordinary
// S brake (after reaction time) reaches curve speed before the
// tight end, Shift named as the stronger tier, and NO claim that
// full lock takes the village curve at highway speed.
// Run: node --experimental-strip-types src/ui/brakeTeach.test.ts
const assert = {
  equal: (a: any, b: any, m?: string) => { if (a !== b) throw new Error(m ?? `expected ${b}, got ${a}`); },
  match: (a: string, r: RegExp) => { if (!r.test(a)) throw new Error(`no match ${r} in ${a}`); },
  ok: (a: any, m: string) => { if (!a) throw new Error(m); },
};
import { BrakeTeach, brakeFadeLead, curveWarning, curveSpeedKmh,
  loopRadiusM, planBrakeM, strongBrakeFloorM, TIGHT_R_M,
  VILLAGE_CURVE_LIMIT_KMH } from './brakeTeach.ts';
import { Vehicle, SPECS } from '../sim/vehicles.ts';
import { LOOP, SURFACES } from '../world/height.ts';

const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
// Pose on the ellipse at parameter t, heading along +t travel.
const pose = (t: number, o: any = {}) => ({
  driving: true,
  x: LOOP.a * Math.sin(t), z: LOOP.b * Math.cos(t),
  heading: Math.atan2(LOOP.a * Math.cos(t), -LOOP.b * Math.sin(t)),
  speedKmh: 100, gripG: SPECS.pickup.gripG, maxKmh: SPECS.pickup.maxKmh,
  braking: false, strongBraking: false, coarse: false,
  backLabel: 'S', strongLabel: 'Shift', ...o });

// Taught numbers: pickup tight-curve speed IS the named 66 limit;
// weaker-grip vehicles are taught less, never the pickup number.
{
  const pk = curveSpeedKmh(TIGHT_R_M, SPECS.pickup.gripG);
  console.log(`tight R=${TIGHT_R_M.toFixed(1)}m taught pickup=${pk.toFixed(1)}kmh`
    + ` truck=${curveSpeedKmh(TIGHT_R_M, SPECS.truck.gripG).toFixed(1)}`
    + ` auto=${curveSpeedKmh(TIGHT_R_M, SPECS.auto.gripG).toFixed(1)}`);
  assert.equal(Math.floor(pk), VILLAGE_CURVE_LIMIT_KMH);
  assert.ok(curveSpeedKmh(TIGHT_R_M, SPECS.truck.gripG) < pk - 3,
    'truck taught below pickup');
  assert.ok(Math.abs(loopRadiusM(Math.PI / 2) - TIGHT_R_M) < 0.01,
    'ellipse ends are the tight radius');
  // Honesty anchor: holding R44.5 at 100 needs ~1.77g — the lesson
  // must say brake, never imply full lock follows the curve there.
  const needG = (100 / 3.6) ** 2 / (TIGHT_R_M * 9.81);
  console.log(`lat needed R44.5 @100kmh = ${needG.toFixed(2)}g (grip ${SPECS.pickup.gripG}g)`);
  assert.ok(needG > 1.7 && needG > SPECS.pickup.gripG, 'no fantasy grip');
}

// Planning distance covers the REAL measured braking (Vehicle sim,
// same method as trace §1b): S and Shift, 100 and top 160 -> 66.
const brakeSim = (from: number, mode: 'S' | 'Shift', reactS = 0) => {
  const v = new Vehicle('pickup'); v.speed = from / 3.6;
  let d = 0, t = 0, px = v.x, pz = v.z;
  while (v.speed * 3.6 > VILLAGE_CURVE_LIMIT_KMH && t < 30) {
    v.step(1 / 60, t < reactS ? IN()
      : mode === 'S' ? IN({ throttle: -1 }) : IN({ brake: true }));
    d += Math.hypot(v.x - px, v.z - pz); px = v.x; pz = v.z; t += 1 / 60;
  }
  return d;
};
for (const from of [100, SPECS.pickup.maxKmh]) {
  const s = brakeSim(from, 'S'), sh = brakeSim(from, 'Shift');
  const plan = planBrakeM(from, VILLAGE_CURVE_LIMIT_KMH)
    + from / 3.6 * 0.8; // + reaction distance, as in the trigger
  console.log(`brake ${from}->66 S=${s.toFixed(1)}m Shift=${sh.toFixed(1)}m`
    + ` plan+reaction=${plan.toFixed(1)}m`);
  assert.ok(sh < s, `Shift shorter than S from ${from}`);
  assert.ok(plan >= s + from / 3.6 * 0.8 - 0.01,
    `plan covers S + reaction from ${from}`);
  assert.ok(brakeSim(from, 'S', 0.8) <= plan,
    `S after 0.8s reaction fits plan from ${from}`);
}

// Warning fires on approach, in time: drive the ellipse at constant
// speed toward the east tight end (t=pi/2); at first warning, the
// remaining arc to the apex must cover reaction + real S braking.
for (const kmh of [80, 100, 130, SPECS.pickup.maxKmh]) {
  let first: any = null, arcToApex = 0;
  for (let t = -0.4; t < Math.PI / 2; t += 0.002) {
    const w = curveWarning(pose(t, { speedKmh: kmh }));
    if (w) { first = w; break; }
  }
  assert.ok(first, `warning fires approaching tight end @${kmh}`);
  // arc from trigger pose to apex, integrated
  let t = -0.4; arcToApex = 0;
  // re-find trigger t
  while (!curveWarning(pose(t, { speedKmh: kmh }))) t += 0.002;
  for (let u = t; u < Math.PI / 2; u += 0.002)
    arcToApex += 0.002 * Math.hypot(LOOP.a * Math.cos(u), LOOP.b * Math.sin(u));
  const need = brakeSim(kmh, 'S', 0.8);
  console.log(`warn @${kmh}kmh target=${Math.floor(first.targetKmh)}`
    + ` arcToApex=${arcToApex.toFixed(1)}m reaction+S=${need.toFixed(1)}m`);
  assert.equal(Math.floor(first.targetKmh), VILLAGE_CURVE_LIMIT_KMH);
  assert.ok(arcToApex >= need - 4,
    `warning @${kmh} leaves room for reaction + S braking`);
}
// Reverse-direction travel (west end) warns too; village speed,
// off-road, and not-driving never warn.
{
  const west = pose(-1.1, { speedKmh: 100 });
  west.heading += Math.PI; // travel -t toward west tight end
  assert.ok(curveWarning(west), 'warns travelling the other way');
  assert.equal(curveWarning(pose(1.2, { speedKmh: 60 })), null);
  assert.equal(curveWarning(pose(1.2, { x: 0, z: 0 })), null);
  assert.equal(curveWarning(pose(1.2, { driving: false })), null);
  assert.equal(curveWarning(pose(1.2, { speedKmh: NaN })), null);
}

// Lines: warning names target + S + Shift tier; braking in time is
// quiet; braking late escalates to Shift; strong tier late+fast is
// NOT quiet (Drive53 w04, asserted in full below).
{
  const b = new BrakeTeach();
  const hot = pose(1.25, { speedKmh: 100 });
  const line = b.line(hot)!;
  console.log('warn line (late stage):', line);
  assert.match(line, /ABHI Shift zor \(emergency\) brake, 66 km\/h tak/);
  assert.match(b.line({ ...hot, strongBraking: true, braking: true })!,
    /66 km\/h ab nahi hoga — Shift zor brake dabaye rakho, mod chauda lo/);
  // Early approach (not late): S braking already applied = quiet.
  let early = pose(0.6, { speedKmh: 100 });
  while (!curveWarning(early)) early = pose(
    Math.atan2(early.x / LOOP.a, early.z / LOOP.b) + 0.01,
    { speedKmh: 100 });
  if (curveWarning(early)!.stage === 'advisory')
    assert.equal(b.line({ ...early, braking: true }), null);
  const lateLine = b.line({ ...hot, braking: true });
  if (curveWarning(hot)!.late) {
    console.log('late line:', lateLine);
    assert.match(lateLine!, /Shift = zor \(emergency\) brake/);
  }
  // Touch labels follow the buttons that exist (▼ / STOP).
  assert.match(b.line({ ...hot, coarse: true })!, /ABHI STOP zor/);
}

// Drive43 w06 staged cue trace: driving the ellipse at constant
// speed toward the east tight end, stages must arrive in order
// advisory -> brake -> late, advisory materially before the
// planning brake point, brake stage at/before it (so reaction +
// S braking still fits, asserted above), late inside it.
for (const kmh of [80, 90, 100, 120]) {
  const first: Record<string, { arcToApex: number; distM: number }> = {};
  for (let t = -1.2; t < Math.PI / 2; t += 0.001) {
    const w = curveWarning(pose(t, { speedKmh: kmh }));
    if (w && !first[w.stage]) {
      let arc = 0;
      for (let u = t; u < Math.PI / 2; u += 0.001)
        arc += 0.001 * Math.hypot(LOOP.a * Math.cos(u), LOOP.b * Math.sin(u));
      first[w.stage] = { arcToApex: arc, distM: w.distM };
    }
  }
  console.log(`stages @${kmh}kmh advisory=${first.advisory?.arcToApex.toFixed(0)}m`
    + ` brake=${first.brake?.arcToApex.toFixed(0)}m late=${first.late?.arcToApex.toFixed(0)}m`
    + ` before apex (distM adv=${first.advisory?.distM} brake=${first.brake?.distM})`);
  assert.ok(first.advisory && first.brake && first.late,
    `all three stages fire @${kmh}`);
  assert.ok(first.advisory.arcToApex > first.brake.arcToApex + 20,
    `advisory previews brake point @${kmh}`);
  assert.ok(first.brake.arcToApex > first.late.arcToApex,
    `stage order @${kmh}`);
  // Advisory preview time at constant speed: at least ~0.8 s.
  assert.ok((first.advisory.arcToApex - first.brake.arcToApex)
    / (kmh / 3.6) >= 0.8, `advisory lead time @${kmh}`);
}
// Village speed never cues; advisory is quiet once braking, and
// a tap of S at brake stage no longer silences the lesson.
{
  const b = new BrakeTeach();
  let adv = pose(-0.2, { speedKmh: 90 });
  while (curveWarning(adv)?.stage !== 'advisory')
    adv = pose(Math.atan2(adv.x / LOOP.a, adv.z / LOOP.b) + 0.005,
      { speedKmh: 90 });
  console.log('advisory line:', b.line(adv));
  assert.match(b.line(adv)!, /Aage tez mod ~\d+m/);
  assert.match(b.line(adv)!, /66 km\/h ke liye S brake tayyar/);
  assert.equal(b.line({ ...adv, braking: true }), null);
  let brk = adv;
  while (curveWarning(brk)?.stage !== 'brake')
    brk = pose(Math.atan2(brk.x / LOOP.a, brk.z / LOOP.b) + 0.005,
      { speedKmh: 90 });
  console.log('brake line:', b.line(brk));
  assert.match(b.line(brk)!, /Mod ~\d+m — 66 km\/h tak S brake karo/);
  assert.match(b.line({ ...brk, braking: true })!,
    /S brake dabaye rakho, 66 km\/h tak/);
  // Late and still not braking: escalates to Shift by name.
  const latePose = pose(1.25, { speedKmh: 100 });
  assert.equal(curveWarning(latePose)!.stage, 'late');
  console.log('late no-brake line:', b.line(latePose));
  assert.match(b.line(latePose)!, /ABHI Shift zor \(emergency\) brake/);
  assert.match(b.line({ ...latePose, coarse: true })!, /ABHI STOP zor/);
}

// Village-entry sign: joining the road briskly (or crossing 66 on
// it) teaches limit + both brake keys + what top speed is for;
// re-arms only after slowing down, so it cannot nag every frame.
{
  const b = new BrakeTeach();
  const join = pose(0, { speedKmh: 55 }); // north straight, no warning
  b.update(1 / 60, { ...join, x: 0, z: 30 }); // off road first
  b.update(1 / 60, join);                     // joins loop road
  const sign = b.line(join)!;
  console.log('entry sign:', sign);
  assert.match(sign, /mod 66 km\/h tak/);
  assert.match(sign, /S brake, Shift zor \(emergency\) brake/);
  assert.match(sign, /168 seedhi sadak ke liye hai, mod ke liye nahi/);
  for (let i = 0; i < 60 * 8; i++) b.update(1 / 60, join);
  assert.equal(b.line(join), null); // sign expired, not re-shown
  b.update(1 / 60, { ...join, speedKmh: 30 }); // slow: re-arm
  b.update(1 / 60, { ...join, speedKmh: 70 }); // cross limit again
  assert.ok(b.line({ ...join, speedKmh: 55 }), 're-armed sign shows');
}
// Drive53 w04 too-late honesty. (1) The 1.0g floor really is a
// floor: every measured Shift stop to 66 is longer, so "ab nahi
// hoga" inside the floor distance cannot be a false claim.
// (2) Shift held late+fast keeps instructing (doomed vs feasible
// wording); Shift held in time / near target stays quiet.
// (3) A late warning latches a rescue line that survives running
// wide off the tar, bounded by speed, distance and the clock.
{
  for (const from of [90, 100, 120, SPECS.pickup.maxKmh]) {
    const sh = brakeSim(from, 'Shift');
    const floor = strongBrakeFloorM(from, VILLAGE_CURVE_LIMIT_KMH);
    console.log(`strong floor ${from}->66 floor=${floor.toFixed(1)}m`
      + ` measured Shift=${sh.toFixed(1)}m`);
    assert.ok(sh > floor, `Shift stop beats no 1.0g floor from ${from}`);
  }
  const b = new BrakeTeach();
  // Doomed: 120 km/h, tight sample ~16 m away, Shift already held
  // (was null — silence implying the entry was handled).
  const doomed = pose(1.1, { speedKmh: 120, braking: true,
    strongBraking: true });
  assert.equal(curveWarning(doomed)!.stage, 'late');
  console.log('doomed Shift line:', b.line(doomed));
  assert.match(b.line(doomed)!,
    /66 km\/h ab nahi hoga — Shift zor brake dabaye rakho, mod chauda lo/);
  assert.match(b.line({ ...doomed, coarse: true })!,
    /STOP zor brake dabaye rakho/);
  // Feasible late: first late pose at 120 still outside the floor
  // distance — hold instruction, no impossibility claim.
  let feas = pose(0, { speedKmh: 120, braking: true,
    strongBraking: true });
  while (!(curveWarning(feas)?.stage === 'late'
      && curveWarning(feas)!.distM
        >= strongBrakeFloorM(120, curveWarning(feas)!.targetKmh)))
    feas = pose(Math.atan2(feas.x / LOOP.a, feas.z / LOOP.b) + 0.005,
      { speedKmh: 120, braking: true, strongBraking: true });
  console.log('feasible late Shift line:', b.line(feas),
    `distM=${curveWarning(feas)!.distM}`);
  assert.match(b.line(feas)!,
    /Shift zor brake dabaye rakho, 66 km\/h tak/);
  assert.ok(!/nahi hoga/.test(b.line(feas)!),
    'no impossibility claim while 66 is still reachable');
  // Between sample and apex: 100 km/h with the tight sample
  // inside the floor distance but the apex outside it — 66 by
  // the apex is still reachable, so no impossibility claim.
  let mid = pose(0.8, { speedKmh: 100, braking: true,
    strongBraking: true });
  while (!(curveWarning(mid)?.stage === 'late'
      && curveWarning(mid)!.distM >= 8
      && curveWarning(mid)!.distM
        < strongBrakeFloorM(100, curveWarning(mid)!.targetKmh)))
    mid = pose(Math.atan2(mid.x / LOOP.a, mid.z / LOOP.b) + 0.005,
      { speedKmh: 100, braking: true, strongBraking: true });
  console.log('mid late Shift line:', b.line(mid),
    `distM=${curveWarning(mid)!.distM}`);
  assert.ok(!/nahi hoga/.test(b.line(mid)!),
    'apex-reachable 66 is not called impossible');
  // In time on Shift (advisory/brake stage) and late-but-near-
  // target on Shift: quiet, lesson applied.
  let early = pose(-0.2, { speedKmh: 90, braking: true,
    strongBraking: true });
  while (!curveWarning(early)) early = pose(
    Math.atan2(early.x / LOOP.a, early.z / LOOP.b) + 0.005,
    { speedKmh: 90, braking: true, strongBraking: true });
  assert.ok(curveWarning(early)!.stage !== 'late',
    'early pose is pre-late');
  assert.equal(b.line(early), null);
  assert.equal(b.line(pose(1.25, { speedKmh: 72, braking: true,
    strongBraking: true })), null);
  // Rescue latch: late warning on the tar at 100, then wide off
  // it (18 m outside the apex, tangent heading) where
  // curveWarning is null — the lesson must survive the road edge.
  const r = new BrakeTeach();
  const latePose = pose(1.1, { speedKmh: 100 });
  assert.equal(curveWarning(latePose)!.stage, 'late');
  r.update(1 / 60, latePose);
  const wide = { ...pose(Math.PI / 2, { speedKmh: 100 }),
    x: LOOP.a + 18, z: 0 };
  assert.equal(curveWarning(wide), null); // off tar: scan is blind
  console.log('rescue line (wide, no brake):', r.line(wide));
  assert.match(r.line(wide)!,
    /ABHI Shift zor \(emergency\) brake, 66 km\/h tak, mod chauda lo/);
  assert.match(r.line({ ...wide, braking: true })!,
    /Raftaar zyada hai — Shift zor \(emergency\) brake/);
  assert.match(r.line({ ...wide, braking: true,
    strongBraking: true })!, /Shift zor brake dabaye rakho/);
  assert.match(r.line({ ...wide, coarse: true })!, /ABHI STOP zor/);
  // Bounded: slowed to near target or far from the loop, the
  // rescue is gone (only the entry sign armed by the late pose
  // may still show); not driving is null; after the latch clock
  // (and the entry sign) everything is quiet.
  assert.ok(!/chauda lo/.test(r.line({ ...wide, speedKmh: 72 }) ?? ''),
    'rescue ends near target');
  assert.ok(!/chauda lo/.test(r.line({ ...wide, x: LOOP.a + 80 }) ?? ''),
    'rescue ends far from loop');
  assert.equal(r.line({ ...wide, driving: false }), null);
  for (let i = 0; i < 60 * 8; i++) r.update(1 / 60, wide);
  assert.equal(r.line(wide), null);
  // No latch without a late warning: advisory-only approach then
  // wide must not invent a rescue.
  const r2 = new BrakeTeach();
  let adv = pose(-0.2, { speedKmh: 90 });
  while (curveWarning(adv)?.stage !== 'advisory') adv = pose(
    Math.atan2(adv.x / LOOP.a, adv.z / LOOP.b) + 0.005,
    { speedKmh: 90 });
  r2.update(1 / 60, adv);
  assert.ok(!/chauda lo/.test(r2.line({ ...wide, speedKmh: 90 }) ?? ''),
    'advisory alone latches no rescue');
}

// Drive54 w03 loose-shoulder honesty: inside roadNearM the
// shoulder is kachcha (.82) and a straddle is grass (.72), where
// the old pucca-only lesson taught 66 — pinned full-lock at 66
// there runs R53/R68, wider than the R44.5 curve, so obeying the
// prompt still ran wide. Taught speed / planning decel / strong
// floor now scale with surfaceGrip (capped at 1: never faster
// than 66, absent/NaN = pucca identical to before).
{
  const targetAt = (g?: number) =>
    curveWarning(pose(1.1, { speedKmh: 100, surfaceGrip: g }))!.targetKmh;
  console.log('taught targets pucca/kachcha/grass/crop =',
    [1, SURFACES.kachcha.grip, SURFACES.grass.grip, SURFACES.crop.grip]
      .map(g => Math.floor(targetAt(g))).join('/'));
  assert.equal(Math.floor(targetAt(1)), VILLAGE_CURVE_LIMIT_KMH);
  assert.equal(Math.floor(targetAt(undefined)), VILLAGE_CURVE_LIMIT_KMH);
  assert.equal(Math.floor(targetAt(NaN)), VILLAGE_CURVE_LIMIT_KMH);
  assert.equal(Math.floor(targetAt(1.3)), VILLAGE_CURVE_LIMIT_KMH,
    'grippier-than-tar never teaches faster than 66');
  assert.equal(Math.floor(targetAt(SURFACES.kachcha.grip)), 57);
  assert.equal(Math.floor(targetAt(SURFACES.grass.grip)), 51);
  assert.ok(targetAt(SURFACES.crop.grip) < targetAt(SURFACES.grass.grip),
    'looser surface teaches slower');
  // Pinned-speed full lock (curvePhysics steady method): at the
  // taught floor speed the radius fits R44.5 on that surface;
  // at the old 66 it does not — the gap this fix closes.
  const steadyR = (kind: 'kachcha' | 'grass', kmh: number) => {
    const sf = SURFACES[kind];
    const v = new Vehicle('pickup');
    v.setSurface(sf.grip, sf.roll, sf.bump);
    let r: any;
    for (let i = 0; i < 360; i++) {
      v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer: 1 }));
    }
    return (kmh / 3.6) / (r.yawDeg * Math.PI / 180);
  };
  for (const kind of ['kachcha', 'grass'] as const) {
    const t = Math.floor(targetAt(SURFACES[kind].grip));
    const rTaught = steadyR(kind, t), r66 = steadyR(kind, 66);
    console.log(`full-lock R ${kind} @taught${t}=${rTaught.toFixed(1)}m`
      + ` @66=${r66.toFixed(1)}m (curve R${TIGHT_R_M.toFixed(1)}m)`);
    assert.ok(rTaught <= TIGHT_R_M, `${kind} taught speed fits curve`);
    assert.ok(r66 > TIGHT_R_M + 5, `${kind} 66 really ran wide`);
  }
  // Braking honesty on loose surfaces: planning distance +
  // reaction covers measured S + reaction to the taught target,
  // and the strong floor stays shorter than measured Shift.
  const brakeSurf = (kind: 'kachcha' | 'grass', mode: 'S' | 'Shift',
      toKmh: number, reactS = 0) => {
    const sf = SURFACES[kind];
    const v = new Vehicle('pickup');
    v.setSurface(sf.grip, sf.roll, sf.bump); v.speed = 100 / 3.6;
    let d = 0, t = 0, px = v.x, pz = v.z;
    while (v.speed * 3.6 > toKmh && t < 30) {
      v.step(1 / 60, t < reactS ? IN()
        : mode === 'S' ? IN({ throttle: -1 }) : IN({ brake: true }));
      d += Math.hypot(v.x - px, v.z - pz); px = v.x; pz = v.z; t += 1 / 60;
    }
    return d;
  };
  for (const kind of ['kachcha', 'grass'] as const) {
    const g = SURFACES[kind].grip, target = targetAt(g);
    const plan = planBrakeM(100, target, 1, g) + 100 / 3.6 * 0.8;
    const sReal = brakeSurf(kind, 'S', target, 0.8);
    const floor = strongBrakeFloorM(100, target, g);
    const shReal = brakeSurf(kind, 'Shift', target);
    console.log(`brake ${kind} 100->${Math.floor(target)} plan+react=`
      + `${plan.toFixed(1)}m S+react=${sReal.toFixed(1)}m`
      + ` floor=${floor.toFixed(1)}m Shift=${shReal.toFixed(1)}m`);
    assert.ok(plan >= sReal, `${kind} plan covers S + reaction`);
    assert.ok(shReal > floor, `${kind} Shift beats no floor`);
    assert.ok(planBrakeM(100, target, 1, g) > planBrakeM(100, target),
      `${kind} warning lead grows off-tar`);
  }
  // Line wording: loose target named with the reason, and the
  // pucca 66 parenthetical must not contradict it.
  const b = new BrakeTeach();
  let loosePose = pose(0.6, { speedKmh: 90,
    surfaceGrip: SURFACES.grass.grip });
  while (!curveWarning(loosePose)) loosePose = pose(
    Math.atan2(loosePose.x / LOOP.a, loosePose.z / LOOP.b) + 0.005,
    { speedKmh: 90, surfaceGrip: SURFACES.grass.grip });
  const looseLine = b.line(loosePose)!;
  console.log('loose line:', looseLine);
  assert.match(looseLine, /51 km\/h/);
  assert.match(looseLine, /kachchi satah — grip kam/);
  assert.ok(!/gaon ke mod 66/.test(looseLine),
    'no contradictory 66 parenthetical on loose surface');
}
// Drive56 w07 faded-brake doomed floor: plan distance already
// grew with fade, the late-stage floor did not, so a fully faded
// pickup was told 66 was still on in the band where even the
// idealised faded floor cannot reach it. Floor now scales by
// brakeFadeLead; measured hot Shift must still beat it (claim
// stays true-only), cold stays identical, and fade is named
// only when it is the decisive reason.
{
  const maxFade = new Vehicle('pickup').brakeMaxFade; // .12
  const lead = brakeFadeLead(1, maxFade);
  assert.equal(brakeFadeLead(), 1);
  assert.equal(brakeFadeLead(0, maxFade), 1);
  assert.equal(brakeFadeLead(NaN, NaN), 1);
  assert.ok(Math.abs(lead - 1 / (1 - maxFade)) < 1e-9,
    'full-fade lead = 1/(1-maxFade)');
  assert.equal(strongBrakeFloorM(100, 66, 1, 99),
    strongBrakeFloorM(100, 66) * 1.25); // lead clamped
  const shiftHeat = (from: number, heat: number) => {
    const v = new Vehicle('pickup'); v.brakeHeat = heat;
    v.speed = from / 3.6; v.gear = v.spec.gearTops.length;
    let d = 0, px = v.x, pz = v.z, t = 0;
    while (v.speed * 3.6 > VILLAGE_CURVE_LIMIT_KMH && t < 30) {
      v.step(1 / 60, IN({ brake: true }));
      d += Math.hypot(v.x - px, v.z - pz); px = v.x; pz = v.z;
      t += 1 / 60;
    }
    return d;
  };
  for (const from of [90, 100, 120, SPECS.pickup.maxKmh]) {
    const cold = shiftHeat(from, 0), hot = shiftHeat(from, 2.2);
    const fadedFloor = strongBrakeFloorM(
      from, VILLAGE_CURVE_LIMIT_KMH, 1, lead);
    console.log(`faded floor ${from}->66 coldShift=${cold.toFixed(1)}m`
      + ` hotShift=${hot.toFixed(1)}m fadedFloor=${fadedFloor.toFixed(1)}m`);
    assert.ok(hot > cold, `fade really bites from ${from}`);
    assert.ok(hot > fadedFloor,
      `hot Shift beats no faded floor from ${from}`);
  }
  // Decisive band at 120: apex distance between cold and faded
  // floors. Cold line says hold-to-66; faded line must say
  // nahi hoga and name the hot brakes.
  const b = new BrakeTeach();
  const fadedCtx = { speedKmh: 120, braking: true,
    strongBraking: true, brakeFade01: 1, brakeMaxFade: maxFade };
  let band: any = null;
  for (let t = 0; t < 1.5 && !band; t += 0.002) {
    const p = pose(t, fadedCtx), w = curveWarning(p);
    if (w?.stage === 'late'
        && w.distM + 16 >= strongBrakeFloorM(120, w.targetKmh)
        && w.distM + 16 < strongBrakeFloorM(120, w.targetKmh, 1, lead))
      band = p;
  }
  assert.ok(band, 'fade-decisive band pose exists at 120');
  console.log('fade-decisive line:', b.line(band),
    `distM=${curveWarning(band)!.distM}`);
  assert.match(b.line(band)!,
    /66 km\/h ab nahi hoga — brake garam hai, Shift zor brake dabaye rakho, mod chauda lo/);
  const coldLine = b.line({ ...band, brakeFade01: 0 })!;
  console.log('same pose cold line:', coldLine);
  assert.match(coldLine, /Shift zor brake dabaye rakho, 66 km\/h tak/);
  assert.ok(!/nahi hoga/.test(coldLine),
    'cold entry at same pose is still makeable');
  // Doomed even cold: fade must not take the blame.
  const doomedHot = b.line(pose(1.1, fadedCtx))!;
  console.log('doomed-anyway faded line:', doomedHot);
  assert.match(doomedHot, /66 km\/h ab nahi hoga — Shift zor brake/);
  assert.ok(!/garam/.test(doomedHot),
    'no fade blame when entry was doomed cold too');
}
console.log('brakeTeach: all checks passed');
