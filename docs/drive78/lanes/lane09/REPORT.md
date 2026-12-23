# Drive78 lane09 animals/horse — REPORT (worst-first)
Base f62b966. Gate0 UNPASSED; headless != feel/FPS/sound; Opus 5.5
NOT run. No downloads (Quaternius picture still awaiting Ratin),
no panel/GitHub/purchases/label. Audit scripts: audit*.ts in lane.

## Worst flaw (FIXED): goat/dog flee INTO the rider's track
Ridden approach feeds animals.step onFoot+speed (main.ts). Fast
approach (>3.2 m/s) triggered at fixed 5 m with a RADIAL flee
target — goat/dog bolted straight ahead down the rider's line at
3.8/4.6 m/s. Measured (frozen-until-react approach sim):
- gallop 16.67: react 5.0 m (0.30 s), latAtPass 0.00, minD
  goat 0.03 / dog 0.12 m — herd-hit/ghost-through every time.
- canter 6.5: latAtPass 0.00, minD 0.01 m — same.
Fix (animals.ts approach branch): trigger radius scales with
approach speed, max(5, min(11, speed*.65)); goat/dog take the
lateral dodge burst (vehicle-dodge law, then flee along dodge
heading) instead of radial flee. After: gallop react 10.8 m
(0.65 s), latAtPass goat 1.10 / dog 1.19, minD 1.12/1.22;
canter latPass 1.22/1.42 (capsule needs ~0.62). Hero sprint
radius unchanged (5 m). Pinned in horseRide.test.ts (4 new
moving-approach checks; old stationary dog pin still passes).

## Second (FIXED): crawl gait hoof skate
horseGaitLaw below 1 m/s interpolated freq+amp linearly, stance
sweep ~v^2: -51% at 0.5 m/s, stride frozen at walk length.
Derived no-skate cadence (same identity as >=walk), calibrated
to the walk point: sweep error -4.4% flat 0.2-1 m/s, freq(1)
still exactly 0.68, freq(0)=0. Pinned.

## Audit numbers that already meet Ratin's ask (no change)
- Gallop: 60.0 km/h top on firm ground; 55 km/h at 4.70 s/41.8 m,
  ~60 at 5.43 s. Trot 11.5, canter sustain 23.4 (release Shift).
  Brake 60->0: 3.03 s/25.1 m; coast 10.25 s/75.6 m.
- Turn R full lock: 4.0 m trot / 10.0 canter / 39.5 m at 60 (0.72 g).
- Jump: apex 1.05 trot / 1.10 canter / 1.25 gallop, air ~0.93-1.01 s,
  distance 3.0/6.2/16.8 m. Fence takeoff windows: 1.2 m fence
  0.70 m wide at trot, 3.25 m at canter, 11.65 m at gallop;
  1.35 m clearable at canter (2.65 m window).
- Gait >=walk: sweep error <=2%, cadence 2.20 Hz/stride 7.58 m at 60.
- Ground caps: pucca 60, grass 58, crop 43.9, ploughed 31.1,
  canal water .5m 25.9, uphill 12% 50.3 km/h.
- Vehicle dodge (14 m/s, halfWidth .95): horse latPass 3.17,
  goat 1.35, dog 1.19; honk: scatter bolts lateral, cow/buffalo
  look-then-yield by streak. Crop shake: player horse radius
  1.8->2.7 m / strength .45->1 by speed, ambient animals+NPCs
  stamp wake (cropActors wired in main) — no gap found headless.

## Honest ceiling / not fixed
- Animals are still procedural clay; Ratin's "shit/joke" verdict
  is about look/realism and nothing here changes a vertex.
  Quaternius horse+bull still NOT downloaded, awaiting his answer.
- Cow/buffalo vs ridden gallop: no dodge (look only, minD ~0) —
  by design immovable roadblock (herd scrub prices the hit);
  vehicle dodge latPass only 0.41 cow / 0.21 buffalo, so a gaadi
  still overlaps them — token shuffle, unchanged, integrator call.
- Feel/FPS/sound unjudged: Gate0 UNPASSED until Ratin drives
  real Chrome.

## Tests (targeted only, no full npm in lane)
animals rc0 (293 PASS), horseRide rc0 (111 PASS, +5 new),
horseFootprint rc0 (19), animalLife rc0 (29), cropSway rc0,
tsc --noEmit rc0.
Files: rebuild/src/world/animals.ts, horseRide.ts,
horseRide.test.ts (+60/-6). PATCH.diff vs f62b966.
