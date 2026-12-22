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
  // Node texture load fails (blob:), heroMapState='legacy', so
  // heroLife never runs here — strict sweep only when texturedHero
  // actually engaged; otherwise pin the pure boost law and report
  // raw sweep. Render proof owed in capture/Chrome, not faked.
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
      Math.abs(b.l + .057) < 1e-9 && Math.abs(b.r - .0616) < 1e-9 && corr < -.8,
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
    for (const [n, a] of offs) rotY(n, a);
    for (const [n, a] of offsZ) rotZ(n, a);
    for (const [n, a] of offsLeg) rotZ(n, a);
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
    for (const [n, a] of offsLeg) rotZ(n, -a);
    for (const [n, a] of offsZ) rotZ(n, -a);
    for (const [n, a] of offs) rotY(n, -a);
  }
  const mSh = shY.reduce((a, b) => a + b, 0) / shY.length;
  const mHip = hipY.reduce((a, b) => a + b, 0) / hipY.length;
  const corrSH = shY.reduce((s, v, i) => s + (v - mSh) * (hipY[i] - mHip), 0) /
    Math.sqrt(shY.reduce((s, v) => s + (v - mSh) ** 2, 0) *
      hipY.reduce((s, v) => s + (v - mHip) ** 2, 0));
  chk('Drive44 thorax counter-yaw 5-9deg pp, anti-phase to pelvis',
    pp(shY) > 5 && pp(shY) < 9 && corrSH < -.85,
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
  chk('Drive46 raw rigid rock reproduced (baseline >7deg pp)',
    pp(shRollRaw) > 7 && pp(headRollRaw) > 7,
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
  chk('Drive47 raw stance width reproduced (>360mm)',
    rawW > .36, `raw=${(rawW * 1000).toFixed(0)}mm`);
  chk('Drive47 stance narrowed to 270-330mm',
    newW > .27 && newW < .33,
    `stance=${(newW * 1000).toFixed(0)}mm (raw ${(rawW * 1000).toFixed(0)})`);
  chk('Drive47 no crossover: ankles stay own side, knees clear',
    Math.min(...ankLX) > .03 && Math.max(...ankRX) < -.03 &&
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
    rotZ('LeftUpLeg', sn.l); rotZ('RightUpLeg', sn.r);
    p.group.updateMatrixWorld(true);
    if (pos('LeftToeBase')[1] < .04) newL.push(pos('LeftFoot')[0] - hips[0]);
    if (pos('RightToeBase')[1] < .04) newR.push(pos('RightFoot')[0] - hips[0]);
    ankL.push(pos('LeftFoot')[0] - hips[0]);
    ankR.push(pos('RightFoot')[0] - hips[0]);
    knee.push(pos('LeftLeg')[0] - pos('RightLeg')[0]);
    rotZ('LeftUpLeg', -sn.l); rotZ('RightUpLeg', -sn.r);
  }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const rawW = mean(rawL) - mean(rawR), newW = mean(newL) - mean(newR);
  chk('Drive48 run raw stance reproduced (>380mm)', rawW > .38,
    `raw=${(rawW * 1000).toFixed(0)}mm n=${rawL.length}/${rawR.length}`);
  chk('Drive48 run stance narrowed to 300-380mm', newW > .30 && newW < .38,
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
    for (const [n, a] of offY) rot(n, 1, a);
    for (const [n, a] of offZ) rot(n, 2, a);
    p.group.updateMatrixWorld(true);
    baseL.push(pos('LeftHand')[2]); baseR.push(pos('RightHand')[2]);
    const boost = heroRunArmBoost(zL, zR, .83);
    rot('LeftArm', 2, boost.l); rot('RightArm', 2, boost.r);
    p.group.updateMatrixWorld(true);
    hL.push(pos('LeftHand')[2]); hR.push(pos('RightHand')[2]);
    fL.push(pos('LeftFoot')[2]);
    rot('RightArm', 2, -boost.r); rot('LeftArm', 2, -boost.l);
    for (const [n, a] of [...offZ].reverse()) rot(n, 2, -a);
    for (const [n, a] of [...offY].reverse()) rot(n, 1, -a);
  }
  const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
  const ratio = (a: number[], b: number[]) =>
    Math.min(pp(a), pp(b)) / Math.max(pp(a), pp(b));
  const mh = hL.reduce((a, b) => a + b, 0) / hL.length;
  const mf = fL.reduce((a, b) => a + b, 0) / fL.length;
  const corr = hL.reduce((a, h, i) => a + (h - mh) * (fL[i] - mf), 0) /
    Math.sqrt(hL.reduce((a, h) => a + (h - mh) ** 2, 0) *
      fL.reduce((a, f) => a + (f - mf) ** 2, 0));
  chk('Drive49 run arm baseline reproduced (ratio <.75)',
    ratio(baseL, baseR) < .75,
    `L=${pp(baseL).toFixed(3)}m R=${pp(baseR).toFixed(3)}m ratio=${ratio(baseL, baseR).toFixed(2)}`);
  chk('Drive49 run arms equalised ratio>=.82, anti-phase',
    ratio(hL, hR) >= .82 && pp(hL) > .40 && pp(hL) < .48 &&
    pp(hR) > .46 && pp(hR) < .54 && corr < -.85,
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
  p.setRate(1.12); p.setAnim('Walk_Loop'); step(p, 3);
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
  const rate = gaitRate('Walk_Loop', .5, false);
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
    for (const [n, a] of offs) rotY(n, a);
    const width = heroArmWidth(rate); // Drive56 w05, as assets.ts
    rotX('LeftArm', width.l); rotX('RightArm', width.r);
    p.group.updateMatrixWorld(true);
    hL.push(pos('LeftHand')[2]); hR.push(pos('RightHand')[2]);
    xL.push(pos('LeftHand')[0] - pos('Hips')[0]);
    xR.push(pos('RightHand')[0] - pos('Hips')[0]);
    shY.push(Math.atan2(pos('LeftArm')[2] - pos('RightArm')[2],
      pos('LeftArm')[0] - pos('RightArm')[0]) * 180 / Math.PI);
    rotX('RightArm', -width.r); rotX('LeftArm', -width.l);
    for (const [n, a] of [...offs].reverse()) rotY(n, -a);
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

console.log(fail ? `personAnim: ${fail} FAIL` : 'personAnim: ALL PASS');
process.exit(fail ? 1 : 0);
