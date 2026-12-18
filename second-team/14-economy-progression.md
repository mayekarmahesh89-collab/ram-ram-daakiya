# Team B 14/15 — Economy / progression (GTA missions, rewards, unlocks, garages, house, save, anti-grind)

Audited: live scene in `ts-spaces/haryana-delivery-game/index.html` (r49-era, 17,912 lines).
**No main-file edits made** (other experts own it this shift).

## Audit — what exists today

| System | Live scene | Legacy scene (`?scene=legacy`, L4357+) |
|---|---|---|
| Missions | 7-step linear `QUESTS` (L14496), `advanceQuest()` L14546 — **no pay, no timer, no stars, no fail/replay** | 7 quests, stars, par, fragile stability |
| Money | **none** — no wallet, no HUD ₹, nothing to buy | ₹40+25★/delivery, challenges `reward/4`, flowers ₹5, events ₹25 |
| Unlocks | **all 7 vehicles open** (`unlocked={...all true}` L14491, Ratin's playtest directive; keys 1–7 summon) | cycle via Sprint, gear cycle at 12★, kurta/pagdi colours |
| Garage / house / customise | none (Mistri workshop + haveli exist as scenery) | colours only; `unlocked` defined twice with different sets (known bug) |
| Save | **none anywhere** — no `localStorage` in the file; refresh = full reset | none |
| After finale | "free roam" toast, nothing to do | festival + results + ranks |

Verdict: the GTA layer Ratin asked for (missions that pay, things to own, a house, a
garage, progress that persists) is **entirely missing from the live build**, and the
legacy economy is unspendable (₹ accumulates, buys nothing). This spec adds it as one
system, calibrated so a single campaign playthrough feels generous and nothing ever
requires grinding.

## Design law (non-negotiable, from Ratin's directives)

1. **Driving is never gated.** All vehicles stay drivable/summonable from minute one
   (playtest directive). Ownership is an *upgrade* (your paint, your mods, garage
   spawn, job bonuses), never a lock. Borrowed = village vehicles; owned = yours.
2. **No grind, no FOMO, no taxes.** No fuel, no repair bills, no rent, no daily-login,
   no RNG loot, no fail-state money loss. Damage is cosmetic; Mistri fixes free.
3. **Every price shows its cost in jobs** ("₹2,500 ≈ 8 daak jobs") and every unlock
   has a **dual path**: buy it with ₹ *or* earn it by a feat (stars/minigame/flowers).
4. **Two currencies only.** ₹ (spendable) + Izzat ★ (reputation, never spent, gates
   prestige *purchases* like haveli/truck — never driving). Score stays arcade-only;
   combo must not multiply money (legacy bug-by-design: combo inflated score only —
   keep it that way).

## Mission structure (GTA-shaped, village-flavoured)

### Story daak (7 missions, keep current chain, add GTA dressing)
Keep the live 7-step chain (shopkeeper→Dadi→cycle→farmer→tractor crates→scooter
papers→auto return) and add per-mission: **briefing card** (who/what/pay/medal
targets), **medals** (🥉 finish · 🥈 under par · 🥇 under par + no bump/fragile
intact), **replay from Dakghar board** for medal upgrades, **skip-after-2-fails**
(there is no hard fail — dawdling still finishes at 🥉), checkpoint restart at the
pickup, not the mission start.

Story payouts (first clear; replay pays medal-upgrade difference only):
`150 · 200 · 300 · 450 · 600 · 800 · 1,200 = ₹3,700` + 1★/mission (🥇 = +1 bonus ★).

### Repeatable work (the post-story economy) — Daak Board at the Dakghar
Generated **3-stop routes** (single A→B legs in a ~320 m village are 30–60 s — too
short to pay fairly; chaining stops is what makes ₹/min honest). Job families, each
unlocked by its story mission but never required:

| Family | Vehicle | Shape | Unlock |
|---|---|---|---|
| Daak Round | any | 3 parcels, 3 NPCs | story 2 |
| Seed & Saamaan | cycle/scooter | fragile, stability matters | story 4 |
| Trolley Haul | tractor | heavy crates, slow = safe, +fragile bonus | story 5 |
| Savaari Fare | auto | passenger, comfort meter (bumps/hard brake drain) | story 7 |
| Mandi Run | pickup/truck | long canal-road route, timed gates | Izzat 10★ |
| Khel (5 minigames + festival) | — | port legacy challenges, first-clear ₹180 avg | per legacy gates |

Board always offers **3 jobs, one per family**, refreshes on completion (no timer).
One family per board is marked **"Aaj ki khaas daak" +20%** — rotating variety bonus,
not a daily.

### Payout formula (one formula, auditable)
```
pay = round5( (45 + 0.5·route_m) · modeMult · (1+fragileBonus) · starMult
              · firstClear(1.5) · repeatDecay(1 / 0.7 / 0.5) · variety(1.2) )
modeMult: foot 1.0 · cycle 1.05 · scooter 1.15 · auto 1.1 · tractor 1.2 · pickup 1.2 · truck 1.25
starMult: 1★ 0.85 · 2★ 0.95 · 3★ 1.05      fragileBonus: 0 or 0.25
```
Worked: 450 m 3-stop cycle round, 3★, varied = (45+225)·1.05·1.05·1.2 ≈ **₹355**
over ~3 min ≈ ₹118/min. **Audit gate: no repeatable job may exceed ₹130/min at par,
median target ₹90–110/min** — if a route sims hotter, lengthen the route, don't cut
the pay (players feel distance, not rates).

## Prices (calibrated against a real campaign, sim-checked)

Campaign income (story ₹3,700 + 5 khel first-clears ~₹900 + 26 flowers ₹260) =
**₹4,860**. That must buy a satisfying bundle on first finish — and it does:
own cycle (600) + own scooter (2,500) + a paint (300) = ₹3,400, ₹1,460 left over.

| Own it | ₹ | ≈ jobs* | Izzat gate | Feat alternative |
|---|---:|---:|---|---|
| Cycle | 600 | 2 | — | win Cycle Sprint (legacy) |
| Scooter | 2,500 | 8 | — | 3★ all story |
| Auto | 4,000 | 13 | 6★ | 20 savaari fares |
| Tractor | 6,000 | 19 | 10★ | 15 trolley hauls |
| Pickup | 8,000 | 25 | 14★ | 10 mandi runs |
| Truck | 12,000 | 38 | 18★ | — (prestige) |
| Mistri shed (garage, 2 slots) | 1,000 | 3 | — | — |
| Dakghar garage (4 slots) | 3,500 | 11 | 8★ | — |
| Haveli garage (7 slots) | 9,000 | 28 | 16★ | — |
| Chhota ghar (own house) | 5,000 | 16 | 8★ | — |
| Haveli wing | 15,000 | 47 | 20★ | — |
| Farmhouse | 30,000 | 94 | 24★ | — (endgame sink) |

\* at ~₹320 average varied job. Full catalogue ≈ ₹79,600 ≈ 250 jobs — that's the
*collection* horizon, not a requirement: nothing gameplay-relevant sits past the
₹5,000 house. Customisation is the cheap, frequent spend: vehicle paint ₹150–300,
kurta/pagdi ₹50–150 (or legacy feat unlocks — dedupe the double `unlocked` def),
horn/bell ₹100, mods (tyres/engine/brakes, **capped +5% total**, cosmetic-first)
₹400/800/1,500, house decor sets ₹250–2,000, nameplate/plate text ₹200.

**Property income (GTA businesses, anti-idle):** kirana shelf ₹3,000, dairy route
₹5,000, dhaba table ₹8,000 → each accrues ₹40/60/90 per *in-game day* (day = 12 min
played), **capped at 3 days uncollected**, collected in person. ROI ≈ 75 days played
— a flavour bonus (~+8% income), never a money printer, zero offline accrual.

## Garage & house (what ownership actually does)
- **Garage:** owned vehicles park in slots (visible, walk-around), spawn there on
  load, summon-key brings *your* customised one; borrowed village vehicles still
  summon anywhere (law 1) but stock paint/no mods. One tap "sab ghar bulao" returns
  owned vehicles to slots (GTA impound without the fee).
- **House:** start = cot at Dakghar (free). Chhota ghar → haveli wing → farmhouse:
  each is a **save point + wardrobe (kurta/pagdi) + decor slots** (charpai, hookah,
  poster, trophies shelf showing medals/flowers) + nameplate. Customise = paint
  (wall/roof palettes matching the Yadro theme), decor sets, courtyard props
  (neem sapling grows with Izzat). No interior loading screen — porch + one room
  dressed with existing props; keep draw budget (≤ +10 draws, instanced decor).
- **Izzat tiers** reuse legacy `pehchaan()` ranks (Naya Courier → Mela Hero at 24★;
  max earnable ≈ 7 story + 7 gold + 5 khel + 5 flower/feat ≈ 24★ — set Mela Hero
  22★ so 100% isn't required).

## Save system (currently zero — highest-risk gap)
Refresh currently wipes everything; with ownership that becomes unacceptable.
- **Schema** `rrd-save-v1`: `{v, rupees, izzat, story:{idx,medals[]}, jobs:{done,
  byFamily,lastRoutes[]}, owned:{vehicles:{id:{paint,mods}},garage,house,decor[]},
  wardrobe:{kurta,pagdi,unlocked[]}, flowers:[ids], khel:{won[]}, settings,
  player:{pos,yaw,mode}, stats:{playSec,earned,spent}, ts}`.
- **Autosave** on: mission/job complete, purchase, house/garage entry, pause,
  `visibilitychange` hidden. Manual save at house/Dakghar (GTA bed-save flavour).
- **Storage guard:** published-artifact sandbox may block `localStorage` (fetch
  already throws there) — wrap in try/catch, fall back to in-memory + **export/import
  save code** (base64 JSON, copy-paste) in settings. Never crash boot on save parse:
  validate, migrate by `v`, corrupt → fresh save + toast, keep the bad blob under
  `rrd-save-backup`.
- 3 slots, slot picker on title, "naya khel" confirms before overwrite. Playtest
  flag `?rich=1` (₹99,999 + all owned) so Ratin never grinds to inspect anything —
  same spirit as all-vehicles-open.

## Anti-grind rules (enforced, testable)
1. Repeat same route: 100% → 70% → 50% floor; variety +20% always beats repeating.
2. First-clear ×1.5 everywhere (story, khel, each job family tier).
3. No job > ₹130/min at par; best job ≤ 1.3× median ₹/min (sim gate in CI/audit).
4. Story alone affords cycle+scooter+paint; house reachable in ~16 varied jobs
   post-story (~50 min total play) — no wall.
5. Medals/stars never required to progress; 🥉 always completes, pay always > 0.
6. Prices static forever (no inflation), shown as "≈ N jobs" in every shop UI.
7. Relaxed mode: par ×1.6, **pay unchanged** (legacy already promises full stars).

## Implementation order (hooks in live code)
- **P0 (one pass):** wallet + HUD ₹/★ chip; story payouts+medals in `advanceQuest()`
  (L14546) + briefing toast; save v1 + autosave + `?rich=1`; Dakghar board with
  3-stop Daak Round generation reusing `QUESTS` target/marker machinery.
- **P1:** Mistri shop UI (buy/paint/mods, "≈ N jobs" labels), garage slots at
  workshop, owned-vehicle summon vs borrowed, wardrobe port + dedupe colour unlocks.
- **P2:** house purchase/decor/nameplate, property income, savaari/mandi families,
  khel port, medal replay board, export/import save code.

## Acceptance tests
1. Fresh save → finish story (any medals) → wallet ≥ ₹3,700; buy cycle+scooter+paint
   without any repeatable job. 2. Refresh mid-job → story/money/owned intact, job
   cleanly abandoned. 3. Same route ×3 pays 100/70/50%. 4. Sim all board jobs:
   none > ₹130/min at par. 5. `?rich=1` + blocked-localStorage boot both playable,
   no console crash. 6. Borrowed truck still summonable at ₹0, 0★ (law 1).
