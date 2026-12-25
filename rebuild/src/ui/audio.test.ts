// Drive32 w18 audio voice-plan tests: pure math only (skid gate,
// skid surface timbre, reverse whine, horn plan). WebAudio
// rendering is verified by ear in real Chrome, never here.
// skidAudibleLevel shipped Drive16 untested because audio.ts used
// extensionless imports node could not resolve; w18 fixed that.
// Run: node --experimental-strip-types src/ui/audio.test.ts
declare const process: { exit(code: number): never };
import {
  ambienceExposure, brakeLockTerm, brakeRenderGain, brakeVoiceParams,
  engineLoad, engineRenderMix,
  handbrakeTerm, HORN_BACK_PEAK_CAP, hornBackVol, HORN_HOLD_CAP_S,
  impactPlan, scrapeFilterHz,
  hornTonePlan, landingPlan,
  launchChirp, LOCK_SLIP, parcelThudPlan, reverseWhine,
  shiftClunkPlan, skidAudibleLevel, skidToneRenderMix,
  skidVoiceParams, SKID_GATE,
  splashEntryPlan, stallEventPlan, stallVoiceScale, suspCreakPlan,
  suspTrigger, tyreLevelAt, windLevelAt,
  SUSP_CREAK_ONSET, wetVoiceParams,
} from './audio.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

// --- skid gate (Drive16 calibration, first tests) ---
ok('gate: at/below SKID_GATE silent',
  skidAudibleLevel(0) === 0 && skidAudibleLevel(SKID_GATE) === 0
  && skidAudibleLevel(0.05) === 0);
ok('gate: full slip full level', skidAudibleLevel(1) === 1);
ok('gate: over-range/NaN safe',
  skidAudibleLevel(2) === 1 && skidAudibleLevel(NaN) === 0
  && skidAudibleLevel(-1) === 0);
{
  let mono = true, prev = -1;
  for (let l = 0; l <= 1.0001; l += 0.02) {
    const v = skidAudibleLevel(l);
    if (v < prev || v < 0 || v > 1) mono = false;
    prev = v;
  }
  ok('gate: monotonic 0..1', mono);
  // Smoothstep onset: just past gate stays faint (no step).
  ok('gate: soft onset', skidAudibleLevel(SKID_GATE + 0.05) < 0.02,
    skidAudibleLevel(SKID_GATE + 0.05).toFixed(4));
}

// --- skid voice: tarmac anchors unchanged, loose = lower timbre ---
{
  const tar = skidVoiceParams(1, 1), dirt = skidVoiceParams(1, 0.45),
    grass = skidVoiceParams(1, 0.18), idle = skidVoiceParams(0, 1);
  ok('skid tarmac anchors = Drive24 (gain .48, 1660Hz, Q4.8)',
    near(tar.gain, 0.48) && near(tar.hz, 1660) && near(tar.q, 4.8),
    JSON.stringify(tar));
  ok('skid onset anchors (680Hz, Q1.6, silent)',
    near(idle.hz, 680) && near(idle.q, 1.6) && idle.gain === 0);
  ok('skid dirt/grass pitch+Q drop, loose howl cut extra (Drive43)',
    dirt.hz < tar.hz && grass.hz < dirt.hz && dirt.q < tar.q
    && near(dirt.gain, tar.gain * 0.6425 * 0.955, 1e-9)
    && near(grass.gain, tar.gain * 0.467 * 0.712, 1e-9),
    `dirt ${dirt.hz.toFixed(0)}Hz Q${dirt.q.toFixed(2)} grass ${grass.hz.toFixed(0)}Hz`);
  ok('skid params NaN-safe',
    skidVoiceParams(NaN, NaN).gain === 0
    && isFinite(skidVoiceParams(0.5, NaN).hz));
}

// --- reverse whine: signed kmh, geared fleet only ---
{
  ok('reverse: forward/standstill silent',
    reverseWhine(30, 'pickup').gain === 0
    && reverseWhine(0, 'pickup').gain === 0
    && reverseWhine(-1, 'pickup').gain === 0);
  ok('reverse: cycle/scooter/null silent',
    reverseWhine(-15, 'cycle').gain === 0
    && reverseWhine(-15, 'scooter').gain === 0
    && reverseWhine(-15, null).gain === 0);
  const slow = reverseWhine(-5, 'pickup'), fast = reverseWhine(-15.5, 'truck');
  ok('reverse: gain+pitch ride reverse speed, capped',
    slow.gain > 0 && fast.gain > slow.gain && fast.hz > slow.hz
    && near(fast.gain, 0.055) && fast.hz <= 1250
    && reverseWhine(-60, 'pickup').hz === 1250,
    `slow ${slow.gain.toFixed(3)}@${slow.hz.toFixed(0)} fast ${fast.gain.toFixed(3)}@${fast.hz.toFixed(0)}`);
  ok('reverse: NaN safe', reverseWhine(NaN, 'pickup').gain === 0);
}

// --- horn plan: dual-tone + chorus, bell struck, hold capped ---
{
  const pk = hornTonePlan('pickup'), cy = hornTonePlan('cycle'),
    tr = hornTonePlan('tractor');
  ok('horn pickup dual-tone 440/554 + chorus partials',
    !pk.bell && pk.tones.length === 4
    && pk.tones[0].hz === 440 && pk.tones[2].hz === 554
    && pk.tones[1].detuneCents > 0 && pk.tones[1].gain < pk.tones[0].gain);
  ok('horn per-tone peak near old 0.11 (0.09+0.04)',
    near(pk.tones[0].gain + pk.tones[1].gain, 0.13));
  ok('horn tractor lower than pickup', tr.tones[0].hz < pk.tones[0].hz);
  ok('horn cycle = struck bell, single tone',
    cy.bell && cy.tones.length === 1 && cy.tones[0].hz === 2093);
  ok('horn hold cap sane', HORN_HOLD_CAP_S > 1 && HORN_HOLD_CAP_S <= 3);
}

// --- Drive34 launch chirp: longitudinal slip, not combined util ---
{
  // Probe numbers (sim, tarmac): pickup straight launch long .74
  // chirps; cycle@20 corner long .01 / scooter@25 corner long .15
  // silent despite util .87/.77 (old util term gave .52/.32).
  ok('launch: pickup launch long .74 chirps ~.25',
    near(launchChirp(0.74, 1, 15, 1), (0.74 - 0.62) / 0.33 * 0.7),
    launchChirp(0.74, 1, 15, 1).toFixed(3));
  ok('launch: cornering long slip silent (cycle/scooter)',
    launchChirp(0.01, 1, 20, 0.4) === 0
    && launchChirp(0.15, 1, 25, 0.4) === 0);
  ok('launch: gates gear/speed/throttle, cap .7, NaN-safe',
    launchChirp(0.9, 2, 15, 1) === 0 && launchChirp(0.9, 1, 28, 1) === 0
    && launchChirp(0.9, 1, 15, 0) === 0 && near(launchChirp(2, 1, 15, 1), 0.7)
    && launchChirp(NaN, 1, 15, 1) === 0);
}

// --- Drive36 w10 engine load sign / exposure / skid speed / wet ---
{
  ok('load: power + soot, capped',
    near(engineLoad(0.8, 40, 0.1), 0.9) && engineLoad(1, 40, 0.5) === 1);
  ok('load: forward braking does NOT bark (was |throttle|=1)',
    near(engineLoad(-1, 80), 0.1) && near(engineLoad(-0.5, 30), 0.05));
  ok('load: reverse + standstill reverse demand lug',
    near(engineLoad(-1, -6), 0.85) && near(engineLoad(-1, 0), 0.7));
  ok('load: NaN safe', engineLoad(NaN, NaN, NaN) === 0);
  ok('exposure: foot full, parked idle ducked, cycle keeps village',
    ambienceExposure(null, 0, 0) === 1
    && near(ambienceExposure('tractor', 0, 0), 0.75)
    && ambienceExposure('cycle', 32, 0) > 0.5);
  // Drive67 lane14: riding keeps onFoot=true in main, so gallop
  // speed must duck ambience (was full 1) while walk/run is exact.
  ok('exposure: on-foot walk/run exact 1, gallop ducks, floored',
    ambienceExposure(null, 6, 0) === 1
    && ambienceExposure(null, 15, 0) === 1
    && near(ambienceExposure(null, 57, 0), 0.44)
    && ambienceExposure(null, -57, 0)
      === ambienceExposure(null, 57, 0)
    && ambienceExposure(null, 200, 0) === 0.3
    && ambienceExposure(null, NaN, 0) === 1);
  // On-foot wind law (update() null branch): walk near-silent,
  // gallop audible, monotonic.
  ok('wind on foot: walk ~silent, gallop speaks',
    windLevelAt(6, true) < 0.005
    && windLevelAt(57, true) > 0.06
    && windLevelAt(57, true) > windLevelAt(25, true)
    && windLevelAt(25, true) > windLevelAt(6, true),
    `6:${windLevelAt(6, true).toFixed(3)} `
    + `57:${windLevelAt(57, true).toFixed(3)}`);
  ok('exposure: load+speed mask (tractor work < pickup coast < foot)',
    ambienceExposure('tractor', 30, 1) < ambienceExposure('pickup', 50, 0) + 0.01
    && near(ambienceExposure('pickup', 100, 0.5), 0.1)
    && ambienceExposure('pickup', 0, 0) < 1);
  const slow = skidVoiceParams(1, 1, 16), mid = skidVoiceParams(1, 1, 50),
    fast = skidVoiceParams(1, 1, 110);
  ok('skid speed: anchors exact at 50, pitch/gain ride speed',
    near(mid.hz, 1660) && near(mid.gain, 0.48)
    && slow.hz < mid.hz && fast.hz > mid.hz && fast.gain > slow.gain,
    `16:${slow.hz.toFixed(0)}Hz 50:${mid.hz.toFixed(0)} 110:${fast.hz.toFixed(0)}`);
  ok('wet: silent dry, gain+pitch ride spray/speed, NaN safe',
    wetVoiceParams(0, 40).gain === 0
    && near(wetVoiceParams(1, 20).gain, 0.17)
    && wetVoiceParams(0.5, 60).hz > wetVoiceParams(0.5, 10).hz
    && wetVoiceParams(NaN, NaN).gain === 0);
}

// --- Drive42 w17 stall voice: rpmScale finally reaches audio ---
{
  ok('stall: running identity, absent/NaN = running (no info)',
    stallVoiceScale(1).rpm === 1 && stallVoiceScale(1).gain === 1
    && stallVoiceScale().gain === 1 && stallVoiceScale(NaN).gain === 1);
  ok('stall: stalled silent (was full-load bark on held W)',
    stallVoiceScale(0).rpm === 0 && stallVoiceScale(0).gain === 0);
  ok('stall: cranking .25 pitch, gain floored .3 (starter churn)',
    near(stallVoiceScale(0.25).rpm, 0.25)
    && near(stallVoiceScale(0.25).gain, 0.3));
  ok('stall: sputter sag proportional, clamped both ends',
    near(stallVoiceScale(0.5).rpm, 0.5)
    && near(stallVoiceScale(0.5).gain, 0.5)
    && stallVoiceScale(2).gain === 1 && stallVoiceScale(-1).gain === 0);
}

// --- Drive51 w07 stall edge events: B25 onEvents finally routed ---
{
  const evs = ['sputter', 'stalled', 'crank', 'restarted', 'bogged',
    'stuck', 'recovered'] as const;
  ok('stall events: every engine event speaks on pickup, bounded',
    evs.every(e => { const pl = stallEventPlan(e, 'pickup');
      return !!pl && pl.gain > 0.05 && pl.gain <= 0.25
        && pl.dur > 0 && pl.pulses >= 1; }),
    evs.map(e => `${e}:${stallEventPlan(e, 'pickup')!.gain.toFixed(2)}`).join(' '));
  ok('stall events: bogged/stuck/recovered (rpmScale 1, was silent)',
    stallEventPlan('stuck', 'pickup')!.gain
      > stallEventPlan('bogged', 'pickup')!.gain
    && stallEventPlan('bogged', 'pickup')!.gain
      > stallEventPlan('recovered', 'pickup')!.gain
    && stallEventPlan('stuck', 'pickup')!.hz
      < stallEventPlan('bogged', 'pickup')!.hz);
  const crank = stallEventPlan('crank', 'pickup')!;
  ok('stall events: crank churn spans sim CRANK_S .8s',
    near((crank.pulses - 1) * crank.pulseGap + crank.dur, 0.78, 0.05),
    `span ${((crank.pulses - 1) * crank.pulseGap + crank.dur).toFixed(2)}s`);
  ok('stall events: death falls, restart rises',
    stallEventPlan('stalled', 'pickup')!.to
      < stallEventPlan('stalled', 'pickup')!.hz
    && stallEventPlan('restarted', 'pickup')!.to
      > stallEventPlan('restarted', 'pickup')!.hz);
  ok('stall events: cycle pedal-bog speaks, engine events misroute-silent',
    (stallEventPlan('pedal-bog', 'cycle')?.noiseGain ?? 0) > 0.05
    && stallEventPlan('stalled', 'cycle') === null
    && stallEventPlan('crank', 'cycle') === null
    && stallEventPlan('pedal-bog', 'pickup') === null
    && stallEventPlan('bogged', 'cycle') !== null);
  ok('stall events: on-foot/unknown silent, mass pitch order',
    stallEventPlan('bogged', null) === null
    && stallEventPlan('nope', 'pickup') === null
    && stallEventPlan('stalled', 'tractor')!.hz
      < stallEventPlan('stalled', 'pickup')!.hz
    && stallEventPlan('stalled', 'scooter')!.hz
      > stallEventPlan('stalled', 'pickup')!.hz);
}

// --- Drive43 lock normalisation / brake voice / screech variety ---
{
  const kinds = ['pickup', 'tractor', 'scooter', 'auto', 'truck', 'cycle'] as const; // w08: cycle LOCK_SLIP was untested
  ok('hb lock: locked axle = .70 every gaadi (tractor was silent)',
    kinds.every(k => near(handbrakeTerm(k, LOCK_SLIP[k]), 0.70))
    && skidAudibleLevel(handbrakeTerm('tractor', 0.41)) > 0.6,
    kinds.map(k => `${k}:${handbrakeTerm(k, LOCK_SLIP[k]).toFixed(2)}`).join(' '));
  ok('hb lock: below 60% of locked slip silent, NaN safe',
    handbrakeTerm('tractor', 0.24) === 0
    && handbrakeTerm('pickup', 0.44) === 0
    && handbrakeTerm('pickup', NaN) === 0);
  ok('brake lock: tractor/auto/truck hard stop speaks (util gate gone)',
    near(brakeLockTerm('tractor', 0.41, 1, 8), 0.75)
    && near(brakeLockTerm('auto', 0.59, 1, 8), 0.75)
    && near(brakeLockTerm('truck', 0.64, 1, 8), 0.75));
  ok('brake lock: pedal/speed gates (launch + standstill silent)',
    brakeLockTerm('pickup', 0.75, 0.2, 8) === 0
    && brakeLockTerm('pickup', 0.75, 1, 1) === 0
    && brakeLockTerm('pickup', NaN, 1, 8) === 0);
  const tar = skidVoiceParams(1, 1), dirt = skidVoiceParams(1, 0.45),
    grass = skidVoiceParams(1, 0.18);
  ok('screech tone: tarmac stick-slip layer, loose = crunch not howl',
    near(tar.toneGain, tar.gain * 0.38) && tar.crunchGain === 0
    && dirt.toneGain === 0 && grass.toneGain === 0
    && dirt.crunchGain > 0.05 && grass.crunchGain > dirt.crunchGain,
    `tone ${tar.toneGain.toFixed(3)} crunch dirt ${dirt.crunchGain.toFixed(3)} grass ${grass.crunchGain.toFixed(3)}`);
  // Drive56 w02: rendered tone peak must equal the planned
  // toneGain (x judder). Old stack peaked at 1.885x toneGain
  // (partials 1+0.45, flutter +30% at full slip) and flutter
  // ignored judder; partial ratio + trough ratio preserved.
  {
    const peak = (m: ReturnType<typeof skidToneRenderMix>) =>
      (m.base + m.flutterDepth) * (m.partials[0] + m.partials[1]);
    const full = skidToneRenderMix(tar.toneGain, 1, 1);
    ok('screech tone render peak = toneGain, 0.38x noise (was 0.72x)',
      near(peak(full), tar.toneGain) && near(peak(full), tar.gain * 0.38)
      && tar.gain + peak(full) <= tar.gain * 1.38 + 1e-9,
      `tone peak ${peak(full).toFixed(3)} noise ${tar.gain.toFixed(3)}`);
    ok('screech tone mix: partial/trough ratios kept, judder scales all',
      near(full.partials[1] / full.partials[0], 0.45)
      && near((full.base - full.flutterDepth)
        / (full.base + full.flutterDepth), 0.7 / 1.3)
      && near(peak(skidToneRenderMix(tar.toneGain, 1, 0.55)),
        tar.toneGain * 0.55)
      && near(skidToneRenderMix(tar.toneGain, 1, 0.55).flutterDepth,
        full.flutterDepth * 0.55)
      && [0, 0.3, 0.7, 1].every(l =>
        near(peak(skidToneRenderMix(0.1, l, 0.8)), 0.08)));
    ok('screech tone mix: zero/NaN safe, no flutter at rest',
      peak(skidToneRenderMix(0, 1)) === 0
      && peak(skidToneRenderMix(NaN, NaN, NaN)) === 0
      && skidToneRenderMix(0.1, 0).flutterDepth === 0
      && near(skidToneRenderMix(0.1, 0).base, 0.1));
  }
  ok('brake voice: light-pedal village squeal, drums groan lower',
    brakeVoiceParams('pickup', 0.35, 15).gain > 0.005
    && brakeVoiceParams('tractor', 0.35, 15).hz
      < brakeVoiceParams('pickup', 0.35, 15).hz
    && brakeVoiceParams('cycle', 0.35, 15).hz >= 3400);
  ok('brake voice: silent no-pedal/highway, warn raises gain+pitch',
    brakeVoiceParams('pickup', 0, 15).gain === 0
    && brakeVoiceParams('pickup', 0.35, 80).gain === 0
    && brakeVoiceParams(null, 0.35, 15).gain === 0
    && brakeVoiceParams('pickup', 0.35, 15, 1, 1).gain
      > brakeVoiceParams('pickup', 0.35, 15, 0, 0).gain
    && brakeVoiceParams('pickup', 0.35, 15, 1, 1).hz
      > brakeVoiceParams('pickup', 0.35, 15).hz);
  ok('brake voice: ABS depth passes through, capped gain',
    brakeVoiceParams('pickup', 0.9, 40, 0, 0, -0.8).abs === 0.8
    && brakeVoiceParams('pickup', 0.35, 15, 1, 1).gain <= 0.045);
  // Drive47 w10b: ABS additive term leaked past the squeal window.
  // Highway/crawl plan gain is 0 yet abs=1 rendered 0.012 sine;
  // render must now be exactly 0 there.
  const hwy = brakeVoiceParams('pickup', 0.9, 80, 0, 0, 1);
  const crawl = brakeVoiceParams('pickup', 0.9, 1, 0, 0, 1);
  ok('brake render: no ABS sine leak outside squeal window',
    hwy.gain === 0 && hwy.abs === 1
    && brakeRenderGain(hwy.gain, hwy.abs) === 0
    && brakeRenderGain(crawl.gain, crawl.abs) === 0
    && brakeRenderGain(0, 1) === 0);
  // In-window (gain 0.0154 >= 0.012) render is bit-identical to
  // the old gain*(1-0.6*abs)+abs*0.012 formula.
  const inw = brakeVoiceParams('pickup', 0.35, 15, 0, 0, 1);
  ok('brake render: in-window level unchanged',
    near(inw.gain, 0.0154)
    && near(brakeRenderGain(inw.gain, inw.abs), 0.01816)
    && near(brakeRenderGain(inw.gain, 0), inw.gain));
  // Hard stop at 40 km/h: plan gain 0.00113, old render 0.0102
  // (9.0x plan). Additive term now capped by gain itself.
  const hard = brakeVoiceParams('pickup', 0.9, 40, 0, 0, 0.8);
  ok('brake render: hard-stop render bounded by plan gain',
    near(hard.gain, 0.0011323529411764706)
    && brakeRenderGain(hard.gain, hard.abs) <= 1.4 * hard.gain
    && brakeRenderGain(hard.gain, hard.abs) < 0.002,
    `render ${brakeRenderGain(hard.gain, hard.abs).toFixed(6)}`);
  // Sweep invariant + NaN safety.
  let bounded = true;
  for (const kind of ['pickup', 'tractor', 'cycle', 'scooter',
      'auto', 'truck'] as const)
    for (let pedal = 0; pedal <= 1.001; pedal += 0.1)
      for (let kmh = 0; kmh <= 90; kmh += 5)
        for (const a of [0, 0.5, 1]) {
          const bv = brakeVoiceParams(kind, pedal, kmh, 0, 0, a);
          const r = brakeRenderGain(bv.gain, bv.abs);
          if (!(r >= 0 && r <= 1.4 * bv.gain + 1e-12)
              || (bv.gain === 0 && r !== 0)) bounded = false;
        }
  ok('brake render: sweep 0<=render<=1.4*gain, silent at gain 0',
    bounded && brakeRenderGain(NaN, 1) === 0
    && near(brakeRenderGain(0.02, NaN), 0.02)
    && brakeRenderGain(-1, 1) === 0);
}

// --- Drive46 w10 horn-back peak budget (unheard arithmetic) ---
{
  // Single answer unchanged: close 0.10/tone (peak 0.20), 28 m half.
  ok('hornback: single close/far vol unchanged',
    near(hornBackVol(6), 0.10) && near(hornBackVol(14), 0.10)
    && near(hornBackVol(28), 0.05));
  // Four close overlapping answers (TRAFFIC_MAX=4, was peak 0.80):
  // sequential budget fill must keep summed peak at the 0.20 cap.
  let used = 0; const vols: number[] = [];
  for (let i = 0; i < 4; i++) {
    const v = hornBackVol(6, used); vols.push(v); used += 2 * v;
  }
  ok('hornback: 4 overlapping close answers capped at one peak',
    near(used, HORN_BACK_PEAK_CAP) && near(vols[0], 0.10)
    && vols.slice(1).every(v => v === 0), `peak ${used.toFixed(3)}`);
  // Partial overlap: a far answer (peak 0.10) leaves half budget.
  ok('hornback: partial overlap scales into remaining budget',
    near(hornBackVol(6, 0.10), 0.05)
    && near(hornBackVol(28, 0.15), 0.025)
    && hornBackVol(6, HORN_BACK_PEAK_CAP) === 0
    && hornBackVol(6, 0.80) === 0);
  ok('hornback: NaN/negative dist silent, NaN overlap ignored',
    hornBackVol(NaN) === 0 && hornBackVol(-3) === 0
    && hornBackVol(Infinity) === 0
    && near(hornBackVol(6, NaN), 0.10));
}

// --- Drive44 w11 foley: shift clunk / suspension / parcel / splash ---
{
  ok('clunk: cycle CVT-scooter null silent, geared speak',
    shiftClunkPlan('cycle', false, 1) === null
    && shiftClunkPlan('scooter', true, 1) === null
    && shiftClunkPlan(null, false, 1) === null
    && shiftClunkPlan('pickup', false, 0.5)!.gain > 0);
  const tr = shiftClunkPlan('tractor', false, 0.5)!,
    pk = shiftClunkPlan('pickup', false, 0.5)!,
    kick = shiftClunkPlan('pickup', true, 0.5)!;
  ok('clunk: tractor heavier/lower/longer than pickup',
    tr.gain > pk.gain && tr.thudHz < pk.thudHz
    && tr.clickHz < pk.clickHz && tr.decay > pk.decay);
  ok('clunk: kickdown brighter+loud, load firms, NaN safe',
    kick.gain > pk.gain && kick.clickHz > pk.clickHz
    && shiftClunkPlan('auto', false, 1)!.gain
      > shiftClunkPlan('auto', false, 0)!.gain
    && isFinite(shiftClunkPlan('truck', false, NaN)!.gain));
  // Suspension anchors (suspension.ts B32): flat/washboard-crawl
  // under onset silent, breaker @30 creaks, step face bottoms.
  ok('creak: flat + sub-onset silent, breaker speaks, step bottoms',
    suspCreakPlan('pickup', 0) === null
    && suspCreakPlan('pickup', SUSP_CREAK_ONSET - 0.01) === null
    && suspCreakPlan('pickup', 1.56)!.gain > 0.04
    && !suspCreakPlan('pickup', 1.56)!.bottom
    && suspCreakPlan('pickup', 5.38)!.bottom);
  ok('creak: cycle fork lighter+higher, tractor heavier+lower',
    suspCreakPlan('cycle', 1.2)!.gain < suspCreakPlan('pickup', 1.2)!.gain
    && suspCreakPlan('cycle', 1.2)!.hz > suspCreakPlan('pickup', 1.2)!.hz
    && suspCreakPlan('tractor', 1.2)!.hz
      < suspCreakPlan('pickup', 1.2)!.hz
    && suspCreakPlan(null, 2) === null
    && suspCreakPlan('pickup', NaN) === null);
  // Trigger: one fire per breaker (hitVel over onset ~10 frames),
  // refractory blocks washboard, rear axle 0.34s later re-fires.
  let fires = 0, prev = 0, lastAt = -9;
  for (let i = 0; i < 30; i++) { // 0.5s: breaker hitVel hump x2 axles
    const hv = i < 10 ? 1.5 : i < 20 ? 0.2 : 1.4;
    if (suspTrigger(prev, hv, i / 60 - lastAt)) { fires++; lastAt = i / 60; }
    prev = hv;
  }
  ok('creak trigger: front+rear axle = 2 fires, no machine-gun',
    fires === 2, `fires ${fires}`);
  ok('creak trigger: refractory + NaN gates',
    !suspTrigger(0.2, 1.5, 0.1) && suspTrigger(0.2, 1.5, 0.34)
    && !suspTrigger(NaN, 1.5, 9) && !suspTrigger(0.2, NaN, 9)
    && !suspTrigger(1.5, 1.6, 9)); // already over: no re-fire
  ok('landing: crest skim silent, air+hit thumps, mass order',
    landingPlan('pickup', 0.1, 2) === null
    && landingPlan('pickup', 0.4, 1)!.gain > 0.1
    && landingPlan('tractor', 0.4, 1)!.gain
      > landingPlan('pickup', 0.4, 1)!.gain
    && landingPlan('cycle', 0.4, 1)!.gain
      < landingPlan('pickup', 0.4, 1)!.gain
    && landingPlan(null, 0.5, 2) === null
    && landingPlan('pickup', NaN, NaN) === null);
  const grasp = parcelThudPlan('', 'grasp'),
    set = parcelThudPlan('', 'release'),
    heavy = parcelThudPlan('heavy', 'release'),
    fragile = parcelThudPlan('fragile', 'release');
  ok('parcel: set-down thuds over grasp scuff, kind shapes it',
    set.gain > grasp.gain && set.decay > grasp.decay
    && heavy.gain > set.gain && heavy.thudHz < set.thudHz
    && fragile.gain < set.gain && fragile.rattle && !set.rattle
    && !parcelThudPlan('heavy', 'grasp').rattle);
  ok('splash: dry->wet at speed fires, gain/pitch ride entry',
    splashEntryPlan(0, 0.6, 30)!.gain > splashEntryPlan(0, 0.4, 12)!.gain
    && splashEntryPlan(0, 0.9, 40)!.hz > splashEntryPlan(0, 0.4, 12)!.hz);
  ok('splash: bogged spin / wading / already-wet / NaN silent',
    splashEntryPlan(0, 0.9, 3) === null // wheelspin spray, no entry
    && splashEntryPlan(0, 0.25, 30) === null // shallow ford creep
    && splashEntryPlan(0.5, 0.95, 40) === null // already in: no re-fire
    && splashEntryPlan(NaN, 0.9, 40) === null
    && splashEntryPlan(0, NaN, 40) === null);
}

// --- Drive57 w08 engine render mix: stack peak = planned peak ---
{
  const kinds = ['pickup', 'cycle', 'tractor', 'scooter', 'auto',
    'truck'] as const;
  // Raw profile ratios (subGain, harm) the mix must preserve.
  const raw: Record<string, [number, number, number]> = {
    pickup: [.35, .45, .22], cycle: [0, 0, 0], tractor: [.35, .7, .45],
    scooter: [.18, .25, .4], auto: [.3, .55, .35], truck: [.35, .65, .4] };
  ok('engine mix: partials sum 1, ratios preserved, every gaadi',
    kinds.every(k => { const m = engineRenderMix(k);
      return near(m.fund + m.sub + m.harm[0] + m.harm[1], 1)
        && near(m.sub / m.fund, raw[k][0])
        && near(m.harm[0] / m.fund, raw[k][1])
        && near(m.harm[1] / m.fund, raw[k][2]); }),
    kinds.map(k => `${k}:${engineRenderMix(k).stack.toFixed(2)}`).join(' '));
  const tr = engineRenderMix('tractor'), pk = engineRenderMix('pickup');
  ok('engine mix: tractor anchors (stack 2.50, peak .65 was 1.625)',
    near(tr.stack, 2.5) && near(tr.fund, .4) && near(tr.sub, .14)
    && near(tr.harm[0], .28) && near(tr.harm[1], .18)
    && near(tr.peak, .65) && near(tr.stack * tr.peak, 1.625));
  ok('engine mix: pickup anchors (stack 2.02, peak .50 was 1.01)',
    near(pk.stack, 2.02) && near(pk.peak, .5)
    && near(pk.stack * pk.peak, 1.01)
    && near(engineRenderMix('truck').stack
      * engineRenderMix('truck').peak, 1.44)
    && near(engineRenderMix('auto').stack
      * engineRenderMix('auto').peak, 1.012)
    && near(engineRenderMix('scooter').peak, .34));
  // Full-load stack peak behind MASTER_GAIN .18 now sits under
  // the -18 dB compressor threshold for every vehicle (old:
  // tractor -10.7, truck -11.7, pickup/auto -14.8 dBFS, limiter
  // held in gain reduction by the engine alone).
  const thresh = Math.pow(10, -18 / 20);
  ok('engine mix: full-load peak under limiter threshold, all gaadi',
    kinds.every(k => engineRenderMix(k).peak * .18 < thresh)
    && tr.stack * tr.peak * .18 > thresh * 2,
    `tractor ${(20 * Math.log10(tr.peak * .18)).toFixed(1)}dBFS `
    + `was ${(20 * Math.log10(tr.stack * tr.peak * .18)).toFixed(1)}`);
  // Crispness consequence: full-slip tarmac screech (noise+tone
  // bound .48x1.38=.662) was buried under pickup engine peak
  // 1.01 (ratio .66); now it cuts over the .50 engine peak.
  const screech = skidVoiceParams(1, 1).gain * 1.38;
  ok('engine mix: screech now cuts over engine (ratio .66 -> 1.32)',
    screech / (pk.stack * pk.peak) < .7 && screech / pk.peak > 1.3,
    `screech ${screech.toFixed(3)} engine ${pk.peak}`);
  ok('engine mix: peak order + cycle silent + null safe',
    tr.peak > engineRenderMix('truck').peak
    && engineRenderMix('truck').peak > pk.peak
    && pk.peak > engineRenderMix('auto').peak
    && engineRenderMix('auto').peak > engineRenderMix('scooter').peak
    && engineRenderMix('cycle').peak === 0
    && engineRenderMix('cycle').fund === 1
    && engineRenderMix(null).peak === 0
    && engineRenderMix(null).fund === 0);
}

// Drive63 lane08: wind/tyre gains saturated at 160kmh with
// shrinking steps (wind +.050/+.020, tyre +.023/+.011 per 40kmh
// across 100/140/180). Village (<90) bit-identical, highway tail
// keeps each 40kmh step audible, soft-capped.
{
  const kmh = [60, 100, 140, 180];
  const wind = kmh.map(k => windLevelAt(k));
  const tyre = kmh.map(tyreLevelAt);
  const steps = (a: number[]) => a.slice(1).map((v, i) => v - a[i]);
  ok('Drive63 wind steps >=.04 per 40kmh to 180',
    steps(wind).every(d => d >= .04), wind.map(v => v.toFixed(3)).join('/'));
  ok('Drive63 tyre steps >=.03 per 40kmh to 180',
    steps(tyre).every(d => d >= .03), tyre.map(v => v.toFixed(3)).join('/'));
  ok('Drive63 village audio bit-identical @60kmh + cycle x1.3',
    Math.abs(wind[0] - .0690) < .0005 // Drive72 lane09 wind shoulder @60 (was .0607) && Math.abs(tyre[0] - .0544) < .0005
    && near(windLevelAt(60, true), wind[0] * 1.3));
  ok('Drive63 audio tails capped + NaN-safe',
    windLevelAt(400) <= .32 // Drive72 lane09 shoulder raises cap .27->.31 && tyreLevelAt(400) <= .185
    && windLevelAt(NaN) === 0 && tyreLevelAt(-5) === 0);
}
// --- Drive68 lane13 indoor/dialogue ambience ---
{
  ok('lane13 ambience: indoor muffles to .35, dialogue ducks',
    near(ambienceExposure(null, 0, 0, 1), .35)
    && near(ambienceExposure(null, 0, 0, 0, .45), .45)
    && ambienceExposure('pickup', 0, 0, 1)
      < ambienceExposure('pickup', 0, 0) * .4
    && near(ambienceExposure(null, 0, 0), 1));
  ok('lane13 ambience: indoor/duck NaN-safe, outdoor anchors kept',
    near(ambienceExposure(null, 0, 0, NaN, NaN), 1)
    && near(ambienceExposure('tractor', 0, 0), .75));
}

// --- Drive70 lane15 impact material state->sound mapping ---
{
  const m = impactPlan('metal', 0.8), b = impactPlan('body', 0.8),
    w = impactPlan('masonry', 0.8), wd = impactPlan('wood', 0.8);
  ok('lane15 metal = legacy crash numbers exact',
    near(m.thudHz, 150) && near(m.thudGain, 0.69)
    && near(m.crunchHz, 2180) && near(m.crunchGain, 0.52)
    && near(m.ringGain, 0.028) && near(m.duck, 0.83));
  ok('lane15 body/masonry/wood never ring like sheet metal',
    b.ringGain === 0 && w.ringGain === 0 && wd.ringGain === 0
    && impactPlan('body', 1).ringGain === 0);
  ok('lane15 material identity: body softest/dullest, wood hollow knock, masonry deep',
    b.crunchGain < wd.crunchGain && wd.crunchGain < w.crunchGain
    && b.crunchHz < w.crunchHz && wd.thudHz > m.thudHz
    && w.thudEndHz < m.thudEndHz && b.thudHz < m.thudHz);
  ok('lane15 impact monotonic in strength, NaN/over-range safe',
    impactPlan('body', 0.2).thudGain < b.thudGain
    && near(impactPlan('metal', NaN).thudGain, 0.0875) // Drive91 tap curve pin (was 0.25 floor)
    && near(impactPlan('metal', 5).thudGain, 0.8)
    && impactPlan('metal', 0.3).ringGain === 0);
  ok('lane15 scrape timbre: masonry grit below metal band, legacy metal exact',
    scrapeFilterHz('masonry', 1) < scrapeFilterHz('metal', 1)
    && scrapeFilterHz('metal', 0) === 1500
    && scrapeFilterHz('metal', 1) === 2900
    && scrapeFilterHz('wood', NaN) === 1000);
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
