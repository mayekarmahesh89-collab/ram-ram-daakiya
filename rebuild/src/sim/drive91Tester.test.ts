// Drive91 lane-tester WHOLE-GAMEPLAY documented reds.
// Base e364a1d (Drive90+walkfix, npm 188/188, trace 744).
// Gate0 UNPASSED: headless != feel/FPS/sound; Ratin in real
// Chrome decides. This file is deliberately NOT in the
// package.json chain yet: the RED checks below FAIL on
// e364a1d by design (measured, thresholds are the honest
// target, never relaxed to pass). Integrator: chain this
// file only when the latG / throttle-beta / tyre-gain /
// auto-gear1 lanes land their fixes; the run-flight check
// stays red until a retargeted run clip lands (clip-bound,
// Drive89/90 spec). Do not delete or soften a check to
// make the chain green — fix the law or keep it red here.
// Run: node --experimental-strip-types src/sim/drive91Tester.test.ts
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { driveInputFromKeys } from '../ui/gtaControls.ts';
import { speedCue } from '../camera/views.ts';
import { tyreScratchParams } from '../ui/tyreScratch.ts';
import { RUN_AIR70_FK_SPRINT } from '../world/heroGait.ts';
import { HORSE_RIDE, rideYawRate, jumpApex } from '../world/horseRide.ts';
let fail = 0, pass = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d);
  if (ok) pass++; else fail++;
};
const dt = 1 / 60;
const inp = (id: VehicleId, ...c: string[]) =>
  driveInputFromKeys(new Set(c), c.includes('KeyD') ? 'KeyD' : 'KeyA', false, id);
const IDS = Object.keys(SPECS) as VehicleId[];

// RED 1 — latG readout honesty at village full lock.
// Pinned speed, full lock, steady: readout latG must match
// v^2/R (R from yaw rate) within +-33%. On e364a1d it is
// exact (1.00x) at 20/30kmh but over-reads at 10-13kmh:
// bus 3.30x@10 / 3.12x@13, ptruck 2.54/2.50, pickup
// 1.40/2.83, sedan 1.10/2.53, rpickup 1.49/2.52, thar
// 1.63/2.20, truck 1.88/2.08, lorry 1.27/1.86, auto
// 0.98/1.71, scooter 0.75/1.53, bike 0.86/1.51, tractor
// 1.15/1.49, cycle 0.62/1.35. fyBody feeds ayPrev load
// transfer, brake latUse, suspension roll (latG*rollK),
// lean and the HUD g readout — village-lock roll/load is
// computed from up to 3x the real lateral accel.
for (const kmh of [10, 13, 20, 30]) {
  const bad: string[] = [];
  for (const id of IDS) {
    const v = new Vehicle(id); let r: any;
    for (let i = 0; i < 360; i++) {
      v.speed = kmh / 3.6;
      r = v.step(dt, { throttle: 0, steer: 1, brake: false, handbrake: false });
    }
    const R = (kmh / 3.6) / Math.abs(r.yawDeg * Math.PI / 180);
    const ratio = r.latG / ((kmh / 3.6) ** 2 / R / 9.81);
    if (ratio < .75 || ratio > 1.33) bad.push(`${id}=${ratio.toFixed(2)}x`);
  }
  chk(`RED latG honest @${kmh}kmh full lock fleet (0.75-1.33x v2/R)`,
    bad.length === 0, bad.join(' ') || 'all in band');
}

// RED 2 — throttle pressure must grade drift angle, not
// switch it. drift79 setup (50kmh initiate, steer -.45,
// 3s): beta vs throttle must have an intermediate angle
// (3-8deg somewhere in thr .3-.7) and no >6deg jump per
// step. e364a1d: pickup 1.0@.55 -> 10.5@.6, sedan
// 0.9@.45 -> 10.8@.55, truck -0.4@.6 -> 11.5@.7, bike
// -0.5@.45 -> 12.9@.55 and bike thr1 flips out to
// -0.7deg@60kmh. Ratin: "weight/speed/pressure should
// govern" — today pressure is a bistable switch.
{
  const entry = (id: VehicleId) => {
    const v = new Vehicle(id); v.speed = 50 / 3.6;
    const tops = SPECS[id].gearTops;
    v.gear = Math.max(1, tops.findIndex(t => 50 < t * .92) + 1 || tops.length);
    return v;
  };
  for (const id of ['pickup', 'sedan', 'truck', 'bike'] as VehicleId[]) {
    const betas: number[] = [];
    for (const thr of [0, .15, .3, .45, .55, .6, .7, .85, 1]) {
      const v = entry(id);
      for (let i = 0; i < 72; i++)
        v.step(dt, { throttle: 1, steer: 1, brake: false, handbrake: true });
      for (let i = 0; i < 180; i++)
        v.step(dt, { throttle: thr, steer: -.45, brake: false, handbrake: false });
      betas.push(v.slipAngle);
    }
    const mid = betas.slice(2, 7).some(b => b >= 3 && b <= 8);
    const maxJump = Math.max(...betas.slice(1).map((b, i) => Math.abs(b - betas[i])));
    chk(`RED ${id} throttle grades beta (mid angle, no >6deg step, thr1 holds)`,
      mid && maxJump <= 6 && betas[8] > 8,
      `beta=${betas.map(b => b.toFixed(1)).join('/')} maxJump=${maxJump.toFixed(1)}`);
  }
}

// RED 3 — tyre screech gain must build, not switch.
// @80kmh pickup: gain beta8=.023 -> beta12=.303 (13x in
// 4deg), beta<=8 near-silent. A shallow slide is silent,
// then full howl — no audible build as angle deepens.
{
  const g = (beta: number) => tyreScratchParams({
    slipAngleDeg: beta, longSlip: .2, loadRatio: 1,
    surface: 'tarmac', speedKmh: 80, betaDeg: beta, kind: 'pickup',
  }).gain;
  const gains = [0, 4, 8, 12, 16, 22, 30].map(g);
  chk('RED tyre gain builds beta8->12 (<=4x, beta8 audible >=.04)',
    g(12) / Math.max(g(8), 1e-6) <= 4 && g(8) >= .04,
    `gains=${gains.map(x => x.toFixed(3)).join('/')} ratio=${(g(12) / Math.max(g(8), 1e-6)).toFixed(1)}x`);
  chk('tyre gain monotonic in beta @80 (guard)',
    gains.every((x, i) => i === 0 || x >= gains[i - 1] - 1e-9),
    gains.map(x => x.toFixed(3)).join('/'));
}

// RED 4 — auto gear1 exit still in Ratin's "3-4s slow"
// class: 4.25s on e364a1d (Drive90 torque shape could not
// fix gearing; 1st top 24). Every other geared gaadi
// exits <=3.2s. Target <=4.0s without breaking the
// Drive25 kickdown ratio-gap floor.
{
  const v = new Vehicle('auto'); let exit = 0;
  for (let i = 0; i < 900 && !exit; i++) {
    v.step(dt, inp('auto', 'KeyW'));
    if (v.gear > 1) exit = (i + 1) * dt;
  }
  chk('RED auto gear1 exit <=4.0s', exit > 0 && exit <= 4.0,
    `exit=${exit.toFixed(2)}s`);
}

// RED 5 — run flight fraction: Drive94 procedural stance
// retarget (heroRunStance excursion + sprint hips drop +
// geometry plant reach + warp 2.60/.40) FK sprint both-air
// .554 -> .446, engage .368 (drive93Run). Threshold
// unchanged <=.45; value is the FK-measured sprint
// fraction. Headless FK != Ratin Chrome feel, Gate0 open.
chk('RED run flight fraction <=.45 (human .30-.45)',
  RUN_AIR70_FK_SPRINT <= .45, `flight=${RUN_AIR70_FK_SPRINT.toFixed(2)}`);

// GREEN guards — measured sane on e364a1d, keep them so.
{
  // Brake ordering/bands from real entry, S key.
  const dist = (id: VehicleId) => {
    const v = new Vehicle(id);
    for (let i = 0; i < 3600 && v.speed * 3.6 < 80; i++) v.step(dt, inp(id, 'KeyW'));
    let d = 0;
    for (let i = 0; i < 3600 && v.speed > .14; i++) {
      d += v.speed * dt; v.step(dt, inp(id, 'KeyS'));
    }
    return d;
  };
  const pu = dist('pickup'), bus = dist('bus'), lorry = dist('lorry');
  chk('brake 80-0 ordering pickup<lorry<bus, pickup 28-38m (guard)',
    pu > 28 && pu < 38 && pu < lorry && lorry < bus,
    `pickup=${pu.toFixed(1)} lorry=${lorry.toFixed(1)} bus=${bus.toFixed(1)}m`);
  // 80-feel cue monotonic, town clean, 80 shoulder present.
  const cues = [30, 50, 60, 70, 80, 90, 100, 120].map(k => speedCue(k));
  chk('speedCue monotonic, clean@30, streak@80 .10-.20 (guard)',
    cues.every((c, i) => i === 0 || (c.streak >= cues[i - 1].streak
      && c.vignette >= cues[i - 1].vignette))
    && cues[0].streak === 0 && cues[4].streak > .10 && cues[4].streak < .20,
    `streak80=${cues[4].streak.toFixed(3)} vign80=${cues[4].vignette.toFixed(3)}`);
  // Horse law: gallop turn radius + jump apex sane.
  const R = HORSE_RIDE.gallop / Math.abs(rideYawRate(HORSE_RIDE.gallop, 1));
  chk('horse gallop R 30-50m, apex 1.0-1.4m (guard, model still clay)',
    R > 30 && R < 50 && jumpApex(HORSE_RIDE.gallop) > 1
    && jumpApex(HORSE_RIDE.gallop) < 1.4,
    `R=${R.toFixed(1)}m apex=${jumpApex(HORSE_RIDE.gallop).toFixed(2)}m`);
}
console.log(`drive91Tester: ${pass} PASS, ${fail} FAIL (documented reds on e364a1d)`);
if (fail) process.exit(1);
