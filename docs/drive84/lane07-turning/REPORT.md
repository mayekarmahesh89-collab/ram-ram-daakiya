# Drive84 lane07 — turning B radiusFull: apply-check + pins
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
No panel/GitHub/label/pin edits. da179 + quarantined trees untouched.
Base aecf6a8; patch = drive83 lane07 PATCH-radiusFull-only.diff copied
here, 10,591B, sha256 1de06d8a57cd40ec04ce66696ddc51dd8c6d12051e1e7579d8e69a27f204e3e4.

## Worst first
1. B is NOT pin-clean: 10 assertion fails (whole/A: 9) across 4 of 8
   targeted files; base aecf6a8 all 8 PASS. 4 are intended-tightening
   re-pins, 6 are invariant/identity breaks needing an explicit accept
   or tune — integrator must not silently re-pin those 6.
2. B-only gali cliff: pickup full-lock R step 12->13kmh x1.277
   (pin <=1.20; base x1.182, beta 10.0->12.5; B beta 8.8->13.1,
   R4.76->6.07). B worsens a pre-existing near-cliff past threshold;
   whole/A avoids it via steerDeg cut. Probe: probe-cliff.txt vs
   probe-cliff-base.txt (own re-run on applied B file, reproduced
   drive83 B table exactly: pickup R40 16.95, sedan 14.65 — SUCCESSOR
   "14.95" is a typo — thar 18.07, bus 26.02, bike 16.49 unchanged).
3. Full suite NOT run (load 5-8, parallel lanes); trace/margin/bus
   pins outside the 8 targeted files may also move. ONE full npm at
   integration is the arbiter.

## Apply-check (apply-check.txt) — CLEAN everywhere needed
vehicles.ts extracted read-only (git show, no clone/checkout) at
aecf6a8 / 6a14a98 / e85e8da: byte-identical 382,920B all three
(sha256 d9320bfc...), so upstream spawnGuard + tap-pedal anchors do
not collide. git apply --check B patch rc=0 on all three; applied
on aecf6a8 rc=0, resulting vehicles.ts sha256 c74ad5a3...
11 radiusFull changes, steerDeg untouched: pickup31->22 tractor20->16
scooter25->18 auto29->24 truck28->21 sedan26->17 lorry27->20
bus32->30 ptruck30->28 thar36->26 rpickup31->20; cycle25/bike30 kept.
Caution: drive83 lane07 scratch was left in WHOLE/A state (steerDeg
cut) — do not read it as B; B canonical = this patch on base.
R40 base->B (drive83 probe, spot-reproduced): pickup21.85->16.95
sedan18.56->14.65 thar23.72->18.07 bus27.34->26.02 ptruck24.43->23.18
rpickup21.33->15.52 lorry20.87->17.79 truck22.10->18.49 auto22.33->20.42
scooter18.90->17.80 bike16.49->16.49. R5 ~unchanged (U-turns kept):
pickup3.35->3.33 sedan3.03->3.00 bus8.77->8.76.

## Pin fails under B (drive83 tests-radiusFull-only.txt, base green)
Intended re-pins (accept = update spot to measured, same tolerance):
- steering-lock: scooter tarmac R@40 18.9+-.3 -> 17.8
- steering-power: coast truck60/pickup60 39.9/32.8+-.6 -> 39.4/31.4
- steering-loose: lorry patri50 band 48-54 -> R47.5 (floor 47; band
  shared by 5 vehicles) ; pucca truck50 32.7+-.4 -> 30.4 (bike 27.1 ok)
Invariant/identity breaks (explicit accept-or-tune, NOT spot re-pin):
- curvePhysics pickup 8-30 cliff x1.277>1.20 @12->13kmh (B-only)
- curvePhysics scooter held@16 beta7.2 vs 6.6+-.5, R3.6 ok (B-only;
  whole passes — steerDeg cut compensates)
- steering-power sedan@60 FWD push x1.023 <1.03 identity (R31.8 in
  band; whole same) — accept x>=1.02 or tune
- curvePhysics auto@30 inside-water R20.8 > outside18.6x1.1=20.46
  (+1.7%; whole +0.05%) — inside-loss now widest, invariant break
- curvePhysics pickup@55 inside-water sweep R38->46 with lock
  (pin full<=.5lock x1.08; beta clean; whole same)
- steering-loose pickup field60 yaw overshoot 8.9% >8.5 (tar/grass
  and 70-90 pass; whole same)
Green under B: drive78Steering, drive78BikeTurnIn, drive72Porch,
drive78PorchEnvelope (all rc=0, same as base/whole).

## Recommendation for integrator/Ratin word
Apply B only with the 4 re-pins + signed accepts for the 6 invariant
breaks above (cliff + scooter beta are the B-specific cost vs whole;
whole's cost is parking R5 pickup3.35->4.75/scooter1.62->1.98 3-point
U-turns). If cliff accept is refused, options are whole/A or a
pickup radiusFull between 22 and 31 re-probed — not done here, no
silent tune. Extracted check trees deleted after verification;
re-extract vehicles.ts per PLAN to re-run probe-cliff.ts.
