# Drive72 lane06-audio — REPORT

Base: HEAD `4c17247`. Scratch only; integrator/panel/GitHub
untouched. Patch: `PATCH.diff` (3 files, `a/rebuild/...`, apply
at repo root). Plan: `PLAN.md`, measurements: `ANALYSIS.md`,
ear-check WAVs + spectrogram + `LEVELS.md` in `samples/`.
**Gate0 UNPASSED. Opus 5.5 NOT run. Timbre UNHEARD in Chrome** —
offline replica levels/spectra only; Ratin ear check owed
(burnout loudness + grit level especially).

## Worst gap found (measured, not asserted)

Plan mapping vs slip/load/surface/speed is sound (see ANALYSIS).
Renderer inverted it: rendered tone RMS was **2.6× scratch in a
drift, 3.9× in brake-lock** though the plan split is
scratch-led — `toneGain` is oscillator peak, `scratchGain`
multiplies bandpassed noise at ~0.1 RMS. Spectrogram: pure
triangle harmonic lines to ~7 kHz = whistle, not rubber.
Plus regular sine flutter/wander (tremolo), one coherent pitch,
no broadband tread-scratch layer, dirt/mud rendered 3–5×
quieter than plan ratios, tanh shaper boosting small signals
×1.58 so levels never matched plan either way.

## Fix (renderer-only, `src/ui/tyreScratch.ts`)

New pure `scratchRenderMix(p)` calibration + voice rewiring;
plan math/anchors/caps/main/audio untouched:
- Howl band Q = plan q/2 (0.9–3), gain Q-compensated →
  howl RMS ≈0.30×scratchGain at any Q.
- New grit band 2.6×hz Q0.65, ceiling-scaled → RMS ≈0.17×
  scratchGain tarmac, ×0.49 dirt (gravel), ×0.23 mud (~none).
- Squelch ×2.2 (RMS ≈0.29×squelchGain); tone demoted ×0.62
  peak, detuned partials 1/1.007/2.02/3.01 → tone RMS
  ≈0.17×toneGain. Rendered tone/scratch: drift 2.61→0.27,
  lock 3.93→0.36, burnout 0.83→0.11. Mix RMS ~unchanged on
  tarmac drift (.070→.069), dirt/mud up to plan ratios.
- Sine flutter/wander → noise-driven irregular AM (tone/
  scratch/grit/squelch) + pitch jitter + slow noise wander;
  flutter >30 Hz compressed (burnout 51.6→37.6 Hz).
- Shaper near-unity at small signal. Loudest rendered peak
  (burnout) ≈0.58 pre-master, inside the 0.60 plan cap.

## Drive71 lane09 composition (verified both orders)

Lane09 (per-gaadi screech identity + limiter pop + reverse bar)
is unintegrated at HEAD and still needed — this lane does not
duplicate it; exhaust untouched. Applied lane09 on top of this
patch and vice-versa in scratch: **clean except
`rebuild/package.json`** (both append a test to the one-line
chain; integrator appends both). All lane09 + lane06 +
tyreScratch tests pass composed either order.

## Tests

New `src/ui/drive72TyreScratch.test.ts` (in package.json chain):
ALL PASS — plan anchors unchanged, howl-RMS calibration every
mode/surface, tone-minority ratios, surface RMS ratios, grit
scaling/ceiling, flutter compression, silence/NaN/grid,
lane09-factor composition, mock renderer wiring (2 feeds,
4 partials, no sine LFOs), main/audio wiring guards.
Existing in scratch exit 0: tyreScratch, audio, exhaustProfiles.
Full-project `tsc --noEmit` clean (integrator node_modules,
read-only). `PATCH.diff` apply-verified on pristine HEAD
archive + tests pass there. No full `npm test`/build run —
integrator should run both.

## Samples (ear-check, not proof)

`samples/` 12 WAVs old-vs-new (drift tarmac/dirt/mud, burnout,
brake-lock descent 60→8, slip/speed/load sweep), mono
pre-master, true relative levels, `LEVELS.md`,
`spectrogram-old-vs-new.png` (viewed: old harmonic lines vs
new broadband band). Replica scripts in `work/`.

## Risks / remaining

- Unheard: grit could read hissy or burnout too hot on real
  speakers; both are single constants in `scratchRenderMix`.
- Still one aggregated voice (no true per-tyre beating/pan);
  detune+jitter approximate it. Per-tyre voices = future lane.
- AM depth calibration assumes 48 kHz buffer spectrum
  (44.1 kHz shifts depth ~4%, inaudible as a ratio error).
