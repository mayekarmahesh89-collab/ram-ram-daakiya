// Drive37 P02 trace: node --experimental-strip-types carryPose.test.ts
// Headless pose-math asserts only — NOT a realism pass. Gate is
// Ratin seeing grass/parcel carry in real Chrome (T1-pickup §10).
declare const process: { exit(code: number): never };
import { carryPose, carryWeightStep, carryBlend, gripAdjustAt,
  LoadLag, mirrorCarryPose, blendCarryPose, cloneCarryPose,
  gripCarryPose, type CarryKind, type CarryPose, type V3 }
  from './carryPose.ts';
import { carryCentreLocal, carryGripsLocal, handoffEase, HANDOFF_S,
  CLASSES, lerp3, PickupFSM, pickupDt,
  wristForGrip, type GripFrame, type PickupClass } from './pickup.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const KINDS: CarryKind[] = ['parcel-fragile', 'parcel-normal',
  'parcel-heavy', 'grass-head', 'grass-shoulder'];
const SHOULDER_L: V3 = [.18, 1.33, 0], SHOULDER_R: V3 = [-.18, 1.33, 0];
const dist = (a: V3, b: V3) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// 1. Reach: every hand target inside .525 m of its shoulder across
//    speed/phase/accel/turn/seed sweep (IK clamp .98*.54=.529 must
//    never engage and silently move the hand off the grip).
let worstReach = 0, worstAt = '';
for (const kind of KINDS)
  for (const speed of [0, .8, 1.4, 2.8, 4.6])
    for (let ph = 0; ph < 6.29; ph += .35)
      for (const carryT of [0, 4.45, 15.45, 45]) {
        const p = carryPose({ kind, speed, phase: ph, carryT,
          accel: 3, turnRate: 1.2, seed: .7 });
        const rl = dist(p.handL, SHOULDER_L), rr = dist(p.handR, SHOULDER_R);
        if (Math.max(rl, rr) > worstReach) {
          worstReach = Math.max(rl, rr);
          worstAt = `${kind} v=${speed} ph=${ph.toFixed(2)} t=${carryT}`;
        }
      }
ok('all hand targets within reach .525m', worstReach <= .525,
  `worst=${worstReach.toFixed(3)}m @ ${worstAt}`);

// 2. Palm/finger frames: unit + near-orthogonal (a palm frame that
//    isn't a frame is the 84° palm disease in data form).
let frameOk = true;
for (const kind of KINDS) {
  const p = carryPose({ kind, speed: 1, phase: 1, carryT: 2 });
  for (const [palm, fing] of [[p.palmL, p.fingerL], [p.palmR, p.fingerR]] as const)
    if (Math.abs(len(palm) - 1) > 1e-6 || Math.abs(len(fing) - 1) > 1e-6
      || Math.abs(dot(palm, fing)) > .35) frameOk = false;
}
ok('palm/finger frames unit + near-orthogonal', frameOk);

// 3. Grip contact geometry: parcel palms on lower side walls
//    (hand x inside box half-width, hand y between bottom and
//    centre); grass steadying hand actually at the bundle.
for (const kind of KINDS.slice(0, 3)) {
  const p = carryPose({ kind, speed: 0, phase: 0, carryT: 0 });
  const halfW = .17 * p.loadScale, halfH = .12 * p.loadScale;
  ok(`${kind} palms on box lower sides`,
    Math.abs(p.handL[0]) <= halfW + .01
    && p.handL[1] > p.loadPos[1] - halfH && p.handL[1] < p.loadPos[1]
    && Math.abs(p.handL[2] - p.loadPos[2]) < .04,
    `handL=${p.handL.map(v => v.toFixed(2))} load=${p.loadPos.map(v => v.toFixed(2))}`);
}
{
  const head = carryPose({ kind: 'grass-head', speed: 1.05, phase: 0, carryT: 9 });
  ok('grass-head steadying hand touches bundle side',
    dist(head.handR, head.loadPos) < .24 && head.gripR && !head.gripL,
    `d=${dist(head.handR, head.loadPos).toFixed(3)}m`);
  const sh = carryPose({ kind: 'grass-shoulder', speed: 1.05, phase: 0, carryT: 9 });
  ok('grass-shoulder palm on stalks over shoulder',
    dist(sh.handL, [.30, 1.56, .05]) < .05 && sh.gripL && !sh.gripR
    && sh.palmL[1] < -.9, `handL=${sh.handL.map(v => v.toFixed(2))}`);
}

// 4. Weight read: lean/hip/stride ordering heavy > normal > fragile;
//    grass leans AWAY from shoulder load; head counter-leans.
{
  const f = carryPose({ kind: 'parcel-fragile', speed: 1, phase: 0, carryT: 0 });
  const n = carryPose({ kind: 'parcel-normal', speed: 1, phase: 0, carryT: 0 });
  const h = carryPose({ kind: 'parcel-heavy', speed: 1, phase: 0, carryT: 0 });
  ok('parcel lean-back + hip-drop + stride ordered by mass',
    h.leanPitch < n.leanPitch && n.leanPitch < f.leanPitch && f.leanPitch < 0
    && h.hipDrop > n.hipDrop && n.hipDrop > f.hipDrop
    && h.strideScale < n.strideScale && n.strideScale < f.strideScale
    && h.speedCap < n.speedCap && n.speedCap < f.speedCap);
  const sh = carryPose({ kind: 'grass-shoulder', speed: 1, phase: 0, carryT: 0 });
  ok('grass-shoulder leans away from load, head counter-leans',
    sh.leanRoll < -.06 && sh.headRoll > .04 && sh.hipShiftX < 0);
  ok('both parcel hands loaded, no arm swing',
    n.gripL && n.gripR && n.armSwing === 0);
}

// 5. Free arm swings against gait; grip hands + load bob together
//    (contact invariant: hand-load offset ~constant over phase).
{
  const a = carryPose({ kind: 'grass-head', speed: 1.05, phase: Math.PI / 2, carryT: 9 });
  const b = carryPose({ kind: 'grass-head', speed: 1.05, phase: 3 * Math.PI / 2, carryT: 9 });
  ok('grass free arm swings fore/aft with gait',
    Math.abs(a.handL[2] - b.handL[2]) > .2,
    `dz=${Math.abs(a.handL[2] - b.handL[2]).toFixed(3)}m`);
  let drift = 0;
  for (let ph = 0; ph < 6.29; ph += .3) {
    const p = carryPose({ kind: 'parcel-normal', speed: 1.6, phase: ph, carryT: 9 });
    drift = Math.max(drift,
      Math.abs((p.handL[1] - p.loadPos[1]) - (-.10)));
  }
  ok('parcel hand-load vertical offset invariant over gait', drift < .012,
    `drift=${(drift * 1000).toFixed(1)}mm (asymmetry only)`);
}

// 6. Lift ramp durations in T1 bands; release faster, never snap.
for (const [kind, lo, hi] of [['parcel-fragile', .6, .9],
  ['parcel-normal', .6, .9], ['parcel-heavy', .9, 1.4],
  ['grass-head', .9, 1.4], ['grass-shoulder', .9, 1.4]] as const) {
  let w = 0, t = 0;
  while (w < 1 && t < 3) { w = carryWeightStep(w, 1, kind, 1 / 60); t += 1 / 60; }
  ok(`${kind} lift ramp ${lo}-${hi}s`, t >= lo && t <= hi + .02, `t=${t.toFixed(2)}s`);
}
ok('blend smoothstep endpoints', carryBlend(0) === 0 && carryBlend(1) === 1
  && Math.abs(carryBlend(.5) - .5) < 1e-9);

// 7. Grip re-adjust: silent first 4 s, periodic hoist after, seeds
//    de-sync carriers.
ok('grip adjust silent <4s, hoists later, seed de-syncs',
  gripAdjustAt(2) === 0 && gripAdjustAt(4.45, 0) > .9
  && gripAdjustAt(4.45, 1) !== gripAdjustAt(13.95, 1)
  && gripAdjustAt(4.45 + 12.5, 1) > .9);

// 8. LoadLag: lags a step, settles <3 cm cap, no jelly overshoot.
{
  const lag = new LoadLag();
  lag.step([0, 1, .3], 'parcel-heavy', 1 / 60);
  let p = lag.step([0, 1.1, .3], 'parcel-heavy', 1 / 60);
  const lagAfter1 = Math.abs(1.1 - p[1]);
  let maxOver = 0;
  for (let i = 0; i < 120; i++) {
    p = lag.step([0, 1.1, .3], 'parcel-heavy', 1 / 60);
    maxOver = Math.max(maxOver, p[1] - 1.1);
  }
  ok('load lag: trails step, settles, overshoot <1cm',
    lagAfter1 > .02 && lagAfter1 <= .031 && Math.abs(p[1] - 1.1) < .002 && maxOver < .01,
    `lag1=${(lagAfter1 * 1000).toFixed(0)}mm over=${(maxOver * 1000).toFixed(1)}mm`);
}

// 9. Fragile tilt cap + warn; NaN inputs never poison the pose.
{
  const p = carryPose({ kind: 'parcel-fragile', speed: 3, phase: 1,
    carryT: 1, accel: -6, turnRate: 3 });
  ok('fragile tilt capped, warn raised',
    Math.abs(p.loadEuler[0]) <= .45 && p.tiltWarn);
  const q = carryPose({ kind: 'grass-head', speed: NaN, phase: NaN,
    carryT: NaN, accel: NaN });
  ok('NaN inputs -> finite pose',
    [...q.handL, ...q.handR, ...q.loadPos, q.leanPitch].every(Number.isFinite));
}

{
  const p = carryPose({ kind: 'grass-shoulder', speed: 1, phase: .5, carryT: 9 });
  const m = mirrorCarryPose(p);
  ok('mirror flips load side + grip hand + lean',
    m.loadPos[0] === -p.loadPos[0] && m.gripR && !m.gripL
    && m.leanRoll === -p.leanRoll && m.handR[0] === -p.handL[0]);
}

// 10. Drive43 w02 handoff: P01 lift-end pose -> steady carry pose
//     blended over HANDOFF_S. Fragile centres sit 354mm apart and
//     used to switch in ONE frame (parcel teleport + left hand
//     snaps on); same in reverse at put-down. Simulate main.ts
//     exactly: advance t by dt/HANDOFF_S, ease, blend targets.
//     Stationary hero (speed 0, phase 0, seed .37 as main.ts);
//     walking adds gait bob to the steady end only.
{
  const p01Pose = (cls: PickupClass, base: CarryPose): CarryPose => {
    const scale = cls === 'A' ? .92 : cls === 'C' ? 1.18 : 1;
    const half: V3 = [.17 * scale, .12 * scale, .06 * scale];
    const grips = carryGripsLocal(cls, half);
    const gripOf = (side: 'L' | 'R'): GripFrame =>
      grips.find(g => g.side === side) ?? { side,
        pos: [side === 'L' ? .25 : -.25, .8, .02],
        palmDir: [side === 'L' ? -1 : 1, 0, 0],
        fingerDir: [0, -.981, .196] };
    const gl = gripOf('L'), gr = gripOf('R');
    return gripCarryPose(base, {
      handL: wristForGrip(gl), handR: wristForGrip(gr),
      palmL: gl.palmDir, palmR: gr.palmDir,
      fingerL: gl.fingerDir, fingerR: gr.fingerDir,
      loadPos: carryCentreLocal(cls), leanPitch: .25, hipDrop: 0 });
  };
  const cases = [
    ['A', 'parcel-fragile', 20], ['B', 'parcel-normal', 3],
    ['C', 'parcel-heavy', 3],
  ] as const;
  for (const [cls, kind, centreCapMm] of cases) {
    const steady = carryPose({ kind, speed: 0, phase: 0,
      carryT: 1, seed: .37 });
    const start = p01Pose(cls, steady);
    const totalMm = dist(start.loadPos, steady.loadPos) * 1000;
    // Blend endpoints exact; flags from `to`; dirs unit mid-blend.
    const b0 = blendCarryPose(start, steady, 0);
    const b1 = blendCarryPose(start, steady, 1);
    const bm = blendCarryPose(start, steady, .5);
    ok(`${kind} blend endpoints exact, flags from steady`,
      dist(b0.loadPos, start.loadPos) === 0
      && dist(b0.handL, start.handL) === 0
      && dist(b1.loadPos, steady.loadPos) === 0
      && b0.gripL === steady.gripL && b0.gripR === steady.gripR
      && Math.abs(len(bm.palmL) - 1) < 1e-9
      && Math.abs(len(bm.fingerR) - 1) < 1e-9
      && bm.loadEuler[0] === steady.loadEuler[0] / 2);
    ok(`${kind} gripCarryPose load level, centre = P01 centre`,
      start.loadEuler.join() === '0,0,0'
      && dist(start.loadPos, carryCentreLocal(cls)) === 0);
    for (const [tag, from, to] of [['hoist', start, steady],
        ['regrip', steady, start]] as const) {
      for (const fps of [60, 30]) {
        const dt = 1 / fps, frames = Math.round(HANDOFF_S / dt);
        let prev = blendCarryPose(from, to, 0);
        let maxC = 0, maxH = 0, firstC = 0, lastC = 0;
        for (let i = 1; i <= frames; i++) {
          const cur = blendCarryPose(from, to,
            handoffEase(Math.min(1, i * dt / HANDOFF_S)));
          const dc = dist(cur.loadPos, prev.loadPos);
          const dh = Math.max(dist(cur.handL, prev.handL),
            dist(cur.handR, prev.handR));
          maxC = Math.max(maxC, dc); maxH = Math.max(maxH, dh);
          if (i === 1) firstC = dc;
          if (i === frames) lastC = dc;
          prev = cur;
        }
        const capC = fps === 60 ? centreCapMm : centreCapMm * 2;
        ok(`${kind} ${tag} ${fps}fps centre step max ${(maxC * 1000).toFixed(1)}mm`
          + ` (total ${totalMm.toFixed(0)}mm/${HANDOFF_S}s) first ${(firstC * 1000).toFixed(1)}`
          + ` last ${(lastC * 1000).toFixed(1)} hand max ${(maxH * 1000).toFixed(1)}mm`,
          maxC * 1000 <= capC
          && firstC * 1000 <= (fps === 60 ? 2 : 6)
          && lastC * 1000 <= (fps === 60 ? 2 : 6)
          && maxH * 1000 <= (cls === 'A' ? 20 : 6) * (fps === 60 ? 1 : 2));
      }
    }
  }
  // Snapshot clone must not alias (regrip snapshot vs live pose).
  const src = carryPose({ kind: 'parcel-fragile', speed: 0,
    phase: 0, carryT: 1, seed: .37 });
  const snap = cloneCarryPose(src);
  src.handL[0] += 1; src.loadPos[1] += 1;
  ok('cloneCarryPose snapshot does not alias live pose',
    Math.abs(snap.handL[0] - src.handL[0]) > .9
    && Math.abs(snap.loadPos[1] - src.loadPos[1]) > .9);
}
// 11. Drive44 w04: whole pickup sequence as main.ts wires it
// (stationary hero, parcel on the Dakghar step, FSM + hoist blend
// + carryW all on the clamped pickup clock). Raw frame dt 0.5s
// (?auto) / 0.1s (hitch cap) must not skip the mid phase: parcel
// per-frame delta bounded, carryW + handoffT monotonic and
// dwelling in 0.3-0.7 for several rendered frames. Before the
// clamp: class B parcel delta ~570mm in one frame at dt 0.5,
// hoist 0->1 in one frame, zero mid-handoff frames.
{
  const cases: [PickupClass, CarryKind, number][] = [
    ['A', 'parcel-fragile', 85], ['B', 'parcel-normal', 58],
    ['C', 'parcel-heavy', 40]];
  for (const [cls, kind, capMm] of cases) {
    const scale = cls === 'A' ? .92 : cls === 'C' ? 1.18 : 1;
    const rest: V3 = [0, .14 + .12 * scale, CLASSES[cls].stanceM];
    const carryC = carryCentreLocal(cls);
    const steady = carryPose({ kind, speed: 0, phase: 0, carryT: 0,
      seed: .37 }).loadPos;
    for (const rawDt of [0.5, 0.1, 1 / 60]) {
      const fsm = new PickupFSM(); fsm.start(cls, .26);
      const dt = pickupDt(rawDt);
      let prev: V3 = rest, maxDelta = 0, carryW = 0, handoffT = 1;
      let carrying = false, mono = true, midW = 0, midH = 0;
      let prevW = 0, prevH = 1;
      for (let i = 0; i < 600; i++) {
        const f = fsm.update(dt);
        if (f.event === 'lifted') { carrying = true; handoffT = 0; prevH = 0; }
        carryW = carryWeightStep(carryW, carrying ? 1 : 0, kind, dt);
        if (f.state === 'carry' && carrying)
          handoffT = Math.min(1, handoffT + dt / HANDOFF_S);
        if (carryW < prevW - 1e-9 || handoffT < prevH - 1e-9) mono = false;
        prevW = carryW; prevH = handoffT;
        if (carryW > .3 && carryW < .7) midW++;
        if (handoffT > .3 && handoffT < .7) midH++;
        const pos: V3 = f.state === 'lift'
          ? lerp3(rest, carryC, handoffEase(f.t)) as V3
          : f.state === 'carry'
            ? lerp3(carryC, steady, handoffEase(handoffT)) as V3
            : rest;
        if (f.state === 'lift') pos[1] += f.lagM;
        maxDelta = Math.max(maxDelta, dist(pos, prev)); prev = pos;
        if (carrying && handoffT >= 1 && carryW >= 1) break;
      }
      const cap = rawDt === 1 / 60 ? capMm / 2 : capMm;
      ok(`${cls} rawDt ${rawDt.toFixed(3)} parcel delta max `
        + `${(maxDelta * 1000).toFixed(0)}mm <=${cap}, carryW/handoff `
        + `monotonic, mid frames W${midW}/H${midH}`,
        maxDelta * 1000 <= cap && mono && midW >= 5 && midH >= 4
        && carryW === 1 && handoffT === 1);
    }
  }
}
// 12. Drive49 w05b: carry bob derivative continuity. -|sin phase|
//     cusped at phase 0/π (each footfall): load/hand vertical slope
//     jumped +bob -> -bob per rad (24/32/40 mm/rad parcels) in zero
//     phase. -(1-cos2phase)/2 keeps range/extrema/peak slope, slope
//     -> 0 at footfalls, jump ~0. gait=1 via speed 6, carryT 0.
{
  const h = 1e-4;
  for (const kind of KINDS) {
    const y = (ph: number) =>
      carryPose({ kind, speed: 6, phase: ph, carryT: 0 }).loadPos[1];
    let worstJump = 0, mn = 1e9, mx = -1e9, peakSlope = 0;
    for (const c of [0, Math.PI]) {
      const jump = Math.abs((y(c + h) - y(c)) / h - (y(c) - y(c - h)) / h);
      worstJump = Math.max(worstJump, jump);
    }
    for (let i = 0; i < 720; i++) {
      const ph = i / 720 * 2 * Math.PI, v = y(ph);
      mn = Math.min(mn, v); mx = Math.max(mx, v);
      peakSlope = Math.max(peakSlope,
        Math.abs((y(ph + h) - y(ph - h)) / (2 * h)));
    }
    const range = mx - mn; // = bob amplitude at gait 1
    ok(`${kind} bob slope continuous at footfalls, range=peakSlope`,
      worstJump < .001 && Math.abs(peakSlope - range) < .001
      && Math.abs(y(0) - mx) < 1e-9 && Math.abs(y(Math.PI) - mx) < 1e-9,
      `jump=${(worstJump * 1000).toFixed(3)}mm/rad range=${(range * 1000).toFixed(1)}mm peakSlope=${(peakSlope * 1000).toFixed(2)}mm/rad`);
  }
}
// 13. Drive49 w13: free-arm lift + hipDrop derivative continuity
//     (w05b left-out). +|sin phase| cusped at phase 0/π: slope
//     jumped -amp -> +amp (20 mm/rad free hand, 16 mm/rad hipDrop)
//     in zero phase. sin² keeps range/extrema/peak slope, slope
//     -> 0 at footfalls, jump ~0. gait=1 via speed 6, carryT 0.
{
  const h = 1e-4;
  const check = (name: string, y: (ph: number) => number, amp: number) => {
    let worstJump = 0, mn = 1e9, mx = -1e9, peakSlope = 0;
    for (const c of [0, Math.PI]) {
      const jump = Math.abs((y(c + h) - y(c)) / h - (y(c) - y(c - h)) / h);
      worstJump = Math.max(worstJump, jump);
    }
    for (let i = 0; i < 720; i++) {
      const ph = i / 720 * 2 * Math.PI, v = y(ph);
      mn = Math.min(mn, v); mx = Math.max(mx, v);
      peakSlope = Math.max(peakSlope,
        Math.abs((y(ph + h) - y(ph - h)) / (2 * h)));
    }
    ok(`${name} slope continuous at footfalls, range=peakSlope=amp`,
      worstJump < .001 && Math.abs(mx - mn - amp) < 1e-6
      && Math.abs(peakSlope - amp) < .001
      && Math.abs(y(0) - mn) < 1e-9 && Math.abs(y(Math.PI) - mn) < 1e-9,
      `jump=${(worstJump * 1000).toFixed(3)}mm/rad range=${((mx - mn) * 1000).toFixed(1)}mm peakSlope=${(peakSlope * 1000).toFixed(2)}mm/rad`);
  };
  check('grass-head free handL lift',
    ph => carryPose({ kind: 'grass-head', speed: 6, phase: ph, carryT: 0 }).handL[1], .01);
  check('grass-shoulder free handR lift',
    ph => carryPose({ kind: 'grass-shoulder', speed: 6, phase: ph, carryT: 0 }).handR[1], .01);
  for (const kind of KINDS)
    check(`${kind} hipDrop`,
      ph => carryPose({ kind, speed: 6, phase: ph, carryT: 0 }).hipDrop, .008);
}
console.log(fails ? `\n${fails} FAIL` : '\nALL PASS (pose math only — real-Chrome verdict still owed)');
process.exit(fails ? 1 : 0);
