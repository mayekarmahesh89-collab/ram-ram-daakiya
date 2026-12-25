// Drive30 w01: spawn snap — frame 1 settled, lens clear of geometry.
// Run: node --experimental-strip-types src/camera/chase.test.ts
import { ChaseCamera, parseProofCam, CHASE_PITCH,
  speedFovGain, speedLookAhead, speedPullback,
  speedShakeAmp, speedShakeHz } from './chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

const mkCam = (): any => ({
  position: { x: 0, y: 0, z: 0, copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
  lookAt() {}, rotateZ() {}, fov: 58, updateProjectionMatrix() {} });

// Dirty state from a previous vehicle/teleport, then snap to opening.
const cam: any = mkCam(); const chase = new ChaseCamera(cam);
chase.yaw = 1.9; chase.dist = 9.4; chase.baseDist = 9.4;
chase.drag(400, 200, 0); chase.addTrauma(1); chase.alignTo(0.5);
const heading = Math.atan2(-1.8, -5.5); // OPENING_STAGE.heading
chase.snapTo(heading, 5.5); chase.pullMinDist = 1.6;
// Shop OBB (centre -18,44 hw5 hd4.48) + forecourt boxes as main passes.
const boxes = [{ x: -18, z: 44, hw: 5, hd: 4.48, rot: 0 },
  { x: -18, z: 49.9, hw: 5, hd: 1.3, rot: 0 }];
chase.update(1 / 60, 0, { x: -16.2, y: 0, z: 54.0 }, heading, 0, 0, true, [], boxes);
const p = cam.position;
ok('frame1 camera south of hero, settled dist',
  p.z > 58 && p.z < 59.5 && Math.abs(chase.yaw - heading) < 0.01,
  `cam=${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} yaw=${chase.yaw.toFixed(3)}`);
ok('frame1 lens outside shop/forecourt boxes',
  boxes.every(b => Math.abs(p.x - b.x) > b.hw || Math.abs(p.z - b.z) > b.hd));
// No ease-in drift over the next second at standstill.
const x0 = p.x, z0 = p.z;
for (let i = 0; i < 60; i++)
  chase.update(1 / 60, i / 60, { x: -16.2, y: 0, z: 54.0 }, heading, 0, 0, true, [], boxes);
ok('standstill camera stable 1s (no settle slide)',
  Math.hypot(p.x - x0, p.z - z0) < 0.05,
  `drift=${Math.hypot(p.x - x0, p.z - z0).toFixed(3)}m`);
// Drive32 w33 ?cam= proof views: offset sign law (camera at
// target-(sin,cos)(heading+offset)*dist, heading 0 = forward +Z,
// left +X): side-l lens must sit at +X, side-r at -X, rear at -Z.
const lensAt = (v: string) => { const c = parseProofCam(v)!;
  return { x: -Math.sin(c.yawOffset), z: -Math.cos(c.yawOffset), c }; };
ok('cam=rear behind', Math.abs(lensAt('rear').z + 1) < 1e-9);
ok('cam=side = side-l, lens +X (passenger side)',
  lensAt('side').x > .999 && lensAt('side-l').x > .999 &&
  lensAt('left').x > .999);
ok('cam=side-r lens -X', lensAt('side-r').x < -.999);
ok('cam=front lens +Z, rear3q rear-left quadrant',
  lensAt('front').z > .999 &&
  lensAt('rear3q').x > .7 && lensAt('rear3q').z < -.7);
ok('cam numeric degrees + dist clamp',
  Math.abs(parseProofCam('-90')!.yawOffset + Math.PI / 2) < 1e-9 &&
  parseProofCam('side,4.5')!.dist === 4.5 &&
  parseProofCam('side,99')!.dist === 14 &&
  parseProofCam('side,1')!.dist === 2.5);
ok('cam unknown/invalid = no override',
  parseProofCam('nope') === null && parseProofCam('') === null &&
  parseProofCam(null) === null && parseProofCam('side,abc') === null &&
  parseProofCam('side,4,5') === null);
// Drive34: speed FOV must actually reach the lens. main.ts used
// to reset cam.fov to 58/74 in updateDlgCam after every
// chase.update, so rendered FOV was 58.0 at every speed and the
// drive10/13/16 widening was dead. Chase now owns FOV from
// baseFov (58 landscape / 74 portrait, portrait gain halved).
{
  const steadyFov = (kmh: number, baseFov = 58, reduced = false) => {
    const c2: any = mkCam(); c2.fov = baseFov;
    const ch = new ChaseCamera(c2);
    ch.baseDist = 7.4; ch.pullMinDist = 3.4; ch.baseFov = baseFov;
    ch.reducedMotion = reduced;
    let z = 0; const sp = kmh / 3.6;
    for (let i = 0; i < 600; i++) { z += sp / 60;
      ch.update(1 / 60, i / 60, { x: 0, y: 0, z }, 0, sp, 0, false,
        [], [], 0, sp > 0 ? 1 : sp < 0 ? -1 : 0, 0); }
    return c2.fov;
  };
  const near = (a: number, b: number) => Math.abs(a - b) <= .4;
  ok('Drive34 landscape FOV rest/50/152 = 58/65.7/82.2', // Drive72 lane09 FOV shoulder
    near(steadyFov(0), 58) && near(steadyFov(50), 65.7)
      && near(steadyFov(152), 82.2),
    `${steadyFov(0).toFixed(1)}/${steadyFov(50).toFixed(1)}/${steadyFov(152).toFixed(1)}`);
  ok('Drive34 portrait FOV rest/50/152 = 74/77.9/86.1 (half gain)', // Drive72 lane09
    near(steadyFov(0, 74), 74) && near(steadyFov(50, 74), 77.9)
      && near(steadyFov(152, 74), 86.1),
    `${steadyFov(0, 74).toFixed(1)}/${steadyFov(50, 74).toFixed(1)}/${steadyFov(152, 74).toFixed(1)}`);
  ok('Drive60 w02 FOV non-saturating 40->120 widening',
    steadyFov(60)-steadyFov(40) > 2.4 && steadyFov(120)-steadyFov(100) > 2.4
    && steadyFov(160)-steadyFov(80) > 9,
    `${steadyFov(40).toFixed(1)}/${steadyFov(80).toFixed(1)}/${steadyFov(120).toFixed(1)}/${steadyFov(160).toFixed(1)}`);
  ok('Drive34 reduced-motion FOV = baseFov at speed (58/74)',
    near(steadyFov(96, 58, true), 58) && near(steadyFov(96, 74, true), 74));
  ok('Drive34 reverse FOV stays near base (no widening backwards)',
    steadyFov(-10) <= 59.2, `${steadyFov(-10).toFixed(1)}`);
  // Source guard: the stomp lived in main.ts, outside this unit.
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  // @ts-ignore node builtin in test
  const { dirname, join } = await import('node:path');
  // @ts-ignore node builtin in test
  const { fileURLToPath } = await import('node:url');
  const mainSrc = readFileSync(join(
    dirname(fileURLToPath(import.meta.url)), '..', 'main.ts'), 'utf8');
  ok('Drive34 main.ts does not reset cam.fov after chase.update',
    !mainSrc.includes('cam.fov = chaseFov()')
      && mainSrc.includes('chase.baseFov = chaseFov()'));
}
// Drive42 w16: pull-in when the target sits inside the INFLATED
// obstacle (enter/tMin < 0) must test REAL geometry, not the
// centre direction. Was: pad-only graze collapsed the lens to
// 0.21 m horiz / y 6.58 top-down; diagonal ray across a long wall
// (centre away) got no pull-in and the gaadi was occluded behind
// the wall end at full 7.11 m distance.
{
  const run = (target: any, heading: number, obs: any[], boxes: any[]) => {
    const c3: any = mkCam(); const ch = new ChaseCamera(c3);
    ch.baseDist = 7.4; ch.pullMinDist = 3.4; ch.yaw = heading;
    for (let i = 0; i < 180; i++)
      ch.update(1 / 60, i / 60, target, heading, 5, 0, false,
        obs, boxes, 0, 1, heading);
    return c3.position;
  };
  const wall = { x: 0, z: 0, hw: 10, hd: .5, rot: 0 };
  // Parallel 0.2 m off the wall face: ray inside pad, never crosses
  // real geometry -> full distance, normal height (was 0.21 m/6.58).
  const par = run({ x: 8, y: 0, z: .7 }, Math.PI / 2, [], [wall]);
  ok('Drive42 parallel wall pad-graze keeps distance (no top-down collapse)',
    Math.hypot(par.x - 8, par.z - .7) > 6 && par.y < 4,
    `horiz=${Math.hypot(par.x - 8, par.z - .7).toFixed(2)} y=${par.y.toFixed(2)}`);
  // Pad graze past a tree circle (perp .5 > r .3): full distance.
  const graze = run({ x: 0, y: 0, z: 0 }, 0, [{ x: .5, z: -.4, r: .3 }], []);
  ok('Drive42 tree pad-graze keeps distance', graze.z < -6,
    `lens z=${graze.z.toFixed(2)} y=${graze.y.toFixed(2)}`);
  // Diagonal away from the long wall: segment must not cross the
  // real wall (pull in + lift instead of occluding at full dist).
  for (const deg of [-20, -35, -45, -60]) {
    const hd = deg * Math.PI / 180;
    const p3 = run({ x: 8, y: 0, z: .7 }, hd, [], [wall]);
    let cross = false;
    for (let t = 0; t <= 1; t += .005) {
      const px = 8 + (p3.x - 8) * t, pz = .7 + (p3.z - .7) * t;
      if (Math.abs(px) < wall.hw && Math.abs(pz) < wall.hd) cross = true;
    }
    ok(`Drive42 diagonal long-wall ${deg}deg segment clear of wall`,
      !cross && Math.hypot(p3.x - 8, p3.z - .7) < 2.5,
      `horiz=${Math.hypot(p3.x - 8, p3.z - .7).toFixed(2)} cross=${cross}`);
  }
  // Real crossing still pulls: ray straight into a tree inside pad,
  // and backed-to-wall steady clearance keeps the pad.
  const into = run({ x: 0, y: 0, z: 0 }, 0, [{ x: 0, z: -.4, r: .3 }], []);
  ok('Drive42 ray into real tree still pulls in', into.z > -2.5,
    `lens z=${into.z.toFixed(2)}`);
  const backed = run({ x: 0, y: 0, z: 0 }, 0, [],
    [{ x: 0, z: -6, hw: 5, hd: 2, rot: 0 }]); // face z=-4
  ok('Drive42 backed-to-wall clearance >= pad-ish (0.3)',
    backed.z + 4 >= .3, `clear=${(backed.z + 4).toFixed(3)}`);
}
// Drive51 w17: pickup dead-rear head visibility. GLB raycast probe
// (real pickup.glb + interior tub, head grid y1.21-1.53): pitch .24
// head 0% visible, .12 head 44%, torso 33% both; truck 0% at every
// pitch (cargo body), so truck pitch is unchanged. Numeric gate
// here (no GLB in this suite): settled rest lens + ray height at
// the measured cab-back top edge (y1.52, z-.84) / roof rear edge
// (y1.61, z-.81) for head points (x-.38, z.21).
{
  ok('Drive90/93/94 pitch table pickup/auto/bus/ptruck/tractor .08, truck .18, open .24',
    CHASE_PITCH.pickup === .08 && CHASE_PITCH.truck === .18
    && CHASE_PITCH.sedan === .08 && CHASE_PITCH.lorry === .12
    && CHASE_PITCH.rpickup === .12 && CHASE_PITCH.auto === .08
    && CHASE_PITCH.bus === .08 && CHASE_PITCH.ptruck === .08
    && CHASE_PITCH.tractor === .08 // Drive94 canopy crown 6->12/12
    && ['cycle', 'scooter', 'bike']
      .every(id => CHASE_PITCH[id] === .24));
  const settle = (pitch: number) => {
    const c: any = mkCam(); const ch = new ChaseCamera(c);
    ch.baseDist = 7.4; ch.pullMinDist = 3.4; ch.pitch = pitch;
    ch.snapTo(0, 7.4);
    for (let i = 0; i < 600; i++)
      ch.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
        false, [], [], 0, 0, 0);
    return { c, ch };
  };
  const rayYat = (cam: any, headY: number, z: number) =>
    cam.y + (headY - cam.y) * (z - cam.z) / (.24 - cam.z); // Drive90 head z post-x1.09 seat
  const oldL = settle(.24).c.position, newL = settle(CHASE_PITCH.pickup).c.position;
  ok('Drive90 rest lens .24=(3.15,-6.33) -> .08=(2.12,-6.49)',
    Math.abs(oldL.y - 3.15) < .02 && Math.abs(oldL.z + 6.33) < .02
    && Math.abs(newL.y - 2.12) < .02 && Math.abs(newL.z + 6.49) < .02,
    `old=${oldL.y.toFixed(2)},${oldL.z.toFixed(2)} new=${newL.y.toFixed(2)},${newL.z.toFixed(2)}`);
  // Drive90 scaled geometry (x1.09): cab-back top edge y1.657
  // z-.916, crown y1.62. GLB raycast head 6/12 @.12 -> 9/12 @.08.
  ok('Drive90 head-low y1.32 ray clears cab-back edge at .08',
    rayYat(newL, 1.32, -.916) < 1.60,
    `new=${rayYat(newL, 1.32, -.916).toFixed(2)} edge=1.657`);
  ok('Drive90 pagdi crown y1.62 still roof-hidden (honest partial)',
    rayYat(newL, 1.62, -.916) > 1.657
    && rayYat(oldL, 1.62, -.916) > rayYat(newL, 1.62, -.916),
    `ray=${rayYat(newL, 1.62, -.916).toFixed(2)} edge=1.657`);
  // No interior clip: rest lens >4m behind tail (z-2.42), >.7m
  // over roof (1.652); at the 3.4m pull floor still behind/above.
  const floorY = 1.6 + Math.sin(CHASE_PITCH.pickup) * 3.4;
  const floorZ = -Math.cos(CHASE_PITCH.pickup) * 3.4;
  ok('Drive90 lens clear of tail/roof at rest and pull floor',
    newL.z < -2.63 - 3.5 && newL.y > 1.80 + .3
    && floorZ < -2.63 - .7 && floorY > 1.80 + .05,
    `rest z=${newL.z.toFixed(2)} y=${newL.y.toFixed(2)} floor z=${floorZ.toFixed(2)} y=${floorY.toFixed(2)}`);
  // Vehicle-switch pitch change eases, no one-frame lens pop.
  const { c, ch } = settle(.24);
  const y0 = c.position.y; ch.pitch = CHASE_PITCH.pickup;
  ch.update(1 / 60, 10, { x: 0, y: 0, z: 0 }, 0, 0, 0, false, [], [], 0, 0, 0);
  const dy1 = Math.abs(c.position.y - y0);
  for (let i = 0; i < 180; i++)
    ch.update(1 / 60, 10 + i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
      false, [], [], 0, 0, 0);
  ok('Drive90 pitch switch eases (frame1 <5cm, settled 2.12)',
    dy1 < .05 && Math.abs(c.position.y - 2.12) < .02,
    `dy1=${dy1.toFixed(3)} y=${c.position.y.toFixed(2)}`);
}
// Drive52 w02: truck head through the rear window. Alpha-aware
// GLB raycast (real truck.glb + tub, head grid y1.69-2.01
// x-.55..-.35 z1.47): cargo top y1.42 never blocked the head —
// the cab rear wall behind the glass pane (x+-.62, y1.62-2.08,
// z.97) did, its alpha-cut island offset (head 18% sliver,
// torso 0%; yaw offset 5deg -> 2%). assets.ts discards the wall
// inside the pane rect; pitch .18 then gives head 100% rest +
// 50 km/h, torso top row 20% (numeric gate here, no GLB):
// settled rest lens + ray height at the pane plane z.97.
{
  const settleTruck = (pitch: number, speed = 0) => {
    const c: any = mkCam(); const ch = new ChaseCamera(c);
    ch.baseDist = 9.4; ch.pullMinDist = 4.6; ch.pitch = pitch;
    ch.snapTo(0, 9.4);
    let z = 0;
    for (let i = 0; i < 600; i++) { z += speed / 60;
      ch.update(1 / 60, i / 60, { x: 0, y: 0, z }, 0, speed, 0,
        false, [], [], 0, speed > 0 ? 1 : 0, 0); }
    // Lens relative to the (moved) target.
    return { x: c.position.x, y: c.position.y, z: c.position.z - z };
  };
  const rayYatPane = (cam: any, headY: number) =>
    cam.y + (headY - cam.y) * (.97 - cam.z) / (1.47 - cam.z);
  const rest = settleTruck(CHASE_PITCH.truck);
  const fast = settleTruck(CHASE_PITCH.truck, 50 / 3.6);
  const oldRest = settleTruck(.24);
  ok('Drive52 w02 truck rest lens .24=(3.57,-8.03) -> .18=(3.08,-8.14)',
    Math.abs(oldRest.y - 3.57) < .02 && Math.abs(oldRest.z + 8.03) < .02
    && Math.abs(rest.y - 3.08) < .02 && Math.abs(rest.z + 8.14) < .02,
    `old=${oldRest.y.toFixed(2)},${oldRest.z.toFixed(2)} new=${rest.y.toFixed(2)},${rest.z.toFixed(2)}`);
  ok('Drive52 w02 pagdi-top y2.01 ray inside pane top 2.08 only at .18',
    rayYatPane(oldRest, 2.01) > 2.08
    && rayYatPane(rest, 2.01) < 2.075 && rayYatPane(fast, 2.01) < 2.075,
    `old=${rayYatPane(oldRest, 2.01).toFixed(3)} rest=${rayYatPane(rest, 2.01).toFixed(3)} 50kmh=${rayYatPane(fast, 2.01).toFixed(3)} paneTop=2.08`);
  ok('Drive52 w02 head centre/low rays well inside pane (1.62-2.08)',
    rayYatPane(rest, 1.85) > 1.85 && rayYatPane(rest, 1.85) < 1.98
    && rayYatPane(rest, 1.69) > 1.70 && rayYatPane(rest, 1.69) < 1.82,
    `centre=${rayYatPane(rest, 1.85).toFixed(3)} low=${rayYatPane(rest, 1.69).toFixed(3)}`);
  // No clip: rest lens 5.56m behind tail (z-2.58), .79m over
  // cab roof (2.295); at the 4.6m pull floor y2.42/z-4.53.
  const floorY = 1.6 + Math.sin(CHASE_PITCH.truck) * 4.6;
  const floorZ = -Math.cos(CHASE_PITCH.truck) * 4.6;
  ok('Drive52 w02 truck lens clear of tail/roof at rest and pull floor',
    rest.z < -2.58 - 5 && rest.y > 2.295 + .7
    && floorZ < -2.58 - 1.9 && floorY > 2.295 + .1,
    `rest z=${rest.z.toFixed(2)} y=${rest.y.toFixed(2)} floor z=${floorZ.toFixed(2)} y=${floorY.toFixed(2)}`);
}

// Drive57 w04: smoothed look-ahead. Was the only speed-coupled
// framing channel tracking instantaneous velMag: collision stop
// 50->0 km/h teleported the aim 3.61 m in one frame (~4.8deg
// pitch snap), +-2 m/s 5 Hz jitter shook it sd 0.37 m. Tau .18 s
// exponential; steady framing must stay bit-identical.
{
  const mkLook = () => {
    const c: any = { position: { x: 0, y: 0, z: 0,
        copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
      look: [0, 0, 0],
      lookAt(x: number, y: number, z: number) { this.look = [x, y, z]; },
      rotateZ() {}, fov: 58, updateProjectionMatrix() {} };
    const ch = new ChaseCamera(c);
    ch.baseDist = 7.4; ch.pullMinDist = 3.4; ch.snapTo(0, 7.4);
    let z = 0;
    // Aim offset along travel (+Z fwd; reverse yaw flips sign).
    const step = (sp: number, dt = 1 / 60, onFoot = false) => {
      z += sp * dt;
      ch.update(dt, 0, { x: 0, y: 0, z }, 0, sp, 0, onFoot,
        [], [], 0, sp > 0 ? 1 : sp < 0 ? -1 : 0, 0);
      return c.look[2] - z;
    };
    return { c, ch, step };
  };
  const a = mkLook(); let aim = 0;
  for (let i = 0; i < 600; i++) aim = a.step(50 / 3.6);
  ok('Drive57 w04 steady 50km/h aim unchanged 3.61m',
    Math.abs(aim - 3.611) < .01, `aim=${aim.toFixed(3)}`);
  const d1 = a.step(0) - aim; // collision stop, one frame
  let prev = aim + d1, mono = true;
  for (let i = 0; i < 59; i++) { const v = a.step(0);
    if (v > prev + 1e-9 || v < -1e-9) mono = false; prev = v; }
  ok('Drive57 w04 collision stop frame delta <=0.35m (was 3.61)',
    Math.abs(d1) <= .35, `delta=${d1.toFixed(3)}`);
  ok('Drive57 w04 aim settles <5cm in 1s, monotone, no overshoot',
    mono && Math.abs(prev) < .05, `residual=${prev.toFixed(3)} mono=${mono}`);
  // Frame-rate independence of the decay (exp, not dt*k lerp).
  const decay = (hz: number) => { const b = mkLook();
    for (let i = 0; i < 600; i++) b.step(50 / 3.6);
    let v = 0; for (let i = 0; i < hz / 2; i++) v = b.step(0, 1 / hz);
    return v; };
  const d10 = decay(10), d60 = decay(60), d144 = decay(144);
  ok('Drive57 w04 decay frame-rate independent 10/60/144Hz',
    Math.abs(d10 - d60) < .01 && Math.abs(d144 - d60) < .01,
    `${d10.toFixed(3)}/${d60.toFixed(3)}/${d144.toFixed(3)}`);
  // Speed/slip jitter: aim sd and mean.
  const j = mkLook(); const aims: number[] = [];
  for (let i = 0; i < 1200; i++) {
    const v = j.step(14 + 2 * Math.sin(i / 60 * 2 * Math.PI * 5));
    if (i > 600) aims.push(v);
  }
  const mean = aims.reduce((x, y) => x + y) / aims.length;
  const sd = Math.sqrt(aims.reduce((x, y) => x + (y - mean) ** 2, 0)
    / aims.length);
  const maxD = Math.max(...aims.slice(1).map((v, i) => Math.abs(v - aims[i])));
  ok('Drive57 w04 5Hz jitter aim sd <=0.09m (was 0.37), mean unbiased',
    sd <= .09 && Math.abs(mean - 3.64) < .05 && maxD <= .06,
    `mean=${mean.toFixed(3)} sd=${sd.toFixed(3)} maxFrame=${maxD.toFixed(3)}`);
  // Accel ramp responsiveness: lag at end of 0->50km/h in 4 s.
  const r = mkLook(); let rampAim = 0;
  for (let i = 0; i <= 240; i++) rampAim = r.step((50 / 3.6) * i / 240);
  ok('Drive57 w04 accel-ramp aim lag <=0.20m (<6% of 3.61)',
    3.611 - rampAim <= .20 && rampAim < 3.611,
    `aim=${rampAim.toFixed(3)} lag=${(3.611 - rampAim).toFixed(3)}`);
  // Reverse steady framing + on-foot exit ease, snap reset.
  const rv = mkLook(); let revAim = 0;
  for (let i = 0; i < 600; i++) revAim = rv.step(-10 / 3.6);
  ok('Drive57 w04 steady reverse 10km/h aim unchanged -2.22m',
    Math.abs(revAim + 2.224) < .01, `aim=${revAim.toFixed(3)}`);
  const f = mkLook(); let fAim = 0;
  for (let i = 0; i < 600; i++) fAim = f.step(50 / 3.6);
  const footD = f.step(0, 1 / 60, true) - fAim;
  ok('Drive57 w04 on-foot exit frame delta <=0.35m (was 3.61)',
    Math.abs(footD) <= .35, `delta=${footD.toFixed(3)}`);
  f.ch.snapTo(0, 5.5);
  ok('Drive57 w04 snapTo zeroes aim (spawn frame at rest)',
    Math.abs(f.step(0, 1 / 60, true)) < .01);
}
// Drive63 lane08: speed cues must keep separating 60/100/140/180
// (look-ahead capped at 104kmh, pullback at 113; 120+ framed
// identically). Village curve below the old caps bit-identical;
// tails bounded (look <=9.1m, pullback <=2.0m) so no runaway.
{
  const kmh = [60, 100, 140, 180];
  const fov = kmh.map(speedFovGain);
  const look = kmh.map(k => speedLookAhead(k / 3.6));
  const pull = kmh.map(k => speedPullback(k / 3.6));
  const steps = (a: number[]) => a.slice(1).map((v, i) => v - a[i]);
  ok('Drive63 FOV gain steps >=5deg per 40kmh to 180',
    steps(fov).every(d => d >= 5), fov.map(v => v.toFixed(1)).join('/'));
  ok('Drive63 look-ahead steps >=0.4m per 40kmh to 180 (was flat 120+)',
    steps(look).every(d => d >= .4), look.map(v => v.toFixed(2)).join('/'));
  ok('Drive63 pullback steps >=0.28m per 40kmh to 180 (was flat 120+)',
    steps(pull).every(d => d >= .28), pull.map(v => v.toFixed(2)).join('/'));
  ok('Drive63 village framing bit-identical (look/pull @100kmh)',
    Math.abs(look[1] - 7.222) < .001 && Math.abs(pull[1] - .972) < .001
    && Math.abs(speedLookAhead(50 / 3.6) - 3.611) < .001);
  ok('Drive63 tails bounded (no nausea runaway; lane13 bounds below)',
    speedLookAhead(100) < 9.55 && speedPullback(100) < 2.3
    && speedFovGain(0) === 0 && speedLookAhead(0) === 0);
}
// Drive64 lane13: per-20kmh step floors to 180 (lane08 gated only
// 40kmh steps; its exp tails decayed to look 0.18m / pull 0.12m
// per 20kmh at 160-180) + speed micro-shake (was: no speed term,
// 180 glass-still like 80). Village anchors unchanged.
{
  const kmh = [100, 120, 140, 160, 180];
  const st = (f: (k: number) => number) =>
    kmh.slice(1).map((k, i) => f(k) - f(kmh[i]));
  ok('Drive64 FOV step >=2.5deg/20kmh 100-180',
    st(speedFovGain).every(d => d >= 2.5),
    st(speedFovGain).map(d => d.toFixed(2)).join('/'));
  ok('Drive64 look step >=0.24m/20kmh 100-180 (was 0.18 top)',
    st(k => speedLookAhead(k / 3.6)).every(d => d >= .24),
    st(k => speedLookAhead(k / 3.6)).map(d => d.toFixed(3)).join('/'));
  ok('Drive64 pull step >=0.14m/20kmh 100-180 (was 0.12 top)',
    st(k => speedPullback(k / 3.6)).every(d => d >= .14),
    st(k => speedPullback(k / 3.6)).map(d => d.toFixed(3)).join('/'));
  ok('Drive64 shake amp/hz steps constant to 180, silent <=35', // Drive72 lane09 onset/slope
    st(speedShakeAmp).every(d => d >= .0049)
    && st(speedShakeHz).every(d => d >= .85)
    && speedShakeAmp(0) === 0 && speedShakeAmp(35) === 0
    && Math.abs(speedShakeAmp(80) - .0162) < 1e-9
    && Math.abs(speedShakeAmp(180) - .05) < 1e-9
    && speedShakeAmp(400) === .05 && speedShakeAmp(NaN) === 0,
    [80, 120, 180].map(k => speedShakeAmp(k).toFixed(4)).join('/'));
  ok('Drive64 tails still bounded (look<9.55 pull<2.3)',
    speedLookAhead(100) < 9.55 && speedPullback(100) < 2.3
    && Math.abs(speedLookAhead(100 / 3.6) - 7.222) < .001
    && Math.abs(speedPullback(100 / 3.6) - .972) < .001);
  // Rendered shake: RMS lens-Y deviation at steady speed, last 2s
  // of 6s (dist/look settled; 1s settle left cm trend). 160 must vibrate >> 80; reduced
  // motion, on-foot and reverse must stay still.
  const rmsY = (kmhIn: number, opts: any = {}) => {
    const c: any = { position: { x: 0, y: 0, z: 0,
        copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
      lookAt() {}, roll: 0, rotateZ(a: number) { this.roll = a; },
      fov: 58, updateProjectionMatrix() {} };
    const ch = new ChaseCamera(c);
    ch.snapTo(0, 8.5); ch.reducedMotion = !!opts.reduced;
    const ys: number[] = []; let maxRoll = 0;
    for (let i = 0; i < 360; i++) {
      ch.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0,
        kmhIn / 3.6, 0, !!opts.onFoot, [], []);
      if (i >= 240) { ys.push(c.position.y);
        maxRoll = Math.max(maxRoll, Math.abs(c.roll)); }
    }
    const m = ys.reduce((a, b) => a + b, 0) / ys.length;
    return { rms: Math.sqrt(ys.reduce((a, b) => a + (b - m) ** 2, 0)
      / ys.length), maxRoll };
  };
  const r80 = rmsY(80), r160 = rmsY(160);
  ok('Drive64 rendered shake 160 >> 80 (RMS lens Y)',
    r80.rms > .002 && r160.rms > r80.rms * 1.8
    && r160.maxRoll > .003,
    `80=${(r80.rms * 1000).toFixed(1)}mm 160=${(r160.rms * 1000).toFixed(1)}mm roll=${r160.maxRoll.toFixed(4)}`);
  ok('Drive64 shake gated: reduced-motion/on-foot/reverse still',
    rmsY(160, { reduced: true }).rms < .0005
    && rmsY(160, { onFoot: true }).rms < .0005
    && rmsY(-60).rms < .0005,
    [rmsY(160, { reduced: true }), rmsY(160, { onFoot: true }),
     rmsY(-60)].map(r => (r.rms * 1000).toFixed(2) + 'mm').join('/'));
}
// Drive66 lane08 (rebased): close view stays proportionally close
// at 180 — settled gap vs chase = .45*(base + speedPullback(50)).
// lane08 rigid anchors/vignette dropped: Drive65 laneF views.ts
// already ships per-vehicle anchors + speedCue vignette/shake.
{
  const settled = (scale: number) => {
    const c: any = mkCam(); const ch = new ChaseCamera(c);
    ch.snapTo(0, 7.4); ch.baseDist = 7.4 * (scale < 1 ? .55 : 1);
    ch.pullbackScale = scale;
    for (let i = 0; i < 360; i++)
      ch.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 50, 0, false, [], []);
    return ch.dist;
  };
  const gap = settled(1) - settled(.55);
  ok('Drive66 close view stays close at 180 (pullback scaled)',
    Math.abs(gap - (7.4 * .45 + .45 * speedPullback(50))) < .05,
    `gap=${gap.toFixed(2)}m`);
}
console.log(fails ? `${fails} FAIL` : 'chase.test: PASS');
if (fails) throw new Error(fails + ' FAILURES');
