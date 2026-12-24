# Drive82 lane11 — collision design calls: REPORT

Base: `48ee6ea` + Drive81 lane06 PATCH, own scratch only
(`drive82/lane11-collision/{PLAN.md,probe.ts,probe-before.txt,
probe-after.txt,PATCH.diff,CHROME-CHECK.md,REPORT.md,repo}`).
PATCH stacks ON lane06 (apply-checked clean + test PASS in throwaway
clone at that base). No panel/GitHub/label. Gate0 UNPASSED until Ratin
drives real Chrome; headless = pricing, not feel/FPS/sound.

## Worst first

1. **Design call made + priced — heavy porch mount was ghost-cheap,
   now mass-neutral.** Platform scrub `3*(h/R)^2*sqrt(2100/mass)` let
   an 11 t bus mount the .286 veranda nose-first at raw .43 vs pickup
   1.85. Wrong physics for a step: lift work and KE both scale with
   mass, mass cancels in dv; sqrt-mass discount belongs to impulse
   laws (baad/breakaway/stones — untouched). Patch: `min(2.2,
   3*(h/R)^2)`, anchored pickup-identical. Veranda raw before→after:
   bus .43→.98, ptruck .50→1.00, truck rear 1.20→1.89, tractor rear
   .32→.36 / front .74→.82, thar 1.35→1.27, rpickup 2.07→1.89,
   pickup 1.85 unchanged. Chabutra/plinth graded likewise (bus
   1.23/1.39). Coast-entry bus >.40→>.70 m/s, crawl scrub@0.7
   .11→.25 m/s²; feather throttle still mounts every mounter, coast
   3 m/s exits ≥1.94 — priced, never pinned, nothing new walls.
2. **Mount law KEPT, Ratin call remains if he hates it.** Bus/ptruck/
   thar still mount veranda nose-first, chabutra/plinth per table
   below — big tyres (h=.57R bus), wall behind still blocks body,
   peepal .39 blocks everyone. Rejected options priced in probe §7:
   B keep-cheap (ghost), C cap-surcharge (double-counts h/R, breaks
   drive72 tractor-front pin →1.37, caps pickup/truck 2.2), D block
   nose-first (non-driven .68→.55: bus F cap .275, ptruck .272, thar
   .242 block; tractor F .300 mounts) — one-line lever, NOT patched,
   physically false for R .50 and Ratin's complaint was houses-as-
   walls. CHROME-CHECK item 1 is his A-vs-D verdict.
3. **Stale comment corrected:** "chabutra/plinth tractor-only" false
   since bus/ptruck/thar joined. True table pinned in test: veranda
   F tractor/bus/ptruck/thar, R +truck/pickup/rpickup; chabutra F
   tractor/bus/ptruck, R +thar; plinth F tractor/bus, R +ptruck/thar;
   peepal nobody. Light gaadi (auto/scooter/cycle/sedan/lorry/bike)
   kerb-block veranda both axles — unchanged, earth ramp is the
   honest route if Ratin wants them up.
4. **Side-effect, named:** small step .21 repriced by geometry —
   truck .65→1.02, bus .23→.53, auto rear 2.20→1.81, rpickup
   1.12→1.02. No pin touched; Chrome-check item 6 covers feel.
5. **Known limits unchanged:** stones/baad/signs baked dressing —
   response + per-tyre lift only, no kick-aside/splinter visual.

## Probe (probe-before.txt → probe-after.txt, all 13 classes)

Diff is ONLY §5 porch + §6 small-step scrub; rocks/cone/baad sections
byte-identical. Retained lane06 invariants: rock field coast retained
@3/8/14 — cycle 71.1/94.9/98.2%, scooter 72.2/95.1/98.3, sedan
88.0/97.8/99.2, bus 96.3/99.3/99.8, tractor 93.9/98.9/99.6, never
walls; tractor acid 20 mixed incl 10 large @8 → 7.42 (92.7%);
boulder .33 heavy climb / light block; cone @8 flies 6.61–6.81,
tips 1.00, slides 4.7–5.0 m, vehicle dv ≤.015; baad mass≥900 push
(bus .61 … sedan 1.80), light block, mis-tags block.

## Patch + tests

PATCH.diff (2 files, no package.json — integrator hand-adds
`drive82Collision` to chain once): `obstacle.ts` mass-neutral platform
scrub + truth-table comments, new `drive82Collision.test.ts` (pricing
pins, mount table 13×4×2, feather/coast, rocks/cone/baad regression).
PASS: drive82Collision, drive81Collision, drive72Porch,
drive79Collision, drive78PorchEnvelope, obstacle, rockBump,
drive79Rocks, props70, collision-w05. No pin rebased.
NOT RUN: full npm test, tsc (integrator chain).

Chrome-check pack: CHROME-CHECK.md — bus nose-porch verdict first,
then graded heavy mounts, reverse-on porch, rocks, cone/baad, .21 step.
