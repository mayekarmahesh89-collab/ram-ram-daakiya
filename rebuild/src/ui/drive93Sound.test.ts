// Drive93 lane-sound: engine/gear/collision/drift-layer wiring.
// Measured defects at Drive91+walkfix f9d4b9b (lane REPORT.md):
//  1. Crash loudness min(1, vn/9) saturated at 32 km/h closing
//     and was mass-blind (cycle-cycle = bus-bus); Drive25
//     impactStrength existed unwired. Now crashStrength
//     (reduced-mass scaled) at all 5 pair sites + wall.
//  2. Auto gear-1 sound flat t=0.5-2.0 s: level pinned max,
//     filter +4%, pitch +9% (load saturation). Plan level/
//     filter now build with rpmFrac; peak unchanged.
//  3. Kickdown class rode spool lag (auto kick ratio 1.083 vs
//     1.08 threshold); direction now from physics gear.
//     Coast downshifts (shiftCut=false) changed gear silently;
//     clunk-only now.
//  4. Crash gains stacked to 1.525 pre-master (metal s=1);
//     render peak capped 1.1, ratios kept, plan pins intact.
// Tyre screech gain curve NOT touched (tyre-gain lane owns it).
// Pure plan math + wiring guards only — sound UNHEARD headless;
// ear verdict is Ratin in real Chrome. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/ui/drive93Sound.test.ts
declare const process: { exit(code: number): never };
import {
  impactPlan, impactPeakScale, IMPACT_PEAK_CAP, shiftIsKickdown,
} from './audio.ts';
import {
  EXHAUST_KINDS, EXHAUST_PROFILES, exhaustVoicePlan,
} from './exhaustProfiles.ts';
import { MASS, crashStrength, impactStrength }
  from '../sim/collision.ts';
import { Vehicle } from '../sim/vehicles.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';

let fail = 0;
const ok = (m: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m} ${x}`);
  if (!c) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

// 1. crashStrength: reference pair = Drive25 law, headroom, mass.
{
  ok('crash pickup-pickup = impactStrength exactly',
    [0.35, 2, 4, 9, 25].every(vn => near(
      crashStrength(vn, MASS.pickup, MASS.pickup),
      impactStrength(vn))));
  const s9 = crashStrength(9, MASS.pickup, MASS.pickup);
  ok('crash headroom past 32kmh (was saturated 1.0)',
    s9 < 0.75 && crashStrength(14, MASS.pickup, MASS.pickup) > s9
    && crashStrength(25, MASS.pickup, MASS.pickup) > 0.95,
    `vn9=${s9.toFixed(3)} vn14=${crashStrength(14, MASS.pickup, MASS.pickup).toFixed(3)} vn25=${crashStrength(25, MASS.pickup, MASS.pickup).toFixed(3)}`);
  const order = [['cycle', 'cycle'], ['auto', 'auto'],
    ['pickup', 'pickup'], ['bus', 'bus']] as const;
  const vals = order.map(([a, b]) => crashStrength(5, MASS[a], MASS[b]));
  ok('crash mass order cycle<auto<pickup<bus at same vn',
    vals.every((v, i) => i === 0 || v > vals[i - 1]),
    vals.map(v => v.toFixed(3)).join('/'));
  ok('crash wall (immovable) > pair, same gaadi',
    crashStrength(5, MASS.auto) > crashStrength(5, MASS.auto, MASS.auto)
    && crashStrength(9, MASS.bus) > 0.88);
  ok('crash NaN/zero/negative safe',
    crashStrength(NaN, MASS.auto) === 0
    && crashStrength(0, MASS.auto) === 0
    && crashStrength(5, NaN) === 0
    && crashStrength(5, -1, MASS.auto) === 0);
  const main = fs.readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok('main wiring: 6 crashStrength sites, no saturated crash',
    (main.match(/audio\.crash\(crashStrength\(/g) ?? []).length === 6
    && !main.includes('audio.crash(Math.min(1,'));
}

// 2. Gear-1 build: level/filter rise with rpm at full load.
{
  const lo = exhaustVoicePlan('auto', { rpmFrac: 0.45, load: 1, gear: 1, accel: 1.8 });
  const hi = exhaustVoicePlan('auto', { rpmFrac: 0.90, load: 1, gear: 1, accel: 1.5 });
  ok('auto g1 level+filter build rf.45->.90 (was pinned/+4%)',
    hi.engineLevel > lo.engineLevel * 1.08
    && hi.filterHz > lo.filterHz * 1.25,
    `lvl ${lo.engineLevel.toFixed(3)}->${hi.engineLevel.toFixed(3)} filt ${lo.filterHz.toFixed(0)}->${hi.filterHz.toFixed(0)}`);
  let mono = true, peakOk = true;
  for (const k of EXHAUST_KINDS.filter(x => x !== 'cycle')) {
    let pl = -1, pf = -1;
    for (let f = 0; f <= 1.001; f += 0.1) {
      const p = exhaustVoicePlan(k, { rpmFrac: f, load: 1, gear: 1 });
      if (p.engineLevel < pl - 1e-9 || p.filterHz < pf - 1e-9) mono = false;
      pl = p.engineLevel; pf = p.filterHz;
    }
    const top = exhaustVoicePlan(k, { rpmFrac: 1, load: 1, gear: 1 });
    if (top.engineLevel > EXHAUST_PROFILES[k].engineGain + 1e-9) peakOk = false;
  }
  ok('fleet full-load level/filter monotonic in rpm, peak bound kept',
    mono && peakOk);
  const idle = exhaustVoicePlan('auto', { rpmFrac: 0, load: 0, gear: 1 });
  ok('idle unchanged (level .45x gain, filter at idle corner)',
    near(idle.engineLevel, EXHAUST_PROFILES.auto.engineGain * 0.45, 1e-9)
    && near(idle.filterHz, EXHAUST_PROFILES.auto.filterIdle, 1e-6));
  // Trajectory: auto launch, plan at t=0.5 vs 3.0, exit coordinate.
  const v = new Vehicle('auto'); const dt = 1 / 60;
  let at05: any = null, at30: any = null, exit = 0;
  for (let i = 0; i < 60 * 6; i++) {
    const r = v.step(dt, { throttle: 1, steer: 0, brake: false, handbrake: false });
    const t = (i + 1) * dt;
    const plan = exhaustVoicePlan('auto',
      { rpmFrac: r.rpmFrac, load: 1, gear: r.gear, accel: r.accel });
    if (Math.abs(t - 0.5) < dt / 2) at05 = plan;
    if (Math.abs(t - 3.0) < dt / 2) at30 = plan;
    if (!exit && r.gear > 1) exit = t;
  }
  ok('auto launch trajectory builds + g1 exit 3.13 coordinate kept',
    at30.engineLevel > at05.engineLevel * 1.05
    && at30.filterHz > at05.filterHz * 1.2
    && Math.abs(exit - 3.13) <= 0.05, // Drive177/189 faster g1: exit 3.42->3.13 measured; ±0.05 unchanged
    `lvl ${at05.engineLevel.toFixed(3)}->${at30.engineLevel.toFixed(3)} filt ${at05.filterHz.toFixed(0)}->${at30.filterHz.toFixed(0)} exit=${exit.toFixed(2)}`);
}

// 3. Shift direction from physics gear + coast clunk wiring.
{
  ok('kickdown = gear down even if rpm ratio says no',
    shiftIsKickdown(3, 2, 2000, 2400) === true);
  ok('upshift = gear up even if spool lag ratio says kick',
    shiftIsKickdown(1, 2, 4400, 3900) === false);
  ok('gear unchanged falls back to legacy rpm ratio',
    shiftIsKickdown(2, 2, 3000, 2600) === true
    && shiftIsKickdown(2, 2, 2700, 2600) === false);
  const audio = fs.readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  ok('audio wiring: prevGear tracked, coast clunk, peak scale applied',
    audio.includes('this.prevGear = gear')
    && audio.includes('coast downshift')
    && audio.includes('impactPeakScale(plan)'));
}

// 4. Crash peak budget.
{
  let capped = true;
  for (const m of ['metal', 'masonry', 'body', 'wood'] as const)
    for (let s = 0; s <= 1.001; s += 0.05) {
      const p = impactPlan(m, s);
      const sum = (p.thudGain + p.crunchGain + 3 * p.ringGain)
        * impactPeakScale(p);
      if (sum > IMPACT_PEAK_CAP + 1e-9) capped = false;
    }
  ok('impact summed peak <= cap, all materials/strengths', capped);
  ok('mid hit unscaled, full metal scaled (plan pins intact)',
    impactPeakScale(impactPlan('metal', 0.5)) === 1
    && impactPeakScale(impactPlan('metal', 1)) < 0.75
    && near(impactPlan('metal', 1).thudGain, 0.8));
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
if (fail) process.exit(1);
