// jump.test.ts — Drive61 wF jump/crouch/mantle realistic heights.
// Run: node --experimental-strip-types src/world/jump.test.ts
declare const process: any;
import {
  createJumpState, resetJump, tryJump, startFall, stepJump,
  findMantle, startMantle, mantlePose, jumpApex, jumpPose,
  JUMP_APEX, CROUCH_DROP, MANTLE_MAX_RISE,
} from './jump.ts';
import { supportAt, isClimbContact } from './stepUp.ts';
import type { Collider } from './colliders.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, eps = 0.02) => Math.abs(a - b) <= eps;
const DT = 1 / 60;

// --- apex law: realistic, load-scaled, water-gated ---
chk('standing apex = jumpLaw .717m (Drive86 single source)',
  Math.abs(JUMP_APEX - 0.7167) < 1e-3, JUMP_APEX.toFixed(4));
chk('normal parcel apex = apex*carryScale^2 .482',
  near(jumpApex('normal', 0, 0), JUMP_APEX * 0.82 ** 2, 1e-9));
chk('fragile apex = carry apex*.88',
  near(jumpApex('fragile', 0, 0), JUMP_APEX * 0.82 ** 2 * 0.88, 1e-9));
chk('heavy parcel: no jump (as main.ts)', jumpApex('heavy', 0, 0) === 0);
chk('crouch-jump 0.8x apex', near(jumpApex('none', 1, 0), JUMP_APEX * 0.8, 1e-9));
chk('ankle water drags 0.6x', near(jumpApex('none', 0, 0.15), JUMP_APEX * 0.6, 1e-9));
chk('thigh-deep water: no jump', jumpApex('none', 0, 0.3) === 0);

// --- jump trajectory at 60Hz: apex, airtime, landing ---
{
  const s = createJumpState();
  chk('takeoff from ground', tryJump(s, 0, jumpApex('none', 0, 0), 1.6));
  chk('no double jump (buffers instead)',
    !tryJump(s, 0.2, 0.42, 1.6) && s.bufferT > 0);
  let apex = 0, t = 0, landedVy = 0;
  for (let i = 0; i < 120 && s.mode === 'air'; i++) {
    const ev = stepJump(s, DT, 0, false);
    apex = Math.max(apex, s.y); t += DT;
    if (ev.landedVy) landedVy = ev.landedVy;
  }
  chk('simulated apex ~jumpLaw .717m', near(apex, JUMP_APEX, 0.015), apex.toFixed(3));
  chk('airtime ~0.66s', t > 0.60 && t < 0.72, t.toFixed(3));
  chk('lands grounded at support', s.mode === 'ground' && s.y === 0);
  chk('landing impact ~v0 4.35 m/s', near(landedVy, 4.35, 0.12),
    landedVy.toFixed(2));
  chk('landing dip absorbs', s.landDip > 0.4 && s.landDip <= 1,
    s.landDip.toFixed(2));
}
// jump onto a crate top: groundY rises mid-flight, land on it
{
  const s = createJumpState();
  tryJump(s, 0, 0.42, 3);
  let landed = 0;
  for (let i = 0; i < 120 && s.mode === 'air'; i++) {
    const gy = i > 18 ? 0.32 : 0; // crossed onto chabutra
    landed = stepJump(s, DT, gy, false).landedVy || landed;
  }
  chk('lands on raised support .32', s.mode === 'ground' && s.y === 0.32);
}

// --- fall + coyote ---
{
  const s = createJumpState();
  startFall(s, 1.2, 1.6);
  chk('coyote jump inside window', tryJump(s, 1.2, 0.42, 1.6));
  const s2 = createJumpState();
  startFall(s2, 1.2, 1.6);
  for (let i = 0; i < 12; i++) stepJump(s2, DT, 0, false); // 0.2s > coyote
  chk('coyote expired: press only buffers',
    !tryJump(s2, s2.y, 0.42, 1.6) && s2.bufferT > 0);
  let vy = 0;
  for (let i = 0; i < 120 && s2.mode === 'air'; i++)
    vy = stepJump(s2, DT, 0, false).landedVy || vy;
  chk('1.2m ledge drop impact ~5.63 m/s, dip .94 (landingSquash)',
    near(vy, 5.63, 0.25) && near(s2.landDip, 0.938, 0.03), vy.toFixed(2));
}

// --- crouch ---
{
  const s = createJumpState();
  for (let i = 0; i < 30; i++) stepJump(s, DT, 0, true);
  chk('crouch settles full in ~0.5s', s.crouchW === 1);
  const pose = jumpPose(s);
  const hipDrop = 0.5 * pose.squat01 ** 2 * (3 - 2 * pose.squat01);
  chk('crouch hip drop = CROUCH_DROP .34m', near(hipDrop, CROUCH_DROP, 0.01),
    hipDrop.toFixed(3));
  chk('crouch spine hinge 24deg', pose.spinePitchDeg === 24);
  for (let i = 0; i < 30; i++) stepJump(s, DT, 0, false);
  chk('release stands back up', s.crouchW === 0);
  const air = createJumpState();
  tryJump(air, 0, 0.42, 0);
  stepJump(air, DT, 0, true);
  chk('no crouch build in air', air.crouchW === 0);
  chk('air pose tucks legs + leans', jumpPose(air).squat01 > 0.3
    && jumpPose(air).spinePitchDeg > 10);
}

// --- mantle geometry fixtures (shipped sizes) ---
const col = (o: Partial<Collider>): Collider => ({
  id: 'x', shape: { kind: 'obb', hw: 0.75, hd: 0.5, rot: 0 },
  x: 0, z: 0, y0: 0, y1: 0.85, cls: 'hard', material: 'burlap',
  stepUp: 0, ...o } as Collider);
// Hero south of the sacks facing +z (heading 0), edge sd = .35.
const sacks = col({ id: 'sacks' });
{
  const t = findMantle([sacks], 0, -0.85, 0, 0);
  chk('sacks .85 mantled from front', !!t && t.id === 'sacks'
    && t.toY === 0.85 && near(t.rise, 0.85, 1e-9), JSON.stringify(t));
  chk('landing point on top, past lip', !!t && t.toZ > -0.5 && t.toZ < 0.5);
  chk('house wall 2.8m: no mantle',
    !findMantle([col({ y1: 2.8 })], 0, -0.85, 0, 0));
  chk('above shoulder 1.45m: no mantle',
    !findMantle([col({ y1: 1.45 })], 0, -0.85, 0, 0));
  chk('dung stack 1.20m: mantle (<= max rise)',
    !!findMantle([col({ y1: 1.2 })], 0, -0.85, 0, 0)
    && MANTLE_MAX_RISE === 1.3);
  chk('charpai .53 walk-climbable: Space does not hijack',
    !findMantle([col({ y1: 0.53, cls: 'climbable', stepUp: 0.55 })],
      0, -0.85, 0, 0));
  chk('crate .64 walk-climbable: no mantle',
    !findMantle([col({ y1: 0.64, cls: 'climbable', stepUp: 0.64 })],
      0, -0.85, 0, 0));
  chk('well rim .95 stepUp .55: mantle (rise > stepUp)',
    !!findMantle([col({ y1: 0.95, cls: 'climbable', stepUp: 0.55 })],
      0, -0.85, 0, 0));
  chk('too far (edge 1.2m): no mantle',
    !findMantle([sacks], 0, -1.7, 0, 0));
  chk('facing away: no mantle', !findMantle([sacks], 0, -0.85, Math.PI, 0));
  chk('side-on to face: no mantle',
    !findMantle([sacks], 0, -0.85, Math.PI / 2, 0));
  chk('shallow top (hd .10): nowhere to stand, no mantle',
    !findMantle([col({ shape: { kind: 'obb', hw: 0.75, hd: 0.1, rot: 0 } })],
      0, -0.45, 0, 0));
  chk('interact entity (shrine/counter): no mantle',
    !findMantle([col({ entity: 'interact:peepal-shrine' })], 0, -0.85, 0, 0));
  chk('animal: no mantle',
    !findMantle([col({ role: 'animal' })], 0, -0.85, 0, 0));
  chk('capsule fence: no mantle',
    !findMantle([col({ shape: { kind: 'capsule2d', ax: -1, az: 0, bx: 1, bz: 0, r: 0.08 } })],
      0, -0.43, 0, 0));
  const blocker = col({ id: 'wall-behind', z: 0.4, y1: 2.4,
    shape: { kind: 'obb', hw: 0.75, hd: 0.5, rot: 0 } });
  chk('taller solid over landing: blocked',
    !findMantle([sacks, blocker], 0, -0.85, 0, 0));
  chk('already on top (rise 0): no mantle',
    !findMantle([sacks], 0, -0.85, 0, 0.85));
  chk('air grab: rise .30 allowed with air minRise',
    !!findMantle([sacks], 0, -0.85, 0, 0.55, 0.12));
  chk('ground press: rise .30 is jump/step territory',
    !findMantle([sacks], 0, -0.85, 0, 0.55));
}

// --- mantle run: duration, path, completion ---
{
  const s = createJumpState();
  const t = findMantle([sacks], 0, -0.85, 0, 0)!;
  startMantle(s, t, 0, -0.85, 0);
  chk('mantle duration ~0.62s for .85m', near(s.mantle!.dur, 0.618, 0.01),
    s.mantle!.dur.toFixed(3));
  let prevY = 0, monotonic = true, steps = 0, done = false;
  let peakSquat = 0;
  while (s.mode === 'mantle' && steps < 120) {
    const ev = stepJump(s, DT, 0, false);
    steps++;
    if (s.mode === 'mantle') {
      const p = mantlePose(s)!;
      if (p.y < prevY - 0.035) monotonic = false; // clearance settle only
      prevY = Math.max(prevY, p.y);
      peakSquat = Math.max(peakSquat, jumpPose(s).squat01);
    }
    if (ev.mantleDone) done = true;
  }
  chk('mantle completes on top', done && s.mode === 'ground' && s.y === 0.85);
  chk('mantle feet rise without dropping back', monotonic);
  chk('mantle press-up squat peaks deep', peakSquat > 0.7,
    peakSquat.toFixed(2));
  chk('mantle end pose = target XZ',
    near(t.toX, 0, 1e-9) && t.toZ > -0.5);
}

// --- hard-top support (stepUp extension) ---
{
  const onTop = supportAt([sacks], 0, 0, 0, 0, 0.85);
  chk('standing on mantled sacks: support .85',
    onTop.y === 0.85 && onTop.id === 'sacks');
  const beside = supportAt([sacks], 0, -0.85, 0, 0, 0);
  chk('beside sacks on ground: no support (wall)',
    beside.y === 0 && !beside.id);
  const falling = supportAt([sacks], 0, -0.1, 0, 0, 1.0);
  chk('falling above sacks toe-over: support .85', falling.y === 0.85);
  const wall = supportAt([col({ y1: 2.8 })], 0, 0, 0, 0, 0.42);
  chk('jump apex beside house wall: no phantom support', wall.y === 0);
  chk('stood-on hard top contact suppressed',
    isClimbContact({ nx: 0, nz: 1, pen: 0.1, id: 'sacks',
      cls: 'hard', y0: 0, y1: 0.85, stepUp: 0, footprintR: 0, material: 'stone', vehiclePushable: false } as never, 0.85));
  chk('hard wall contact still pushes',
    !isClimbContact({ nx: 0, nz: 1, pen: 0.1, id: 'wall',
      cls: 'hard', y0: 0, y1: 2.8, stepUp: 0, footprintR: 0, material: 'stone', vehiclePushable: false } as never, 0));
}

// --- reset ---
{
  const s = createJumpState();
  tryJump(s, 0, 0.42, 2); s.crouchW = 0.8;
  resetJump(s);
  chk('reset grounds + clears crouch', s.mode === 'ground'
    && s.crouchW === 0 && !s.mantle && s.vy === 0);
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
