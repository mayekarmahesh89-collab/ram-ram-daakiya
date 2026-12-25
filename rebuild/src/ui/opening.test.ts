// Drive28 B55: opening director unit tests.
// Run: node --experimental-strip-types src/ui/opening.test.ts
const assert = {
  equal: (a: any, b: any) => { if (a !== b) throw new Error(`expected ${b}, got ${a}`); },
  notEqual: (a: any, b: any) => { if (a === b) throw new Error(`expected != ${b}`); },
  match: (a: string, r: RegExp) => { if (!r.test(a)) throw new Error(`no match ${r} in ${a}`); },
};
import { OpeningDirector, openingStartBeat, OPENING_STAGE, OPENING_RESCUE, FIRST_DOOR, SECOND_DOOR, AMRO, AMRO_TEACH, RAMESH_LINE, RAMESH_MIN_S, bearingArrow } from './opening.ts';

// Fresh vs returning vs resume
assert.equal(openingStartBeat(null, false), 'wake');
assert.equal(openingStartBeat({ deliveries: 9 }, true), 'wake'); // ?fresh
assert.equal(openingStartBeat({ deliveries: 9 }, false), 'off'); // legacy returning
assert.equal(openingStartBeat({ deliveries: 0, openingBeat: 'pickup' }, false), 'pickup');
assert.equal(openingStartBeat({ deliveries: 1, openingBeat: 'ride' }, false), 'delivered');
assert.equal(openingStartBeat({ deliveries: 3, openingBeat: 'done' }, false), 'off');
assert.notEqual(FIRST_DOOR, SECOND_DOOR);

const ctx = (o: any = {}) => ({ carrying: false, deliveries: 0, moved: 0, dakgharDist: 20, ...o });
const d = new OpeningDirector('wake');
assert.equal(d.suppressHud, true);
assert.equal(d.hudStage, 0);
assert.equal(d.prompt({ coarse: false, near: false, carrying: false, onFoot: true, targetDist: 5, targetName: 'Dakghar' }), null);
d.update(3, ctx()); assert.equal(d.beat, 'ramesh');
assert.match(d.prompt({ coarse: false, near: false, carrying: false, onFoot: true, targetDist: 5, targetName: 'Dakghar' })!, /Ramesh/);
d.update(6, ctx()); assert.equal(d.beat, 'pickup');
// Walk-through does nothing: carrying stays false without press (main owns press);
// director must not advance on proximity alone.
d.update(10, ctx({ dakgharDist: 0 })); assert.equal(d.beat, 'pickup');
assert.match(d.prompt({ coarse: false, near: true, carrying: false, onFoot: true, targetDist: 1, targetName: 'Dakghar' })!, /^E — parcel uthao$/);
assert.match(d.prompt({ coarse: true, near: true, carrying: false, onFoot: true, targetDist: 1, targetName: 'Dakghar' })!, /^Tap —/);
d.update(0.1, ctx({ carrying: true })); assert.equal(d.beat, 'ride');
assert.equal(d.suppressHud, false); // map + route arrow stay up across the canal
assert.equal(d.hudStage, 3);
d.update(30, ctx({ carrying: true })); assert.equal(d.beat, 'ride');
d.update(0.1, ctx({ carrying: false, deliveries: 1 })); assert.equal(d.beat, 'delivered');
assert.equal(d.hudStage, 1);
d.update(2, ctx({ deliveries: 1 })); assert.equal(d.hudStage, 2);
d.update(2, ctx({ deliveries: 1 })); assert.equal(d.hudStage, 3);
d.update(5, ctx({ deliveries: 1 })); assert.equal(d.beat, 'done');
assert.equal(d.active, false);

// Early walk ends wake; returning director never speaks.
const d2 = new OpeningDirector('wake');
d2.update(0.5, ctx({ moved: 2 })); assert.equal(d2.beat, 'ramesh');
const d3 = new OpeningDirector('off');
d3.update(100, ctx()); assert.equal(d3.beat, 'off'); assert.equal(d3.hudStage, 3);

// Drive29 w10: Amro named recipient teaches Izzat
assert.equal(AMRO.name, 'Amro'); assert.equal(AMRO.castIdx, 5);
assert.match(RAMESH_LINE, /Amro/);
assert.match(AMRO_TEACH[1][1], /Izzat/);
const d4 = new OpeningDirector('ride');
assert.match(d4.prompt({ coarse: false, near: true, carrying: true, onFoot: true, targetDist: 2, targetName: 'Amro' })!, /^T — Amro se baat karo$/);
assert.match(d4.prompt({ coarse: true, near: true, carrying: true, onFoot: true, targetDist: 2, targetName: 'Amro' })!, /^Tap — Amro/);

// Drive30 w01: staged geography — nothing inside the shop footprint
// (x -23..-13, z 39.52..48.48), sign/buffalo/cycle in frame 1.
const inShop = (x: number, z: number) => x > -23 && x < -13 && z > 39.52 && z < 48.48;
for (const [n, q] of [['spawn', OPENING_STAGE.spawn], ['cycle', OPENING_STAGE.cycle],
    ['buffalo', OPENING_STAGE.buffalo], ['horse', OPENING_STAGE.horse]] as const)
  if (inShop(q.x, q.z)) throw new Error(n + ' inside Dakghar footprint');
const fwd = { x: Math.sin(OPENING_STAGE.heading), z: Math.cos(OPENING_STAGE.heading) };
// Settled camera (snapTo dist 5.5, pitch .24) south of hero, clear of
// shop/haveli/house footprints and the road inner edge (~z60 at x-16).
// Drive32 w02: frame angles measured from THIS camera, not the spawn
// point — spawn-angles misread the buffalo/horse by ~20deg and hid the
// horse crop (centre 43.7deg from camera = frame edge).
const camX = OPENING_STAGE.spawn.x - fwd.x * 5.5 * Math.cos(.24);
const camZ = OPENING_STAGE.spawn.z - fwd.z * 5.5 * Math.cos(.24);
const angleTo = (x: number, z: number) => { const dx = x - camX,
  dz = z - camZ, d = Math.hypot(dx, dz);
  return Math.acos((dx * fwd.x + dz * fwd.z) / d) * 180 / Math.PI; };
// 58deg vertical FOV at 16:9 => ~43deg half-horizontal; keep margin.
if (angleTo(OPENING_STAGE.sign.x, OPENING_STAGE.sign.z) > 15)
  throw new Error('sign not centred in frame 1');
if (angleTo(OPENING_STAGE.buffalo.x, OPENING_STAGE.buffalo.z) > 30)
  throw new Error('buffalo out of frame 1');
if (angleTo(OPENING_STAGE.cycle.x, OPENING_STAGE.cycle.z) > 38)
  throw new Error('cycle out of frame 1');
if (inShop(camX, camZ) || camZ > 59.5 || camZ < OPENING_STAGE.spawn.z)
  throw new Error(`camera not clear/south: ${camX},${camZ}`);
// Drive32 w02: buffalo OFF the door path (was guarding its west edge,
// capsule into the door column — Drive31b blob blocking the doorway).
// Capsule (capHalf .72, capR .46, animals.ts) east edge must clear the
// door column west edge x=-18.9 by >=0.8m, and the spawn->door segment
// by >=1.2m (hero radius .35 + margin); still in frame 1 (above) and
// the parcel point (-18,50) press range is unobstructed.
{
  const b = OPENING_STAGE.buffalo;
  const eastEdge = b.x + Math.sin(b.yaw) * .72 + .46;
  if (eastEdge > -19.7) throw new Error('buffalo capsule in door column: ' + eastEdge);
  const ax = OPENING_STAGE.spawn.x, az = OPENING_STAGE.spawn.z;
  const bx = -18, bz = 48.5, dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.z - az) * dz) / (dx * dx + dz * dz)));
  const pathD = Math.hypot(b.x - (ax + dx * t), b.z - (az + dz * t));
  if (pathD < 2.2) throw new Error('buffalo on spawn->door path: ' + pathD);
  // Horse fully in frame 1: centre + angular half-length (1.17m body
  // half / camera distance) inside the ~43deg half-horizontal FOV,
  // measured from the settled camera, not the spawn point.
  const camAngleTo = (x: number, z: number) => {
    const ddx = x - camX, ddz = z - camZ, d = Math.hypot(ddx, ddz);
    return { deg: Math.acos((ddx * fwd.x + ddz * fwd.z) / d) * 180 / Math.PI, d }; };
  const horse = camAngleTo(OPENING_STAGE.horse.x, OPENING_STAGE.horse.z);
  const horseEdge = horse.deg + Math.atan(1.17 / horse.d) * 180 / Math.PI;
  if (horseEdge > 42) throw new Error('horse cropped in frame 1: edge ' + horseEdge);
  const bufCam = camAngleTo(b.x, b.z);
  if (bufCam.deg > 30) throw new Error('buffalo out of frame 1 (camera): ' + bufCam.deg);
  if (Math.hypot(OPENING_STAGE.horse.x - b.x, OPENING_STAGE.horse.z - b.z) < 2.4)
    throw new Error('horse/buffalo capsules overlap');
}

// Drive30 w01 ambient beats: bell once in wake, buffalo look once.
const d5 = new OpeningDirector('wake');
d5.update(1.0, ctx({ buffaloDist: 9 })); assert.equal(d5.takeEvents().length, 0);
d5.update(0.3, ctx({ buffaloDist: 9 }));
assert.equal(d5.takeEvents().join(), 'templeBell');
d5.update(2, ctx({ buffaloDist: 4 })); // wake->ramesh + buffalo close
assert.equal(d5.takeEvents().join(), 'buffaloLook');
d5.update(10, ctx({ buffaloDist: 1 })); assert.equal(d5.takeEvents().length, 0);
// Walking off before 1.2s carries the bell into ramesh, not lost.
const d6 = new OpeningDirector('wake');
d6.update(0.5, ctx({ moved: 2, buffaloDist: 9 }));
d6.update(0.1, ctx({ buffaloDist: 9 }));
assert.equal(d6.takeEvents().join(), 'templeBell');
// Resumed/returning directors never re-strike.
const d7 = new OpeningDirector('pickup');
d7.update(1, ctx({ buffaloDist: 9 }));
assert.equal(d7.takeEvents().join(), 'buffaloLook'); // pickup fallback, no bell
// Ramesh line survives at spawn distance (4.9m), ends at parcel range.
const d8 = new OpeningDirector('ramesh');
d8.update(3, ctx({ dakgharDist: 4.9 })); assert.equal(d8.beat, 'ramesh');
d8.update(0.1, ctx({ dakgharDist: 3.3 })); assert.equal(d8.beat, 'pickup');
// Drive32 w21: bearing arrow + enter teaching + too-fast prompt.
assert.equal(bearingArrow(0), '↑'); assert.equal(bearingArrow(90), '→');
assert.equal(bearingArrow(-90), '←'); assert.equal(bearingArrow(180), '↓');
assert.equal(bearingArrow(45), '↗'); assert.equal(bearingArrow(NaN), '↑');
const d9 = new OpeningDirector('ride');
assert.match(d9.prompt({ coarse: false, near: false, carrying: true,
  onFoot: true, targetDist: 105, targetName: 'Amro', bearingDeg: 90 })!,
  /Cycle pe baitho \(E\) — dabaye rakho \(par\), dabaa-dabaa gold — Amro → · 105m/);
assert.match(d9.prompt({ coarse: false, near: false, carrying: true,
  onFoot: true, targetDist: 105, targetName: 'Amro', bearingDeg: 0,
  enterNear: true })!, /^E — gaadi pe baitho · Amro ↑ 105m$/);
assert.match(d9.prompt({ coarse: true, near: false, carrying: true,
  onFoot: true, targetDist: 105, targetName: 'Amro', enterNear: true })!,
  /^Tap E — gaadi pe baitho/);
const d10 = new OpeningDirector('pickup');
assert.match(d10.prompt({ coarse: false, near: false, carrying: false,
  onFoot: true, targetDist: 1, targetName: 'Dakghar', tooFast: true })!,
  /Dheere/);
assert.match(d10.prompt({ coarse: false, near: false, carrying: false,
  onFoot: true, targetDist: 20, targetName: 'Dakghar', bearingDeg: -180 })!,
  /Dakghar ↓ — parcel uthao · 20m/);
// Drive32 w31: rescue/timeout — HUD suppression is never indefinite,
// and rescue keeps the beat alive for Amro teach/pay (active=true).
assert.equal(openingStartBeat({ deliveries: 0, openingBeat: 'rescued' }, false), 'rescued');
assert.equal(openingStartBeat({ deliveries: 1, openingBeat: 'rescued' }, false), 'delivered');
// Drive36 w08: idle from spawn rescues by 54s (3+6+45), not 69s.
const idle = new OpeningDirector('wake');
idle.update(3, ctx()); idle.update(6, ctx());
idle.update(44, ctx()); assert.equal(idle.beat, 'pickup');
idle.update(1, ctx()); assert.equal(idle.beat, 'rescued');
const r1 = new OpeningDirector('pickup');
r1.update(OPENING_RESCUE.pickupS - 1, ctx()); assert.equal(r1.beat, 'pickup');
r1.update(1, ctx()); assert.equal(r1.beat, 'rescued');
assert.equal(r1.active, true); assert.equal(r1.suppressHud, false);
assert.equal(r1.rescueReason, 'timeout'); assert.equal(r1.hudStage, 1);
assert.match(r1.takeEvents().join(), /rescue/);
assert.equal(r1.prompt({ coarse: false, near: false, carrying: false, onFoot: true, targetDist: 5, targetName: 'Dakghar' }), null);
r1.update(2, ctx()); assert.equal(r1.hudStage, 2);
r1.update(2, ctx()); assert.equal(r1.hudStage, 3);
r1.update(.1, ctx({ carrying: false, deliveries: 1 })); assert.equal(r1.beat, 'delivered');
const r2 = new OpeningDirector('ride');
r2.update(OPENING_RESCUE.rideS - 1, ctx({ carrying: true, onFoot: false, vehicleId: 'cycle', targetDist: 60, cycleDist: 0 }));
assert.equal(r2.beat, 'ride'); assert.equal(r2.suppressHud, false); // map stays up; rescue still armed
r2.update(1, ctx({ carrying: true })); assert.equal(r2.beat, 'rescued');
// Total cap fires before ride cap after a slow pickup.
const r3 = new OpeningDirector('wake');
r3.update(3, ctx()); r3.update(6, ctx()); r3.update(59, ctx({ carrying: true }));
assert.equal(r3.beat, 'ride');
r3.update(82, ctx({ carrying: true, onFoot: false, vehicleId: 'cycle', targetDist: 60, cycleDist: 0 }));
assert.equal(r3.beat, 'rescued'); assert.equal(r3.rescueReason, 'timeout');
// Wrong vehicle (hijack/1-6 switch): 4s grace, resets on foot.
const r4 = new OpeningDirector('pickup');
const truck = ctx({ onFoot: false, vehicleId: 'truck', dakgharDist: 10 });
r4.update(3, truck); r4.update(.1, ctx()); r4.update(3.9, truck);
assert.equal(r4.beat, 'pickup');
r4.update(.2, truck); assert.equal(r4.beat, 'rescued');
assert.equal(r4.rescueReason, 'vehicle');
// Wander off before pickup / far past Amro while carrying.
const r5 = new OpeningDirector('pickup');
r5.update(2.9, ctx({ dakgharDist: 56 })); assert.equal(r5.beat, 'pickup');
r5.update(.2, ctx({ dakgharDist: 56 })); assert.equal(r5.rescueReason, 'wander');
const r6 = new OpeningDirector('ride');
r6.update(3, ctx({ carrying: true, targetDist: 151, onFoot: false, vehicleId: 'cycle', cycleDist: 0 }));
assert.equal(r6.rescueReason, 'wander');
// Lost cycle: far from cycle AND far from Amro; near Amro on foot is fine.
const r7 = new OpeningDirector('ride');
r7.update(10, ctx({ carrying: true, onFoot: true, cycleDist: 100, targetDist: 20 }));
assert.equal(r7.beat, 'ride');
r7.update(4.9, ctx({ carrying: true, onFoot: true, cycleDist: 46, targetDist: 60 }));
assert.equal(r7.beat, 'ride');
r7.update(.2, ctx({ carrying: true, onFoot: true, cycleDist: 46, targetDist: 60 }));
assert.equal(r7.beat, 'rescued'); assert.equal(r7.rescueReason, 'cycle');
// Ramesh staged in frame 1 (was 24.8m east, behind camera).
const ramD = Math.hypot(OPENING_STAGE.ramesh.x - OPENING_STAGE.spawn.x, OPENING_STAGE.ramesh.z - OPENING_STAGE.spawn.z);
if (ramD < 3.5 || ramD > 5) throw new Error('Ramesh not at speaking distance: ' + ramD);
if (angleTo(OPENING_STAGE.ramesh.x, OPENING_STAGE.ramesh.z) > 20) throw new Error('Ramesh out of frame 1');
if (inShop(OPENING_STAGE.ramesh.x, OPENING_STAGE.ramesh.z)) throw new Error('Ramesh inside Dakghar footprint');
const ramCycle = Math.hypot(OPENING_STAGE.ramesh.x - OPENING_STAGE.cycle.x, OPENING_STAGE.ramesh.z - OPENING_STAGE.cycle.z);
if (ramCycle < 2) throw new Error('Ramesh on the staged cycle: ' + ramCycle);

// Drive44 w13 (w09 tester P1): remapped enter/exit/talk must be the
// keys the opening teaches — hardcoded E/F/T taught dead keys.
// Labels X/Y/Z stand in for bindingLabel(settings,...) from main.
{
  const labels = { enter: 'X', exit: 'Y', talk: 'Z' };
  const pk = new OpeningDirector('pickup');
  assert.match(pk.prompt({ coarse: false, near: true, carrying: false,
    onFoot: true, targetDist: 1, targetName: 'Dakghar', labels })!,
    /^X — parcel uthao$/);
  const rd = new OpeningDirector('ride');
  assert.match(rd.prompt({ coarse: false, near: true, carrying: true,
    onFoot: true, targetDist: 2, targetName: 'Amro', labels })!,
    /^Z — Amro se baat karo$/);
  assert.match(rd.prompt({ coarse: false, near: false, carrying: true,
    onFoot: false, targetDist: 3, targetName: 'Amro', labels })!,
    /^Y — utar ke parcel do$/);
  assert.match(rd.prompt({ coarse: false, near: false, carrying: true,
    onFoot: true, targetDist: 105, targetName: 'Amro', bearingDeg: 0,
    enterNear: true, labels })!, /^X — gaadi pe baitho · Amro ↑ 105m$/);
  assert.match(rd.prompt({ coarse: false, near: false, carrying: true,
    onFoot: true, targetDist: 105, targetName: 'Amro', bearingDeg: 90,
    labels })!, /Cycle pe baitho \(X\)/);
  // Partial labels fall back per-action; none = defaults (above).
  assert.match(pk.prompt({ coarse: false, near: true, carrying: false,
    onFoot: true, targetDist: 1, targetName: 'Dakghar',
    labels: { talk: 'Z' } })!, /^E — parcel uthao$/);
  // Coarse ignores keyboard labels: touch E/F buttons emit canonical
  // codes and stay labelled E/F under any remap.
  assert.match(rd.prompt({ coarse: true, near: false, carrying: true,
    onFoot: true, targetDist: 105, targetName: 'Amro',
    enterNear: true, labels })!, /^Tap E — gaadi pe baitho/);
  assert.match(rd.prompt({ coarse: true, near: false, carrying: true,
    onFoot: false, targetDist: 3, targetName: 'Amro', labels })!,
    /^Tap F — utar ke parcel do$/);
  // Source parity: main plumbs current bindings into opening + the
  // prompt stack/say sites; no hardcoded dead-key prompt strings.
  // (Coarse touch-label literals 'E enter'/'F out'/'E dabao' and
  // reserved fixed keys Q/R/J/L are correct and not matched here.)
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  for (const need of ["labels: { enter: bindingLabel(settings, 'enter')",
      "exit: bindingLabel(settings, 'exit')",
      "talk: bindingLabel(settings, 'talk')",
      "const enterLbl = () => COARSE ? 'E' : bindingLabel(settings, 'enter')",
      "const exitLbl = () => COARSE ? 'F' : bindingLabel(settings, 'exit')",
      "enterPrompt(enterLbl()", "tap + exitLbl() + ' — utar", // Drive59 w03 prompt=E via fleet.enterPrompt
      "'💬 ' + bindingLabel(settings, 'talk') + ' — '",
      "bindingLabel(settings, 'mute')"])
    if (!main.includes(need)) throw new Error('w13 main missing: ' + need);
  for (const dead of ["'E — '", "'F — '", "'💬 T — '", 'phir E dabao',
      'press E to enter', 'press E)', 'Press F to', '(F) to shove',
      'E = utho', 'M se chalu', 'T/E/tap', '· F bahar niklo',
      "'E to enter"])
    if (main.includes(dead)) throw new Error('w13 dead-key string left: ' + dead);
}


// Drive51 w18 (w10 secondaries): Ramesh flash + E-at-spawn mount.
// Walk immediately at Dakghar: wake ends on moved>1.5 with
// dakgharDist already <3.4 — was pickup next frame (line ~1 frame).
{
  const w = new OpeningDirector('wake');
  const P = { coarse: false, near: false, carrying: false, onFoot: true,
    targetDist: 3, targetName: 'Dakghar' };
  w.update(1 / 60, ctx({ moved: 1.6, dakgharDist: 2.8 }));
  assert.equal(w.beat, 'ramesh');
  // Every frame until RAMESH_MIN_S: still ramesh, line still shown,
  // even standing inside the old proximity exit the whole time.
  for (let t = 1 / 60; t < RAMESH_MIN_S; t += 1 / 60) {
    w.update(1 / 60, ctx({ moved: 3, dakgharDist: 1 }));
    assert.equal(w.beat, 'ramesh');
    assert.match(w.prompt(P)!, /Ramesh/);
  }
  w.update(1 / 60, ctx({ moved: 3, dakgharDist: 1 }));
  assert.equal(w.beat, 'pickup'); // proximity exit after min-display
  // Idle path unchanged: 6s still ends it from far away.
  const idleR = new OpeningDirector('ramesh');
  idleR.update(5.9, ctx({ dakgharDist: 20 })); assert.equal(idleR.beat, 'ramesh');
  idleR.update(.2, ctx({ dakgharDist: 20 })); assert.equal(idleR.beat, 'pickup');
  // Acting on the line beats the hold: press-carry exits at once.
  const fast = new OpeningDirector('ramesh');
  fast.update(.1, ctx({ carrying: true, dakgharDist: 1 }));
  assert.equal(fast.beat, 'ride');
  // Min-display never hides a live parcel press (rides under line).
  const nearR = new OpeningDirector('ramesh');
  const nearPrompt = nearR.prompt({ ...P, near: true })!;
  assert.match(nearPrompt, /Ramesh/);
  assert.match(nearPrompt, /\nE — parcel uthao$/);
  assert.match(nearR.prompt({ ...P, coarse: true, near: true })!,
    /\nTap — parcel uthao$/);
  // E-at-spawn: enter blocked wake/ramesh/pickup until carrying;
  // ride/rescued/delivered/done/off never blocked.
  for (const b of ['wake', 'ramesh', 'pickup'] as const) {
    assert.equal(new OpeningDirector(b).enterBlocked(false), true);
    assert.equal(new OpeningDirector(b).enterBlocked(true), false);
  }
  for (const b of ['ride', 'rescued', 'delivered', 'done', 'off'] as const)
    assert.equal(new OpeningDirector(b).enterBlocked(false), false);
  // Source parity: tryEnter refuses with a prio say (opening say()
  // is suppressed otherwise), tap-parcel live during ramesh hold.
  // @ts-ignore node builtin in test
  const { readFileSync: readW18 } = await import('node:fs');
  const mainW18 = readW18(new URL('../main.ts', import.meta.url), 'utf8');
  for (const need of ['if (opening.enterBlocked(carrying)) {',
      "say('Pehle Dakghar se parcel uthao — phir gaadi mein baitho', true); return; }",
      "(opening.beat === 'ramesh' || opening.beat === 'pickup' || opening.beat === 'ride') && parcelNear ? 'parcel'"])
    if (!mainW18.includes(need)) throw new Error('w18 main missing: ' + need);
  // Guard sits inside tryEnter, before any vehicle is claimed.
  const te = mainW18.indexOf('function tryEnter()');
  // w21: search from tryEnter — switchVehicle now has the same
  // guard earlier in the file, a bare indexOf finds that one.
  const guard = mainW18.indexOf('opening.enterBlocked(carrying)', te);
  const claim = mainW18.indexOf('enterParked(p);', te);
  if (!(te < guard && guard < claim)) throw new Error('w18 enter guard misplaced');
}

// Drive51 w21 (w18 residual): 1-6 / touch gaadi at spawn skipped
// the parcel like E did (same-id entered the staged cycle, other
// ids spawned a gaadi beside the hero). switchVehicle must gate on
// the same enterBlocked, before BOTH claim paths, with a prio say;
// rescue must still free a player who won't follow the script.
{
  // @ts-ignore node builtin in test
  const { readFileSync: readW21 } = await import('node:fs');
  const mainW21 = readW21(new URL('../main.ts', import.meta.url), 'utf8');
  const sv = mainW21.indexOf('function switchVehicle(id: VehicleId) {');
  const svGuard = mainW21.indexOf('opening.enterBlocked(carrying)', sv);
  const parkedClaim = mainW21.indexOf('enterParked(mine);', sv);
  const spawnClaim = mainW21.indexOf('const spot = findClearPose(', sv);
  if (!(sv > 0 && sv < svGuard && svGuard < parkedClaim
      && svGuard < spawnClaim))
    throw new Error('w21 switch guard misplaced');
  if (!mainW21.includes(
      "say('Pehle Dakghar se parcel uthao — phir gaadi badlo', true); return; }"))
    throw new Error('w21 switch refusal say missing');
  // Both entry routes funnel through the gated function: 1-6 keys
  // and the touch gaadi button (cycleVehicle) — no other caller
  // may claim a vehicle around it.
  for (const need of ['else if (map[code]) switchVehicle(map[code]);',
      "else if (code === 'KeyV') cycleVehicle();"])
    if (!mainW21.includes(need)) throw new Error('w21 route missing: ' + need);
  // Blocked beats are exactly wake/ramesh/pickup not carrying
  // (truth table above); once rescued the switch is free again,
  // and rescue still fires while blocked: wander off-script and
  // the pickup timeout both reach rescued without any vehicle.
  const wander = new OpeningDirector('pickup');
  assert.equal(wander.enterBlocked(false), true);
  wander.update(OPENING_RESCUE.farS, ctx({ dakgharDist: 56 }));
  assert.equal(wander.beat, 'rescued');
  assert.equal(wander.rescueReason, 'wander');
  assert.equal(wander.enterBlocked(false), false);
  const idle = new OpeningDirector('pickup');
  idle.update(OPENING_RESCUE.pickupS, ctx());
  assert.equal(idle.beat, 'rescued');
  assert.equal(idle.rescueReason, 'timeout');
  assert.equal(idle.enterBlocked(false), false);
  // Carrying lifts the gate in every beat (parcel first, then
  // gaadi badlo is legal mid-opening).
  for (const b of ['wake', 'ramesh', 'pickup', 'ride'] as const)
    assert.equal(new OpeningDirector(b).enterBlocked(true), false);
}

console.log('opening.test: PASS');
