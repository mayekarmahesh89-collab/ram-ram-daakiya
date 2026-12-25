// Drive79 laneR: per-vehicle suspension character. Every vehicle
// must resolve its own profile from the main.ts construction
// signature (no id), and dive/squat/roll/damper/travel must differ
// in the direction its real counterpart does — tractor heavy and
// rigid, sedan firm, scooter twitchy vs bike controlled, auto
// tippy, lorry rolls more than truck, pickup = Drive75 baseline.
// Run: node --experimental-strip-types src/sim/drive79Suspension.test.ts
import { Suspension, SUSP_PROFILES, suspProfileFor } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60, DEG = 180 / Math.PI;
const IDS = Object.keys(SPECS) as VehicleId[];
const mk = (id: VehicleId, withId = false) => {
  const s = SPECS[id];
  return new Suspension(s.suspHz, s.suspTravel, s.wheelbase, s.track,
    s.axleF, s.axleR, s.wheelHz, id === 'tractor', id === 'auto',
    withId ? id : undefined);
};
function settle(id: VehicleId, accel: number, latG: number) {
  const s = mk(id); let p: any;
  for (let t = 0; t < 3; t += DT) p = s.step(DT, 0, 0, 0, () => 0, accel, latG);
  return p;
}
function breaker(id: VehicleId) {
  const s = mk(id); let pkH = 0, pkP = 0;
  for (let t = 0; t < 5; t += DT) {
    const p = s.step(DT, 0, 8.33 * t, 0,
      (_x: number, z: number) => (z > 20 && z < 20.5) ? .085 : 0, 0, 0);
    if (t > .5) { pkH = Math.max(pkH, Math.abs(p.heave)); pkP = Math.max(pkP, Math.abs(p.pitch)); }
  }
  return { pkH, pkP };
}

// Signature resolution: main.ts passes no id, so every SPECS
// signature must land on its own profile (a spec retune that
// breaks this fails here, not silently in game).
for (const id of IDS) {
  const s = SPECS[id];
  chk(`${id} signature -> own profile`,
    suspProfileFor(s.suspHz, s.suspTravel, s.wheelbase === 0 ? 0 : s.track,
      id === 'tractor', id === 'auto') === SUSP_PROFILES[id]);
}
chk('explicit id wins', suspProfileFor(1.5, .13, 1.46, false, false, 'sedan')
  === SUSP_PROFILES.sedan);
chk('unknown signature -> pickup baseline',
  suspProfileFor(9, .5, 3, false, false) === SUSP_PROFILES.pickup);
// No two vehicles share a full profile. Drive83 lane15: fleet is
// 13 since kept-assets (bus/ptruck/thar/rpickup profiles landed in
// suspension.ts) — pin was still 9, so this check failed on the
// aecf6a8 tree by arithmetic (13 distinct profiles !== 9, measured
// 55 PASS / 1 FAIL). Count follows the fleet.
chk('all profiles distinct',
  new Set(IDS.map(id => JSON.stringify(SUSP_PROFILES[id]))).size === IDS.length);

// Dive @-6 m/s2: tractor least, scooter fork-dive most of the
// light gaadi, sedan firmer than pickup, truck/lorry dive hard.
const dive = Object.fromEntries(IDS.map(id => [id, settle(id, -6, 0)]));
const dDeg = (id: VehicleId) => dive[id].pitch * DEG;
chk('dive ordering tractor<sedan<pickup<truck, scooter>bike',
  dDeg('tractor') < 1.5 && dDeg('sedan') < dDeg('pickup')
  && dDeg('pickup') < dDeg('truck') && dDeg('scooter') > dDeg('bike') + .3
  && dDeg('cycle') < dDeg('bike'),
  IDS.map(id => `${id} ${dDeg(id).toFixed(2)}`).join(' '));
chk('pickup dive = Drive75 baseline 2.89deg',
  Math.abs(dDeg('pickup') - 2.89) < .05, dDeg('pickup').toFixed(2));
// Load transfer follows cgH/wheelbase: cycle/scooter/lorry move
// the most load, sedan the least of the cars.
chk('dive load transfer per vehicle',
  dive.cycle.loads[0] > 1.35 && dive.sedan.loads[0] < dive.pickup.loads[0]
  && dive.tractor.loads[2] > .7 && dive.scooter.loads[2] < .65,
  IDS.map(id => `${id} ${dive[id].loads[0].toFixed(2)}/${dive[id].loads[2].toFixed(2)}`).join(' '));
// Squat @+3 mirrors dive ordering.
const squat = Object.fromEntries(IDS.map(id => [id, settle(id, 3, 0).pitch * DEG]));
chk('squat ordering', squat.tractor > -0.8 && squat.sedan > squat.pickup
  && squat.truck < squat.pickup && squat.scooter < squat.bike,
  IDS.map(id => `${id} ${squat[id].toFixed(2)}`).join(' '));
// Roll @.5g: auto tippiest, lorry > pickup > truck > sedan >
// tractor; auto rear load split is the real signal (centre front).
const roll = Object.fromEntries(IDS.map(id => [id, settle(id, 0, .5)]));
const rDeg = (id: VehicleId) => roll[id].roll * DEG;
chk('roll ordering auto>lorry>truck>pickup>sedan>tractor',
  rDeg('auto') > rDeg('lorry') && rDeg('lorry') > rDeg('truck')
  && rDeg('truck') > rDeg('pickup') && rDeg('pickup') > rDeg('sedan')
  && rDeg('sedan') > rDeg('tractor') && rDeg('tractor') < 1.5,
  IDS.map(id => `${id} ${rDeg(id).toFixed(2)}`).join(' '));
chk('auto rear load split under roll',
  roll.auto.loads[3] > 1.22 && roll.auto.loads[2] < .78 // was ~1.19/.81
  && Math.abs(roll.auto.wheels[0].travel - roll.auto.wheels[1].travel) < .002,
  `rear ${roll.auto.loads[2].toFixed(2)}/${roll.auto.loads[3].toFixed(2)}`);
chk('lorry roll capped below old 7.8deg/g', rDeg('lorry') / .5 < 6.8,
  (rDeg('lorry') / .5).toFixed(2) + 'deg/g');
// Drive83 lane15: new-fleet (kept-assets) dive/roll ordering,
// thresholds from measured settle on aecf6a8 (dive @-6: ptruck
// 3.37 > bus 3.28 > lorry 3.09 > thar 2.92 > rpickup 2.58 >
// sedan 2.34; roll @.5g: auto 3.87 > bus 3.29 > ptruck 3.15 =
// lorry 3.15 > pickup 2.95 > thar 2.72 > rpickup 2.35 > sedan
// 2.06). Bus diving AND rolling more than the lorry is pinned as
// measured, NOT endorsed — that is Ratin's feel call in Chrome;
// if he says bus too soft, retune pitchK/rollK and re-pin here.
chk('new-fleet dive/roll ordering (bus>lorry = Ratin feel call)',
  dDeg('ptruck') > dDeg('bus') && dDeg('bus') > dDeg('lorry') + .1
  && dDeg('thar') > dDeg('rpickup') + .2 && dDeg('thar') < dDeg('lorry')
  && dDeg('rpickup') > dDeg('sedan') && dDeg('rpickup') < dDeg('pickup')
  && rDeg('auto') > rDeg('bus') && rDeg('bus') > rDeg('ptruck') + .05
  && Math.abs(rDeg('ptruck') - rDeg('lorry')) < .05
  && rDeg('thar') > rDeg('rpickup') && rDeg('thar') < rDeg('pickup')
  && rDeg('rpickup') > rDeg('sedan'),
  `dive bus ${dDeg('bus').toFixed(2)} ptruck ${dDeg('ptruck').toFixed(2)} thar ${dDeg('thar').toFixed(2)} rpickup ${dDeg('rpickup').toFixed(2)} lorry ${dDeg('lorry').toFixed(2)}`
  + ` roll bus ${rDeg('bus').toFixed(2)} ptruck ${rDeg('ptruck').toFixed(2)} thar ${rDeg('thar').toFixed(2)} rpickup ${rDeg('rpickup').toFixed(2)} lorry ${rDeg('lorry').toFixed(2)}`);
// Breaker @30: heavy gaadi shrug, light gaadi pitch — but nobody
// launches (cycle was 198mm heave in an early laneR tune).
const brk = Object.fromEntries(IDS.map(id => [id, breaker(id)]));
chk('breaker heave bounded + graded',
  IDS.every(id => brk[id].pkH < .09)
  && brk.truck.pkH < brk.sedan.pkH && brk.sedan.pkH < brk.bike.pkH
  && brk.bike.pkH < brk.scooter.pkH && brk.pickup.pkH < .02,
  IDS.map(id => `${id} ${(brk[id].pkH * 1000).toFixed(0)}mm/${(brk[id].pkP * DEG).toFixed(2)}deg`).join(' '));
// Per-tyre over a rock (bumpIn FL .09 @5m/s, laneN stone band):
// that corner travels most, opposite stays calm, tractor front
// pivot keeps body roll ~0, sedan answers less than pickup.
function rock(id: VehicleId) {
  const s = mk(id); let pk = [0, 0, 0, 0], pkRoll = 0;
  for (let t = 0; t < 3; t += DT) {
    s.setBumpInput(t > 1 && t < 1.12 ? [.09, 0, 0, 0] : null);
    const p = s.step(DT, 0, 5 * t, 0, () => 0, 0, 0);
    if (t > .5) {
      p.wheels.forEach((w: any, i: number) => { pk[i] = Math.max(pk[i], w.travel); });
      pkRoll = Math.max(pkRoll, Math.abs(p.roll));
    }
  }
  return { pk, pkRoll };
}
// Drive83 lane15: bus/ptruck/thar/rpickup added — measured on
// aecf6a8 FL 109.0/107.8/99.5/97.9mm, opposite FR/RL <=3.2mm,
// roll .43/.55/.86/.79deg (same thresholds, wide margin).
for (const id of ['pickup', 'truck', 'sedan', 'lorry', 'auto',
  'bus', 'ptruck', 'thar', 'rpickup'] as VehicleId[]) {
  const r = rock(id);
  chk(`${id} rock per-tyre independence`,
    r.pk[0] > .07 && r.pk[1] < .02 && r.pk[2] < .02,
    `pk=${r.pk.map(v => (v * 1000).toFixed(0)).join('/')}mm roll=${(r.pkRoll * DEG).toFixed(2)}deg`);
}
{
  const r = rock('tractor');
  chk('tractor rock front pivot, body roll ~0',
    r.pk[0] > .07 && r.pkRoll * DEG < .2,
    `pkFL=${(r.pk[0] * 1000).toFixed(0)}mm roll=${(r.pkRoll * DEG).toFixed(2)}deg`);
}
// Porch (laneK veranda .286, rear tyres up, settled): every
// vehicle keeps contact, pitch follows wheelbase/profile, rear
// travel stays inside its per-axle travel.
for (const id of IDS) {
  const s = mk(id); let p: any;
  for (let t = 0; t < 3; t += DT) {
    s.setBumpInput(t > 1 ? [0, 0, .286, .286] : null);
    p = s.step(DT, 0, 0, 0, () => 0, 0, 0);
  }
  const travR = SPECS[id].suspTravel * SUSP_PROFILES[id].travR;
  chk(`${id} porch rear contact + travel in spec`,
    p.contacts.every(Boolean) && Math.abs(p.wheels[2].travel) <= travR + 1e-9
    && p.heave > .1,
    `pitch=${(p.pitch * DEG).toFixed(2)}deg heave=${(p.heave * 1000).toFixed(0)}mm travR=${(p.wheels[2].travel * 1000).toFixed(0)}/${(travR * 1000).toFixed(0)}mm`);
}
// Bridge ramp (laneF deck .045 over 4m @30): body follows deck,
// no launch, pitch peak graded by profile.
for (const id of IDS) {
  const s = mk(id); let pkH = 0, pkP = 0;
  const g = (_x: number, z: number) =>
    Math.max(0, Math.min(1, (z - 18) / 4)) * .045
    - Math.max(0, Math.min(1, (z - 30) / 4)) * .045;
  for (let t = 0; t < 5; t += DT) {
    const p = s.step(DT, 0, 8.33 * t, 0, g, 0, 0);
    if (t > .5) { pkH = Math.max(pkH, p.heave); pkP = Math.max(pkP, Math.abs(p.pitch)); }
  }
  chk(`${id} bridge ramp follows deck`, pkH > .035 && pkH < .065 && pkP * DEG < 1.2,
    `pkHeave=${(pkH * 1000).toFixed(0)}mm pkPitch=${(pkP * DEG).toFixed(2)}deg`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
