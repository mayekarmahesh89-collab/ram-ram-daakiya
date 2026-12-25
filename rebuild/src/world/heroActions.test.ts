// heroActions.test.ts — Drive60 w08 jump/crouch/door tests.
// Run: node --experimental-strip-types src/world/heroActions.test.ts
declare const process: any;
import {
  JUMP, jumpApexM, jumpAirS, createJump, pressJump, releaseJump, stepJump, airLift,
  jumpPose, CROUCH, createCrouch, stepCrouch, crouchHeightM,
  crouchSpeedCap, crouchPose, canStand, stepCamCrouchDrop, createCamCrouchDrop,
  crouchJumpV0Scale, stepAirPosePhase, DOOR, createDoor, toggleDoor,
  stepDoor, doorAngleRad, doorIsOpen, vehicleDoorAutoClose, leafGeom,
  circleLeafPush, heroBlocksDoor, leafSweepBlocks, pickDoor, doorPrompt,
  type DoorCandidate,
} from './heroActions.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const DT = 1 / 60;

// --- jump arc: apex/airtime match the ballistic numbers ---
{
  chk('apex ~0.72m clears crate .64, under door lintel', jumpApexM() > 0.64
    && jumpApexM() < 0.85, jumpApexM().toFixed(3));
  chk('air time ~0.66s', jumpAirS() > 0.55 && jumpAirS() < 0.8,
    jumpAirS().toFixed(3));
  const s = createJump(0.14);
  pressJump(s);
  let apex = 0, airSteps = 0, landed = false, fall = 0, tookOff = false;
  for (let i = 0; i < 120 && !landed; i++) {
    const ev = stepJump(s, DT, 0.14, true);
    tookOff ||= ev.tookOff;
    if (s.air) { airSteps++; apex = Math.max(apex, ev.lift); }
    if (ev.landed) { landed = true; fall = ev.fallSpeed; }
  }
  chk('takeoff on buffered press', tookOff);
  chk('simulated apex within 3cm of ballistic', Math.abs(apex - jumpApexM()) < 0.03,
    apex.toFixed(3));
  chk('lands back on ground, feet exact', landed && s.y === 0.14 && !s.air);
  chk('touchdown speed ~ takeoff speed', Math.abs(fall - JUMP.v0) < 0.25,
    fall.toFixed(2));
  chk('air steps ~0.66s at 60Hz', Math.abs(airSteps / 60 - jumpAirS()) < 0.05,
    String(airSteps));
  chk('landing squash armed', s.squash > 0.4, s.squash.toFixed(2));
}
// --- no double jump; buffer + coyote; release cut; canJump gate ---
{
  const s = createJump(0); pressJump(s); stepJump(s, DT, 0, true);
  pressJump(s); // mid-air press far from landing: must expire
  let secondTakeoff = false, landed = false;
  for (let i = 0; i < 120 && !landed; i++) {
    const ev = stepJump(s, DT, 0, true);
    secondTakeoff ||= ev.tookOff; landed = ev.landed;
  }
  chk('no double jump from early mid-air press', !secondTakeoff && landed);

  const b = createJump(0); pressJump(b); stepJump(b, DT, 0, true);
  // press 0.08s before touchdown -> buffered re-jump on landing
  let steps = 0, rejumped = false;
  while (steps++ < 120) {
    if (b.air && b.vy < 0 && b.y < 0.35 && b.buffer === 0) pressJump(b);
    const ev = stepJump(b, DT, 0, true);
    if (ev.tookOff && steps > 5) { rejumped = true; break; }
    if (ev.landed && b.buffer <= 0) break;
  }
  chk('buffered press re-jumps on landing', rejumped);

  const c = createJump(0.32); stepJump(c, DT, 0.32, true); // grounded
  stepJump(c, DT, 0, true); // ground falls away: ledge
  chk('walking off ledge goes airborne (fall, not hover)', c.air);
  pressJump(c);
  const ev = stepJump(c, DT, 0, true);
  chk('coyote jump inside grace window', ev.tookOff && c.vy > 3);

  const late = createJump(2); stepJump(late, DT, 2, true);
  for (let i = 0; i < 12; i++) stepJump(late, DT, 0, true); // 0.2s falling
  pressJump(late);
  chk('no coyote jump after grace expires',
    !stepJump(late, DT, 0, true).tookOff && late.vy < 0);

  const cut = createJump(0); pressJump(cut); stepJump(cut, DT, 0, true);
  releaseJump(cut);
  let apex = 0;
  for (let i = 0; i < 120 && cut.air; i++)
    apex = Math.max(apex, stepJump(cut, DT, 0, true).lift);
  chk('early Space release = short hop (<0.35m)', apex < 0.35, apex.toFixed(3));

  const gated = createJump(0); pressJump(gated);
  const g = stepJump(gated, DT, 0, false);
  chk('canJump=false (dlg/heavy) refuses takeoff', !g.tookOff && !gated.air);
}
// --- landing on higher support / falling to lower ground ---
{
  const s = createJump(0); pressJump(s);
  let landedOnCrate = false;
  for (let i = 0; i < 120; i++) {
    // hero jumps toward a .64 crate: support rises once over it
    const ground = i > 18 ? 0.64 : 0;
    const ev = stepJump(s, DT, ground, true);
    if (ev.landed) { landedOnCrate = s.y === 0.64; break; }
  }
  chk('jump lands ON crate top .64, not through it', landedOnCrate);
  const pose = jumpPose({ ...createJump(0), air: true, vy: 4 });
  chk('rise pose leans forward + stretches', pose.pitch > 0.15 && pose.stretchY > 1);
}
// --- crouch ---
{
  const s = createCrouch();
  for (let i = 0; i < 30; i++) stepCrouch(s, DT, true);
  chk('crouch reaches full in ~0.20s smootherstep (Drive91)', s.amount === 1);
  chk('crouch height 1.15m', near(crouchHeightM(1), CROUCH.crouchHeightM));
  chk('stand height 1.72m', near(crouchHeightM(0), CROUCH.standHeightM));
  chk('crouch-walk cap 0.95, sprint denied',
    near(crouchSpeedCap(5.0, 1), CROUCH.walkCapMps)
    && crouchSpeedCap(1.6, 0.5) < 1.6 && crouchSpeedCap(1.6, 0) === 1.6);
  const p = crouchPose(1);
  // Drive62 lane07: group layer is a top-up on the w01 bone pose
  // (hips -.19m + spine .46rad, Drive82 lane12), not a second
  // full crouch. Old
  // .42rad/.74 stacked to head ~0.85m / trunk 44deg / 26% shrink.
  chk('crouch group pose is top-up, not double crouch',
    p.pitch > 0.05 && p.pitch < 0.15 && p.scaleY > 0.82 && p.scaleY < 0.9,
    `pitch=${p.pitch} scaleY=${p.scaleY}`);
  // Modelled head height with both layers (hips .95, trunk .77,
  // bone hipsDrop -.19, bone spine .46rad Drive82 lane12 FK
  // re-solve — old -.27 sank the sole past the ground-IK clamp;
  // group T*R*S): must land near the 1.15m crouch collider.
  const headY = p.scaleY * ((0.95 - 0.19) + 0.77 * Math.cos(0.46))
    * Math.cos(p.pitch) - 0.77 * Math.sin(0.46) * Math.sin(p.pitch);
  chk('crouch head height ~collider 1.15m (was ~0.85)',
    headY > 1.1 && headY < 1.25, headY.toFixed(3));
  chk('crouch trunk pitch total ~32deg (was 44, then 25)',
    (p.pitch + 0.46) * 57.3 > 28 && (p.pitch + 0.46) * 57.3 < 36);
  const land = jumpPose({ ...createJump(0), squash: 0.72 });
  chk('landing group squash is a hint (bone dip does the work)',
    land.stretchY > 0.96 && land.stretchY < 1, land.stretchY.toFixed(3));
  // headroom pin: released under a low solid, stays crouched
  stepCrouch(s, DT, false, false);
  chk('no headroom: stays crouched after release', s.amount === 1);
  for (let i = 0; i < 30; i++) stepCrouch(s, DT, false, true);
  chk('headroom clear: stands back up', s.amount === 0);
  chk('canStand false under lintel underside 1.4m',
    !canStand([{ y0: 1.4, y1: 2.2, cls: 'hard' }], 0));
  chk('canStand true under door lintel 2.2m / soft clothesline',
    canStand([{ y0: 2.2, y1: 4.09, cls: 'hard' },
      { y0: 1.5, y1: 2.5, cls: 'soft' }], 0));
  chk('canStand ignores wall beside (y0=0 full-height)',
    canStand([{ y0: 0, y1: 3, cls: 'hard' }], 0));
}
// --- door state machine ---
{
  const d = createDoor(true); // house doors ship open (current behaviour)
  chk('house door starts open, settled', d.frac === 1 && doorIsOpen(d)
    && stepDoor(d, DT).settled);
  chk('toggle -> closing', toggleDoor(d) === 0 && !doorIsOpen(d));
  let steps = 0;
  while (!stepDoor(d, DT).settled && steps++ < 120) { /* swing */ }
  chk('full swing ~0.65s', Math.abs(steps / 60 - 1 / DOOR.swingPerS) < 0.05,
    String(steps));
  chk('shut frac exactly 0', d.frac === 0);
  toggleDoor(d);
  const held = stepDoor(d, DT, true);
  chk('hero in swing arc: leaf holds, no crush-through',
    held.blocked && !held.moved && d.frac === 0);
  chk('angle eased: mid-swing angle = half max',
    near(doorAngleRad(0.5, 2), 1, 1e-9)
    && doorAngleRad(0.1, 2) < 0.2 && doorAngleRad(0.9, 2) > 1.8);
  chk('vehicle door auto-closes at speed, stays at park',
    vehicleDoorAutoClose(3) && vehicleDoorAutoClose(-3)
    && !vehicleDoorAutoClose(0) && !vehicleDoorAutoClose(2));
}
// --- leaf geometry + collision ---
{
  // Dakghar-like single leaf: hinge west jamb, shut pointing +X,
  // opens inward (tip swings toward -Z, sign +1 in THREE rotY).
  const shut = leafGeom(-18.9, 48.3, 1.8, 1, 0, 0, DOOR.houseOpenRad, 1);
  chk('shut leaf fills gap hinge->east jamb',
    near(shut.tipX, -17.1) && near(shut.tipZ, 48.3) && near(shut.cx, -18));
  const open = leafGeom(-18.9, 48.3, 1.8, 1, 0, 1, DOOR.houseOpenRad, 1);
  chk('open leaf swings inside (-Z), gap clear',
    open.tipZ < 46.8 && Math.abs(open.tipX + 18.9) < 0.55,
    `${open.tipX.toFixed(2)},${open.tipZ.toFixed(2)}`);
  chk('leaf length preserved at mid-swing', (() => {
    const m = leafGeom(0, 0, 0.88, 1, 0, 0.5, DOOR.houseOpenRad, -1);
    return near(Math.hypot(m.tipX, m.tipZ), 0.88, 1e-9);
  })());
  // OBB rot convention matches colliders.ts local+x -> (cos,-sin)
  chk('OBB rot maps local +x onto leaf dir',
    near(Math.cos(open.rot), open.dirX, 1e-9)
    && near(-Math.sin(open.rot), open.dirZ, 1e-9));
  // hero circle vs shut leaf: blocked in doorway, clear beside it
  const push = circleLeafPush(-18, 48.3, 0.35, -18.9, 48.3, -17.1, 48.3);
  chk('hero in shut doorway is pushed out', !!push && push.pen > 0.3);
  chk('hero 1m from leaf is clear',
    circleLeafPush(-18, 49.3, 0.35, -18.9, 48.3, -17.1, 48.3) === null);
  chk('heroBlocksDoor true standing in doorway (closing target)',
    heroBlocksDoor(-18, 48.3, 0.35, shut, -18.9, 48.3));
  chk('heroBlocksDoor false stepped aside',
    !heroBlocksDoor(-18, 49.6, 0.35, shut, -18.9, 48.3));
  // Drive66 lane04: mid-arc hero (house-b-s leaf: hinge (-1.91,
  // -55.46), 1.16m, closed dir -x, swings inside +z). At 50deg of
  // the arc, r=.8, he is clear of BOTH end poses — target-pose-only
  // check swung the leaf through him; sweep check must catch it.
  const hx = -1.91, hz = -55.46, a50 = 50 * Math.PI / 180;
  const px = hx - .8 * Math.cos(a50), pz = hz + .8 * Math.sin(a50);
  const hShut = leafGeom(hx, hz, 1.16, -1, 0, 0, DOOR.houseOpenRad, 1);
  const hOpen = leafGeom(hx, hz, 1.16, -1, 0, 1, DOOR.houseOpenRad, 1);
  chk('mid-arc hero clear of shut+open leaf (old check blind)',
    !heroBlocksDoor(px, pz, .35, hShut, hx, hz) &&
    !heroBlocksDoor(px, pz, .35, hOpen, hx, hz));
  chk('leafSweepBlocks catches mid-arc hero both directions',
    leafSweepBlocks(px, pz, .35, hx, hz, 1.16, -1, 0, 0, 1,
      DOOR.houseOpenRad, 1) &&
    leafSweepBlocks(px, pz, .35, hx, hz, 1.16, -1, 0, 1, 0,
      DOOR.houseOpenRad, 1));
  chk('leafSweepBlocks clear hero outside arc / short first step',
    !leafSweepBlocks(px, pz - 2, .35, hx, hz, 1.16, -1, 0, 0, 1,
      DOOR.houseOpenRad, 1) &&
    !leafSweepBlocks(px, pz, .35, hx, hz, 1.16, -1, 0, 0,
      DOOR.swingPerS * DT, DOOR.houseOpenRad, 1));
  // Simulated opening with per-substep sweep gate (main.ts wiring):
  // leaf stops short of the hero, never overlaps him, resumes and
  // settles open once he steps clear.
  const dd = createDoor(false); toggleDoor(dd);
  let guard = 0;
  while (guard++ < 240) {
    const next = dd.frac + Math.min(DOOR.swingPerS * DT, 1 - dd.frac);
    if (stepDoor(dd, DT, leafSweepBlocks(px, pz, .35, hx, hz, 1.16,
        -1, 0, dd.frac, next, DOOR.houseOpenRad, 1)).blocked) break;
  }
  const stopped = leafGeom(hx, hz, 1.16, -1, 0, dd.frac,
    DOOR.houseOpenRad, 1);
  chk('opening leaf stops short of mid-arc hero, no overlap',
    dd.frac > .05 && dd.frac < .6 &&
    circleLeafPush(px, pz, .35, hx, hz, stopped.tipX, stopped.tipZ)
      === null, `frac ${dd.frac.toFixed(2)}`);
  guard = 0;
  while (!stepDoor(dd, DT, leafSweepBlocks(px, pz - 2, .35, hx, hz,
      1.16, -1, 0, dd.frac,
      dd.frac + Math.min(DOOR.swingPerS * DT, 1 - dd.frac),
      DOOR.houseOpenRad, 1)).settled && guard++ < 240) { /* resume */ }
  chk('leaf resumes + settles open after hero steps clear',
    dd.frac === 1);
}
// --- prompt selection ---
{
  const mk = (o: Partial<DoorCandidate>): DoorCandidate => ({
    id: 'x', label: 'Dakghar darwaza', x: 0, z: 0, dist: 1.5,
    facingDot: 1, losClear: true, open: true, ...o });
  chk('nearest legal door wins',
    pickDoor([mk({ id: 'far', dist: 2.2 }), mk({ id: 'near', dist: 1 })])?.id === 'near');
  chk('out of reach: no prompt', pickDoor([mk({ dist: 3 })]) === null);
  chk('through wall: no prompt', pickDoor([mk({ losClear: false })]) === null);
  chk('facing away at range: no prompt',
    pickDoor([mk({ facingDot: -0.9, dist: 2 })]) === null);
  chk('point-blank facing away still prompts (close the door behind you)',
    pickDoor([mk({ facingDot: -0.9, dist: 0.7 })]) !== null);
  chk('prompt teaches B + band karo when open',
    doorPrompt(mk({ open: true }), 'B') === 'B — Dakghar darwaza band karo');
  chk('prompt teaches Tap + kholo when shut',
    doorPrompt(mk({ open: false }), 'Tap') === 'Tap — Dakghar darwaza kholo');
}
// --- Drive67 lane12: camera crouch drop, crouch-jump, landing ---
{
  // Camera target drop: full .32m, rate-capped so chase.ts
  // landing-thump (drop>=.16 && prevVy<-.45) can never fire.
  // Drive91: phase/trapezoid API (velocity zero at ends,
  // peak still .44); full drop .91s was .73 linear.
  let drop = 0, worstVy = 0, tFull = -1;
  const camState = createCamCrouchDrop();
  for (let i = 0; i < 120; i++) {
    const next = stepCamCrouchDrop(camState, 1, DT);
    worstVy = Math.min(worstVy, -(next - drop) / DT); drop = next; // target.y vy
    if (tFull < 0 && drop >= CROUCH.camDropM - 1e-9) tFull = (i + 1) * DT;
  }
  chk('cam crouch drop reaches .32m', near(drop, .32, 1e-9),
    drop.toFixed(3));
  chk('cam drop rate never crosses thump vy -.45', worstVy >= -.45,
    worstVy.toFixed(3));
  chk('cam drop full in ~.91s trapezoid (Drive91, was .73 linear)',
    tFull > .8 && tFull < 1.0, tFull.toFixed(3));
  let up = drop;
  for (let i = 0; i < 120; i++) up = stepCamCrouchDrop(camState, 0, DT);
  chk('cam drop releases to 0 on stand', up === 0);
  chk('cam drop half-crouch = .16m',
    near(stepCamCrouchDrop(createCamCrouchDrop(), .5, 10), .16, 1e-9));
  // Crouch-jump: .8x v0 => .64x apex (.717 -> .459m).
  chk('crouch-jump v0 scale .8 full / 1 standing',
    crouchJumpV0Scale(1) === .8 && crouchJumpV0Scale(0) === 1);
  const s = createJump(0); pressJump(s);
  let apex = 0;
  for (let i = 0; i < 120; i++)
    apex = Math.max(apex,
      stepJump(s, DT, 0, true, crouchJumpV0Scale(1)).lift);
  chk('crouch-jump apex ~.459m (.64x standing)',
    Math.abs(apex - jumpApexM() * .64) < .03, apex.toFixed(3));
  // Landing fallSpeed at crossing: full jump lands at v0, not
  // v0 + up to g*dt step-end overshoot.
  const j = createJump(0); pressJump(j);
  let fall = 0, airT = 0;
  for (let i = 0; i < 120; i++) {
    const ev = stepJump(j, DT, 0, true);
    if (j.air) airT += DT;
    if (ev.landed) { fall = ev.fallSpeed; break; }
  }
  chk('landing fallSpeed = takeoff v0 within .05 (crossing)',
    Math.abs(fall - JUMP.v0) < .05, fall.toFixed(3));
  chk('measured airtime ~.66s', airT > .58 && airT < .72,
    airT.toFixed(3));
  // Short hop: release at once caps apex well under full.
  const h = createJump(0); pressJump(h); stepJump(h, DT, 0, true);
  releaseJump(h); let hop = 0;
  for (let i = 0; i < 120; i++)
    hop = Math.max(hop, stepJump(h, DT, 0, true).lift);
  chk('short-hop apex < .25m', hop > .05 && hop < .25, hop.toFixed(3));
}
// --- Drive79 laneE: rendered Y continuous across support change ---
{
  // Jump from ground (support 0) over a .64 crate: at t=.30 the
  // support under XZ jumps to .64 while foot.offset eases up at
  // stepFootState climb rate. Old lift=y-groundY dipped the body
  // ~.6m in one substep; airLift(y, terrain+offset) must render
  // base+lift == y every substep (no dip, no pop), and the arc
  // itself must be smooth through takeoff/apex/landing (per-step
  // |dy| bounded by vy*dt, no teleport).
  const s = createJump(0); pressJump(s);
  let offset = 0, maxErr = 0, maxStep = 0, prevY = 0, landed = false;
  for (let i = 0; i < 120 && !landed; i++) {
    const support = i * DT > .30 ? .64 : 0;
    const ev = stepJump(s, DT, support, true);
    offset += Math.max(-2.6 * DT, Math.min(2.6 * DT, support - offset));
    if (s.air) {
      maxErr = Math.max(maxErr, Math.abs(offset + airLift(s.y, offset) - s.y));
      maxStep = Math.max(maxStep, Math.abs(s.y - prevY));
    }
    prevY = s.y; landed = ev.landed;
  }
  chk('air render Y == ballistic y across crate edge (no dip/pop)',
    maxErr < 1e-9, maxErr.toFixed(6));
  chk('jump arc per-step dy bounded (no takeoff/apex teleport)',
    maxStep <= JUMP.v0 * DT + 1e-9, maxStep.toFixed(4));
  chk('lands on crate top .64', landed && s.y === .64);
  chk('airLift clamps below base', airLift(.5, .64) === 0 && airLift(.8, .64) > .15);
}
// Drive89 landing squash envelope: derivative continuous at
// the .12s peak (was exp decay: 0 -> -3.6/s in one frame),
// monotone decay, <10% peak by .45s after touchdown.
{
  const s = createJump(0); pressJump(s);
  let landed = false, peak = 0, prev = 0, maxStep = 0, at45 = -1;
  for (let i = 0; i < 240; i++) {
    const ev = stepJump(s, DT, 0, true);
    if (ev.landed) landed = true;
    if (landed) {
      peak = Math.max(peak, s.squashEased);
      if (s.squashT > .115 && s.squashT < .14) // peak window only
        maxStep = Math.max(maxStep, Math.abs(s.squashEased - prev));
      if (s.squashT >= .45 && at45 < 0) at45 = s.squashEased;
    }
    prev = s.squashEased;
  }
  // Drive90 sin^2 ramp: step approaching peak .047 (velocity
  // continuous, zero AT peak) vs exp-decay snap .058 AFTER it.
  chk('squash envelope no peak snap, settles (Drive89)',
    landed && peak > .6 && maxStep < .05 && at45 >= 0
    && at45 < .1 * peak,
    `peak ${peak.toFixed(3)} maxStep ${maxStep.toFixed(3)} at45 ${at45.toFixed(3)}`);
}
// Drive90: squash ramp velocity zero at touchdown (was sin:
// 9.5/s jump full hop) + air-pose weight smootherstep.
{
  const s = createJump(0); pressJump(s);
  let landed = false, first = -1, peak = 0;
  for (let i = 0; i < 240; i++) {
    const ev = stepJump(s, DT, 0, true);
    if (ev.landed) landed = true;
    else if (landed && first < 0) first = s.squashEased;
    if (landed) peak = Math.max(peak, s.squashEased);
  }
  chk('squash ramp eases in from touchdown (Drive90)',
    landed && peak > .6 && first >= 0 && first < .06 * peak, // sin ramp was .22*peak
    `first ${first.toFixed(4)} peak ${peak.toFixed(3)}`);
  let ph = 0, w1 = 0, wFull = 0;
  for (let i = 0; i < 6; i++) {
    const r = stepAirPosePhase(ph, true, DT); ph = r.phase;
    if (i === 0) w1 = r.weight; wFull = r.weight;
  }
  let out1 = 0;
  { const r = stepAirPosePhase(ph, false, DT); out1 = r.weight; }
  chk('air pose weight: gentle takeoff, full .09s, soft land',
    w1 < .08 && wFull === 1 && out1 > .98,
    `w1 ${w1.toFixed(3)} full ${wFull} out1 ${out1.toFixed(3)}`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
