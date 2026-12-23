# Drive72 lane06-audio — PLAN (written before patching)

Base: integrator repo HEAD `4c17247` (Drive70). Drive71 lane09
speed-audio patch is UNINTEGRATED (verified: no `kind`/`SCRATCH_VOICE`
in tree at HEAD) — this lane must compose with it, not duplicate or
clobber it. Scratch only: no integrator/panel/GitHub edits.
Ratin's verdict driving this lane: "scratching tyre sound not great"
(exhaust per-vehicle was the earlier ask; lane09 covers per-gaadi
screech identity + limiter pop, still awaiting integration).

## What exists (read at HEAD)

`src/ui/tyreScratch.ts` (Drive61 wC + lane13/14/17 + Drive69 slip
tail): pure plan `tyreScratchParams(slipAngle, longSlip, load,
surface, speed, burnout/brake/handbrake/throttle/abs/lockSlip/beta/
gear)` -> {mode weights drift/burnout/brakeLock, intensity, gain
<=0.60, hz, q, scratch/tone/squelch split, ceiling, flutter,
attack/release/pitch taus}; `aggregateTyreScratch` collapses 4 tyres
to ONE dominant plan + RSS level + pan; `TyreScratchVoice` renders:
4 s pinkish noise (one-pole lp 0.32, peak-normalised) -> one bandpass
(hz, q) at scratchGain; second noise feed -> lowpass squelch; two
triangle oscs at hz / hz*2.02 at toneGain with sine flutter AM;
ceiling lowpass -> tanh shaper -> pan -> bus. main.ts feeds per-tyre
alpha/beta/long/load/surface/speed each frame, ducks x(1-.5*bite).

## Hypotheses for "not great" (to MEASURE, not assert)

H1. Planned split != rendered split. toneGain is oscillator PEAK;
    scratchGain multiplies bandpassed pinkish noise whose RMS in a
    Q~2-6 band is far below 1. If rendered tone RMS >> scratch RMS,
    the ear hears a pure triangle whistle with hiss under it —
    synthy, not rubber. Measure offline: replicate renderer DSP in
    numpy at representative plans, report per-band RMS/peak/crest.
H2. One coherent pitch: bandpass centre == tone fundamental exactly,
    flutter is a regular sine, wander is two slow sines. Real
    stick-slip is irregular: pitch/AM jitter, multiple inharmonic
    resonances, noise-dominant. Regular AM + pure tone = tremolo
    whistle / alarm.
H3. No broadband "scratch" layer separate from the howl band: the
    gritty 2-6 kHz tread scrub that makes it read as *scratching*
    (Ratin's word) has no dedicated voice; ceiling 6.5 kHz + pinkish
    source starve it. Dirt/mud likewise: one band + squelch only,
    no gravel grains / churn transients.
H4. Aggregation to one voice: 2-4 sliding tyres = one oscillator;
    no per-tyre detune/beating, pan is a single centroid.
H5. Plan-level: check gain/hz/q/flutter vs slip/load/surface/speed
    grid for saturation/cliffs (intensity saturates slipMs>6 except
    pitch tail; loadGain floor 0.3 at load->0.02; dirt/mud ratios).

## Fix direction (smallest change that attacks H1-H3, keeps plan API)

Keep `tyreScratchParams` anchors/caps/tests intact where possible
(lane09 multiplies hz/q/gain/tone/flutter — must still compose).
Change the RENDERER + add plan fields only if needed:
- Rebalance rendered RMS: calibrate noise band gain so scratch RMS
  actually carries its planned share; demote tone to a minority
  resonance (or replace triangle pair with detuned, jittered,
  lower-level partials).
- Add a broadband scratch/grain layer (higher band, surface-scaled)
  so tarmac reads scratch+howl, dirt reads gravel, mud stays
  tone-free squelch.
- Irregularise: noise-driven (random-walk) wander/AM instead of pure
  sine flutter/wander, bounded so plan flutterHz/depth still mean
  something testable.
- Any new plan fields default-safe; aggregate + main wiring touched
  only if unavoidable (prefer zero main.ts change = zero lane09
  conflict; lane09 touches main kind/revKmh lines + tyreScratch
  voice table — avoid those exact hunks).

## Proof (honest limits)

- New `drive72TyreScratch.test.ts`: plan invariants preserved,
  rendered-split calibration constants, surface/mode distinctions,
  cap/split/NaN grid, renderer node wiring via mock ctx, lane09
  composition note (kind absent at HEAD = legacy; if lane09 lands
  first, factors multiply through unchanged — verify by applying
  lane09 tyreScratch hunk in scratch and re-running).
- Offline WAV renders (numpy replica of old vs new renderer, same
  plans): drift tarmac/dirt/mud, burnout, brake-lock descent,
  load/speed sweep. Spectrogram + level table (peak/RMS/crest,
  band energies). These are EAR-CHECK samples for Ratin/integrator,
  NOT proof of Chrome timbre: label "timbre unheard in Chrome".
- Existing tyreScratch/audio/exhaust tests re-run in scratch;
  PATCH.diff apply-verified on pristine HEAD archive.
- No full npm test/build claim unless actually run.
