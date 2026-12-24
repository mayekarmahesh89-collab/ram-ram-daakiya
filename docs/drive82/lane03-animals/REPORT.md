# Drive82 lane03 — animals picture pack REPORT (2026-12-23 23:04 GMT)

Gate0 UNPASSED. **Nothing downloaded, no purchase, no Sketchfab bypass.**
Deliverables: PLAN.md + PICTURE-PACK.md (H1/C1/D1 + Quaternius cards) in
this dir. Vinish licence/clips/tris re-verified live 23:04 GMT (pages
crawled <1 min prior); Quaternius CC0 corroborated via directory listing.

## Worst first
1. **Still no animal in hand.** Kept #7 horse/#8 cow remain Sketchfab-401
   (parent/Ratin logged-in Chrome only); #7's single clip may not contain
   walk+run+jump, #8 idle-only. Until Ratin keeps a card below AND the file
   lands, animals are interim/procedural, old cow stays, no ride claims.
2. **H1/C1/D1 all carry the decimation gamble:** 53k–130k tris vs ≤20k
   budget. Skinned decimation breaks ears/tail/mane/ruff first — unproven
   until ONE test after a keep. If it fails, vinish route dies honestly.
3. **H1 has no jump clip** (Idle/Walk/Trot/Gallop/Graze/Rear). Space-jump
   fences = authored jump (plan below), never claimed as a real clip.
4. **No direct stills for H1/C1/D1** (JS viewers) — viewer link is the
   picture step; parent must open/tap/turn each model with Ratin, one by
   one, not describe them from this file. Quaternius still is real.
5. **Quaternius = cartoon clash** vs rusty/tuk-tuk bar; re-show only as
   CC0/low-tris/jump fallback. 2026-12-22 silence ≠ yes.
6. D1 is a pedigree Shepherd under recolour; C1 is a bull, not a cow.
   Both named on their cards — Ratin may reject on exactly that.

## Gait / ride / jump plan (executes only after keep + file in hand)
**Prep gate:** parse GLB (exact tris, bones, clip durations, in-place vs
root motion, facing +Z/ground Y per vinish spec, Chest/Spine seat bone);
render front/side/back/3-4 + walk/trot/gallop frame strips; ONE skinned
decimation test ≤20k (dog ≤15k) weight-preserving, same-angle re-render —
ears/tail/mane/saddle/ruff pass/fail shown to Ratin before integration;
Rajasthani pass (dust/desaturate, maroon-saffron bandhej blanket, worn
leather, brass bell, painted horns C1, sandy coat D1); credit lines into
CREDITS.md + in-game credits; old cow removed same commit C1/#8 lands.

**Gait state machine (speed-driven, in-place clips, no foot skating):**
idle/graze 0 · walk ~1.6 m/s · trot ~3.5 · canter ~6 (trot/gallop blend
band if no canter clip) · gallop sustainable ~11–12 m/s, brief top
16.7 m/s = 60 km/h with stamina drain + breathing audio. Clip
timeScale = actualSpeed / measured clip stride speed (measure stride×rate
at prep). Crossfade 0.25–0.4 s, phase-align footfalls. Vehicle-like mass:
accel falls with speed, turn radius grows with speed (no pivot at gallop),
lean into turns, slope pitch, mud/water/crop drag caps gait (canal =
walk-out struggle, not stuck-forever). Hoof dust + footfall audio on clip
phase, by gait/surface; crop-shake radius at gallop.

**Jump (Space):** canter/gallop only; walk/trot Space = Rear clip/head-toss
refusal. Authored (H1): root parabola + pose blend gather→tuck→extend→land
0.7–0.9 s, clearance scales with speed; clean fence clear vs slow clip-and-
stumble (speed loss, camera shake, rider lurch) — never ghost through.
Landing dust/grunt, resume canter. If Quaternius kept instead: real jump
clip, same speed/clearance rules.

**Ride:** mount prompt at horse side (vehicle key family), 0.6 s mount
blend; hero parented to Chest/Spine + saddle offset, thighs on barrel,
feet in stirrups, hands to reins — seated hero VISIBLE (known vehicle-cab
flaw must not repeat), pagdi/satchel secondary bounce. GTA follow camera,
FOV kick at gallop, no angle-snap at fences/bridge. Capsule collision vs
houses/fences/people (veer/refuse, NPC scatter), never walk-through.

**Cow/dog ambient:** C1 graze→walk routes, road-block then amble off,
bell audio, tail/ear idle; D1 trot-follow at distance, sit+bark at
strangers, shade sleep; both flee vehicle/horse approach.

**Proof before any feel claim:** worst-first shots (seated rider side/back,
gallop hoof contact, jump mid-arc, C1/D1 in rusty street with tuk-tuk for
theme), stride-vs-speedometer no-skate check at 60 km/h, headless FPS
labelled headless. Gate0 only when Ratin rides in real Chrome.

## One-by-one questions for Ratin (parent: ask sequentially, in order)
1. H1 Western Horse viewer — keep (download + decimation test) or next?
2. C1 Bull viewer as cow replacement — keep, Dairy Cow instead, or next?
3. D1 Shepherd→desi dog viewer — keep, Border Collie body, or next?
4. Quaternius picture — keep as fallback only, or reject permanently?
5. Custom-licence itch horses — pursue, or CC0/CC BY only (default closed)?
6. Sketchfab #7/#8 logged-in download — still wanted in parallel with
   whichever card is kept, or vinish route replaces it?

## Blockers / next
- Parent: run cards 1→6 with Ratin (open viewers live, one at a time).
- On any keep: spawn prep lane (download that one file, decimation test,
  renders) — not before. On all-next: new hunt lane, bar unchanged.
- No integration, panel, or GitHub work in this lane; nothing to merge.
