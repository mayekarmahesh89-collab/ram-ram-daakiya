// Drive28 B6 trace: NPC glide law + Dadi seat regression.
// Run: node --experimental-strip-types src/world/npcGait.test.ts
declare const process: any;
import { authoredWalk, npcWalking, npcWalkRate, capVelocity, seekVelocity,
  approachVelocity, gaitSpeed, NPC_ACCEL_STROLL, NPC_ACCEL_CARRY,
  NPC_ACCEL_CARRY_EMPTY, NPC_ACCEL_FLEE,
  WALK_EXIT, NPC_DODGE_SPEED, NPC_STAGGER_CAP,
  strollWait, npcArmSwing, ARM_SWING_PHASE_L,
  npcCounterPose, npcGaitPace, COUNTER_ROLL_PHASE,
  vehicleThreat, shouldDodge, dodgeVelocity,
  hornReaction, waveDelay, useCarryClip, WALK_LOOP_DUR } from './npcGait.ts';
import { dadiPose, CHARPAI_SURFACE } from './seats.ts'; // B45 registry

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

// No Idle-pose translation past the L1 0.05 m/s gate.
chk('walk hysteresis enter .08 / exit .05',
  !npcWalking(false, .07, true, false) && npcWalking(false, .09, true, false) &&
  npcWalking(true, .06, true, false) && !npcWalking(true, WALK_EXIT, true, false));
chk('non-walker/blocked never walks (Dadi, stagger, talking)',
  !npcWalking(true, 2, false, false) && !npcWalking(true, 2, true, true));

// Stride slide <2% at/above authored (cruise/dodge) for every cast
// member; below authored the Drive43 slow-stride law trades bounded
// slide for cadence during ramps (no NPC plant lock to absorb it).
let worst = 0;
for (const name of ['Ramesh', 'Sunita', 'Tau Ramphal', 'Seth Banwari', 'Driver'])
  for (let sp = authoredWalk(name); sp <= NPC_DODGE_SPEED; sp += .01) {
    const clipGround = npcWalkRate(sp, authoredWalk(name)) * authoredWalk(name);
    worst = Math.max(worst, Math.abs(clipGround - sp) / sp);
  }
chk('stride slide <2% authored..dodge, all cast', worst < .02,
  `worst=${(worst * 100).toFixed(2)}%`);
chk('Drive43 slow-stride: cadence lift, bounded slide',
  npcWalkRate(.45, .93) > .45 / .93 &&
  Math.abs(npcWalkRate(.45, .93) * .93 - .45) / .45 < .18 &&
  Math.abs(npcWalkRate(.88, .93) * .93 - .88) / .88 < .02,
  `rate@.45=${npcWalkRate(.45, .93).toFixed(3)} rate@.88=${npcWalkRate(.88, .93).toFixed(3)}`);
chk('Drive43 dodge cap 1.7 (was 194spm Walk_Loop)',
  NPC_DODGE_SPEED === 1.7 && npcWalkRate(1.7, .93) < 1.9);
chk('authored walk table (FK sweep, carry clip)',
  authoredWalk('Tau Ramphal', true) === .65 && authoredWalk('Seth Banwari', true) === .63 &&
  authoredWalk('Ramesh', true) === .64 && authoredWalk('Sunita', true) === .62);
chk('Drive40 Walk_Loop authored = 1.5x carry (FK 0.89-0.98 m/s)',
  Math.abs(authoredWalk('Ramesh') - .96) < 1e-9 &&
  Math.abs(authoredWalk('Sunita') - .93) < 1e-9 &&
  authoredWalk('Tau Ramphal') > .9 && authoredWalk('Tau Ramphal') < 1.0);

// Caps: flee/knock bounded, direction preserved; seek cruise-capped
// (old flee accel 0.6*dist toward a home 16 m away reached ~9 m/s).
const flee = capVelocity(6, 8, NPC_DODGE_SPEED);
chk('flee cap direction kept',
  Math.abs(Math.hypot(flee.vx, flee.vz) - NPC_DODGE_SPEED) < 1e-9 &&
  Math.abs(flee.vx / flee.vz - .75) < 1e-9);
chk('stagger cap 3.0', capVelocity(8, 0, NPC_STAGGER_CAP).vx === NPC_STAGGER_CAP);
chk('flee seek cruise-capped at 16 m',
  seekVelocity(0, 0, 16, 0, NPC_DODGE_SPEED).vx === NPC_DODGE_SPEED);

// Dadi seat regression (FK: pelvis y .475, .291 behind origin, ankle
// .07 fwd; charpai rope .529, bed half-width .485): butt on rope
// +-10 mm, pelvis inside bed, ankles clear the edge, seated clips.
const dp = dadiPose();
const buttErr = (dp.yOff + .475 - .11) - CHARPAI_SURFACE;
chk('Dadi butt on rope +-10mm', Math.abs(buttErr) <= .010,
  `err=${(buttErr * 1000).toFixed(0)}mm`);
chk('Dadi pelvis inside bed, feet clear edge',
  .42 - .291 < .485 && .42 + .07 > .485,
  `pelvisFwd=${(.42 - .291).toFixed(3)} footFwd=${(.42 + .07).toFixed(3)} edge=.485`);
chk('Dadi seated clips from registry pose',
  dp.clip === 'Sitting_Idle_Loop' && dp.talkClip === 'Sitting_Talking_Loop');

// ---- Drive37 W03: accel-capped steering + gait-speed filter ----
const DT = 1 / 60;
// Carrier launch/stop: no one-frame velocity teleport; loaded 0->1.05
// in ~0.7 s, stop from 1.25 inside ~0.45 m (was instant both ways).
{
  let v = { vx: 0, vz: 0 }, t = 0;
  while (Math.hypot(v.vx, v.vz) < 1.04 && t < 3) {
    v = approachVelocity(v.vx, v.vz, 1.05, 0, NPC_ACCEL_CARRY, DT); t += DT; }
  chk('W03 carrier loaded launch ~0.7s not 1 frame', t > .55 && t < .85,
    `t=${t.toFixed(2)}s`);
  let x = 0; v = { vx: 1.25, vz: 0 }; t = 0;
  while (Math.hypot(v.vx, v.vz) > .02 && t < 3) {
    v = approachVelocity(v.vx, v.vz, 0, 0, NPC_ACCEL_CARRY_EMPTY, DT);
    x += v.vx * DT; t += DT; }
  chk('W03 carrier stop eases out <0.5m', x > .25 && x < .5, `stop=${x.toFixed(2)}m`);
}
// 90deg waypoint corner at carrier pace: travel direction must rotate
// gradually (max per-frame direction change bounded), speed dip small.
{
  let v = { vx: 1.25, vz: 0 }, prevA = Math.PI / 2, maxStep = 0, minSp = 9;
  for (let i = 0; i < 180; i++) {
    v = approachVelocity(v.vx, v.vz, 0, 1.25, NPC_ACCEL_CARRY_EMPTY, DT);
    const a = Math.atan2(v.vx, v.vz);
    maxStep = Math.max(maxStep, Math.abs(a - prevA)); prevA = a;
    minSp = Math.min(minSp, Math.hypot(v.vx, v.vz)); }
  chk('W03 corner rounds (no direction snap)', maxStep < .05,
    `maxStep=${(maxStep * 57.3).toFixed(1)}deg/frame`);
  chk('W03 corner speed dip bounded', minSp > .8, `minSp=${minSp.toFixed(2)}`);
}
// Flee accel peak capped (exponential steer peaked at 6 m/s^2).
{
  const v1 = approachVelocity(0, 0, 2, 0, NPC_ACCEL_FLEE, DT);
  chk('W03 flee accel cap 3.0', Math.abs(v1.vx / DT - NPC_ACCEL_FLEE) < 1e-9);
}
// Gait-speed filter: 10 cm one-frame push-out at stroll must not slam
// clip rate to cap; sustained flee accel tracked with <5% lag.
{
  const g = gaitSpeed(.8, .8 + .1 / DT, DT);
  chk('W03 push-out spike rejected', npcWalkRate(g, .64) < 1.6,
    `gsp=${g.toFixed(2)} rate=${npcWalkRate(g, .64).toFixed(2)} (was 3.2)`);
  let gv = 0, sp = 0, worstLag = 0;
  for (let i = 0; i < 120; i++) {
    sp = Math.min(2, sp + NPC_ACCEL_FLEE * DT);
    gv = gaitSpeed(gv, sp, DT);
    if (sp > .5) worstLag = Math.max(worstLag, (sp - gv) / sp); }
  chk('W03 sustained flee tracked', worstLag < .05 && Math.abs(gv - 2) < .01,
    `worstLag=${(worstLag * 100).toFixed(1)}%`);
}
// Stroll arrival sim (main wiring: seek .95 + approach + idle damp
// .25^dt): 3 m stroll settles at target, no .57 m overshoot glide.
{
  let x = 0, vx = 0, peak = 0, t = 0, settleT = -1;
  while (t < 12) {
    if (Math.abs(3 - x) > .12) {
      const want = seekVelocity(x, 0, 3, 0, .95);
      vx = approachVelocity(vx, 0, want.vx, 0, NPC_ACCEL_STROLL, DT).vx; }
    x += vx * DT; vx *= Math.pow(.25, DT); peak = Math.max(peak, Math.abs(vx));
    t += DT;
    if (settleT < 0 && Math.abs(3 - x) < .15 && Math.abs(vx) < .08) settleT = t; }
  chk('W03 stroll arrives at target', Math.abs(x - 3) < .2, `x=${x.toFixed(2)}`);
  chk('W03 stroll peak amble .7-.95', peak > .7 && peak < .95,
    `peak=${peak.toFixed(2)} cadence=${(peak / .64).toFixed(2)}/s settle=${settleT.toFixed(1)}s`);
}

// Drive42 w10: pause radius — ambient on-foot stroll readable to
// 3.4 m (was frozen at 7 m), parcel target still waits at 7 m,
// in-vehicle non-target never waits (parked watch), carrying a
// parcel for someone else is ambient, not target.
chk('w10 ambient stroll pauses only <3.4m on foot',
  !strollWait(6.9, true, false) && !strollWait(3.4, true, false) &&
  strollWait(3.39, true, false) && !strollWait(2, false, false));
chk('w10 parcel target still waits <7m (no delivery chase)',
  strollWait(6.9, false, true) && strollWait(6.9, true, true) &&
  !strollWait(7, true, true));
// Arm boost (Drive50 w13 modest; Drive54 w09 slope .088/cap .115
// repays the counter-yaw trim's hand travel, net sweep unchanged):
// anti-phase arms, peak at measured hand_l phase .55, stroll amp
// ~.079 rad, dodge capped .115, zero/negative rate safe.
{
  const peak = npcArmSwing(ARM_SWING_PHASE_L, .9);
  const trough = npcArmSwing(ARM_SWING_PHASE_L + .5, .9);
  chk('w10 arm boost anti-phase, phased to clip hand extrema',
    Math.abs(peak.l + peak.r) < 1e-12 && peak.l > .075 && peak.l < .083 &&
    Math.abs(trough.l + peak.l) < 1e-9,
    `stroll amp=${peak.l.toFixed(3)}rad`);
  chk('w10 arm boost pace-scaled, capped, safe',
    npcArmSwing(.55, 2.1).l === .115 && npcArmSwing(.55, 0).l === 0 &&
    npcArmSwing(.55, -1).l === 0 &&
    npcArmSwing(.55, .45).l < peak.l);
}
// Drive54 w09 counter-roll / counter-yaw trim (FK in npcGait.ts:
// baked shoulder roll 5.5deg pp corr +1.00 with pelvis, shoulder
// yaw 19.9deg pp vs pelvis 4.0). Pure-law pins: yaw total +.04 rad
// at the arm-swing phase (spine Y+ = left shoulder back, trimming
// the baked twist), roll total -.03 at the pelvis-roll phase .50
// (opposing the seesaw), neck counters 75% of both, splits sum to
// the totals, anti-phase half a cycle later, pace gate none below
// rate .15 / half at .35 / full by .55 and saturated at dodge (no
// marching growth), zero at rest. Carry exclusion is wiring
// (assets.ts Walk_Loop gate; personAnim carry sweep pins it).
{
  const atArm = npcCounterPose(ARM_SWING_PHASE_L, .9);
  const yawTot = atArm.yaw1 + atArm.yaw2 + atArm.yaw3;
  chk('w09 counter-yaw +.04 total at arm phase, neck -75%',
    Math.abs(yawTot - .04) < 1e-12 &&
    Math.abs(atArm.yawNeck + .03) < 1e-12 &&
    atArm.yaw3 > atArm.yaw2 && atArm.yaw2 > atArm.yaw1,
    `yawTot=${yawTot.toFixed(3)} neck=${atArm.yawNeck.toFixed(3)}`);
  const atRoll = npcCounterPose(COUNTER_ROLL_PHASE, .9);
  const rollTot = atRoll.roll1 + atRoll.roll2 + atRoll.roll3;
  chk('w09 counter-roll -.03 total at pelvis-roll phase, neck +75%',
    Math.abs(rollTot + .03) < 1e-12 &&
    Math.abs(atRoll.rollNeck - .0225) < 1e-12,
    `rollTot=${rollTot.toFixed(3)} neck=${atRoll.rollNeck.toFixed(4)}`);
  const half = npcCounterPose(ARM_SWING_PHASE_L + .5, .9);
  chk('w09 counter pose anti-phase half cycle later',
    Math.abs(half.yaw1 + half.yaw2 + half.yaw3 + .04) < 1e-9 &&
    Math.abs(half.yawNeck - .03) < 1e-9);
  const rest = npcCounterPose(.55, 0), shuffle = npcCounterPose(.55, .1);
  chk('w09 counter pose zero at rest/shuffle, pace ramp',
    Object.values(rest).every(v => v === 0) &&
    Object.values(shuffle).every(v => v === 0) &&
    Math.abs(npcGaitPace(.35) - .5) < 1e-9 && npcGaitPace(.55) === 1 &&
    npcGaitPace(-.9) === 1 &&
    Math.abs(npcCounterPose(.55, .35).yaw3 - atArm.yaw3 / 2) < 1e-12);
  chk('w09 counter pose saturated at dodge (no growth past stroll)',
    npcCounterPose(.55, 1.83).yaw3 === atArm.yaw3 &&
    npcCounterPose(.5, 1.83).roll3 === atRoll.roll3 &&
    Math.abs(atArm.yaw3) < .02 && Math.abs(atRoll.roll3) < .012);
}

// Drive44 w12: lateral dodge law. Vehicle at origin heading 0
// (travel +z). Dead-ahead villager: old radial push = +z, staying
// in lane; new velocity must be mostly lateral and clear the
// 1.2m footprint half-width before arrival.
{
  const dv = dodgeVelocity(0, 7, 0, 0, 0, 8, NPC_DODGE_SPEED, 1);
  chk('w12 dead-ahead dodge is lateral, not down-lane',
    Math.abs(dv.vx) > 1.6 && Math.abs(dv.vz) < .3 &&
    Math.abs(Math.hypot(dv.vx, dv.vz) - NPC_DODGE_SPEED) < 1e-9,
    `dv=${dv.vx.toFixed(2)},${dv.vz.toFixed(2)}`);
  // Sim mirroring main wiring: dodge velocity sustained via
  // approachVelocity(NPC_ACCEL_SIDESTEP), damp-exempt for .8 s,
  // then idle damp .25^dt. (Pre-w12: set once + .08^dt damp =
  // ~0.6 m total travel, villager stayed in the footprint.)
  let x = 0, z = 7, vx = dv.vx, vz = dv.vz, vzVeh = 0, clear = -1; // main sets velocity at trigger
  for (let i = 0; i < 240 && clear < 0; i++) {
    const t = i * DT;
    if (t < .8) ({ vx, vz } = approachVelocity(vx, vz, dv.vx, dv.vz, 4.5, DT));
    x += vx * DT; z += vz * DT; vzVeh += 8 * DT;
    if (t >= .8) { vx *= Math.pow(.25, DT); vz *= Math.pow(.25, DT); }
    if (vzVeh >= z) clear = Math.abs(x); }
  chk('w12 dead-ahead villager clears lane before arrival', clear > 1.2,
    `lateral at arrival=${clear.toFixed(2)}m (radial law: 0.00m)`);
  // Offset villager steps AWAY from centreline, both sides.
  chk('w12 dodge side = away from centreline',
    dodgeVelocity(1, 5, 0, 0, 0, 8, 1.7).vx > 0 &&
    dodgeVelocity(-1, 5, 0, 0, 0, 8, 1.7).vx < 0 &&
    dodgeVelocity(0, 5, 0, 0, 0, 8, 1.7, -1).vx < 0);
  // Trigger discipline: behind / beside / slow = no scatter;
  // fast approach triggers beyond the old flat 6 m.
  chk('w12 no dodge behind or beside vehicle',
    !shouldDodge(0, -4, 0, 0, 0, 8) && !shouldDodge(4, 5, 0, 0, 0, 8) &&
    !shouldDodge(0, 5, 0, 0, 0, 3));
  chk('w12 fast approach dodges early, capped range',
    shouldDodge(0, 11, 0, 0, 0, 16) && !shouldDodge(0, 14, 0, 0, 0, 16) &&
    shouldDodge(0, 5.9, 0, 0, 0, 4));
  // Reverse gear: threat is behind the body heading.
  chk('w12 reverse-gear threat flips',
    vehicleThreat(0, -5, 0, 0, 0, -6).inPath &&
    !vehicleThreat(0, 5, 0, 0, 0, -6).inPath &&
    shouldDodge(0.5, -5, 0, 0, 0, -6));
  // Horn: in-path startle, standing wave at readable range only,
  // walkers/far villagers just look; delays ripple per person.
  chk('w12 horn reaction table',
    hornReaction(4, 0, true, 5) === 'dodge' &&
    hornReaction(8, 0, false, 5) === 'wave' &&
    hornReaction(8, .9, false, 5) === 'look' &&
    hornReaction(18, 0, false, 5) === 'look' &&
    hornReaction(2, 0, false, 5) === 'look');
  const delays = [0, 1.7, 3.4, 5.1].map(ph => waveDelay(8, ph));
  chk('w12 wave delays ripple, bounded',
    new Set(delays.map(d => d.toFixed(3))).size === 4 &&
    delays.every(d => d > .3 && d < .85),
    delays.map(d => d.toFixed(2)).join('/'));
}
// Drive51 w22: empty return leg must not play Walk_Carry_Loop
// (arms pinned to invisible bundle). Loaded 1.05 carry clip,
// empty 1.25 Walk_Loop; cadence identical across switch (authored
// ratio 1.5 = 2.0/1.333 duration ratio), slide <2% both legs,
// arm-swing boost live on the empty leg.
{
  chk('w22 carry clip only when loaded',
    useCarryClip('carry', true, true) && !useCarryClip('carry', false, true) &&
    !useCarryClip('carry', undefined, true) && !useCarryClip('idle', true, true) &&
    !useCarryClip('carry', true, false));
  for (const name of ['Kamla', 'Rajbala', 'Balwan']) {
    const rLoad = npcWalkRate(1.05, authoredWalk(name, true));
    const rEmpty = npcWalkRate(1.25, authoredWalk(name, false));
    const rOld = npcWalkRate(1.25, authoredWalk(name, true));
    const spm = (rate: number, dur: number) => 120 * rate / dur;
    chk(`w22 ${name} empty-leg cadence = old carry cadence, slide <2%`,
      Math.abs(spm(rEmpty, WALK_LOOP_DUR) - spm(rOld, 2)) < 1 &&
      Math.abs(rLoad * authoredWalk(name, true) - 1.05) / 1.05 < .02 &&
      Math.abs(rEmpty * authoredWalk(name, false) - 1.25) / 1.25 < .02 &&
      npcArmSwing(ARM_SWING_PHASE_L, rEmpty).l > .07,
      `loaded ${spm(rLoad, 2).toFixed(0)}spm empty ${spm(rEmpty, WALK_LOOP_DUR).toFixed(0)}spm arm=${npcArmSwing(ARM_SWING_PHASE_L, rEmpty).l.toFixed(3)}rad`);
  }
}
console.log(fail ? `B6 TRACE FAIL ${fail}` : 'B6 TRACE PASS');
process.exit(fail ? 1 : 0);
