// Drive44 w14: station idle beats — Tau must not water forever, Seth
// must not toggle on a 9 s metronome, Amro must not stand in
// permanent Idle_Loop. Pins variety, shares, unbroken-stretch caps,
// loop-boundary cuts and that every authored clip exists in the
// shipped GLB (a missing clip would silently fall back to Idle).
// Run: node --experimental-strip-types src/world/stationIdle.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { STATION_BEATS, stationBeat, stationBeatYaw, stationCycle,
  attentiveLatch, BEAT_TURN_HALF,
  ATTENTIVE_ENTER, ATTENTIVE_EXIT } from './stationIdle.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

// Real clip inventory + loop durations from the shipped GLBs.
const pub = join(dirname(fileURLToPath(import.meta.url)), '..', '..',
  'public', 'assets');
const glbClips = (f: string): Map<string, number> => {
  const buf = readFileSync(join(pub, f));
  const j = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
  const out = new Map<string, number>();
  for (const a of j.animations ?? []) {
    let mx = 0;
    for (const ch of a.channels)
      mx = Math.max(mx, j.accessors[a.samplers[ch.sampler].input].max[0]);
    out.set(a.name, mx);
  }
  return out;
};
const GLB: Record<string, string> = {
  'Tau Ramphal': 'npc-farmer.glb', 'Seth Banwari': 'npc-shopkeeper.glb',
  'Amro': 'npc-woman.glb',
};

for (const [name, beats] of Object.entries(STATION_BEATS)) {
  const clips = glbClips(GLB[name]);
  const cycle = stationCycle(name);
  chk(`${name} every beat clip exists in ${GLB[name]}`,
    beats.every(b => clips.has(b.clip)),
    beats.map(b => b.clip).join(','));
  chk(`${name} cuts land on loop boundaries`,
    beats.every(b => {
      const loops = b.dur * b.rate / (clips.get(b.clip) ?? 1);
      return Math.round(loops) >= 1 && Math.abs(loops - Math.round(loops)) < .04;
    }));
  chk(`${name} >=7 beats, >=3 clips, unique ids`,
    beats.length >= 7 && new Set(beats.map(b => b.clip)).size >= 3 &&
    new Set(beats.map(b => b.id)).size === beats.length,
    `${beats.length} beats ${[...new Set(beats.map(b => b.clip))].join('/')}`);
  chk(`${name} no adjacent repeat (incl. wrap), irregular durations`,
    beats.every((b, i) => b.id !== beats[(i + 1) % beats.length].id &&
      b.clip !== beats[(i + 1) % beats.length].clip) &&
    new Set(beats.map(b => b.dur)).size >= 5);
  chk(`${name} rate/yaw bounded (no clock-spin, no cartoon rate)`,
    beats.every(b => b.rate >= .85 && b.rate <= 1.1 &&
      Math.abs(b.yawOff) <= .65) &&
    new Set(beats.map(b => b.yawOff)).size >= 5);
  chk(`${name} cycle 35-60s, no beat over 12s`,
    cycle >= 35 && cycle <= 60 && beats.every(b => b.dur <= 12),
    `cycle=${cycle.toFixed(1)}s`);

  // Sample 5 minutes: shares + longest unbroken clip stretch.
  const share = new Map<string, number>();
  let runClip = '', run = 0, worstRun = 0;
  for (let t = 0; t < 300; t += .1) {
    const b = stationBeat(name, t, 0)!;
    share.set(b.clip, (share.get(b.clip) ?? 0) + .1);
    run = b.clip === runClip ? run + .1 : .1; runClip = b.clip;
    worstRun = Math.max(worstRun, run);
  }
  const pct = (c: string) => (share.get(c) ?? 0) / 300;
  chk(`${name} no clip owns the idle (max share <70%, stretch <12s)`,
    [...share.values()].every(v => v / 300 < .7) && worstRun < 12,
    [...share].map(([c, v]) => `${c} ${(v / 3).toFixed(0)}%`).join(' ') +
    ` worstRun=${worstRun.toFixed(1)}s`);
  if (name === 'Tau Ramphal')
    chk('Tau watering is the job, not the whole life (50-65%)',
      pct('Farm_Watering') > .5 && pct('Farm_Watering') < .65 &&
      pct('Idle_Loop') > .25);
  if (name === 'Seth Banwari')
    chk('Seth pours/interacts/talks/rests (each >10%)',
      ['Pour_Chai', 'Interact', 'Idle_Talking_Loop', 'Idle_Loop']
        .every(c => pct(c) > .1));
  if (name === 'Amro')
    chk('Amro talks and greets, idle no longer permanent',
      pct('Idle_Talking_Loop') > .25 && pct('Idle_Loop') < .7 &&
      pct('RamRam_Greeting') > .02);
}

// Cycles must not sync up with each other.
const cycles = Object.keys(STATION_BEATS).map(stationCycle);
chk('station cycles all differ', new Set(cycles.map(c => c.toFixed(1))).size === 3,
  cycles.map(c => c.toFixed(1)).join('/'));

// Determinism, boundaries, phase desync, wrap.
chk('deterministic + wraps at cycle',
  stationBeat('Seth Banwari', 3.3, 6.8)!.id ===
    stationBeat('Seth Banwari', 3.3 + stationCycle('Seth Banwari'), 6.8)!.id);
chk('beat boundary is exact (Tau water -> rest at 11.4s)',
  stationBeat('Tau Ramphal', 11.39)!.id === 'water-near-row' &&
  stationBeat('Tau Ramphal', 11.4)!.id === 'rest-sarson');
chk('phase shifts the schedule (cast stagger desyncs)',
  stationBeat('Amro', 0, 0)!.id !== stationBeat('Amro', 0, 8.5)!.id);
chk('negative/NaN time safe',
  !!stationBeat('Amro', -100) && stationBeat('Amro', NaN)!.id === 'door-watch');

// Only the three stations get beats; GLB-reuse carriers do not.
chk('non-stations get null (strollers/Dadi/carriers/drivers)',
  ['Ramesh', 'Sunita', 'Dadi Phoolwati', 'Balwan', 'Kamla', 'Rajbala',
   'Driver', ''].every(n => stationBeat(n, 10) === null));

// Attentive pause + latch hysteresis.
chk('attentive overrides any beat with plain Idle',
  [0, 20, 40].every(t => stationBeat('Seth Banwari', t, 0, true)!.clip ===
    'Idle_Loop'));
chk('attentive latch hysteresis 4.2 in / 5.0 out',
  !attentiveLatch(false, ATTENTIVE_ENTER + .1) &&
  attentiveLatch(false, ATTENTIVE_ENTER - .1) &&
  attentiveLatch(true, ATTENTIVE_EXIT - .1) &&
  !attentiveLatch(true, ATTENTIVE_EXIT + .1) &&
  !attentiveLatch(true, NaN));

// Drive56 w09: beat facing turn is continuous. Raw yawOff stepped
// up to 1.15 rad in the clip-cut frame (Tau greet-lane .60 ->
// rest-shade -.55); the blended yaw must never step more than a
// frame's worth of turn, must sit at the midpoint on the boundary,
// and must equal the authored offset mid-beat (windows never
// overlap: shortest beat 1.8 s > 2*BEAT_TURN_HALF).
{
  let mxStep = 0, mxJump = 0;
  for (const [name, beats] of Object.entries(STATION_BEATS)) {
    beats.forEach((b, i) => {
      mxJump = Math.max(mxJump,
        Math.abs(beats[(i + 1) % beats.length].yawOff - b.yawOff));
      chk(`${name} ${b.id} dur clears turn windows`,
        b.dur > 2 * BEAT_TURN_HALF);
    });
    const cycle = stationCycle(name);
    let prev = stationBeatYaw(name, 0, 1.7)!;
    for (let t = .01; t <= cycle + .01; t += .01) {
      const y = stationBeatYaw(name, t, 1.7)!;
      mxStep = Math.max(mxStep, Math.abs(y - prev));
      prev = y;
    }
  }
  chk('raw yawOff jump was >= 1 rad (the defect)', mxJump >= 1,
    mxJump.toFixed(2));
  chk('blended beat yaw continuous (max .01s step < .03 rad)',
    mxStep < .03, mxStep.toFixed(4));
  // Tau boundary water-near-row (-.35) -> rest-sarson (.45) at 11.4:
  // midpoint on the boundary, authored values clear of the window.
  chk('boundary midpoint + authored mid-beat facing',
    Math.abs(stationBeatYaw('Tau Ramphal', 11.4)! - .05) < 1e-9 &&
    stationBeatYaw('Tau Ramphal', 5)! === -.35 &&
    stationBeatYaw('Tau Ramphal', 14)! === .45);
  // Turn is monotonic across the boundary and mostly done by the
  // time the .3 s clip crossfade ends (facing error < .15 rad).
  const seq = [10.95, 11.1, 11.4, 11.7, 11.85].map(t =>
    stationBeatYaw('Tau Ramphal', t)!);
  chk('turn monotonic, settled after crossfade',
    seq.every((y, i) => i === 0 || y > seq[i - 1]) &&
    Math.abs(seq[3] - .45) < .15 && Math.abs(seq[4] - .45) < 1e-9,
    seq.map(y => y.toFixed(3)).join('/'));
  chk('beat yaw attentive/non-station/NaN safe',
    stationBeatYaw('Amro', 3, 0, true) === 0 &&
    stationBeatYaw('Ramesh', 3) === null &&
    stationBeatYaw('Amro', NaN) === stationBeatYaw('Amro', 0));
}

console.log(fail ? `stationIdle: ${fail} FAIL` : 'stationIdle: ALL PASS');
process.exit(fail ? 1 : 0);
