# Drive83 lane15 — suspension close-out: REPORT (worst first)

2026-12-23 ~23:32 GMT. Base aecf6a8 (scratch repo base commit
d80a7c4 = aecf6a8 content, lane commit 0386d96). Own dir only:
PLAN.md, probe.ts, PATCH.diff (3,630 B, test-only), REPORT.md, repo/.
No suspension retune, no panel/GitHub/label, integrator untouched
(its HEAD moved aecf6a8 -> 6a14a98 -> e85e8da during this lane,
spawnGuard + tap-pedal tests only, no suspension files — verified
read-only; size pin NOT fixed upstream). Gate0 UNPASSED until Ratin
drives real Chrome; headless numbers != feel/FPS/sound. No
execution-risk flag fired on this lane.

## Worst first

1. **2b040708 landed state still unknown — parent must close it.**
   Idle ~80m at spawn (STATE.md), no report/patch artifact under
   drive79/80/81/82 (drive82 lane15). Nothing in base aecf6a8 or
   integrator commits past it (to e85e8da) is attributable to it.
   This lane did not retune suspension; if 2b040708 carries
   unlanded tuning, it is still unlanded and unproven. Resume from
   landed laneR/kept-assets state below, never re-tune from base.
2. **Bus dives AND rolls more than the lorry — Ratin feel call,
   pinned as measured, not endorsed.** Settle on aecf6a8: dive @-6
   bus 3.28deg vs lorry 3.09 (ptruck 3.37 most of fleet, truck
   3.27, thar 2.92, rpickup 2.58, sedan 2.34, tractor 1.24);
   roll @.5g bus 3.29 vs lorry 3.15 = ptruck 3.15 (auto 3.87
   tippiest, pickup 2.95, thar 2.72, rpickup 2.35, sedan 2.06).
   A full-size Haryana Roadways bus wallowing more than the
   mini-lorry may read wrong to Ratin; equally leaf-spring bus
   dive is plausible. PATCH pins the ordering with the feel-call
   comment in-test so a future retune re-pins deliberately.
   Chrome check owed: bus brake dive + corner roll vs lorry.
   Related measured extreme, also unendorsed: bus dive load
   transfer 1.57/0.51 front/rear, highest of fleet (ptruck
   1.49/0.57, lorry 1.43/0.66) — grip feedback trim, not pinned.
3. **Red pin confirmed in base, fixed test-only.** drive79Suspension
   asserted `size === 9` vs IDS=13: BEFORE on aecf6a8 = 55 PASS /
   1 FAIL (`all 9 profiles distinct`, rc1), the only failure.
   Profiles/signatures for all 13 ARE in base (SUSP_PROFILES +
   SUSP_SIGNATURES incl. bus/ptruck/thar/rpickup; all 13
   signature->own-profile checks PASS; test in package.json
   chain). Drive82 lane15 PATCH.diff does NOT apply — `git apply
   --check` = "corrupt patch at line 18" (hand-written hunk
   counts under its flag); do not use it. This lane's PATCH.diff
   (git-generated) carries the same fix `size === IDS.length`,
   apply-check CLEAN on pristine base (stash/apply-check/pop).
4. **New-fleet rock independence now pinned from measured values.**
   Probe (probe.ts, same rig as test rock(): bumpIn FL .09 @5m/s):
   bus pk 109.0/3.2/2.3/9.3mm roll .43deg; ptruck 107.8/3.1/2.4/
   7.7 roll .55; thar 99.5/3.0/2.0/6.7 roll .86; rpickup 97.9/
   2.3/1.4/6.4 roll .79. Opposite-corner ratio <=.030 — genuinely
   per-tyre, existing thresholds (FL>.07, FR/RL<.02) pass with
   wide margin, loop extended to the 4. (Bike also passes
   92.5/3.3/2.6 unpinned — out of scope, integrator may add.)
   Dive/roll ordering pin added per item 2 values.
5. **Known envelope limits unchanged** (drive82 lane15 item 4):
   canal-crest pickup rear sink/contact loss, compressed load
   trim, diagonal warp roll 0 (no anti-roll), parked/traffic no
   roughness, signature-implicit profile resolution, two-wheeler
   roll=0 from suspension, porch heave ~143mm all (bus 142,
   pitch 2.74deg; ptruck 3.63; thar 6.15; rpickup 5.01 — contact
   + travel-in-spec PASS all 13). Settle/wallow length is
   2b040708/Ratin territory, not retuned here.

## Tests (targeted, scratch, after patch)

- drive79Suspension: 61 PASS / 0 FAIL rc0 (was 55/1; +1 size fix,
  +1 dive/roll ordering, +4 rock).
- suspension.test: 57 PASS / 0 FAIL. drive79Rocks: 63 PASS / 0 FAIL.
- Full npm test / tsc NOT run (integrator chain owes ONE full run;
  this patch removes the known suspension red from it).
- PATCH.diff touches only rebuild/src/sim/drive79Suspension.test.ts.

## Integrator / parent actions

1. Parent: close out 2b040708 (item 1) before any suspension retune.
2. Integrator: apply PATCH.diff vs aecf6a8 (apply-check clean;
   re-check if HEAD moves into suspension files — none to e85e8da);
   drop drive82 lane15 PATCH (corrupt).
3. Ratin Chrome: bus dive/roll vs lorry (item 2), thar/rpickup
   rock+breaker, porch rear mount per vehicle, canal crest.
   Gate0 stays UNPASSED until he drives it.
