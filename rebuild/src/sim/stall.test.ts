// B25 trace: stall / stuck / skill-escape contract (L4 §W4.4).
// Run: node --experimental-strip-types stall.trace.test.ts
// Integrator: append to rebuild/src/sim/trace.test.ts once W4.2
// SPECS fields + W4.3 sinkage exist; the harness below is the
// W4.3 TEST DOUBLE (sinkage dig + bow-wave lift) and is replaced
// by the real sim feed at integration — assertions stay.
declare const process: any;
import { StallMachine, WADING, type StallVehicleId } from './stall.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const IDS = Object.keys(WADING) as StallVehicleId[];

// --- §2 datum pinned (drift vs L4 is a loud failure) ---
chk('B25 WADING = L4 §2 clearance/intake table',
  WADING.cycle.clearance === .28 && WADING.cycle.intake === null
  && WADING.scooter.intake === .35 && WADING.auto.intake === .45
  && WADING.pickup.intake === .65 && WADING.tractor.intake === .95
  && WADING.truck.intake === .80
  && WADING.scooter.clearance === .12 && WADING.auto.clearance === .15
  && WADING.pickup.clearance === .24 && WADING.tractor.clearance === .40
  && WADING.truck.clearance === .28);

// W4.3 test double: sinkage digs under sustained full throttle at
// crawl (wheelspin), relief from B25 subtracts; bow-wave lift
// builds with speed and settles ~tau .8 s after stopping.
function harness(id: StallVehicleId, o: {
  waterDepth: number; mudDepth: number; sink0?: number;
  seconds: number; input: (t: number) => { throttle: number;
    steer: number; speed: number; externalRecovery?: boolean };
}) {
  const m = new StallMachine(id);
  let sink = o.sink0 ?? 0, lift = 0;
  const ev: string[] = []; let everStuck = false, everStalled = false;
  let stallT = -1, escapeT = -1, last: any = null, stuckFrames = 0;
  for (let i = 0; i < o.seconds / DT; i++) {
    const t = i * DT, inp = o.input(t);
    lift += ((Math.abs(inp.speed) > 2 ? .08 : 0) - lift)
      * (1 - Math.exp(-DT / .8));
    const belly = sink >= WADING[id].clearance;
    last = m.update(DT, {
      depthAtIntake: Math.max(0, o.waterDepth + sink - lift),
      waterDepth: o.waterDepth,
      sinkage: sink, bellyGrounded: belly, mudDepth: o.mudDepth,
      speed: inp.speed, throttle: inp.throttle, steer: inp.steer,
      externalRecovery: inp.externalRecovery });
    ev.push(...last.events);
    if (m.isStuck()) { everStuck = true; stuckFrames++; }
    if (last.state === 'stalled' && stallT < 0) stallT = t;
    if (last.state === 'stalled') everStalled = true;
    // soil double: dig only on sustained spin, relief is B25's
    if (Math.abs(inp.throttle) > .85 && Math.abs(inp.speed) < 1.2
        && o.mudDepth > .01 && last.driveScale > 0)
      sink = Math.min(WADING[id].clearance * 1.2,
        sink + .03 * DT * (o.mudDepth / .12));
    if (Math.abs(inp.speed) < .2 && o.mudDepth > .01
        && !inp.externalRecovery) // dwell sinkage, stopped in mud
      sink = Math.min(WADING[id].clearance * 1.2,
        sink + .012 * DT * (o.mudDepth / .12));
    if (inp.externalRecovery) sink = Math.max(0, sink - .05 * DT);
    sink = Math.max(0, sink - last.reliefRate * DT);
    if (escapeT < 0 && (o.sink0 ?? 0) > 0
        && sink < .35 * WADING[id].clearance) escapeT = t;
  }
  return { m, sink, ev, everStuck, everStalled, stallT, escapeT,
    last, stuckFrames };
}
const rock = (t: number) => ({ // aage-peeche rhythm + wiggle
  throttle: (Math.floor(t / .8) % 2 === 0 ? .7 : -.7),
  steer: (Math.floor(t / .5) % 2 === 0 ? .8 : -.8), speed: .3 });

// --- THE CONTRACT: depth < stall depth => skill always escapes ---
for (const id of IDS) {
  const intake = WADING[id].intake;
  const depths = [0, .1, .22, intake === null ? .5
    : Math.min(.6, intake - .06)];
  for (const d of depths) {
    const r = harness(id, { waterDepth: d, mudDepth: .12,
      sink0: .9 * WADING[id].clearance, seconds: 20, input: rock });
    // Sinkage may transiently drown the intake near stall depth
    // and stall the engine — contract is escapable, not
    // never-stalled: rocking must clear it and restart it.
    chk(`B25 contract ${id} depth ${d.toFixed(2)}<stall: rocking escapes <=20s, ends unstuck`,
      r.escapeT >= 0 && r.escapeT <= 20 && !r.m.isStuck()
        && (!r.everStalled || r.ev.includes('restarted')),
      `escape=${r.escapeT.toFixed(1)}s sink=${r.sink.toFixed(3)} stalled=${r.everStalled}`);
  }
}
// Full-throttle wheelspin is NOT skill: digs in, no escape.
{
  const r = harness('scooter', { waterDepth: .22, mudDepth: .12,
    sink0: .5 * WADING.scooter.clearance, seconds: 10,
    input: () => ({ throttle: 1, steer: 0, speed: .2 }) });
  chk('B25 full-throttle hold digs deeper, no escape (skill matters)',
    r.escapeT < 0 && r.sink > .9 * WADING.scooter.clearance,
    `sink=${r.sink.toFixed(3)} state=${r.last.state}`);
}
// --- Unrecoverable only by depth / deep-clay belly ---
for (const id of IDS.filter(i => WADING[i].intake !== null)) {
  const r = harness(id, { waterDepth: WADING[id].intake! + .1,
    mudDepth: .12, seconds: 10, input: rock });
  chk(`B25 ${id} depth>intake: stalls, stuck, drive cut, rocking cannot restart`,
    r.everStalled && r.everStuck && r.last.driveScale === 0
      && r.stallT >= 0 && r.stallT <= 2,
    `stallT=${r.stallT.toFixed(2)}s`);
}
{
  // Belly in johad clay (.25) at depth BELOW intake: stuck, relief
  // exactly zero for 20 s of rocking; tow (W4.5) releases it.
  const r = harness('pickup', { waterDepth: .3, mudDepth: .25,
    sink0: WADING.pickup.clearance, seconds: 20, input: rock });
  chk('B25 johad-clay belly: stuck whole 20s, zero relief, no skill escape',
    r.stuckFrames > 19 / DT && r.escapeT < 0 && !r.everStalled,
    `sink=${r.sink.toFixed(3)}`);
  const tow = harness('pickup', { waterDepth: .3, mudDepth: .25,
    sink0: WADING.pickup.clearance, seconds: 15,
    input: t => ({ throttle: .5, steer: 0, speed: .4,
      externalRecovery: t > 2 }) });
  chk('B25 tow releases johad-clay belly -> recovered event',
    tow.escapeT > 2 && tow.ev.includes('recovered')
      && !tow.m.isStuck(), `escape=${tow.escapeT.toFixed(1)}s`);
  // Same belly in canal silt (.12) is bogged-deep, skill-escapable.
  const silt = harness('pickup', { waterDepth: .3, mudDepth: .12,
    sink0: WADING.pickup.clearance, seconds: 20, input: rock });
  chk('B25 canal-silt belly (depth<intake): rocking still escapes',
    silt.escapeT >= 0 && !silt.everStuck,
    `escape=${silt.escapeT.toFixed(1)}s`);
}
// --- Ford .22: nobody stalls/sputters/pedal-bogs (L4 W4.4) ---
for (const id of IDS) {
  const r = harness(id, { waterDepth: .22, mudDepth: .03,
    seconds: 10, input: () => ({ throttle: .5, steer: 0, speed: 1.5 }) });
  chk(`B25 ford 0.22m ${id}: clean crossing state`,
    !r.everStalled && !r.ev.includes('sputter')
      && !r.ev.includes('pedal-bog') && r.last.driveScale === 1);
}
// --- Canal .65 class spread (L4 §2 consequence table) ---
for (const [id, stalls] of [['scooter', true], ['auto', true],
    ['tractor', false], ['truck', false]] as [StallVehicleId, boolean][]) {
  const r = harness(id, { waterDepth: .65, mudDepth: .12, seconds: 6,
    input: () => ({ throttle: .5, steer: 0, speed: 1 }) });
  chk(`B25 canal 0.65m ${id} ${stalls ? 'stalls <=2s' : 'wades, no stall'}`,
    stalls ? (r.stallT >= 0 && r.stallT <= 2) : !r.everStalled,
    `stallT=${r.stallT.toFixed(2)}`);
}
{ // Pickup: moving through canal never stalls; stopping ~3 s does
  // (bow-wave settle + sinkage drowning the .65 intake).
  const move = harness('pickup', { waterDepth: .65, mudDepth: .12,
    seconds: 20, input: () => ({ throttle: .6, steer: 0, speed: 3 }) });
  chk('B25 pickup canal moving: no stall/sputter in 20s',
    !move.everStalled && !move.ev.includes('sputter'));
  const stop = harness('pickup', { waterDepth: .65, mudDepth: .12,
    seconds: 8, input: t => ({ throttle: .6, steer: 0,
      speed: t < 2 ? 3 : 0 }) });
  chk('B25 pickup stops mid-canal: sputter warning then stall 1-4s after stop',
    stop.ev.indexOf('sputter') >= 0
      && stop.ev.indexOf('sputter') < stop.ev.indexOf('stalled')
      && stop.stallT > 3 && stop.stallT < 6,
    `stallT=${stop.stallT.toFixed(2)}s (stop at 2s)`);
}
// --- Splash tolerance + restart hysteresis/crank ---
{
  const m = new StallMachine('scooter'); const ev: string[] = [];
  const feed = (depth: number, secs: number) => {
    let out: any;
    for (let i = 0; i < secs / DT; i++) {
      out = m.update(DT, { depthAtIntake: depth, waterDepth: depth, sinkage: 0,
        bellyGrounded: false, mudDepth: .12, speed: 2,
        throttle: .6, steer: 0 });
      ev.push(...out.events);
    }
    return out;
  };
  for (let k = 0; k < 6; k++) { feed(.5, .4); feed(.1, .5); }
  chk('B25 repeated 0.4s splashes over intake never stall',
    m.state !== 'stalled' && !ev.includes('stalled'));
  feed(.65, 2);
  chk('B25 sustained submersion stalls + drive cut',
    m.state === 'stalled' && feed(.65, .1).driveScale === 0);
  // Hysteresis: intake .35, true water .34 (escapable band).
  // Depth .34 (intake barely clear) must NOT restart — anti-flap
  // floor intake-.02; depth .32 (sinkage excess cleared) must.
  // (L4's flat intake-.10 is unreachable when true water sits in
  // the band; see stall.ts restartDepth. Deviation is deliberate
  // and contract-driven.)
  const feedW = (depth: number, water: number, secs: number) => {
    for (let i = 0; i < secs / DT; i++) {
      const o = m.update(DT, { depthAtIntake: depth,
        waterDepth: water, sinkage: 0, bellyGrounded: false,
        mudDepth: .12, speed: 0, throttle: 0, steer: 0 });
      ev.push(...o.events);
    }
  };
  // V6 dead-band fix: true water .34 < intake .35 with sinkage
  // cleared MUST restart (contract: water<intake always escapable);
  // the old intake-.02 floor made this band permanently dead.
  feedW(.34, .34, 5);
  chk('B25 restart in escapable band once sinkage cleared (V6)',
    m.state === 'running' && ev.includes('restarted'));
  feed(.65, 2); // drown it again for the tow-to-bank case
  const out = feed(.20, 2); // shallow enough: crank .8s, restart
  chk('B25 restart after tow-to-bank depth: crank then running, drive restored',
    ev.includes('crank') && ev.includes('restarted')
      && m.state === 'running' && out.driveScale === 1);
}
// --- Cycle: pedal bog, never stall, feet-down prompt ---
{
  const r = harness('cycle', { waterDepth: .65, mudDepth: .12,
    sink0: .5 * WADING.cycle.clearance, seconds: 5,
    input: () => ({ throttle: .8, steer: 0, speed: .5 }) });
  chk('B25 cycle canal: pedal-bog, drive .35, never stalled/stuck',
    r.last.state === 'pedal-bog' && r.last.driveScale === .35
      && !r.everStalled && !r.everStuck
      && /Pair neeche/.test(r.last.prompt));
}
// --- Prompts teach the verb; no magic reset anywhere ---
{
  const bog = harness('auto', { waterDepth: .22, mudDepth: .12,
    sink0: .8 * WADING.auto.clearance, seconds: 1, input: rock });
  const dead = harness('auto', { waterDepth: .65, mudDepth: .12,
    seconds: 3, input: () => ({ throttle: .5, steer: 0, speed: 0 }) });
  chk('B25 prompts: bogged teaches rocking, stalled teaches push/tow, no reset',
    /rocking/.test(bog.last.prompt) && /tractor|Dhakka/.test(dead.last.prompt)
      && !/reset/i.test(bog.last.prompt + dead.last.prompt)
      && bog.ev.filter(e => e === 'bogged').length === 1);
}
// --- Drive52 w08 audio residual: silent stall edges ---
{
  // Cycle mud-bog entry emitted no event (engine bogged, cycle
  // pedal-bog and cycle recovered all spoke): sinking in shallow
  // mud was prompt-only. Entry speaks once, BOG_EXIT hysteresis
  // holds the state at sinkFrac .42 (was flap at .50), exit speaks.
  const m = new StallMachine('cycle');
  const feed = (sink: number) => m.update(DT, {
    depthAtIntake: .1, waterDepth: .1, sinkage: sink,
    bellyGrounded: false, mudDepth: .12, speed: .3,
    throttle: .5, steer: 0 });
  const ev: string[] = [];
  ev.push(...feed(.15).events);            // frac .54: enter
  ev.push(...feed(.15).events);            // held: no repeat
  const held = feed(.42 * .28);            // frac .42 > BOG_EXIT .35
  ev.push(...held.events);
  ev.push(...feed(.05).events);            // frac .18: recovered
  chk('w08 cycle bogged speaks once, hysteresis holds, recovered speaks',
    ev.join(',') === 'bogged,recovered' && held.state === 'bogged',
    ev.join(','));
}
{
  // Re-drowning mid-crank was silent: crank churn stopped with no
  // stalled edge (only the first stall spoke). Pickup intake .65.
  const m = new StallMachine('pickup');
  const ev: string[] = [];
  const feed = (depth: number, secs: number) => {
    for (let i = 0; i < secs / DT; i++) ev.push(...m.update(DT, {
      depthAtIntake: depth, waterDepth: depth, sinkage: 0,
      bellyGrounded: false, mudDepth: .12, speed: 0,
      throttle: 0, steer: 0 }).events);
  };
  feed(.8, 1);      // sputter -> stalled
  feed(.2, .3);     // shallow: crank starts
  feed(.8, .3);     // re-drown mid-crank: stalled again
  feed(.2, 1.2);    // crank -> restarted
  chk('w08 crank re-drown speaks stalled again, then restarts',
    ev.filter(e => e === 'stalled').length === 2
      && ev.filter(e => e === 'crank').length === 2
      && ev.includes('restarted') && m.state === 'running',
    ev.join(','));
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
