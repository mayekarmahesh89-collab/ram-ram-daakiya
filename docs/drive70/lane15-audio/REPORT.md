# Drive70 lane15-audio — REPORT

Base: `efeb533` (git archive of `rebuild/` into scratch; shared repo/panel never edited).
Scratch: `drive70/lane15-audio/rebuild/` · Patch: `PATCH.diff` (4 files, `a/rebuild/...`)
**Sound UNVERIFIED headless** — no AudioContext/ear check; pure-plan math + wiring guards only.
Gate0 UNPASSED. Opus 5.5 NOT run. Needs Ratin's Chrome listen (body thud vs metal ring,
wall grit, fence knock, distant-crash pan).

## Audit (dead/unreachable + task legs)
- Exhaust per-vehicle/revs/gears: already wired end-to-end (Drive64 gear, Drive68 lane13
  accel pull integrated; `audio.update` passes rpmFrac/shifting/gear/accel+burnout).
  Mapping asserted in exhaustProfiles.test (fundamental monotonic in rpmFrac, upshift
  pitch drop + note close, load opens filter/exhaust, lane13 pull/lug). Not duplicated.
- Tyre screech only while sliding: already gated (alpha onset, lane13 beta gate, lock
  needs brake demand, launch gear-1/<28kmh fade, airborne loadRatio 0). Asserted in
  tyreScratch.test. Not duplicated.
- `GameAudio.horn()` public but uncalled (hornStart/hold is the live path) — dead, harmless.
- **Worst gap — impact material-blind + dead pan:** `crash(strength,dist,pan)` rendered
  one voice for everything: villager/animal/herd/landing hits got panel crunch + metallic
  ring partials (s>0.35) identical to vehicle-vehicle; brick wall and wooden fence same
  again. `scrape()` likewise one 1500–2900 Hz band for wall rub and panel sideswipe.
  And `pan` was dead: no caller ever passed it, so distant crashes were centre-only.

## Fix
- `impactPlan(material, strength)` pure export (`metal|masonry|body|wood`):
  metal = legacy numbers bit-exact (vehicle callers unchanged, ring only s>0.35);
  body = soft low thud (82+30s Hz), dull short crunch, **no ring**, gentler duck;
  masonry = deep thud (32 Hz end), gritty low crunch, no ring;
  wood = hollow knock (170+70s Hz), short crunch, no ring.
- `crash(..., material='metal')` renders the plan; `scrape(..., material)` +
  `scrapeFilterHz` (masonry 800–1500, wood 1000–1800, metal legacy 1500–2900;
  loudest scrape owns timbre like pan).
- Wiring in main.ts: wall crash+scrape → masonry; crushThud/animal/seated-NPC/herd/
  landing → body; fence clip → wood; vehicle-vehicle stays metal default.
  Pan revived for distant body crashes (crushThud, seated NPC, landing) using the
  hornBack heading-side convention ×0.8.

## Tests
New: audio.test lane15 (metal legacy-exact, non-metal never rings, material ordering,
monotonic/NaN-safe, scrape bands); main-glue guards (masonry/body/wood wiring, pan).
Run in scratch AND apply-verified copy, exit 0: audio ALL PASS, exhaustProfiles ALL PASS,
tyreScratch ALL PASS, trafficAudio ALL PASS, main-glue 125 checks. Dead-code gate PASS.
`tsc` not run (no node_modules in archive; types are additive optional params).
Full `npm test` not run (lane-scoped suites only).

## Patch verification / union warning
- `git apply --check` + apply on fresh `efeb533` archive: OK, files identical to scratch,
  tests re-run green there.
- Shared HEAD moved during lane: `efeb533` → `47ee8b0` (Drive69 touched main.ts).
  Patch still applies cleanly on current HEAD `47ee8b0` (checked).
