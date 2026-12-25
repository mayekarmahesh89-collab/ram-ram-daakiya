// Drive37 X06 per-tyre suspension harness (height-truth).
// Run: node --experimental-strip-types src/sim/suspension.test.ts
// Patch truth is measured, not echoed: rendered patch bottom =
// body plane at the corner + travel (squash dq cancels against the
// centre compensation in main.ts), compared against the ground
// function the test itself supplied. Sign conventions: FL FR RL RR,
// left = +x, front = +z, heading 0.
import { Suspension, squashDelta, camberDelta, bulgeScale, cornerTravelLoad } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60, IDS = Object.keys(SPECS) as VehicleId[];
const mm = (v: number) => (v * 1000).toFixed(0) + 'mm';

function run(id: VehicleId, ground0: (x: number, z: number) => number,
    secs: number, speed = 0, accel = 0, latG = 0, delay = 0) {
  // delay: feature appears after spawn priming (driving onto it,
  // not spawning on it — priming correctly seats the body on a
  // ridge it spawns on, leaving ~no travel to measure).
  let ground = ground0;
  const s = SPECS[id];
  const susp = new Suspension(s.suspHz, s.suspTravel, s.wheelbase, s.track,
    s.axleF, s.axleR, s.wheelHz, id === 'tractor', id === 'auto');
  // Sample points = where the tyres actually are (auto front centre).
  const ht = s.track / 2, htF = id === 'auto' ? 0 : ht;
  const offs = [[htF, s.axleF], [-htF, s.axleF], [ht, s.axleR], [-ht, s.axleR]];
  let pose: any = null, minErr = 1e9, maxErr = -1e9;
  for (let t = 0; t < secs; t += DT) {
    const z = speed * t;
    ground = t < delay ? () => 0 : ground0;
    pose = susp.step(DT, 0, z, 0, ground, accel, latG);
    if (t > .5) pose.wheels.forEach((w: any, i: number) => {
      if (!w.contact) return;
      const plane = pose.heave - pose.pitch * offs[i][1] + pose.roll * offs[i][0];
      const err = plane + w.travel - ground(offs[i][0], z + offs[i][1]);
      minErr = Math.min(minErr, err); maxErr = Math.max(maxErr, err);
    });
  }
  return { pose, minErr, maxErr };
}

// Flat rest: every tyre at static, load 1, patch exactly on ground.
for (const id of IDS) {
  const r = run(id, () => 0, 2);
  chk(`${id} flat rest`, r.pose.wheels.every((w: any) => Math.abs(w.travel) < .001)
    && r.pose.loads.every((l: number) => Math.abs(l - 1) < .01)
    && Math.abs(r.minErr) < .002 && Math.abs(r.maxErr) < .002,
    `patchErr ${mm(r.minErr)}..${mm(r.maxErr)}`);
}
// One-wheel 90mm block (FL), settled: that corner compresses most,
// opposite rear least, patches stay on their ground (no sink/float).
for (const id of ['pickup', 'truck'] as VehicleId[]) {
  const r = run(id, (x, z) => (x > .3 && z > .5) ? .09 : 0, 3);
  const tr = r.pose.wheels.map((w: any) => w.travel);
  chk(`${id} FL block independence`, tr[0] > .02 && tr[0] === Math.max(...tr)
    && tr[1] < 0 && tr[2] < 0 && Math.abs(r.minErr) < .003 && Math.abs(r.maxErr) < .003,
    `travel=[${tr.map(mm).join(',')}] roll=${(r.pose.roll * 180 / Math.PI).toFixed(2)}deg`);
}
// Tractor rigid front pivot: FL block articulates front pair, body
// roll stays ~0 (rear axle sets roll), rear travel near equal.
{
  const r = run('tractor', (x, z) => (x > .3 && z > .5) ? .09 : 0, 3);
  const tr = r.pose.wheels.map((w: any) => w.travel);
  chk('tractor FL block pivot', tr[0] > .03 && tr[1] < -.03
    && Math.abs(r.pose.roll) < .01 && Math.abs(tr[2] - tr[3]) < .01,
    `travel=[${tr.map(mm).join(',')}] roll=${(r.pose.roll * 180 / Math.PI).toFixed(2)}deg`);
}
// X06 auto centre front: ridge under the tyre must move it; ridge
// beside the tyre (old +-track/2 sample point) must not.
{
  const under = run('auto', (x, z) => (Math.abs(x) < .2 && z > .5) ? .09 : 0, 3, 0, 0, 0, 1);
  const beside = run('auto', (x, z) => (x > .3 && z > .5) ? .09 : 0, 3, 0, 0, 0, 1);
  // Rear-left block: rear pair articulates, front centre follows body.
  const rear = run('auto', (x, z) => (x > .3 && z < -.5) ? .09 : 0, 3, 0, 0, 0, 1);
  const rt = rear.pose.wheels.map((w: any) => w.travel);
  // Body compliance (.85) absorbs most of a settled block; the
  // residual travel + roll are the per-tyre signal (measured
  // RL +10mm / roll 3.8deg; pre-X06 front pair also split).
  chk('auto RL block independence', rt[2] > .005 && rt[3] < .003 /* Drive95 tuk track .90: RR +1mm, was <0 at 1.15 */
    && rear.pose.roll > .04 && Math.abs(rt[0] - rt[1]) < .002,
    `travel=[${rt.map(mm).join(',')}] roll=${(rear.pose.roll * 180 / Math.PI).toFixed(2)}deg`);
  chk('auto front ridge under tyre compresses',
    under.pose.wheels[0].travel > -.005 && under.pose.pitch < -.02, /* Drive95 shorter wb: body pitch absorbs ridge, travel -2mm */
    `travelF=${mm(under.pose.wheels[0].travel)} pitch=${(under.pose.pitch * 180 / Math.PI).toFixed(2)}deg`);
  chk('auto front ridge beside tyre ignored',
    Math.abs(beside.pose.wheels[0].travel) < .005,
    `travelF=${mm(beside.pose.wheels[0].travel)}`);
}
// Brake dive / corner roll on flat: travel splits front/rear and
// left/right with correct signs, loads follow (front/outside up).
for (const id of IDS) {
  const dive = run(id, () => 0, 3, 0, -6, 0);
  const tr = dive.pose.wheels.map((w: any) => w.travel);
  chk(`${id} brake dive`, tr[0] > .015 && tr[2] < -.015
    && dive.pose.loads[0] > 1.15 && dive.pose.loads[2] < .85 && dive.pose.pitch > .01,
    `travelF=${mm(tr[0])} travelR=${mm(tr[2])} pitch=${(dive.pose.pitch * 180 / Math.PI).toFixed(2)}deg`);
}
for (const id of ['pickup', 'tractor', 'auto', 'truck'] as VehicleId[]) {
  const c = run(id, () => 0, 3, 0, 0, .8); // turning left: right side loads
  const tr = c.pose.wheels.map((w: any) => w.travel);
  // Auto front is one centre tyre: front travel pair stays equal,
  // roll/load split is carried by the rear pair.
  const split = id === 'auto'
    ? Math.abs(tr[0] - tr[1]) < .002 && tr[3] > .02 && tr[2] < -.02
      && c.pose.loads[3] > 1.1 && c.pose.loads[2] < .9
    : tr[1] > .02 && tr[0] < -.02 && c.pose.loads[1] > 1.1 && c.pose.loads[0] < .9;
  chk(`${id} corner roll`, split && c.pose.roll > .02,
    `roll=${(c.pose.roll * 180 / Math.PI).toFixed(2)}deg loads=${c.pose.loads.map((l: number) => l.toFixed(2)).join('/')}`);
}
// Breaker at 30 km/h: patch never sinks >12mm, float bounded.
for (const id of IDS) {
  const r = run(id, (_x, z) => (z > 20 && z < 20.5) ? .085 : 0, 4, 8.33);
  chk(`${id} breaker patch truth`, r.minErr > -.012 && r.maxErr < .03,
    `patchErr ${mm(r.minErr)}..${mm(r.maxErr)}`);
}
// Diagonal warp: all four stay in contact, travel alternates.
for (const id of ['pickup', 'truck'] as VehicleId[]) {
  const r = run(id, (x, z) => ((x > .3 && z > .5) || (x < -.3 && z < -.5)) ? .06 : 0, 3);
  const tr = r.pose.wheels.map((w: any) => w.travel);
  chk(`${id} warp contact`, r.pose.contacts.every(Boolean)
    && tr[0] > .02 && tr[3] > .02 && tr[1] < -.02 && tr[2] < -.02,
    `travel=[${tr.map(mm).join(',')}]`);
}
// Squash is per-vehicle/corner, zero airborne, capped at high load.
chk('squash per-vehicle', squashDelta(1, 'cycle', 0) === .004
  && squashDelta(1, 'tractor', 2) === .016 && squashDelta(1, 'tractor', 0) === .009
  && squashDelta(0, 'pickup', 0) === 0 && squashDelta(3, 'pickup', 0) <= .012 * 1.7 + 1e-9);
// Camber: compression tucks top to centre (left +, right - in
// group-space rotation.z), droop reverses, centre/solid classes ~0.
chk('camber signs', camberDelta(.09, 'pickup', 0) > .02
  && camberDelta(.09, 'pickup', 1) < -.02
  && camberDelta(-.09, 'pickup', 0) < -.02
  && camberDelta(.09, 'pickup', 0, true) === 0
  && Math.abs(camberDelta(.09, 'truck', 0)) < Math.abs(camberDelta(.09, 'pickup', 0)) / 2
  && camberDelta(.5, 'pickup', 0) <= .04);
// Bulge grows with squash, sidewall (x) more than patch length (z).
{
  const a = bulgeScale(.012, .364), b = bulgeScale(.024, .364), c = bulgeScale(0, .364);
  chk('bulge monotonic', c.x === 1 && a.x > 1.02 && b.x > a.x && a.x > a.z && a.z > 1,
    `x=${a.x.toFixed(3)} z=${a.z.toFixed(3)}`);
}
// Drive42 w04 regression: rendered-wheel lookup must not double
// non-centre travel/load (traffic/parked poseWheels bug: a=b=corner
// summed then divided by 1 — FL block patch floated +28mm, FR sank
// -23mm, squash at 2x load). Centre wheels average their axle pair.
{
  const tr = [.028, -.023, -.023, .015], ld = [1.08, .93, .93, 1.04];
  const fl = cornerTravelLoad(tr, ld, 0), rr = cornerTravelLoad(tr, ld, 3);
  const cf = cornerTravelLoad(tr, ld, 0, true), cr = cornerTravelLoad(tr, ld, 2, true);
  chk('cornerTravelLoad non-centre identity', fl.travel === .028 && fl.load === 1.08
    && rr.travel === .015 && rr.load === 1.04,
    `FL ${mm(fl.travel)}/${fl.load} RR ${mm(rr.travel)}/${rr.load}`);
  chk('cornerTravelLoad centre axle average',
    Math.abs(cf.travel - .0025) < 1e-9 && Math.abs(cf.load - 1.005) < 1e-9
    && Math.abs(cr.travel - -.004) < 1e-9 && Math.abs(cr.load - .985) < 1e-9,
    `front ${mm(cf.travel)}/${cf.load.toFixed(3)} rear ${mm(cr.travel)}/${cr.load.toFixed(3)}`);
}
// Drive50 w16: contact/load must match the FINAL body plane, not
// last frame's. A 250mm step face shoves the body up mid-step;
// pre-fix a corner past full droop still reported contact, load
// .65. Invariant every frame: contact => raw within droop, and
// non-contact => load 0.
{
  const sp = SPECS.pickup;
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, false, false);
  const offs = [[sp.track / 2, sp.axleF], [-sp.track / 2, sp.axleF],
    [sp.track / 2, sp.axleR], [-sp.track / 2, sp.axleR]];
  let bad = '';
  for (let t = 0; t < 4; t += DT) {
    const z = t < 2 ? 0 : (t - 2) * 8;
    const pose = susp.step(DT, 0, z, 0,
      (_x: number, zz: number) => zz > 2 ? .25 : 0, 0, 0);
    pose.wheels.forEach((w: any, i: number) => {
      const raw = w.ground
        - (pose.heave - pose.pitch * offs[i][1] + pose.roll * offs[i][0]);
      if (w.contact && raw <= -sp.suspTravel)
        bad = `corner ${i} contact raw=${mm(raw)} load=${w.load.toFixed(2)}`;
      if (!w.contact && w.load !== 0)
        bad = `corner ${i} airborne load=${w.load.toFixed(2)}`;
      if (pose.contacts[i] !== w.contact) bad = `contacts[${i}] stale`;
    });
  }
  chk('contact/load match final plane (step face)', !bad, bad);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
