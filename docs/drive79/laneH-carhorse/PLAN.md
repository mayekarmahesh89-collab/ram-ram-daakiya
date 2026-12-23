# Drive79 Lane H — cars better/faster/realistic + horse very realistic
Base f62b966 (Drive75) + Drive78 lane09 (animals/horse) + lane11
(sedan/bike trim/rim) applied as prerequisite commit b99ac6d in lane
clone; PATCH.diff = Lane H only, applies AFTER lane09+11.
Gate0 UNPASSED; headless != feel/FPS/sound; Opus 5.5 NOT run.
No downloads/purchases/panel/GitHub/label. Picture-first: no new assets.
Parallel lanes own accel (laneA) + steering (drive78 02/05): Lane H
does not touch vehicles.ts gearAccel/maxKmh/steer to avoid conflicts;
measures + pins sedan/bike/Tacoma numbers instead.
1. Audit remaining Digiboy palette cells (seat/glass) by UV sampling
   shipped GLBs; fix near-black/dead-map-white family like lane11.
2. Tacoma present: seed spot + label + suppression law verified/pinned.
3. Horse: audit footfall sequence/body bob vs suspension phases;
   fix measurable COM-bob flaw; honest procedural ceiling.
4. New drive79LaneH.test.ts pins; targeted tests + tsc; screenshots
   if harness allows (SwiftShader framing only).
