# Drive76 canal lane07 alone — plan (before code, 2026-12-23)
Base Drive75 f62b966 (hidden_files/drive75/repo, clean). Scratch ONLY
hidden_files/drive76/canal/repo. NO panel, NO GitHub. Gate0 UNPASSED;
headless != feel. Opus 5.5 NOT run.
Task: Drive71 lane07 canal ALONE (parked conditional, drive73 parked
report §4): double grade feedforward + S-brake creep trap.
1. Clone base at f62b966 into scratch; baseline matrix BEFORE patch
   (canal/truck/trace/porch list below) to prove base state.
2. Apply drive71/lane07-canal/PATCH.diff alone. Expect package.json
   test-chain conflict only (hand-merge: add drive71CanalReverse once,
   remove none); vehicles.ts offset-only. Any other conflict = stop.
3. Re-run FULL matrix after: drive71CanalReverse, drive70CanalBank,
   drive68CanalReverse, canalTorque, canalTraverse, water-escape,
   water, stall, gate0-water-brake, drive65SuspensionCanal, recovery,
   truckTorque, truckThrill, drive69Truck, drive68Truck,
   truckTapGear, burnout, drive72Porch, trace, tsc --noEmit.
   Plus braking-adjacent: brakeFadeGears, steering-loose (bike lat-g
   in base), drive72Physics, drive72Speed.
4. If matrix green: full npm test once. Commit scratch only.
   If red: diagnose alone-vs-base interaction, fix minimally in
   scratch or report blocker; never waive a pin silently.
