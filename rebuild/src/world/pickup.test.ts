// Drive37 P01 pickup hand-IK tests. Run:
// node --experimental-strip-types pickup.test.ts
declare const process: any;
import {
  CLASSES, PickupFSM, boxGrips, carryCentreLocal, carryGripsLocal,
  carrySpeed, dist, elbowPole, grassGrip, handQuatForGrip,
  HANDOFF_S, handoffEase, len, lerp3, lerpAngle, liftCentre, lowerCentre, lowerYaw, measureGrip,
  palmBoxGapM, parcelClass, pickupDt, PICKUP_MAX_DT_S, pickupGate,
  preshapeW, putDownGate, StepIn, AlignTurn, stanceGateOpen,
  StanceStallWatch, STANCE_STALL_S, STANCE_HOLD_MAX_S,
  STEP_IN_MAX_MPS, STEP_IN_ACCEL_MPS2, STEP_IN_GATE_M,
  ALIGN_TURN_MAX_RADPS, ALIGN_TURN_ACCEL_RADPS2, ALIGN_GATE_RAD,
  quatMul, quatRotate, reachEase, solveTwoBone, topEdgeGrips,
  spinePitchDeg, stancePoint, sub, transitGrips, wrapAngle,
  spareParcelOnPickup, waitingParcelVisible, parcelDespawnOk,
  wristForGrip, ARM_REACH_M, MAX_REACH_FRAC, type GripFrame, type Vec3,
} from './pickup.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;

// --- class timing bands (T1 §8): sum of phases inside total band ---
for (const cls of ['A', 'B', 'C', 'D'] as const) {
  const c = CLASSES[cls];
  const total = c.alignS + c.reachS + c.graspS + c.liftS;
  chk(`${cls} total ${total.toFixed(2)}s in band ${c.totalS}`,
    total >= c.totalS[0] && total <= c.totalS[1]);
  chk(`${cls} grasp 0.12-0.20s`, c.graspS >= 0.12 && c.graspS <= 0.2);
}
chk('parcelKind map heavy=C fragile=A plain=B',
  parcelClass('heavy') === 'C' && parcelClass('fragile') === 'A'
  && parcelClass('') === 'B');

// --- grip frames: palm directions are the T1 §3 reads ---
const half: Vec3 = [0.17, 0.12, 0.06]; // shipped parcelMesh .34x.24x.12
const centre: Vec3 = [0, 0.5, 0];
const gA = boxGrips('A', centre, half, 0);
chk('A one hand, palm down', gA.length === 1 && near(gA[0].palmDir[1], -1));
const gB = boxGrips('B', centre, half, 0);
chk('B two hands palms inward',
  gB.length === 2 && gB[0].palmDir[0] < -0.99 && gB[1].palmDir[0] > 0.99);
const gC = boxGrips('C', centre, half, 0);
chk('C low side grips palms inward (cradle impossible, see pickup.ts)',
  gC.every(g => Math.abs(g.palmDir[0]) > 0.99
    && g.pos[1] < centre[1] - half[1] * 0.4));
// Carry poses must be reachable from bind shoulders at <=90% —
// authoring an impossible pose is how straight-arm carry shipped.
for (const cls of ['A', 'B', 'C', 'D'] as const) {
  for (const g of carryGripsLocal(cls, half)) {
    const shoulder: Vec3 = [g.side === 'L' ? 0.181 : -0.181, 1.329, 0];
    const frac = dist(shoulder, wristForGrip(g)) / ARM_REACH_M;
    chk(`carry ${cls}${g.side} reach ${(frac * 100).toFixed(0)}% <=90%`, frac <= 0.9);
  }
}
chk('grass D palm presses down on shoulder',
  near(grassGrip([0.24, 1.45, 0], 0).palmDir[1], -1));
chk('carry grips B palms inward in hero-local',
  carryGripsLocal('B', half)[0].palmDir[0] < -0.99);

// --- hand quaternion: measured palm/finger land on grip frame ---
// This is the anti-84° test: solve, then MEASURE from the resulting
// bone quaternion via the independent measureGrip path.
for (const [name, grips] of [['A', gA], ['B', gB], ['C', gC]] as const) {
  for (const g of grips) {
    const q = handQuatForGrip(g, g.side);
    const m = measureGrip(q, wristForGrip(g), g);
    chk(`${name}${g.side} palm err ${m.palmNormalErrDeg.toFixed(2)}deg <=15`,
      m.palmNormalErrDeg <= 15);
    chk(`${name}${g.side} palm centre err ${(m.palmCentreErrM * 1000).toFixed(1)}mm <=20`,
      m.palmCentreErrM <= 0.02);
    chk(`${name}${g.side} finger err ${m.fingerErrDeg.toFixed(2)}deg <=15`,
      m.fingerErrDeg <= 15);
  }
}
// Rotated parcel (yaw 70°) still solves.
for (const g of boxGrips('B', [3, 0.4, -2], half, 1.22)) {
  const m = measureGrip(handQuatForGrip(g, g.side), wristForGrip(g), g);
  chk(`yawed B${g.side} palm err ${m.palmNormalErrDeg.toFixed(2)}deg`,
    m.palmNormalErrDeg <= 15 && m.palmCentreErrM <= 0.02);
}
// ANTI-TAUTOLOGY: a hand rotated 84° about the finger axis (the
// Drive35/36 full-lock disease) MUST read ~84°, not ~0. If this
// ever passes at ~0 the measurement is measuring itself.
{
  const g = gB[0];
  const q = handQuatForGrip(g, g.side);
  const f = g.fingerDir, s = Math.sin(84 * Math.PI / 360);
  const roll: [number, number, number, number] =
    [f[0] * s, f[1] * s, f[2] * s, Math.cos(84 * Math.PI / 360)];
  const bad = quatMul(roll, q);
  const m = measureGrip(bad, wristForGrip(g), g);
  chk(`84deg-rolled palm measures ${m.palmNormalErrDeg.toFixed(0)}deg (not ~0)`,
    m.palmNormalErrDeg > 70);
}

// --- palm vs box surface: contact, gap, interpenetration ---
{
  const g = gB[0]; // left palm on left face
  chk('palm on face gap ~0', Math.abs(palmBoxGapM(g.pos, g, centre, half, 0)) < 0.002);
  const sunk: Vec3 = [g.pos[0] - 0.02, g.pos[1], g.pos[2]]; // 2cm into box (+x is inward for L? L face at +half)
  chk('palm sunk reads negative', palmBoxGapM(
    [centre[0] + half[0] - 0.02, g.pos[1], g.pos[2]], g, centre, half, 0) < -0.005);
  chk('palm 3cm off face reads +gap', palmBoxGapM(
    [centre[0] + half[0] + 0.03, g.pos[1], g.pos[2]], g, centre, half, 0) > 0.025);
  void sunk;
}

// --- two-bone IK: bone lengths preserved, elbow pole honoured ---
{
  const shoulder: Vec3 = [0.181, 1.329, 0];
  const target: Vec3 = [0.17, 0.98, 0.24]; // inside soft reach
  // Documented flaw: shipped b5CarryPose targets (±.17,.90,.29) sit
  // at ~95% of arm reach — near-straight arms while carrying.
  chk('shipped b5 carry target is hyperextended (>90% reach)',
    solveTwoBone(shoulder, [0.17, 0.9, 0.29],
      elbowPole(shoulder, 'L', 0)).reachFrac > 0.9);
  const r = solveTwoBone(shoulder, target, elbowPole(shoulder, 'L', 0));
  chk('upper arm length preserved', near(dist(shoulder, r.elbow), 0.271, 1e-9));
  chk('forearm length preserved', near(dist(r.elbow, r.wrist), 0.273, 1e-9));
  chk('wrist on target when in reach', dist(r.wrist, target) < 1e-9 && !r.clamped);
  chk('elbow below shoulder (no chicken wing)', r.elbow[1] < shoulder[1]);
  // Far target: clamped at 85% reach, flagged, never stretched.
  const far = solveTwoBone(shoulder, [0.18, 0.4, 1.4], elbowPole(shoulder, 'L', 0));
  chk('far target clamped+flagged', far.clamped
    && near(dist(shoulder, far.wrist), MAX_REACH_FRAC * ARM_REACH_M, 1e-9));
  chk('bone lengths still exact when clamped',
    near(dist(shoulder, far.elbow), 0.271, 1e-9)
    && near(dist(far.elbow, far.wrist), 0.273, 1e-9));
  // Ground parcel from stance: shoulder lowered by spine hinge is
  // the integrator's job; here assert raw geometry is honest — a
  // ground grip 0.52m ahead is OUT of 85% reach from an upright
  // shoulder, so the hinge/squat is load-bearing, not decoration.
  const ground = solveTwoBone(shoulder, [0.1, 0.12, 0.52], elbowPole(shoulder, 'L', 0));
  chk('ground grip unreachable upright (hinge required)', ground.clamped);
  // Spine hinge alone (shoulder ~0.95m) still cannot reach: a ground
  // class-C lift needs a deep squat, shoulder <=~0.58m (hips drop
  // ~0.4m + leg IK to planted feet). Adapter implements the squat.
  const hingeOnly = solveTwoBone([0.181, 0.95, 0.3], [0.1, 0.1, 0.45],
    elbowPole([0.181, 0.95, 0.3], 'L', 0));
  chk('hinge-only ground reach still clamped', hingeOnly.clamped);
  const squatShoulder: Vec3 = [0.181, 0.56, 0.38];
  const g2 = solveTwoBone(squatShoulder, [0.1, 0.1, 0.45],
    elbowPole(squatShoulder, 'L', 0));
  chk(`ground grip reachable in deep squat (frac ${g2.reachFrac.toFixed(2)})`, !g2.clamped);
}

// Ground C tilt-first: top-edge grips reachable from a deep-squat
// shoulder (~0.66m), low side grips are not (documented above).
{
  const squatShoulder: Vec3 = [0.181, 0.66, 0.35];
  for (const g of topEdgeGrips([0, 0.12, 0.45], [0.2, 0.12, 0.08], 0)) {
    const sh: Vec3 = [g.side === 'L' ? 0.181 : -0.181, 0.66, 0.35];
    const frac = dist(sh, wristForGrip(g)) / ARM_REACH_M;
    chk(`ground C top-edge ${g.side} reach ${(frac * 100).toFixed(0)}% <=90%`, frac <= 0.9);
  }
  void squatShoulder;
}

// --- gating (T1 §2/§9) ---
const gate = (o: Partial<Parameters<typeof pickupGate>[0]>) => pickupGate({
  distM: 0.8, facingDeg: 10, losClear: true, grounded: true,
  inVehicleOrDialogue: false, carrying: null, cls: 'B', ...o,
});
chk('gate ok in volume', gate({}).ok);
chk('gate no telekinetic grab at 2m', !gate({ distM: 2 }).ok
  && gate({ distM: 2 }).reason === 'Step closer');
chk('gate facing hemisphere', !gate({ facingDeg: 90 }).ok);
chk('gate hands full B blocks', gate({ carrying: 'B', cls: 'A' }).reason === 'Hands full');
chk('gate dual-A allowed', gate({ carrying: 'A', cls: 'A' }).ok);
chk('gate vehicle/dialogue silent', !gate({ inVehicleOrDialogue: true }).ok);
chk('putdown slope/occupied/reach',
  !putDownGate(30, false, 0.5).ok && !putDownGate(0, true, 0.5).ok
  && !putDownGate(0, false, 0.95).ok && putDownGate(5, false, 0.5).ok);

// --- stance + spine ---
{
  const s = stancePoint([0, 0, 2], [0, 0, 0], 'C');
  chk('stance 0.52m from object', near(Math.hypot(s.pos[0], s.pos[2]), 0.52, 1e-9));
  // Drive67 lane02: band edges smoothstep-blended (was 24-26deg
  // jumps at grip .85/.45); anchors + monotonicity + continuity.
  chk('spine pitch bands smoothed (Drive67)',
    spinePitchDeg(0.1) === 58 && spinePitchDeg(0.65) === 32
    && spinePitchDeg(1.0) === 8
    && spinePitchDeg(0.45) > 32 && spinePitchDeg(0.45) < 58
    && spinePitchDeg(0.85) > 8 && spinePitchDeg(0.85) < 32
    && [0.2, 0.4, 0.44, 0.46, 0.6, 0.84, 0.86, 1.0].every((h, i, a) =>
      i === 0 || spinePitchDeg(h) <= spinePitchDeg(a[i - 1]) + 1e-9)
    && Math.abs(spinePitchDeg(0.851) - spinePitchDeg(0.849)) < 0.6
    && Math.abs(spinePitchDeg(0.451) - spinePitchDeg(0.449)) < 0.6);
}

// --- easing / preshape ---
// Drive44 w04: smoothstep reach — zero end slopes (was easeOutQuart:
// ~14% of the reach in frame one, hand velocity 0->~6.6m/s), peak
// mid-reach, still decelerates into the grip.
chk('reach ease zero end slopes, peak mid, slow into grip',
  reachEase(1 / 27) < 0.005 && 1 - reachEase(26 / 27) < 0.005
  && reachEase(0.6) - reachEase(0.4) > reachEase(0.2) - reachEase(0)
  && reachEase(0.9) - reachEase(0.8) < reachEase(0.6) - reachEase(0.5),
  `first-frame ${(reachEase(1 / 27) * 100).toFixed(2)}% of reach`);
chk('preshape only final 0.15s',
  preshapeW(0.5, 0.45) === 0 && near(preshapeW(1, 0.45), 1, 1e-9));

// --- FSM: object never attached before grasp-close (T1 §2/§10.4) ---
function runFsm(cls: 'A' | 'B' | 'C' | 'D', seconds: number) {
  const fsm = new PickupFSM(); fsm.start(cls, 0.15);
  const frames = [];
  for (let t = 0; t < seconds; t += 1 / 60) frames.push(fsm.update(1 / 60));
  return { fsm, frames };
}
for (const cls of ['A', 'B', 'C', 'D'] as const) {
  const { frames } = runFsm(cls, 4);
  const graspIdx = frames.findIndex(f => f.event === 'grasp-closed');
  chk(`${cls} grasp-closed fires`, graspIdx > 0);
  chk(`${cls} not attached before grasp-close`,
    frames.slice(0, graspIdx).every(f => !f.attached));
  chk(`${cls} attached from grasp-close through carry`,
    frames.slice(graspIdx).every(f => f.attached));
  chk(`${cls} reaches carry`, frames.some(f => f.state === 'carry'));
  const liftIdx = frames.findIndex(f => f.state === 'lift');
  chk(`${cls} anticipation dip before/during lift`,
    frames.slice(Math.max(0, liftIdx - 10), liftIdx + 5)
      .some(f => f.hipDipM < -0.005));
  chk(`${cls} ik weight ramps, no pop`,
    frames[2].ikW < 0.5 && frames[graspIdx].ikW === 1);
}
// Abort semantics.
{
  const f1 = new PickupFSM(); f1.start('C', 0.1);
  f1.update(0.5); // align done -> reach
  chk('abort in reach = withdraw', f1.abort() === 'withdraw' && f1.state === 'withdraw');
  const { fsm: f2 } = runFsm('C', 4);
  chk('abort in carry = put-back via regrip (never snap-drop)',
    f2.abort() === 'put-back' && f2.state === 'regrip');
  let released = false;
  for (let t = 0; t < 4 && !released; t += 1 / 60)
    released = f2.update(1 / 60).event === 'released';
  chk('put-back releases only after lower', released);
}
// Drive47 w03b: abort in align/reach must withdraw from where
// the hand actually is. Was: withdraw t=0 rendered the grip
// target on the rest grips at ikW 1 / full 58deg hinge /
// preshape 1 — grip jump 627-746mm on an align abort (A/B/C,
// rest y 0.26 z 0.48), ikW +0.65..1, spine +29..58deg. Now
// abort snapshots ikW/spineF/preshape/per-hand gripE/squatW
// and withdraw decays it; normal release withdraw is identical
// to the old curves (defaults ikW/spineF/gripE 1, preshape 1).
{
  const rest: Vec3 = [0, 0.26, 0.48];
  const home = (s: 'L' | 'R'): Vec3 =>
    [s === 'L' ? 0.25 : -0.25, 0.8, 0.02];
  for (const cls of ['A', 'B', 'C'] as const) {
    const restG = cls === 'C' ? topEdgeGrips(rest, half, 0)
      : boxGrips(cls, rest, half, 0);
    const gripPos = (s: 'L' | 'R', e: number) =>
      lerp3(home(s), restG.find(g => g.side === s)!.pos, e);
    for (const [state, t01] of [['align', 0], ['align', 0.5],
        ['align', 0.9], ['reach', 0], ['reach', 0.25],
        ['reach', 0.5], ['reach', 0.75]] as const) {
      const f = new PickupFSM(); f.start(cls, 0.14);
      let fr = f.update(0);
      for (let i = 0; i < 60 * 4
          && !(fr.state === state && fr.t >= t01); i++)
        fr = f.update(1 / 60);
      chk(`${cls} abort setup ${state} ${t01}`, fr.state === state);
      chk(`${cls} abort ${state} ${t01} = withdraw`,
        f.abort() === 'withdraw' && f.state === 'withdraw');
      const w0 = f.update(0); // no time passes
      let gripJump = 0;
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 'L' : 'R';
        if (restG.some(g => g.side === s))
          gripJump = Math.max(gripJump, dist(
            gripPos(s, fr.gripE[i]), gripPos(s, w0.gripE[i])));
      }
      chk(`${cls} abort ${state} ${t01} grip continuous `
        + `(${(gripJump * 1000).toFixed(2)}mm)`, gripJump < 0.001);
      chk(`${cls} abort ${state} ${t01} ikW/spine/preshape/squatW `
        + `continuous`, Math.abs(w0.ikW - fr.ikW) < 1e-9
        && Math.abs(w0.spinePitchDeg - fr.spinePitchDeg) < 1e-9
        && Math.abs(w0.preshape - fr.preshape) < 1e-9
        && Math.abs(w0.squatW - fr.squatW) < 1e-9,
        `ikW ${fr.ikW.toFixed(3)}->${w0.ikW.toFixed(3)} `
        + `spine ${fr.spinePitchDeg.toFixed(1)}->`
        + `${w0.spinePitchDeg.toFixed(1)} `
        + `pre ${fr.preshape.toFixed(2)}->${w0.preshape.toFixed(2)}`);
      // Withdraw decays monotonically to idle in bounded
      // per-frame steps (smoothstep peak, not a teleport).
      let prev = w0, maxStep = 0, maxIk = 0, mono = true;
      for (let i = 0; i < 60 * 2 && f.state !== 'idle'; i++) {
        const cur = f.update(1 / 60);
        for (let j = 0; j < 2; j++) {
          const s = j === 0 ? 'L' : 'R';
          if (restG.some(g => g.side === s)) {
            maxStep = Math.max(maxStep, dist(
              gripPos(s, prev.gripE[j]), gripPos(s, cur.gripE[j])));
            if (cur.gripE[j] > prev.gripE[j] + 1e-12) mono = false;
          }
        }
        maxIk = Math.max(maxIk, Math.abs(cur.ikW - prev.ikW));
        prev = cur;
      }
      const homeDist = Math.max(...restG.map(g =>
        dist(home(g.side), g.pos)));
      chk(`${cls} abort ${state} ${t01} withdraw bounded+idle `
        + `(step ${(maxStep * 1000).toFixed(0)}mm/fr ikW `
        + `${maxIk.toFixed(3)}/fr)`,
        f.state === 'idle' && mono && maxIk <= 0.1
        && maxStep <= 1.6 * homeDist
          / (CLASSES[cls].reachS * 0.8 * 60) + 0.002);
    }
  }
  // Normal release withdraw unchanged: gripE = 1-reachEase(t),
  // ikW = 1-handoffEase(t), preshape held 1, squatW 1.
  const f = new PickupFSM(); f.start('B', 0.14);
  for (let i = 0; i < 60 * 5 && f.state !== 'carry'; i++)
    f.update(1 / 60);
  f.putDown(0.14);
  let okNormal = true, sawWithdraw = false;
  for (let i = 0; i < 60 * 5 && f.state !== 'idle'; i++) {
    const fr = f.update(1 / 60);
    if (fr.state === 'withdraw') {
      sawWithdraw = true;
      okNormal = okNormal
        && Math.abs(fr.gripE[0] - (1 - reachEase(fr.t))) < 1e-12
        && Math.abs(fr.gripE[1] - fr.gripE[0]) < 1e-12
        && Math.abs(fr.ikW - (1 - handoffEase(fr.t))) < 1e-12
        && fr.preshape === 1 && fr.squatW === 1;
    }
  }
  chk('normal release withdraw curves unchanged',
    sawWithdraw && okNormal && f.state === 'idle');
}
// Drive45 w04: abort in grasp/lift must lower from where the
// parcel actually is. Was: 'lower' restarted at t=0, rendering
// the parcel at the chest carry centre (teleport off the step /
// mid-lift) before lowering it back. Mirror phase (lower t =
// 1-liftT, smoothstep symmetry) keeps centre/spine/dip exact.
{
  const rest: Vec3 = [0, 0.26, 0.48];
  for (const cls of ['B', 'C'] as const) {
    const carryC = carryCentreLocal(cls);
    for (const liftT of [0, 0.25, 0.5, 0.75]) {
      const f = new PickupFSM(); f.start(cls, 0.14);
      let fr = f.update(1 / 60);
      // Drive to grasp (liftT 0) or the target lift phase.
      for (let i = 0; i < 60 * 4; i++) {
        if (liftT === 0 && fr.state === 'grasp') break;
        if (liftT > 0 && fr.state === 'lift' && fr.t >= liftT) break;
        fr = f.update(1 / 60);
      }
      const before = liftT === 0 ? rest
        : lerp3(rest, carryC, handoffEase(fr.t));
      chk(`${cls} abort setup at liftT ${liftT}`,
        liftT === 0 ? fr.state === 'grasp' : fr.state === 'lift');
      chk(`${cls} abort liftT ${liftT} = put-back lower`,
        f.abort() === 'put-back' && f.state === 'lower');
      // Mirror frame, no time passes. Grasp abort's lower is
      // already complete (parcel never left rest), so it lands
      // in release with the parcel still at rest.
      const lo = f.update(0);
      const after = lo.state === 'release' ? rest
        : lerp3(carryC, rest, handoffEase(lo.t));
      chk(`${cls} abort liftT ${liftT} centre continuous `
        + `(${(dist(before, after) * 1000).toFixed(1)}mm)`,
        dist(before, after) < 0.001);
      chk(`${cls} abort liftT ${liftT} spine+dip continuous`,
        Math.abs(lo.spinePitchDeg - fr.spinePitchDeg) < 0.01
        && Math.abs(lo.hipDipM - fr.hipDipM) < 0.001,
        `spine ${fr.spinePitchDeg.toFixed(2)}->${lo.spinePitchDeg.toFixed(2)}`
        + ` dip ${fr.hipDipM.toFixed(3)}->${lo.hipDipM.toFixed(3)}`);
      let rel = false;
      for (let i = 0; i < 60 * 4 && !rel; i++)
        rel = f.update(1 / 60).event === 'released';
      chk(`${cls} abort liftT ${liftT} still releases`, rel);
    }
  }
}
// Drive42 w19 recover(): interrupted doorstep put-down must end in
// carry (retry putDown releases), interrupted pickup in idle.
{
  const { fsm } = runFsm('B', 4);
  fsm.putDown(); fsm.update(0.1);
  chk('recover setup: mid-putdown regrip', fsm.state === 'regrip');
  fsm.recover(true);
  chk('recover(carrying) re-arms to carry, not idle', fsm.state === 'carry');
  fsm.putDown();
  let released = false;
  for (let t = 0; t < 4 && !released; t += 1 / 60)
    released = fsm.update(1 / 60).event === 'released';
  chk('retry putDown after recover releases (no soft-lock)', released);
  const f3 = new PickupFSM(); f3.start('B', 0.26); f3.update(0.5);
  f3.recover(false);
  chk('recover(!carrying) ends idle', f3.state === 'idle');
  const f4 = new PickupFSM(); // already desynced idle-while-carrying
  f4.recover(true);
  chk('recover(carrying) from idle re-arms carry', f4.state === 'carry');
}
// Lag spring: settles, bounded (never jelly).
{
  const { frames } = runFsm('C', 6);
  const maxLag = Math.max(...frames.map(f => Math.abs(f.lagM)));
  chk(`C lag bounded ${(maxLag * 1000).toFixed(0)}mm, settles`,
    maxLag < 0.09 && Math.abs(frames[frames.length - 1].lagM) < 0.005);
}
// Drive46 w05: lift centre never sinks below the rest surface.
// Was: eased rise + negative lag kick put B/C/D 2.0/8.7/5.4mm
// below rest centre at lift start (box clipped into the step).
// liftCentre floors at rest height; lag still retards the rise.
{
  const rest: Vec3 = [0, 0.26, 0.48];
  for (const cls of ['A', 'B', 'C', 'D'] as const) {
    const carry = carryCentreLocal(cls);
    const f = new PickupFSM(); f.start(cls, 0.14);
    let minY = Infinity, maxDeficit = 0, rawMinY = Infinity;
    for (let i = 0; i < 60 * 5; i++) {
      const fr = f.update(1 / 60);
      if (fr.state === 'lift') {
        const e = handoffEase(fr.t);
        const p = liftCentre(rest, carry, e, fr.lagM);
        minY = Math.min(minY, p[1]);
        rawMinY = Math.min(rawMinY,
          rest[1] + (carry[1] - rest[1]) * e + fr.lagM);
        maxDeficit = Math.max(maxDeficit,
          rest[1] + (carry[1] - rest[1]) * e - p[1]);
      }
      if (fr.state === 'carry') break;
    }
    chk(`${cls} lift centre never below rest `
      + `(raw ${((rest[1] - rawMinY) * 1000).toFixed(1)}mm below, `
      + `floored ${((rest[1] - minY) * 1000).toFixed(1)}mm)`,
      minY >= rest[1] - 1e-9);
    if (cls !== 'A') chk(`${cls} lag still retards rise `
      + `(max deficit ${(maxDeficit * 1000).toFixed(0)}mm)`,
      maxDeficit > 0.005);
  }
  const carryB = carryCentreLocal('B');
  chk('liftCentre e=1 lag 0 = carry centre',
    dist(liftCentre(rest, carryB, 1, 0), carryB) < 1e-9);
  // Rest above carry (high shelf): descent is not floored.
  const high: Vec3 = [0, 1.4, 0.48];
  chk('liftCentre high rest descends unfloored',
    liftCentre(high, carryB, 0.5, -0.02)[1] < high[1] - 0.1);
}
// Drive126 M4: one carry-speed table (walk/sprint per class).
chk('M4 carry table A/B/C/D walk+sprint',
  carrySpeed('A', false) === 1.6 && carrySpeed('A', true) === 4.6
  && carrySpeed('B', false) === 1.45 && carrySpeed('B', true) === 3.0
  && carrySpeed('C', false) === 1.25 && carrySpeed('C', true) === 1.5
  && carrySpeed('D', false) === 1.25 && carrySpeed('D', true) === 1.5);
{
  const { fsm } = runFsm('C', 40);
  chk('C strained after 30s carry', fsm.strained);
}

// Sanity: quatRotate preserves length; grip wrist offset direction.
{
  const g: GripFrame = gA[0];
  const w = wristForGrip(g);
  chk('wrist behind palm along -finger', near(dist(w, g.pos), 0.05, 1e-9)
    && sub(g.pos, w)[2] > 0); // fingers point +z (far edge), wrist near side
  chk('quatRotate unit', near(len(quatRotate(handQuatForGrip(g, 'R'), [1, 0, 0])), 1, 1e-9));
}


// --- Drive43 w02: yaw wrap / handoff ease / single-source centre ---
{
  const deg = (r: number) => r * 180 / Math.PI;
  chk('wrapAngle shortest arc rest 3.0 -> heading -3.0 is +16.2deg',
    near(deg(wrapAngle(-3.0 - 3.0)), 16.2, 0.1),
    `${deg(wrapAngle(-6)).toFixed(1)}deg`);
  chk('lerpAngle full-turn heading pi+2pi = no spin',
    near(lerpAngle(Math.PI, Math.PI + 2 * Math.PI, 0.5), Math.PI, 1e-9));
  chk('lerpAngle 70deg case endpoints + midpoint',
    near(lerpAngle(Math.PI, Math.PI - 1.22, 0), Math.PI, 1e-9)
    && near(lerpAngle(Math.PI, Math.PI - 1.22, 1), Math.PI - 1.22, 1e-9)
    && near(lerpAngle(Math.PI, Math.PI - 1.22, 0.5), Math.PI - 0.61, 1e-9));
  chk('handoffEase smoothstep endpoints/midpoint, zero end slope',
    handoffEase(0) === 0 && handoffEase(1) === 1
    && near(handoffEase(0.5), 0.5, 1e-9)
    && handoffEase(1 / 27) < 0.005 && 1 - handoffEase(26 / 27) < 0.005,
    `first-frame ${(handoffEase(1 / 27) * 100).toFixed(2)}% of delta`);
  chk('HANDOFF_S 0.45s', HANDOFF_S === 0.45);
  // Single-source centre: grips are authored around it.
  chk('carryCentreLocal A/B/C/D values',
    carryCentreLocal('A').join() === '-0.24,0.82,0.18'
    && carryCentreLocal('B').join() === '0,1,0.27'
    && carryCentreLocal('C').join() === '0,0.97,0.24'
    && carryCentreLocal('D').join() === '0.24,1.5,0');
  const gBc = carryGripsLocal('B', half);
  chk('B carry grips symmetric about carryCentreLocal',
    near((gBc[0].pos[0] + gBc[1].pos[0]) / 2, carryCentreLocal('B')[0], 1e-9)
    && near(gBc[0].pos[2], carryCentreLocal('B')[2], 1e-9));
}

// --- Drive43 w02: FSM put-down order incl. regrip ---
{
  const fsm = new PickupFSM(); fsm.start('B', 0.26);
  const seq: string[] = [], events: string[] = [];
  let attachedOk = true, regripFrames = 0, spineJump = 0;
  let prevSpine: number | null = null, prevState = '';
  const step = () => {
    const f = fsm.update(1 / 60);
    if (seq[seq.length - 1] !== f.state) seq.push(f.state);
    if (f.event) events.push(f.event);
    if ((f.state === 'regrip' || f.state === 'lower') && !f.attached)
      attachedOk = false;
    if (f.state === 'release' && f.attached) attachedOk = false;
    if (f.state === 'regrip') {
      regripFrames++;
      if (f.ikW !== 1) attachedOk = false;
    }
    // Spine continuity everywhere except carry<->regrip, where the
    // FSM frame value is not what main.ts applies (pose blend).
    if (prevSpine !== null && prevState !== 'carry'
        && f.state !== 'carry')
      spineJump = Math.max(spineJump,
        Math.abs(f.spinePitchDeg - prevSpine));
    prevSpine = f.spinePitchDeg; prevState = f.state;
    return f;
  };
  for (let i = 0; i < 60 * 4 && fsm.state !== 'carry'; i++) step();
  chk('FSM reaches carry', fsm.state === 'carry');
  fsm.putDown(0.12);
  chk('putDown enters regrip, not lower', fsm.state === 'regrip');
  for (let i = 0; i < 60 * 5 && fsm.state !== 'idle'; i++) step();
  chk('FSM order align..carry,regrip,lower,release,withdraw,idle',
    seq.join('>') === 'align>reach>grasp>lift>carry>regrip>lower'
      + '>release>withdraw>idle', seq.join('>'));
  chk('FSM events grasp-closed>lifted>released>aborted',
    events.join('>') === 'grasp-closed>lifted>released>aborted',
    events.join('>'));
  chk('attached regrip+lower, released at release, regrip ikW 1',
    attachedOk);
  chk(`regrip lasts HANDOFF_S (${regripFrames} frames @60Hz)`,
    Math.abs(regripFrames - HANDOFF_S * 60) <= 1);
  // Bound is the align ramp rate (58deg hinge over 0.35s align,
  // smoothstep peak derivative 1.5), not a switch: was 58deg in
  // one frame at reach/lower/withdraw boundaries.
  chk(`spine pitch continuous (max jump ${spineJump.toFixed(2)}deg)`,
    spineJump < 5);
  // Abort mid-regrip still put-backs to lower; recover re-arms.
  const f3 = new PickupFSM(); f3.start('A', 0.26);
  for (let i = 0; i < 60 * 4 && f3.state !== 'carry'; i++) f3.update(1 / 60);
  f3.putDown(); f3.update(0.1);
  chk('abort in regrip = lower', f3.abort() === 'put-back'
    && f3.state === 'lower');
  f3.recover(true);
  chk('recover from regrip-abort re-arms carry', f3.state === 'carry');
}

// --- Drive43 w02: palms stay on the box through lift/lower at
// frozen visual yaw, incl. 70/90/180deg approach offsets ---
for (const cls of ['A', 'B', 'C'] as const) {
  const scale = cls === 'A' ? 0.92 : cls === 'C' ? 1.18 : 1;
  const h: Vec3 = [0.17 * scale, 0.12 * scale, 0.06 * scale];
  const rest: Vec3 = [0, 0.14 + h[1], 0.48];
  const carryC = carryCentreLocal(cls);
  for (const offDeg of [0, 70, 90, 180]) {
    const visualYaw = Math.PI, heading = Math.PI - offDeg * Math.PI / 180;
    let worstGap = 0, worstStep = 0, firstStep = 0, lastStep = 0;
    let pathLen = 0;
    let prev: GripFrame[] | null = null;
    const frames = Math.round(CLASSES[cls].liftS * 60);
    for (let i = 0; i <= frames; i++) {
      const e = handoffEase(i / frames);
      const centre = lerp3(rest, carryC, e);
      const yaw = lerpAngle(visualYaw, heading, e);
      const grips = transitGrips(cls, centre, h, yaw, e);
      for (const g of grips)
        worstGap = Math.max(worstGap,
          Math.abs(palmBoxGapM(g.pos, g, centre, h, yaw)));
      if (prev) for (const g of grips) {
        const pg = prev.find(x => x.side === g.side)!;
        const d = dist(g.pos, pg.pos);
        worstStep = Math.max(worstStep, d);
        if (i === 1) firstStep = Math.max(firstStep, d);
        if (i === frames) lastStep = Math.max(lastStep, d);
        if (g.side === grips[0].side) pathLen += d;
      }
      prev = grips;
    }
    chk(`${cls} lift ${offDeg}deg palm-box gap ${(worstGap * 1000).toFixed(1)}mm <=2`,
      worstGap <= 0.002);
    // No teleport spike: peak frame step is the smoothstep peak
    // velocity (1.5x mean) of a fast lift, first/last frames are
    // near-still. (reachEase moved ~15% of the lift in frame one:
    // ~97mm for class A; now ~3mm.)
    chk(`${cls} lift ${offDeg}deg grip step peak ${(worstStep * 1000).toFixed(1)}mm`
      + ` first ${(firstStep * 1000).toFixed(1)} last ${(lastStep * 1000).toFixed(1)}mm`,
      worstStep <= 1.6 * pathLen / frames + 0.002
      && firstStep <= 0.006 && lastStep <= 0.006);
  }
  // Lower is the exact reverse transit: same gap bound.
  let worstGap = 0;
  const frames = Math.round(CLASSES[cls].liftS * 0.9 * 60);
  for (let i = 0; i <= frames; i++) {
    const e = handoffEase(i / frames);
    const centre = lerp3(carryC, rest, e);
    const yaw = lerpAngle(0, Math.PI - 1.57, e);
    for (const g of transitGrips(cls, centre, h, yaw, 1 - e))
      worstGap = Math.max(worstGap,
        Math.abs(palmBoxGapM(g.pos, g, centre, h, yaw)));
  }
  chk(`${cls} lower 90deg palm-box gap ${(worstGap * 1000).toFixed(1)}mm <=2`,
    worstGap <= 0.002);
}

// --- Drive43 w02: grasp reach at frozen-yaw offsets, deep-squat
// shoulder model from the ground-C test above ([+-.181,.56,.38]).
// Hero at stance facing the parcel; box visual yaw offset from
// heading. If this fails it is a real finding, not a tuning knob.
for (const cls of ['A', 'B', 'C'] as const) {
  const scale = cls === 'A' ? 0.92 : cls === 'C' ? 1.18 : 1;
  const h: Vec3 = [0.17 * scale, 0.12 * scale, 0.06 * scale];
  const centre: Vec3 = [0, 0.14 + h[1], CLASSES[cls].stanceM];
  for (const offDeg of [70, 90]) {
    const grips = cls === 'C'
      ? topEdgeGrips(centre, h, offDeg * Math.PI / 180)
      : boxGrips(cls, centre, h, offDeg * Math.PI / 180);
    for (const g of grips) {
      const sh: Vec3 = [g.side === 'L' ? 0.181 : -0.181, 0.56, 0.38];
      const frac = dist(sh, wristForGrip(g)) / ARM_REACH_M;
      chk(`${cls}${g.side} grasp ${offDeg}deg offset reach ${(frac * 100).toFixed(0)}% <=90%`,
        frac <= 0.9);
    }
  }
}

// --- Drive44 w04: pickup clock clamp + ikW continuity + no dead
// boundary frames. Capture failure: mid-lift carryW jumped to 1
// with no 0.3-0.7 phase — raw frame dt (0.1s hitch cap, 0.5s
// ?auto) advanced lift/hoist past the whole mid phase in one
// rendered frame. pickupDt bounds the pickup clock per frame.
chk('pickupDt clamps hitch/AUTO dt, passes 60fps, rejects junk',
  pickupDt(0.5) === PICKUP_MAX_DT_S && pickupDt(0.1) === PICKUP_MAX_DT_S
  && pickupDt(1 / 60) === 1 / 60 && pickupDt(-1) === 0
  && pickupDt(NaN) === 0 && PICKUP_MAX_DT_S === 1 / 30);
for (const cls of ['A', 'B', 'C'] as const) {
  // Full pickup + put-down at 60fps: ikW never jumps (was 0.65 in
  // one frame at align->reach).
  const fsm = new PickupFSM(); fsm.start(cls, 0.26);
  let prevIk = 0, maxIkJump = 0, framesToLifted = 0, lifted = false;
  for (let i = 0; i < 60 * 6 && !lifted; i++) {
    const f = fsm.update(1 / 60); framesToLifted++;
    maxIkJump = Math.max(maxIkJump, Math.abs(f.ikW - prevIk));
    prevIk = f.ikW; lifted = f.event === 'lifted';
  }
  fsm.putDown(0.26);
  for (let i = 0; i < 60 * 6 && fsm.state !== 'idle'; i++) {
    const f = fsm.update(1 / 60);
    maxIkJump = Math.max(maxIkJump, Math.abs(f.ikW - prevIk));
    prevIk = f.ikW;
  }
  chk(`${cls} ikW continuous pickup+putdown (max jump ${maxIkJump.toFixed(3)}/fr)`,
    maxIkJump <= 0.1); // peak = withdraw smoothstep slope; was 0.65 jump
  // Overshoot carry: frames to 'lifted' = authored total, no dead
  // frame per state boundary (was up to +1 frame x 4 states).
  const c = CLASSES[cls];
  const total = c.alignS + c.reachS + c.graspS + c.liftS;
  chk(`${cls} lifted at authored total ${total.toFixed(2)}s (${framesToLifted}fr)`,
    Math.abs(framesToLifted - Math.round(total * 60)) <= 1);
}

// --- Drive44 w17: align step-in velocity ramp + stance gate.
// Was: constant 1.7 m/s root (snap 0->1.7 on press, 1.7->0 at
// stance) and no gate — a 2.6 m press lifted up to ~0.5 m short
// of stance. Sims below wire StepIn/AlignTurn/FSM exactly as
// main.ts updatePickup does: gate+progress from pre-move root
// state, FSM update, then root/heading advance.
{
  // StepIn alone: far step from rest, both frame rates.
  for (const dt of [1 / 60, 1 / 30]) {
    const si = new StepIn(); let x = 0, prevV = 0, maxV = 0,
      maxDv = 0, firstV = -1, over = 0, tGate = -1, t = 0;
    for (let i = 0; i < 60 * 10; i++) {
      const p = si.step(x, 0, 2.12, 0, dt); x = p.x; t += dt;
      if (firstV < 0) firstV = si.speed;
      maxV = Math.max(maxV, si.speed);
      maxDv = Math.max(maxDv, Math.abs(si.speed - prevV));
      prevV = si.speed; over = Math.max(over, x - 2.12);
      if (tGate < 0 && stanceGateOpen(2.12 - x, si.speed, 0, 0))
        tGate = t;
      if (Math.abs(2.12 - x) < 0.002 && si.speed < 0.02) break;
    }
    chk(`stepIn 2.12m dt=${dt.toFixed(3)} no snap (1st v ${firstV.toFixed(2)},`
      + ` maxDv ${maxDv.toFixed(3)}/fr, maxV ${maxV.toFixed(2)})`,
      firstV <= STEP_IN_ACCEL_MPS2 * dt + 1e-9
      && maxDv <= STEP_IN_ACCEL_MPS2 * dt + 1e-9
      && maxV <= STEP_IN_MAX_MPS + 1e-9);
    chk(`stepIn 2.12m dt=${dt.toFixed(3)} gate ${tGate.toFixed(2)}s,`
      + ` overshoot ${(over * 1000).toFixed(1)}mm, settles`,
      tGate > 1.4 && tGate < 1.9 && over <= 0.001
      && Math.abs(2.12 - x) < 0.002 && si.speed < 0.02);
  }
  // Short step: triangular profile, never reaches cruise.
  {
    const si = new StepIn(); let x = 0, maxV = 0;
    for (let i = 0; i < 600 && Math.abs(0.2 - x) >= 0.002; i++) {
      x = si.step(x, 0, 0.2, 0, 1 / 60).x;
      maxV = Math.max(maxV, si.speed);
    }
    chk(`stepIn 0.2m peak ${maxV.toFixed(2)}m/s < cruise, settles`,
      maxV < 1.0 && Math.abs(0.2 - x) < 0.002);
  }
  // Seeded momentum: press mid-walk toward (1.6) / away (-1.0).
  for (const seed of [1.6, -1.0]) {
    const si = new StepIn(); si.reset(seed, 0);
    let x = 0, prevV = seed, maxDv = 0;
    for (let i = 0; i < 600; i++) {
      x = si.step(x, 0, 1.0, 0, 1 / 60).x;
      maxDv = Math.max(maxDv, Math.abs(si.vx - prevV)); prevV = si.vx;
      if (Math.abs(1.0 - x) < 0.002 && si.speed < 0.02) break;
    }
    chk(`stepIn seeded ${seed}m/s continuous (maxDv ${maxDv.toFixed(3)})`,
      maxDv <= STEP_IN_ACCEL_MPS2 / 60 + 1e-9
      && Math.abs(1.0 - x) < 0.002);
  }
  // AlignTurn: 70deg, ramped rate, brakes in, no overshoot flip.
  {
    const at = new AlignTurn(); let err = 70 * Math.PI / 180,
      prevR = 0, maxR = 0, maxDr = 0, firstR = -1;
    for (let i = 0; i < 600 && Math.abs(err) > 0.005; i++) {
      err -= at.step(err, 1 / 60);
      if (firstR < 0) firstR = at.rate;
      maxR = Math.max(maxR, at.rate);
      maxDr = Math.max(maxDr, Math.abs(at.rate - prevR));
      prevR = at.rate;
    }
    chk(`alignTurn 70deg no snap (1st ${firstR.toFixed(2)},`
      + ` max ${maxR.toFixed(2)} rad/s, err ${(err * 57.3).toFixed(1)}deg)`,
      firstR <= ALIGN_TURN_ACCEL_RADPS2 / 60 + 1e-9
      && maxDr <= ALIGN_TURN_ACCEL_RADPS2 / 60 + 1e-9
      && maxR <= ALIGN_TURN_MAX_RADPS + 1e-9 && Math.abs(err) <= 0.01);
  }
  // Integrated pickup as main wires it. Stance at origin, hero
  // starts dist0 away facing yawErr0 off stance yaw.
  const simPickup = (cls: 'A' | 'B' | 'C', dist0: number,
      yawErr0: number, dt: number, seedV = 0) => {
    const fsm = new PickupFSM(); fsm.start(cls, 0.26);
    const si = new StepIn(); si.reset(-seedV, 0); // toward stance
    const at = new AlignTurn();
    let x = dist0, yawErr = yawErr0, frames = 0, lifted = false;
    let reachDist = -1, reachSpeed = -1, reachYaw = -1,
      graspDist = -1, ikAtAlignS = -1, ikMono = true, prevIk = 0;
    while (frames < 60 * 12 && !lifted) {
      const prevSt = fsm.state;
      const stepping = prevSt === 'align' || prevSt === 'reach'
        || prevSt === 'grasp';
      const d = Math.abs(x);
      const open = stanceGateOpen(d, si.speed, yawErr, at.rate);
      const progress = Math.min(
        1 - d / Math.max(dist0, STEP_IN_GATE_M),
        1 - Math.abs(yawErr) / Math.max(Math.abs(yawErr0),
          ALIGN_GATE_RAD));
      const f = fsm.update(dt,
        stepping ? { hold: !open, progress } : undefined);
      frames++;
      if (f.ikW < prevIk - 1e-9) ikMono = false;
      prevIk = f.ikW;
      if (ikAtAlignS < 0 && frames * dt >= CLASSES[cls].alignS)
        ikAtAlignS = f.ikW;
      if (f.state === 'reach' && reachDist < 0) {
        reachDist = d; reachSpeed = si.speed; reachYaw = Math.abs(yawErr);
      }
      if (f.state === 'grasp' && graspDist < 0) graspDist = d;
      if (stepping) {
        x = si.step(x, 0, 0, 0, dt).x;
        yawErr -= at.step(yawErr, dt);
      }
      lifted = f.event === 'lifted';
    }
    return { frames, lifted, reachDist, reachSpeed, reachYaw,
      graspDist, ikAtAlignS, ikMono, endDist: Math.abs(x) };
  };
  for (const cls of ['A', 'B', 'C'] as const) {
    const dist0 = 2.6 - CLASSES[cls].stanceM; // max press range
    for (const dt of [1 / 60, 1 / 30]) {
      const r = simPickup(cls, dist0, 70 * Math.PI / 180, dt);
      chk(`${cls} 2.6m press dt=${dt.toFixed(3)} reach gated`
        + ` (d ${(r.reachDist * 1000).toFixed(0)}mm`
        + ` v ${r.reachSpeed.toFixed(2)} yaw ${(r.reachYaw * 57.3).toFixed(0)}deg,`
        + ` grasp d ${(r.graspDist * 1000).toFixed(0)}mm,`
        + ` lifted ${(r.frames * dt).toFixed(2)}s)`,
        r.lifted && r.reachDist <= STEP_IN_GATE_M + 1e-9
        && r.reachSpeed <= 0.5 && r.reachYaw <= ALIGN_GATE_RAD + 1e-9
        && r.graspDist <= 0.01 && r.endDist <= 0.01);
    }
    // Pose progress: at authored alignS the hero is still metres
    // out, so ikW must still be near 0 (was 0.35 + stoop-walk),
    // and monotonic across the whole sequence.
    const r = simPickup(cls, dist0, 0, 1 / 60);
    chk(`${cls} far press ikW at alignS ${r.ikAtAlignS.toFixed(3)}`
      + ' (pose tracks approach), monotonic',
      r.ikAtAlignS >= 0 && r.ikAtAlignS < 0.1 && r.ikMono);
    // Close press at stance facing parcel: authored timing kept.
    const c = CLASSES[cls];
    const total = c.alignS + c.reachS + c.graspS + c.liftS;
    const rc = simPickup(cls, 0, 0, 1 / 60);
    chk(`${cls} at-stance press lifted ${rc.frames}fr`
      + ` = authored ${Math.round(total * 60)}fr`,
      rc.lifted && Math.abs(rc.frames - Math.round(total * 60)) <= 1);
  }
  // At stance but facing 70deg off: align stretches for the
  // ramped turn, reach still gated on heading, no deadlock.
  {
    const r = simPickup('B', 0, 70 * Math.PI / 180, 1 / 60);
    chk(`B at-stance 70deg turn reach gated (yaw`
      + ` ${(r.reachYaw * 57.3).toFixed(0)}deg, lifted`
      + ` ${(r.frames / 60).toFixed(2)}s vs authored 1.71s)`,
      r.lifted && r.reachYaw <= ALIGN_GATE_RAD + 1e-9
      && r.frames / 60 > 1.71 && r.frames / 60 < 2.4);
  }
  // Sprint-seeded overshoot: passes stance fast, gate stays shut
  // until it brakes, returns and plants — reach never opens fast.
  {
    const r = simPickup('B', 0.1, 0, 1 / 60, 2.2);
    chk(`B sprint-seed overshoot reach gated (d`
      + ` ${(r.reachDist * 1000).toFixed(0)}mm v ${r.reachSpeed.toFixed(2)},`
      + ` lifted ${(r.frames / 60).toFixed(2)}s)`,
      r.lifted && r.reachDist <= STEP_IN_GATE_M + 1e-9
      && r.reachSpeed <= 0.5 && r.frames > 60);
  }
  // Doorstep put-down: regrip held until stance (3.2m press).
  {
    const fsm = new PickupFSM(); fsm.start('B', 0.26);
    for (let i = 0; i < 600 && fsm.state !== 'carry'; i++)
      fsm.update(1 / 60);
    fsm.putDown(0.26);
    const si = new StepIn(), at = new AlignTurn();
    const dist0 = 3.2 - CLASSES.B.stanceM;
    let x = dist0, yawErr = 0.5, lowerDist = -1, released = false;
    for (let i = 0; i < 60 * 12 && !released; i++) {
      const prevSt = fsm.state;
      const stepping = prevSt === 'regrip' || prevSt === 'lower';
      const d = Math.abs(x);
      const open = stanceGateOpen(d, si.speed, yawErr, at.rate);
      const progress = Math.min(
        1 - d / Math.max(dist0, STEP_IN_GATE_M),
        1 - Math.abs(yawErr) / Math.max(0.5, ALIGN_GATE_RAD));
      const f = fsm.update(1 / 60,
        stepping ? { hold: !open, progress } : undefined);
      if (f.state === 'lower' && lowerDist < 0) lowerDist = d;
      if (stepping) {
        x = si.step(x, 0, 0, 0, 1 / 60).x;
        yawErr -= at.step(yawErr, 1 / 60);
      }
      released = f.event === 'released';
    }
    chk(`B doorstep 3.2m lower gated (d ${(lowerDist * 1000).toFixed(0)}mm),`
      + ' released', released && lowerDist >= 0
      && lowerDist <= STEP_IN_GATE_M + 1e-9);
  }
}

// Drive48 regrip-abort centre: e=0 is the snapshot exactly (no
// teleport), e=1 rest, null from = old P01 curve unchanged.
{
  const carry: [number,number,number] = [0, 1.1, .45];
  const rest: [number,number,number] = [0, .26, .48];
  const snap: [number,number,number] = [.35, 1.05, .2]; // blended steady
  const d0 = Math.hypot(...lowerCentre(carry, rest, snap, 0)
    .map((v, i) => v - snap[i]));
  chk('Drive48 lowerCentre e=0 = regrip snapshot (0mm jump)', d0 < 1e-12,
    `jump=${(d0 * 1000).toFixed(3)}mm (was ~354mm to P01)`);
  chk('Drive48 lowerCentre e=1 = rest, null from = P01 curve',
    Math.hypot(...lowerCentre(carry, rest, snap, 1)
      .map((v, i) => v - rest[i])) < 1e-12
    && Math.hypot(...lowerCentre(carry, rest, null, 0)
      .map((v, i) => v - carry[i])) < 1e-12);
}

// --- Drive51 w03: parcel centre/yaw per-frame continuity over the
// whole grasp->carry->putdown sequence, incl. aborts. Centre
// mirror-abort was fixed Drive45, regrip centre Drive48, but lower
// YAW kept the normal heading->restYaw formula: grasp abort
// snapped visual->rest yaw in one frame (up to ~180deg at a
// 180deg approach offset), lift abort snapped mid-lift yaw to
// heading (up to ~90deg). Sim replicates main.ts parcelCentreNow
// + hoist/regrip load-centre blend, stationary hero heading 0,
// parcel frozen visual yaw PI (worst offset), rest-spot yaw .35.
{
  chk('Drive51 lowerYaw normal heading->rest, mirror retraces lift',
    near(lowerYaw(0, .35, Math.PI, 0, false), 0)
    && near(lowerYaw(0, .35, Math.PI, 1, false), .35)
    && near(Math.abs(wrapAngle(lowerYaw(0, .35, Math.PI, 0, true))), 0, 1e-9)
    && near(Math.abs(wrapAngle(lowerYaw(0, .35, Math.PI, 1, true)
      - Math.PI)), 0, 1e-9));
  const steadyC: Record<string, Vec3> = { A: [0, 1.06, .28],
    B: [0, 1.02, .29], C: [0, 1.01, .26] }; // carryPose SPEC load
  // Drive52 w05: early lift aborts (05/10) added — release dip
  // re-applied the pre-divided dipHoldM and sank hips up to
  // -10.3m (B liftT .03); mirror lower also dropped the lift
  // lag, snapping centre up to 31mm (C liftT .2). Dip must stay
  // within the class anticipation dip for the whole sequence.
  const scenarios = ['normal', 'abort-grasp', 'abort-lift05',
    'abort-lift10', 'abort-lift25',
    'abort-lift50', 'abort-lift75', 'abort-carry', 'abort-regrip'];
  for (const cls of ['A', 'B', 'C'] as const)
  for (const rawDt of [1 / 60, 0.1]) // 0.1 hitch -> pickupDt 1/30
  for (const sc of scenarios) {
    const scale = cls === 'A' ? .92 : cls === 'C' ? 1.18 : 1;
    const rest: Vec3 = [0, .14 + .12 * scale, CLASSES[cls].stanceM];
    const carryC = carryCentreLocal(cls), heading = 0, restYaw = .35;
    let visualYaw = Math.PI;
    const fsm = new PickupFSM(); fsm.start(cls, .26);
    let mode = 'pickup', handoffT = 1, acted = false;
    let b5Load: Vec3 | null = null, regripFrom: Vec3 | null = null;
    let lowerFrom: Vec3 | null = null, lastSt = '', sawMirror = false;
    let prevPos: Vec3 | null = null, prevYaw = 0;
    let minDip = 0, prevDip = 0, maxDipStep = 0;
    let maxJump = 0, maxYawStep = 0, finalYaw = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const dt = pickupDt(rawDt), prevSt = fsm.state;
      const f = fsm.update(dt), st = f.state;
      if (f.lowerMirror) sawMirror = true;
      if (prevSt === 'lower' && st === 'release' && !f.lowerMirror)
        visualYaw = restYaw; // main.ts updatePickup
      if (f.event === 'lifted' && mode === 'pickup') {
        mode = 'carry'; handoffT = 0;
      }
      // Hoist/regrip load centre (main applyPickupPose, stationary).
      if (st === 'carry') {
        handoffT = Math.min(1, handoffT + dt / HANDOFF_S);
        b5Load = lerp3(carryC, steadyC[cls], handoffEase(handoffT));
      } else if (st === 'regrip') {
        if (!regripFrom) regripFrom = b5Load ?? carryC;
        b5Load = lerp3(regripFrom, carryC, handoffEase(f.t));
      }
      let pos: Vec3, yaw: number;
      if (st === 'lift') {
        const e = handoffEase(f.t);
        pos = liftCentre(rest, carryC, e, f.lagM);
        yaw = lerpAngle(visualYaw, heading, e);
      } else if (st === 'lower') {
        const e = handoffEase(f.t);
        if (!lowerFrom)
          lowerFrom = lastSt === 'regrip' && b5Load ? b5Load : carryC;
        pos = lowerCentre(carryC, rest, lowerFrom, e, f.lowerLagM);
        yaw = lowerYaw(heading, restYaw, visualYaw, e, f.lowerMirror);
      } else {
        lowerFrom = null; // st is not lift/lower here
        if (st === 'carry' || st === 'regrip') {
          pos = b5Load ?? carryC; yaw = heading;
        } else { pos = rest; yaw = visualYaw; }
      }
      lastSt = st; finalYaw = yaw;
      if (prevPos) {
        maxJump = Math.max(maxJump, dist(pos, prevPos));
        maxYawStep = Math.max(maxYawStep,
          Math.abs(wrapAngle(yaw - prevYaw)));
      }
      prevPos = pos; prevYaw = yaw;
      minDip = Math.min(minDip, f.hipDipM);
      maxDipStep = Math.max(maxDipStep,
        Math.abs(f.hipDipM - prevDip)); prevDip = f.hipDipM;
      // Between-frame decisions, like an E press / abort call.
      if (!acted && sc === 'abort-grasp' && st === 'grasp' && f.t >= .5) {
        fsm.abort(); acted = true; mode = 'putdown';
      } else if (!acted && sc.startsWith('abort-lift') && st === 'lift'
          && f.t >= Number(sc.slice(-2)) / 100) {
        fsm.abort(); acted = true; mode = 'putdown';
      } else if (!acted && sc === 'abort-carry' && st === 'carry'
          && handoffT >= 1) {
        fsm.abort(); acted = true; mode = 'putdown'; regripFrom = null;
      } else if (!acted && sc === 'abort-regrip' && st === 'regrip'
          && f.t >= .5) {
        fsm.abort(); acted = true;
      } else if (mode === 'carry' && handoffT >= 1
          && (sc === 'normal' || sc === 'abort-regrip')) {
        fsm.putDown(.26); mode = 'putdown'; regripFrom = null;
      }
      if (mode === 'putdown' && st === 'idle') break;
    }
    const jumpCap = rawDt <= 1 / 60 ? .05 : .10;
    const yawCap = rawDt <= 1 / 60 ? .22 : .44; // rad/fr: smoothstep peak, lower runs 0.9x liftS so mirror retrace peaks ~11% over lift
    const mirror = sc.startsWith('abort-grasp')
      || sc.startsWith('abort-lift');
    chk(`Drive51 ${cls} ${sc} dt=${rawDt.toFixed(3)} centre jump `
      + `${(maxJump * 1000).toFixed(1)}mm<=${jumpCap * 1000} yaw step `
      + `${(maxYawStep * 180 / Math.PI).toFixed(1)}deg<=`
      + `${(yawCap * 180 / Math.PI).toFixed(0)}`,
      maxJump <= jumpCap && maxYawStep <= yawCap);
    chk(`Drive52 ${cls} ${sc} dt=${rawDt.toFixed(3)} dip bounded `
      + `min ${(minDip * 1000).toFixed(1)}mm step `
      + `${(maxDipStep * 1000).toFixed(1)}mm`,
      minDip >= -CLASSES[cls].anticipationDipM - .001
      && maxDipStep <= CLASSES[cls].anticipationDipM + .001);
    chk(`Drive51 ${cls} ${sc} mirror flag + landing yaw`,
      sawMirror === mirror
      && Math.abs(wrapAngle(finalYaw
        - (mirror ? Math.PI : restYaw))) < .01);
  }
}

// Drive52 w09: stance-gate stall bound. Unsatisfiable stance
// (wall pen .215 / parked-gaadi footprint over stance, probe
// sweep) held align/regrip forever with input locked. Watch must
// abort a pinned grasp, never a legit one.
{
  const dt = 1 / 60;
  // Pinned: score frozen at the resolve push-out distance.
  {
    const w = new StanceStallWatch(); let abortAt = -1;
    for (let i = 0; i < 60 * 12 && abortAt < 0; i++)
      if (w.update(dt, .215, 0, false)) abortAt = (i + 1) * dt;
    chk(`Drive52 pinned stance aborts at ${abortAt.toFixed(2)}s`
      + ` (stall ${STANCE_STALL_S}s, was never)`,
      abortAt >= STANCE_STALL_S && abortAt < STANCE_STALL_S + .1);
  }
  // Legit far press + 70deg turn, wired as main: gate opens and
  // the watch never fires on the way in.
  {
    const si = new StepIn(), at = new AlignTurn(), w = new StanceStallWatch();
    let x = 2.6 - CLASSES.B.stanceM, yawErr = 70 * Math.PI / 180;
    let fired = false, opened = false;
    for (let i = 0; i < 60 * 12 && !opened; i++) {
      const open = stanceGateOpen(Math.abs(x), si.speed, yawErr, at.rate);
      if (w.update(dt, Math.abs(x), yawErr, open)) fired = true;
      opened = open;
      x = si.step(x, 0, 0, 0, dt).x; yawErr -= at.step(yawErr, dt);
    }
    chk('Drive52 far press+70deg: gate opens, watch silent',
      opened && !fired);
  }
  // Away-seeded momentum: score worsens ~1.1s before improving
  // past best — inside the 1.6s window, must not abort.
  {
    const si = new StepIn(); si.reset(2.2, 0); // away from stance at 0
    const w = new StanceStallWatch();
    let x = 1.0, fired = false, opened = false;
    for (let i = 0; i < 60 * 12 && !opened; i++) {
      const open = stanceGateOpen(Math.abs(x), si.speed, 0, 0);
      if (w.update(dt, Math.abs(x), 0, open)) fired = true;
      opened = open;
      x = si.step(x, 0, 0, 0, dt).x;
    }
    chk('Drive52 away-seeded press: gate opens, watch silent',
      opened && !fired);
  }
  // Pure turn-in-place at stance: yaw score progress resets stall.
  {
    const at = new AlignTurn(), w = new StanceStallWatch();
    let yawErr = 70 * Math.PI / 180, fired = false, opened = false;
    for (let i = 0; i < 60 * 12 && !opened; i++) {
      const open = stanceGateOpen(0, 0, yawErr, at.rate);
      if (w.update(dt, 0, yawErr, open)) fired = true;
      opened = open; yawErr -= at.step(yawErr, dt);
    }
    chk('Drive52 turn-in-place: gate opens, watch silent',
      opened && !fired);
  }
  // Creep: >2cm gains keep resetting stall, held cap still bounds.
  {
    const w = new StanceStallWatch(); let abortAt = -1, d = 2;
    for (let i = 0; i < 60 * 12 && abortAt < 0; i++) {
      d -= .03 * dt / 1.5; // 3cm per 1.5s: stall never trips
      if (w.update(dt, d, 0, false)) abortAt = (i + 1) * dt;
    }
    chk(`Drive52 creep aborts at held cap ${abortAt.toFixed(2)}s`
      + ` (max ${STANCE_HOLD_MAX_S}s)`,
      abortAt >= STANCE_HOLD_MAX_S && abortAt < STANCE_HOLD_MAX_S + .1);
  }
  // Gate open / reset clear both clocks.
  {
    const w = new StanceStallWatch();
    for (let i = 0; i < 60; i++) w.update(dt, .5, 0, false);
    w.update(dt, 0, 0, true);
    let fired = false;
    for (let i = 0; i < 60; i++) fired ||= w.update(dt, .5, 0, false);
    chk('Drive52 gate-open resets stall clock', !fired);
  }
}


// Drive53 w02: grasp teleport/yaw snap after a near-Dakghar
// delivery (Seth ~5m from the step): re-home needs hero >7m from
// the delivered parcel, so E at the step teleported the single
// mesh 4.33m in one frame at the stale put-down yaw. Spare swap
// must keep BOTH spots' rendered transform identical across E.
{
  const delivered: Vec3 = [-12.6, .12, 49.5]; // Seth put-down spot
  const step: Vec3 = [-16.9, .26, 49.05];    // Dakghar rest centre
  const spare = spareParcelOnPickup(false, delivered, Math.PI / 2, 1);
  chk('Drive53 spare takes delivered spot/yaw/scale exactly',
    !!spare && dist(spare.pos, delivered) < 1e-12
    && near(spare.yaw, Math.PI / 2) && spare.scale === 1);
  chk('Drive53 no spare when parcel already home',
    spareParcelOnPickup(true, step, Math.PI, 1) === null);
  // Drive55 w05: aborted grasp after the swap leaves restHome=true
  // with the delivered parcel still rendered as the spare; the
  // re-press must preserve it exactly, not erase it in one frame.
  const kept = spareParcelOnPickup(true, step, Math.PI, 1, spare);
  chk('Drive55 re-press after abort keeps left-behind spare exact',
    kept === spare && dist(kept!.pos, delivered) < 1e-12
    && near(kept!.yaw, Math.PI / 2) && kept!.scale === 1);
  // Waiting parcel shows only while delivered rests elsewhere and
  // no grasp is running; grasped mesh then renders at step/PI.
  chk('Drive53 waiting parcel visibility law',
    waitingParcelVisible(false, null, false)
    && !waitingParcelVisible(true, null, false)
    && !waitingParcelVisible(false, 'pickup', false)
    && !waitingParcelVisible(false, null, true));
  // Identity swap: Seth spot before E = delivered/PI-2, after E =
  // spare (same); step before E = waiting step/PI, after E =
  // grasped mesh at step with visualYaw reset to PI (same).
  const jumpSeth = dist(spare!.pos, delivered);
  const yawSeth = Math.abs(wrapAngle(spare!.yaw - Math.PI / 2));
  chk('Drive53 E-press swap: 0mm / 0deg at both spots',
    jumpSeth < 1e-12 && yawSeth < 1e-12);
}

// Drive56 w06: delivered/spare despawn + re-home were distance-
// only (>7m), so walking backwards from a doorstep delivery
// while looking at the parcel made it vanish in one frame at
// 7m, well inside the chase view. Gate: >7m AND rear hemisphere,
// or >14m regardless (cleanup bound, one spare mesh only).
{
  // heading 0 => fwd +z. In front at 8m: kept. Behind: gone.
  chk('Drive56 parcel 8m in front kept, 8m behind despawns',
    !parcelDespawnOk(0, 8, 0) && parcelDespawnOk(0, -8, 0));
  // Side-on (dot=0) is not rear: kept until the far bound.
  chk('Drive56 parcel 8m side-on kept, 15m in front despawns',
    !parcelDespawnOk(8, 0, 0) && parcelDespawnOk(0, 15, 0));
  // Inside 7m never despawns, even behind; boundary is strict.
  chk('Drive56 parcel <=7m never despawns',
    !parcelDespawnOk(0, -6.9, 0) && !parcelDespawnOk(0, -7, 0));
  // Heading PI => fwd -z: the same world offset flips verdict.
  chk('Drive56 despawn follows heading, not world axis',
    !parcelDespawnOk(0, -8, Math.PI) && parcelDespawnOk(0, 8, Math.PI));
  // Backwards-walk sweep staring at the parcel (heading toward
  // it): no despawn frame from 6m to 13.9m; turn away at 8m and
  // it despawns immediately (behind camera plane).
  let poppedInView = false;
  for (let d = 6; d <= 13.9; d += .1)
    if (parcelDespawnOk(0, d, 0)) poppedInView = true;
  chk('Drive56 backwards walk 6->13.9m staring: no in-view pop',
    !poppedInView && parcelDespawnOk(0, 8, Math.PI));
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
