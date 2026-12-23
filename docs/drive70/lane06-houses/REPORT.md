# Drive70 lane06 — houses: enter EVERY house

Base: `efeb533` (scratch `work/` = `git archive efeb533 rebuild`; shared
repo/panel never edited). Drive68 lane01 houses patch is already integrated
at this base; Drive69 lane05-houses was incomplete (repo copy only, no
REPORT/PATCH — nothing to carry over). Gate0 UNPASSED; headless ≠ feel.
Opus 5.5 NOT run.

## Sweep (instance-by-instance, 14/14 dwellings)
Placed: 8 registry buildings (all `enterable:true`) + 6 far huts = **14**.
No other dwelling-like structure: kirana is an open stall (counter/shelves/
awning, walk-around ends), chaupal open platform, toka/akhara/khel/tubewell
open props.

For every instance (6 GLB houses, dakghar, haveli, 6 far huts), measured:
- **Door prompt from normal approach**: straight walk at door centre,
  prompt (`atDoor`) onset 1.20–1.45m out, all 14.
- **E step in / step out** from 1m out and from the inside landing: 14/14
  enter, 14/14 exit.
- **No teleport-through-wall**: E probes 1m out offset ±0.9/±1.3m sideways
  past the gap edge: refused, all 14 (56 probes).
- **Approach corridor**: props/fleet-seed/seats/ladders within 3.2m in
  front of each door: clear all 14 (nearest: seeded bike 2.62m from
  dakghar door centre, 2m west of the column — does not block; E order
  parcel>horse>house>seat>ladder>enter matches prompt order).
- **Interior collision/reachability**: existing collider gates (walls,
  furniture, shut/open leaf, car-width wedge) + BFS hero-r.35 path
  deep-east/deep-west → door landing in house and hut interiors: reachable.

## Worst failures found + fixed (by name)
1. **All 6 GLB houses — front approach still showed nothing.**
   Drive68's front hint covered only the porch column (lx −3.6..−0.8,
   lz<6.4). Measured: **6/25 of the frontage** at wall distance, **0/25
   at doorstep distance** — front centre, ladder side (lx=3.4), and the
   taught mission doorstep itself (Amro at house-a-se local lx=−2.93,
   lz=+8.48) got no prompt and no way in. That is the normal approach:
   every house front faces the village, the real door is round the back.
   Fix: `houseFrontHint` now covers the whole frontage
   (lx −6.4..6.1, lz 3.54..9.2, past the doorstep). Sweep-verified no
   prop/fleet/seat/other door sits in that zone for any house, so the
   info line can't fire at another verb's spot; still suppressed when a
   real door/inside line shows, never inside/at the real door/behind.
   Post-fix coverage: **25/25 at lz 4.2/5.2/6.5/8.5, all 6 houses.**
2. **All 6 far huts — approached from behind, no prompt, door invisible.**
   Field huts are approached from any direction; from behind the hut read
   as a sealed box. Fix: new pure `hutWrongSideHint` (behind centre plane,
   within 4.2m, not inside) + main.ts info line
   "<label> ka darwaza dusri taraf hai — ghoom ke saamne se andar jao",
   gated/suppressed exactly like the house front hint.

Honest ceiling (unchanged from Drive68): the GLB front wall is still solid;
discoverability is wayfinding text, not a real front door. Cutting the GLB
front wall blind remains not attempted.

## Files (5)
- `rebuild/src/world/houseInterior.ts` — `houseFrontHint` widened.
- `rebuild/src/world/farHuts.ts` — `hutWrongSideHint`.
- `rebuild/src/main.ts` — hut hint import/wiring/prompt-stack line.
- `rebuild/src/world/houseEnter.test.ts` — frontage/doorstep coverage
  per house (incl. flipping Drive68's off-porch-column expectation),
  main.ts hut-hint source guard.
- `rebuild/src/world/farHuts.test.ts` — wrong-side hint per hut
  (behind/behind-side yes; door side/inside/far null).

## Test evidence (headless; Gate0 unpassed, PASS ≠ feel)
- `houseEnter.test.ts`: **328 PASS / 0 FAIL** (was 279; 6/6 enter, 6/6
  exit, dakghar+haveli = 8/8)
- `farHuts.test.ts`: **265 PASS / 0 FAIL** (was 234; 6/6 enter, 6/6 exit;
  14/14 dwellings)
- `main-glue.test.ts`: 122 checks ok · `promptPriority.test.ts`: 28 ok
- PATCH.diff `git apply --check` + apply on pristine efeb533 copy,
  re-ran both house suites: 328/0 and 265/0.
- Sweep scripts kept in lane dir (`sweep.mjs`, `sweep2.mjs`, not shipped).
- NOT run: full `npm test`, tsc (no node_modules in scratch),
  browser/Chrome playtest, screenshots. Interior/door/camera feel in
  real Chrome remains unjudged (Gate0).
