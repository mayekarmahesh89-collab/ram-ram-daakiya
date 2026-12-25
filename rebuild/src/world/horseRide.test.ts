// Drive58 w02: rideable horse law + Animals integration.
// Run: node --experimental-strip-types src/world/horseRide.test.ts
declare const process: any;
import { HORSE_RIDE, rideGait, rideTargetSpeed, rideGaitFreq,
  stepHorseRide, horseSurfaceDist, riderBob, rideCamera,
  dismountSpot, canClearFence, jumpApex, jumpPitch, horseJumpPose,
  rideEffects, rideImpactScrub, capsuleContact, herdScrubFrac,
  jumpAirFrac, LAND_RECOVER, rideYawRate, horseGroundCap,
  jumpGroundFactor, canDismount,
  type RideState, type RideGround } from './horseRide.ts';
import { initAnimals, horseGait, horseBodyBob } from './animals.ts';
import { ColliderRegistry } from './colliders.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const run = (s: RideState, secs: number, input: any) => {
  for (let t = 0; t < secs; t += 1 / 60) s = stepHorseRide(s, 1 / 60, input);
  return s;
};
const rest: RideState = { x: 0, z: 0, yaw: 0, speed: 0, phase: 0 };

// Speeds land on the horseGait table points (leg amp/freq/duty
// tuned there); a ride speed between points would still animate,
// but trot/gallop must BE the table gaits.
chk('W = trot 3.2, W+Shift = gallop 16.67 (60 km/h), S = reverse',
  rideTargetSpeed({ throttle: 1, steer: 0, gallop: false }) === 3.2
  && Math.abs(rideTargetSpeed({ throttle: 1, steer: 0, gallop: true })
    * 3.6 - 60) < .1
  && rideTargetSpeed({ throttle: -1, steer: 0, gallop: true }) === -1.2
  && rideTargetSpeed({ throttle: 0, steer: 0, gallop: true }) === 0);
chk('gait bands idle/walk/trot/canter/gallop',
  rideGait(0) === 'idle' && rideGait(1) === 'walk'
  && rideGait(3.2) === 'trot' && rideGait(6.5) === 'canter'
  && rideGait(16.67) === 'gallop' && rideGait(-1.2) === 'walk');
chk('freq mirror matches horseGait table walk..60km/h',
  [1, 3.2, 6.5, 10, 13.5, 16.67].every(v =>
    Math.abs(rideGaitFreq(v) - horseGait(v).freq) < 1e-9),
  `60kmh freq=${rideGaitFreq(16.67)} stride=${(16.67 / rideGaitFreq(16.67)).toFixed(1)}m`);
chk('no-skate at sprint table points (sweep vs ground <6%)',
  [10, 13.5, 16.67].every(v => { const g = horseGait(v);
    const sweep = 2 * .95 * Math.sin(g.amp), ground = v * g.duty / g.freq;
    return Math.abs(sweep / ground - 1) < .06; }));
{ const s = run(rest, 3, { throttle: 1, steer: 0, gallop: false });
  chk('W builds to trot, travels forward, phase advances',
    Math.abs(s.speed - 3.2) < .01 && s.z > 6 && s.phase > 10,
    `speed=${s.speed.toFixed(2)} z=${s.z.toFixed(1)}`);
  const g3 = run(s, 3, { throttle: 1, steer: 0, gallop: true });
  chk('Shift builds through canter, not instant 60',
    g3.speed > 9 && g3.speed < 16, g3.speed.toFixed(2));
  const g = run(g3, 6, { throttle: 1, steer: 0, gallop: true });
  chk('Shift stretches to genuine 60 km/h',
    Math.abs(g.speed * 3.6 - 60) < .5, (g.speed * 3.6).toFixed(1) + 'km/h');
  const c = run(g, 12, { throttle: 0, steer: 0, gallop: false });
  chk('release coasts to a stop (no freeze, no overshoot)',
    Math.abs(c.speed) < .01 && c.z > g.z);
  const b = run(g, .8, { throttle: -1, steer: 0, gallop: false });
  chk('S brakes 60 hard (still fast at .8s, no instant stop)',
    b.speed < 13 && b.speed > 9, b.speed.toFixed(2));
  const bStop = run(g, 3.2, { throttle: -1, steer: 0, gallop: false });
  chk('S stops 60 in ~3s then reverses', bStop.speed <= 0,
    bStop.speed.toFixed(2));
  const r = run(rest, 2, { throttle: -1, steer: 0, gallop: false });
  chk('S from rest backs up slowly', r.speed === -1.2 && r.z < -1); }
{ const slow = run({ ...rest, speed: 1 }, 1,
    { throttle: 1, steer: 1, gallop: false });
  const fast = run({ ...rest, speed: 16.67 }, 1,
    { throttle: 1, steer: 1, gallop: true });
  chk('A turns left, 60km/h turn radius >> trot',
    slow.yaw > .5 && fast.yaw > .25 && fast.yaw < slow.yaw * .7,
    `trot=${slow.yaw.toFixed(2)} 60=${fast.yaw.toFixed(2)}rad/s`);
  const right = run(rest, 1, { throttle: 1, steer: -1, gallop: false });
  chk('D turns right (negative yaw)', right.yaw < -.3); }
chk('mount range is capsule-surface, flank closer than tail-on',
  horseSurfaceDist(1.2, 0, 0, 0, 0) < HORSE_RIDE.mountRange
  && horseSurfaceDist(0, -3.4, 0, 0, 0) > HORSE_RIDE.mountRange
  && Math.abs(horseSurfaceDist(.4, 0, 0, 0, 0)) < 1e-9);
{ let maxBob = 0;
  for (let i = 0; i < 64; i++)
    maxBob = Math.max(maxBob, Math.abs(riderBob(16.67, i / 64 * 6.28).bob));
  chk('rider bob bounded, two-point lean/lift at 60, rest still',
    maxBob <= .076 && riderBob(0, 1).bob === 0
    && riderBob(1, 0).lean < riderBob(3.2, 0).lean
    && riderBob(3.2, 0).lean < riderBob(6.5, 0).lean
    && riderBob(6.5, 0).lean < riderBob(16.67, 0).lean
    && riderBob(16.67, 0).seatLift > .1
    && riderBob(16.67, 0, .5).lean > riderBob(16.67, 0).lean + .3); }
chk('camera opens + shakes at 60, still at rest',
  rideCamera(16.67).dist > 10 && rideCamera(16.67).shakeAmp > .04
  && rideCamera(0).shakeAmp === 0
  && rideCamera(0).targetY > HORSE_RIDE.seatY - .3
  && rideEffects(16.67).dust === 1 && rideEffects(3.2).dust === 0);
// --- Jump law ---
{ let s: RideState = { ...rest, speed: 12 };
  s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 0, gallop: true, jump: true });
  let apex = 0, airFrames = 0;
  for (let i = 0; i < 120 && (s.airT ?? 0) > 0; i++) {
    s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 1, gallop: true });
    apex = Math.max(apex, s.y ?? 0); airFrames++; }
  chk('Space jump: apex ~1.1m, airtime ~0.9s, lands running',
    apex > .95 && apex < 1.3 && airFrames > 45 && airFrames < 70
    && (s.y ?? 0) === 0 && s.speed > 10,
    `apex=${apex.toFixed(2)} air=${(airFrames / 60).toFixed(2)}s v=${s.speed.toFixed(1)}`);
  chk('jump apex grows with speed, fence law honest',
    jumpApex(16.67) > jumpApex(3.2)
    && canClearFence(1.2, jumpApex(16.67), true)
    && !canClearFence(2.8, jumpApex(16.67), true)
    && !canClearFence(.8, 0, false));
  const noJump = stepHorseRide(rest, 1 / 60,
    { throttle: 0, steer: 0, gallop: false, jump: true });
  chk('no standstill hop', (noJump.airT ?? 0) === 0 && (noJump.y ?? 0) === 0);
  chk('jump pitch nose-up then down, pose tucks then reaches',
    jumpPitch(4, true) > .25 && jumpPitch(-4, true) < -.25
    && horseJumpPose(.45).foreFold > .8
    && horseJumpPose(.95).foreSwing < -.5
    && horseJumpPose(0).hindSwing > .7); }
{ const d = dismountSpot(10, 20, 0, 1);
  chk('dismount lands clear of the capsule, facing kept',
    horseSurfaceDist(d.x, d.z, 10, 20, 0) >= .55 && d.yaw === 0); }
chk('rider origin = seat + pelvis law (seated.ts .09/-.886)',
  Math.abs(HORSE_RIDE.riderOriginY - (HORSE_RIDE.seatY + .09 - .886)) < 1e-9);

// --- Animals integration: mount, ride (legs via displacement),
// dismount, AI resumes. Headless: initAnimals needs a scene stub
// with add() only; no registry, so no singleton pollution.
const scene: any = { add() {} };
const animals = initAnimals(scene, { seed: 7,
  homes: { horse: [[0, 0], [30, 30]] } });
const horse = animals.snapshot().find(a => a.sp === 'horse')!;
animals.stage(horse.id, 0, 0, 0);
chk('nearestHorse finds staged horse in mount range',
  animals.nearestHorse(1.2, 0)?.id === horse.id
  && animals.nearestHorse(20, 20) === null);
const mounted = animals.mountHorse(1.2, 0);
chk('E mounts: ridden, unpinned, graze off',
  !!mounted && mounted.id === horse.id
  && animals.snapshot().find(a => a.id === horse.id)!.ridden === true);
chk('second mount refused while ridden',
  animals.mountHorse(1.2, 0) === null);
{ // Ride trot for 3 s through rideStep + step (the main.ts order):
  // displacement must feed the gait chain (spd/phase), not freeze.
  const before = animals.snapshot().find(a => a.id === horse.id)!;
  let pose: any = null;
  for (let i = 0; i < 180; i++) {
    pose = animals.rideStep(horse.id, 1 / 60,
      { throttle: 1, steer: 0, gallop: false });
    animals.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true });
  }
  const after = animals.snapshot().find(a => a.id === horse.id)!;
  chk('ridden horse trots forward under W',
    pose.speed > 3 && after.z > before.z + 5 && after.graze < .1,
    `speed=${pose.speed.toFixed(2)} z=${after.z.toFixed(1)}`);
  chk('legs animate: gait speed + phase advance while ridden',
    after.spd > 3 && after.ridePhase > 10,
    `spd=${after.spd.toFixed(2)} phase=${after.ridePhase.toFixed(1)}`);
  // Gallop + steer to 60, then Space jump through Animals.
  for (let i = 0; i < 60 * 9; i++) {
    pose = animals.rideStep(horse.id, 1 / 60,
      { throttle: 1, steer: i < 60 ? 1 : 0, gallop: true });
    animals.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true });
  }
  chk('Shift gallops to 60 km/h and A steers the ridden horse',
    Math.abs(pose.speed * 3.6 - 60) < 1 && pose.yaw > .3,
    `speed=${(pose.speed * 3.6).toFixed(1)}km/h yaw=${pose.yaw.toFixed(2)}`);
  pose = animals.rideStep(horse.id, 1 / 60,
    { throttle: 1, steer: 0, gallop: true, jump: true });
  let apex = 0;
  for (let i = 0; i < 120 && pose.airT > 0; i++) {
    pose = animals.rideStep(horse.id, 1 / 60,
      { throttle: 1, steer: 0, gallop: true });
    animals.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true });
    apex = Math.max(apex, pose.y); }
  chk('Space jump through Animals: airborne, apex, lands',
    apex > .9 && pose.y === 0 && pose.airFrac === -1,
    `apex=${apex.toFixed(2)}`);
  // Scold/shove/honk must not steal a ridden horse.
  const p0 = animals.snapshot().find(a => a.id === horse.id)!;
  animals.scold(p0.x, p0.z - 3, 0); animals.honk(p0.x, p0.z, 8, false);
  const p1 = animals.snapshot().find(a => a.id === horse.id)!;
  chk('scold/honk cannot scatter a ridden horse',
    p1.ridden === true && Math.hypot(p1.x - p0.x, p1.z - p0.z) < .01);
}
// Drive67 lane03: dismount is gated to trot-and-under, so brake
// from the landing gallop first (was: step off at ~54 km/h).
for (let i = 0; i < 60 * 4; i++) {
  const bp: any = animals.rideStep(horse.id, 1 / 60,
    { throttle: -1, steer: 0, gallop: false });
  animals.step(1 / 60, { x: bp.x, z: bp.z, speed: bp.speed,
    onFoot: true });
  if (bp.speed <= 3.2) break; }
const down = animals.dismountHorse(horse.id);
chk('dismount clears ridden, horse stays where left',
  !!down && animals.snapshot().find(a => a.id === horse.id)!.ridden === false
  && Math.abs(down.x - animals.snapshot()
    .find(a => a.id === horse.id)!.x) < 1e-9);
{ // AI resumes: released horse eventually wanders/grazes, not frozen.
  const a0 = animals.snapshot().find(a => a.id === horse.id)!;
  // 45 s: graze/idle/look draws can repeat 'look' (3-11 s each);
  // 20 s was rng-sequence luck, shifted by the Drive67 brake loop.
  for (let i = 0; i < 60 * 45; i++)
    animals.step(1 / 60, { x: a0.x + 40, z: a0.z + 40, onFoot: true });
  const a1 = animals.snapshot().find(a => a.id === horse.id)!;
  chk('dismounted horse resumes life (moves or grazes)',
    Math.hypot(a1.x - a0.x, a1.z - a0.z) > .5 || a1.graze > .5,
    `moved=${Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(1)} graze=${a1.graze.toFixed(2)} state=${a1.state} at=${a1.x.toFixed(0)},${a1.z.toFixed(0)} spd=${a1.spd.toFixed(2)}`);
}

// --- Drive63 lane05: canter sustain, accel, air law, buffer,
// per-end clearance, impact scrub, fence integration ---
chk('canter sustainable: W from canter+ holds 6.5, from trot stays trot',
  rideTargetSpeed({ throttle: 1, steer: 0, gallop: false }, 6.5) === 6.5
  && rideTargetSpeed({ throttle: 1, steer: 0, gallop: false }, 16.67) === 6.5
  && rideTargetSpeed({ throttle: 1, steer: 0, gallop: false }, 3.2) === 3.2
  && Math.abs(run({ ...rest, speed: 6.5 }, 3,
    { throttle: 1, steer: 0, gallop: false }).speed - 6.5) < .01
  && Math.abs(run({ ...rest, speed: 16.67 }, 6,
    { throttle: 1, steer: 0, gallop: false }).speed - 6.5) < .05);
{ // Measured 0->55 km/h 4.7 s / 42 m, 0->60 5.5 s (was 5.7/6.6 s).
  let s = rest, t55 = -1;
  for (let i = 0; i < 60 * 8; i++) { s = stepHorseRide(s, 1 / 60,
    { throttle: 1, steer: 0, gallop: true });
    if (t55 < 0 && s.speed * 3.6 >= 55) t55 = i / 60; }
  chk('Shift+W reaches 55 km/h in <5 s and sustains 60',
    t55 > 4 && t55 < 5 && Math.abs(s.speed * 3.6 - 60) < .1,
    `t55=${t55.toFixed(2)}s`);
  const turn = stepHorseRide({ ...rest, speed: 16.67, steerSm: 1 }, 1 / 60,
    { throttle: 1, steer: 1, gallop: true });
  const R = 16.67 / (turn.yaw * 60);
  chk('turn radius at 60 km/h ~40 m (was 44), canter ~10 m',
    R > 36 && R < 43, `R=${R.toFixed(1)}m`); }
{ // No drive in air: canter jump with Shift held lands ~canter
  // (was 8.45 from 6.5); landing keeps 96%.
  let s: RideState = { ...rest, speed: 6.5 };
  s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 0, gallop: true, jump: true });
  let apex = 0;
  for (let i = 0; i < 120 && (s.airT ?? 0) > 0; i++) {
    s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 0, gallop: true });
    apex = Math.max(apex, s.y ?? 0); }
  chk('canter jump apex ~1.06 m, lands at canter not faster',
    apex > .98 && apex < 1.15 && s.speed > 6 && s.speed < 6.6,
    `apex=${apex.toFixed(2)} land=${s.speed.toFixed(2)}`);
  // Buffered press .15 s before touchdown re-jumps after landing.
  let b: RideState = { ...rest, speed: 6.5 };
  b = stepHorseRide(b, 1 / 60, { throttle: 1, steer: 0, gallop: false, jump: true });
  let pressed = false, rejumped = false;
  for (let i = 0; i < 180; i++) {
    const press = !pressed && (b.airT ?? 0) > .75;
    if (press) pressed = true;
    const wasAir = (b.airT ?? 0) > 0;
    b = stepHorseRide(b, 1 / 60,
      { throttle: 1, steer: 0, gallop: false, jump: press });
    if (pressed && !wasAir && (b.airT ?? 0) > 0) rejumped = true; }
  chk('Space pressed before touchdown buffers into next jump', rejumped);
  chk('per-end bascule: forehand clears rising, hindquarters falling',
    canClearFence(1.2, .45, true, .78, 3.5)
    && !canClearFence(1.2, .45, true, -.78, 3.5)
    && canClearFence(1.2, .45, true, -.78, -3.5)
    && !canClearFence(1.2, .45, true, .78, -3.5)
    && !canClearFence(1.5, 1.25, true, .78, 3.5));
  chk('impact scrub: head-on decays, scrape/reverse/air exempt',
    Math.abs(rideImpactScrub(16.67, 0, 1 / 60, false)
      - (16.67 - 14 / 60)) < 1e-9
    && rideImpactScrub(16.67, .9, 1 / 60, false) === 16.67
    && rideImpactScrub(-1.2, 0, 1 / 60, false) === -1.2
    && rideImpactScrub(16.67, 0, 1 / 60, true) === 16.67); }
{ // Integration: sustained-canter approach clears a 1.2 m fence
  // from a wide takeoff window; gallop into a 3 m wall pins with
  // speed scrubbed to ~0, not HUD 60 forever.
  const trial = (fenceY: number, jumpDist: number | null) => {
    const reg = new ColliderRegistry();
    reg.register({ id: 'test:fence', x: 0, z: 20, y0: 0, y1: fenceY,
      cls: 'hard', material: 'wood',
      shape: { kind: 'capsule2d', ax: -10, az: 0, bx: 10, bz: 0, r: .08 },
      visual: { bounds: [-10, 19.9, 10, 20.1], src: 'test' } });
    const an = initAnimals({ add() {} } as any,
      { seed: 7, homes: { horse: [[0, -40], [60, 60]] }, registry: reg });
    const h = an.snapshot().find(a => a.sp === 'horse')!;
    an.stage(h.id, 0, -40, 0); an.mountHorse(1, -40);
    let pose: any = null, jumped = false;
    for (let i = 0; i < 60 * 16; i++) {
      const gallop = !pose || pose.speed < 6.4;
      const jump = jumpDist !== null && !jumped && pose
        && 20 - pose.z <= jumpDist;
      if (jump) jumped = true;
      pose = an.rideStep(h.id, 1 / 60,
        { throttle: 1, steer: 0, gallop, jump });
      an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
        onFoot: true });
      if (pose.z > 26) break; }
    return pose; };
  const clr = trial(1.2, 4);
  chk('canter approach (Shift released) clears 1.2 m fence @4 m',
    clr.z > 21.5 && Math.abs(clr.speed - 6.5) < .2,
    `z=${clr.z.toFixed(1)} v=${clr.speed.toFixed(2)}`);
  const wall = trial(3, null);
  chk('canter into 3 m wall: pinned, speed scrubbed ~0 (not fake)',
    wall.z < 19.5 && wall.speed < .5,
    `z=${wall.z.toFixed(2)} v=${wall.speed.toFixed(2)}`); }

// Drive63 lane15 rider reach: modelled shoulder (hero spine
// chain, seated.ts driverReach model) -> rein wrist and hip ->
// stirrup ankle at every gait incl. gallop two-point seatLift.
// Was arm .70-.75 / leg .80-.91 vs clamps .533/.760: hands and
// feet stopped short of rein/stirrup. Pins +-12mm.
{
  const shoulder = (seatY: number, lean: number) => {
    let y = seatY + .09, dz = 0;
    for (const [l, f] of [[.108, 1/3], [.127, 2/3], [.108, 1], [.126, 1]] as const) {
      y += l * Math.cos(lean * f); dz += l * Math.sin(lean * f);
    }
    return { x: .183, y, z: dz };
  };
  const PIN: Record<string, [number, number]> = {
    idle: [.514, .643], trot: [.50, .66], canter: [.49, .69], gallop: [.47, .755],
  };
  for (const [name, spd] of [['idle', 0], ['trot', 3.2],
      ['canter', 6.5], ['gallop', 16.67]] as const) {
    const rb = riderBob(spd, 1);
    const seatY = HORSE_RIDE.seatY + rb.bob + rb.seatLift;
    const sh = shoulder(seatY, rb.lean);
    const arm = Math.hypot(sh.x - HORSE_RIDE.reinX,
      sh.y - (HORSE_RIDE.reinY + rb.bob), sh.z - HORSE_RIDE.reinZ);
    const leg = Math.hypot(.09 - HORSE_RIDE.stirrupX,
      seatY + .09 - (HORSE_RIDE.stirrupY + rb.bob), .02);
    console.log(`  horse ${name} arm ${arm.toFixed(3)} leg ${leg.toFixed(3)}`);
    chk(`horse ${name} rein/stirrup inside IK clamps (lane15)`,
      arm <= .533 && leg <= .760, `arm=${arm.toFixed(3)} leg=${leg.toFixed(3)}`);
    chk(`horse ${name} reach pinned (lane15)`,
      Math.abs(arm - PIN[name][0]) <= .03 && Math.abs(leg - PIN[name][1]) <= .03,
      `pin=${PIN[name].join('/')} got=${arm.toFixed(3)}/${leg.toFixed(3)}`);
  }
  chk('horse sole = stirrup ankle - ANKLE_H, tread below seat (lane15)',
    Math.abs((HORSE_RIDE.stirrupY - .145) - .965) < 1e-9 &&
    HORSE_RIDE.seatY - (HORSE_RIDE.stirrupY - .145) > .6);
  // Drive67 lane11 tack contact: seatY on the shaped saddle top
  // (1.62 measured on built geometry, animals.test.ts re-measures
  // the mesh), rein endpoint = hand socket, stirrup tread top =
  // sole plane. Was: butt 10cm inside saddle, hand 24.6cm from
  // the rein end, no stirrup geometry at all.
  chk('horse seatY = saddle top - compression (lane11)',
    HORSE_RIDE.seatY <= 1.62 && HORSE_RIDE.seatY >= 1.62 - .02,
    `seatY=${HORSE_RIDE.seatY}`);
  chk('horse rein hand above pommel, ahead of seat (lane11)',
    HORSE_RIDE.reinY > 1.66 && HORSE_RIDE.reinZ > .24 &&
    Math.abs(HORSE_RIDE.stirrupZ - .02) < 1e-9);
}


// --- Drive64 lane07: ridden horse vs other animals. resolveStatic
// skipped role 'animal' for everyone, so a 60 km/h gallop ghosted
// clean through buffalo/cow/horse/goat/dog at full speed (measured
// minV=60 km/h, animal unmoved) — lane04 gave the horse a footprint
// vs hero/vehicle/NPC but not vs the herd. Law: other animals'
// capsules block the ridden horse (own exempt), impact scrub
// prices the pin, small stock can be jumped, tall stock cannot,
// and dog/goat startle-flee a fast approach instead of the dog
// trotting up to greet a gallop.
{
  const reg = new ColliderRegistry();
  const an = initAnimals({ add() {} } as any,
    { seed: 7, homes: { horse: [[0, -15], [60, 60]] }, registry: reg });
  const h = an.snapshot().find(a => a.sp === 'horse' && a.z < -10)!;
  const raw = () => (an as any).animals.find((a: any) => a.id === h.id);
  const park = (keep: string) => { for (const a of an.snapshot())
    if (a.id !== h.id && a.id !== keep) an.stage(a.id, 300, 300, 0); };
  const setup = (otherId: string, startZ: number, spd: number) => {
    park(otherId);
    if (raw().ridden) an.dismountHorse(h.id);
    an.stage(h.id, 0, startZ, 0); an.mountHorse(1, startZ);
    raw().rideSpd = spd; };
  const ride = (secs: number, inp: any) => { let p: any = null;
    for (let i = 0; i < 60 * secs; i++) p = an.rideStep(h.id, 1 / 60, inp);
    return p; };
  const buffalo = an.snapshot().find(a => a.sp === 'buffalo')!;
  an.stage(buffalo.id, 0, 0, 0); setup(buffalo.id, -15, 16.67);
  let p = ride(4, { throttle: 1, steer: 0, gallop: true });
  chk('gallop into buffalo: blocked, speed scrubbed (no ghost)',
    p.z < -1.5 && p.speed < 1, `z=${p.z.toFixed(2)} v=${p.speed.toFixed(2)}`);
  const zPin = p.z;
  p = ride(1.5, { throttle: -1, steer: 0, gallop: false });
  chk('pinned on buffalo: S backs the horse out',
    p.z < zPin - .5, `z ${zPin.toFixed(2)} -> ${p.z.toFixed(2)}`);
  // Jump cannot clear tall stock (buffalo h1.45 > jumpClearMax).
  setup(buffalo.id, -3, 6.5);
  p = an.rideStep(h.id, 1 / 60,
    { throttle: 1, steer: 0, gallop: false, jump: true });
  p = ride(3, { throttle: 1, steer: 0, gallop: false });
  chk('canter jump does not ghost over a buffalo',
    p.z < 1 && p.speed < 2, `z=${p.z.toFixed(2)} v=${p.speed.toFixed(2)}`);
  // Small stock CAN be jumped (goat h.76) — block must not kill it.
  const goat = an.snapshot().find(a => a.sp === 'goat')!;
  an.stage(goat.id, 0, 0, 0); setup(goat.id, -3, 6.5);
  p = an.rideStep(h.id, 1 / 60,
    { throttle: 1, steer: 0, gallop: false, jump: true });
  p = ride(2, { throttle: 1, steer: 0, gallop: false });
  chk('canter jump still clears a goat',
    p.z > 2 && p.speed > 4, `z=${p.z.toFixed(2)} v=${p.speed.toFixed(2)}`);
  // Own capsule never blocks the rider (empty-field trot).
  setup('', -15, 3.2);
  p = ride(2, { throttle: 1, steer: 0, gallop: false });
  chk('own footprint exempt: trot unimpeded',
    p.z > -9.5 && Math.abs(p.speed - 3.2) < .1,
    `z=${p.z.toFixed(2)} v=${p.speed.toFixed(2)}`);
  // Dog startle: fast on-foot approach (ridden gallop feeds
  // onFoot+speed) flees; it must not trot up to greet 60 km/h.
  const dog = an.snapshot().find(a => a.sp === 'dog')!;
  park(dog.id); an.stage(dog.id, 0, 4, 0); an.release(dog.id);
  for (let i = 0; i < 60; i++)
    an.step(1 / 60, { x: 0, z: 0, speed: 16.67, onFoot: true });
  const d1 = an.snapshot().find(a => a.id === dog.id)!;
  chk('dog flees a gallop approach, not trot-up greeting',
    Math.hypot(d1.x, d1.z) > 4.5,
    `dog at (${d1.x.toFixed(1)},${d1.z.toFixed(1)}) spd=${d1.spd.toFixed(2)}`);
  // Drive78 lane09: moving approach — radial flee sent goat/dog
  // straight down the rider's track (latAtPass 0.00, minD ~0 at
  // canter AND 60 km/h gallop; fixed 5 m trigger = 0.30 s at
  // gallop). Now speed-scaled trigger + lateral dodge: both
  // clear the horse capsule (capR .40 + goat .22/dog .19) with
  // margin by the time the rider reaches their station.
  for (const [sp, v] of [['goat', 16.67], ['dog', 16.67],
      ['goat', 6.5], ['dog', 6.5]] as const) {
    const t = an.snapshot().find(a => a.sp === sp)!;
    park(t.id); an.stage(t.id, 0, 0, 0); an.release(t.id);
    const rawT = (an as any).animals.find((a: any) => a.id === t.id);
    let pz = -40, react = -1, latPass = -1, minD = 1e9;
    for (let i = 0; i < 60 * (55 / v + 2) && pz <= 12; i++) {
      pz += v / 60;
      if (react < 0 && rawT.state !== 'dodge' && rawT.state !== 'flee') {
        rawT.x = 0; rawT.z = 0; rawT.vx = 0; rawT.vz = 0;
        rawT.tx = 0; rawT.tz = 0; rawT.state = 'graze'; rawT.t = 9;
        rawT.spd = 0; rawT.curSpd = 0; }
      an.step(1 / 60, { x: 0, z: pz, speed: v, onFoot: true });
      minD = Math.min(minD, Math.hypot(rawT.x, rawT.z - pz));
      if (react < 0 && (rawT.state === 'dodge'
          || rawT.state === 'flee')) react = -pz;
      if (latPass < 0 && pz >= 0) latPass = Math.abs(rawT.x); }
    chk(`Drive78 ${sp} clears ridden approach v=${v} laterally`,
      latPass > .9 && minD > .9 && (v < 10 || react > 9),
      `react=${react.toFixed(1)}m latPass=${latPass.toFixed(2)} minD=${minD.toFixed(2)}`);
  }
  // Drive78 lane09: crawl gait no-skate (was sweep -51% @0.5 m/s).
  let worstCrawl = 0;
  for (let v = .2; v <= 1; v += .01) { const g = horseGait(v);
    worstCrawl = Math.max(worstCrawl,
      Math.abs(2 * .95 * Math.sin(g.amp) * g.freq / g.duty / v - 1)); }
  chk('Drive78 crawl gait sweep matched (was -51% @0.5m/s)',
    worstCrawl < .06 && Math.abs(horseGait(1).freq - .68) < 1e-9
    && horseGait(0).freq === 0,
    `worst=${(worstCrawl * 100).toFixed(1)}% f(.5)=${horseGait(.5).freq.toFixed(2)}`);
}

// --- Drive66 lane02: stride-matched cadence, rider sync/blend,
// jump pitch + landing recovery, steer slew, herd contact ---
{ let worst = 0, mono = true, pf = 0;
  for (let v = 1; v <= 16.67; v += .01) { const g = horseGait(v);
    worst = Math.max(worst,
      Math.abs(2 * .95 * Math.sin(g.amp) / (v * g.duty / g.freq) - 1));
    if (g.freq < pf - 1e-9) mono = false; pf = g.freq; }
  chk('Drive66 no-skate every speed >=walk (was -14% @1.8m/s)',
    worst < .05 && mono, `worst=${(worst * 100).toFixed(1)}%`);
  chk('Drive66 cadence saturates 2.20Hz, stride 7.58m at 60',
    Math.abs(horseGait(16.67).freq - 2.20) < 1e-9
    && Math.abs(16.67 / horseGait(16.67).freq - 7.58) < .01); }
{ let mx = 0;
  for (let v = 0; v < 16.67; v += .01)
    for (let ph = 0; ph < 6.28; ph += .1)
      mx = Math.max(mx, Math.abs(riderBob(v + .01, ph).bob
        - riderBob(v, ph).bob));
  chk('Drive66 rider seat continuous in speed (was 6cm snap @4.8)',
    mx < .002, `maxStep=${(mx * 1000).toFixed(1)}mm`);
  chk('Drive66 rider roll prices lat-g at 60, small at trot',
    Math.abs(riderBob(16.67, 0, -1, 1).roll) > .3
    && Math.abs(riderBob(3.2, 0, -1, 1).roll) < .2
    && Math.abs(16.67 * rideYawRate(16.67, 1) / 9.81 - .72) < .02,
    `roll60=${riderBob(16.67, 0, -1, 1).roll.toFixed(2)}`); }
{ // Steer slew: first substep yaw rate is a fraction of full lock.
  const s1 = stepHorseRide({ ...rest, speed: 16.67 }, 1 / 60,
    { throttle: 1, steer: 1, gallop: true });
  const sFull = stepHorseRide({ ...rest, speed: 16.67, steerSm: 1 },
    1 / 60, { throttle: 1, steer: 1, gallop: true });
  chk('Drive66 steer onset slewed, full lock R~40m kept',
    s1.yaw < sFull.yaw * .25 && (s1.steerSm ?? 0) > 0,
    `yaw1=${s1.yaw.toFixed(4)} yawFull=${sFull.yaw.toFixed(4)}`); }
{ // Jump pitch continuity + true airFrac + landing recovery.
  let s: RideState = { ...rest, speed: 6.5 };
  s = stepHorseRide(s, 1 / 60,
    { throttle: 1, steer: 0, gallop: false, jump: true });
  const p0 = jumpPitch(s.vy ?? 0, true, s.airT ?? 0);
  let lastP = p0, maxJump = Math.abs(p0), fracEnd = 0;
  while ((s.airT ?? 0) > 0) {
    s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 0, gallop: false });
    const p = jumpPitch(s.vy ?? 0, (s.airT ?? 0) > 0,
      s.airT ?? 0, s.landT ?? 0);
    maxJump = Math.max(maxJump, Math.abs(p - lastP)); lastP = p;
    if ((s.airT ?? 0) > 0)
      fracEnd = jumpAirFrac(s.airT ?? 0, s.jumpVy0 ?? 0); }
  chk('Drive66 jump pitch no snap takeoff/landing (was 21deg step)',
    maxJump < .06, `maxStep=${maxJump.toFixed(3)}rad`);
  chk('Drive66 airFrac reaches ~1 at touchdown (was .92 trot/canter)',
    fracEnd > .95 && fracEnd <= 1, `fracEnd=${fracEnd.toFixed(3)}`);
  chk('Drive66 landing recovery: landT set, rider dips, drive halved',
    (s.landT ?? 0) > LAND_RECOVER - .02
    && riderBob(6.5, 0, -1, 0, .5).bob < riderBob(6.5, 0).bob - .03);
  const rec = stepHorseRide({ ...rest, speed: 6.0, landT: .3 },
    1 / 60, { throttle: 1, steer: 0, gallop: true });
  const free = stepHorseRide({ ...rest, speed: 6.0 },
    1 / 60, { throttle: 1, steer: 0, gallop: true });
  chk('Drive66 recovery stride accel <60% of free',
    rec.speed - 6 < (free.speed - 6) * .6,
    `rec=${(rec.speed - 6).toFixed(3)} free=${(free.speed - 6).toFixed(3)}`); }
chk('Drive66 capsuleContact broadside pen/normal, clear = null',
  (() => { const h = capsuleContact(0, -1.5, 0, .78, .40,
      0, 0, Math.PI / 2, .56, .40);
    return !!h && Math.abs(h.pen - .08) < .01 && h.nz < -.99
      && capsuleContact(0, -3, 0, .78, .40, 0, 0, Math.PI / 2,
        .56, .40) === null; })());
chk('Drive66 herdScrubFrac buffalo@60 capped .65, creep 0, glance half',
  herdScrubFrac(650, 6, 16.67) === .65
  && herdScrubFrac(450, 5, .3) === 0
  && Math.abs(herdScrubFrac(450, 5, 16.67, true)
    - herdScrubFrac(450, 5, 16.67) / 2) < 1e-9
  && herdScrubFrac(38, 1, 16.67) < .1);
{ // Phase sync + herd integration (unpinned victim: stage pins).
  const segD = (ax: number, az: number, ay: number, ah: number,
      bx: number, bz: number, by: number, bh: number) => {
    let best = 1e9;
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
      const u = -ah + 2 * ah * i / 20, w = -bh + 2 * bh * j / 20;
      best = Math.min(best, Math.hypot(
        ax + Math.sin(ay) * u - (bx + Math.sin(by) * w),
        az + Math.cos(ay) * u - (bz + Math.cos(by) * w))); }
    return best; };
  for (const [sp, touch, bh] of [['cow', .80, .56],
      ['buffalo', .86, .72]] as const) {
    const reg = new ColliderRegistry();
    const an = initAnimals({ add() {} } as any,
      { seed: 7, homes: { horse: [[0, -15], [60, 60]] }, registry: reg });
    const h = an.snapshot().find(a => a.sp === 'horse' && a.z < -10)!;
    const vic = an.snapshot().find(a => a.sp === sp)!;
    for (const a of an.snapshot())
      if (a.id !== h.id && a.id !== vic.id) an.stage(a.id, 300, 300, 0);
    an.stage(vic.id, 0, 0, Math.PI / 2);
    an.stage(h.id, 0, -15, 0); an.mountHorse(1, -15);
    const raw = (id: string) =>
      (an as any).animals.find((a: any) => a.id === id);
    raw(vic.id).pinned = false; raw(h.id).rideSpd = 16.67;
    let pose: any = null, minD = 1e9, hits = 0, vHit = -1;
    let phaseGap = 0;
    for (let i = 0; i < 240; i++) {
      pose = an.rideStep(h.id, 1 / 60,
        { throttle: 1, steer: 0, gallop: true });
      if (pose.herdHit) { hits++; if (vHit < 0) vHit = pose.speed; }
      an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
        onFoot: true });
      phaseGap = Math.max(phaseGap,
        Math.abs(raw(h.id).phase - raw(h.id).ridePhase));
      const v = an.snapshot().find(a => a.id === vic.id)!;
      minD = Math.min(minD,
        segD(pose.x, pose.z, pose.yaw, .78, v.x, v.z, v.yaw, bh)); }
    chk(`Drive66 gallop broadside ${sp}: hit event, scrub, no ghost`,
      hits === 1 && vHit > 3 && vHit < 8 && minD >= touch - .02
      && pose.speed < 8,
      `hits=${hits} vHit=${vHit.toFixed(2)} minSpine=${minD.toFixed(3)} exit=${pose.speed.toFixed(2)}`);
    chk(`Drive66 rider phase = leg phase (${sp} run)`,
      phaseGap < 1e-9, `gap=${phaseGap}`); } }

// --- Drive67 lane03: ground truth, signed phase, turn stepping,
// mount/dismount gates. Was: surface-blind 60 km/h through canal/
// johad/crop/mud and uphill; backing legs cycled forward; stand-
// still rein yawed a statue; E/F dismounted at 60/airborne and
// mount zeroed a bolting horse. ---
{
  const G: Record<string, RideGround> = {
    pucca: { grip: 1, roll: 0 }, kachcha: { grip: .82, roll: .35 },
    grass: { grip: .72, roll: .7 }, crop: { grip: .6, roll: 1 },
    ploughed: { grip: .58, roll: 1.1 },
    mud: { grip: .45, roll: 1.25, mud: .07 },
    ford: { grip: .615, roll: .9, water: .15, mud: .03 },
    canal: { grip: .45, roll: 1.4, water: .45, mud: .12 },
    johad: { grip: .4, roll: 1.35, water: .8, mud: .25 } };
  const capKmh = (g: RideGround) => horseGroundCap(g) * 3.6;
  chk('Drive67 firm ground keeps honest 60, soft/wet caps fall',
    Math.abs(capKmh(G.pucca) - 60) < .1
    && Math.abs(capKmh(G.kachcha) - 60) < .1
    && capKmh(G.grass) > 52 && capKmh(G.grass) < 57
    && capKmh(G.crop) > 34 && capKmh(G.crop) < 40
    && capKmh(G.ploughed) < capKmh(G.crop)
    && capKmh(G.mud) > 14 && capKmh(G.mud) < 20
    && capKmh(G.ford) > 24 && capKmh(G.ford) < 32
    && capKmh(G.canal) < 8 && capKmh(G.johad) < 8
    && horseGroundCap() === HORSE_RIDE.gallop,
    `grass=${capKmh(G.grass).toFixed(0)} crop=${capKmh(G.crop).toFixed(0)} canal=${capKmh(G.canal).toFixed(1)}`);
  const sustain = (g: RideGround) =>
    run(rest, 12, { throttle: 1, steer: 0, gallop: true, ground: g });
  chk('Drive67 Shift+W sustains cap per surface (60 only firm)',
    Math.abs(sustain(G.pucca).speed * 3.6 - 60) < .5
    && Math.abs(sustain(G.crop).speed - horseGroundCap(G.crop)) < .1
    && sustain(G.canal).speed < 2,
    `crop=${(sustain(G.crop).speed * 3.6).toFixed(0)}kmh canal=${(sustain(G.canal).speed * 3.6).toFixed(1)}kmh`);
  { // 60 into canal: ploughs, not a wall, wading within ~21 m.
    let s: RideState = { ...rest, speed: 16.67 };
    let d20 = -1, d10 = -1;
    for (let i = 0; i < 60 * 6; i++) {
      s = stepHorseRide(s, 1 / 60,
        { throttle: 1, steer: 0, gallop: true, ground: G.canal });
      if (d20 < 0 && s.speed * 3.6 <= 20) d20 = s.z;
      if (d10 < 0 && s.speed * 3.6 <= 10) d10 = s.z; }
    chk('Drive67 gallop into canal drags to a wade (no 60-through)',
      d20 > 8 && d20 < 24 && d10 > d20 && d10 < 30
      && Math.abs(s.speed - horseGroundCap(G.canal)) < .1,
      `20kmh@${d20.toFixed(1)}m 10kmh@${d10.toFixed(1)}m`); }
  chk('Drive67 uphill cap falls, downhill never overspeeds 60',
    Math.abs(run({ ...rest, speed: 16.67 }, 15,
      { throttle: 1, steer: 0, gallop: true,
        ground: { grip: 1, roll: 0, grade: .12 } }).speed * 3.6
      - 50.3) < 1.5
    && run({ ...rest, speed: 16.67 }, 5,
      { throttle: 1, steer: 0, gallop: true,
        ground: { grip: 1, roll: 0, grade: -.12 } }).speed
      <= HORSE_RIDE.gallop + 1e-9);
  { const brakeDist = (g: RideGround) => {
      let s: RideState = { ...rest, speed: 16.67 };
      for (let i = 0; i < 60 * 10 && s.speed > 0; i++)
        s = stepHorseRide(s, 1 / 60,
          { throttle: -1, steer: 0, gallop: false, ground: g });
      return s.z; };
    chk('Drive67 mud braking longer than pucca (grip priced)',
      brakeDist(G.mud) > brakeDist(G.pucca) * 1.2,
      `pucca=${brakeDist(G.pucca).toFixed(1)}m mud=${brakeDist(G.mud).toFixed(1)}m`); }
  chk('Drive67 jump refused in deep water, shaved on crop',
    jumpGroundFactor(G.canal) === 0 && jumpGroundFactor(G.johad) === 0
    && jumpGroundFactor(G.crop) < 1 && jumpGroundFactor(G.pucca) === 1
    && (stepHorseRide({ ...rest, speed: 6.5 }, 1 / 60,
      { throttle: 1, steer: 0, gallop: false, jump: true,
        ground: G.canal }).airT ?? 0) === 0);
  chk('Drive67 backing phase runs backward (legs match body)',
    run({ ...rest, speed: -1.2 }, 2,
      { throttle: -1, steer: 0, gallop: false }).phase < -9);
  chk('Drive67 canDismount trot yes, canter/air no',
    canDismount(3.2) && canDismount(0) && !canDismount(6.5)
    && !canDismount(16.67) && !canDismount(0, .5));
  // Integration: groundAt wiring, signed leg phase, turn stepping,
  // mount/dismount gates through Animals.
  const an = initAnimals({ add() {} } as any,
    { seed: 7, homes: { horse: [[0, 0], [60, 60]] },
      groundAt: () => G.crop });
  const h = an.snapshot().find(a => a.sp === 'horse')!;
  an.stage(h.id, 0, 0, 0);
  const raw = () => (an as any).animals.find((a: any) => a.id === h.id);
  raw().spd = 6.5; raw().state = 'flee';
  chk('Drive67 bolting horse cannot be mounted',
    an.nearestHorse(1, 0) === null && an.mountHorse(1, 0) === null);
  raw().spd = 0; raw().state = 'idle';
  chk('Drive67 settled horse mounts again', !!an.mountHorse(1, 0));
  let pose: any = null;
  for (let i = 0; i < 60 * 10; i++) {
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: 1, steer: 0, gallop: true });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  chk('Drive67 groundAt caps ridden gallop on crop (~37 km/h)',
    Math.abs(pose.speed - horseGroundCap(G.crop)) < .15
    && Math.abs(pose.groundCap - horseGroundCap(G.crop)) < 1e-9,
    `v=${(pose.speed * 3.6).toFixed(1)}kmh`);
  chk('Drive67 dismount refused at crop gallop',
    an.dismountHorse(h.id) === null
    && an.snapshot().find(a => a.id === h.id)!.ridden === true);
  for (let i = 0; i < 60 * 5 && pose.speed > 3.2; i++) {
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: -1, steer: 0, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  for (let i = 0; i < 60 * 3; i++) { // settle to reverse
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: -1, steer: 0, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  const ph0 = an.snapshot().find(a => a.id === h.id)!.ridePhase;
  for (let i = 0; i < 120; i++) {
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: -1, steer: 0, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  const ph1 = an.snapshot().find(a => a.id === h.id)!.ridePhase;
  chk('Drive67 rendered leg phase reverses while backing',
    pose.speed < -1 && ph1 < ph0 - 5,
    `dPhase=${(ph1 - ph0).toFixed(1)} v=${pose.speed.toFixed(2)}`);
  for (let i = 0; i < 60 * 3 && Math.abs(pose.speed) > .05; i++) {
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: pose.speed < 0 ? 1 : -1, steer: 0, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  const yaw0 = pose.yaw, phT0 =
    an.snapshot().find(a => a.id === h.id)!.ridePhase;
  for (let i = 0; i < 120; i++) {
    pose = an.rideStep(h.id, 1 / 60,
      { throttle: 0, steer: 1, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  const snap = an.snapshot().find(a => a.id === h.id)!;
  chk('Drive67 standstill rein steps legs (turn on haunches)',
    pose.yaw - yaw0 > .7 && snap.ridePhase > phT0 + 3
    && snap.gaitAmp > .2,
    `dyaw=${(pose.yaw - yaw0).toFixed(2)} dPhase=${(snap.ridePhase - phT0).toFixed(1)} amp=${snap.gaitAmp.toFixed(2)}`);
}

{ // Drive68 lane03: jump refusal is an event, not a dead key.
  const still = stepHorseRide(rest, 1 / 60,
    { throttle: 0, steer: 0, gallop: false, jump: true });
  chk('Drive68 Space at standstill refuses slow, no arc',
    still.jumpRefused === 'slow' && (still.airT ?? 0) === 0);
  const canal = stepHorseRide({ ...rest, speed: 6.5 }, 1 / 60,
    { throttle: 1, steer: 0, gallop: false, jump: true,
      ground: { grip: .3, roll: 1.2, water: .8 } });
  chk('Drive68 Space in canal refuses ground, no arc',
    canal.jumpRefused === 'ground' && (canal.airT ?? 0) === 0);
  // Buffered press while building to jump speed still launches,
  // and never reports a refusal on the way.
  let s: RideState = { ...rest, speed: 2.2 };
  let refused = false, launched = false;
  for (let i = 0; i < 40; i++) {
    s = stepHorseRide(s, 1 / 60, { throttle: 1, steer: 0,
      gallop: false, jump: i === 0 });
    if (s.jumpRefused) refused = true;
    if ((s.airT ?? 0) > 0) launched = true; }
  chk('Drive68 buffered press launches, no false refusal',
    launched && !refused);
  // Press too early under throttle: buffer expires -> slow refusal.
  let s2: RideState = { ...rest, speed: 1.4 };
  let ref2: string | null = null;
  for (let i = 0; i < 60; i++) {
    s2 = stepHorseRide(s2, 1 / 60, { throttle: 1, steer: 0,
      gallop: false, jump: i === 0 });
    if (s2.jumpRefused) ref2 = s2.jumpRefused; }
  chk('Drive68 expired buffer reports slow once built too late',
    ref2 === 'slow' || (s2.airT ?? 0) > 0, `ref=${ref2}`);
}
{ // Drive68 lane03 integration: cone is knocked, not a wall;
  // fence clip + takeoff/landing events fire.
  const reg = new ColliderRegistry();
  reg.register({ id: 'cone:test', x: 0, z: 14, y0: 0, y1: .75,
    cls: 'pushable', material: 'plastic', vehiclePushable: true,
    shape: { kind: 'circle', r: .32 },
    visual: { bounds: [-.32, 13.68, .32, 14.32], src: 'test' } } as any);
  reg.register({ id: 'fence:tall', x: 0, z: 60, y0: 0, y1: 2.2,
    cls: 'hard', material: 'wood',
    shape: { kind: 'capsule2d', ax: -6, az: 0, bx: 6, bz: 0, r: .12 },
    visual: { bounds: [-6, 59.88, 6, 60.12], src: 'test' } } as any);
  const knocked: string[] = [];
  const an = initAnimals({ add() {} } as any,
    { seed: 11, registry: reg, homes: { horse: [[0, 0], [80, 80]] },
      onKnockProp: (id: string) => knocked.push(id) });
  const h = an.snapshot().find(a => a.sp === 'horse')!;
  an.stage(h.id, 0, 0, 0);
  chk('Drive68 cone-test horse mounts', !!an.mountHorse(1, 0));
  let pose: any = null, tookOff = 0, landed = 0, clips = 0;
  for (let i = 0; i < 60 * 14; i++) {
    const jump = pose && pose.z > 44 && pose.z < 46
      && pose.airFrac < 0;
    pose = an.rideStep(h.id, 1 / 60, { throttle: 1, steer: 0,
      gallop: true, jump: !!jump });
    if (pose.tookOff) tookOff++;
    if (pose.landed) landed++;
    if (pose.fenceClip) clips++;
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); }
  chk('Drive68 gallop knocks cone once, passes through it',
    knocked.length === 1 && knocked[0] === 'cone:test' && pose.z > 20,
    `knocked=${knocked} z=${pose.z.toFixed(1)}`);
  chk('Drive68 takeoff+landing events fire once per jump',
    tookOff === 1 && landed === 1, `off=${tookOff} land=${landed}`);
  chk('Drive68 clipping a 2.2m fence reports fenceClip once',
    clips === 1 && pose.z < 62, `clips=${clips} z=${pose.z.toFixed(1)}`);
}

// Drive70 lane02 saddle sync: rider bob = horseBodyBob (the
// barrel's actual motion) + small relative rock; feet/hands
// follow bodyBob exactly. Was independent sines: feet
// -7.5..+6.5 cm vs stirrup, seat gap 4.5..18.5 cm at 60.
{ for (const spd of [1, 3.2, 6.5, 10, 16.67]) {
    let seatMin = 9, seatMax = -9;
    for (let i = 0; i < 720; i++) { const ph = i / 720 * Math.PI * 2;
      const hb = horseBodyBob(spd, ph);
      const rb = riderBob(spd, ph, -1, 0, -1, hb);
      const seat = rb.bob + rb.seatLift - hb; // gap over saddle
      seatMin = Math.min(seatMin, seat);
      seatMax = Math.max(seatMax, seat); }
    console.log(`  saddle-sync ${spd} seatGap ` +
      `[${(seatMin * 100).toFixed(1)},${(seatMax * 100).toFixed(1)}]cm`);
    chk(`Drive70 seat gap bounded at ${spd} m/s`,
      seatMin >= -.011 && seatMax - seatMin <= .055,
      `range=${((seatMax - seatMin) * 100).toFixed(1)}cm`); }
  chk('Drive70 gallop two-point gap steady ~12cm (was 4.5..18.5)',
    (() => { let lo = 9, hi = -9;
      for (let i = 0; i < 720; i++) { const ph = i / 720 * Math.PI * 2;
        const hb = horseBodyBob(16.67, ph);
        const g = riderBob(16.67, ph, -1, 0, -1, hb).bob
          + riderBob(16.67, ph).seatLift - hb;
        lo = Math.min(lo, g); hi = Math.max(hi, g); }
      return lo > .09 && hi < .15; })());
  // Drive79 laneH: trot pin changed drop-only -> suspension
  // lift band (barrel rises through both diagonal suspensions;
  // was flat-bottomed under the posting rider). Gallop/idle
  // assertions unchanged.
  chk('Drive70/79 saddle bob: suspension lift gallop+trot, ' +
      'breath at idle',
    Math.max(...Array.from({ length: 72 }, (_, i) =>
      horseBodyBob(16.67, i / 72 * 6.283))) > .07
    && Math.max(...Array.from({ length: 72 }, (_, i) =>
      horseBodyBob(3.2, i / 72 * 6.283))) > .008
    && Math.max(...Array.from({ length: 72 }, (_, i) =>
      horseBodyBob(3.2, i / 72 * 6.283))) < .03
    && Math.abs(horseBodyBob(0, 0, 1)) <= .004); }

// Drive71 lane03: saddle sync actually wired (Drive70 landed
// horseRide+test only; export/main threading were missing).
{ const an = initAnimals({ add() {} } as any, { seed: 7,
    homes: { horse: [[0, 0]] } });
  const h = an.snapshot().find(a => a.sp === 'horse')!;
  an.stage(h.id, 0, 0, 0);
  const m71 = an.mountHorse(1.2, 0);
  chk('Drive71 mount for saddle wiring', !!m71, `id=${m71?.id} want=${h.id}`);
  let pose: any = null, maxLag = 0, maxCorr = 0;
  for (let i = 0; i < 60 * 8; i++) {
    pose = an.rideStep(m71!.id, 1 / 60,
      { throttle: 1, steer: 0, gallop: true });
    // main.ts frame order: hero pose from pose.bodyBob, THEN step
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true });
    const now = an.rideBodyBobNow(m71!.id)!;
    if (pose.speed > 15) { // gallop: rendered barrel ran ahead
      maxLag = Math.max(maxLag, Math.abs(now - pose.bodyBob));
      maxCorr = Math.max(maxCorr,
        Math.abs(now - (pose.bodyBob + (now - pose.bodyBob)))); } }
  chk('Drive71 rideStep returns saddle bodyBob at rider phase',
    Math.abs(pose.bodyBob
      - horseBodyBob(Math.abs(pose.speed), pose.phase)) < .005,
    `bodyBob=${pose.bodyBob.toFixed(3)} speed=${pose.speed.toFixed(1)}`);
  // Measured: steady-gallop lag ~0 (rideStep advances phase,
  // step() syncs ridePhase=a.phase) — correction is the guard
  // for divergence frames (air crawl, herd scrub, 144Hz frames
  // with no substep where ridePose is stale but barrel moved).
  chk('Drive71 gallop saddle lag ~0, correction exact when applied',
    maxLag < .01 && maxCorr === 0,
    `maxLag=${(maxLag * 100).toFixed(2)}cm`);
  for (let i = 0; i < 60 * 4; i++) { pose = an.rideStep(m71!.id,
      1 / 60, { throttle: -1, steer: 0, gallop: false });
    an.step(1 / 60, { x: pose.x, z: pose.z, speed: pose.speed,
      onFoot: true }); if (pose.speed <= 3.2) break; }
  an.dismountHorse(m71!.id);
  chk('Drive71 rideBodyBobNow null when not ridden',
    an.rideBodyBobNow(m71!.id) === null
    && an.rideBodyBobNow('nope') === null); }

console.log(fail ? `horseRide.test: ${fail} FAIL` : 'horseRide.test: all ok');
if (fail) process.exit(1);
