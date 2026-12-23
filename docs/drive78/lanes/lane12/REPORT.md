# Drive78 lane12 — tyre/engine sound (REPORT, worst-first)

Base f62b966, scratch commit 20bca44 in lane clone, PATCH.diff vs base.
Gate0 UNPASSED. **Sound itself is unverifiable headless** — only the
parameter math below is measured/tested; timbre verdict is Ratin's ear
in real Chrome. Opus NOT run. No panel/GitHub/purchases/label change.

## Worst findings (measured at base, then fixed)

### 1. Exhaust AM phase-inversion — tractor lug (identity + peak bound)
`putterDepth+lopeDepth` reached **1.100** (tractor, rpmFrac 0, load 1;
bike 0.978). Both renderers set AM base = `1-depth-lope`, so base went
**-0.100** and the gain swung to **-1.20× engineLevel**: phase-inverted
overshoot past the Drive57 peak bound, between-firing silence replaced
by an inverted thump exactly when the diesel lugs hardest (hill/mud
start). The existing peak test never sampled rf0/load1.
Fix (`exhaustProfiles.ts`): depths scale together (lope/putter ratio =
identity, preserved) to sum ≤ **0.92** (AM base ≥ 0.08, |AM| ≤ 1).
Only tractor/bike low-rpm full-load corner reaches the cap; tractor
idle/no-load depth 0.6375 bit-identical.

### 2. Village-speed screech triple speed-gated (tyre-scratch "not great")
Pickup tarmac alpha14/beta14 planned gain: **0.017 @5kmh, 0.057 @15,
0.173 @30** vs engineLevel ~0.45 on the same bus — a real village drift
whispered under the engine. Speed entered three times: driftRaw kmh
factor × slip-speed velFactor × gain^1.3. Brake-lock likewise:
**0.009 @5kmh, 0.050 @10, 0.272 @16** (5.4× cliff for 1.6× speed).
Fix (`tyreScratch.ts`): speed gates **once**, through slip-speed
velFactor (tapered 0.12→0.30 below 1 m/s slip so crawl scrub stays
faint, not plateaued); driftRaw drops its kmh factor; lock stop-fade
narrows ramp(3,16)→ramp(2.5,7) (silent ≤2.5kmh crawl preserved).
Result: drift 15kmh 0.057→**0.105** (2-tyre aggregate ~0.071→0.131),
lock @10kmh 0.050→**0.178**, lock @5 0.009→0.033. **Anchors preserved
bit-identical**: drift ≥25kmh (30kmh 0.173, 60kmh 0.329/1430Hz),
lock ≥16kmh, burnout sweep — drive71/72 pins hold unchanged.
U-turn geometry (alpha10/beta2 @8kmh) still 0.004 faint; normal
corner alpha4 silent.

### 3. Fundamental floor desync — auto/bike identity
`Math.max(12, rpm/60*firing)` floored auto idle fundamental
**7.92→12Hz (+51%)**, bike 10.83→12, while putter AM ran at the true
firing rate: harmonics 12/24/36Hz beating against 7.92Hz AM instead of
the auto's putt-putt. Traffic floored at 16Hz (stopped auto 9.74Hz
rendered 16Hz, +102%). Fix: true firing rate in plan
(`exhaustProfiles.ts`) and both renderers (`audio.ts`,
`trafficAudio.ts`); fundamental == putterHz every engine/rpm now.
Harmonics carry the audible pitch; identity is the sync.

## Audit notes (no change)
- Tyre per-kind/surface split at 60kmh/alpha14 is sane and distinct
  (tractor 801Hz/gain .276 tone-poor, cycle 2088Hz/.118, mud tone 0);
  render mix (Drive72 calibration) untouched.
- Drift pitch droops past alpha~18 (deep-slide scrub) and gain
  saturates 0.50 from alpha24 @60kmh — by design, left alone.
- Exhaust rpm→pitch otherwise monotonic per kind; filter/level/
  exhaust-band curves distinct per kind (existing pairwise test).
- Soundscape: placed peaks ≤0.11 pre-master, exposure-ducked at
  speed — cannot bury screech/exhaust; no change.
- main.ts wiring verified: per-tyre alpha/beta/load/surface/kind/
  lockSlip all fed; scratch + engine share the ducked bus.

## Tests (targeted, all pass)
- New `drive78TyreEngineAudio.test.ts` (in npm test chain): village
  drift/lock levels + monotonicity + anchor preservation, AM sum
  ≤0.92 over kind×rpm×load×overrun grid, fundamental==putterHz,
  traffic sync, renderer floor guards, peak budget grid.
- Existing: tyreScratch, drive72TyreScratch, exhaustProfiles, audio,
  soundscape, drive71SpeedAudio, trafficAudio, sim/exhaust — PASS.
- `tsc --noEmit` PASS; dead-code gate PASS (221 files).
- Full npm test NOT run (targeted per lane scope).

## Ear check owed (Ratin, real Chrome)
Village handbrake drift ~15-30kmh (screech present under engine?),
brake-lock descending howl to stop, auto idle putt-putt, tractor
full-load lug thump, bike idle. Headless numbers cannot prove these
sound right — only that the mapping defects above are gone.
