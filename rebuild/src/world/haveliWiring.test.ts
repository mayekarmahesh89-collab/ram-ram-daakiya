// haveliWiring.test.ts — Drive126: guard INVERTED. The compound is
// wired atomically (registry, camera rooms, inside predicate,
// ladder, testLoop/main imports); this pins the wired state so a
// partial revert fails loudly. Run:
// node --experimental-strip-types src/world/haveliWiring.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { HAVELI } from './buildings.ts';
import { HAVELI_ROOMS, insideHaveli } from './dakghar.ts';
import { ladderByBuilding } from './ladders.ts';
import { COMPOUND, COURTYARD, insideCompoundWorld } from './haveli2.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };
// Registry + camera describe the 16x13 compound.
chk('registry compound hd6.5 cz-3 depth13', HAVELI.hw === 8 && HAVELI.hd === 6.5 && HAVELI.cz === -3 && COMPOUND.z1 - COMPOUND.z0 === 13);
chk('per-room camera clamps wired', HAVELI_ROOMS.length >= 14, `rooms=${HAVELI_ROOMS.length}`);
// Courtyard north half is inside insideHaveli (animal keep-out).
chk('courtyard-north inside insideHaveli + compound', insideHaveli(-2, 31) && insideCompoundWorld(-2, 31));
chk('courtyard rect open-sky spec', COURTYARD.x1 - COURTYARD.x0 === 7 && COURTYARD.z1 - COURTYARD.z0 === 6);
// Back ladder base local (5.5,-10.55) is OUTSIDE the compound,
// against the new back wall; top-out lands on the back roof.
const lad = ladderByBuilding('haveli');
chk('ladder base outside compound', !!lad && lad.baseL[0] === 5.5 && lad.baseL[1] === -10.55 && !insideCompoundWorld(-2 + 5.5, 38 - 10.55));
// Wiring: every runtime consumer imports the compound spec/data.
for (const f of ['src/main.ts', 'src/world/testLoop.ts', 'src/world/animals.ts', 'src/world/dakghar.ts'])
  chk(`wired-or-predicate: ${f}`,
    f.endsWith('animals.ts')
      ? readFileSync(f, 'utf8').includes('insideHaveli')
      : readFileSync(f, 'utf8').includes('haveli2'));
console.log(fail ? `haveliWiring: ${fail} FAIL` : 'haveliWiring: all PASS');
process.exit(fail ? 1 : 0);
