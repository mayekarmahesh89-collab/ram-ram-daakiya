// spawnGuard.test.ts — Drive63 lane03 P1-7: 1-9 spawn placement
// guard. Indoor / prop / water / mud / slope candidates must never
// receive a gaadi; the search relocates to nearest valid open
// ground or refuses with the real reason.
// Run: node --experimental-strip-types src/world/spawnGuard.test.ts
declare const process: any;
import { spawnGroundBlock, searchSpawnPose, spawnRelocatedMsg,
  spawnRejectMsg, spawnRouteEdgeDist } from './spawnGuard.ts';
import { canalCentreZ } from './height.ts';
import { PARKED_SEED } from './fleet.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
// Mirror of main.ts FOOTPRINT (main owns the table; keep in sync).
const FP = {
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 },
  bus: { half: 3.6, r: 1.25 }, ptruck: { half: 2.7, r: 1.22 },
  thar: { half: 1.1, r: .96 }, rpickup: { half: 1.35, r: 1.02 }, willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 }, // Drive95
} as const;

// --- indoor: every enterable building centre is 'building', even
// for the smallest vehicle (cycle fitting between wall segments) ---
chk('haveli interior blocked (pickup)',
  spawnGroundBlock(-2, 38, 0, FP.pickup) === 'building');
chk('haveli interior blocked (cycle)',
  spawnGroundBlock(-2, 38, 0, FP.cycle) === 'building');
chk('house-a-ne interior blocked (cycle)',
  spawnGroundBlock(15, 50, 0, FP.cycle) === 'building');
chk('dakghar interior blocked (bike)',
  spawnGroundBlock(-18, 44, 0, FP.bike) === 'building');
// Under the eaves/veranda strip is still the building footprint:
// house-b-s (0,-53, rotY 0) visual hd 4.742, wall face z=-49.46;
// a pickup centred 1m clear of the wall still overlaps the OBB.
chk('under-eave strip blocked (pickup)',
  spawnGroundBlock(0, -48.4, Math.PI / 2, FP.pickup) === 'building');

// --- water / mud / slope ---
const canalZ = canalCentreZ(20);
chk('canal centre is water',
  spawnGroundBlock(20, canalZ, 0, FP.pickup) === 'water',
  spawnGroundBlock(20, canalZ, 0, FP.pickup) ?? 'null');
chk('johad centre is water',
  spawnGroundBlock(20, 40, 0, FP.tractor) === 'water');
chk('canal inner bank (dry surface, silt) is mud',
  spawnGroundBlock(20, canalZ + 3.3, Math.PI / 2, FP.cycle) === 'mud',
  spawnGroundBlock(20, canalZ + 3.3, Math.PI / 2, FP.cycle) ?? 'null');
chk('johad clay shore is not open ground',
  spawnGroundBlock(20, 33.5, Math.PI / 2, FP.pickup) !== null);
chk('canal bank cross-slope blocked',
  spawnGroundBlock(20, canalZ + 4.4, 0, FP.truck) !== null,
  spawnGroundBlock(20, canalZ + 4.4, 0, FP.truck) ?? 'null');

// --- open ground stays spawnable (no gratuitous refusal) ---
chk('pucca road open', spawnGroundBlock(0, 65, Math.PI / 2, FP.truck) === null);
chk('culvert deck open (not water)',
  spawnGroundBlock(2, 0, 0, FP.pickup) === null,
  spawnGroundBlock(2, 0, 0, FP.pickup) ?? 'null');
chk('bridge deck open', spawnGroundBlock(95, 0, 0, FP.pickup) === null);
chk('open field open', spawnGroundBlock(30, 18, 0, FP.pickup) === null);
chk('spawn clearing open',
  spawnGroundBlock(-16.2, 54, Math.PI, FP.pickup) === null,
  spawnGroundBlock(-16.2, 54, Math.PI, FP.pickup) ?? 'null');
chk('non-finite candidate blocked',
  spawnGroundBlock(NaN, 0, 0, FP.pickup) === 'blocked');

// --- search: valid candidate returned untouched ---
{
  const s = searchSpawnPose(0, 65, Math.PI / 2,
    (x, z) => spawnGroundBlock(x, z, Math.PI / 2, FP.pickup));
  chk('open candidate untouched', !!s.pose && !s.relocated && s.dist === 0
    && s.pose.x === 0 && s.pose.z === 65 && s.fromBlock === null);
}
// --- search: water candidate relocates to dry open ground ---
{
  const s = searchSpawnPose(20, canalZ, 0,
    (x, z) => spawnGroundBlock(x, z, 0, FP.pickup));
  chk('canal spawn relocates, reason water', !!s.pose && s.relocated
    && s.fromBlock === 'water' && s.dist > 0 && s.dist <= 16,
    JSON.stringify(s));
  chk('relocated pose is itself valid open ground', !!s.pose
    && spawnGroundBlock(s.pose.x, s.pose.z, 0, FP.pickup) === null);
}
// --- search: indoor + LOS (on-foot) refuses, never teleports
// through the wall into a gaadi outside ---
{
  // classify mirrors main.ts on foot: ground guard + LOS accept
  // (here: no candidate outside the haveli footprint is reachable).
  const classify = (x: number, z: number) =>
    spawnGroundBlock(x, z, 0, FP.pickup)
    ?? (Math.abs(x + 2) > 8.25 || Math.abs(z - 38) > 3.78
      ? 'blocked' as const : null);
  const s = searchSpawnPose(-2, 38, 0, classify);
  chk('indoor on-foot spawn refused, reason building',
    s.pose === null && s.fromBlock === 'building', JSON.stringify(s));
  chk('indoor reject HUD names the house + key',
    spawnRejectMsg(s.fromBlock, false).includes('Ghar ke andar')
    && spawnRejectMsg(s.fromBlock, false).includes('1-9'));
}
// --- search: prop disc (main.ts poseClear half, injected) ---
{
  const px = -12.5, pz = 52; // crate spot, PROP_SPOTS
  const classify = (x: number, z: number) =>
    spawnGroundBlock(x, z, 0, FP.pickup)
    ?? (Math.hypot(x - px, z - pz) < 2 ? 'prop' as const : null);
  const s = searchSpawnPose(px, pz, 0, classify);
  chk('prop spawn relocates clear of the prop', !!s.pose && s.relocated
    && s.fromBlock === 'prop'
    && Math.hypot(s.pose.x - px, s.pose.z - pz) >= 2, JSON.stringify(s));
  chk('prop relocated HUD is honest',
    spawnRelocatedMsg('pickup', s.dist, s.fromBlock).includes('pickup')
    && spawnRelocatedMsg('pickup', s.dist, s.fromBlock)
      .includes(Math.round(s.dist) + 'm'));
}
// --- search: nearest ring wins (no far teleport) ---
{
  const s = searchSpawnPose(0, 0, 0,
    (x) => x >= 5 ? null : 'blocked' as const);
  chk('nearest valid ring chosen', !!s.pose && s.dist === 6,
    JSON.stringify(s));
  const none = searchSpawnPose(0, 0, 0, () => 'water' as const);
  chk('nowhere valid = refuse with reason',
    none.pose === null && none.fromBlock === 'water');
}
// --- route preference is a nudge, not a teleport ---
chk('route edge dist 0 on road, >0 deep field',
  spawnRouteEdgeDist(0, 65) === 0 && spawnRouteEdgeDist(30, 18) > 5);
// --- boot seed fleet: every seed spot reaches valid ground within
// search range (sedan/bike sit ~0.1m off a visual OBB and the lorry
// on mud today; they relocate a few metres, never vanish) ---
for (const seed of PARKED_SEED) {
  const fp = FP[seed.id as keyof typeof FP];
  const s = searchSpawnPose(seed.x, seed.z, seed.heading,
    (x, z) => spawnGroundBlock(x, z, seed.heading, fp));
  chk(`seed ${seed.id} reaches valid ground`, !!s.pose && s.dist <= 16,
    `from=${s.fromBlock} dist=${s.dist}`);
}
// --- HUD copy: every reason named, coarse uses touch button ---
const REASONS = ['building', 'water', 'mud', 'slope', 'prop', 'blocked'] as const;
for (const r of REASONS) {
  chk(`reject HUD ${r}`, spawnRejectMsg(r, false).includes('1-9')
    && spawnRejectMsg(r, true).includes('🚗'));
}
chk('water reject HUD names paani',
  spawnRejectMsg('water', false).includes('Paani'));
chk('relocated HUD names paani + distance',
  spawnRelocatedMsg('truck', 7.5, 'water').includes('paani')
  && spawnRelocatedMsg('truck', 7.5, 'water').includes('8m'));

// --- main.ts wiring guards ---
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  for (const [name, needle] of [
    ['spawnGuard imported', "from './world/spawnGuard'"],
    ['poseClear ground guard', 'spawnGroundBlock(x, z, heading, fp)'],
    ['poseClear animal guard', 'animals.colliders()'],
    ['findClearPose ring search', 'searchSpawnPose(x, z, heading, classify)'],
    ['switchVehicle reject HUD', 'spawnRejectMsg(spawnInfo.fromBlock, COARSE)'],
    ['switchVehicle relocated HUD',
      'spawnRelocatedMsg(id, spot.dist, spot.fromBlock)'],
  ] as const)
    chk(`main.ts wiring: ${name}`, main.includes(needle));
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
