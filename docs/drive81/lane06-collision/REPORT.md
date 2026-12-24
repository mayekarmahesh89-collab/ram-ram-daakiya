# Drive81 lane06 — rocks/cones/porch collisions: REPORT

Base: integrator tree HEAD at spawn **48ee6eaa9c3a** (moved past STATE's
b83eec8; bus/ptruck/thar/rpickup now in fleet — probed too). Own scratch
only `drive81/lane06-collision/{repo,probe.ts,probe.txt,probe-after.txt,
PATCH.diff,REPORT.md}`. Integrator tree untouched, no panel/GitHub/label.
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
Suspension tuning NOT duplicated (lane 2b040708 / 79/R owns it; 78/06
envelope read, per-tyre lift not re-tuned here).

## Worst first

1. **DEFECT FIXED — stone scrub inverted at climbM.** Bump band
   (climbM..stoneBumpM) lacked the climb band's `.5h` base term, so
   scrub FELL 62–94% crossing climbM: sedan stone h.179 scrub .116 →
   h.181 scrub .006; scooter .203→.017; cycle .327→.024; bike
   .220→.016; auto .286→.107. A bigger stone cost less than a smaller
   one, near-ghost at bump-band entry — graded feel Ratin asked for
   was backwards exactly where light gaadi meet mid stones.
   Fix (`obstacle.ts`, PATCH.diff): add `.5h`, excess coeff 5→3.5 so
   scrub at stoneBumpM stays ~old values and props70 cycle-coast pin
   passes unrebased. After: ratios 1.05–1.08, monotonic in h (pinned).
2. **Design question, NOT patched — big-tyre fleet mounts porch
   nose-first + chabutra/plinth.** bus/ptruck (R.50) caps F.340/R.360,
   thar (R.44) F.299/R.360: veranda .286 mounts either way, chabutra
   .32 + plinth .34 mount for bus/ptruck/thar-rear. LaneK comment
   "chabutra/plinth tractor-only" is now stale. Physically defensible
   (.286 = .57R for bus; wall behind still blocks body, peepal .39
   blocks everyone) but scrub is cheap (bus rear veranda .43 raw vs
   pickup 1.85 — mass discount). Ratin/integrator call: keep .82R/.68R
   law as-is, or price heavy porch mounts up. No law fudge made here.
3. **Known limits unchanged:** stones/baad/signs are baked dressing —
   response + per-tyre lift only, stone does not kick aside, fence
   does not splinter visually. Sedan/lorry/auto/scooter/bike/cycle
   still kerb-block on .286 veranda (tyre-radius law; earth ramp is
   the honest route if Ratin wants them up).

## Combined probe (probe.txt before / probe-after.txt after)

dv model: scrubRaw·L/(v+2), L = leading-circle r (main FOOTPRINT) +
stone r, closing-only gate as in main.ts onScrub.

- **Rock field** 12 small stones h=[.08,.14,.21,.11]×3, coast:
  no vehicle walls at any speed. Retained @3/8/14 m/s — tractor
  93.9/98.9/99.6%, pickup 93.2/98.7/99.6, sedan 88.0/97.8/99.2
  (after fix), auto ~89.8/98.1/99.3, scooter 72.2/~95/98.3,
  cycle 71.1/94.9/98.2, bike 79.5/96.3/98.7, bus 96.3/99.3/99.8.
  Light gaadi pay real dv at crawl, throttle wins (speed-aware).
- **Tractor acid:** 20 mixed stones incl 10 large (.26/.33) @8 m/s →
  7.42 m/s retained 92.7%, never stops. Large boulder .33: tractor/
  truck/pickup/lorry/bus/ptruck/thar/rpickup climb (dv .017–.060 @8),
  auto/scooter/cycle/sedan/bike block (visible boulders, by design);
  auto bumps .26 low end.
- **Cone @8 m/s, all 13 vehicles:** cone flies 6.61–6.81 m/s, tips
  1.00, slides 4.7–5.0 m in 3 s; vehicle dv ≤.015 (cycle) down to
  .001 (bus). Never a wall.
- **Porch veranda .286:** rear MOUNT tractor/truck(.295)/pickup(.298)/
  rpickup/bus/ptruck/thar; nose-first block pickup/truck/rpickup
  (reverse on, as Ratin described); light gaadi kerb. Coast entry to
  mount (depth model): tractor >.30, truck >.85, pickup >1.15,
  rpickup >1.25 m/s; crawl+throttle scrub@0.7 ≤.54 m/s² — feather
  throttle mounts, no pin. Peepal .39 blocks all.
- **Baad fence** (thin .12, span 1.05): mass≥900 push — bus scrub .61,
  truck .88, pickup/lorry 1.39, thar 1.48, rpickup 1.52, sedan 1.80;
  auto/scooter/cycle/bike block (gate gap). Mis-tags (thin .3, span
  1.6, untagged) all block.

## Patch + tests

PATCH.diff (3 files, apply-checked clean vs 48ee6ea in a throwaway
clone): `obstacle.ts` scrub continuity, new
`drive81Collision.test.ts` (~110 checks: field/cone/porch/baad/
monotonic, all 13 vehicles), package.json chain entry (integrator:
apply `--exclude=rebuild/package.json`, hand-merge chain, add
drive81Collision once).

PASS: drive81Collision, drive79Rocks, obstacle, rockBump,
drive72Porch, props67, props68, props70, props71, roadProps,
drive79Collision, collision-w05.
NOT RUN: full npm test, tsc (integrator chain). No pin rebased.

Ratin Chrome check: scooter/cycle over mid stones (graded thump, no
ghost, no wall), tractor rock field at speed, cone clip, reverse
pickup/rpickup onto veranda + nose-first stop, truck through baad,
bus nose at porch (item 2 verdict). Feel/FPS/sound unverified here.
