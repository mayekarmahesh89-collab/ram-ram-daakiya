# Ram Ram, Daakiya!

A Haryana-themed delivery game set in Sarsonpur, inspired by
messenger.abeto.co — timed deliveries, mini-games, unlocks, and
walking / cycle / tractor / scooter / auto / car / truck / bus travel
in a flat village world.

## Clone and work (current build: Drive127+walkfix)

Everything needed is in this repo, including all 27 binary GLB models
in `rebuild/public/assets/` (hero, NPCs, vehicles, horse, cow, camel,
dog, houses, dakghar). There are no separate .gltf/.bin/.obj/.fbx,
texture or audio files in the current build: textures are embedded in
the GLBs or generated procedurally in code, and audio is procedural
WebAudio in code.

```bash
git clone https://github.com/mayekarmahesh89-collab/ram-ram-daakiya.git
cd ram-ram-daakiya/rebuild
npm install
npm run dev      # play in browser (Vite dev server)
npm test         # full test chain (Gate0 trace + suites)
npm run build    # credits gate + typecheck + Vite build to dist/
node bundle.mjs  # single-file zero-fetch bundle with GLBs inlined
```

Asset credits and licences: see `rebuild/CREDITS.md` (27/27 credited).
Please keep credits intact when reusing models.

## Layout

- `rebuild/` — current game: Vite + TypeScript + Three.js source
  (`src/`), tools/tests (`tools/`, `scripts/`), models
  (`public/assets/*.glb`), `bundle.mjs` single-file bundler.
- `game/` — older playable source snapshot.
- `docs/` — design briefs, audits, research notes.

## Status

Core-perfection pass in progress (Drive178 master plan): passenger-seat
steering-wheel duplication, Willys tyre spirals, Tacoma rendering,
acceleration/FPS governor. Gate0 passes only when the owner drives a
labelled build in real Chrome and says so. Live multiplayer needs an
external realtime relay; the current build is a static artifact.
