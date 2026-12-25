declare const process: any;
// heroFootplant.test.ts — Drive37 W01. Run: node --experimental-strip-types
import { createPlant, stepPlant, displacementSpeed, smoothSpeed,
  PLANT_MAX_CORR } from './heroFootplant.ts';

let pass = 0, fail = 0;
const chk = (name: string, ok: boolean) => {
  if (ok) pass++; else { fail++; console.log('FAIL', name); }
};
const near = (a: number, b: number, eps = .01) => Math.abs(a - b) <= eps;
const obs = (ankleX: number, ankleZ: number, sole: number, ankle: number,
             orgX = 0, orgZ = 0, dt = 1 / 60, enabled = true,
             ankleFwdVel = -1, originFwdVel = 1.6) =>
  ({ ankleX, ankleZ, soleDist: sole, ankleDist: ankle, orgX, orgZ,
     ankleFwdVel, originFwdVel, hipX: orgX, hipZ: orgZ, dt, enabled });

// Plant latch + surge cancellation: clip ankle sweeps sinusoidally
// past the plant; IK target must stay at the plant once w=1.
{
  const s = createPlant();
  let out = stepPlant(s, obs(0, .28, .01, .14)); // heel strike
  chk('plant event', out.event === 'plant' && out.planted);
  // Realistic stance: body advances, clip ankle world pos surges
  // +-8cm around the plant (sinusoidal sweep vs linear ground).
  for (let i = 0; i < 30; i++)
    out = stepPlant(s, obs(0, .28 + .08 * Math.sin(i / 30 * Math.PI * 2),
      .005, .13, 0, i * .022));
  chk('weight full', out.w === 1);
  chk('target locked to plant', near(out.targetZ, .28, .001));
  // Pathological correction (clip far from plant) is capped.
  const s2 = createPlant(); stepPlant(s2, obs(0, 0, .01, .14));
  for (let i = 0; i < 10; i++) out = stepPlant(s2, obs(0, -.5, .005, .13));
  chk('correction capped', Math.abs(out.targetZ - (-.5)) <= PLANT_MAX_CORR + .001);
  // Toe-off: sole + ankle rise -> release, weight decays, no snap.
  out = stepPlant(s, obs(0, -.4, .06, .28, 0, .3));
  chk('release on lift', out.event === 'release' && !out.planted && out.w < 1);
  for (let i = 0; i < 10; i++) out = stepPlant(s, obs(0, -.3, .12, .3, 0, .3));
  chk('weight decays to 0', out.w === 0);
  chk('swing target = ankle', near(out.targetZ, -.3, .001));
}
// Swing foot transiting low sole heights at high ankle must NOT plant
// (w45 ankle gate: swing ankle .24-.33 vs stance .12-.20).
{
  const s = createPlant();
  const out = stepPlant(s, obs(0, 0, .01, .28));
  chk('swing low-sole no plant', !out.planted && out.event === null);
}
// Idle stand: age release re-latches same spot, weight never drops.
{
  const s = createPlant();
  for (let i = 0; i < 10; i++) stepPlant(s, obs(.1, 0, -.005, .115));
  let minW = 1;
  for (let i = 0; i < 60 * 4; i++) {
    const out = stepPlant(s, obs(.1, 0, -.005, .115));
    minW = Math.min(minW, out.w);
  }
  chk('idle plant holds 4s', s.planted && minW > .9);
}
// Stale plant (body teleported/turned away) releases, no leg stretch.
{
  const s = createPlant();
  stepPlant(s, obs(0, .2, .01, .14));
  const out = stepPlant(s, obs(0, .2, .01, .14, 0, 1.2)); // org 1m past
  chk('reach release', !out.planted);
}
// Disabled (seated/entry) releases fast.
{
  const s = createPlant();
  stepPlant(s, obs(0, .2, .01, .14));
  for (let i = 0; i < 10; i++) stepPlant(s, obs(0, .2, .01, .14));
  const out = stepPlant(s, obs(0, .2, .01, .14, 0, 0, 1 / 60, false));
  chk('disabled release', !out.planted && out.w < .6);
}
// Displacement speed: wall stop = 0 despite commanded speed; forward
// and lateral decomposition; teleport and zero-dt rejected.
{
  const wall = displacementSpeed(5, 5, 5, 5, 1 / 60, 0);
  chk('wall displacement zero', wall !== null && wall.mag === 0);
  const fwd = displacementSpeed(0, 0, 0, 1.6 / 60, 1 / 60, 0);
  chk('forward 1.6', fwd !== null && near(fwd.vf, 1.6) && near(fwd.vl, 0));
  const lat = displacementSpeed(0, 0, 1 / 60, 0, 1 / 60, 0);
  chk('lateral sign', lat !== null && near(lat.vl, 1) && near(lat.vf, 0));
  chk('teleport null', displacementSpeed(0, 0, 50, 0, 1 / 60, 0) === null);
  chk('zero dt null', displacementSpeed(0, 0, 1, 0, 0, 0) === null);
  const bail = displacementSpeed(0, 0, 0, 9 / 60, 1 / 60, 0);
  chk('bail 9 kept', bail !== null && near(bail.mag, 9));
}
// Smoothing: EMA converges, bail jump snaps.
{
  let v = 0;
  for (let i = 0; i < 30; i++) v = smoothSpeed(v, 1.6, 1 / 60);
  chk('ema converges', near(v, 1.6, .02));
  chk('jump snaps', smoothSpeed(0, 4.6, 1 / 60) === 4.6);
  chk('small step lags', smoothSpeed(0, 1.6, 1 / 60) < .5);
}

// Drive42 w07: late-swing toe-drag must NOT latch (Walk sole<22mm
// from phase .81, ankle swinging forward); stance sweep latches;
// reverse stance (ankle forward rel body, body backward) latches;
// idle (no travel, no sweep) latches.
{
  const swing = createPlant();
  const o1 = stepPlant(swing, obs(0, -.17, .015, .19, 0, 0, 1 / 60, true, 2.2, 1.6));
  chk('late swing no plant', !o1.planted && o1.event === null && o1.w === 0);
  const rev = createPlant();
  chk('reverse stance plants',
    stepPlant(rev, obs(0, -.1, .01, .14, 0, 0, 1 / 60, true, 1, -1.2)).planted);
  const idle = createPlant();
  chk('idle plants',
    stepPlant(idle, obs(.1, 0, -.005, .115, 0, 0, 1 / 60, true, 0, 0)).planted);
  // Hip-reach release: plant .5m behind hip releases into toe roll
  // even though sole/ankle still read contact.
  const hr = createPlant();
  stepPlant(hr, obs(0, .28, .01, .14));
  const o2 = stepPlant(hr, obs(0, -.4, .01, .2, 0, .8));
  chk('hip reach release', !o2.planted && o2.event === 'release');
  // Age release in the ankle hysteresis gap re-latches (slow walk).
  const slow = createPlant();
  stepPlant(slow, obs(0, .23, .01, .14, 0, 0, 1 / 60, true, -.5, .5));
  let out = stepPlant(slow, obs(0, -.1, .01, .23, 0, .3, 1 / 60, true, -.5, .5));
  for (let i = 0; i < 120; i++)
    out = stepPlant(slow, obs(0, -.1, .01, .23, 0, .3, 1 / 60, true, -.5, .5));
  chk('age relatch in hysteresis gap', out.planted && slow.age < 1);
  // Faster ramp-in: full weight inside Run contact (~75ms).
  const ramp = createPlant();
  stepPlant(ramp, obs(0, .05, .01, .17, 0, 0, 1 / 60, true, -4, 4.6));
  const o3 = stepPlant(ramp, obs(0, 0, .005, .18, 0, .08, 1 / 60, true, -4, 4.6));
  chk('ramp-in 28ms', o3.w > .9);
}

// Drive45 w03 handover: imminent contact (sole 12mm, ankle .18,
// forward ankle vel decelerated to +.3) latches BEFORE sweep
// reversal; fast late swing (+2.2) still does not; released weight
// bridges >80ms so plantW cannot read [0,0] mid-handover.
{
  const imm = createPlant();
  chk('imminent contact latches pre-reversal',
    stepPlant(imm, obs(0, .3, .012, .18, 0, 0, 1 / 60, true, .3, 1.6)).planted);
  const fast = createPlant();
  chk('fast late swing still no plant',
    !stepPlant(fast, obs(0, .3, .012, .18, 0, 0, 1 / 60, true, 2.2, 1.6)).planted);
  const revImm = createPlant();
  chk('reverse imminent latches',
    stepPlant(revImm, obs(0, -.3, .012, .18, 0, 0, 1 / 60, true, -.3, -1.2)).planted);
  // Drive55 w01: bridge holds while toe still rolls (ankle-height
  // release, sole 30mm = still in contact band)...
  const rel = createPlant();
  for (let i = 0; i < 10; i++) stepPlant(rel, obs(0, .2, .01, .14));
  let out = stepPlant(rel, obs(0, -.4, .03, .28, 0, .3));
  for (let i = 0; i < 5; i++) out = stepPlant(rel, obs(0, -.3, .035, .3, 0, .3));
  chk('toe-roll release weight bridges 100ms', out.w > 0 && out.w < .5);
  // ...but clear lift (sole >48mm) frees the swing foot in ~55ms
  // instead of dragging it toward the old plant for ~110ms.
  const lift = createPlant();
  for (let i = 0; i < 10; i++) stepPlant(lift, obs(0, .2, .01, .14));
  out = stepPlant(lift, obs(0, -.4, .06, .28, 0, .3));
  chk('clear-lift decay starts faster (w<.75 frame 1)', out.w < .75);
  for (let i = 0; i < 3; i++) out = stepPlant(lift, obs(0, -.3, .12, .3, 0, .3));
  chk('clear-lift weight free by ~67ms', out.w === 0);
  chk('clear-lift target back on ankle', near(out.targetZ, -.3, .001));
}
// Drive70 lane01: re-latch must not teleport the IK target, and a
// stopped plant must gather to the clip ankle instead of freezing
// in a split stance until age-out. FK baseline (Drive69 probes on
// Drive68 base): walk->stop foot jumps 205-228mm in one 1/120
// frame ~1.3s after stopping; walk-start jump 213mm.
{
  // Age-out re-latch at the correction cap: plant z=.23, clip ankle
  // held at z=-.1 (correction capped .22), travelling so no gather.
  const s = createPlant();
  stepPlant(s, obs(0, .23, .01, .14, 0, 0, 1 / 60, true, -.5, .5));
  let prev = stepPlant(s, obs(0, -.1, .01, .23, 0, .3, 1 / 60, true, -.5, .5));
  for (let i = 0; i < 10; i++)
    prev = stepPlant(s, obs(0, -.1, .01, .23, 0, .3, 1 / 60, true, -.5, .5));
  chk('pre-relatch correction at cap', near(prev.targetZ, .12, .01));
  let maxStep = 0, out = prev;
  for (let i = 0; i < 180; i++) {
    out = stepPlant(s, obs(0, -.1, .01, .23, 0, .3, 1 / 60, true, -.5, .5));
    maxStep = Math.max(maxStep, Math.abs(out.targetZ - prev.targetZ));
    prev = out;
  }
  chk('age relatch no teleport (<=30mm/frame @60Hz)', maxStep <= .03);
  chk('offset decays to ankle target', near(out.targetZ, -.1, .01));
  // Stopped gather: plant latched .45m ahead of the idle ankle,
  // body stopped. Plant migrates at shuffle speed, target moves
  // continuously and reaches the ankle well before PLANT_MAX_AGE.
  const g = createPlant();
  stepPlant(g, obs(0, .45, .01, .14, 0, 0, 1 / 60, true, 0, 0));
  let gPrev = stepPlant(g, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
  for (let i = 0; i < 10; i++)
    gPrev = stepPlant(g, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
  let gMax = 0, gOut = gPrev, gatherFrames = 0;
  for (let i = 0; i < 60; i++) {
    gOut = stepPlant(g, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
    gMax = Math.max(gMax, Math.abs(gOut.targetZ - gPrev.targetZ));
    gPrev = gOut;
    if (Math.abs(g.z) > .04) gatherFrames = i;
  }
  chk('stopped gather no teleport (<=30mm/frame)', gMax <= .03);
  chk('stopped plant gathers to ankle <1s', Math.abs(g.z) <= .04
    && gatherFrames < 60);
  chk('gathered target on ankle', near(gOut.targetZ, 0, .05));
  // Gather must NOT run while travelling: stance target stays
  // locked to the plant at walk speed (existing lock, pinned).
  const t = createPlant();
  stepPlant(t, obs(0, .28, .01, .14));
  let tOut = stepPlant(t, obs(0, .1, .005, .13, 0, .15));
  for (let i = 0; i < 20; i++)
    tOut = stepPlant(t, obs(0, .1, .005, .13, 0, .15));
  chk('no gather while travelling', near(t.z, .28, .001)
    && near(tOut.targetZ, .28, .001));
}
// Drive71 lane02: lifted adjustment step + late gather. FK
// baseline: <=40mm stop offset froze up to 1.4s then glided on
// the ground; >40mm gathered as a .45 m/s ground slide.
{
  // Big gather lifts on an arc: 0 at start, peak 25-45mm,
  // back to ~0 when gathered; XZ still continuous.
  const g = createPlant();
  stepPlant(g, obs(0, .45, .01, .14, 0, 0, 1 / 60, true, 0, 0));
  let out = stepPlant(g, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
  const liftStart = out.lift;
  let peak = 0, maxStep = 0, prevZ = out.targetZ, frames = 0;
  for (let i = 0; i < 90; i++) {
    out = stepPlant(g, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
    peak = Math.max(peak, out.lift);
    maxStep = Math.max(maxStep, Math.abs(out.targetZ - prevZ));
    prevZ = out.targetZ;
    if (Math.abs(g.z) > .008) frames = i;
  }
  chk('gather lift starts at 0', liftStart <= .006);
  chk('gather lift peak 25-45mm', peak >= .025 && peak <= .045);
  chk('gather lift lands to 0', out.lift <= .002);
  chk('lifted gather continuous (<=30mm/frame)', maxStep <= .03);
  chk('lifted gather done <1s to 8mm', Math.abs(g.z) <= .01
    && frames < 60);
  // Late gather: 32mm offset does not move during the first
  // .25s stopped (crossfade), then steps in well before the
  // 1.4s age-out instead of freezing + gliding.
  const s = createPlant();
  stepPlant(s, obs(0, .032, .01, .14, 0, 0, 1 / 60, true, 0, 0));
  let early = 0, latePeak = 0;
  for (let i = 0; i < 15; i++)
    early = stepPlant(s, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0)).targetZ;
  chk('late gather waits out crossfade', near(early, .032, .002));
  for (let i = 0; i < 45; i++) {
    const o = stepPlant(s, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
    latePeak = Math.max(latePeak, o.lift);
  }
  chk('late gather settles <1s total', Math.abs(s.z) <= .01);
  chk('late gather small lift (5-20mm)',
    latePeak >= .005 && latePeak <= .02);
  // Idle sway deadband: 10mm offset never gathers (no shuffle
  // chasing the <=9mm pp idle ankle wander).
  const d = createPlant();
  stepPlant(d, obs(0, .010, .01, .14, 0, 0, 1 / 60, true, 0, 0));
  let dMaxStep = 0, dPrev = .010;
  for (let i = 0; i < 180; i++) { // 3s: past two age-outs
    const o = stepPlant(d, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
    dMaxStep = Math.max(dMaxStep, Math.abs(o.targetZ - dPrev));
    dPrev = o.targetZ;
  }
  chk('deadband offset never gathers', near(d.z, .010, .002)
    && d.lift === 0);
  chk('idle age-out no periodic glide', dMaxStep <= .001);
  // No lift while travelling, even with a big plant offset.
  const t = createPlant();
  stepPlant(t, obs(0, .28, .01, .14));
  let tLift = 0;
  for (let i = 0; i < 30; i++)
    tLift = Math.max(tLift,
      stepPlant(t, obs(0, .1, .005, .13, 0, .15)).lift);
  chk('no lift while travelling', tLift === 0);
  // Interrupted step: walking resumes mid-gather, lift decays
  // to 0 quickly (no floating stance foot).
  const r = createPlant();
  stepPlant(r, obs(0, .45, .01, .14, 0, 0, 1 / 60, true, 0, 0));
  for (let i = 0; i < 20; i++)
    stepPlant(r, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, 0, 0));
  let rOut = stepPlant(r, obs(0, 0, .005, .13, 0, 0, 1 / 60, true, -1, 1.6));
  for (let i = 0; i < 12; i++)
    rOut = stepPlant(r, obs(0, -.05 * i, .005, .13, 0, .02 * i,
      1 / 60, true, -1, 1.6));
  chk('interrupted step lift decays', rOut.lift <= .002);
}
// Drive90: smootherstep weight at 240Hz. Linear ramp: IK
// target dipped 9.8mm behind plant and its velocity jumped
// +1.4 -> 0 m/s in the frame w reached 1. Smootherstep:
// dip ~7mm, end velocity step <.1 m/s, w still full in 28ms.
{
  const s = createPlant();
  let minT = 9, prevT = 0, prevV = 0, endStep = 0;
  for (let i = 0; i < 12; i++) {
    const out = stepPlant(s, obs(0, .28 - 1.4 * i / 240, .01, .14,
      0, 1.6 * i / 240, 1 / 240));
    minT = Math.min(minT, out.targetZ);
    const v = (out.targetZ - prevT) * 240;
    if (i > 0 && s.w === 1 && endStep === 0)
      endStep = Math.abs(v - prevV);
    prevT = out.targetZ; prevV = v;
  }
  chk('plant ramp dip/end-velocity smooth (Drive90)',
    s.w === 1 && minT > .272 && endStep < .6);
  if (!(minT > .272 && endStep < .6))
    console.log('  minT', minT.toFixed(4), 'endStep', endStep.toFixed(3));
}
console.log(`heroFootplant: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
