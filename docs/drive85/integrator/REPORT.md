# Drive85 INTEGRATOR REPORT — 2026-12-24 ~01:10 GMT
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
Fresh distinct copy drive85/integrator/repo @75b2835 (Drive84 HEAD,
cloned from drive84/integrator/repo, no-hardlinks). Ratin go-ahead
execution-risk executed. HEAD 1d63808, 5 commits over 75b2835.
Label Drive85+walkfix. No panel install, no GitHub (coordinator).

## Worst first
1. **Turning B NOT applied — parked, Ratin A/B/C pending.**
   lane-turning PATCH-B (radiusFull + A-repins, 35 reds) untouched
   per order. Bike/sedan turning radius unchanged in this bundle.
   Unlock: Ratin word on A/B/C, then trace rebase lane.
2. **Human freeze/stage PARKED — no ready patch exists.**
   lane-human ask = drive84 lane12 staging; that lane shipped a
   pure staging module + INTEGRATOR-WIRING.md spec (~30 lines +
   tick holds in 9,069-line main.ts: punch FSM force, jump lift
   pin, crouch hold, NPC stage/restore, one-shot hit-react), not
   a PATCH.diff. Wiring it unproven in integrator risks player
   surface; parked per "if patch available else park". Partial
   safe half landed: `__state.punchT` + `__state.guardW` exposed
   (74ca033) for capture asserts. Deterministic contact frames
   still impossible; punch shots remain timed/contactUnproven.
   Jump/crouch/punch/seated visuals UNVERIFIED (lane-human boot
   timeout, no frames).
3. **Perf law still bust — constant only, no runtime change.**
   WORLD_CENSUS_D85PERF landed (346f7c1): computed frame spawn198
   230 draws/425,832 tris, spawn-h180 249/448,043 (+deltaMax 2 =
   251 ratchet ceiling), busts law 150/350k AND code cap 130/300k;
   fleet134 near-model main-only ratchet pinned, accept owed.
   Numbers are Drive83 computed + Drive84 delta, NOT booted
   renderer.info; booted census (shadows ON, 7 poses, load1<2)
   still owed. Cap decision is Ratin/coordinator's.
4. **Panel NOT installed; GitHub NOT pushed** (coordinator owns).
   Bundle ready verbatim below; load UNCONFIRMED until parent/
   Ratin sees Drive85+walkfix in panel. Screenshots not shot by
   integrator (tester/human harnesses, load1<2 gate).

## Applied
- **lane-reds PATCH.diff verbatim** (900647a, 2 files): canal
  scooter light-class revArmed exemption — back 3.12m -> 0.14m,
  still stalled at edge, no escape (stall honesty kept);
  bike/cycle gain same exemption (neighbours green in lane +
  full chain). rpickup screech hz .96 -> .93 (was colliding
  auto .96; thar .90 < rpickup < auto .96). Sound unverified.
- **lane-perf PATCH-SPEC constant** (346f7c1): WORLD_CENSUS_D85PERF
  appended to perfCull.ts + 8 assertions in perfCull.test.ts
  (tie-outs, residual superseded, law/code-cap bust named,
  fleet134/251 pinned). No existing assertion changed, no
  runtime change. Safe as spec'd.
- **Human partial** (74ca033): __state.punchT/guardW only.
- **Label** (c3376d7 + 1d63808): hud BUILD_LABEL +
  drive75Seed pin + regression-guard EXPECTED_LABEL ->
  Drive85+walkfix. Walkfix/Drive20 untouched.

## Proof
- Targeted: perfCull 69 PASS/0 FAIL; drive71CanalReverse ALL
  PASS (scooter back=0.14); drive71SpeedAudio ALL PASS.
- Build rc0 (credits 21/21, dead-code PASS, tsc, vite 95 modules)
  — build.log.
- Full npm: first attempt rc1 at regression-guard label pin
  (Drive84 literal, died at gate 1, nothing tested); pin fixed,
  ONE full proof run **rc0, 11m24s, uninterrupted chain to
  perf-gate PASS** — first single rc0 full run in this lineage
  (Drive84 never had one; its 2 pre-existing reds are the reds
  fixed here). Log npm-test.log (909,996 B). Headless only.
- Bundle panel-drive85.html 9,684,608 B, 21 GLBs inlined,
  zero-fetch guard on, classic IIFE no type=module, budget
  11MiB OK, Drive85+walkfix x1, Drive84+walkfix x0. sha256
  05c4ea3714a733824edcaee331819a22d2479649c40c19dafe7d51592c723269
  (Drive84 bundle was 9,684,606 B — +2 B net.)

## Parked / owed (unchanged unless named)
Turning A/B/C word; human freeze wiring lane (author real patch
vs 1d63808, prove tick holds + capture); booted perf census +
cap/fleet134 accept; haveli D1-D5, animals/cars/NPC picture
keeps; gear1 duration Chrome confirm; seated rear-chase hidden
bus/ptruck + door-swing gaps; heavy cruise 44/48, seated A1,
steering A2, collision porch A-vs-D accepts; Ratin Drive85
Chrome verdict decides Gate0. Recount headline carried by
coordinator (52% built / 40% proven-conditional / 0-8 gates at
Drive85 lane-recount; integrator claims no % move — 2 reds
closing may narrow conditions, coordinator recounts).
Team: 1 integrator.
