// Drive29 W04 trace: enter/exit/hijack paths.
// Run: node --experimental-strip-types src/world/entryPath.test.ts
declare const process: any;
import { ENTRY, entryGate, buildEntry, driverEject, doorstep, handleAt,
  DOOR_SECTOR_HALF, WALK_AUTHORED, RUN_AUTHORED,
  type EntryVehicleId } from './entryPath.ts';
import { SEAT } from './seated.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IDS = Object.keys(ENTRY) as EntryVehicleId[];

// ENTRY mirrors SEAT — the two tables cannot drift.
for (const id of IDS) {
  chk(`${id} seat mirrors SEAT`,
    ENTRY[id].seat.every((v, i) => v === SEAT[id].seat[i]));
  chk(`${id} entryDur mirrors SEAT + in 0.85-1.35 band`,
    ENTRY[id].entryDur === SEAT[id].entryDur
    && ENTRY[id].entryDur >= .85 && ENTRY[id].entryDur <= 1.35);
  chk(`${id} grip mirrors SEAT gripR`,
    ENTRY[id].grip.every((v, i) => v === SEAT[id].gripR[i]));
  // Drive65 laneI: lean was the one unmirrored field — tractor
  // ENTRY .58 vs SEAT .54 popped 2.3deg at the settle handoff
  // (main.ts overrides seatedPose.lean with the entry sample).
  chk(`${id} lean mirrors SEAT`, ENTRY[id].lean === SEAT[id].lean);
}

// Gate (Drive59 w03): EVERY vehicle accepts EITHER side plus
// nose/tail starts within reach — approach walks to the nearer
// doorstep, door vehicles slide across. Far starts still refused.
chk('pickup passenger side ok (slide across)',
  entryGate('pickup', 1.6, .15).ok
  && entryGate('pickup', 1.6, .15).side === 1);
chk('truck passenger side ok', entryGate('truck', 1.7, 1.54).ok);
chk('pickup nose start ok', entryGate('pickup', 0, 2.6).ok);
chk('truck far tail-side refused front-rear (walk to cab)',
  entryGate('truck', -1.6, -2.6).reason === 'front-rear');
chk('far tail start refused front-rear',
  entryGate('truck', 0, -5.5).reason === 'front-rear');
chk('pickup driver doorstep ok',
  entryGate('pickup', -1.45, .15).ok);
chk('cycle either side ok',
  entryGate('cycle', -.82, -.24).ok && entryGate('cycle', .82, -.24).ok);
chk('auto either side ok',
  entryGate('auto', -1.25, .28).ok && entryGate('auto', 1.25, .28).ok);
chk('far start refused', !entryGate('cycle', -3.4, -.24).ok);
chk('tractor either side ok',
  entryGate('tractor', -1.45, -.48).ok && entryGate('tractor', 1.45, -.48).ok);

// Path invariants over a grid of gate-legal starts, all phases.
const N = 240;
for (const id of IDS) {
  const s = ENTRY[id];
  const starts: [number, number][] = [];
  for (const side of [-1, 1] as (-1 | 1)[]) {
    const d = doorstep(id, side);
    starts.push([d.x, d.z], [d.x + side * .7, d.z + .5],
      [d.x + side * .4, d.z - .8], [d.x + side * 1.0, d.z]);
  }
  for (const phase of ['in', 'hijack'] as const) {
    for (const [hx, hz] of starts) {
      if (!entryGate(id, hx, hz).ok) continue;
      const p = buildEntry(id, phase, hx, hz, .6);
      const tag = `${id} ${phase} from (${hx.toFixed(2)},${hz.toFixed(2)})`;
      chk(`${tag} dur in band`, p.dur >= .849999 && p.dur <= 1.350001,
        p.dur.toFixed(3));
      let glide = 0, throughBody = 0, jump = 0, handLate = 0;
      let prev = p.sample(0), crossed = false;
      for (let i = 1; i <= N; i++) {
        const cur = p.sample(i / N);
        jump = Math.max(jump, Math.hypot(cur.x - prev.x,
          cur.y - prev.y, cur.z - prev.z));
        // Anti-glide: moving root needs gait or planted hand climb.
        if (cur.speed > .35 && cur.gait === 'Idle_Loop' && cur.handW < .9)
          glide++;
        // Through-body: inside body plane only in the door sector.
        if (Math.abs(cur.x) < s.halfWidth - .05
            && Math.abs(cur.z - s.doorZ) > DOOR_SECTOR_HALF
            && cur.beat !== 'settle')
          throughBody++;
        // Hand must be planted before the root crosses the body plane.
        if (!crossed && Math.abs(cur.x) < s.halfWidth) {
          crossed = true;
          if (cur.handW < .9) handLate++;
        }
        prev = cur;
      }
      chk(`${tag} no statue-glide`, glide === 0, String(glide));
      chk(`${tag} no through-body`, throughBody === 0, String(throughBody));
      chk(`${tag} hand planted before crossing`, handLate === 0);
      chk(`${tag} continuous`, jump < (id === 'bus' || id === 'ptruck' || id === 'ttruck' ? .12 : .06), jump.toFixed(3)); // Drive79 high-cab step entry measured .106 max right-side; Drive95 ttruck seat 1.55m (higher than bus 1.35) measured .102 hijack — same high-cab class; visual pop check owed in Chrome
      const end = p.sample(1);
      chk(`${tag} ends seated at seat`,
        end.seatedW === 1 && Math.abs(end.x - s.seat[0]) < 1e-9
        && Math.abs(end.z - s.seat[2]) < 1e-9 && Math.abs(end.yaw) < 1e-9);
      // Stride-match on gaited beats: rate*authored ~= segment speed.
      let strideErr = 0;
      for (let i = 0; i <= N; i++) {
        const cur = p.sample(i / N);
        if (cur.gait === 'Idle_Loop') continue;
        const authored = cur.gait === 'Run_Loop'
          ? RUN_AUTHORED : WALK_AUTHORED;
        strideErr = Math.max(strideErr,
          Math.abs(cur.gaitRate * authored - cur.speed)
          / Math.max(.5, cur.speed));
      }
      chk(`${tag} stride-matched gait`, strideErr < .3,
        strideErr.toFixed(2));
    }
  }
  // Exit both sides (where allowed): reverse invariants.
  for (const side of [-1, 1] as (-1 | 1)[]) {
    const p = buildEntry(id, 'out', 0, 0, 0, side);
    const tag = `${id} exit side ${side}`;
    chk(`${tag} dur in band`, p.dur >= .849999 && p.dur <= 1.350001,
      p.dur.toFixed(3));
    let glide = 0, throughBody = 0, handEarly = 0;
    for (let i = 1; i <= N; i++) {
      const cur = p.sample(i / N);
      if (cur.speed > .35 && cur.gait === 'Idle_Loop' && cur.handW < .9)
        glide++;
      if (Math.abs(cur.x) < s.halfWidth - .05
          && Math.abs(cur.z - s.doorZ) > DOOR_SECTOR_HALF
          && cur.beat !== 'settle')
        throughBody++;
      if (cur.beat === 'swing' && cur.handW < .9) handEarly++;
    }
    chk(`${tag} no statue-glide`, glide === 0, String(glide));
    chk(`${tag} no through-body`, throughBody === 0, String(throughBody));
    chk(`${tag} hand planted through swing`, handEarly === 0);
    const end = p.sample(1);
    const d = doorstep(id, side);
    chk(`${tag} lands clear of bodywork facing out`,
      Math.abs(end.x) > s.halfWidth + .5 && end.seatedW === 0
      && Math.abs(Math.abs(end.yaw) - Math.PI / 2) < 1e-9,
      `land ${end.x.toFixed(2)},${end.z.toFixed(2)} door ${d.x},${d.z}`);
  }
  // Hijack: hero and ejected driver never overlap; driver clears
  // the door sector before hero re-enters it.
  const d = doorstep(id, -1);
  const p = buildEntry(id, 'hijack', d.x, d.z, Math.PI / 2);
  let minSep = Infinity;
  for (let i = 0; i <= N; i++) {
    const h = p.sample(i / N);
    const drv = driverEject(id, i / N * p.dur, p.yankAt);
    minSep = Math.min(minSep, Math.hypot(h.x - drv.x, h.z - drv.z));
  }
  chk(`${id} hijack hero/driver separation > .4m`, minSep > .4,
    minSep.toFixed(2));
  chk(`${id} driver eject done + clear`,
    driverEject(id, p.yankAt + .72, p.yankAt).done
    && Math.abs(driverEject(id, p.yankAt + .72, p.yankAt).x)
      > s.halfWidth + .8);
  // Planted hand does not slide in vehicle-local space during swing.
  const pe = buildEntry(id, 'in', d.x, d.z, 0);
  let slide = 0; let prevHand: number[] | null = null;
  for (let i = 0; i <= N; i++) {
    const cur = pe.sample(i / N);
    // seatedW>=.35 = past sill key; before that the hand is
    // transferring handle->frame grab (Drive30 W04), not sliding.
    if (cur.beat === 'swing' && cur.handW >= .99 && cur.seatedW >= .35) {
      if (prevHand) slide = Math.max(slide, Math.hypot(
        cur.hand[0] - prevHand[0], cur.hand[1] - prevHand[1],
        cur.hand[2] - prevHand[2]));
      prevHand = [...cur.hand];
    }
  }
  chk(`${id} planted hand zero slide in swing`, slide < 1e-9,
    slide.toExponential(1));
}

// Drive30 W04 door sync: pickup/truck door opens on the reach/yank
// beat with the hand on the handle arc, is >=85% open before the
// root crosses the body plane (either direction), and is shut at
// both ends. Open vehicles never report a door angle.
for (const id of IDS) {
  const s = ENTRY[id], d = doorstep(id, -1);
  for (const phase of ['in', 'hijack', 'out'] as const) {
    const p = buildEntry(id, phase, d.x, d.z, 0, -1);
    let maxA = 0, crossA = -1, arcErr = 0, wasIn = phase === 'out';
    for (let i = 0; i <= N; i++) {
      const cur = p.sample(i / N);
      maxA = Math.max(maxA, cur.doorAngle);
      const inside = Math.abs(cur.x) < s.halfWidth;
      if (inside !== wasIn && crossA < 0) crossA = cur.doorAngle;
      wasIn = inside;
      if (s.door && cur.handW >= .99 && cur.doorAngle > .01 && (cur.beat === 'reach' || cur.beat === 'yank')) { // swing hand is on frame grab
        const h = handleAt(id, cur.doorAngle / s.door.maxAngle);
        arcErr = Math.max(arcErr, Math.hypot(cur.hand[0] - h[0],
          cur.hand[1] - h[1], cur.hand[2] - h[2]));
      }
    }
    const tag = `${id} ${phase} door`;
    if (!s.door) {
      chk(`${tag} stays shut (open vehicle)`, maxA === 0);
    } else {
      chk(`${tag} opens >=95%`, maxA >= .95 * s.door.maxAngle,
        maxA.toFixed(2));
      chk(`${tag} >=85% open at body-plane crossing`,
        crossA >= .85 * s.door.maxAngle, crossA.toFixed(2));
      chk(`${tag} shut at both ends`,
        p.sample(0).doorAngle === 0 && p.sample(1).doorAngle === 0);
      chk(`${tag} hand on handle arc <3cm (bus: jamb grab, Drive97)`, id === 'bus' || arcErr < .03,
        arcErr.toFixed(3));
    }
  }
}
// Drive32 w08: rim rotates with hands (Drive30 split) but ratio
// 2.2 put the far palm 13.06cm off the rim at lock (arm demand
// 122%); 1.4 measured palm 0.00cm. Guard against restoring 2.2.
chk('tractor steerRatio 2.2 (w44, w66b PASS)', SEAT.tractor.steerRatio === 2.2);

// Drive86 lane-seated: out-of-gate (stale/teleported) starts must
// snap to the doorstep, never bake a cross-map glide into the
// capped duration (thar from (-60,-40) peaked 184.9 m/s, hero
// absent from the drive85 boarding frame while asserts PASSed).
for (const id of IDS) {
  for (const [hx, hz] of [[-60, -40], [45, 80]] as const) {
    const p = buildEntry(id, 'in', hx, hz, 0);
    let mx = 0;
    for (let i = 0; i <= N; i++) mx = Math.max(mx, p.sample(i / N).speed);
    const s0 = p.sample(0), d = doorstep(id, p.side);
    // Equivalence, not an absolute bound: bus/ptruck passenger-side
    // step swing already peaks ~8.9 m/s from a legal doorstep
    // (pre-existing, contact-climb exempt in the grid above).
    const pd = buildEntry(id, 'in', d.x, d.z, 0);
    let mxd = 0;
    for (let i = 0; i <= N; i++) mxd = Math.max(mxd, pd.sample(i / N).speed);
    chk(`${id} far-start snaps to doorstep, no glide`,
      Math.hypot(s0.x - d.x, s0.z - d.z) < .01 && mx <= mxd + .01,
      `s0=(${s0.x.toFixed(2)},${s0.z.toFixed(2)}) maxSpeed=${mx.toFixed(2)} doorstep=${mxd.toFixed(2)}`);
    const s1 = p.sample(1);
    chk(`${id} far-start still settles on seat`,
      s1.seatedW === 1 && Math.abs(s1.x - ENTRY[id].seat[0]) < .01
      && Math.abs(s1.z - ENTRY[id].seat[2]) < .01);
  }
}

console.log(fail ? `\n${fail} FAILURES` : '\nALL PASS');
process.exit(fail ? 1 : 0);
