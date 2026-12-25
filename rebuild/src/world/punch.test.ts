// punch.test.ts — Drive79 laneP punch FSM/pose/stamina/reaction.
// Run: node --experimental-strip-types src/world/punch.test.ts
declare const process: any;
import {
  COMBO, PUNCHES, STAMINA, createPunch, pressPunch, stepPunch,
  registerContact, punchPose, extensionAt, pickPunchTarget,
  hitReaction, hitReactPose, drainStamina, punchBusy,
} from './punch.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const run = (s: any, secs: number, hit: boolean | null = true) => {
  const evs: any[] = [];
  for (let t = 0; t < secs; t += DT) {
    const ev = stepPunch(s, DT); evs.push(ev);
    if (ev.contact && hit !== null) registerContact(s, hit);
  }
  return evs;
};

// --- combo order + contact once + cancel flow ---
{
  const s = createPunch();
  chk('press starts jab', pressPunch(s, true) === 'started'
    && s.active === 'jab');
  // mash during windup: buffers, does not restart/skip
  chk('early mash buffers only', pressPunch(s, true) === 'buffered'
    && s.active === 'jab');
  const evs = run(s, .5, true);
  chk('contact fired once for jab',
    evs.filter(e => e.contact === 'jab').length === 1);
  chk('buffered press cancels into cross', s.active === 'cross'
    || evs.some(e => e.started === 'cross'), String(s.active));
  run(s, .6, true);
  chk('cross ends, combo window open', !punchBusy(s)
    && s.comboWindow > 0);
  chk('press in window continues combo (hook)',
    pressPunch(s, true) === 'started' && s.active === 'hook');
  run(s, .8, true);
  pressPunch(s, true);
  chk('fourth is body finisher', s.active === 'body');
  run(s, .9, true);
  // after finisher, window press restarts at jab (idx clamped ->
  // startPunch via window keeps idx=3? no: idx stays 3, so the
  // next press must be a jab again)
  pressPunch(s, true);
  chk('combo wraps to jab after body', s.active === 'jab',
    String(s.active));
}
// --- combo lapse resets; refused gates ---
{
  const s = createPunch();
  pressPunch(s, true); run(s, .6, true);
  run(s, STAMINA.comboWindowS + .2, true);
  pressPunch(s, true);
  chk('lapsed window resets to jab', s.active === 'jab');
  const g = createPunch();
  chk('canPunch=false refuses, no state change',
    pressPunch(g, false) === 'refused' && !g.active
    && g.stamina === 100);
}
// --- whiff overextends, hit cancels sooner ---
{
  const timeToEnd = (hit: boolean) => {
    const s = createPunch(); pressPunch(s, true);
    let t = 0;
    while (s.active && t < 2) {
      const ev = stepPunch(s, DT); t += DT;
      if (ev.contact) registerContact(s, hit);
    }
    return t;
  };
  const hitT = timeToEnd(true), whiffT = timeToEnd(false);
  chk('whiff recovery longer than hit recovery',
    whiffT > hitT + .04, `${hitT.toFixed(2)} vs ${whiffT.toFixed(2)}`);
  chk('jab total under .55s even whiffed', whiffT < .55);
}
// --- stamina: cost, regen delay, exhaustion, tired slow/weak ---
{
  const s = createPunch();
  pressPunch(s, true);
  chk('jab costs stamina', s.stamina === 100 - PUNCHES.jab.stamina);
  run(s, .6, true);
  const before = s.stamina;
  run(s, .4, true); // inside regen delay tail + start of regen
  chk('regen resumes after delay', s.stamina > before,
    `${before} -> ${s.stamina.toFixed(1)}`);
  drainStamina(s, 95);
  chk('exhausted press refused with flash',
    pressPunch(s, true) === 'exhausted' && !s.active
    && s.exhaustedFlash > 0);
  run(s, 2, true);
  chk('stamina regen caps at max', s.stamina <= 100);
  const tired = createPunch(); tired.stamina = 30;
  pressPunch(tired, true);
  chk('tired punch slower + weaker',
    tired.speed === STAMINA.tiredSpeed
    && tired.powerScale === STAMINA.tiredPower);
  const p = punchPose(tired, 0);
  chk('tired guard hand sags', p.armR.lift < 1.25); // Drive81 FK guard lift
}
// --- pose: kinetic chain, guard, weight transfer, footwork ---
{
  const s = createPunch(); pressPunch(s, true); // jab
  run(s, PUNCHES.jab.contactS - DT, null);
  const atContact = punchPose(s, 1);
  chk('jab arm extended at contact', atContact.armL.flex < .35
    && atContact.armL.lift > 1.3,
    `flex ${atContact.armL.flex.toFixed(2)} lift ${atContact.armL.lift.toFixed(2)}`);
  chk('guard hand stays at chin during jab',
    atContact.armR.flex > 2.2 && atContact.armR.lift > 1.1); // Drive81 FK guard
  chk('head counter-yaws (eyes on target)',
    Math.sign(atContact.headYaw) !== Math.sign(atContact.shoulderYaw));
  chk('weight shifted to lead foot at contact',
    atContact.pelvisShiftM > .02 && atContact.kneeLead > .25);
  // hip leads shoulder: early in strike hip extension > shoulder
  const s2 = createPunch(); s2.idx = 1; s2.comboWindow = 1;
  pressPunch(s2, true); run(s2, .09, null); // cross mid-strike
  const mid = punchPose(s2, 1);
  chk('cross hip yaw leads shoulder yaw mid-strike',
    Math.abs(mid.hipYaw) / PUNCHES.cross.hipYaw
      > Math.abs(mid.shoulderYaw) / PUNCHES.cross.shoulderYaw - .35);
  chk('cross rear heel pivots', mid.heelRear > .5);
  // footwork: step velocity forward in strike, planted in recovery
  const s3 = createPunch(); pressPunch(s3, true);
  let stepDist = 0, recoveryVel = 0;
  for (let t = 0; t < .6; t += DT) {
    const ev = stepPunch(s3, DT);
    if (ev.contact) registerContact(s3, true);
    const pose = punchPose(s3, t);
    stepDist += pose.stepVelMps * DT;
    if (s3.active && s3.t > PUNCHES.jab.contactS + .05)
      recoveryVel = Math.max(recoveryVel, Math.abs(pose.stepVelMps));
  }
  chk('step-in integrates near stepM', stepDist > .08
    && stepDist < .30, stepDist.toFixed(3));
  chk('planted in recovery after a hit', recoveryVel < .02,
    recoveryVel.toFixed(3));
  // idle guard up then down
  const s4 = createPunch(); pressPunch(s4, true); run(s4, .6, true);
  chk('guard stays up after combo', punchPose(s4, 1).weight > .5);
  run(s4, 2, true);
  chk('guard lowers when idle', punchPose(s4, 1).weight === 0);
}
// --- extension curve shape ---
for (const kind of COMBO) {
  const spec = PUNCHES[kind];
  chk(`${kind} anticipation dips negative`,
    extensionAt(spec, spec.contactS * .22) < 0);
  chk(`${kind} full extension at contact`,
    Math.abs(extensionAt(spec, spec.contactS) - 1) < .05);
  const strikeT = spec.contactS * .55;
  const retractT = spec.durS - spec.contactS;
  chk(`${kind} retract slower than strike`, retractT > strikeT);
  chk(`${kind} back at guard by end`,
    Math.abs(extensionAt(spec, spec.durS)) < .05);
}
// --- Drive87 pose continuity: carryover blend + strike curve ---
{
  // Full combo (hit + whiff + tired): no channel teleports.
  // Pre-fix combo cancel snapped arm flex 2.25 rad in one frame
  // and tired punch-end snapped weight 1 -> .55.
  for (const [hit, stam] of [[true, 100], [false, 100],
      [true, 30]] as const) {
    const s = createPunch(); s.stamina = stam;
    let prev = punchPose(s, 0), maxW = 0, maxFlex = 0;
    pressPunch(s, true);
    for (let i = 0; i < 360; i++) {
      if (i % 20 === 10) pressPunch(s, true);
      const ev = stepPunch(s, DT);
      if (ev.contact) registerContact(s, hit);
      const p = punchPose(s, i * DT);
      maxW = Math.max(maxW, Math.abs(p.weight - prev.weight),
        Math.abs(p.hipYaw - prev.hipYaw),
        Math.abs(p.shoulderYaw - prev.shoulderYaw));
      maxFlex = Math.max(maxFlex,
        Math.abs(p.armL.flex - prev.armL.flex),
        Math.abs(p.armR.flex - prev.armR.flex));
      prev = p;
    }
    chk(`combo pose continuous hit=${hit} stam=${stam}`,
      maxW < .25 && maxFlex < .9, // blend/strike peak rates; pre-fix 1.0/2.25
      `w ${maxW.toFixed(3)} flex ${maxFlex.toFixed(3)}`);
  }
  // Strike launch is a velocity bell, not a teleport: first
  // 60Hz frame of extension is small, contact still full.
  for (const kind of COMBO) {
    const spec = PUNCHES[kind], w = spec.contactS * .25;
    chk(`${kind} strike launches gradually (Drive87)`,
      extensionAt(spec, w + DT) < .12
      && extensionAt(spec, spec.contactS) > .99,
      extensionAt(spec, w + DT).toFixed(3));
  }
  // Drive89: extension velocity continuous at contact and
  // hold-end (was linear hold: 0 -> -.97/s -> 0 jumps, jab).
  for (const kind of COMBO) {
    const spec = PUNCHES[kind], h = 1e-4;
    const holdEnd = spec.contactS
      + .18 * (spec.durS - spec.contactS);
    const slope = (t: number) =>
      (extensionAt(spec, t + h) - extensionAt(spec, t - h)) / (2 * h);
    chk(`${kind} extension velocity continuous contact/hold (Drive89)`,
      Math.abs(slope(spec.contactS)) < .05
      && Math.abs(slope(holdEnd)) < .05
      && Math.abs(extensionAt(spec, holdEnd) - .96) < 1e-9,
      `${slope(spec.contactS).toFixed(3)} ${slope(holdEnd).toFixed(3)}`);
  }
  // First punch from guard-down raises hands over the blend,
  // not in one frame; by contact the jab is extended.
  const s = createPunch(); pressPunch(s, true);
  chk('punch start poses from snapshot (no snap)',
    punchPose(s, 0).weight === 0);
  run(s, PUNCHES.jab.contactS, null);
  chk('jab extended at contact after blend-in',
    punchPose(s, 1).armL.flex < .35);
}
// --- target pick ---
{
  const cands = [
    { id: 'far', distM: 2.2, facingDot: 1, losClear: true },
    { id: 'side', distM: .85, facingDot: .45, losClear: true },
    { id: 'front', distM: .95, facingDot: .9, losClear: true },
    { id: 'walled', distM: .8, facingDot: 1, losClear: false },
  ];
  chk('jab picks front, ignores far/side/walled',
    pickPunchTarget(PUNCHES.jab, cands)?.id === 'front');
  chk('hook wider arc catches side target',
    pickPunchTarget(PUNCHES.hook,
      cands.filter(c => c.id !== 'front'))?.id === 'side');
  chk('out of reach = whiff', pickPunchTarget(PUNCHES.jab,
    [{ id: 'x', distM: 3, facingDot: 1, losClear: true }]) === null);
}
// --- NPC reaction scaling ---
{
  const jab = hitReaction(PUNCHES.jab, 1, 100, 1);
  const body = hitReaction(PUNCHES.body, 1, 100, 1);
  chk('body hits harder than jab', body.impulseMps > jab.impulseMps
    && body.composureLoss > jab.composureLoss
    && body.staggerS > jab.staggerS);
  const sucker = hitReaction(PUNCHES.cross, 1, 100, -1);
  const square = hitReaction(PUNCHES.cross, 1, 100, 1);
  chk('sucker punch worse than square', sucker.composureLoss
    > square.composureLoss);
  const elder = hitReaction(PUNCHES.body, 1, 100, 1, .35);
  chk('scaled (elder/seated) never downs, small impulse',
    !elder.down && elder.impulseMps < .9);
  let comp = 100, downAt = -1;
  for (let i = 0; i < 8; i++) {
    const r = hitReaction(PUNCHES[COMBO[i % 4]], 1, comp, .8);
    comp = r.composureAfter;
    if (r.down) { downAt = i; break; }
  }
  chk('full combo + repeat downs a villager (not one jab)',
    downAt >= 3 && downAt <= 7, `downAt ${downAt}`);
  const hurt = hitReaction(PUNCHES.hook, 1, 55, .8);
  chk('hurt villager flees before down', hurt.flee && !hurt.down);
  chk('hit-stop present but brief', jab.hitStopS > .02
    && body.hitStopS < .09);
}
// --- reaction pose spring ---
{
  const p0 = hitReactPose(0, 1, 1), p1 = hitReactPose(.09, 1, 1);
  const p2 = hitReactPose(.5, 1, 1), p3 = hitReactPose(1.2, 1, 1);
  chk('snap develops, not instant statue', Math.abs(p1.headPitch)
    > Math.abs(p0.headPitch));
  chk('hands come up to guard after snap', p2.armFlex > .6);
  chk('reaction ends clean', p3.weight === 0);
  chk('zero magnitude = no pose', hitReactPose(.1, 0, 1).weight === 0);
}
// Drive90: anticipation/step/bounce velocity continuity.
{
  const h = 1e-4;
  for (const kind of COMBO) {
    const spec = PUNCHES[kind], w = spec.contactS * .25;
    const d = (t: number) =>
      (extensionAt(spec, t + h) - extensionAt(spec, t - h)) / (2 * h);
    chk(`${kind} anticipation velocity zero at ends (Drive90)`,
      Math.abs(d(h)) < .2 && Math.abs(d(w - h)) < .2 // was 7.7/s
      && Math.abs(extensionAt(spec, w / 2) + .08) < .001,
      `d0 ${d(h).toFixed(3)} dw ${d(w - h).toFixed(3)}`);
    // Step-in integrates to exactly stepM, planted at contact.
    const s = createPunch(); s.idx = COMBO.indexOf(kind);
    s.comboWindow = 1; pressPunch(s, true);
    let dist = 0, peak = 0, atContact = -1;
    for (let t = 0; t < spec.contactS; t += h) {
      s.t = t; const v = punchPose(s, 0).stepVelMps;
      dist += v * h; peak = Math.max(peak, v);
    }
    s.t = spec.contactS; atContact = punchPose(s, 0).stepVelMps;
    chk(`${kind} step-in = stepM, planted at contact (Drive90)`,
      Math.abs(dist - spec.stepM) < .002 && atContact === 0
      && peak < 1.9 * spec.stepM / spec.contactS,
      `dist ${dist.toFixed(3)}/${spec.stepM} peak ${peak.toFixed(2)}`);
  }
  // Guard bounce smooth at its zero (was |sin| cusp).
  const s = createPunch(); s.guardT = 1;
  const b = (t: number) => punchPose(s, t).bounce;
  const t0 = Math.PI / 5.2;
  chk('guard bounce no cusp (Drive90)',
    Math.abs((b(t0 + h) - b(t0)) / h) < .01
    && Math.abs((b(t0) - b(t0 - h)) / h) < .01);
}
console.log(fail ? `${fail} FAILURES` : 'ALL PASS');
process.exit(fail ? 1 : 0);
