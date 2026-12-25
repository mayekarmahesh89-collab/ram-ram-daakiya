// Drive58 w04 GTA burnout/donut: W+S held = rear wheelspin,
// smoke/screech/mark flags, car held to a creep; +A/D = donut
// rotation around the front axle, continuous circles; release
// S (W held) = launch. Before: main mapped W+S to throttle=-1,
// so the car simply reversed (pickup -9.5kmh, rear long-slip
// .04, no burnout state at all).
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
import { paintGate } from '../world/skidMarks.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const BURN = (steer = 0) => ({ throttle: 1, steer, brake: false,
  handbrake: false, burnout: true });
const run = (id: VehicleId, steer: number, secs: number) => {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < secs * 60; i++) r = v.step(1 / 60, BURN(steer));
  return { v, r };
};

// Straight burnout: held/creeping, rear spinning, revs flared.
for (const id of ['pickup', 'truck', 'auto', 'scooter', 'tractor', 'sedan', 'lorry', 'bike'] as VehicleId[]) { // Drive59 w07: new ids in Drive58 burnout maps (NaN guard)
  const { v, r } = run(id, 0, 3);
  const drv = id === 'sedan' ? [0, 1] : [2, 3]; // sedan FWD: front tyres spin
  chk(`${id} straight burnout state+wheelspin`,
    v.burnout > .95 && v.wheelLongSlip[drv[0]] > .9
      && v.wheelLongSlip[drv[1]] > .9 && (r.wheelSpin ?? 0) > 6
      && Number.isFinite(v.yawRate) && Number.isFinite(v.speed),
    `burnout=${v.burnout.toFixed(2)} drvLong=${v.wheelLongSlip[drv[0]].toFixed(2)} spin=${(r.wheelSpin ?? 0).toFixed(1)}m/s`);
  chk(`${id} straight burnout held to creep, no yaw`,
    Math.abs(v.speed * 3.6) < 3 && Math.hypot(v.x, v.z) < 2
      && Math.abs(v.yawRate) < .02,
    `kmh=${(v.speed * 3.6).toFixed(1)} dist=${Math.hypot(v.x, v.z).toFixed(2)}m`);
  chk(`${id} burnout revs flared + brake held`,
    r.rpmFrac > .5 && (r.brakePedal ?? 0) > .7,
    `rpmFrac=${r.rpmFrac.toFixed(2)} brakePedal=${(r.brakePedal ?? 0).toFixed(2)}`);
}

// Donut: A rotates left, D right, sustained yaw, continuous
// circles (pickup >540deg in 12s), still creeping not driving off.
for (const id of ['pickup', 'truck'] as VehicleId[]) {
  for (const steer of [1, -1]) {
    const { v } = run(id, steer, 12);
    const deg = v.heading * 180 / Math.PI;
    chk(`${id} donut steer=${steer} continuous circles`,
      Math.sign(deg) === steer && Math.abs(deg) > 360
        && Math.sign(v.yawRate) === steer
        && Math.abs(v.yawRate) > .6 && Math.abs(v.speed * 3.6) < 3,
      `heading=${deg.toFixed(0)}deg yaw=${(v.yawRate * 57.3).toFixed(0)}deg/s kmh=${(v.speed * 3.6).toFixed(1)}`);
  }
}
// Front-pivot: centre circles at ~axleF radius, not translating away.
{
  const v = new Vehicle('pickup'); let mn = 1e9, mx = 0;
  for (let i = 0; i < 720; i++) {
    v.step(1 / 60, BURN(1));
    if (i > 360) { const d = Math.hypot(v.x, v.z);
      mn = Math.min(mn, d); mx = Math.max(mx, d); }
  }
  chk('pickup donut pivots around front (bounded centre circle)',
    mx < 3.2 && mx - mn > 1.5,
    `centreDist ${mn.toFixed(2)}..${mx.toFixed(2)}m heading=${(v.heading * 57.3).toFixed(0)}deg`);
}
// Partial steer grades yaw (not binary spin).
{
  const half = run('pickup', .5, 3).v, full = run('pickup', 1, 3).v;
  chk('donut yaw graded by steer',
    half.yawRate > .15 && half.yawRate < full.yawRate * .85,
    `half=${(half.yawRate * 57.3).toFixed(0)} full=${(full.yawRate * 57.3).toFixed(0)}deg/s`);
}

// Release S, keep W: launch beats plain standing start.
{
  const launch = new Vehicle('pickup');
  for (let i = 0; i < 180; i++) launch.step(1 / 60, BURN(0));
  const x0 = launch.x, z0 = launch.z;
  for (let i = 0; i < 60; i++)
    launch.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
  const plain = new Vehicle('pickup');
  for (let i = 0; i < 60; i++)
    plain.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
  chk('S-release launch beats plain start',
    launch.speed > plain.speed * 1.25
      && Math.hypot(launch.x - x0, launch.z - z0) > 1.8
      && launch.burnout < .05,
    `launch=${(launch.speed * 3.6).toFixed(1)}kmh@1s plain=${(plain.speed * 3.6).toFixed(1)}kmh`);
}
// Release both: no launch, spin dies, car stays.
{
  const v = new Vehicle('pickup');
  for (let i = 0; i < 180; i++) v.step(1 / 60, BURN(0));
  for (let i = 0; i < 120; i++)
    v.step(1 / 60, { throttle: 0, steer: 0, brake: false, handbrake: false });
  chk('release both = no launch',
    Math.abs(v.speed * 3.6) < 2 && v.burnout === 0,
    `kmh=${(v.speed * 3.6).toFixed(1)}`);
}
// Donut release launches along the nose (vy straightens).
{
  const v = new Vehicle('pickup');
  for (let i = 0; i < 360; i++) v.step(1 / 60, BURN(1));
  for (let i = 0; i < 90; i++)
    v.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
  chk('donut S-release launches, slide straightens',
    v.speed * 3.6 > 15 && Math.abs(v.vy) < .3,
    `kmh=${(v.speed * 3.6).toFixed(1)} vy=${v.vy.toFixed(2)}`);
}

// W+S at road speed brakes first (no instant burnout at 60).
{
  const v = new Vehicle('pickup'); v.speed = 60 / 3.6;
  for (let i = 0; i < 30; i++) v.step(1 / 60, BURN(0));
  chk('W+S at 60kmh brakes, burnout not yet engaged',
    v.burnout < .05 && v.speed * 3.6 < 55,
    `kmh=${(v.speed * 3.6).toFixed(1)} burnout=${v.burnout.toFixed(2)}`);
}
// Cycle: no burnout (S brake/reverse wins).
{
  const { v } = run('cycle', 0, 2);
  chk('cycle W+S = no burnout', v.burnout === 0 && v.speed < 0,
    `kmh=${(v.speed * 3.6).toFixed(1)}`);
}

// Mark flag: burnout rear paints at crawl/standstill on tarmac,
// front does not, wet kinds still lay nothing.
{
  const base = { kind: 'pucca' as const, spd: .4, latPaint: false,
    longAt: .96, longSlip: false, launch: false, ws: .98,
    handbrake: false, rear: true, cycleFront: false, contact: true };
  chk('burnout rear mark gate at crawl',
    paintGate({ ...base, burnout: true })
      && !paintGate(base)
      && !paintGate({ ...base, burnout: true, rear: false })
      && !paintGate({ ...base, burnout: true, kind: 'mud' as const })
      && !paintGate({ ...base, burnout: true, contact: false }));
}

// Drive126 donut identity (supersedes w08 universal donut):
// auto slow-circles, scooter/tractor only pivot-creep. Straight
// burnout state/wheelspin pins above unchanged for all three.
for (const id of ['auto', 'scooter', 'tractor'] as VehicleId[]) {
  for (const steer of [1, -1]) {
    const v = new Vehicle(id); let mn = 1e9, mx = 0;
    for (let i = 0; i < 720; i++) { v.step(1 / 60, BURN(steer));
      if (i > 360) { const d = Math.hypot(v.x, v.z);
        mn = Math.min(mn, d); mx = Math.max(mx, d); } }
    const deg = v.heading * 180 / Math.PI;
    const band = id === 'auto' ? [300, 560] : id === 'tractor' ? [50, 220] : [25, 190];
    chk(`${id} donut identity steer=${steer} (Drive126)`,
      Math.sign(deg) === steer
        && Math.abs(deg) > band[0] && Math.abs(deg) < band[1]
        && Math.sign(v.yawRate) === steer
        && Math.abs(v.speed * 3.6) < 3 && mx < 3.2,
      `heading=${deg.toFixed(0)}deg yaw=${(v.yawRate * 57.3).toFixed(0)}deg/s kmh=${(v.speed * 3.6).toFixed(1)} centre=${mn.toFixed(2)}..${mx.toFixed(2)}m`);
  }
}
// Drive59 w08: Shift (strong brake) or Space (handbrake) held
// alongside W+S must not kill the burnout or let the car drive off.
for (const id of ['pickup', 'truck'] as VehicleId[]) {
  for (const [name, extra] of [['shift', { brake: true }],
      ['space', { handbrake: true }]] as const) {
    const v = new Vehicle(id);
    for (let i = 0; i < 180; i++)
      v.step(1 / 60, { ...BURN(0), ...extra });
    chk(`${id} burnout+${name} held (w08)`,
      v.burnout > .95 && Math.abs(v.speed * 3.6) < 3
        && Math.hypot(v.x, v.z) < 2,
      `burnout=${v.burnout.toFixed(2)} kmh=${(v.speed * 3.6).toFixed(1)} dist=${Math.hypot(v.x, v.z).toFixed(2)}m`);
  }
}
// Drive59 w08: W+S grabbed while rolling backwards engages once
// slowed (not stuck reversing, not instant at -10.8kmh).
for (const id of ['pickup', 'truck'] as VehicleId[]) {
  const v = new Vehicle(id); v.speed = -3; let at = -1;
  for (let i = 0; i < 360; i++) { v.step(1 / 60, BURN(0));
    if (at < 0 && v.burnout > .5) at = i / 60; }
  chk(`${id} burnout from reverse engages <1s (w08)`,
    at > 0 && at < 1 && v.burnout > .95
      && Math.abs(v.speed * 3.6) < 3,
    `engagedAt=${at.toFixed(2)}s kmh=${(v.speed * 3.6).toFixed(1)}`);
}
// Drive59 w08: burnout mark paints on dry kinds (surface-honest
// style), never on wet kinds with no style.
{
  const base = { spd: .4, latPaint: false, longAt: .96,
    longSlip: false, launch: false, ws: .98, handbrake: false,
    rear: true, cycleFront: false, contact: true, burnout: true };
  const dry = (['pucca', 'kachcha', 'kharanja', 'grass', 'sand'] as const)
    .every(kind => paintGate({ ...base, kind }));
  const wet = (['mud', 'water', 'ford', 'johad'] as const)
    .every(kind => !paintGate({ ...base, kind }));
  chk('burnout rear mark dry kinds only (w08)', dry && wet,
    `dry=${dry} wetBlocked=${wet}`);
}

// Drive63 lane12: donut controllability. Before, per-substep
// pins flipped yaw +58 -> -58deg/s with a 0.03s zero cross on
// counter-steer (no inertia). Now burnYaw smoothing: reversal
// takes a beat, steer-release spins down with heading carry.
{
  const v = new Vehicle('pickup');
  for (let i = 0; i < 360; i++) v.step(1 / 60, BURN(1));
  let cross = -1;
  for (let i = 0; i < 180; i++) { v.step(1 / 60, BURN(-1));
    if (cross < 0 && v.yawRate < 0) cross = i / 60; }
  chk('donut counter-steer reversal has inertia (lane12)',
    cross > .12 && cross < .6 && v.yawRate < -.6,
    `zeroCross=${cross.toFixed(2)}s yaw=${(v.yawRate * 57.3).toFixed(0)}deg/s`);
  const w = new Vehicle('pickup');
  for (let i = 0; i < 360; i++) w.step(1 / 60, BURN(1));
  const h0 = w.heading; let stop = -1;
  for (let i = 0; i < 180; i++) { w.step(1 / 60, BURN(0));
    if (stop < 0 && Math.abs(w.yawRate) < .05) stop = i / 60; }
  chk('donut steer-release spins down, bounded carry (lane12)',
    stop > .3 && stop < 1.6
      && (w.heading - h0) * 57.3 > 5 && (w.heading - h0) * 57.3 < 45,
    `stop=${stop.toFixed(2)}s carry=${((w.heading - h0) * 57.3).toFixed(0)}deg`);
}
// Drive126: lorry/bike donut kept; FWD sedan ploughs slow-pivot
// (supersedes lane12 sedan continuous-circles pin).
for (const id of ['sedan', 'lorry', 'bike'] as VehicleId[]) {
  for (const steer of [1, -1]) {
    const { v } = run(id, steer, 12);
    const deg = v.heading * 57.3;
    chk(`${id} donut identity steer=${steer} (Drive126)`,
      Math.sign(deg) === steer
        && (id === 'sedan'
          ? Math.abs(deg) > 80 && Math.abs(deg) < 320
          : Math.abs(deg) > 360)
        && Math.abs(v.speed * 3.6) < 3,
      `heading=${deg.toFixed(0)}deg yaw=${(v.yawRate * 57.3).toFixed(0)}deg/s`);
  }
}
// Drive63 lane12: sedan FWD driven-axle paint (front spins,
// rear held): driven front paints, held rear does not.
{
  const base = { kind: 'pucca' as const, spd: .4, latPaint: false,
    longAt: .96, longSlip: false, launch: false, ws: .98,
    handbrake: false, cycleFront: false, contact: true,
    burnout: true };
  chk('sedan FWD burnout paints driven front only (lane12)',
    paintGate({ ...base, rear: false, driven: true })
      && !paintGate({ ...base, rear: true, driven: false })
      && paintGate({ ...base, rear: true })); // default = rear
}
// Drive63 lane12: slope/grip honesty. Burnout on a 59% bank
// face must not creep UP it (was +0.9kmh up, donut 174deg/6s);
// mud grip + open-diff cap slow the donut while slip truth
// stays .96 (digging, spray/sinkage read it).
{
  const bank = new Vehicle('truck');
  for (let i = 0; i < 360; i++) { bank.grade = .59;
    bank.step(1 / 60, BURN(0)); }
  chk('burnout on 59% bank rolls back, not up (lane12)',
    bank.speed * 3.6 < 0 && bank.burnout > .95,
    `kmh=${(bank.speed * 3.6).toFixed(1)}`);
  const donut = (grip: number, ext: number) => {
    const v = new Vehicle('pickup');
    for (let i = 0; i < 360; i++) {
      v.surface = { grip, roll: grip < .6 ? 1.4 : 0, bump: .55 };
      v.extDriveScale = ext; v.step(1 / 60, BURN(1)); }
    return v;
  };
  const tar = donut(1, 1), mud = donut(.45, 1), silt = donut(.45, .3);
  chk('donut mud/silt slower than tarmac, slip still digs (lane12)',
    mud.heading < tar.heading * .75
      && silt.heading < mud.heading * .6
      && silt.wheelLongSlip[2] > .9,
    `tar=${(tar.heading * 57.3).toFixed(0)} mud=${(mud.heading * 57.3).toFixed(0)} silt=${(silt.heading * 57.3).toFixed(0)}deg/6s`);
}

// Drive66 lane05 truck burnout/donut: revs settled at
// rpmFrac .63 despite a .78 target (blend fought the in-gear
// rpm pull), donut 42deg/s, straight burnout walked
// 4.34m/10s, wheelSpin 10, launch 11.8kmh@1s. Now revs
// .83, donut 47deg/s (264deg/6s), walk 3.17m/10s, spin 12,
// launch 12.2kmh@1s vs plain 8.3.
{
  const { v, r } = run('truck', 0, 10);
  chk('Drive66 truck burnout revs held + spin (lane05)',
    r.rpmFrac >= .78 && (r.wheelSpin ?? 0) >= 11.5
      && v.wheelLongSlip[2] > .9,
    `rpmFrac=${r.rpmFrac.toFixed(2)} rpm=${Math.round(v.rpm)} spin=${(r.wheelSpin ?? 0).toFixed(1)}`);
  chk('Drive66 truck straight burnout held, walks <3.6m/10s (lane05)',
    Math.hypot(v.x, v.z) < 3.6 && Math.abs(v.speed * 3.6) < 1.4,
    `dist=${Math.hypot(v.x, v.z).toFixed(2)}m kmh=${(v.speed * 3.6).toFixed(2)}`);
  const d = run('truck', 1, 6).v;
  chk('Drive66 truck donut yaw >=45deg/s, >=250deg/6s (lane05)',
    d.yawRate * 57.3 >= 45 && d.heading * 57.3 >= 250
      && Math.abs(d.speed * 3.6) < 1,
    `yaw=${(d.yawRate * 57.3).toFixed(1)}deg/s heading=${(d.heading * 57.3).toFixed(0)}deg kmh=${(d.speed * 3.6).toFixed(2)}`);
  const launch = new Vehicle('truck');
  for (let i = 0; i < 180; i++) launch.step(1 / 60, BURN(0));
  for (let i = 0; i < 60; i++)
    launch.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
  const plain = new Vehicle('truck');
  for (let i = 0; i < 60; i++)
    plain.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
  chk('Drive66 truck S-release launch >=11.8kmh@1s, >1.35x plain (lane05)',
    launch.speed * 3.6 >= 11.8 && launch.speed > plain.speed * 1.35,
    `launch=${(launch.speed * 3.6).toFixed(1)}kmh plain=${(plain.speed * 3.6).toFixed(1)}kmh`);
}

console.log(fail ? `burnout: ${fail} FAIL` : 'burnout: ALL PASS');
if (fail) process.exit(1);
