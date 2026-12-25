// Drive86 lane HUMAN-HOOKS: freeze/stage state + tick holds.
// Pure-math + wiring-text asserts only — deterministic staging, NOT
// punch/jump/crouch look or feel. Gate0 UNPASSED until Ratin drives
// real Chrome and the capture harness shoots the frozen frames.
// Run: node --experimental-strip-types src/camera/humanStage.test.ts
declare const process: { exit(code: number): never };
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { createHumanStage, jumpLiftForVy, applyPunchFreeze,
  applyGuardFreeze, applyJumpFreeze, applyCrouchFreeze,
  stagedNpcPose, reactKey, WHIFF_M, CONNECT_M, JUMP_VY,
  REACT_HOLD_T } from './humanStage.ts';
import { PUNCHES, createPunch, punchPose, punchBusy, hitReactPose }
  from '../world/punch.ts';
import { JUMP, jumpApexM, createJump, jumpPose, createCrouch,
  stepCrouch } from '../world/heroActions.ts';

let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else { fail++; console.log(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
};
const ok = (name: string, c: boolean, x = '') => {
  if (c) pass++; else { fail++; console.log(`FAIL ${name} ${x}`); }
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;
const throws = (name: string, fn: () => void) => {
  try { fn(); fail++; console.log(`FAIL ${name}: did not throw`); }
  catch { pass++; }
};

const st = createHumanStage();
eq('inactive snapshot', st.snapshot(), { active: false });
eq('inactive hold', st.hold(), null);
ok('inactive active()', !st.active());

// Contact defaults per punch.ts (drive82 spec, single source)
for (const [kind, spec] of Object.entries(PUNCHES)) {
  const s = st.freezePunch(kind as never);
  eq(`${kind} contact t`, [s.t, s.atContact], [spec.contactS, true]);
}
eq('jab reach honest', PUNCHES.jab.reachM, 1.05);
eq('hook t explicit', st.freezePunch('hook', 0.20).atContact, true);
eq('jab pre-contact', st.freezePunch('jab', 0.05).atContact, false);
throws('bad kind', () => st.freezePunch('uppercut' as never));
throws('t negative', () => st.freezePunch('jab', -0.01));
throws('t beyond cancel+0.2', () => st.freezePunch('jab', 0.41));
throws('t NaN', () => st.freezePunch('jab', NaN));

// Whiff/connect pair: only distance changes, expectReact flips
st.freezePunch('jab');
eq('whiff no react', st.stageNpc(WHIFF_M).expectReact, false);
eq('connect reacts', st.stageNpc(CONNECT_M).expectReact, true);
eq('freeze survives stageNpc', st.snapshot().mode, 'punch');
st.freezePunch('cross');
eq('npcDist survives freeze change', st.snapshot().npcDistM, CONNECT_M);
throws('npc too close', () => st.stageNpc(0.1));
throws('npc too far', () => st.stageNpc(9));
throws('npc NaN', () => st.stageNpc(NaN));

// Jump phases + apex-consistent lift
eq('extend', st.freezeJump(JUMP_VY.extend).phase, 'extend');
eq('apex', st.freezeJump(JUMP_VY.apex).phase, 'apex');
eq('brace', st.freezeJump(JUMP_VY.brace).phase, 'brace');
throws('vy absurd', () => st.freezeJump(99));
ok('apex lift = jumpApexM', near(jumpLiftForVy(0), jumpApexM()));
ok('extend/brace lifts symmetric',
  near(jumpLiftForVy(3.5), jumpLiftForVy(-3.5)));
ok('extend lift on ballistic arc',
  near(jumpLiftForVy(3.5), jumpApexM() - 3.5 * 3.5 / (2 * JUMP.g)));
ok('apex above extend', jumpLiftForVy(0) > jumpLiftForVy(3.5)
  && jumpLiftForVy(3.5) > 0);
eq('vy beyond v0 clamps to ground', jumpLiftForVy(6), 0);
ok('snapshot carries liftM',
  near(st.freezeJump(0).liftM!, jumpApexM()));

// Crouch + guard + clear
eq('crouch full', st.freezeCrouch().w, 1);
throws('crouch w>1', () => st.freezeCrouch(1.2));
eq('guard mode', st.freezeGuard().mode, 'guard');
eq('hold mirrors snapshot mode', st.hold()?.mode, 'guard');
eq('clear', st.clear(), { active: false });
eq('hold null after clear', st.hold(), null);

// ---- Tick holds: re-applying pins the channel (main.ts contract) --
// Punch FSM force: t/kind pinned across 120 held substeps, pose
// bit-identical, stamina untouched, no root step velocity applied
// by the hold itself (main.ts frozen branch skips pose.stepVel).
{
  const p = createPunch();
  const stam0 = p.stamina;
  let pose0 = '';
  for (let i = 0; i < 120; i++) {
    applyPunchFreeze(p, 'hook', PUNCHES.hook.contactS, true);
    const pose = punchPose(p, 0); // main passes fixed timeS frozen
    if (i === 0) pose0 = JSON.stringify(pose);
    if (JSON.stringify(pose) !== pose0) { ok('punch pose pinned', false); break; }
    if (i === 119) ok('punch pose pinned 120 substeps', true);
  }
  eq('punch FSM pinned', [p.active, p.t, p.contactFired, p.contactHit],
    ['hook', PUNCHES.hook.contactS, true, true]);
  ok('punchBusy while frozen', punchBusy(p));
  eq('stamina untouched by staging', p.stamina, stam0);
  ok('contact pose guardW=1', punchPose(p, 0).guardW === 1);
  // Pre-contact freeze: contact not fired, hit unknown.
  applyPunchFreeze(p, 'jab', 0.05, null);
  eq('pre-contact freeze', [p.contactFired, p.contactHit], [false, null]);
  // Whiff vs connect shaping differs at same t past contact.
  applyPunchFreeze(p, 'jab', 0.18, false);
  const whiff = punchPose(p, 0).armL.lift;
  applyPunchFreeze(p, 'jab', 0.18, true);
  ok('whiff/connect pose shaping differs',
    punchPose(p, 0).armL.lift !== whiff);
}
// Guard hold: gw pinned 1, no strike.
{
  const p = createPunch();
  applyPunchFreeze(p, 'cross', PUNCHES.cross.contactS, true);
  applyGuardFreeze(p);
  eq('guard clears strike', [p.active, p.t], [null, 0]);
  ok('guardW pinned 1', punchPose(p, 0).guardW === 1
    && punchPose(p, 99).guardW === 1);
}
// Jump lift pin: vy/lift/y pinned, pose pitch sign by phase.
{
  const j = createJump(10);
  const lift = applyJumpFreeze(j, JUMP_VY.extend, 10);
  eq('jump extend pinned', [j.air, j.vy, j.y], [true, 3.5, 10 + lift]);
  ok('extend pitch > apex pitch',
    jumpPose(j).pitch > 0.10);
  applyJumpFreeze(j, JUMP_VY.apex, 10);
  ok('apex y = base+apexM', near(j.y, 10 + jumpApexM()));
  ok('apex pitch level', near(jumpPose(j).pitch, 0.10));
  applyJumpFreeze(j, JUMP_VY.brace, 10);
  ok('brace pitch < apex pitch', jumpPose(j).pitch < 0.10);
  ok('brace lift = extend lift', near(j.y - 10, lift));
  eq('no squash/buffer leak', [j.squashEased, j.buffer], [0, 0]);
}
// Crouch hold: amount pinned against stepCrouch decay attempts.
{
  const c = createCrouch();
  for (let i = 0; i < 60; i++) {
    stepCrouch(c, 1 / 60, false, true); // toggle-off decay pressure
    applyCrouchFreeze(c, 1);            // hold re-pins (main order:
  }                                     // hold replaces stepCrouch)
  eq('crouch pinned full', [c.amount, c.toggled], [1, true]);
  applyCrouchFreeze(c, 0.5);
  eq('crouch half', [c.amount, c.toggled], [0.5, false]);
}
// NPC stage pose: exact distance, facing hero, any heading.
for (const h of [0, Math.PI / 2, -2.1, 3.0]) {
  const q = stagedNpcPose(5, -7, h, CONNECT_M);
  ok(`npc dist exact h=${h.toFixed(2)}`,
    near(Math.hypot(q.x - 5, q.z + 7), CONNECT_M));
  // NPC forward (sin yaw, cos yaw) points back at the hero.
  const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
  ok(`npc faces hero h=${h.toFixed(2)}`,
    near(fx, (5 - q.x) / CONNECT_M, 1e-9)
    && near(fz, (-7 - q.z) / CONNECT_M, 1e-9));
}
// One-shot react key: stable while held, flips whiff->connect and
// on kind/t change, empty when not punching.
{
  const s2 = createHumanStage();
  eq('reactKey inactive', reactKey(s2.hold()), '');
  s2.stageNpc(WHIFF_M); s2.freezePunch('jab');
  const kWhiff = reactKey(s2.hold());
  eq('reactKey stable held', reactKey(s2.hold()), kWhiff);
  s2.stageNpc(CONNECT_M);
  ok('reactKey flips whiff->connect', reactKey(s2.hold()) !== kWhiff);
  const kConn = reactKey(s2.hold());
  s2.freezePunch('cross');
  ok('reactKey flips on kind', reactKey(s2.hold()) !== kConn);
  s2.freezeGuard();
  eq('reactKey empty on guard', reactKey(s2.hold()), '');
  // Held react pose at REACT_HOLD_T is the full snap, not zero.
  ok('react hold pose live',
    hitReactPose(REACT_HOLD_T, 1, 1).weight > 0.9);
}

// ---- main.ts wiring (text contract, carryWiring pattern) ----------
// The hooks must exist, be ?proof=1-gated, and the tick holds must
// be called from the punch/jump/crouch paths — a staging module
// nobody calls is the drive84/85 parked state this lane fixes.
{
  const main = readFileSync(join(dirname(fileURLToPath(import.meta.url)),
    '..', 'main.ts'), 'utf8');
  for (const hook of ['freezePunch', 'freezeGuard', 'freezeJump',
      'freezeCrouch', 'stageNpc', 'clearHumanStage'])
    ok(`__stage.${hook} wired`, main.includes(`${hook}:`));
  ok('hooks inside PROOF __stage block',
    main.includes('if (PROOF) (window as any).__stage'));
  for (const fn of ['applyPunchFreeze', 'applyGuardFreeze',
      'applyJumpFreeze', 'applyCrouchFreeze', 'stagedNpcPose'])
    ok(`${fn} called in main`, main.includes(`${fn}(`));
  ok('__state.humanStage exposed', main.includes('humanStage:'));
  ok('normal play hold is null-gated',
    main.includes('humanStage.hold()'));
}

console.log(`humanStage: ${pass} PASS ${fail} FAIL`);
process.exit(fail ? 1 : 0);
