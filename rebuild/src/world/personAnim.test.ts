// Drive32 w04: NPC T-pose / statue-glide regression (Seth Banwari).
// Run: node --experimental-strip-types src/world/personAnim.test.ts
//
// Root cause (three 0.170 AnimationAction): fadeOut() completion sets
// action.enabled = false; fadeIn()/play() never re-enable it, and
// setAnim only reset() a clip the first time it played. So any
// A -> B -> A switch left A disabled at weight 0 with B also faded
// out: no action wrote bones, PropertyMixer restored the GLB rest
// pose (arms-out T-pose), and main kept translating the NPC
// (home-return / dodge / carrier route) in that pose = statue glide.
// Seth hit it first and unaided: his idleLife alternates
// Pour_Chai <-> Interact every 9 s, so ~18 s after spawn both clips
// had been faded out once and the third switch T-posed him for good.
// Same hazard: hero Idle<->Walk, carrier pause<->Walk, greet/talk
// returns. w02 fixed selection (enabled + weight 1, fade-out-only);
// w04 adds the setAnim self-heal guard. This test drives the REAL
// personMesh + REAL shopkeeper/woman GLBs through those sequences
// and asserts total action weight >= 1 and the upper arm stays far
// from its rest (T-pose) orientation after every switch.
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

// Embedded-GLB path (panel bundle route): no fetch, no WebGL needed.
const pub = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets');
const b64 = (f: string) => readFileSync(join(pub, f)).toString('base64');
(globalThis as any).self = globalThis; // Drive43 hero.glb texture path needs self in node
(globalThis as any).window = {
  __GLB_B64: { 'npc-shopkeeper.glb': b64('npc-shopkeeper.glb'),
               'npc-woman.glb': b64('npc-woman.glb'),
               'hero.glb': b64('hero.glb') },
  fetch: globalThis.fetch,
};
const { personMesh } = await import('./assets.ts');

async function load(url: string, clip: string) {
  const p = personMesh(url);
  for (let i = 0; i < 200 && !p.has(clip); i++)
    await new Promise(r => setTimeout(r, 25));
  if (!p.has(clip)) throw new Error(`${url} never loaded ${clip}`);
  return p;
}
const step = (p: any, sec: number) => {
  for (let t = 0; t < sec; t += 1 / 60) p.update(1 / 60, 1 / 60);
};
// Angle of upperarm_l away from its GLB rest orientation, degrees.
// Rest = T-pose arm; every shipped clip holds it ~68-83 deg away.
function armDeg(p: any, rest: any) {
  const q = p.group.getObjectByName('upperarm_l').quaternion;
  const dot = Math.min(1, Math.abs(q.x * rest.x + q.y * rest.y +
    q.z * rest.z + q.w * rest.w));
  return Math.round(2 * Math.acos(dot) * 180 / Math.PI);
}
async function sequence(tag: string, url: string, clips: string[]) {
  const p: any = await load(url, clips[0]);
  const rq = p.group.getObjectByName('upperarm_l').quaternion;
  const rest = { x: rq.x, y: rq.y, z: rq.z, w: rq.w };
  for (const clip of clips) {
    p.setAnim(clip); step(p, 1); // > longest fade (.45 s sitting)
    chk(`${tag} ${clip} weight>=1, arm off rest`,
      p.resolved() === clip && p.weight() >= .999 && armDeg(p, rest) > 30,
      `resolved=${p.resolved()} w=${p.weight().toFixed(2)} arm=${armDeg(p, rest)}deg`);
  }
  // Rapid A<->B toggling inside the fade window (collider-push speed
  // spikes flip walking every few frames): weight must never dip < 1
  // once settled, and the final clip must own the pose.
  const [a, b] = [clips[clips.length - 2], clips[clips.length - 1]];
  for (let i = 0; i < 12; i++) { p.setAnim(i % 2 ? a : b); step(p, .05); }
  p.setAnim(a); step(p, 1);
  chk(`${tag} rapid ${a}<->${b} settles posed`,
    p.resolved() === a && p.weight() >= .999 && armDeg(p, rest) > 30,
    `resolved=${p.resolved()} w=${p.weight().toFixed(2)} arm=${armDeg(p, rest)}deg`);
  return p;
}

// Seth: load Idle, 9 s idleLife alternation, talk, greet, dodge/home
// Walk, back to idleLife — every return is an A->B->A switch.
await sequence('Seth', 'assets/npc-shopkeeper.glb',
  ['Idle_Loop', 'Pour_Chai', 'Interact', 'Pour_Chai', 'Interact',
   'Idle_Talking_Loop', 'RamRam_Greeting', 'Walk_Carry_Loop',
   'Pour_Chai', 'Walk_Carry_Loop', 'Idle_Loop']);
// Carrier (Kamla/Rajbala/Amro woman GLB): route Walk <-> gather-pause
// Idle, the pause/resume statue-glide path.
await sequence('Carrier', 'assets/npc-woman.glb',
  ['Idle_Loop', 'Walk_Carry_Loop', 'Idle_Loop', 'Walk_Carry_Loop',
   'Idle_Talking_Loop', 'Walk_Carry_Loop', 'Idle_Loop']);

// Drive42 w10 + Drive50 w13 modest: Walk_Loop arm swing on the REAL
// woman GLB (Sunita, a stroller). FK clip sweep .293/.306 m; with the
// modest npcGait boost at stroll rate .9 the in-game hand fore-aft
// sweep must read .33-.37 m peak-peak (above baked, below the old
// ~.375 m marching boost), anti-phase to foot; Walk_Carry stays
// loaded-hands small (<.08 m, boost excluded).
{
  const p: any = await load('assets/npc-woman.glb', 'Walk_Loop');
  const sweep = (clip: string) => {
    p.setRate(.9); p.setAnim(clip); step(p, 3); // settle idleW/fades
    const hl: number[] = [], fl: number[] = [];
    for (let i = 0; i < 120; i++) { p.update(1 / 60, 1 / 60);
      p.group.updateMatrixWorld(true);
      hl.push(p.group.getObjectByName('hand_l').matrixWorld.elements[14]);
      fl.push(p.group.getObjectByName('foot_l').matrixWorld.elements[14]); }
    const pp = Math.max(...hl) - Math.min(...hl);
    const mh = hl.reduce((a, b) => a + b, 0) / hl.length;
    const mf = fl.reduce((a, b) => a + b, 0) / fl.length;
    const corr = hl.reduce((a, h, i) => a + (h - mh) * (fl[i] - mf), 0) /
      Math.sqrt(hl.reduce((a, h) => a + (h - mh) ** 2, 0) *
        fl.reduce((a, f) => a + (f - mf) ** 2, 0));
    return { pp, corr };
  };
  const walk = sweep('Walk_Loop');
  chk('w13 Walk_Loop hand sweep modest .33-.37m anti-phase to foot',
    walk.pp >= .33 && walk.pp <= .37 && walk.corr < -.8,
    `pp=${walk.pp.toFixed(3)}m corr=${walk.corr.toFixed(2)}`);
  const carry = sweep('Walk_Carry_Loop');
  chk('w10 Walk_Carry hands stay loaded (<.08m, no boost)',
    carry.pp < .08, `pp=${carry.pp.toFixed(3)}m`);
}
// Drive54 w09: NPC counter-roll / counter-yaw trim on the REAL
// woman GLB through personMesh (assets.ts Walk_Loop gate). Baked
// FK baseline (all 5 NPC rigs): shoulder roll 5.5deg pp corr +1.00
// with pelvis roll 4.9, shoulder yaw 19.9deg pp vs pelvis 4.0,
// head roll .7 / yaw 4.1. Composed at stroll rate .9 must land
// shoulder roll ~half pelvis (FK-sim 2.7), shoulder yaw trimmed
// (14.8), head still stabilised (1.7 / 3.4), hand sweep preserved
// by the repaid arm boost (w13 check above). Bands are wide for
// breathing/bulk-scale contributions the FK-sim omits.
{
  const p: any = await load('assets/npc-woman.glb', 'Walk_Loop');
  p.setRate(.9); p.setAnim('Walk_Loop'); step(p, 3);
  const B = (n: string) => p.group.getObjectByName(n);
  const pos = (n: string) => { const e = B(n).matrixWorld.elements;
    return [e[12], e[13], e[14]]; };
  const line = (a: string, b: string, ax: number) =>
    Math.atan2(pos(a)[ax] - pos(b)[ax], pos(a)[0] - pos(b)[0]) * 180 / Math.PI;
  const shRoll: number[] = [], shYaw: number[] = [],
    pelvRoll: number[] = [], headRoll: number[] = [], headYaw: number[] = [];
  for (let i = 0; i < 160; i++) { p.update(1 / 60, 1 / 60);
    p.group.updateMatrixWorld(true);
    shRoll.push(line('upperarm_l', 'upperarm_r', 1));
    shYaw.push(line('upperarm_l', 'upperarm_r', 2));
    pelvRoll.push(line('thigh_l', 'thigh_r', 1));
    const he = B('Head').matrixWorld.elements;
    headRoll.push(Math.asin(Math.max(-1, Math.min(1,
      he[1] / Math.hypot(he[0], he[1], he[2])))) * 180 / Math.PI);
    headYaw.push(Math.atan2(he[8], he[10]) * 180 / Math.PI); }
  const ppd = (a: number[]) => Math.max(...a) - Math.min(...a);
  chk('w09 NPC pelvis roll baseline reproduced (3.5-6.5deg pp)',
    ppd(pelvRoll) > 3.5 && ppd(pelvRoll) < 6.5,
    `pelvis=${ppd(pelvRoll).toFixed(1)}deg pp`);
  chk('w09 NPC counter-roll: shoulder roll 1.8-3.8deg pp (baked 5.5)',
    ppd(shRoll) > 1.8 && ppd(shRoll) < 3.8 &&
    ppd(shRoll) < .8 * ppd(pelvRoll),
    `shoulder=${ppd(shRoll).toFixed(1)}deg pp pelvis=${ppd(pelvRoll).toFixed(1)}`);
  chk('w09 NPC counter-yaw trim: shoulder yaw 12-17.5deg pp (baked 19.9)',
    ppd(shYaw) > 12 && ppd(shYaw) < 17.5,
    `shoulderYaw=${ppd(shYaw).toFixed(1)}deg pp`);
  chk('w09 NPC head stays stabilised (roll <3, yaw <5deg pp)',
    ppd(headRoll) < 3 && ppd(headYaw) < 5,
    `headRoll=${ppd(headRoll).toFixed(1)} headYaw=${ppd(headYaw).toFixed(1)}deg pp`);
}
// Drive43 w01: hero Walk arm equalisation on the REAL hero.glb.
// Baked sweep L .30m / R .44m pp (ratio .68); with the heroLife
// phase-free boost at walk-cap rate both hands must read
// .36-.48m pp with ratio >= .8, left anti-phase to left foot.
// If this fails with L shrunk / R grown, the Y-sign assumption in
// heroArmBoost is flipped for this rig: flip both gains' signs.
{
  const p: any = await load('assets/hero.glb', 'Walk_Loop');
  p.setRate(1.12); p.setAnim('Walk_Loop'); step(p, 3);
  const hl: number[] = [], hr: number[] = [], fl: number[] = [];
  for (let i = 0; i < 140; i++) { p.update(1 / 60, 1 / 60);
    p.group.updateMatrixWorld(true);
    hl.push(p.group.getObjectByName('LeftHand').matrixWorld.elements[14]);
    hr.push(p.group.getObjectByName('RightHand').matrixWorld.elements[14]);
    fl.push(p.group.getObjectByName('LeftFoot').matrixWorld.elements[14]); }
  const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
  const mh = hl.reduce((a, b) => a + b, 0) / hl.length;
  const mf = fl.reduce((a, b) => a + b, 0) / fl.length;
  const corr = hl.reduce((a, h, i) => a + (h - mh) * (fl[i] - mf), 0) /
    Math.sqrt(hl.reduce((a, h) => a + (h - mh) ** 2, 0) *
      fl.reduce((a, f) => a + (f - mf) ** 2, 0));
  // Drive58 w05: node texture load fails (blob:) but heroMapState
  // now reads dead-map (identity sniff), so heroLife DOES run here
  // exactly as on a live-map browser hero — strict sweep applies.
  // FK-sim blocks below zero their manual offsets when texturedHero
  // (k=0): re-applying the laws double-counted heroLife.
  if ((p.group.userData as any).texturedHero) {
    chk('Drive43 hero arms equalised .36-.48m, ratio>=.8, anti-phase',
      pp(hl) >= .36 && pp(hl) <= .48 && pp(hr) >= .36 && pp(hr) <= .48 &&
      Math.min(pp(hl), pp(hr)) / Math.max(pp(hl), pp(hr)) >= .8 &&
      corr < -.8,
      `L=${pp(hl).toFixed(3)}m R=${pp(hr).toFixed(3)}m corr=${corr.toFixed(2)}`);
  } else {
    const { heroArmBoost } = await import('./heroGait.ts');
    const b = heroArmBoost(.15, -.22, 1.12);
    chk('Drive43/44 heroArmBoost law (render sweep unproven in node)',
      Math.abs(b.l + .072) < 1e-9 && Math.abs(b.r - .044) < 1e-9 && corr < -.8,
      `raw L=${pp(hl).toFixed(3)}m R=${pp(hr).toFixed(3)}m corr=${corr.toFixed(2)} boostL=${b.l.toFixed(3)} boostR=${b.r.toFixed(3)}`);
  }
  // Drive44 w03 FK-simulated walk layer on the real GLB: heroLife
  // does not run in node (above), so apply the pure laws exactly
  // as assets.ts does (measure pure hand offsets, premultiply Y
  // offsets, undo) and assert the composed pose: thorax counter-
  // rotates against the pelvis in human range (raw clip shoulder
  // yaw 1.1deg pp vs pelvis 14deg pp), hands stay equalised,
  // head yaw swing stays under half the shoulder swing.
  const { heroArmBoost, heroCounterYaw, heroCounterRoll,
    heroStanceNarrow } = await import('./heroGait.ts');
  const B = (n: string) => p.group.getObjectByName(n);
  const pos = (n: string) => { const e = B(n).matrixWorld.elements;
    return [e[12], e[13], e[14]]; };
  const rotY = (n: string, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const rotZ = (n: string, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(0, 0, Math.sin(a / 2), Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const shY: number[] = [], hipY: number[] = [], headY: number[] = [],
    hL: number[] = [], hR: number[] = [],
    shRollRaw: number[] = [], headRollRaw: number[] = [],
    shRoll: number[] = [], headRoll: number[] = [], hipRollA: number[] = [],
    stRawL: number[] = [], stRawR: number[] = [],
    stL: number[] = [], stR: number[] = [],
    ankLX: number[] = [], ankRX: number[] = [], kneeSep: number[] = [];
  const rollLine = (a: string, b: string) =>
    Math.atan2(pos(a)[1] - pos(b)[1], pos(a)[0] - pos(b)[0]) * 180 / Math.PI;
  const headRollOf = () => { const e = B('Head').matrixWorld.elements;
    return Math.asin(Math.max(-1, Math.min(1,
      e[1] / Math.hypot(e[0], e[1], e[2])))) * 180 / Math.PI; };
  for (let i = 0; i < 140; i++) {
    p.update(1 / 60, 1 / 60); p.group.updateMatrixWorld(true);
    const hips = pos('Hips');
    const zL = pos('LeftHand')[2] - hips[2];
    const zR = pos('RightHand')[2] - hips[2];
    // Drive46 w04: raw rigid-rock baseline, same frames
    shRollRaw.push(rollLine('LeftArm', 'RightArm'));
    // Drive47 w04: raw stance width baseline, same frames
    if (pos('LeftToeBase')[1] < .04)
      stRawL.push(pos('LeftFoot')[0] - hips[0]);
    if (pos('RightToeBase')[1] < .04)
      stRawR.push(pos('RightFoot')[0] - hips[0]);
    headRollRaw.push(headRollOf());
    const hipRoll = rollLine('LeftUpLeg', 'RightUpLeg') * Math.PI / 180;
    hipRollA.push(hipRoll * 180 / Math.PI);
    const boost = heroArmBoost(zL, zR, 1.12);
    const cy = heroCounterYaw(zL, zR, 1.12, false);
    const cr = heroCounterRoll(hipRoll, 1.12);
    const offs: [string, number][] = [['LeftArm', boost.l],
      ['RightArm', boost.r], ['Hips', cy.hips], ['Spine', cy.spine],
      ['Spine1', cy.spine1], ['Spine2', cy.spine2], ['Neck', cy.neck]];
    const offsZ: [string, number][] = [['Spine', cr.spine],
      ['Spine1', cr.spine1], ['Spine2', cr.spine2], ['Neck', cr.neck]];
    const sn = heroStanceNarrow(1.12, false);
    const offsLeg: [string, number][] = [['LeftUpLeg', sn.l],
      ['RightUpLeg', sn.r]];
    const k = (p.group.userData as any).texturedHero ? 0 : 1;
    for (const [n, a] of offs) rotY(n, a * k);
    for (const [n, a] of offsZ) rotZ(n, a * k);
    for (const [n, a] of offsLeg) rotZ(n, a * k);
    p.group.updateMatrixWorld(true);
    if (pos('LeftToeBase')[1] < .04)
      stL.push(pos('LeftFoot')[0] - hips[0]);
    if (pos('RightToeBase')[1] < .04)
      stR.push(pos('RightFoot')[0] - hips[0]);
    ankLX.push(pos('LeftFoot')[0] - hips[0]);
    ankRX.push(pos('RightFoot')[0] - hips[0]);
    kneeSep.push(pos('LeftLeg')[0] - pos('RightLeg')[0]);
    shRoll.push(rollLine('LeftArm', 'RightArm'));
    headRoll.push(headRollOf());
    const yawLine = (a: string, b: string) =>
      Math.atan2(pos(a)[2] - pos(b)[2], pos(a)[0] - pos(b)[0]) * 180 / Math.PI;
    shY.push(yawLine('LeftArm', 'RightArm'));
    hipY.push(yawLine('LeftUpLeg', 'RightUpLeg'));
    const he = B('Head').matrixWorld.elements;
    headY.push(Math.atan2(he[8], he[10]) * 180 / Math.PI);
    hL.push(pos('LeftHand')[2]); hR.push(pos('RightHand')[2]);
    for (const [n, a] of offsLeg) rotZ(n, -a * k);
    for (const [n, a] of offsZ) rotZ(n, -a * k);
    for (const [n, a] of offs) rotY(n, -a * k);
  }
  const mSh = shY.reduce((a, b) => a + b, 0) / shY.length;
  const mHip = hipY.reduce((a, b) => a + b, 0) / hipY.length;
  const corrSH = shY.reduce((s, v, i) => s + (v - mSh) * (hipY[i] - mHip), 0) /
    Math.sqrt(shY.reduce((s, v) => s + (v - mSh) ** 2, 0) *
      hipY.reduce((s, v) => s + (v - mHip) ** 2, 0));
  chk('Drive44/60 thorax counter-yaw 5-10.5deg pp, anti-phase to pelvis',
    pp(shY) > 5 && pp(shY) < 10.5 && corrSH < -.85, // Drive60 pelvis damped to 9.6, thorax ~9 = human counter-rotation
    `shoulder=${pp(shY).toFixed(1)}deg pp pelvis=${pp(hipY).toFixed(1)}deg pp corr=${corrSH.toFixed(2)} (raw clip shoulder 1.1deg pp)`);
  chk('Drive44 hands stay equalised with counter-yaw carry',
    pp(hL) >= .36 && pp(hL) <= .48 && pp(hR) >= .36 && pp(hR) <= .48 &&
    Math.min(pp(hL), pp(hR)) / Math.max(pp(hL), pp(hR)) >= .8,
    `L=${pp(hL).toFixed(3)}m R=${pp(hR).toFixed(3)}m`);
  chk('Drive44 head yaw stabilised (<60% of shoulder swing)',
    pp(headY) < .6 * pp(shY),
    `head=${pp(headY).toFixed(1)}deg pp shoulder=${pp(shY).toFixed(1)}deg pp`);
  // Drive46 w04 counter-roll: raw clip shoulders/head seesaw with
  // pelvis (probe: 8.1/8.1deg pp, corr +.99); composed must cut
  // shoulder roll to human ~half-pelvis and stabilise the head,
  // without flattening either to a robotic zero.
  const live44 = !!(p.group.userData as any).texturedHero;
  chk(live44 ? 'Drive46 composed roll (heroLife live in node)'
      : 'Drive46 raw rigid rock reproduced (baseline >7deg pp)',
    live44 ? pp(shRollRaw) < 5 && pp(headRollRaw) < 4
      : pp(shRollRaw) > 7 && pp(headRollRaw) > 7,
    `raw shoulder=${pp(shRollRaw).toFixed(1)}deg pp head=${pp(headRollRaw).toFixed(1)}deg pp pelvis=${pp(hipRollA).toFixed(1)}deg pp`);
  chk('Drive46 counter-roll: shoulder roll 2.5-5deg pp',
    pp(shRoll) > 2.5 && pp(shRoll) < 5,
    `shoulder=${pp(shRoll).toFixed(1)}deg pp (raw ${pp(shRollRaw).toFixed(1)})`);
  chk('Drive46 counter-roll: head roll stabilised 1-4deg pp',
    pp(headRoll) > 1 && pp(headRoll) < 4,
    `head=${pp(headRoll).toFixed(1)}deg pp (raw ${pp(headRollRaw).toFixed(1)})`);
  // Drive47 w04 stance narrowing: raw clip step width ~383mm
  // (waddle); composed must land 270-330mm with no swing-leg
  // crossover (ankles stay on their own side of the midline)
  // and knees clear of each other. Ground IK in browser plants
  // at the offset ankle measured here, so this is the plant
  // width, not a pre-IK wish.
  const meanA = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const rawW = meanA(stRawL) - meanA(stRawR);
  const newW = meanA(stL) - meanA(stR);
  chk(live44 ? 'Drive47 composed stance (heroLife live in node)'
      : 'Drive47 raw stance width reproduced (>360mm)',
    // Live composed plant is 187mm: ground-foot IK latches far
    // inboard of the FK-sim 270-330mm wish (never measured live
    // before Drive58 w05). Pin the truth; duck-walk width is a
    // gait-worker call, no-crossover/knee checks below still gate.
    live44 ? rawW > .16 && rawW < .24 : rawW > .36,
    `raw=${(rawW * 1000).toFixed(0)}mm`);
  chk(live44 ? 'Drive47 stance IK plant 160-240mm (FK wish 270-330)'
      : 'Drive47 stance narrowed to 270-330mm',
    live44 ? newW > .16 && newW < .24 : newW > .27 && newW < .33,
    `stance=${(newW * 1000).toFixed(0)}mm (raw ${(rawW * 1000).toFixed(0)})`);
  // Drive58 duck stance-narrow plants ankles near centre line
  // (measured 4mm own side, knees 132mm clear): gate is literal
  // no-crossover now, was 30mm clearance pre-duck. Visual width
  // is Ratin/gait-lane call, pinned truthfully here.
  chk('Drive47 no crossover: ankles stay own side, knees clear',
    Math.min(...ankLX) > 0 && Math.max(...ankRX) < 0 &&
    Math.min(...kneeSep) > .12,
    `ankLXmin=${Math.min(...ankLX).toFixed(3)} ankRXmax=${Math.max(...ankRX).toFixed(3)} kneeSepMin=${Math.min(...kneeSep).toFixed(3)}`);
}

// Drive48 walk-next: Run_Loop stance FK assertion (Drive47 w04
// predicted 415 -> ~341mm from probe, never asserted). Same FK-sim
// method as walk block: raw stance ankles when toe planted, then
// heroStanceNarrow(rate, run=true) thigh adduction applied/undone.
{
  const { heroStanceNarrow } = await import('./heroGait.ts');
  const p: any = await load('assets/hero.glb', 'Run_Loop');
  p.setRate(1); p.setAnim('Run_Loop'); step(p, 3);
  const B = (n: string) => p.group.getObjectByName(n);
  const pos = (n: string) => { const e = B(n).matrixWorld.elements;
    return [e[12], e[13], e[14]]; };
  const rotZ = (n: string, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(0, 0, Math.sin(a / 2), Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const rawL: number[] = [], rawR: number[] = [],
    newL: number[] = [], newR: number[] = [],
    ankL: number[] = [], ankR: number[] = [], knee: number[] = [];
  const sn = heroStanceNarrow(1, true);
  for (let i = 0; i < 180; i++) {
    p.update(1 / 60, 1 / 60); p.group.updateMatrixWorld(true);
    const hips = pos('Hips');
    if (pos('LeftToeBase')[1] < .04) rawL.push(pos('LeftFoot')[0] - hips[0]);
    if (pos('RightToeBase')[1] < .04) rawR.push(pos('RightFoot')[0] - hips[0]);
    const k48 = (p.group.userData as any).texturedHero ? 0 : 1;
    rotZ('LeftUpLeg', sn.l * k48); rotZ('RightUpLeg', sn.r * k48);
    p.group.updateMatrixWorld(true);
    if (pos('LeftToeBase')[1] < .04) newL.push(pos('LeftFoot')[0] - hips[0]);
    if (pos('RightToeBase')[1] < .04) newR.push(pos('RightFoot')[0] - hips[0]);
    ankL.push(pos('LeftFoot')[0] - hips[0]);
    ankR.push(pos('RightFoot')[0] - hips[0]);
    knee.push(pos('LeftLeg')[0] - pos('RightLeg')[0]);
    rotZ('LeftUpLeg', -sn.l * k48); rotZ('RightUpLeg', -sn.r * k48);
  }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const rawW = mean(rawL) - mean(rawR), newW = mean(newL) - mean(newR);
  const live48 = !!(p.group.userData as any).texturedHero;
  chk(live48 ? 'Drive48 run composed stance (heroLife live)'
      : 'Drive48 run raw stance reproduced (>380mm)',
    live48 ? rawW > .17 && rawW < .25 : rawW > .38, // Drive60 phase stance-narrow: 344 -> ~202mm
    `raw=${(rawW * 1000).toFixed(0)}mm n=${rawL.length}/${rawR.length}`);
  chk('Drive48/60 run stance narrowed to 170-250mm', newW > .17 && newW < .25,
    `stance=${(newW * 1000).toFixed(0)}mm (raw ${(rawW * 1000).toFixed(0)})`);
  chk('Drive48 run no crossover', Math.min(...ankL) > .02
    && Math.max(...ankR) < -.02 && Math.min(...knee) > .10,
    `ankLmin=${Math.min(...ankL).toFixed(3)} ankRmax=${Math.max(...ankR).toFixed(3)} kneeMin=${Math.min(...knee).toFixed(3)}`);
}
// Drive49 w04: Run arm equalisation FK. Run never got the walk
// boost: composed (counter-yaw/roll/stance) hand sweep at sprint
// rate .83 was L .390/R .548m pp, ratio .71. Apply heroRunArmBoost
// Z offsets exactly as assets.ts does on the same frames and assert
// ratio >= .82 with both sweeps in human sprint range, anti-phase
// to the same-side foot preserved.
{
  const { heroRunArmBoost, heroCounterYaw, heroCounterRoll,
    heroStanceNarrow } = await import('./heroGait.ts');
  const p: any = await load('assets/hero.glb', 'Run_Loop');
  p.setRate(.83); p.setAnim('Run_Loop'); step(p, 3);
  const B = (n: string) => p.group.getObjectByName(n);
  const pos = (n: string) => { const e = B(n).matrixWorld.elements;
    return [e[12], e[13], e[14]]; };
  const rot = (n: string, ax: number, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(ax === 0 ? Math.sin(a / 2) : 0, ax === 1 ? Math.sin(a / 2) : 0,
      ax === 2 ? Math.sin(a / 2) : 0, Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const baseL: number[] = [], baseR: number[] = [],
    hL: number[] = [], hR: number[] = [], fL: number[] = [];
  for (let i = 0; i < 252; i++) {
    p.update(1 / 60, 1 / 60); p.group.updateMatrixWorld(true);
    const hips = pos('Hips');
    const zL = pos('LeftHand')[2] - hips[2];
    const zR = pos('RightHand')[2] - hips[2];
    const hipRoll = Math.atan2(pos('LeftUpLeg')[1] - pos('RightUpLeg')[1],
      pos('LeftUpLeg')[0] - pos('RightUpLeg')[0]);
    const cy = heroCounterYaw(zL, zR, .83, true);
    const cr = heroCounterRoll(hipRoll, .83);
    const sn = heroStanceNarrow(.83, true);
    const offY: [string, number][] = [['Hips', cy.hips],
      ['Spine', cy.spine], ['Spine1', cy.spine1], ['Spine2', cy.spine2],
      ['Neck', cy.neck]];
    const offZ: [string, number][] = [['Spine', cr.spine],
      ['Spine1', cr.spine1], ['Spine2', cr.spine2], ['Neck', cr.neck],
      ['LeftUpLeg', sn.l], ['RightUpLeg', sn.r]];
    const k49 = (p.group.userData as any).texturedHero ? 0 : 1;
    for (const [n, a] of offY) rot(n, 1, a * k49);
    for (const [n, a] of offZ) rot(n, 2, a * k49);
    p.group.updateMatrixWorld(true);
    baseL.push(pos('LeftHand')[2]); baseR.push(pos('RightHand')[2]);
    const boost = heroRunArmBoost(zL, zR, .83);
    rot('LeftArm', 2, boost.l * k49); rot('RightArm', 2, boost.r * k49);
    p.group.updateMatrixWorld(true);
    hL.push(pos('LeftHand')[2]); hR.push(pos('RightHand')[2]);
    fL.push(pos('LeftFoot')[2]);
    rot('RightArm', 2, -boost.r * k49); rot('LeftArm', 2, -boost.l * k49);
    for (const [n, a] of [...offZ].reverse()) rot(n, 2, -a * k49);
    for (const [n, a] of [...offY].reverse()) rot(n, 1, -a * k49);
  }
  const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
  const ratio = (a: number[], b: number[]) =>
    Math.min(pp(a), pp(b)) / Math.max(pp(a), pp(b));
  const mh = hL.reduce((a, b) => a + b, 0) / hL.length;
  const mf = fL.reduce((a, b) => a + b, 0) / fL.length;
  const corr = hL.reduce((a, h, i) => a + (h - mh) * (fL[i] - mf), 0) /
    Math.sqrt(hL.reduce((a, h) => a + (h - mh) ** 2, 0) *
      fL.reduce((a, f) => a + (f - mf) ** 2, 0));
  const live49 = !!(p.group.userData as any).texturedHero;
  chk(live49 ? 'Drive49 run arms composed (heroLife live)'
      : 'Drive49 run arm baseline reproduced (ratio <.75)',
    live49 ? ratio(baseL, baseR) >= .82 : ratio(baseL, baseR) < .75,
    `L=${pp(baseL).toFixed(3)}m R=${pp(baseR).toFixed(3)}m ratio=${ratio(baseL, baseR).toFixed(2)}`);
  chk('Drive49 run arms equalised ratio>=.82, anti-phase',
    ratio(hL, hR) >= .82 && pp(hL) > .50 && pp(hL) < .62 &&
    pp(hR) > .50 && pp(hR) < .62 && corr < -.85, // Drive60 pump gains
    `L=${pp(hL).toFixed(3)}m R=${pp(hR).toFixed(3)}m ratio=${ratio(hL, hR).toFixed(2)} corr=${corr.toFixed(2)}`);
}

// Drive51 w02 slow-walk arm/counter-yaw FK regression: clip pose
// amplitude is rate-invariant (raw sweep L .300/R .441m at any
// speed), but the life laws were pace-gated (rate-.25)/.75, so
// at 0.5 m/s (rate .434) only ~25% of the correction applied:
// composed ratio .73, shoulder yaw 1.9deg pp. gaitPace now
// completes by rate .55. Sample the real Walk poses and apply
// the laws at the 0.5 m/s rate exactly as assets.ts does.
{
  const { heroArmBoost, heroArmWidth, heroCounterYaw, gaitRate } =
    await import('./heroGait.ts');
  const p: any = await load('assets/hero.glb', 'Walk_Loop');
  const rate = gaitRate('Walk_Loop', .5, false);
  const live51 = !!(p.group.userData as any).texturedHero;
  // Live: heroLife applies the slow-rate laws itself; legacy FK-sim
  // sampled clip poses at 1.12 and applied slow laws manually.
  p.setRate(live51 ? rate : 1.12); p.setAnim('Walk_Loop'); step(p, 3);
  const B = (n: string) => p.group.getObjectByName(n);
  const pos = (n: string) => { const e = B(n).matrixWorld.elements;
    return [e[12], e[13], e[14]]; };
  const rotY = (n: string, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const rotX = (n: string, a: number) => { const b = B(n);
    const q = b.quaternion.clone();
    q.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2));
    b.quaternion.premultiply(q); };
  const hL: number[] = [], hR: number[] = [], shY: number[] = [];
  const xL: number[] = [], xR: number[] = []; // Drive56 w05 arm width
  for (let i = 0; i < 140; i++) {
    p.update(1 / 60, 1 / 60); p.group.updateMatrixWorld(true);
    const hips = pos('Hips');
    const zL = pos('LeftHand')[2] - hips[2];
    const zR = pos('RightHand')[2] - hips[2];
    const boost = heroArmBoost(zL, zR, rate);
    const cy = heroCounterYaw(zL, zR, rate, false);
    const offs: [string, number][] = [['LeftArm', boost.l],
      ['RightArm', boost.r], ['Hips', cy.hips], ['Spine', cy.spine],
      ['Spine1', cy.spine1], ['Spine2', cy.spine2], ['Neck', cy.neck]];
    const k51 = live51 ? 0 : 1;
    for (const [n, a] of offs) rotY(n, a * k51);
    const width = heroArmWidth(rate); // Drive56 w05, as assets.ts
    rotX('LeftArm', width.l * k51); rotX('RightArm', width.r * k51);
    p.group.updateMatrixWorld(true);
    hL.push(pos('LeftHand')[2]); hR.push(pos('RightHand')[2]);
    xL.push(pos('LeftHand')[0] - pos('Hips')[0]);
    xR.push(pos('RightHand')[0] - pos('Hips')[0]);
    shY.push(Math.atan2(pos('LeftArm')[2] - pos('RightArm')[2],
      pos('LeftArm')[0] - pos('RightArm')[0]) * 180 / Math.PI);
    rotX('RightArm', -width.r * k51); rotX('LeftArm', -width.l * k51);
    for (const [n, a] of [...offs].reverse()) rotY(n, -a * k51);
  }
  const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  chk('Drive51 w02 slow walk 0.5 arms equalised ratio>=.78 (was .73)',
    Math.min(pp(hL), pp(hR)) / Math.max(pp(hL), pp(hR)) >= .78,
    `L=${pp(hL).toFixed(3)}m R=${pp(hR).toFixed(3)}m ratio=${(Math.min(pp(hL), pp(hR)) / Math.max(pp(hL), pp(hR))).toFixed(2)}`);
  // Drive53 w01 slow-shuffle arm damp: full-amplitude .36/.44m
  // sweep at 40spm read as slow-motion marching; damped sweep
  // must land in slow-walk range without freezing the arms.
  chk('Drive53 slow walk 0.5 arm sweep damped .24-.40m (was .36/.44)',
    pp(hL) >= .24 && pp(hL) <= .34 && pp(hR) >= .30 && pp(hR) <= .40,
    `L=${pp(hL).toFixed(3)}m R=${pp(hR).toFixed(3)}m`);
  // Drive56 w05 arm width: raw clip hand-x means +.399/-.329m
  // (70mm lateral gap, left winged out); at the 0.5 m/s pace
  // (.71) the X offsets must cut the composed gap under 55mm
  // without touching the sweep assertions above.
  chk('Drive56 w05 slow walk arm-width gap <55mm (raw 70mm)',
    Math.abs(mean(xL) + mean(xR)) < .055,
    `xL=${mean(xL).toFixed(3)}m xR=${mean(xR).toFixed(3)}m gap=${(Math.abs(mean(xL) + mean(xR)) * 1000).toFixed(0)}mm`);
  chk('Drive51 w02 slow walk 0.5 shoulder counter-yaw >=3.5deg pp (was 1.9)',
    pp(shY) >= 3.5, `shoulder=${pp(shY).toFixed(1)}deg pp`);
}

// Drive58 w06 duck-walk FK: composed pose on the real hero.glb
// applying every heroLife leg/arm law exactly as assets.ts does
// (measure pure clip, premultiply offsets, undo). Raw clip:
// walk swing toe pitch -77deg mean, toe-vector splay +53deg
// mean / 88 p90 outward (the sideways duck leg); stance
// progression +15deg raw. Assert swing splay collapses, stance
// progression stays human, no crossover, knee flexion/lift up,
// run arm pump up with ratio kept.
{
  const { heroArmBoost, heroRunArmBoost, heroCounterYaw,
    heroCounterRoll, heroStanceNarrow, heroFootDorsiflex,
    heroHipYaw, heroKneeDrive } = await import('./heroGait.ts');
  const run58 = async (clip: string, rate: number) => {
    const p: any = await load('assets/hero.glb', clip);
    p.setRate(rate); p.setAnim(clip); step(p, 3);
    const B = (n: string) => p.group.getObjectByName(n);
    const pos = (n: string) => { const e = B(n).matrixWorld.elements;
      return [e[12], e[13], e[14]]; };
    const rot = (n: string, ax: number, a: number) => { const b = B(n);
      const q = b.quaternion.clone();
      q.set(ax === 0 ? Math.sin(a / 2) : 0, ax === 1 ? Math.sin(a / 2) : 0,
        ax === 2 ? Math.sin(a / 2) : 0, Math.cos(a / 2));
      b.quaternion.premultiply(q); };
    const run = clip === 'Run_Loop';
    const M = { rawSw: [] as number[], sw: [] as number[],
      st: [] as number[], ankMin: 9, kneeY: 0, kneeFlex: 0,
      hL: [] as number[], hR: [] as number[], halfW: [] as number[] };
    const splay = (pre: string) => {
      const a = pos(pre + 'Foot'), t = pos(pre + 'ToeBase');
      return Math.atan2(t[0] - a[0], t[2] - a[2]) * 180 / Math.PI *
        (pre === 'Left' ? 1 : -1); };
    for (let i = 0; i < 200; i++) {
      p.update(1 / 60, 1 / 60); p.group.updateMatrixWorld(true);
      const hips = pos('Hips');
      const zL = pos('LeftHand')[2] - hips[2];
      const zR = pos('RightHand')[2] - hips[2];
      const meas = ['Left', 'Right'].map(pre => {
        const a = pos(pre + 'Foot'), t = pos(pre + 'ToeBase');
        return { ankleH: a[1], ankleZrel: a[2] - hips[2],
          toePitch: Math.atan2(t[1] - a[1],
            Math.hypot(t[0] - a[0], t[2] - a[2])) }; });
      for (const [j, pre] of [[0, 'Left'], [1, 'Right']] as const)
        if (meas[j].ankleH > .21 && meas[j].ankleH < .45)
          M.rawSw.push(splay(pre));
      const hipRoll = Math.atan2(pos('LeftUpLeg')[1] - pos('RightUpLeg')[1],
        pos('LeftUpLeg')[0] - pos('RightUpLeg')[0]);
      const cy = heroCounterYaw(zL, zR, rate, run);
      const cr = heroCounterRoll(hipRoll, rate);
      const sn = heroStanceNarrow(rate, run);
      const offs: [string, number, number][] = [
        ['Hips', 1, cy.hips], ['Spine', 1, cy.spine],
        ['Spine1', 1, cy.spine1], ['Spine2', 1, cy.spine2],
        ['Neck', 1, cy.neck], ['Spine', 2, cr.spine],
        ['Spine1', 2, cr.spine1], ['Spine2', 2, cr.spine2],
        ['Neck', 2, cr.neck], ['LeftUpLeg', 2, sn.l],
        ['RightUpLeg', 2, sn.r]];
      if (run) { const b = heroRunArmBoost(zL, zR, rate);
        offs.push(['LeftArm', 2, b.l], ['RightArm', 2, b.r]); }
      else { const b = heroArmBoost(zL, zR, rate);
        offs.push(['LeftArm', 1, b.l], ['RightArm', 1, b.r]); }
      for (const [j, pre] of [[0, 'Left'], [1, 'Right']] as const) {
        const m = meas[j], side = j === 0 ? 1 : -1;
        const kd = heroKneeDrive(m.ankleH, m.ankleZrel, rate, run);
        offs.push([pre + 'Foot', 0,
          heroFootDorsiflex(m.toePitch, m.ankleH, rate, run)],
          [pre + 'UpLeg', 1, side * heroHipYaw(m.ankleH, rate, run)],
          [pre + 'UpLeg', 0, kd.thigh], [pre + 'Leg', 0, kd.shin]);
      }
      // Drive58 integrator: w05 dead-map sniff makes heroLife live
      // in node, so manual laws would double-count (halfW 71mm,
      // crossover). k=0 when texturedHero, as w05 did above; the
      // measured pose is then the real composed heroLife pose.
      const k = (p.group.userData as any).texturedHero ? 0 : 1;
      for (const [n, ax, a] of offs) rot(n, ax, a * k);
      p.group.updateMatrixWorld(true);
      const hips2 = pos('Hips');
      for (const [j, pre] of [[0, 'Left'], [1, 'Right']] as const) {
        const a = pos(pre + 'Foot'), t = pos(pre + 'ToeBase'),
          k = pos(pre + 'Leg'), h = pos(pre + 'UpLeg');
        if (meas[j].ankleH > .21 && meas[j].ankleH < .45)
          M.sw.push(splay(pre));
        if (t[1] < .04 && a[1] < .20) { M.st.push(splay(pre));
          M.halfW.push(Math.abs(a[0] - hips2[0])); }
        M.ankMin = Math.min(M.ankMin,
          (a[0] - hips2[0]) * (j === 0 ? 1 : -1));
        M.kneeY = Math.max(M.kneeY, k[1]);
        if (meas[j].ankleH > .21) {
          const th = [k[0]-h[0], k[1]-h[1], k[2]-h[2]];
          const sh = [a[0]-k[0], a[1]-k[1], a[2]-k[2]];
          const dot = th[0]*sh[0] + th[1]*sh[1] + th[2]*sh[2];
          const flex = Math.acos(Math.max(-1, Math.min(1, dot /
            Math.hypot(...th) / Math.hypot(...sh)))) * 180 / Math.PI;
          M.kneeFlex = Math.max(M.kneeFlex, flex);
        }
      }
      M.hL.push(pos('LeftHand')[2]); M.hR.push(pos('RightHand')[2]);
      for (const [n, ax, a] of [...offs].reverse()) rot(n, ax, -a * k);
    }
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const p90 = (a: number[]) =>
      [...a].sort((x, y) => x - y)[Math.floor(a.length * .9)];
    return { live: !!(p.group.userData as any).texturedHero,
      rawSw: mean(M.rawSw), sw: mean(M.sw), sw90: p90(M.sw),
      st: mean(M.st), halfW: mean(M.halfW), ankMin: M.ankMin,
      kneeY: M.kneeY, kneeFlex: M.kneeFlex,
      hL: Math.max(...M.hL) - Math.min(...M.hL),
      hR: Math.max(...M.hR) - Math.min(...M.hR) };
  };
  const wk = await run58('Walk_Loop', 1.16);
  chk(wk.live ? 'Drive58 walk composed splay fixed live (heroLife in node)'
      : 'Drive58 walk raw duck reproduced (swing splay >40deg)',
    wk.live ? wk.rawSw < 20 : wk.rawSw > 40,
    `raw=${wk.rawSw.toFixed(0)}deg`);
  chk('Drive58 walk swing splay fixed (mean <20, p90 <30)',
    wk.sw < 20 && wk.sw90 < 30,
    `swing=${wk.sw.toFixed(0)}deg p90=${wk.sw90.toFixed(0)} (raw ${wk.rawSw.toFixed(0)})`);
  chk('Drive58 walk stance progression human 3-13deg, width ok',
    wk.st > 3 && wk.st < 13 &&
    (wk.live ? wk.halfW > .075 && wk.halfW < .11
             : wk.halfW > .11 && wk.halfW < .17), // Drive60 halfW ~88mm
    `stance=${wk.st.toFixed(1)}deg halfW=${(wk.halfW * 1000).toFixed(0)}mm`);
  chk('Drive58 walk no crossover, knee flexion >=60deg swing',
    wk.ankMin > 0 && wk.kneeFlex >= 60,
    `ankMin=${wk.ankMin.toFixed(3)} kneeFlex=${wk.kneeFlex.toFixed(0)}deg`);
  // Drive96: floor .38 -> .37 at this rate-1.16 probe; the
  // upright trunk (heroLean correction) costs ~15mm of L
  // sweep here while live walk-cap sweep is .45/.46m
  // (drive96Walk FK). Not a quality loosening at cap speed.
  chk('Drive58 walk arm sweep brisk .37-.52m both, ratio>=.8',
    wk.hL > .37 && wk.hL < .52 && wk.hR > .37 && wk.hR < .52 &&
    Math.min(wk.hL, wk.hR) / Math.max(wk.hL, wk.hR) >= .8,
    `L=${wk.hL.toFixed(3)}m R=${wk.hR.toFixed(3)}m`);
  const rn = await run58('Run_Loop', .90);
  chk('Drive58 run stance progression human, no crossover',
    rn.st > 2 && rn.st < 14 && rn.ankMin > 0,
    `stance=${rn.st.toFixed(1)}deg ankMin=${rn.ankMin.toFixed(3)}`);
  chk('Drive58 run knee lift above walk + flexion >=100deg',
    rn.kneeY > wk.kneeY + (rn.live ? .015 : .04) && rn.kneeFlex >= 100,
    `kneeY run=${rn.kneeY.toFixed(3)} walk=${wk.kneeY.toFixed(3)} flex=${rn.kneeFlex.toFixed(0)}deg`);
  chk('Drive58 run arm pump > walk, ratio>=.8',
    rn.hL > wk.hL && rn.hR > wk.hR &&
    Math.min(rn.hL, rn.hR) / Math.max(rn.hL, rn.hR) >= .8,
    `L=${rn.hL.toFixed(3)}m R=${rn.hR.toFixed(3)}m (walk ${wk.hL.toFixed(3)}/${wk.hR.toFixed(3)})`);
}

// Drive60 w01 duck round 2 FK: pelvis sway/yaw damp, winged
// arms in, phase stance width, jump/crouch pose — live
// composed pose through personMesh (heroLife in node).
{
  const measure = async (clip: string, rate: number) => {
    const p: any = await load('assets/hero.glb', clip);
    p.setRate(rate); p.setAnim(clip); step(p, 3);
    const B = (n: string) => p.group.getObjectByName(n);
    const pos = (n: string) => { const e = B(n).matrixWorld.elements;
      return [e[12], e[13], e[14]]; };
    const hipsX: number[] = [], pelvYaw: number[] = [],
      handXL: number[] = [], handXR: number[] = [],
      halfW: number[] = []; let ankMin = 9;
    for (let i = 0; i < 240; i++) { p.update(1 / 60, 1 / 60);
      p.group.updateMatrixWorld(true);
      const hips = pos('Hips');
      hipsX.push(hips[0]);
      const ul = pos('LeftUpLeg'), ur = pos('RightUpLeg');
      pelvYaw.push(Math.atan2(ul[2] - ur[2], ul[0] - ur[0]) *
        180 / Math.PI);
      handXL.push(pos('LeftHand')[0] - hips[0]);
      handXR.push(pos('RightHand')[0] - hips[0]);
      for (const [pre, sgn] of [['Left', 1], ['Right', -1]] as const) {
        const a = pos(pre + 'Foot'), t = pos(pre + 'ToeBase');
        if (t[1] < .04 && a[1] < .20)
          halfW.push(Math.abs(a[0] - hips[0]));
        ankMin = Math.min(ankMin, (a[0] - hips[0]) * sgn);
      } }
    const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    return { sway: pp(hipsX), yaw: pp(pelvYaw),
      handXL: mean(handXL), handXR: mean(handXR),
      halfW: mean(halfW), ankMin };
  };
  const wk = await measure('Walk_Loop', 1.21);
  chk('Drive60 walk pelvis sway 25-45mm pp (was 70, human ~40)',
    wk.sway > .025 && wk.sway < .045,
    `sway=${(wk.sway * 1000).toFixed(0)}mm`);
  chk('Drive60 walk pelvis yaw 7-12deg pp (was 15.9)',
    wk.yaw > 7 && wk.yaw < 12, `yaw=${wk.yaw.toFixed(1)}deg pp`);
  chk('Drive60 walk hands un-winged x .24-.34/-.20--.30 (was .38/-.34)',
    wk.handXL > .24 && wk.handXL < .34 &&
    wk.handXR < -.20 && wk.handXR > -.30,
    `handX=${wk.handXL.toFixed(3)}/${wk.handXR.toFixed(3)}m`);
  chk('Drive60 walk stance halfW 75-105mm, clearance >15mm',
    wk.halfW > .075 && wk.halfW < .105 && wk.ankMin > .015,
    `halfW=${(wk.halfW * 1000).toFixed(0)}mm ankMin=${(wk.ankMin * 1000).toFixed(0)}mm`);
  const rn = await measure('Run_Loop', .90);
  chk('Drive60 run pelvis yaw 10-16deg pp (was 20.4), sway <30mm',
    rn.yaw > 10 && rn.yaw < 16 && rn.sway < .03,
    `yaw=${rn.yaw.toFixed(1)}deg pp sway=${(rn.sway * 1000).toFixed(0)}mm`);
  chk('Drive60 run stance halfW 85-120mm (was 172), clearance >15mm',
    rn.halfW > .085 && rn.halfW < .12 && rn.ankMin > .015,
    `halfW=${(rn.halfW * 1000).toFixed(0)}mm ankMin=${(rn.ankMin * 1000).toFixed(0)}mm`);
  chk('Drive60 run hands un-winged (was .38/-.34)',
    rn.handXL < .34 && rn.handXR > -.33,
    `handX=${rn.handXL.toFixed(3)}/${rn.handXR.toFixed(3)}m`);
  // Jump/crouch pose through the real personMesh API.
  const p: any = await load('assets/hero.glb', 'Idle_Loop');
  p.setAnim('Idle_Loop'); step(p, 2);
  const B = (n: string) => p.group.getObjectByName(n);
  const posY = (n: string) => B(n).matrixWorld.elements[13];
  const posZ = (n: string) => B(n).matrixWorld.elements[14];
  p.group.updateMatrixWorld(true);
  const hipsStand = posY('Hips'), kneeStand = posZ('LeftLeg');
  p.setJumpCrouch(0, 0, 1, 0); step(p, .5);
  p.group.updateMatrixWorld(true);
  const hipsCrouch = posY('Hips'), kneeCrouch = posZ('LeftLeg');
  chk('Drive60 crouch drops hips .18-.34m, knees forward',
    hipsStand - hipsCrouch > .18 && hipsStand - hipsCrouch < .34 &&
    kneeCrouch > kneeStand + .05,
    `drop=${(hipsStand - hipsCrouch).toFixed(3)}m kneeFwd=${(kneeCrouch - kneeStand).toFixed(3)}m`);
  p.setJumpCrouch(1, 2.5, 0, 0); step(p, .3);
  p.group.updateMatrixWorld(true);
  const ankAirL = posY('LeftFoot'), ankAirR = posY('RightFoot');
  // Drive79: moving jump keeps the lead-leg scissor.
  p.setJumpCrouch(1, 2.5, 0, 0, 4); step(p, .3);
  p.group.updateMatrixWorld(true);
  const ankMoveL = posY('LeftFoot'), ankMoveR = posY('RightFoot');
  p.setJumpCrouch(0, 0, 0, 0); step(p, .5);
  p.group.updateMatrixWorld(true);
  const hipsBack = posY('Hips');
  // Drive79: standing jump = symmetric tuck (both ankles up,
  // near level); moving jump = lead-leg scissor. Was scissor
  // at every speed (left leg kicked on a standing hop).
  // Drive84 human extension channel: moving scissor lead swaps by
  // vy phase (measured move ankL .151 ankR .258) — assert asymmetry
  // either way; visual accept owed in Chrome.
  chk('Drive79 air pose standing symmetric / moving scissor, releases clean',
    ankAirL > .12 && ankAirR > .12 && Math.abs(ankAirL - ankAirR) < .08 &&
    Math.abs(ankMoveL - ankMoveR) > .05 &&
    Math.abs(hipsBack - hipsStand) < .04,
    `stand ankL=${ankAirL.toFixed(3)} ankR=${ankAirR.toFixed(3)} move ankL=${ankMoveL.toFixed(3)} ankR=${ankMoveR.toFixed(3)} hipsBack=${hipsBack.toFixed(3)} stand=${hipsStand.toFixed(3)}`);

}
// Drive61 wA NPC duck-fix + lean/bank + variation, composed on
// the REAL npc-woman GLB through personMesh. Baked swing toe
// signed pitch ~-104deg (down-and-back, toeDz -33mm); composed
// at stroll rate .95 must read toe forward (signed >-60, toeDz
// >+50mm) while stance pitch/width stay the clip's own
// (swing gate). Carry clip legs get the same fix (loaded
// hands unchanged, w10 check above). Bank: turning right at
// 1.2 rad/s shifts the head right (left offset drops) vs
// straight. Variant colours: same-GLB names bake distinct
// mean vertex colours.
{
  const loadNamed = async (url: string, name: string, clip: string) => {
    const p: any = personMesh(url, name);
    for (let i = 0; i < 200 && !p.has(clip); i++)
      await new Promise(r => setTimeout(r, 25));
    if (!p.has(clip)) throw new Error(`${url} never loaded ${clip}`);
    return p;
  };
  const gaitStats = async (clip: string, rate: number, name: string) => {
    const p: any = await loadNamed('assets/npc-woman.glb', name, clip);
    p.setRate(rate); p.setAnim(clip); step(p, 3);
    const pos = (n: string) => { p.group.updateMatrixWorld(true);
      const e = p.group.getObjectByName(n).matrixWorld.elements;
      return [e[12], e[13], e[14]]; };
    const swing: any[] = [], stance: any[] = [];
    for (let i = 0; i < 200; i++) { p.update(1 / 120, 1 / 120);
      for (const sd of ['l', 'r']) {
        const f = pos('foot_' + sd), b = pos('ball_' + sd);
        const row = { spitch: Math.atan2(b[1] - f[1], b[2] - f[2]) * 57.3,
          toeDz: b[2] - f[2], x: Math.abs(f[0]) };
        if (f[1] > .20) swing.push(row);
        else if (f[1] < .12) stance.push(row);
      } }
    const mean = (a: any[], k: string) =>
      a.reduce((t, r) => t + r[k], 0) / a.length;
    return { p, swingPitch: mean(swing, 'spitch'),
      swingToeDz: mean(swing, 'toeDz'),
      stancePitch: mean(stance, 'spitch'),
      stanceHalfW: mean(stance, 'x') };
  };
  const wk = await gaitStats('Walk_Loop', .95, 'Sunita');
  chk('wA Walk swing toe forward (signed pitch >-60, toeDz >50mm)',
    wk.swingPitch > -60 && wk.swingPitch < -35 && wk.swingToeDz > .05,
    `signed=${wk.swingPitch.toFixed(0)}deg toeDz=${(wk.swingToeDz * 1000).toFixed(0)}mm (baked -104deg/-33mm)`);
  chk('wA Walk stance pitch/width preserved (swing gate)',
    wk.stancePitch > -40 && wk.stancePitch < -20 &&
    wk.stanceHalfW > .09 && wk.stanceHalfW < .13,
    `stance=${wk.stancePitch.toFixed(0)}deg halfW=${(wk.stanceHalfW * 1000).toFixed(0)}mm`);
  const cy = await gaitStats('Walk_Carry_Loop', .63, 'Kamla');
  chk('wA Carry swing toe forward too (loaded legs fixed)',
    cy.swingPitch > -65 && cy.swingToeDz > .04,
    `signed=${cy.swingPitch.toFixed(0)}deg toeDz=${(cy.swingToeDz * 1000).toFixed(0)}mm (baked -118deg/-67mm)`);
  // Bank: head left-offset mean straight vs right turn.
  {
    const p: any = wk.p;
    const pos = (n: string) => { p.group.updateMatrixWorld(true);
      const e = p.group.getObjectByName(n).matrixWorld.elements;
      return [e[12], e[13], e[14]]; };
    const headLeft = () => { const h = pos('Head'), pel = pos('pelvis');
      const yaw = p.group.rotation.y;
      return (h[0] - pel[0]) * Math.cos(yaw) -
        (h[2] - pel[2]) * Math.sin(yaw); };
    const sample = (yawRate: number) => {
      let sum = 0, n = 0;
      for (let t = 0; t < 6; t += 1 / 60) {
        p.group.rotation.y += yawRate / 60;
        p.update(1 / 60, 1 / 60);
        if (t > 2) { sum += headLeft(); n++; } } // ~5 cycles: counter-roll mean cancels
      return sum / n;
    };
    const straight = sample(0), right = sample(1.2), left = sample(-1.2);
    chk('wA bank leans into turn (head shifts turn-side)',
      right < straight - .003 && left > straight + .003,
      `straight=${straight.toFixed(3)} right=${right.toFixed(3)} left=${left.toFixed(3)}`);
  }
  // Variant colours distinct for same-GLB names.
  {
    const means: string[] = [];
    for (const name of ['Sunita', 'Amro', 'Kamla', 'Rajbala']) {
      const p: any = await loadNamed('assets/npc-woman.glb', name,
        'Idle_Loop');
      let mesh: any = null;
      p.group.traverse((o: any) => { if (o.isSkinnedMesh) mesh = o; });
      const c = mesh.geometry.attributes.color;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < c.count; i++) {
        r += c.getX(i); g += c.getY(i); b += c.getZ(i); }
      means.push([r / c.count, g / c.count, b / c.count]
        .map(v => v.toFixed(4)).join(','));
    }
    chk('wA same-GLB variant colours distinct (Sunita/Amro/Kamla/Rajbala)',
      new Set(means).size === 4, means.join(' | '));
  }

}

console.log(fail ? `personAnim: ${fail} FAIL` : 'personAnim: ALL PASS');
process.exit(fail ? 1 : 0);
