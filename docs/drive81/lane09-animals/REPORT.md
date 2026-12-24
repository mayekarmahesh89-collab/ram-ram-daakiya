# Drive81 lane09 — horse / cow / dog asset route (2026-12-23 22:40 GMT)

Gate0 UNPASSED. Headless != feel. **Nothing downloaded, nothing purchased,
no auth bypass.** Picture-first: every candidate below needs Ratin's picture
verdict before any download. Worked only in this lane dir.

## Worst first — the honest headline

1. **No free candidate meets all of Ratin's bar at once** (realistic, saddled,
   walk+run really realistic, jump, rideable ~60 km/h, rusty/Rajasthani,
   tuk-tuk quality, CC0/CC BY, low tris, no-auth download). Every route
   trades something away — table below says what.
2. **Kept #7 horse / #8 cow are still Sketchfab-auth-blocked** (Drive80
   re-test: HTTP 401 unauthenticated, CC BY 4.0, `isDownloadable:true`).
   Horse `b08743c2c4734fb98a4e0a2f5767c318` 32,124 tris, **1 anim clip only**
   — walk AND run AND jump in one clip is unproven; that is a real risk to
   "walk/run really realistic + space jump" even after a logged-in download.
   Cow `4fe2c9d43532498081a30f1794758954` 29,345 tris, 1 idle clip, no walk.
   Dog conversion wolf 271,240 tris — decimation of a skinned fur-card wolf
   to a street dog is the worst prep job on the list; do not start there.
3. **Best no-auth CC BY route (vinish.dev) is 53k–130k tris per animal** —
   3–6× the ~19k vehicle budget. Skinned-mesh decimation to ~15–20k in
   Blender usually survives on bodies, often breaks ears/tail/mane locks.
   Unproven until Ratin approves a picture and one test decimate is rendered.
4. **Best technical horses are NOT CC0/CC BY** (custom itch licences,
   no-redistribute-asset clause). Public GitHub repo = redistribution risk.
   Listed separately as a decision for Ratin, not as licence-safe picks.
5. Quaternius CC0 horse+bull picture was already shown 2026-12-22 and is
   **unanswered** — re-showing below, not assuming yes. Style is bright
   low-poly cartoon: clashes with rusty theme unless heavily re-paletted,
   and even then silhouette stays toy-like vs the tuk-tuk bar.

## Pictures (show Ratin these first, one by one)

![Quaternius Ultimate Animated Animal Pack — horse, cows, dogs in one frame](https://quaternius.com/assets/images/fullres/ultimateanimatedanimal.jpg)

![Left It Running farm animals (animated GIF preview)](https://img.itch.zone/aW1hZ2UvNTQ1NzU1Ni8zNDIwMTAxNi5naWY=/original/W%2BgZkF.gif)

![Left It Running farm animals sheet](https://img.itch.zone/aW1hZ2UvNTQ1NzU1Ni8zNDIwMTAxMi5qcGc=/original/f2hcKb.jpg)

No direct image URL was returned for vinish.dev / Grab3D / itch Warhorse
pages (3D-viewer / JS pages) — their page URLs in the table ARE the picture
step; do not claim a still was verified for those. Sketchfab kept #7/#8
thumbnails already exist in `drive80/kept-assets/renders/` + contact sheet.

## Candidate table — licence-safe (CC0 / CC BY), free, no purchase

| # | Candidate | Picture / page | Licence + credit | Tris | Anim clips | Rusty/Rajasthani fit + prep |
|---|---|---|---|---|---|---|
| H1 | Vinish **Western Horse** (chestnut, western saddle, blanket, stirrups, bridle/reins) | https://vinish.dev/free-3d-models/horses (viewer) | CC BY 4.0, credit `"Western Horse" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`, no login | pack range 75,905–129,536 ⚠ | Idle, Walk, Trot, Gallop, Graze, Rear (all loop, in place). **No jump clip** | Saddle+blanket closest to rideable; western tack ≠ Rajasthani — recolour blanket to bandhej/maroon-saffron, dust/desaturate coat, worn leather. Decimate + jump must be authored/procedural |
| H2 | Vinish **Bay / Arabian Horse** (unsaddled) | same page | CC BY 4.0 as above | same ⚠ | same 6, no jump | Arabian = desert/Rajasthan-adjacent breed story; needs saddle mesh added (separate CC BY saddle models exist on same site, static) |
| H3 | Quaternius **Ultimate Animated Animal Pack** horse (+cow/bull/dog in same pack) | image above; pack page via https://gamerankreport.com/assets/quaternius-ultimate-animated-animal-pack | **CC0 1.0**, no credit required (credit anyway) | not stated on page — measure after approval; low-poly class | 12+ per animal incl. walk, gallop, jump, attack, death (per directory listing) | Bright cartoon clash ⚠; no saddle. Only candidate with jump+CC0+low tris together. Picture already shown 2026-12-22, unanswered |
| H4 | Grab3D **Arabian Horse** rigged | https://grab3d.com/models/animals/arabian-horse/ | CC0 1.0, no login | **800,000** (light 399,999) ⚠⚠ | Walk, Run, Idle, Canter, Jump; 53 bones | Realistic dapple-grey, no saddle. Tris absurd for browser; rigged-version tris unstated. Reject unless rigged file proves ≤30k |
| H5 | Mint **Saddled Riding Horse** | https://mint.gg/free-3d-models/saddled-riding-horse | CC0 1.0, no account | 19,970 ✓ | **none — static** ⚠ | Right tris/saddle, wrong everything else: rigging+animating from zero = procedural ceiling again. Prop only (tethered horse) |
| C1 | Vinish **Bull** (dark brown, shoulder hump, forward horns, nose ring, 1.5 m) | https://vinish.dev/free-3d-models/farm-animals (viewer) | CC BY 4.0, credit vinish.dev, no login | 53k–74k class ⚠ (shaggy cow 118k) | Idle, Walk, Trot, Gallop, Graze | **Best desi fit found**: hump = zebu silhouette Haryana/Rajasthan actually has. Dust coat, painted horns (Rajasthani cattle decoration), bell. Decimate test needed |
| C2 | Vinish **Dairy Cow** (Holstein B/W, 1.4 m) | same page | CC BY 4.0 | same ⚠ | same 5 | Same recolour problem as kept #8 (Holstein → desi brown/white), but has walk/trot/gallop #8 lacks |
| C3 | Quaternius cow/bull (in H3 pack) | image above | CC0 | unstated, low-poly | 12+ incl. walk/gallop/jump | Cartoon clash; bull variant better than cow for desi read |
| C4 | Left It Running **Cow** (free starter) | images above; https://leftitrunning.itch.io/animated-farm-animals | **CC0**, free starter tier only | 1,700–6,000 ✓✓ | free tier: Idle, Walk, Eat, Call only (Run/Hit/Death = paid tier, excluded) | Chunky toy, bell included; palette-swap texture = easy desi recolour. Quality below tuk-tuk bar, tris excellent |
| D1 | Vinish **German Shepherd / Border Collie** → desi street dog recolour | https://vinish.dev/free-3d-models/dogs (viewer) | CC BY 4.0, credit vinish.dev, no login | 62,724–98,201 ⚠⚠ | Idle, Walk, Trot, Run, Sit, Bark | No Indian pariah dog exists free; Shepherd body + sandy/cream coat + remove collar = closest street-dog read. Better than Labrador #9 in clips (trot+bark+sit), worse in tris |
| D2 | Quaternius dog (Shiba/husky types, H3 pack) | image above | CC0 | unstated, low-poly | 12+ | Cartoon; Shiba curled tail actually reads pariah-like at distance |
| D3 | Grab3D **Golden Retriever / Chocolate Labrador** rigged | https://grab3d.com/models/animals/golden-retriever/ , https://grab3d.com/models/animals/labrador-retriever/ | CC0, no login | **800,000** ⚠⚠ | Walk, Run, Idle, Eat, Sit/Wag | Reject on tris; also pedigree look ≠ street dog. Labrador = the #9 Ratin already wants better than |
| D4 | Left It Running **Dog** | images above | CC0 but **paid tier only** ($5.95 pack) | 1,700–6,000 | 7 clips in paid tier | Excluded: no purchases. Named so nobody re-finds it as "free" |

## Not licence-safe under the CC0/CC BY rule — decision items only

| Candidate | Facts | Why flagged |
|---|---|---|
| Warhorse Lite (Literock, itch) https://literock-studios.itch.io/warhorse-lite | 9,938 tris ✓, saddle socket + stirrup bones, idle/walk/canter/rear, **no gallop/jump in free tier**, Meshy-generated base | Custom licence: free commercial use, no re-upload/resell of asset. Public repo shipping the GLB may breach it. Needs Ratin + licence call |
| Soresa low-poly horse (itch) https://soresa-assets.itch.io/free-stylized-mounts | 6,032 tris ✓, saddled, seat bone, idle/walk/trot/gallop/graze/**jump**/rear/hit/death | Same custom-licence issue; low-poly stylised vs rusty realism |
| Shared World Props horse+cow (itch) https://bitwisegaming.itch.io/shared-world-props | saddled horse 10 clips, cow 9 clips, GLB, free | Custom licence + AI-generated origin stated; feet sink cm in walk (author's own note) |
| Polyfork saddled horse | 2,998 tris, node-pivot legs (no skin/clips) | Page failed execution-risk/prompt-injection check in this lane — plain-read only, nothing followed/downloaded. Node-rig gait = procedural, below bar anyway |

## Recommendation (for Ratin's picture verdict, in order)

1. **Show H1 Western Horse + C1 Bull + D1 Shepherd (vinish viewers) first.**
   One source, one credit line, real gaits incl. gallop/trot, no login —
   unblocks the Sketchfab 401 without bypass. Accept: decimation test +
   authored jump + Rajasthani recolour are the price.
2. **Re-show H3/C3/D2 Quaternius picture** (above) as the CC0/low-tris
   fallback set — but say plainly it is cartoon and clashes; his 2026-12-22
   silence is not a yes.
3. Keep #7/#8 Sketchfab route alive in parallel: logged-in Chrome download
   by parent/Ratin is still the only path to the exact animals he kept;
   on arrival, verify #7's single clip actually contains walk+run before
   promising ride feel.
4. Do not spend prep on the 271k wolf→dog conversion or 800k Grab3D meshes.

## Gait / ride integration plan (kept #7 or H1, once a file is approved+in hand)

**Asset prep gate (before code):** parse GLB (tris, bones, clip names/durations,
root motion vs in-place, facing, ground Y, saddle/seat bone or Chest/Spine
bone name); render front/side/back/3-4 + walk/run/jump frame strips; decimate
skinned mesh in Blender to ≤20k with weight preservation, re-render same
angles — ears/tail/mane/saddle are the failure points; Rajasthani pass:
desaturate+dust coat, maroon/saffron saddle blanket with bandhej-ish pattern,
worn brown leather, brass bell, painted forehead mark optional. Credit line
into CREDITS.md + in-game credits. Remove older cow mesh when C1/#8 lands.

**Gait state machine (speed-driven, no root-motion sliding):**
- Bands: idle/graze 0 · walk ~1.6 m/s (5.8 km/h) · trot ~3.5 m/s ·
  canter ~6 m/s · gallop up to **16.7 m/s = 60 km/h** as brief top end with
  stamina drain + heavy breathing audio, sustainable gallop ~11–12 m/s.
- Clip timeScale = actualSpeed / clipStrideSpeed (measure stride length ×
  cycle rate per clip at prep; e.g. LeftItRunning-style readme speeds).
  Crossfade 0.25–0.4 s between gaits, phase-align footfalls where clips allow.
- Acceleration/turning like a vehicle with mass: accel falls with speed,
  turn radius grows with speed (no pivot turns at gallop), lean into turns,
  head/neck counter-bob from clip, slope pitch align, mud/water/crop drag
  caps gait (canal = walk-out with torque struggle, not stuck-forever).
- Hoof dust puffs + footfall sounds triggered on clip footfall phase, volume/
  pitch by gait and surface (dirt/road/grass/water); crop shake radius at gallop.

**Jump (Space):** only from canter/gallop (walk/trot Space = rear/paw or
refuse with head-toss). If no jump clip (H1/#7 risk): authored jump =
procedural root parabola + pose blend (gather → tuck → extend → land) over
0.7–0.9 s, clearance scaled by speed, fence/hedge height check so a clean
jump clears, a slow one clips and stumbles (speed loss, camera shake, rider
lurch) — never ghost through. Landing: dust burst, grunt, gait resumes at
canter. Rider stays seated through arc (seat-bone parenting, below).

**Rider:** mount prompt at horse side (same key family as vehicles), mount/
dismount anim or 0.6 s blend; hero parented to saddle/seat bone (H1: Chest/
Spine bone + offset per author guidance; Warhorse-style socket if that route
is ever chosen) with seated pose — thighs along barrel, feet in stirrups,
hands to reins (IK or authored pose checked from side/back screenshots,
seated hero must be VISIBLE — known current flaw in vehicles), pagdi/satchel
bounce secondary motion. Camera: GTA-style follow, wider FOV kick at gallop,
no angle-snap near fences/bridge. Collision: capsule vs houses/fences/people
(horse refuses/veers, NPCs scatter, cow/dog flee radius), never walk-through.

**Cow/dog ambient:** cow graze→walk→graze loop on fixed village routes,
tail/ear flicks in idle, blocks road briefly then ambles off (horn/bell
audio), dog trot-follow courier at distance, sit+bark at strangers, sleep
in shade; both flee vehicle/horse approach. Old cow removed same commit.

**Proof required before claiming feel:** worst-first screenshots (seated
rider side/back, gallop foot contact, jump mid-arc over fence, cow/dog in
rusty street frame with tuk-tuk for theme), speedometer-vs-clip stride check
(no foot skating at 60 km/h), FPS note labelled headless, Gate0 only when
Ratin rides it in real Chrome.

## Blockers / next actions for parent
1. Ratin picture verdicts: H1/C1/D1 viewers, H3 Quaternius re-show, and
   whether custom-licence Warhorse/Soresa route is acceptable at all.
2. Sketchfab logged-in download of kept #7/#8 remains parent/browser work;
   verify #7 clip contents on arrival.
3. One skinned-decimation test (vinish-class 75k→20k) only after picture
   approval — that result decides if route 1 is real.
