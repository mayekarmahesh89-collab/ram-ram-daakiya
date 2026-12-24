# Drive83 lane10 — heavy combined verify (bus/ptruck)
Gate0 UNPASSED; headless traces != feel/FPS/sound, Ratin Chrome decides.
Base aecf6a8 (STATE freeze snapshot; integrator tree untouched, had moved
to 6a14a98 clean at 23:29 check). Scratch drive83/lane10-heavy/repo commit
b4b3878. No panel/GitHub/label/downloads. No flag fired in this lane.
PATCH.diff vs aecf6a8: drive82 lane10 patch applies CLEAN, byte-identical
modulo index lines (17,075 B, text-only; GLB restamps in scratch commit).
Lane10 numbers were NOT in aecf6a8 (bus 88/3.2/.76, ptruck 82/3.4/.78,
FOOTPRINT 3.6/2.7, old CREDITS slugs) — patch still needed in full.

## Worst first
1. **Capsule corner clip .32->.51m tradeoff stands (bus AND ptruck).**
   Shrink kills invisible nose/tail wall (bus +.29->+.01m/end, ptruck
   +.26->.00) but round capsule ends let body corner visually overlap a
   house corner .51m diagonally before contact (was .32 bus/.33 ptruck);
   side scallop improves .084/.086->.070m, width exact. Fleet pattern,
   not new. Corner-kiss frame NOT shot: load1 5.41-8.47 during lane
   (gate load1<2). Shot plan for integrator/tester at low load: bus +
   ptruck each, crawl 3kmh diagonal nose-corner into house corner,
   chase + top-down, shadows ON, timestamped; pass = no visible
   body-through-wall >~.2m at contact frame; if kiss-through seen,
   fix = corner circles in footprintOffsets (collision owner).
2. **PIN ACCEPT OWED (explicit, not silent): steering-loose cruise
   bus 50->44, ptruck 50->48** (in PATCH, steering-loose.test.ts:26-31).
   Grip cut makes R44.5@50 kachcha honestly brake-for-curve. Accept =
   laden bus/ptruck brake for dirt curves. Integrator/Ratin sign or park.
3. **Drift x grip-cut: measured, flip premise ABSENT at aecf6a8.**
   Counter-hold probe (launch50, W+A+Space 1.2s, counter+W+Space 5s):
   bus beta0 -1.1->beta5 +7.3 (base) vs +0.1->+7.3 (lane10), bleed
   23.0->23.6kmh; counter -.45 beta5 +4.1->+4.0; ptruck beta5 +7.4->+7.3,
   bleed 25.8->26.2. Grip cut does not worsen counter-hold here — BUT
   bus drift onset beta ~0 at this base (driftGain .15, rearDrop .40;
   lane05's .28/.72 not in aecf6a8), so lane01's beta+11.8->-10.2 flip
   does not reproduce and this says nothing about that base.
   Combined measurement only (lane01 bus candidate capK.22/capQ.35/
   capSlope-.18/counterFloor.45 on top of lane10, then reverted, NOT
   in PATCH): numbers IDENTICAL to lane10-only (beta5 +7.3/+4.0) — cap
   never binds at beta~0. Not a claim candidate works or fails; lane01
   lane must probe on reconciled lane05 base. Lorry/truck controls
   unchanged (beta5 +12.9/+13.1, bleed 2.0/2.7).
4. **CREDITS: 5 text places + GLB restamp, proven.** Slugs "Indian State
   Transport Bus" + "Rusty Old Pickup Truck" (Mint CC0; ptruck line
   already correct) now in CREDITS.md, public/CREDITS.md, index.html,
   tools/credits-gate.mjs META, tools/restore-glb-credits.py META
   (1 hit each per slug per file). Pre-restamp: restore --check 13/15,
   credits-gate FAIL 7 (bus/rpickup copyright+title+source, rpickup
   modifications) — by design. Integrator MUST run
   `python3 tools/restore-glb-credits.py public/assets public/assets`
   on final assets: proven here -> 15/15, credits-gate PASS 21/21,
   only bus.glb/rpickup.glb bytes change. (Drive82 said gate fails
   "18 ways" on its base; at aecf6a8 it is 7 — same restamp need.)
5. Brake param not pure m/s2 (60-0 already 24.1m bus pre-patch); judge
   delta. maxKmh bus 88->84 untestable in 20s probe (top20s 65.5->65.3);
   governor value is spec-table only until longer run/Chrome.

## Verified numbers before -> after (probe.mjs, probe-before/after txt)
bus gripG .76->.62 (rollover .82g), brake 3.2->3.7, maxKmh 88->84,
FOOTPRINT half 3.6->3.31 r1.25; ptruck .78->.66 (.75g), 3.4->3.8,
maxKmh 82 keep, half 2.7->2.44 r1.22. radiusFull 32/30, driftGain
.15/.20 untouched.
| | bus | ptruck |
|---|---|---|
| 0-40 / 0-60 | 9.43/17.43 -> 9.45/17.50s | 7.87/14.42 -> same |
| 60-0 brake | 24.1m/3.00s -> 21.8m/2.73s | 22.9/2.85 -> 20.8m/2.62s |
| R44.5 need/fullR/lat | @44 .60/31.3/.49g -> .63/32.9/.46g | @48 .58/30.6/.59g -> .61/32.8/.55g |
| full-lock R@10 | 10.53 -> 10.42m | 7.61 -> 7.53m |
| capsule len vs body | 9.70 vs 9.11 -> 9.12 | 7.84 vs 7.32 -> 7.32 |
All match drive82 lane10 exactly on the new base. Heavy preserved:
bus still slowest accel/brake class; curve lat .46g vs grip .62.

## Tests (targeted, scratch; full npm = integrator)
steering-margin PASS, steering-loose PASS (after pin rebase #2),
drive79Bus PASS (needs node_modules — absent in fresh clone, symlinked
lane06 scratch's for the run, removed after; first rc1 was missing
'three', not lane-caused), brakeFadeGears PASS, drift79 PASS,
credits-gate PASS 21/21 post-restamp, restore --check 15/15.
Files: vehicles.ts, main.ts FOOTPRINT, steering-loose.test.ts,
CREDITS.md x2, index.html, credits-gate.mjs, restore-glb-credits.py
(+bus/rpickup GLB restamps in scratch commit, excluded from PATCH.diff).
