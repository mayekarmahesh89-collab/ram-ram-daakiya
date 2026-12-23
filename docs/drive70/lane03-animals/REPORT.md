# Drive70 lane03 — animals/NPC variety + herd scrub (scratch only)

Base: `rebuild/` via `git archive efeb533` (Drive68 horn/herd/grip
already integrated; Drive69 readability plan still unimplemented —
not duplicated here). No downloads; Quaternius pick pending Ratin,
procedural clay ceiling unchanged. Zero tris/draws added.
Gate0 UNPASSED; headless != feel; Opus 5.5 not run.

## Measured flaws (baseline probe, seed 7/5)

1. **Clone behaviour.** 90s sim: every goat walked exactly
   0.700 m/s, cow 0.600, buffalo 0.550, dog 1.100, horse 1.000;
   identical 45/30/25 graze/walk/look split and 3–11s cycle for
   all 17 animals — herd marching as one loop.
2. **Flee ram tunnelling (Drive68 residual).** Sprinting player
   driving a goat east into a buffalo: goat passed through to
   x=9.10 at flee curSpd 3.80, buffalo displaced 0.87m.
   Separation was positional only; closing velocity never scrubbed.
3. **NPC stroll clones.** Only Ramesh/Sunita stroll ambiently
   (Tau/Seth/Amro have station beats, Dadi seated — left alone),
   and both shared cruise 0.95 m/s, radius 3m, pause 4–10s.

## Changes

- `animals.ts`: `temperament(seed)` pure, seed-derived (no extra
  rng draws, staging sequences unshifted): walkMul 0.86–1.14,
  grazeBias ±0.12 on the graze/sniff threshold, cycleMul 0.7–1.45
  on state-cycle duration. Flee speed unvaried (panic is
  species-typical). Gait law reads actual displacement, so stride
  stays matched at the varied speeds.
- `animals.ts`: `scrubClosing()` pure + herd-contact velocity
  scrub for **flee only**: 85% of closing velocity removed at
  capsule contact, tangential slide preserved, so a bolting
  animal deflects around stock. Walk exempt (scrubbing walk
  stalled the dog-approach trot against herd-mates — caught by
  existing test); dodge exempt (scrubbing dodge cut w16 vehicle
  dodge lateral 0.90m -> 0.29m when escaping into a herd-mate —
  caught by existing test, verified pristine 0.90/0.94m).
- `npcGait.ts` + `main.ts`: `strollProfile(name)` — Ramesh brisk
  0.98 m/s / 3.4m radius / 3–8s pause; Sunita amble 0.78 / 2.4m /
  6–13s; unknown names get the old shared profile exactly.
  Cruise stays in the authored Walk_Loop stride-match band.

## Results (same probe)

- Walk speeds individual: goats 0.64–0.78, cows 0.53–0.68,
  buffalo 0.51–0.61, dogs 0.96–1.16, horses 0.91–1.14 m/s.
- Ram: goat scrubs to curSpd 0.10 at the buffalo, stops short
  x=3.74 (was through to 9.10), buffalo disp 0.41m (was 0.87),
  max penetration 0.000m. Goat-cluster pen after 2s still 0.000m.

## Tests

6 new Drive70 assertions (4 animals.test.ts, 2 npcGait.test.ts).
ALL PASS: animals.test.ts, npcGait.test.ts, animalLife.test.ts,
main-glue.test.ts (122 checks). Full `npm test` not run.
`PATCH.diff` (419 lines, 5 files, paths `rebuild/...`) apply-
verified on pristine `git archive efeb533` extraction, tree diff
vs scratch = match. Shared repo/panel never edited; scratch
node_modules symlink removed.

## Residual / not claimed

- Still merged-ellipsoid clay; Drive69 horn/ear/eye/mane
  readability pass remains the biggest visual lever, blocked on
  nothing but lane time — realism still waits on Ratin's
  Quaternius pick. No downloads made.
- Temperament varies speed/cycle/graze-share only; no per-animal
  gait phase offsets or social roles beyond goat herd-drift.
- Headless only: no Chrome/visual/FPS verification; feel unjudged.
