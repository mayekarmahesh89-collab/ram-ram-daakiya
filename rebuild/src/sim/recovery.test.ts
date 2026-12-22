// Drive28 B26 standalone checks for sim/recovery.ts (L4 §W4.5
// acceptance, model level). Run: node --experimental-strip-types
// src/sim/recovery.test.ts  (kept out of trace.test.ts so parallel
// builders do not collide; integrator may fold these in).
declare const process: any;
import { wadeFactor, stepWet, footingFactor, pushCreep, towStep,
  abandonVerdict, ROPE_LEN, sinkEff, suctionN, pushCreep2, towStep2,
  towAttach, recoveryClass, isRecovered, stepBogRelief,
  resistanceN, RESIST_GRADE_MAX } from './recovery.ts';

let pass = 0, fail = 0;
const chk = (name: string, ok: boolean, extra = '') => {
  if (ok) pass++; else { fail++; console.log('FAIL', name, extra); }
};
const near = (a: number, b: number, e = .02) => Math.abs(a - b) <= e;

// Wading: L4 anchors + monotonic + never a wall (factor > 0 deep).
chk('wade dry 1', wadeFactor(0) === 1);
chk('wade ankle .85', near(wadeFactor(.12), .85));
chk('wade knee .55', near(wadeFactor(.45), .55));
chk('wade thigh .35', near(wadeFactor(.75), .35));
chk('wade ford .22m slows visibly', wadeFactor(.22) < .8, '' + wadeFactor(.22));
chk('wade deep never zero', wadeFactor(1.35) > 0 && wadeFactor(3) > 0);
chk('wade monotonic', [0, .1, .3, .6, .9, 1.2].every((d, i, a) =>
  i === 0 || wadeFactor(d) <= wadeFactor(a[i - 1])));
chk('wade NaN safe', isFinite(wadeFactor(NaN)));

// Wet kurta: soaks in seconds, dries ~60 s.
chk('wet soaks', stepWet(0, .45, 2) > .8);
chk('wet dries 60s', near(stepWet(1, 0, 60), 0, .001));
chk('wet half-dry 30s', near(stepWet(1, 0, 30), .5, .001));

// Footing: mud halves push force (L4).
chk('footing dry 1', footingFactor(0, 0) === 1);
chk('footing channel .5', footingFactor(.65, .12) === .5);
chk('footing wet edge .75', footingFactor(.05, 0) === .75);

// Push acceptance: stalled scooter in canal silt (.12 mud, footing
// .5) recovered by push alone; auto needs a helper there; pickup
// marginal dry, hopeless in mud; truck immovable by hand anywhere.
const silt = .12, mudFoot = footingFactor(.65, silt);
chk('push cycle silt', pushCreep('cycle', silt, mudFoot).speed > .3);
chk('push scooter silt alone', pushCreep('scooter', silt, mudFoot).speed > .15,
  '' + pushCreep('scooter', silt, mudFoot).speed);
chk('push auto silt alone no', pushCreep('auto', silt, mudFoot).speed === 0);
chk('push auto silt +helper yes',
  pushCreep('auto', silt, mudFoot, 1).speed > .05,
  '' + pushCreep('auto', silt, mudFoot, 1).speed);
chk('push pickup dry marginal', pushCreep('pickup', 0, 1).speed > 0
  && pushCreep('pickup', 0, 1).speed < .6);
chk('push pickup silt no', pushCreep('pickup', silt, mudFoot, 1).speed === 0);
chk('push truck alone dry no', pushCreep('truck', 0, 1).speed === 0);
chk('push truck silt +helper no', pushCreep('truck', silt, mudFoot, 1).speed === 0);
chk('push uphill harder', pushCreep('scooter', 0, 1, 0, .08).speed
  < pushCreep('scooter', 0, 1, 0, 0).speed);
chk('push beside weaker', pushCreep('auto', 0, 1, 0, 0, .6).speed
  < pushCreep('auto', 0, 1).speed);

// Tow acceptance: bogged pickup by tow; truck in johad clay (.25)
// only by tractor tow and only just (accel beats parked friction
// ~1.5); slack rope no force; yank snaps, gentle pull does not.
chk('tow slack', towStep('pickup', ROPE_LEN - 1, 0, silt).tensionN === 0);
chk('tow pickup silt', towStep('pickup', ROPE_LEN + 1.2, .5, silt).accel > .5,
  '' + towStep('pickup', ROPE_LEN + 1.2, .5, silt).accel);
const truckJohad = towStep('truck', ROPE_LEN + 1.5, .5, .25);
chk('tow truck johad net positive', truckJohad.accel > 0
  && !truckJohad.snapped, '' + truckJohad.accel);
chk('tow scooter capped', towStep('scooter', ROPE_LEN + 1.5, .5, silt).accel <= 2.2);
chk('tow yank snaps', towStep('pickup', ROPE_LEN + 1, 6, silt).snapped);
chk('tow overstretch snaps', towStep('pickup', ROPE_LEN + 2.5, .2, silt).snapped);
chk('tow gentle same stretch ok', !towStep('pickup', ROPE_LEN + 1, .5, silt).snapped);
chk('tow reaction on tractor', towStep('truck', ROPE_LEN + 1.5, .5, .25).reactAccel > 1);

// Drive43 w07 canal-bank grade honesty: the resistance grade
// clamp was .3, half the real inner bank (max local slope .588).
// At the true bank grade .59 in canal silt (.12 mud): tow straight
// up extracts only the light classes; pickup/tractor need a
// diagonal (~.24 = 66 deg off the fall line), truck needs the
// along-channel pull (grade ~0). Push straight up fails for every
// light class even with a helper; along the channel cycle/scooter
// push solo and auto pushes with a helper. This is the contract
// the push/tow prompts teach — pin it so a retune cannot silently
// re-promise the straight bank.
{
  const bank = .59, diag = .24;
  chk('w07 grade clamp covers real bank, caps nonsense',
    RESIST_GRADE_MAX >= bank
    && resistanceN('truck', silt, 2) === resistanceN('truck', silt, RESIST_GRADE_MAX)
    && resistanceN('truck', silt, bank) > resistanceN('truck', silt, .3) * 1.5,
    `${Math.round(resistanceN('truck', silt, bank))}N vs .3-clamp `
    + `${Math.round(5200 * 9.81 * (.018 + silt * .45 + .3))}N`);
  for (const id of ['cycle', 'scooter', 'auto'] as const)
    chk(`w07 tow ${id} straight up bank works (light)`,
      towStep(id, ROPE_LEN + 1, 0, silt, bank).accel > 0,
      '' + towStep(id, ROPE_LEN + 1, 0, silt, bank).accel);
  for (const id of ['pickup', 'tractor', 'truck'] as const)
    chk(`w07 tow ${id} straight up bank fails (heavy)`,
      towStep(id, ROPE_LEN + 1, 0, silt, bank).accel === 0,
      '' + towStep(id, ROPE_LEN + 1, 0, silt, bank).accel);
  for (const id of ['pickup', 'tractor'] as const)
    chk(`w07 tow ${id} diagonal extracts`,
      towStep(id, ROPE_LEN + 1, 0, silt, diag).accel > 0,
      '' + towStep(id, ROPE_LEN + 1, 0, silt, diag).accel);
  chk('w07 tow truck diagonal still fails, along-channel works',
    towStep('truck', ROPE_LEN + 1, 0, silt, diag).accel === 0
    && towStep('truck', ROPE_LEN + 1, 0, silt, 0).accel > 0,
    `diag=${towStep('truck', ROPE_LEN + 1, 0, silt, diag).accel} `
    + `flat=${towStep('truck', ROPE_LEN + 1, 0, silt, 0).accel.toFixed(2)}`);
  for (const id of ['cycle', 'scooter', 'auto'] as const)
    chk(`w07 push ${id} straight up bank fails even +helper`,
      pushCreep(id, silt, mudFoot, 0, bank).speed === 0
      && pushCreep(id, silt, mudFoot, 1, bank).speed === 0);
  chk('w07 push along channel: cycle/scooter solo, auto +helper',
    pushCreep('cycle', silt, mudFoot, 0, 0).speed > 0
    && pushCreep('scooter', silt, mudFoot, 0, 0).speed > 0
    && pushCreep('auto', silt, mudFoot, 0, 0).speed === 0
    && pushCreep('auto', silt, mudFoot, 1, 0).speed > 0);
  // Drive44 w06 culvert/bridge ramp grade .234 (sampled +-2 m on
  // the real deck approach): the along-channel push exit ends
  // here. Cycle solo climbs, scooter needs the helper, auto
  // cannot climb even with one — canalTeach prompt truth.
  const ramp = .234;
  chk('w06 push culvert ramp: cycle solo, scooter +helper, auto never',
    pushCreep('cycle', silt, mudFoot, 0, ramp).speed > 0
    && pushCreep('scooter', silt, mudFoot, 0, ramp).speed === 0
    && pushCreep('scooter', silt, mudFoot, 1, ramp).speed > 0
    && pushCreep('auto', silt, mudFoot, 1, ramp).speed === 0,
    `cycle=${pushCreep('cycle', silt, mudFoot, 0, ramp).speed.toFixed(2)} `
    + `scooter+1=${pushCreep('scooter', silt, mudFoot, 1, ramp).speed.toFixed(2)}`);
}

// Abandon: near / left / honest mission failure, once only.
chk('abandon near', abandonVerdict(5, true, false) === 'near');
chk('abandon left no parcel', abandonVerdict(40, false, false) === 'left');
chk('abandon failed carrying far', abandonVerdict(40, true, false) === 'failed');
chk('abandon fails once', abandonVerdict(40, true, true) === 'left');


// ---- w79 bogged-state recovery ----
const rrClay = { sinkTyre: [0,0,0,.25], clearance: .24, bogged: true };
chk('w79 sinkEff corner not diluted', near(sinkEff(rrClay), .15, .001), ''+sinkEff(rrClay));
chk('w79 suction pickup RR clay incremental', suctionN('pickup', rrClay) > 120 && suctionN('pickup', rrClay) < 220, ''+suctionN('pickup', rrClay));
chk('w79 no bog = B26 exact push', pushCreep2('scooter', silt, mudFoot).speed === pushCreep('scooter', silt, mudFoot).speed);
chk('w79 no bog = B26 exact tow', towStep2('truck', ROPE_LEN+1.5, .5, .25).accel === towStep('truck', ROPE_LEN+1.5, .5, .25).accel);
const scootBog = { sinkTyre: [.06,.06,.06,.06], clearance: .12, bogged: true };
chk('w79 scooter dug-in still pushable slower', pushCreep2('scooter', silt, mudFoot, 0,0,1, scootBog).speed > 0
  && pushCreep2('scooter', silt, mudFoot, 0,0,1, scootBog).speed < pushCreep('scooter', silt, mudFoot).speed);
const autoBelly = { sinkTyre: [.15,.15,.15,.15], clearance: .15, bellyK: 1, bogged: true };
chk('w79 auto belly+helper now tow territory', pushCreep2('auto', silt, mudFoot, 1,0,1, autoBelly).speed === 0);
chk('w79 auto shallow sink+helper still pushes', pushCreep2('auto', silt, mudFoot, 1,0,1,
  { sinkTyre: [.01,.01,.01,.01], clearance: .15 }).speed > 0);
chk('w79 strain near-miss visible', pushCreep2('auto', silt, mudFoot, 1,0,1, autoBelly).strain > .6);
chk('w79 tow dug pickup still extracts', towStep2('pickup', ROPE_LEN+1.2, .5, .25, 0, rrClay).accel > 0);
chk('w79 bogged tractor pulls weaker', towStep2('truck', ROPE_LEN+1.5, .5, .25, 0,
  { sinkTyre: [.26,.26,.26,.26], clearance: .28, bellyK: 1 }, .45).accel
  < towStep2('truck', ROPE_LEN+1.5, .5, .25).accel);
chk('w79 attach too far refused not snap', !towAttach({x:0,z:9}, {x:0,z:0,heading:0,halfLen:2}).ok);
const rear = towAttach({x:0,z:-6}, {x:0,z:0,heading:0,halfLen:2});
chk('w79 attach picks rear end', rear.ok && rear.end === 'rear' && near(rear.dist, 4, .01));
// Drive56 w01 canal rear tow: pickup nosed east across the canal
// (heading pi/2, footprint tow offset 1.875), tractor hitch 5 m
// west of its REAR end on the near bank. Nose-only attach (old
// main.ts) measured 8.75 m > ROPE_LEN+.8 and refused; nearest-end
// attach is in range and the silt tow along the rope extracts.
{
  const a = towAttach({ x: 30 - 1.875 - 5, z: 0 },
    { x: 30, z: 0, heading: Math.PI / 2, halfLen: 1.875 });
  chk('w01 canal rear-end tow attaches in rope range',
    a.ok && a.end === 'rear' && near(a.dist, 5, .01)
    && 5 + 2 * 1.875 > ROPE_LEN + .8,
    `end=${a.end} dist=${a.dist}`);
  chk('w01 canal rear tow extracts pickup from silt',
    towStep('pickup', ROPE_LEN + 1, .5, silt, 0).accel > 0);
}
chk('w79 class RR clay centre dry = bogged', recoveryClass(
  [{water:0,mud:0},{water:0,mud:0},{water:0,mud:0},{water:.1,mud:.25}], rrClay) === 'bogged');
chk('w79 class ford wet not bogged', recoveryClass(
  [{water:.22,mud:.03},{water:.22,mud:.03},{water:.22,mud:.03},{water:.22,mud:.03}], null) === 'wet');
chk('w79 class stalled = stuck', recoveryClass(
  [{water:.65,mud:.12}], { sinkTyre: [.1,.1,.1,.1], clearance: .24, stalled: true }) === 'stuck');
chk('w79 recovered needs sink off', !isRecovered([{water:0,mud:0}], rrClay)
  && isRecovered([{water:0,mud:0},{water:0,mud:0},{water:0,mud:0},{water:0,mud:0}], null));
chk('w79 relief moving sheds, idle does not',
  stepBogRelief(rrClay, .1, true, 1)[3] < .25 && stepBogRelief(rrClay, .1, false, .5)[3] === .25);
chk('w79 relief strain breaks suction slowly', stepBogRelief(rrClay, .1, false, .9)[3] < .25);

// ---- Drive47 w02: pushCreep downhill sign bug ----
// Steep downhill -> resistN negative -> old pace factor
// .55+.45*force/(force+resist) exceeded 1, blew up at
// resist=-force, flipped negative past it (scooter solo grade
// -.46 mud .08 footing 1: -1.76 m/s; sweep worst +157500 /
// -1535 m/s, applied verbatim by main.ts). Pace must saturate
// at its easy end: speed finite in [0,1] at every grade/class,
// monotonic as the grade falls, and bit-exact vs pre-fix values
// wherever resist >= 0 (Drive46 w07 push band / ramp truth).
{
  const ids = ['cycle', 'scooter', 'auto', 'pickup', 'tractor', 'truck'] as const;
  const head = pushCreep('scooter', .08, 1, 0, -.46);
  chk('w02 headline downhill scooter creeps forward at cap, not -1.76',
    head.speed === 1 && head.resistN < 0, '' + head.speed);
  chk('w02 downhill no slower than flat (footing .5 was .23 < flat .87)',
    pushCreep('scooter', .08, .5, 0, -.46).speed
      >= pushCreep('scooter', .08, .5, 0, 0).speed);
  // Singularity neighbourhood: resist = -force at grade ~-.394
  // for this case; fine sweep across it must stay bounded.
  let singOk = true, singWorst = '';
  for (let gi = -420; gi <= -370; gi++) {
    const s = pushCreep('scooter', .08, 1, 0, gi / 1000).speed;
    if (!isFinite(s) || s < 0 || s > 1) { singOk = false; singWorst = `${gi / 1000}:${s}`; }
  }
  chk('w02 no blowup across resist=-force singularity', singOk, singWorst);
  // Full sweep: every class x grade (past the .6 clamp both
  // ways) x mud x footing x helpers x sideK.
  let sweepOk = true, sweepWorst = '', n = 0;
  for (const id of ids)
    for (let gi = -200; gi <= 200; gi += 2) {
      const grade = gi / 200;
      for (const mud of [0, .08, silt, .25])
        for (const foot of [.5, .75, 1])
          for (const helpers of [0, 1, 3])
            for (const sideK of [.6, 1]) {
              const s = pushCreep(id, mud, foot, helpers, grade, sideK).speed;
              n++;
              if (!isFinite(s) || s < 0 || s > 1) {
                sweepOk = false; sweepWorst = `${id} g=${grade} mud=${mud} f=${foot} h=${helpers} k=${sideK}: ${s}`;
              }
            }
    }
  chk(`w02 pushCreep speed in [0,1] across ${n} grade/class cases`,
    sweepOk, sweepWorst);
  // Same for pushCreep2 (duplicated formula, bog suction added).
  let sweep2Ok = true, sweep2Worst = '';
  for (const id of ids)
    for (let gi = -200; gi <= 200; gi += 2) {
      const grade = gi / 200;
      for (const mud of [0, silt])
        for (const helpers of [0, 1]) {
          const s = pushCreep2(id, mud, mudFoot, helpers, grade, 1, scootBog).speed;
          if (!isFinite(s) || s < 0 || s > 1) {
            sweep2Ok = false; sweep2Worst = `${id} g=${grade} mud=${mud} h=${helpers}: ${s}`;
          }
        }
    }
  chk('w02 pushCreep2 speed in [0,1] across grades/classes',
    sweep2Ok, sweep2Worst);
  // Monotonic: easing the grade (bank .59 -> steep downhill
  // -.6) never slows the creep, solo or with a helper.
  let monoOk = true, monoWorst = '';
  for (const id of ids)
    for (const helpers of [0, 1]) {
      let prev = -1;
      for (let gi = 118; gi >= -120; gi -= 2) {
        const s = pushCreep(id, silt, mudFoot, helpers, gi / 200).speed;
        if (s < prev - 1e-12) { monoOk = false; monoWorst = `${id} h=${helpers} g=${gi / 200}: ${prev}->${s}`; }
        prev = s;
      }
    }
  chk('w02 creep monotonic as grade falls (no downhill dip)',
    monoOk, monoWorst);
  // Zero push force downhill: gravity roll stays finite/bounded
  // (pre-fix .55, no NaN from the 0/0 pace ratio).
  chk('w02 footing 0 downhill finite, no NaN',
    near(pushCreep('scooter', .08, 0, 0, -.46).speed, .55, 1e-9),
    '' + pushCreep('scooter', .08, 0, 0, -.46).speed);
  // Exact preservation where resist >= 0: pre-fix measured
  // values (flat silt, w06 ramp, dry pickup, bogged scooter).
  chk('w02 flat/uphill speeds bit-exact vs pre-fix',
    near(pushCreep('cycle', silt, mudFoot).speed, 0.9177468071404989, 1e-12)
    && near(pushCreep('scooter', silt, mudFoot).speed, 0.8660574016429367, 1e-12)
    && near(pushCreep('auto', silt, mudFoot, 1).speed, 0.1223256317205661, 1e-12)
    && near(pushCreep('cycle', silt, mudFoot, 0, .234).speed, 0.13399787332165625, 1e-12)
    && near(pushCreep('scooter', silt, mudFoot, 1, .234).speed, 0.045893266325784214, 1e-12)
    && near(pushCreep('pickup', 0, 1).speed, 0.09941343062780934, 1e-12)
    && near(pushCreep2('scooter', silt, mudFoot, 0, 0, 1, scootBog).speed,
      0.6703198557253635, 1e-12));
}

console.log(`recovery: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
