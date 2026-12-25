// Drive75 integrator: Tacoma spawn/HUD + sedan reeds regression.
// Boot seated in a fresh pickup must not suppress the seeded village
// Tacoma; HUD must name it; seeded relocation must never land wet.
// Run: node --experimental-strip-types src/world/drive75Seed.test.ts
export {};
let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
// @ts-ignore node builtin in test
const { dirname, join } = await import('node:path');
// @ts-ignore node builtin in test
const { fileURLToPath } = await import('node:url');
const here = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(join(here, '..', 'main.ts'), 'utf8');

import { PARKED_SEED, PARKED_MAX, shouldSeed, vehicleLabel }
  from './fleet.ts';
import { seedDryBlock, spawnGroundBlock } from './spawnGuard.ts';
import { BUILD_LABEL } from '../ui/hud.ts';

const FOOT: Record<string, { half: number; r: number }> = {
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 },
  bus: { half: 3.6, r: 1.25 }, ptruck: { half: 2.7, r: 1.22 },
  thar: { half: 1.1, r: .96 }, rpickup: { half: 1.35, r: 1.02 }, willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 } }; // Drive95 // mirror main.ts FOOTPRINT

// Tacoma: hero boots driving a NON-seeded pickup -> seed village one.
ok(shouldSeed('pickup', [], { id: 'pickup', seededUid: false }),
  'boot pickup does not suppress seeded Tacoma');
ok(!shouldSeed('pickup', [], { id: 'pickup', seededUid: true }),
  'hero driving seeded Tacoma suppresses duplicate');
ok(!shouldSeed('pickup', [{ id: 'pickup', seeded: true }], null),
  'seeded parked Tacoma suppresses');
ok(shouldSeed('pickup', [{ id: 'pickup', seeded: false }], null),
  'player own parked pickup coexists with seeded');
ok(shouldSeed('sedan', [], { id: 'pickup', seededUid: false }),
  'other types seed while hero drives pickup');
ok(!shouldSeed('sedan',
  Array.from({ length: PARKED_MAX }, () => ({ id: 'cycle' as const })), null),
  'PARKED_MAX cap respected');
for (const s of PARKED_SEED)
  ok(shouldSeed(s.id, [], { id: s.id, seededUid: false }),
    `boot-driven ${s.id} does not suppress its seed`);

// HUD naming + label.
ok(vehicleLabel('pickup') === 'double-cab pickup', 'pickup label de-badged');
ok(mainSrc.includes('vehicleId: vehicleLabel(v.id)'),
  'main HUD passes vehicleLabel, not raw id');
ok(BUILD_LABEL === 'Drive127+walkfix', 'build label Drive127+walkfix');
ok(mainSrc.includes('shouldSeed(spot.id, parked, heroSeed)'),
  'seed loop uses shouldSeed');
ok(mainSrc.includes('seedDryBlock(cx, cz, spot.heading'),
  'seed loop dry accept gate wired');

// Sedan reeds: old relocated pose is wet under dry gate (but passed
// the old spawn gate — that was the bug); every authored seed is dry.
ok(spawnGroundBlock(14.2, 32.7, Math.PI / 2, FOOT.sedan) === null,
  'old gate passed wet reeds pose (bug repro)');
ok(seedDryBlock(14.2, 32.7, Math.PI / 2, FOOT.sedan) !== null,
  'dry gate rejects johad reeds pose');
const sedan = PARKED_SEED.find(s => s.id === 'sedan')!;
ok(sedan.x === 8 && sedan.z === 26, 'sedan authored south-west/dry');
for (const s of PARKED_SEED)
  ok(seedDryBlock(s.x, s.z, s.heading, FOOT[s.id]) === null,
    `authored seed dry: ${s.id} (${s.x},${s.z})`);

console.log(`drive75Seed.test: ${n}/${n} PASS`);
