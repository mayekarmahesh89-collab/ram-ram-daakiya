# Drive78 lane12 — tyre/engine sound (PLAN, written before edits)

Base: f62b966 (drive75/repo, read-only). Work only in this lane dir.
Ratin: tyre-scratch sound not great; exhaust identifiable per vehicle;
drift screech realistic. Gate0 UNPASSED. Headless != sound: only the
parameter math is verifiable here; timbre verdict is Ratin's ear in
real Chrome. Opus NOT run. No panel/GitHub/purchases/label change.

## Audit targets
1. rebuild/src/ui/tyreScratch.ts — tyreScratchParams (slip angle/long
   slip/load/surface/speed/beta/kind -> gain/hz/q/scratch/tone/squelch/
   flutter), aggregateTyreScratch, scratchRenderMix (plan->render gains).
2. rebuild/src/ui/exhaustProfiles.ts — EXHAUST_PROFILES +
   exhaustVoicePlan (rpmFrac/load/overrun/gear/accel -> fundamental,
   putter/lope depth+rate, filter, exhaust/intake/turbo, peakBound).
3. rebuild/src/ui/audio.ts — player renderer consuming both plans
   (fundamental law, putter AM base=1-depth-lope, engineRenderMix,
   wind/tyre speed curves) + trafficAudio.ts shared-plan consumer.
4. rebuild/src/ui/soundscape.ts — placed ambience levels vs engine
   (masking check only; not Ratin's complaint, fix only if it buries
   screech/exhaust).
5. main.ts screech wiring (per-tyre inputs, kind, beta, lockSlip).

## Measurement (before any fix)
- Tyre: sweep slip angle 0..40deg x speed 5/15/30/60/120kmh (drift),
  long-slip x brake (lock), burnout 0..1, per kind + surface:
  gain, hz, q, scratch:tone split, flutter. Look for: dead zones,
  cliffs/steps, saturation (same pitch/gain across very different
  slip), non-monotonic pitch where physics says monotonic, gain cap
  biting unevenly per kind, render-mix ratios vs plan ratios.
- Exhaust: sweep rpmFrac 0..1 x load 0/.5/1 per kind: fundamental vs
  putterHz (must match: AM at firing rate), putter+lope depth sum
  (AM base 1-depth-lope must stay >=0 or gain phase-inverts),
  filterHz, engineLevel, peakBound. Look for floors/clamps desyncing
  fundamental from putter, depth>1, identical curves across kinds.
- Renderer: verify audio.ts/trafficAudio.ts actually render the plan
  values (no second hand law drifting from the plan).

## Fix rule
Fix the single worst measured mapping defect (largest audible
consequence: wrong pitch identity / phase-inverting AM / dead or
cliffed screech), minimal diff, preserving anchors that tests pin
unless the anchor itself is the defect (then update test + say why).
No loudness arms race: peak caps (0.60 scratch, profile peakBound)
must not grow.

## Tests
- New drive78 test file pinning the fixed math (curve properties,
  not just point values: monotonicity, sync, bounds across sweeps).
- Targeted: tyreScratch, drive72TyreScratch, exhaustProfiles, audio,
  soundscape, drive71SpeedAudio, trafficAudio tests + tsc --noEmit.
- Scratch commit in lane clone, PATCH.diff vs f62b966, REPORT.md
  worst-first with measured tables. Sound itself unverifiable
  headless — stated plainly.
