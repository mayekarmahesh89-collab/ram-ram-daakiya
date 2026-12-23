# Drive72 lane10 — CHARACTER / ANIMALS / HAVELI: plan + proof (no new patch)

Base checked: integrator HEAD `4c17247` (Drive70 integrated; panel still
Drive69+walkfix, load unconfirmed). Drive71 lane02/03/11 patches are
**unintegrated** and based on `3063467`. Shared repo/panel/GitHub untouched.
Nothing downloaded, no purchases, picture-first preserved.
Gate0 UNPASSED; headless ≠ feel; Opus 5.5 NOT run. 52% built / 38% proven
headless vs Master Plan v2, 0/8 gates (unchanged).

## Verdict up front

No new scratch patch from this lane: there is no clear win that does not
either (a) duplicate an unintegrated Drive71 patch, or (b) require an asset
decision only Ratin can make. The highest-value Drive72 action for this
whole area is **integrate Drive71 lane02 + lane11, diff-merge lane03**
(see conflict warning), then get Ratin's three asset decisions below.
More procedural tuning on clay animals / clip-blend gait is the micro-polish
Ratin explicitly told the team to stop (2026-12-22 evening).

## Proof: what is / isn't in HEAD 4c17247 (checked this lane)

| Drive71 patch | In HEAD? | Evidence |
|---|---|---|
| lane02 walkrun stop-settle lift | **No** | `PlantOut` in `heroFootplant.ts` has no `lift` field; settle still 1.71–2.07s freeze-then-glide |
| lane03 horse saddle sync | **Partly superseded** | `horseBodyBob` export + `bodyBob` in rideStep + writeMatrices use already present (Drive70 integrator commit `4c17247` "restore lane02 saddle sync"). Lane03's `rideBodyBobNow` post-step correction + rein/stirrup tack-fix + tests may still be missing — integrator must diff, **not blind-apply** (lane03 itself warns: do not re-apply Drive70 lane02 on top) |
| lane11 seating passenger-door hand | **No** | No `seatingDrive71.test.ts` in HEAD; cross-cab hand (1.40–1.87m, truck shoulder 2.05m vs arm .544m) still live |

Integrator order: lane02 → lane11 → lane03-diff (main.ts hot regions;
expect textual conflicts with other Drive71 lanes). Re-run each lane's
named test set after merge; lane03's `horseRide.test.ts` crashed at
3063467 pre-patch — confirm it passes at merged HEAD.

## Vs Master Plan v2 (this lane's slice)

Master Plan wants: hero 9.5k / NPC 4.2k budgets, sockets
(ik_hand/ik_foot/seat/entry), IK <5mm, jiggle gamchha/satchel, alive idle,
two-shot dialogue, landmarks 8–15k, houses 1.8–3.5k, Blender pipeline with
validator + KTX2/meshopt, gates 2/3/6 for Dakghar slice / vehicles+IK /
cast. Reality: hero is Baloch GLB (CC BY, 22-bone manual rig, no finger
bones, baked idle/walk + procedural run), animals are procedural clay,
haveli is a solid-box procedural landmark (url: null, hw 8 / hd 3.5 at
-2,38) with walk-in door state but no proven darwaza→courtyard→stairs→
rooms interior. None of gates 2/3/6 can pass on this slice until the
asset decisions below land; numbers-tuning cannot close a silhouette gap
Ratin already judged ("horses/all animals, walking style, picking up
objects are shit", Drive35; white duck-walk / run-is-fast-walk,
2026-12-22 evening — colours since fixed, gait not).

## Remaining defects ranked (worst first)

1. **Animal/hero silhouette ceiling** — procedural clay horse/cow/buffalo/
   goat; hero gait clip-blend (no jog clip 2.0–2.35 m/s, run airborne
   52–66% vs human 30–45%, crossfade landing slide, flat foot orientation,
   no weight-shift sync). Blocked on decisions 1–2.
2. **Haveli interior unproven** — entry/exit gated headless (lane06:
   14/14 dwellings, haveli solid boxes, no liner fix needed), but no
   courtyard/stairs/rooms, no Chrome visual proof, camera-inside-wall
   history (Drive31). Blocked on decision 3 + screenshot proof.
3. **Seated hero invisible in shots** — lane11 proves hero visible seated
   chase/close/top, hidden only hood/driver by design; "invisible" is a
   capture/camera framing failure, not a seating-math failure. Fix is
   evidence discipline: worst-first seated shots per vehicle in real
   Chrome, not another seating patch. Residual real defects: passenger
   door leaf doesn't swing (needs GLB hinge split — asset lane),
   driver-exit hand arc 1.14–1.42m XZ, open-vehicle entry palm plant
   0.8–0.9m shoulder distance vs .544m arm.
4. **Mount/dismount teleport** (horse, noted since Drive68) — swing-up
   animation is next ride defect after saddle sync; do not bundle.
5. **Both-feet gather slide** (lane02 arbitration prevents hop, smaller
   step still slides XZ grounded) — minor, post-integration.

## Decision blockers for Ratin (picture-first, nothing downloaded)

1. **Quaternius CC0 horse + bull** — picture shown 2026-12-22 07:54 GMT,
   no answer yet. Options as shown: approve horse / approve horse +
   interim bull (buffalo labelled interim, not passed off as buffalo) /
   reject too-cartoon. Until answered: no download, clay ceiling stands,
   Drive69 readability pass (horn/ear/eye/mane) still unimplemented —
   implement only if he rejects Quaternius, else wasted work.
2. **Mixamo vs CMU mocap for hero gait** — Mixamo needs his sign-in
   (auto-rig never run; current rig is manual Mixamo-named 22-bone);
   CMU is free/no-sign-in but retarget + cleanup cost and licence check
   owed. Either beats procedural rebake; pick one before any more gait
   tuning. Rokoko retarget route also pending from earlier research.
3. **Haveli: parametric build vs Mint CC0 shell** — Mint shell is
   closed/non-enterable (landmark only, fails his darwaza→courtyard→
   stairs/rooms direction); parametric composite (Rakhigarhi/Jyotisar/
   Sultanpur/Farrukhnagar/Agroha-Pipli research) is enterable and
   rusty-theme-matched but is a real build with measurements + HD
   pictures first per his 2026-12-22 direction. Recommendation:
   parametric composite, Mint only as distant silhouette if at all.
   Composite-vs-single-haveli choice also still his.

## Drive72 sequence (once decisions land)

1. Integrator lands lane02 + lane11, diff-merges lane03; full npm test;
   label panel build; worst-first screenshots incl. seated hero per
   vehicle + haveli interior (closes "invisible/unproven" as evidence,
   whatever it shows).
2. On Quaternius approval: download, licence screenshot, theme/rust
   repaint to match hero, saddle/stirrup/rein socket re-fit against
   lane03 sync math, herd readability check in Chrome before calling
   it better.
3. On mocap pick: retarget idle/walk/jog/run/pickup/carry/mount onto
   hero rig, keep footplant IK as correction layer only, re-measure
   settle/slide/airborne vs lane02 harness numbers.
4. On haveli pick: HD picture pack first → measurements → parametric
   darwaza/courtyard/stairs/rooms with colliders + interior camera
   proof; no congestion, rusty theme match gated visually.

## Caveats

- All numbers above are headless; feel verdict is Ratin in real Chrome.
- This lane wrote no code: any patch now would collide with unintegrated
  Drive71 work or pre-empt Ratin's asset picks. If integrator lands
  lane02/03/11 and decisions stay pending, next safe scratch win is
  mount/dismount swing-up (defect 4) — procedural, no asset needed.
