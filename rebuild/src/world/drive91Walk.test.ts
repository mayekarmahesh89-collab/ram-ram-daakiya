// drive91Walk.test.ts — Drive91 lane-walk2: remaining linear/
// binary grounding discontinuities (base e364a1d measured in
// lane REPORT). Every law below stepped velocity (or position)
// in one substep; endpoints/timings/pins preserved or named.
declare const process: any;
import { createFootState, stepFootState, snapFootState }
  from './stepUp.ts';
import { createCrouch, stepCrouch, createCamCrouchDrop,
  stepCamCrouchDrop, createJump, pressJump, stepJump, jumpPose }
  from './heroActions.ts';
import { createPlant, stepPlant } from './heroFootplant.ts';
import { createPunch, punchPose, hitReactPose } from './punch.ts';
import { footAccelCap, heroLean, stanceBlend } from './heroGait.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const vels = (fn: (i: number) => number, n: number) => {
  let prev = fn(-1); const out: number[] = [];
  for (let i = 0; i < n; i++) { const y = fn(i);
    out.push((y - prev) / DT); prev = y; }
  return out;
};
const lastNz = (vs: number[]) =>
  vs.filter(v => Math.abs(v) > 1e-6).at(-1) ?? 0;

// Step/bridge climb: was vel 0->1.78 frame1, 1.40->0 arrival.
{
  const s = createFootState();
  const vs = vels(i => i < 0 ? 0
    : stepFootState(s, { y: .32, id: 'x' }, 0, DT, 1.6), 40);
  chk('climb .32 frame1 vel < .6 (was 1.78)', vs[0] < .6, vs[0].toFixed(3));
  chk('climb .32 arrival vel < .6 (was 1.40)',
    Math.abs(lastNz(vs)) < .6, lastNz(vs).toFixed(3));
  chk('climb .32 settles exact, vel state 0',
    s.offset === .32 && s.vel === 0);
  const d = createFootState();
  const dv = vels(i => i < 0 ? 0
    : stepFootState(d, { y: .105, id: 'deck' }, 0, DT, 1.6), 30);
  chk('bridge deck .105 frame1 vel < .65 (was 1.78)',
    dv[0] < .65, dv[0].toFixed(3));
  chk('bridge deck settles exact', d.offset === .105 && d.vel === 0);
  snapFootState(d, { y: .32, id: 'x' }, 0);
  chk('snap carries no climb velocity', d.vel === 0 && d.offset === .32);
  // Reversal mid-climb: velocity passes through 0, no step.
  const r = createFootState();
  for (let i = 0; i < 6; i++)
    stepFootState(r, { y: .32, id: 'x' }, 0, DT, 1.6);
  const rv = vels(i => i < 0 ? r.offset
    : stepFootState(r, { y: 0, id: null }, 0, DT, 1.6), 40);
  chk('climb reversal settles at terrain exact',
    r.offset === 0 && r.vel === 0);
  chk('climb reversal first vel still rising (no flip step)',
    rv[0] > 0, rv[0].toFixed(3));
}
// Stance blend: was binary pop at footOff .03.
chk('stanceBlend full on terrain / none on deck / continuous',
  stanceBlend(0) === 1 && stanceBlend(.09) === 0
  && stanceBlend(.105) === 0
  && Math.abs(stanceBlend(.03) - stanceBlend(.031)) < .02
  && stanceBlend(.045) > .4 && stanceBlend(.045) < .6);
// Crouch + camera drop: was amount vel 7/s frame1, cam .44 step.
{
  const s = createCrouch();
  const vs = vels(i => i < 0 ? 0 : (stepCrouch(s, DT, true), s.amount), 30);
  chk('crouch frame1 amount vel < .5 (was 7)', vs[0] < .5, vs[0].toFixed(3));
  chk('crouch arrival vel < .5 (was 4)', Math.abs(lastNz(vs)) < .5,
    lastNz(vs).toFixed(3));
  chk('crouch full exact', s.amount === 1);
  // External amount write (stage freeze) must not jump back.
  s.amount = .8;
  stepCrouch(s, DT, true);
  chk('crouch external amount resyncs phase (no jump)',
    s.amount >= .8 && s.amount < .95, s.amount.toFixed(3));
  const cs = createCamCrouchDrop();
  const cv = vels(i => i < 0 ? 0 : stepCamCrouchDrop(cs, 1, DT), 80);
  chk('cam drop frame1 vel < .05 (was .44)', cv[0] < .05, cv[0].toFixed(3));
  chk('cam drop peak vel <= .44 thump invariant',
    Math.max(...cv) <= .441, Math.max(...cv).toFixed(3));
  chk('cam drop arrival vel < .05 (was .28)',
    Math.abs(lastNz(cv)) < .05, lastNz(cv).toFixed(3));
}
// Jump pose spring: was pitch vel 2.36 rad/s frame1.
{
  const s = createJump(0); pressJump(s);
  const vs = vels(i => i < 0 ? 0
    : (stepJump(s, DT, 0, true), jumpPose(s).pitch), 60);
  chk('jump pitch frame1 vel < 1.0 (was 2.36)', vs[0] < 1.0,
    vs[0].toFixed(3));
  chk('jump pitch peak vel < 1.4', Math.max(...vs.map(Math.abs)) < 1.4,
    Math.max(...vs.map(Math.abs)).toFixed(3));
}
// Footplant residual + gather: was 1.4 m/s glide dead-stop,
// gather stop from .30 m/s.
{
  const obs = { ankleX: 0, ankleZ: 0, soleDist: .01, ankleDist: .15,
    orgX: 0, orgZ: 0, ankleFwdVel: 0, originFwdVel: 0,
    hipX: 0, hipZ: 0, dt: DT, enabled: true };
  const s = createPlant();
  s.planted = true; s.w = 1; s.wp = 1; s.ox = .22;
  const vs = vels(i => i < 0 ? .22 : stepPlant(s, obs).targetX, 40);
  chk('plant offset frame1 vel > -.25 (was -1.4)', vs[0] > -.25,
    vs[0].toFixed(3));
  chk('plant offset settle vel > -.05 (was -.60)',
    lastNz(vs) > -.05, lastNz(vs).toFixed(3));
  chk('plant offset peak glide kept 1.4',
    Math.min(...vs) < -1.3, Math.min(...vs).toFixed(3));
  const g = createPlant();
  g.planted = true; g.x = -.30; g.w = 1; g.wp = 1;
  const gv = vels(i => i < 0 ? -.22 : stepPlant(g, obs).targetX, 90);
  chk('gather settle vel < .15 (was .30)', Math.abs(lastNz(gv)) < .15,
    lastNz(gv).toFixed(3));
  chk('gather completes to deadband', Math.abs(g.x) <= .008 + 1e-9,
    g.x.toFixed(4));
}
// Punch: hit-react rise + guard expiry velocity steps.
{
  const vs = vels(i => hitReactPose(Math.max(0, i + 1) * DT, 1, 1).headPitch, 30);
  chk('hitReact frame1 head vel > -3.5 (was -7.05)', vs[0] > -3.5,
    vs[0].toFixed(3));
  const s = createPunch(); s.guardT = .35;
  let prev = punchPose(s, 0).weight; const ws: number[] = [];
  for (let i = 0; i < 40; i++) {
    s.guardT = Math.max(0, s.guardT - DT);
    const w = punchPose(s, i * DT).weight;
    ws.push((w - prev) / DT); prev = w;
  }
  chk('guard expiry first vel > -.2 (was -2.86)', ws[0] > -.2,
    ws[0].toFixed(3));
  chk('guard expiry last vel > -.2 (was -2.86)', lastNz(ws) > -.2,
    lastNz(ws).toFixed(3));
  chk('guard fully down at expiry', prev === 0);
}
// Accel caps + lean: were steps at 1.6 / 2.0 / engage flag.
chk('footAccelCap launch continuous at 1.6 (was 3.4->7)',
  Math.abs(footAccelCap(1.61, 5, false)
    - footAccelCap(1.59, 5, false)) < .05);
chk('footAccelCap stop continuous at 2.0 (was 7.5->4.2)',
  Math.abs(footAccelCap(2.01, 0, false)
    - footAccelCap(1.99, 0, false)) < .12);
chk('footAccelCap endpoints pinned',
  footAccelCap(0, 1.6, false) === 3.4
  && footAccelCap(2.5, 5, false) === 7
  && footAccelCap(1.6, 0, false) === 4.2
  && footAccelCap(4.6, 0, false) === 7.5);
chk('heroLean engage continuous (was .050->.060 step)',
  Math.abs(heroLean(2.35, true) - heroLean(2.35, false)) < 1e-9
  && Math.abs(heroLean(2.0, true) - heroLean(2.0, false)) < 1e-9);
console.log(fail ? `drive91Walk: ${fail} FAIL` : 'drive91Walk: all PASS');
process.exit(fail ? 1 : 0);
