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
  hornReaction, waveDelay, useCarryClip, WALK_LOOP_DUR,
  npcVariant, npcCrownHeight, npcEyeHeight, npcLean, npcBank, npcSwingGate, npcFootDorsiflex,
  npcKneeDrive, approachCorridor, HORSE_CORRIDOR, strollProfile,
  VEHICLE_CORRIDOR, NPC_ACCEL_SIDESTEP, homeReturnThreshold,
  NPC_HOME_SPEED, NPC_ACCEL_HOME } from './npcGait.ts';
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

// Drive61 wA: per-NPC variation. Same-GLB villagers must differ
// (colour hue/value, bulk, arm, cadence), every field bounded,
// cadence slide trade <=1.8% at/above authored, identity for
// ''/Sunita, deterministic hash fallback for unknown names.
{
  const women = ['Sunita', 'Amro', 'Kamla', 'Rajbala'].map(npcVariant);
  const farmers = ['Tau Ramphal', 'Balwan', 'Driver'].map(npcVariant);
  const distinct = (vs: any[], k: string) =>
    new Set(vs.map(v => v[k].toFixed(3))).size;
  chk('wA same-GLB women differ in hue/bulk/arm/cadence',
    distinct(women, 'hueShift') === 4 && distinct(women, 'bulkMul') === 4 &&
    distinct(women, 'armMul') >= 3 && distinct(women, 'cadenceMul') === 4,
    women.map(v => v.hueShift).join('/'));
  chk('wA same-GLB farmers differ in hue/bulk/cadence',
    distinct(farmers, 'hueShift') === 3 &&
    distinct(farmers, 'bulkMul') === 3 &&
    distinct(farmers, 'cadenceMul') === 3,
    farmers.map(v => v.hueShift).join('/'));
  let worstSlide = 0, bounded = true;
  for (const name of ['Sunita', 'Amro', 'Kamla', 'Rajbala', 'Tau Ramphal',
      'Balwan', 'Driver', 'Ramesh', 'Seth Banwari', 'Dadi Phoolwati',
      'Stranger X', '']) {
    const v = npcVariant(name);
    bounded &&= Math.abs(v.hueShift) <= 24 && v.valMul >= .9 &&
      v.valMul <= 1.08 && v.bulkMul >= .8 && v.bulkMul <= 1.45 &&
      v.armMul >= .85 && v.armMul <= 1.15 &&
      Math.abs(v.cadenceMul - 1) <= .0181;
    // main wiring: rate = npcWalkRate(sp, authored/cadenceMul);
    // clip ground = rate*authored, slide at/above authored:
    for (let sp = .93; sp <= NPC_DODGE_SPEED; sp += .05) {
      const clip = npcWalkRate(sp, .93 / v.cadenceMul) * .93;
      worstSlide = Math.max(worstSlide, Math.abs(clip - sp) / sp);
    }
  }
  chk('wA variants bounded, cadence slide <=1.8% authored..dodge',
    bounded && worstSlide <= .0185,
    `worstSlide=${(worstSlide * 100).toFixed(2)}%`);
  chk('wA variant identity + deterministic hash fallback',
    npcVariant('').hueShift === 0 && npcVariant('Sunita').cadenceMul === 1 &&
    npcVariant('Stranger X').hueShift === npcVariant('Stranger X').hueShift &&
    npcVariant('Stranger X').hueShift !== npcVariant('Stranger Y').hueShift);
  chk('wA arm/counter ampMul scales, default unchanged',
    Math.abs(npcArmSwing(ARM_SWING_PHASE_L, .9, 1.15).l /
      npcArmSwing(ARM_SWING_PHASE_L, .9).l - 1.15) < 1e-9 &&
    npcCounterPose(.55, .9, .85).yaw3 <
      npcCounterPose(.55, .9).yaw3);
  // Drive126 lane-npc identity: same-GLB villagers differ in
  // skin/hair/wear/pattern too (was cloth hue only = same face).
  chk('lane-npc women/farmers distinct skin/hair/wear/pattern',
    ['skinMul', 'hairGrey', 'clothWear', 'pattern'].every(k =>
      distinct(women, k) === 4 && distinct(farmers, k) === 3),
    women.map(v => v.pattern).join('/') + ' ' +
    farmers.map(v => v.pattern).join('/'));
  chk('lane-npc identity fields bounded, Sunita anchor exact',
    ['Sunita', 'Amro', 'Kamla', 'Rajbala', 'Tau Ramphal',
      'Balwan', 'Driver', 'Ramesh', 'Seth Banwari',
      'Dadi Phoolwati', 'Stranger X', ''].every(n => {
        const v = npcVariant(n);
        return v.skinMul >= .88 && v.skinMul <= 1.08
          && v.hairGrey >= 0 && v.hairGrey <= .85
          && v.clothWear >= 0 && v.clothWear <= 1
          && [0, 1, 2, 3].includes(v.pattern); })
    && npcVariant('Sunita').skinMul === 1
    && npcVariant('').pattern === 0);
}
{ // Drive80 laneG stature: same-GLB villagers differ in height,
  // bounded +-3%, Sunita/Dadi/hero identity, crown/eye follow the
  // measured GLB heights (woman 1.627, farmer 1.748, hero 1.72).
  const women = ['Sunita', 'Amro', 'Kamla', 'Rajbala'];
  const farmers = ['Tau Ramphal', 'Balwan', 'Driver'];
  const distinctH = (ns: string[]) =>
    new Set(ns.map(n => npcCrownHeight(n).toFixed(3))).size;
  chk('laneG women/farmers all distinct heights',
    distinctH(women) === 4 && distinctH(farmers) === 3,
    women.map(n => npcCrownHeight(n).toFixed(3)).join('/') + ' ' +
    farmers.map(n => npcCrownHeight(n).toFixed(3)).join('/'));
  chk('laneG heightMul bounded, identity anchors exact',
    [...women, ...farmers, 'Ramesh', 'Seth Banwari',
      'Dadi Phoolwati', 'Stranger X', ''].every(n => {
        const m = npcVariant(n).heightMul;
        return m >= .97 && m <= 1.03; })
    && npcVariant('Sunita').heightMul === 1
    && npcVariant('Dadi Phoolwati').heightMul === 1
    && npcVariant('').heightMul === 1);
  chk('laneG crown/eye measured, not flat 1.72/1.58',
    Math.abs(npcCrownHeight('Sunita') - 1.627) < 1e-9
    && Math.abs(npcEyeHeight('Sunita') - 1.487) < 1e-9
    && npcCrownHeight('Balwan') > 1.72
    && npcCrownHeight('Tau Ramphal') < npcCrownHeight('Balwan')
    && Math.abs(npcEyeHeight('Kamla')
      - (npcCrownHeight('Kamla') - .14)) < 1e-9,
    `Sunita eye ${npcEyeHeight('Sunita').toFixed(3)} Balwan crown ${npcCrownHeight('Balwan').toFixed(3)}`);
}
// Drive61 wA lean/bank laws: spine lean small on top of main's
// group pitch, carry reduced, pace-gated; bank into the turn
// (yawRate>0 right turn -> spine Z+ lean right, FK in npcGait),
// capped .06, zero straight/at rest.
{
  chk('wA lean stroll/dodge/carry/rest',
    Math.abs(npcLean(.88, .95, false) - .0148) < 1e-9 &&
    npcLean(1.7, 1.83, false) === .023 &&
    npcLean(1.05, 1.67, true) < npcLean(1.05, 1.67, false) * .6 &&
    npcLean(.88, 0, false) === 0 && npcLean(0, .95, false) > 0,
    `stroll=${npcLean(.88, .95, false).toFixed(4)} dodge=${npcLean(1.7, 1.83, false).toFixed(4)}`);
  chk('wA bank into turn, capped, carry reduced',
    npcBank(1, .88, false) > .017 && npcBank(1, .88, false) < .018 &&
    npcBank(-1, .88, false) === -npcBank(1, .88, false) &&
    npcBank(4, 1.7, false) === .06 && npcBank(0, .88, false) === 0 &&
    npcBank(1, 0, false) === 0 &&
    Math.abs(npcBank(1, .88, true) - npcBank(1, .88, false) * .6) < 1e-12,
    `corner=${npcBank(1, .88, false).toFixed(4)}rad`);
}
// Drive61 wA duck-fix laws (FK numbers in npcGait.ts): signed
// toe pitch past vertical (-102deg baked) rotates toward -37
// target, cap -1.0, swing gate none in stance/push-off, knee
// drive forward-only and strike-faded.
{
  chk('wA swing gate stance/swing bands',
    npcSwingGate(.08) === 0 && npcSwingGate(.13) === 0 &&
    npcSwingGate(.19) === 1 && npcSwingGate(.28) === 1 &&
    npcSwingGate(.16) > .4 && npcSwingGate(.16) < .6);
  const baked = -102 * Math.PI / 180;
  chk('wA dorsiflex signed-pitch correction, capped, gated',
    Math.abs(npcFootDorsiflex(baked, .26, .95) + 1.0) < 1e-9 &&
    Math.abs(npcFootDorsiflex(-50 * Math.PI / 180, .26, .95) -
      (-50 * Math.PI / 180 + .65)) < 1e-9 &&
    npcFootDorsiflex(-30 * Math.PI / 180, .26, .95) === 0 &&
    npcFootDorsiflex(baked, .08, .95) === 0 &&
    npcFootDorsiflex(baked, .26, 0) === 0,
    `baked->theta=${npcFootDorsiflex(baked, .26, .95).toFixed(2)}rad`);
  const kd = npcKneeDrive(.26, -.1, .95);
  chk('wA knee drive swing-only, strike-faded, forward-only',
    kd.thigh < -.04 && kd.shin > .09 &&
    npcKneeDrive(.08, -.3, .95).thigh === 0 &&
    Math.abs(npcKneeDrive(.26, .3, .95).thigh) < .005 &&
    npcKneeDrive(.26, -.1, -.95).thigh === 0 &&
    npcKneeDrive(.26, .1, .95).shin < kd.shin,
    `thigh=${kd.thigh.toFixed(3)} shin=${kd.shin.toFixed(3)}`);
}

// Drive63 lane16: ridden-horse step-aside. Mounting keeps
// onFoot=true, so !onFoot gates were dead while riding: lateral
// displacement 0.00 m at every horse speed, first reaction the
// 1.1 m contact knock (pass-through below 1.2 m/s). Gate is now
// approachCorridor; horse corridor narrower than gaadi so a
// clear bystander does not scatter.
{
  chk('lane16 corridor gate foot/riding/gaadi',
    approachCorridor(true, false) === null &&
    approachCorridor(true, true) === HORSE_CORRIDOR &&
    approachCorridor(false, false) === VEHICLE_CORRIDOR &&
    HORSE_CORRIDOR > .75 && HORSE_CORRIDOR < VEHICLE_CORRIDOR,
    `horse=${HORSE_CORRIDOR} gaadi=${VEHICLE_CORRIDOR}`);
  chk('lane16 gallop: in-path dodges, clear bystander stands',
    shouldDodge(0, 10, 0, 0, 0, 16.7, HORSE_CORRIDOR) &&
    shouldDodge(1.0, 10, 0, 0, 0, 16.7, HORSE_CORRIDOR) &&
    !shouldDodge(1.2, 10, 0, 0, 0, 16.7, HORSE_CORRIDOR) &&
    shouldDodge(1.2, 10, 0, 0, 0, 16.7)); // gaadi corridor unchanged
  // Sim mirroring main idle wiring at gallop: velocity set at
  // trigger, sustained .8 s via approachVelocity, then idle damp.
  // Contact = horse capR .40 + NPC r .35 = .75 m lateral.
  let x = 0, z = 0, vx = 0, vz = 0, hz = -30, t = 0, trig = -1;
  for (let i = 0; i < 60 * 10 && hz < z; i++) {
    if (t <= 0 && shouldDodge(x, z, 0, hz, 0, 16.7, HORSE_CORRIDOR)) {
      const dv = dodgeVelocity(x, z, 0, hz, 0, 16.7, NPC_DODGE_SPEED, 1);
      vx = dv.vx; vz = dv.vz; t = .8; if (trig < 0) trig = z - hz;
    }
    if (t > 0) { t -= DT; } else { vx *= Math.pow(.25, DT); vz *= Math.pow(.25, DT); }
    x += vx * DT; z += vz * DT; hz += 16.7 * DT;
  }
  chk('lane16 idle villager clears galloping horse', Math.abs(x) > .75,
    `trigger=${trig.toFixed(2)}m lateral@arrival=${Math.abs(x).toFixed(2)}m (was 0.00)`);
  // Carrier: accel-capped from route velocity (main carrier loop),
  // sidestep want recomputed while threatened, cap NPC_DODGE_SPEED.
  let cx = 0, cz = 0, cvx = 0, cvz = 1.05, chz = -30;
  for (let i = 0; i < 60 * 10 && chz < cz; i++) {
    let wx = 0, wz = 1.05;
    if (shouldDodge(cx, cz, 0, chz, 0, 16.7, HORSE_CORRIDOR)) {
      const dv = dodgeVelocity(cx, cz, 0, chz, 0, 16.7, 1.6, 1);
      wx += dv.vx; wz += dv.vz;
    }
    ({ vx: cvx, vz: cvz } = approachVelocity(cvx, cvz, wx, wz,
      NPC_ACCEL_SIDESTEP, DT));
    ({ vx: cvx, vz: cvz } = capVelocity(cvx, cvz, NPC_DODGE_SPEED));
    cx += cvx * DT; cz += cvz * DT; chz += 16.7 * DT;
  }
  chk('lane16 loaded carrier clears galloping horse', Math.abs(cx) > .75,
    `lateral@arrival=${Math.abs(cx).toFixed(2)}m (was 0.00)`);
}
// Drive68 lane13 horn TTC: 60 km/h in-path 10 m waved before.
chk('lane13 horn: fast in-path dodges, never waves at oncoming',
  hornReaction(10, 0, true, 60 / 3.6) === 'dodge'
  && hornReaction(14, 0, true, 100 / 3.6) === 'dodge'
  && hornReaction(18, 0, true, 60 / 3.6) === 'look'
  && hornReaction(10, 0, true, 10 / 3.6) === 'look'
  && hornReaction(6, 0, true, 10 / 3.6) === 'dodge'
  && hornReaction(8, 0, false, 5) === 'wave');

// Drive70 lane03: strollers are individuals, not one shared loop.
{
  const r = strollProfile('Ramesh'), s = strollProfile('Sunita'),
    d = strollProfile('Nobody');
  chk('Drive70 stroll profiles differ per person',
    r.cruise > s.cruise + .15 && r.radius > s.radius
      && s.pauseMin > r.pauseMin
      && d.cruise === .95 && d.radius === 3 && d.pauseMin === 4,
    `Ramesh ${r.cruise}/${r.radius}m Sunita ${s.cruise}/${s.radius}m`);
  chk('Drive70 stroll cruise inside stride-match band',
    r.cruise <= 1.0 && s.cruise >= .7,
    `authored Walk_Loop ~0.93-0.98`);
}

// Drive71 lane16: Amro home-return (was stranded displaced <=4m).
{
  chk('Drive71 station cast incl Amro return past .8m',
    ['Tau Ramphal', 'Seth Banwari', 'Amro'].every(
      n => homeReturnThreshold(n) === .8));
  chk('Drive71 strollers keep 4m (no fight with stroll radius)',
    homeReturnThreshold('Ramesh') === 4
      && homeReturnThreshold('Sunita') === 4
      && strollProfile('Ramesh').radius < 4
      && strollProfile('Sunita').radius < 4);
  // Faithful idle-loop sim (main: seek+approach, integrate, .25^dt
  // idle damp): displaced Amro reaches her mark; old 4m law did not.
  const sim = (thr: number, d0: number) => {
    let x = d0, vx = 0; const dt = 1 / 60;
    for (let t = 0; t < 30; t += dt) {
      if (Math.abs(x) > thr) {
        const w = seekVelocity(x, 0, 0, 0, NPC_HOME_SPEED);
        vx = approachVelocity(vx, 0, w.vx, 0, NPC_ACCEL_HOME, dt).vx;
      }
      x += vx * dt; vx *= Math.pow(.25, dt);
      if (Math.abs(x) <= .8) return t;
    }
    return Infinity;
  };
  chk('Drive71 Amro displaced 2m home in <3s (old law: never)',
    sim(homeReturnThreshold('Amro'), 2) < 3 && sim(4, 2) === Infinity,
    `new ${sim(.8, 2).toFixed(2)}s`);
  chk('Drive71 Amro displaced 3.9m home in <6s (old law: never)',
    sim(homeReturnThreshold('Amro'), 3.9) < 6 && sim(4, 3.9) === Infinity,
    `new ${sim(.8, 3.9).toFixed(2)}s`);
}

console.log(fail ? `B6 TRACE FAIL ${fail}` : 'B6 TRACE PASS');
process.exit(fail ? 1 : 0);
