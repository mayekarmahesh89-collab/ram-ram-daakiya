# Drive84 lane18 REPORT — apply-check inventory, 2026-12-23 23:40 GMT

Gate0 UNPASSED until Ratin drives real Chrome. No panel/GitHub/label.
Detail: INVENTORY.md + inventory.json (same dir). Ratin go-ahead 22:06
on record; quarantined repos not executed; da179 tree untouched.

## Worst first
1. **Fresh apply-check vs the real base still NOT executed — by
   design, not omission.** No frozen base exists (da179 HEAD e85e8da
   dirty/moving, parent owns); quarantined clones must not be run.
   All 31 Drive81+82+83 diffs inventoried plain-read (bytes/sha/hunks/
   files in inventory.json) with disposition; integrator runs the
   exact sequential `git apply --check` sequence (INVENTORY §3) in
   its own fresh copy at freeze and records rc per patch. Every
   "clean" quoted is a lane's stated check vs aecf6a8/1e04a4b.
2. **31 diffs → 14 core + 3 gated; 14 superseded/drop/rejected.**
   Double-apply hazards named: collision/human/cab-glass/bus-drift/
   suspension stacks already combined in Drive83 patches; heavy
   patch byte-identical in drive82+83 (sha 6e3c6d5b46ad, apply one);
   drive82 lane15 corrupt, lane14 upstream, lane09 variants rejected.
3. **Partial-apply traps:** drive83 lane14 = drive75Seed hunk only
   if base ≥6a14a98; drive81 lane04 re-check vs e85e8da tap anchors;
   perf patch is rebuild-relative (`--directory=rebuild`); all
   package.json hunks excluded, chain hand-merged once 165→172.
4. **Accepts signed: none.** Turning A/B (B radiusFull-only
   recommended), gear1 B1, heavy cruise 44/48, lane04 A1–A7,
   seated/steering-loose/density upstream, collision A-vs-D,
   perf cap, picture keeps — owed or park-by-name (INVENTORY §4).
5. Combined verification zero (tsc/full npm/census/bundle/panel/
   shots); label Drive79+walkfix, bundle drive75, panel Drive70
   load-unconfirmed, recount 52/40-cond/0-8, GitHub 17–19 unpushed
   (one pusher d41bbe97).

## Counts / honesty
1 lane agent, inventory only. No code applied, no tests run, no
clone, no git in any repo. Files: PLAN.md, REPORT.md, INVENTORY.md,
inventory.json in drive84/lane18-apply-check-inventory/.
