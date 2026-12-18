# Ram Ram, Daakiya!

A Haryana-themed cozy delivery game set in Sarsonpur, inspired by
messenger.abeto.co — timed deliveries, mini-games, unlocks, and
walking / cycle / tractor / scooter travel in a flat village world.

## Layout

- `game/` — playable source snapshot: `index.html` (self-contained game),
  `space.json`, and `assets/` (three.js + approved art + 3D models).
  Open `game/index.html` in a browser to play.
- `docs/` — design briefs, audits, and research notes (`GOAL.md` is the
  running goal guide).
- `tools/sync-from-space.sh` — re-sync `game/` from the Muse space where
  builds ship, then review `git status` and commit.

## Not in this repo (on purpose)

- `free-assets/` (~340 MB of third-party CC0 packs) — re-downloadable,
  licences kept with the packs locally.
- `messenger-reference/` — screenshots of messenger.abeto.co used as
  reference; not our art.
- Space runtime build/audit output (`.space-build*`, `audits/`).

## Status

Feel pass in progress: character idle, relighting, camera, per-vehicle
physics, true-3D hand-drawn-style assets. Live multiplayer needs an
external realtime relay; the current build is a static artifact.
