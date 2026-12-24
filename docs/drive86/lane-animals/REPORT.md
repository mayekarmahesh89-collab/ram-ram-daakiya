# Drive86 lane ANIMALS — REPORT (worst-first)

Base HEAD `1d63808` (Drive85+walkfix), cloned `--shared` to
`drive86/lane-animals/repo`. Gate0 UNPASSED. No panel/GitHub/purchases,
nothing downloaded.

## Worst first

1. **Kept #7 horse / #8 cow / better-than-Labrador dog are NOT in hand
   and NOT in HEAD/bundle. Nothing to integrate.** Audit:
   - `rebuild/public/assets/` GLBs = vehicles/hero/NPCs/house/dakghar
     only — **no horse/cow/dog/buffalo GLB at all**.
   - In-game animals are **procedural code** (`rebuild/src/world/
     animals.ts`, 3,654 lines; Species buffalo/cow/horse/goat/dog),
     header literally "procedural only, Quaternius pick still pending".
     `rebuild/CREDITS.md`: "Animals … are original procedural work; no
     third-party licence." So the old cow Ratin said remove is still
     the shipped cow, and the dog is still the procedural one.
   - `hidden_files/kept-assets/` (and drive80 copy) holds only
     Sketchfab **preview thumbnails** (`renders/horse-sketchfab-thumb.jpg`,
     `cow-sketchfab-thumb.jpg`, `street-dog-wolf-sketchfab-thumb.jpg`),
     public metadata JSON, and HTTP 401 download evidence. The only
     animal-adjacent GLBs there are none — ready GLBs are Thar/truck.
   - Exact missing files (all Sketchfab CC BY 4.0, download = logged-in
     Sketchfab only, unauthenticated API = 401, no bypass):
     - #7 Horse: "Animated Rigged Horse With Saddle" by Ayan,
       UID `b08743c2c4734fb98a4e0a2f5767c318`, 32,124 tris, **1 clip**
       — walk+run "really realistic" is UNPROVEN until file is opened;
       single clip may not contain walk/run/jump.
       https://sketchfab.com/3d-models/animated-rigged-horse-with-saddle-b08743c2c4734fb98a4e0a2f5767c318
       Credit: `"Animated Rigged Horse With Saddle" by Ayan — CC BY 4.0`
     - #8 Cow: "Cow" by kenchoo (orig. Zainnaufal),
       UID `4fe2c9d43532498081a30f1794758954`, 29,345 tris, **idle only,
       no walk**. Holstein black/white — needs desi recolour.
       https://sketchfab.com/3d-models/cow-4fe2c9d43532498081a30f1794758954
       Credit: `"Cow" by kenchoo, original by Zainnaufal — CC BY 4.0`
     - Dog (wolf conversion candidate): "Gray Wolf (Northwestern Wolf)
       Rigged, Animated" by Animal Animator,
       UID `747ff8f2e4ca4a4c8df2ae315db97c7b`, **271,240 tris**, 10 clips
       (idle/walk/trot/gallop/sniff/sit/lie/howl/snarl/bite) — heavy
       decimation + fur cards + sandy recolour; may read scary, not gali dog.
       https://sketchfab.com/3d-models/gray-wolf-northwestern-wolf-rigged-animated-747ff8f2e4ca4a4c8df2ae315db97c7b
       Credit: `"Gray Wolf (Northwestern Wolf) Rigged, Animated" by Animal Animator — CC BY 4.0`
   - Per task: **did NOT download new**. Integration (rusty pass, credit
     in CREDITS.md + public/CREDITS.md, old-cow removal same commit)
     can only happen after a logged-in download puts a file in hand.

2. **Targeted tests NOT run — execution-risk blocker.** The clone exec
   result was flagged by a system security notice: do not run/build/
   test/import or run git inside the delivered content without asking
   the user first. This lane therefore did read-only text audit only
   and produced **no PATCH.diff** (no code change was justified, see 3).
   Parent/Ratin: approve running, in `drive86/lane-animals/repo/rebuild`,
   `node --experimental-strip-types src/world/horseRide.test.ts` and
   `... src/world/cropSway.test.ts` (both already in `npm test`), or
   have the integrator run them — claims below are code-read, not
   test-proven this drive.

3. **Horse 60 km/h + Space jump + crop-shake hooks are already in HEAD**
   — no fix needed, verified by reading (not running):
   - `world/horseRide.ts`: `gallop: 16.67` m/s = 60.0 km/h (Shift+W;
     trot 3.2, canter 6.5 sustainable fence-approach gait), ground/
     grade caps (crop/mud/water slower, firm ground keeps 60),
     Space jump `jumpMinSpeed 2.6`, apex ~1.05–1.25 m, airtime
     ~0.93–1.0 s, `jumpClearMax 1.35` fence clearance, jump buffer
     0.40 s, refusal states (slow/ground) instead of dead key,
     gait-law stride table to 16.67 m/s. Wired in `main.ts`
     (`jump: jumpQueued` into ride step). Tests exist:
     `horseRide.test.ts` (860 lines, incl. "Gallop + steer to 60,
     then Space jump through Animals").
   - `world/cropSway.ts` + `main.ts:7287+`: wind sway (one wind dir
     +.92/+.40 matching cloth), live capsule actor for player in
     foot/horse/vehicle mode (radius/strength speed-scaled: horse
     1.8→2.7 m, vehicle 1.9→3.2 m), wake ring (24 player + 6 ambient
     stamps, damped-spring recovery), **ambient lane**: unridden
     horse/buffalo/goat/dog + NPCs part/shake crops (`animals.
     cropActors()` → `disturbCropsAmbient`, nearest body drives
     actor2 uniform), jump-over-sarson = wash not trample, touchdown
     trample burst, crop dust. Tests exist: `cropSway.test.ts` (623 lines).
   - Residual honest gaps (not patched blind): ambient live actor is
     nearest-body-only (second animal gets wake stamps but no live
     parting); all of this is on the **procedural** horse — when #7/H1
     lands, gait timeScale must be re-measured against real clip
     stride, and #7's single clip / H1's missing jump clip decide
     whether jump stays authored.

## Picture-first candidate list (for Ratin, one by one — nothing downloaded)

Carried from drive82/83 (re-verified there 2026-12-23 23:28 GMT;
this lane did not re-open viewers). Full cards:
`drive83/lane03-animals/VIEWER-CARDS.md`.

1. **H1 Western Horse** (vinish.dev, CC BY 4.0, no login) — viewer
   https://vinish.dev/free-3d-models/horses → "Western Horse".
   Saddled, 6 clips Idle/Walk/Trot/Gallop/Graze/Rear, **no jump clip**
   (authored jump), pack 75,905–129,536 tris → decimate ≤20k unproven.
   Credit: `"Western Horse" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
2. **C1 Bull as cow replacement** (vinish.dev, CC BY 4.0) — viewer
   https://vinish.dev/free-3d-models/farm-animals → "Bull" (zebu hump,
   5 clips incl. Walk — beats #8 idle-only; Dairy Cow alternate same page).
   Pack 53,132–118,526 tris. Credit: `"Bull" by vinish.dev …, CC BY 4.0`
3. **D1 German Shepherd → desi dog** (vinish.dev, CC BY 4.0) — viewer
   https://vinish.dev/free-3d-models/dogs → "German Shepherd"
   (6 clips Idle/Walk/Trot/Run/Sit/Bark; Border Collie alternate).
   Pack 62,724–98,201 tris → decimate ≤15k. Sandy recolour; silhouette
   may still read police dog. Credit: `"German Shepherd" by vinish.dev …, CC BY 4.0`
4. **Quaternius Ultimate Animated Animal Pack** (CC0) — fallback only,
   cartoon clash vs rusty theme, no saddle; shown 2026-12-22, unanswered.
   Picture: https://quaternius.com/assets/images/fullres/ultimateanimatedanimal.jpg
5. Kept #7/#8 Sketchfab logged-in download (item 1 above) — parallel
   or replaced by vinish route is Ratin's Q6 call.

Exact questions for parent to ask sequentially (drive83 Q1–Q6):
H1 keep/next? · C1 Bull / Dairy Cow / next? · D1 Shepherd / Collie /
next? · Quaternius fallback or reject? · custom-licence itch horses
(default closed)? · Sketchfab #7/#8 logged-in download still wanted?

## Next
- Parent: run viewer cards 1→6 with Ratin; on any keep, spawn prep
  lane for that one file (download, decimation test, rusty/Rajasthani
  pass, same-angle renders, credits, old cow removed same commit).
- Approve targeted test run (item 2) or integrator runs it.
- No integration/panel/GitHub/purchase in this lane. Gate0 UNPASSED —
  horse feel still judged only when Ratin rides in real Chrome.
