# Drive71 lane12-crops-theme — ambient capsule + grass gate

Scratch only: `hidden_files/drive71/lane12-crops-theme/` (own git,
baseline = HEAD `3063467`). Shared repo/panel never edited.
Gate0 UNPASSED; headless ≠ feel. Opus 5.5 NOT run. No downloads.

Drive70 lane12 (tufts sway/part + dusty grade) is integrated at this
HEAD, so this lane took its named residual, the worst remaining
pass-through defect: the ambient actor.

## Defect (measured in code at 3063467)

Ambient bodies = 17 animals (buffalo 3, cow 3, horse 2, goat 5,
dog 4) + 6 NPCs, nearest within 25 m driving `uCropActor2`:

1. **Crop-gated after tufts joined the shader.** `ambBody` in main
   returned unless surface was `crop` (or near-crop), so a loose
   horse/buffalo/goat/dog/NPC crossing grass parted **no scrub
   tufts at all** — live actor2 unset, ambient wake unstamped —
   while the player on the same grass parts + stamps (Drive70).
   Tufts sit on shoulders/bunds/open grass, exactly where ambient
   bodies walk.
2. **Centre circle, head/tail through plants.** Actor2 had no
   capsule (player got one Drive68). Influence at a plant 1.4 m
   ahead of a standing loose horse: **~0.06** (radius 1.8,
   strength .45) vs **~0.40** capsule; buffalo head at 1.15 m:
   ~0.07 vs >0.3. Head, neck and tail visibly passed through
   sarson/tufts unparted; parting only existed at the barrel.
3. Ambient dust was hard-coded `crop` kind/rate, so opening the
   grass gate without fixing it would kick crop pollen off grass.

Theme cohesion audit: crop + tuft mats already on
`THEME_RECIPE.fodder` (env .08) with dusty palettes (Drive68/70);
no other vegetation material found outside the recipe in
testLoop, so no theme change this lane.

## Changes (5 files, +124/−15)

- `src/world/cropSway.ts` — `cropAmbientHalfLen(kind, capHalf)`:
  horse 1.05 (= ridden profile, parting doesn't shrink on
  dismount), stock/small = species `capHalf` (buffalo .72 /
  cow .56 / goat .23 / dog .21, clamped ≤ .9, fallback .64/.22),
  foot 0. GLSL actor2 is now a capsule segment along
  `uCropActor2Dir` (halfLen 0 = old circle).
- `src/world/animals.ts` — `cropActors` also fills `yaw` +
  `capHalf` (SPEC) in the preallocated slots, no allocation.
- `src/world/testLoop.ts` — exports `cropActor2Dir`; bound +
  declared in both crop-plant and tuft materials.
- `src/main.ts` — ambient gate `crop || grass || nearCrop`;
  nearest body writes `cropActor2Dir` (sin/cos yaw, halfLen);
  NPCs pass `n.yaw`; ambient dust rate/kind follow the body's
  surface (`ambSurf`, typed `'crop' | 'grass'`).
- `src/world/cropSway.test.ts` — +6 checks (halfLen table,
  horse head/tail + buffalo head influence vs circle, GLSL
  capsule, both-mat binding, grass gate + plumbing strings).

No new draws/tris/textures; one extra vec4 uniform; wake ring,
spacing and the 6-stamp ambient lane unchanged (grass bodies now
share that lane, same law as the player's grass stamps).

## Verification

- `cropSway.test.ts`: **110 pass, 0 fail** (104 at baseline).
- `main-glue.test.ts`: 125 checks ok. `animals.test.ts`: ALL
  PASS. `dead-code-gate`: PASS (208 files). `densityWiring`:
  ALL PASS (51). `theme.test.ts`: THEME OK.
- `tsc --noEmit`: no errors in touched files (pre-existing errors
  remain in untouched `drive70Speed`/`drive70TapPedal`/
  `horseRide` tests at this HEAD; one `ambSurf` widening error
  of mine was caught by tsc and fixed before delivery).
- **PATCH.diff apply-verified**: fresh `git archive 3063467`
  extract → `git apply --check` + apply OK → cropSway 110 pass
  in the patched extract.
- Not verified: in-browser look/feel (ambient parting depth on
  grass, capsule reach vs visible head/tail) — needs
  integrator/Ratin screenshot pass in real Chrome: loose horse
  or buffalo walking through tufts/sarson beside the player.

## Residuals / integrator notes

- Only the **nearest** ambient body parts live (one actor2
  uniform); a second body nearby still relies on its wake stamps
  once moving, and a standing second body parts nothing. A
  second uniform or stamp-on-standstill would be the next step.
- Ambient wake stamps stay circles (trail traces the path, same
  law as player stamps); grass + crop bodies share the 6-stamp
  ambient lane, so several bodies moving at once recycle each
  other's trail sooner.
- Nearest-body selection is centre distance, not capsule-surface
  distance — a long buffalo slightly farther can lose to a goat.
- `package.json` already lists `cropSway.test.ts` — no wiring
  change.
