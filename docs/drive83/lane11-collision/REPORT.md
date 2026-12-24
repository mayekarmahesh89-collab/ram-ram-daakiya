# Drive83 lane11 — collision Chrome-check pack: REPORT

Base `aecf6a8` (freeze snapshot), own scratch only
(`drive83/lane11-collision/{PLAN,REPORT,DECISION-CARD}.md,PATCH.diff,repo`
scratch commit `a603f5d`). Integrator untouched. No panel/GitHub/label.
Gate0 UNPASSED; collisions feel = Ratin in real Chrome — headless here is
pricing/regression only. No flag fired; nothing quarantined touched.

## Worst first

1. **Neither patch was in the frozen base — stack verified clean, patch
   refreshed.** At `aecf6a8` obstacle.ts still had old platform scrub
   `3*(h/R)^2*sqrt(2100/mass)` and neither drive81Collision nor
   drive82Collision test existed. In scratch: drive81 lane06 PATCH
   (`--exclude=rebuild/package.json`) apply-check CLEAN + applied, then
   drive82 lane11 PATCH on top CLEAN + applied. Refreshed combined
   `PATCH.diff` (15,889 B, 3 files: obstacle.ts + both new tests, no
   package.json — integrator hand-adds `drive81Collision` +
   `drive82Collision` to chain once) apply-checks CLEAN vs pristine
   `aecf6a8` worktree. Integrator applies this one diff instead of
   stacking two; originals remain in drive81/lane06 + drive82/lane11.
2. **Mass-neutral porch scrub confirmed in stacked tree:** platform
   branch now `min(2.2, 3*(h/R)^2)` (obstacle.ts:319), pickup-anchored
   (2100 kg reference bit-identical). Remaining `sqrt(2100/mass)` sites
   are stones/baad/breakaway/knock impulse laws — retained by design,
   byte-identical behaviour (probe diff in drive82 lane11 was only
   porch + .21 small-step scrub; rocks/cone/baad sections identical).
   Veranda raw before→after: bus .43→.98, ptruck .50→1.00, truck rear
   1.20→1.89, thar 1.35→1.27, rpickup 2.07→1.89, tractor rear .32→.36 /
   front .74→.82, pickup 1.85 unchanged. Feather throttle still mounts
   every mounter, coast-entry bus >.70 m/s — priced, never pinned,
   nothing new walls, no pin rebased.
3. **A-vs-D is Ratin's, unanswered.** DECISION-CARD.md item 1 first:
   A keep priced nose-first mount (patched) vs D block bus/ptruck/thar
   nose-first (non-driven .68→.55, caps .275/.272/.242, reverse-on only,
   tractor either way; one-line lever, NOT patched). Do not integrate D
   or claim A accepted until he drives it.
4. **Corner kiss-through: spec ready, build only if Ratin sees it.**
   Footprint is a centreline capsule (`footprintOffsets(half,r)`,
   collision.ts:460 — circles along heading only, r = half-width).
   Lane10 shrink (bus half 3.6→3.31, ptruck 2.7→2.44, not yet in
   aecf6a8: main.ts still 3.6/2.7) kills invisible nose/tail wall but
   round ends let body corner overlap a house corner .51m diagonally
   before contact (was .32). Spec if seen: add 4 corner circles per
   vehicle, centres inset `rc` from both body edges
   (±(halfLen−rc), ±(r−rc)), radius `rc` — tangent to both edges, so
   zero invisible extension beyond the body rectangle; corner gap
   shrinks to rc(√2−1) ≈ .15m at rc=.35 / .21m at rc=.50 (vs .51).
   Cost: `footprintOffsets` return type number[] → {long,lat,r}[],
   26 references across main.ts/collision.ts/resolve.ts/animals.ts/
   spawnGuard.ts/trace.test.ts; contact/poseClear/person-push all
   iterate it, so one shape change + pin re-check (spawnGuard,
   footprintFollowGap, seated exit clearance) — collision-owner lane,
   own accepts, not patched blind here. Decision-card item 6 asks
   Ratin to diagonal-crawl a house corner and report kiss-through.
5. **Known limits unchanged:** stones/baad/signs baked dressing —
   response + per-tyre lift only, no kick-aside/splinter visual;
   light gaadi kerb-block is by design (earth ramp if Ratin wants
   them up); .21 small-step repricing (auto rear 2.20→1.81, truck
   .65→1.02) needs his feel check (card item 6).

## Mount law (pinned in drive82Collision, 13 classes × 4 heights × 2 axles)

| Platform | Front mounts | Rear mounts |
|---|---|---|
| Veranda .286 | tractor, bus, ptruck, thar | tractor, truck, pickup, bus, ptruck, thar, rpickup |
| Chabutra .32 | tractor, bus, ptruck | tractor, bus, ptruck, thar |
| Haveli plinth .34 | tractor, bus | tractor, bus, ptruck, thar |
| Peepal ring .39 | nobody | nobody |

Light gaadi (auto/scooter/cycle/sedan/lorry/bike) kerb-block veranda
both axles, unchanged. Wall/posts behind platform still block body —
mounting the porch is never entering the house. Rocks/cone/baad
unchanged: rock-field coast retained @3/8/14 (cycle 71.1/94.9/98.2%,
bus 96.3/99.3/99.8%, never walls), boulder .33 heavy climb/light block,
cone @8 flies 6.61–6.81 vehicle dv ≤.015, baad mass≥900 push / light
block (drive82 lane11 probe, re-pinned by tests below).

## Tests (targeted, scratch aecf6a8+lane06+lane11, node --experimental-strip-types)

ALL PASS rc0 ×10: drive82Collision, drive81Collision, drive72Porch,
drive79Collision, drive78PorchEnvelope, obstacle, rockBump,
drive79Rocks, props70, collision-w05. No pin rebased by this lane.
NOT RUN: full npm test, tsc (integrator chain on frozen combined tree).
