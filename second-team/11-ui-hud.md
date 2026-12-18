# Team B 11/15 — UI/UX: GTA minimap, route, mission HUD (r51-ui)

**Implemented** in `game/index.html` as a self-contained appended module
(`r51-ui`, just before `build().catch(...)`, inside the B1 closure so it reads
`player/quest/QUESTS/vehicles/npcs/boxes/camera/camYaw` directly). No existing
function was edited; deleting the module restores r50 HUD exactly.

## Audit finding (before)
Live B1 game had **no minimap and no route at all** (only the legacy scene had
one), no screen-edge mission marker, prompt/toast in centre lanes (r36 moved
them left but at the joystick's height), speedo existed (gta32-12: km/h, gear,
BRAKE/DRIFT tell-tales, handbrake bar, mobile DRIFT button — kept as-is).

## What shipped
- **Circular heading-up minimap**, bottom-left (GTA position), 176px desktop /
  118px coarse (above the joystick) / 104px short-landscape. Canvas 352²,
  redrawn 12 Hz on foot, 30 Hz driving. Draws: fields, dirt core, canal,
  real building footprints (from `boxes[]`), paved/dirt/foot roads with
  casing, POI discs (Chaupal ◆, Dakghar ✉, Vidyalaya ✎, Nahar Pul ≋,
  Dadi ⌂, Khet 🌾), parked-vehicle blips with vehicle emoji, NPC dots,
  pulsing yellow mission diamond (rim-clamped when far), white player arrow,
  rotating **N** rim marker. Zoom: ~57 m across on foot, ~84 m driving.
- **Route line**: Dijkstra over the real road graph (main E–W, N–S x=8,
  west x=−52, ring ±62/±38, galis −26/−12/24/38, lane z=−14; canal crossings
  only at x=8/−52 bridges, x=33 foot bridge, x=54 ford, with foot connectors).
  Player/target snap onto their nearest segment as virtual nodes (no
  nearest-node detours). Animated yellow dashes with dark casing on the map;
  distance chip under the map shows **route metres**, not crow-flies.
  Recomputed only when player/target move >2 m. Verified in Node:
  spawn→shop 58 m straight along main road; chaupal→farmer 81 m via x=8
  bridge; SE house→shop 69 m via foot bridge; no segment crosses the canal
  away from a crossing (asserted in the test).
- **Screen-edge mission marker**: `◆ NN m` pill clamped to a safe rect when
  the target is off-screen or behind; hidden when on-screen or <7 m away.
- **GTA area name** bottom-right (Chaupal / Dakghar·Kirana / Vidyalaya Gali /
  Nahar·Pul / Dakshin Khet / Paschim Gali / Ring Road / Sarsonpur), fades
  after 3.4 s, sits above the speedo while driving, bottom corner on foot.
- **No centre clutter**: prompt/toast/camera-hint moved to a left lane above
  the minimap (above joystick+map on touch; right of map in short landscape).
  Centre of screen is clear in every layout. Prompt's leading `E` is wrapped
  in a keycap (`<kbd>`) without touching `updatePrompt`.
- **Enter-house prompt hook**: houses have no interiors yet, so nothing is
  faked. When the interiors team registers
  `window.__RRD_ENTERABLES=[{x,z,r,label}]`, ⌂ blips appear on the minimap
  and `E — <label> andar jao` shows in the prompt lane automatically.
  Vehicle-enter prompts already existed (mountable = yellow highlight) and
  now sit in the left lane with keycap.
- Hidden during dialogue/title (`body.dlgOn/titleOn`) and with `?hud=0`.
  QA hook: `window.__r51={route, nodes, state()}`.

## Layout map (no overlaps by construction)
| Zone | Desktop | Touch portrait | Short landscape |
|---|---|---|---|
| Objective | top-left | top stack | top-left |
| Vehicle picker | top-right | top stack | top-right |
| Minimap | bottom-left 176 | above joystick 118 | above joystick 104 |
| Prompt/toast/hint | left lane above map | left lane above map | right of map |
| Speedo | bottom-right | above thumb buttons | above thumb buttons |
| Area name | above speedo / BR corner | above speedo | above speedo |
| Edge marker | safe rect, centre-free | same | same |

## Follow-ups for director / other experts
1. Bigger map (new directive): add new roads to `SEGS` in r51-ui (one line
   each) — graph, route and minimap update automatically. Same for new POIs.
2. Interiors team: register `__RRD_ENTERABLES` (above) — prompt+blips free.
3. Missions team: multi-stop missions can call `__r51.route(x,z,tx,tz)` for
   leg distances; marker currently follows `QUESTS[quest.idx].target()`.
4. Real-device check still owed: minimap legibility at 118px on a phone,
   prompt lane height on small portrait (toast bottom 326px is high but
   left-only; centre stays clear).
