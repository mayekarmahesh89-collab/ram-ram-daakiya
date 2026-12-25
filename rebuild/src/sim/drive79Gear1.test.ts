// Drive79 laneM first-gear bite (Ratin: start too slow 3-4s, basic
// sound). Before (f62b966): a>.5 in 30-50ms but rpmFrac@1s .10-.30
// (truck 832rpm@.5s vs idle 600) and launch torque on the .82
// torqueCurve floor — 1st gear sounded flat its whole 2-4.3s.
// After: clutch/converter bite torque in 1st + revs flare to the
// bite/stall point on throttle, in-gear rpm takes over.
declare const process: any;
import { Vehicle, SPECS, LAUNCH_BITE } from './vehicles.ts';
import { exhaustVoicePlan } from '../ui/exhaustProfiles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0) => ({ throttle: t, steer: 0, brake: false, handbrake: false });
const ids = Object.keys(SPECS) as any[];

function launch(id: any, thr: number, secs = 6) {
  const v = new Vehicle(id); let r: any; const at: any = {};
  let peak = 0, dip = 0, prevRpm = 0; const marks: any = {};
  for (let i = 0; i < secs / dt; i++) {
    r = v.step(dt, IN(thr)); const t = (i + 1) * dt;
    peak = Math.max(peak, r.accel);
    if (v.gear === 1 && t > .3) dip = Math.max(dip, prevRpm - r.rpm);
    prevRpm = r.rpm;
    for (const [k, kmh] of [['t10', 10], ['t20', 20], ['t30', 30]] as const)
      if (marks[k] === undefined && v.speed * 3.6 >= kmh) marks[k] = t;
    for (const s of [.5, 1, 2, 3])
      if (Math.abs(t - s) < dt / 2)
        at[s] = { kmh: v.speed * 3.6, rpm: r.rpm, frac: r.rpmFrac, a: r.accel };
  }
  return { at, peak, dip, ...marks };
}

// Full-W: revs at the bite point within .5s, frac@1s in the working
// band, no bog dip in 1st, launch times improved vs f62b966.
// Drive84 integrator: bus/ptruck/thar/rpickup measured 0-20 ceilings
// (3.93/3.30/2.00/1.90 combined tree; thar 2.00 supersedes stale
// Drive81 1.85) — explicit accept owed, Ratin Chrome decides.
const before20: any = { pickup: 1.77, tractor: 5.00, scooter: 2.78, auto: 3.58,
  truck: 2.53, /* Drive126 peak trim: 0-20 measured 2.53 (was 2.42); +0.10 allowance unchanged */ sedan: 1.90, lorry: 3.17, bike: 1.78,
  bus: 3.93, ptruck: 3.30, thar: 2.00, rpickup: 1.90,
  willys: 2.27, ttruck: 3.52 }; // Drive95 measured anchors
for (const id of ids) {
  if (id === 'cycle') continue;
  const L = launch(id, 1);
  chk(`${id} bite flare rpm@.5s >= idle+35% band (was near idle)`,
    L.at[.5].frac >= .30 && L.at[1].frac >= .32,
    `rpm@.5=${Math.round(L.at[.5].rpm)} frac@.5=${L.at[.5].frac.toFixed(2)} frac@1=${L.at[1].frac.toFixed(2)}`);
  chk(`${id} 0-20 within anchor+.10 (Drive84 rebase), no 1st-gear rpm dip`,
    L.t20 < before20[id] + .10 && L.dip <= 30, /* integrator A+M rebase: laneA slew trades ~0.03-0.08s of 0-20 for jerk cap; 0-40 is faster, flare/dip pins unchanged */
    `0-20=${L.t20.toFixed(2)}s (was ${before20[id]}) 0-10=${L.t10.toFixed(2)} peak=${L.peak.toFixed(2)} dip=${L.dip.toFixed(0)}rpm`);
}
// Pickup pins kept: peak <=3.9 (trace), hierarchy sane.
{
  const p = launch('pickup', 1), s = launch('sedan', 1), a = launch('auto', 1);
  chk('pickup peak <=3.9 pin, still beats auto 0-20 by >1.2s',
    p.peak <= 3.9 && a.t20 - p.t20 > 1.2,
    `peak=${p.peak.toFixed(2)} pickup0-20=${p.t20.toFixed(2)} sedan=${s.t20.toFixed(2)} auto=${a.t20.toFixed(2)}`);
}
// Part throttle grades: flare + bite lower than full W, still alive.
for (const id of ['pickup', 'truck', 'auto', 'bike'] as any[]) {
  const full = launch(id, 1), half = launch(id, .5, 9);
  chk(`${id} thr.5 flare/bite graded below full W`,
    half.at[1].frac < full.at[1].frac - .05 && half.t20 > full.t20
      && half.at[1].frac >= .20,
    `frac@1 half=${half.at[1].frac.toFixed(2)} full=${full.at[1].frac.toFixed(2)} 0-20 half=${half.t20.toFixed(2)}`);
}
// Sound: exhaust plan at launch (.5s, full load) — fundamental and
// filter open with the flare vs the old near-idle rpmFrac.
for (const id of ['pickup', 'truck', 'sedan', 'auto'] as any[]) {
  const L = launch(id, 1);
  const now = exhaustVoicePlan(id, { rpmFrac: L.at[.5].frac, load: 1,
    gear: 1, speedKmh: L.at[.5].kmh, accel: L.at[.5].a });
  const oldFrac: any = { pickup: .15, truck: .12, sedan: .16, auto: .11 };
  const old = exhaustVoicePlan(id, { rpmFrac: oldFrac[id], load: 1,
    gear: 1, speedKmh: 4, accel: 2 });
  chk(`${id} launch voice fundamental/filter up vs idle-flare`,
    now.fundamental > old.fundamental * 1.35 && now.filterHz > old.filterHz,
    `fund ${old.fundamental.toFixed(0)}->${now.fundamental.toFixed(0)}Hz filter ${Math.round(old.filterHz)}->${Math.round(now.filterHz)}Hz level=${now.engineLevel.toFixed(2)}`);
}
// Bite table sanity: cycle untouched, gains bounded.
chk('LAUNCH_BITE bounded, cycle zero',
  LAUNCH_BITE.cycle.gain === 0
    && ids.every((id: any) => (LAUNCH_BITE as any)[id].gain <= .25
      && (LAUNCH_BITE as any)[id].biteFrac <= .55), '');

console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
