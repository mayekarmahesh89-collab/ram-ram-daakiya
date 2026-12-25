// drive86Walk.test.ts — Drive86 lane WALK numeric gates.
// (1) Jump single source: jumpLaw == heroActions JUMP == jump.ts
//     JUMP_APEX/GRAVITY == heroGait pose phase == landing squash
//     == camera thump suppression. Simulated apex/airtime/
//     landedVy for BOTH ballistic states must match the law.
// (2) On-foot camera: heading snap/jitter yaw-delta bounds
//     (deadband + want slew + gain cap), legit turn not lagged.
// Run: node --experimental-strip-types src/world/drive86Walk.test.ts
declare const process: any;
import { JUMP_V0, JUMP_G, JUMP_APEX_M, JUMP_AIR_S, JUMP_LAND_VY,
  JUMP_THUMP_SUPPRESS_DROP_M, jumpPhase, landingSquash }
  from './jumpLaw.ts';
import { JUMP, jumpApexM, jumpAirS, createJump, pressJump,
  stepJump as stepHeroJump } from './heroActions.ts';
import { JUMP_APEX, GRAVITY, createJumpState, tryJump,
  stepJump as stepMantleJump } from './jump.ts';
import { heroAirPose } from './heroGait.ts';
import { ChaseCamera, CAM } from '../camera/chase.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, e: number) => Math.abs(a - b) <= e;
const DT = 1 / 60;

// --- (1) one jump, everywhere ---
chk('apex .717m air .659s landVy=v0 (analytic)',
  near(JUMP_APEX_M, 0.7167, 1e-3) && near(JUMP_AIR_S, 0.6591, 1e-3)
  && JUMP_LAND_VY === JUMP_V0,
  `apex=${JUMP_APEX_M.toFixed(4)} air=${JUMP_AIR_S.toFixed(4)}`);
chk('heroActions JUMP == jumpLaw (no second definition)',
  JUMP.v0 === JUMP_V0 && JUMP.g === JUMP_G
  && near(jumpApexM(), JUMP_APEX_M, 1e-12)
  && near(jumpAirS(), JUMP_AIR_S, 1e-12));
chk('jump.ts JUMP_APEX/GRAVITY == jumpLaw (was .42/9.81)',
  JUMP_APEX === JUMP_APEX_M && GRAVITY === JUMP_G);
chk('pose phase: +1 takeoff, 0 apex, -1 touchdown, clamped',
  jumpPhase(JUMP_V0) === 1 && jumpPhase(0) === 0
  && jumpPhase(-JUMP_V0) === -1 && jumpPhase(99) === 1);
chk('heroAirPose extend/tuck/brace keyed to jumpPhase endpoints',
  heroAirPose(1, JUMP_V0, 0).foot > 0.4
  && Math.abs(heroAirPose(1, 0, 0).foot) < 0.15
  && heroAirPose(1, -JUMP_V0, 0).foot < -0.2);
chk('landing squash: full hop .725, monotone, caps at 1',
  near(landingSquash(JUMP_LAND_VY), 0.725, 2e-3)
  && landingSquash(2) < landingSquash(4)
  && landingSquash(99) === 1 && landingSquash(0) === 0);
chk('thump suppression = 1.53x apex (~old 1.1m, derived)',
  near(JUMP_THUMP_SUPPRESS_DROP_M, JUMP_APEX_M * 1.53, 1e-12)
  && JUMP_THUMP_SUPPRESS_DROP_M > JUMP_APEX_M
  && JUMP_THUMP_SUPPRESS_DROP_M < 1.2,
  JUMP_THUMP_SUPPRESS_DROP_M.toFixed(3));
// Both ballistic states simulate the same hop.
for (const [name, run] of [
  ['heroActions', () => {
    const s = createJump(0); pressJump(s);
    let apex = 0, air = 0, land = 0;
    for (let i = 0; i < 180; i++) {
      const ev = stepHeroJump(s, DT, 0, true);
      apex = Math.max(apex, ev.lift); if (s.air) air += DT;
      if (ev.landed) { land = ev.fallSpeed; break; }
    }
    return { apex, air, land, dip: s.squashPeak };
  }],
  ['jump.ts', () => {
    const s = createJumpState(); tryJump(s, 0, JUMP_APEX, 0);
    let apex = 0, air = 0, land = 0;
    for (let i = 0; i < 180 && s.mode === 'air'; i++) {
      const ev = stepMantleJump(s, DT, 0, false);
      apex = Math.max(apex, s.y); air += DT;
      if (ev.landedVy) land = ev.landedVy;
    }
    return { apex, air, land, dip: s.landDip };
  }],
] as const) {
  const r = run();
  chk(`${name} sim: apex/air/landVy/dip match jumpLaw`,
    near(r.apex, JUMP_APEX_M, 0.02) && near(r.air, JUMP_AIR_S, 0.04)
    && near(r.land, JUMP_LAND_VY, 0.15)
    && near(r.dip, landingSquash(JUMP_LAND_VY), 0.03),
    `apex=${r.apex.toFixed(3)} air=${r.air.toFixed(3)} land=${r.land.toFixed(2)} dip=${r.dip.toFixed(3)}`);
}

// --- (2) on-foot camera yaw bounds ---
const mk = () => {
  const cam: any = { pos: { x: 0, y: 0, z: 0 }, roll: 0, fov: 58 };
  cam.position = { copy: (v: any) => { cam.pos = { ...v }; } };
  cam.lookAt = () => {}; cam.rotateZ = () => {};
  cam.updateProjectionMatrix = () => {};
  const c = new ChaseCamera(cam); c.baseDist = 5.5; c.pullMinDist = 1.6;
  c.snapTo(0, 5.5);
  return c;
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// Heading snap +90deg in one frame (collider/bridge discontinuity):
// yaw rate must stay well under the 4.2 rad/s vehicle cap and the
// camera must still settle behind the new heading.
{
  const c = mk();
  for (let i = 0; i < 60; i++)
    c.update(DT, i * DT, { x: 0, y: 0, z: 0 }, 0, 1.6, 0, true, [], [], 0, 1, null);
  let prev = c.yaw, maxRate = 0, maxStep = 0;
  for (let i = 0; i < 240; i++) {
    c.update(DT, 1 + i * DT, { x: 0, y: 0, z: 0 }, Math.PI / 2,
      1.6, 0, true, [], [], 0, 1, null);
    const d = Math.abs(wrap(c.yaw - prev)); prev = c.yaw;
    maxStep = Math.max(maxStep, d); maxRate = Math.max(maxRate, d / DT);
  }
  chk('on-foot heading snap: yaw rate bounded (was cap 4.2)',
    maxRate < 3.0 && maxStep < 0.05,
    `maxRate=${maxRate.toFixed(2)}rad/s maxStep=${maxStep.toFixed(4)}rad`);
  chk('on-foot heading snap: settles behind new heading',
    Math.abs(wrap(c.yaw - Math.PI / 2)) < 0.06,
    `err=${(wrap(c.yaw - Math.PI / 2) * 57.3).toFixed(1)}deg`);
}
// Heading jitter inside deadband: lens must not chase it.
{
  const c = mk();
  for (let i = 0; i < 60; i++)
    c.update(DT, i * DT, { x: 0, y: 0, z: 0 }, 0, 0, 0, true, [], [], 0, 0, null);
  const y0 = c.yaw; let maxDev = 0;
  for (let i = 0; i < 240; i++) {
    const h = (i % 2 ? 1 : -1) * CAM.footWantDeadband * 0.66;
    c.update(DT, 1 + i * DT, { x: 0, y: 0, z: 0 }, h, 0, 0, true, [], [], 0, 0, null);
    maxDev = Math.max(maxDev, Math.abs(wrap(c.yaw - y0)));
  }
  chk('on-foot heading jitter in deadband: lens still',
    maxDev < 0.01, `maxDev=${(maxDev * 57.3).toFixed(2)}deg`);
}
// Legit sustained turn at hero walk turnCap 2.2 rad/s: slew 2.6
// must not add lag beyond the pre-existing feedback lag (~<12deg).
{
  const c = mk();
  let h = 0, maxLag = 0;
  for (let i = 0; i < 300; i++) {
    h += 2.2 * DT;
    c.update(DT, i * DT, { x: 0, y: 0, z: 0 }, h, 1.6, 0, true, [], [], 0, 1, null);
    if (i > 120) maxLag = Math.max(maxLag, Math.abs(wrap(h - c.yaw)));
  }
  chk('on-foot legit 2.2rad/s turn: lag bounded',
    maxLag < 0.21, `maxLag=${(maxLag * 57.3).toFixed(1)}deg`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
