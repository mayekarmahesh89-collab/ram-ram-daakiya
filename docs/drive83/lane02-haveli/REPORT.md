# Drive83 lane02 — haveli decision pack + PATCH-PLAN base check (worst first)

2026-12-23 23:28–23:35 GMT. Gate0 UNPASSED; headless ≠ feel/FPS/sound.
**Haveli hall-only, D1–D5 owed — never label done.** No build, nothing
downloaded, no panel/GitHub/label/purchase. Opus/Grok/Gemini NOT run.
Plain-read only (no repo code/tests executed); no execution-risk flag
fired in this lane. Integrator tree read, never edited.

## Worst first
1. **D1–D5 still unanswered; haveli still hall-only.** Shipped:
   darwaza + veranda + one 16×7 hall at (−2,38); no courtyard/stairs/
   gallery/rooms. Ratin's darwaza→courtyard→stairs→rooms ask unmet.
   Build correctly NOT started (atomic-or-nothing, SUCCESSOR §2.02).
   **Unlock: parent shows `DECISION-CARDS.md` one by one; "Haveli:
   all recommended" spawns the Phase-B lane.** No rendered preview
   picture exists to show him — cards carry plan-view descriptions
   and say so; do not present words as a picture (picture-first rule).
2. **Base already moved past the freeze snapshot.** STATE.md froze
   aecf6a8 at 23:27; integrator HEAD at this lane's check (23:30) is
   **6a14a98** ("spawnGuard FP mirror fleet footprints"), tree clean.
   Delta aecf6a8..6a14a98 = `spawnGuard.test.ts` +2 lines only —
   **zero haveli touchpoint files changed**, so PATCH-PLAN still
   matches (below). But integrator is still committing: builder lane
   must re-record its frozen hash at spawn and re-apply-check, not
   assume aecf6a8. Parent/main owns nudging/closing da179d2c.
3. **PATCH-PLAN's pre-existing-reds list is stale (drift).** It names
   seated.test / densityWiring-9-seeds / steering-loose as reds to
   baseline-proof. At aecf6a8+: densityWiring is 13/67 green upstream
   (c7df610, test lines 18–22 assert 13/67); seated 2328/0 and
   steering-loose PASS upstream per drive82 lane14 (explicit accepts
   still owed, STATE accept ledger). Consequence: footprint re-gate
   (PATCH-PLAN step 3) now touches a GREEN densityWiring — a failure
   there is the builder's regression, not pre-existing. Builder brief
   must carry this correction; accept ledger unchanged.

## PATCH-PLAN vs base aecf6a8 — plain-read verification (all match)
Spec (zero-runtime, unwired): `rebuild/src/world/haveli2.ts` 227L —
COMPOUND x[−8,8] z[−9.5,3.5] :30; FLOOR_Y .40/UPPER_Y 3.51/CEIL_Y
6.77 :32; COURTYARD 7×6 :33; DOOR_AXIS_HALF 1.2 :34; TULSI (2.8,−1.2)
:35; HORSE_TETHER (2.8,−4.8) :36; ROOMS 20 entries :41–63 (incl.
jharokha-room :63); DOORS 13 :70–83 (darwaza 1.76×3.5, arch 1.8×2.8);
WALLS :105; STAIRS :128 + stairUndersideAt :135; insideCompound
:141, insideCompoundWorld :144; horseAllowed :147; cameraRooms :154
(20 rooms − 2 verandas = 18, courtyard unclamped as planned);
specBoxes :165, specTris :208; palette lime [.78,.68,.50] :17 (rusty-
grade rule stands: themeGradeRGB `theme.ts:87`, choke point real).
Guard: `haveliWiring.test.ts` 31L, 9 checks (registry hd3.5 vs depth
13; HAVELI_ROOM single clamp; courtyard-north predicate; courtyard
7×6; ladder base (5.5,−4.55) inside compound; 4× unwired) — present,
delete/invert in builder lane as planned. `haveli2.test.ts` 137L
present (not executed here). Unwired confirmed by plain read: no
`haveli2` import in main.ts/testLoop.ts/animals.ts/dakghar.ts, no
runtime importer anywhere outside the two tests.
Hall/touchpoints: registry `buildings.ts:81` HAVELI (−2,38) hw8
hd3.5 (step 3: hd→6.5); `dakghar.ts:255` HAVELI_ROOM single clamp,
insideHaveli :288 (step 4); `main.ts:40` imports HAVELI_ROOM, clamp
pick :8505–06; hall visuals `testLoop.ts:3470` haveli() (step 2);
animals import insideHaveli `animals.ts:260`, west cow homes
(−12,32)/(−11,27) :348 (D4), eject :2716, threshold predicate :3308
(step 5); ladder baseL [5.5,−4.55] `ladders.ts:85` (step 6); sedan
seed (8,26) `fleet.ts:88` (step 3 re-check). Every PATCH-PLAN file
and anchor exists at the stated place; no layout drift beyond
items 2–3 above.

## Delivered (this dir)
- `PLAN.md` — inputs, gate, non-goals.
- `DECISION-CARDS.md` — Card 0 shortcut ("Haveli: all recommended")
  + D1–D5 tight cards for sequential showing: picture/reference
  description, recommended option, cost, what it unlocks, exact
  reply words. Recommendations unchanged from drive82 DECISION-PACK
  (D1 B north 7×6; D2 parametric-ours 169 boxes +0 draws; D3 horse
  tether-only + bike/scooter blocked at darwaza, cycle exempt; D4
  re-home west cows; D5 jharokha room, no front gallery).
- `REPORT.md` — this file. No PATCH.diff, by design.

## For parent/coordinator/integrator
- Show cards one by one; record answers verbatim. On answer: ONE
  atomic Phase-B lane from drive82 PATCH-PLAN + drift corrections
  above (re-record frozen hash; densityWiring now green).
- Nothing to integrate from lane02. Carry "hall-only, D1–D5 owed"
  in every Drive83 report until answered, built, and Ratin-driven.
