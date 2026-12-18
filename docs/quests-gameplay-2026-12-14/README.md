# Quests / gameplay — Specialist 15/15 (2026-12-14)

Data: `quests.json` · Proof: `validate_quests.py` (run it; asserts the 3-min budget)

## Audit of the current build (`ram-ram-daakiya/game/index.html`)
The loop exists (7 quests, 5 minigames + festival, stars/combo/rupees/flowers/pehchaan)
but is compressed into a ~35 m NPC cluster inside a 320×240 m world:
- All 7 quest carries total **230 m Euclidean**; each carry is 8–21 m = **2–6 s at run speed**.
- `parTime = max(18, dist/3.4 + 10)` → 18 s floor on every leg → **3★ is free**, timer is decoration.
- Scooter + tractor are free from minute one (`nearestVehicle`) → no unlock progression,
  and at these distances vehicles are pointless (mounting costs more than walking).
- Minigames mis-scaled the same way: Cycle Sprint 83 m in 65 s; Bucket 17 m in 75 s;
  Kite (6 catches, spawns ≤38 m, 45 s) is the only hard one, by luck.
- Bugs: `unlocked` colours defined twice with different sets (equipped mustard/indigo end up
  locked); pagdi item not at the pond its dialogue names; Guddu's beacon pinpoints a search
  target; festival ladoos spawn at the baraat mover, possibly across the map; minigame invite
  fires 1.6 s after delivery over the next quest; spill doesn't reset the tiffin choice.

## Design (in quests.json)
**Par from route, never hard-coded:** `par = navmesh_route_m / effective_speed[intended_mode] + 6 s`.
3★ ≤ par (fragile stability ≥45), 2★ ≤ 1.45·par, 1★ = delivered. **No hard timeout fail.**
Timer starts when pickup dialogue closes; pauses in dialogue/pause/minigame. Relaxed = par ×1.6,
spill drain ×0.5, stars unchanged. Effective speeds derive from the coded tops
(run 3.6→3.0, cycle 9.5→7.0, scooter 13.5→10.0 road / 8.5→6.0 soft, tractor 7.2→5.0).

**Proof quest "Teen Daak" (P0 gate, ≤3 min):** Yadro shop spawn →
1. Lassi, Dadi→Tau, 45 m on foot, fragile (sprint spills) — par 21 s
2. Rotis, Raju→Baljeet, 95 m on Raju's loaner cycle over the canal bridge — par 19.6 s
3. Trolley + nut-bolt, Baljeet→Mistri, 120 m driving Baljeet's tractor (earned permission,
   heavy spool/braking/cornering showpiece) + nut-bolt paheli choice — par 30 s
Validator: **137 s** intended modes, **173 s** first-timer (+30% travel, slow reading, mistakes),
171 s walk-only (completes, but cannot 3★ the vehicle legs). Unlocks Cycle Sprint + quest board.

**Campaign:** the existing 7 quests rescaled to 45–180 m carries, intended mode escalating
run → cycle → scooter → search (Guddu, zone ring not pinpoint, fixed 75 s par) → long fragile
scooter leg (tractor = safe 2★ alternative) → cycle finale + baraat. Minigames rescaled
(sprint 320 m/65 s, bucket 85 m/75 s, kite spawns 25–45 m/60 s; stack + kabaddi kept).
**Unlock graph:** own cycle (Sprint win) → tractor permission (Q2) → scooter key (Q3) →
gear cycle + bell at 12★; colours from minigames/flowers deduped. Max 26★; Mela Hero 24→22.

## Integration contract (other specialists)
- **Layout:** place anchors (ids in JSON; Yadro shop = spawn/quest board), parking bays clear of
  NPC colliders, hit `carry_route_m` ±15% **or** accept auto-rescaled par; supply route_m +
  surface segments at runtime.
- **NPC:** ids dadi/tau/raju/baljeet/mistri/kisan/pandit/sarpanch/master/guddu; two-shot dialogue
  per exchange; Guddu wander bounds = search zone.
- **Vehicles:** tops/accel/brake as coded; mount radius 4.2 m = interact radius; stability hooks
  (speed/bump/surface; tractor drain ×0.25).
- **Engine events / save fields:** listed in `quests.json: integration_contract`.

## Acceptance tests
1. `python3 validate_quests.py` passes (budget + pars + minigame feasibility).
2. In-game: proof chain completable ≤180 s by a first-time player following only beacon + prompts.
3. Deliberately dawdling a leg still completes it at 1★; spilling resets only that leg.
4. Scooter/tractor refuse mount before their unlock, with an in-fiction toast.
5. Guddu quest shows a zone, not a pinpoint, until inside 25 m.
