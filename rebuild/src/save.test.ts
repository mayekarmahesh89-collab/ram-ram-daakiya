// Drive32 w23: save storage hardening — purge-throw tolerance,
// future-version latch, quota retry, clearSave completeness.
// Run: node --experimental-strip-types src/save.test.ts
// localStorage is stubbed per case; save.ts reads the global lazily.
export {}; // module scope for tsc (top-level await + no global clash)
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };

class Stub {
  map = new Map<string, string>();
  throwRemove = new Set<string>();
  quotaOnce = false; alwaysQuota = false;
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) {
    if (this.alwaysQuota) throw new Error('quota');
    if (this.quotaOnce) { this.quotaOnce = false; throw new Error('quota'); }
    this.map.set(k, v);
  }
  removeItem(k: string) {
    if (this.throwRemove.has(k)) throw new Error('blocked');
    this.map.delete(k);
  }
}
const stub = new Stub();
(globalThis as any).localStorage = stub;
const { loadSave, writeSave, clearSave, isFutureSaveBlocked, sanitizeBestTimes,
  SAVE_KEY, FALLBACK_KEY, SAVE_VEHICLE_IDS } = await import('./save.ts');
const payload = (x: number) => ({ version: 2, x } as any);
const valid = (x: number, version = 2) =>
  JSON.stringify({ version, x, z: 1, id: 'pickup' });

// 1. throwing legacy purge must not hide a good current save
stub.map.set(SAVE_KEY, valid(7));
stub.throwRemove.add('daakiya-save-drive22');
ok(loadSave()?.x === 7, 'purge throw still reads current save');
stub.throwRemove.clear();

// 2. corrupt current falls back to drive23 (pre-existing, kept)
stub.map.set(SAVE_KEY, '{nope'); stub.map.set(FALLBACK_KEY, valid(3));
ok(loadSave()?.x === 3, 'corrupt current -> fallback');

// 3. future-version save: not read, not clobbered, reset releases
stub.map.set(SAVE_KEY, valid(9, 3)); stub.map.delete(FALLBACK_KEY);
ok(loadSave() === null && isFutureSaveBlocked(), 'v3 save latched');
ok(writeSave(() => payload(1)) === false
  && stub.map.get(SAVE_KEY) === valid(9, 3), 'v3 save not overwritten');
clearSave();
ok(!isFutureSaveBlocked() && !stub.map.has(SAVE_KEY), 'reset releases latch');

// 3b. Drive36 w08: future current + valid fallback loads NEITHER
// (was: fallback played doomed, writes latched, progress lost)
stub.map.set(SAVE_KEY, valid(9, 3)); stub.map.set(FALLBACK_KEY, valid(3));
ok(loadSave() === null && isFutureSaveBlocked(), 'v3 current + v2 fallback: neither loads');
ok(writeSave(() => payload(1)) === false
  && stub.map.get(SAVE_KEY) === valid(9, 3)
  && stub.map.get(FALLBACK_KEY) === valid(3), 'both keys untouched while latched');
clearSave();

// 3c. valid current + future fallback: also latched (was: next
// writeSave fallback-drop silently deleted the future save)
stub.map.set(SAVE_KEY, valid(7)); stub.map.set(FALLBACK_KEY, valid(9, 3));
ok(loadSave() === null && isFutureSaveBlocked(), 'v2 current + v3 fallback latched');
clearSave();

// 3d. string version latches too; latch clears on a clean load
stub.map.set(SAVE_KEY, JSON.stringify({ version: '3', x: 9, z: 1, id: 'pickup' }));
ok(loadSave() === null && isFutureSaveBlocked(), 'string v3 latched');
clearSave();
stub.map.set(SAVE_KEY, valid(4));
ok(loadSave()?.x === 4 && !isFutureSaveBlocked(), 'clean load releases latch');

// 4. clearSave drops legacy too (?fresh boot never purged them)
stub.map.set('daakiya-save-drive12', valid(1));
stub.map.set(FALLBACK_KEY, valid(2)); stub.map.set(SAVE_KEY, valid(4));
clearSave();
ok(stub.map.size === 0, 'clearSave drops current+fallback+legacy');

// 5. quota once: drop fallback/legacy, retry, land current
stub.map.set(FALLBACK_KEY, valid(2)); stub.quotaOnce = true;
ok(writeSave(() => payload(5)) === true
  && JSON.parse(stub.map.get(SAVE_KEY)!).x === 5
  && !stub.map.has(FALLBACK_KEY), 'quota retry lands, fallback dropped');

// 6. hard quota / blocked storage: false, never throws
stub.alwaysQuota = true;
ok(writeSave(() => payload(6)) === false, 'hard quota returns false');
stub.alwaysQuota = false;
stub.throwRemove.add(SAVE_KEY);
ok(writeSave(() => payload(8)) === true, 'landed despite fallback-remove throw');
stub.throwRemove.clear();

// 7. TDZ-style throwing thunk: false, storage untouched
const before = stub.map.get(SAVE_KEY);
ok(writeSave(() => { throw new Error('tdz'); }) === false
  && stub.map.get(SAVE_KEY) === before, 'throwing thunk caught');

// 8. Drive49 w10: bestTimes values must be real numbers. Global
// isFinite coerces, so '12'/true/[30] from a hand-edited save used
// to pass sanitize verbatim and crash diaryHtml on t.toFixed —
// diary (and its reset) unreachable, value re-saved every autosave.
{
  const bt = sanitizeBestTimes({ 'npc-near': '12', 'door-far': true,
    'npc-mid': [30], 'door-near': 42.5, 'npc-far': NaN,
    'door-mid': Infinity, 'npc-x': 0, 'door-x': 3601 });
  ok(Object.keys(bt).length === 1 && bt['door-near'] === 42.5,
    'sanitizeBestTimes keeps only finite in-range numbers, got '
    + JSON.stringify(bt));
}

// 9. Drive126 SAVE-IDS (playtest125 blocker 1): every fleet id
// round-trips reload with progression intact. Was: IDS froze at the
// Drive59 nine, so bus/thar/ptruck/rpickup/willys/ttruck saves were
// discarded on reload (rupees/mission/izzat/parked with them) and
// this suite only ever tested id:'pickup'.
stub.map.clear();
ok(SAVE_VEHICLE_IDS.length === 15
  && new Set(SAVE_VEHICLE_IDS).size === 15,
  'SAVE_VEHICLE_IDS: 15 unique fleet ids');
for (const id of SAVE_VEHICLE_IDS) {
  stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6, id,
    rupees: 123, missionIdx: 4, izzat: 9, deliveries: 7,
    parked: [{ id, x: 1, z: 2, heading: 0 }],
    abandoned: { id, x: 1, z: 2 } }));
  const sv = loadSave();
  ok(sv?.id === id && sv.rupees === 123 && sv.missionIdx === 4
    && sv.izzat === 9 && sv.deliveries === 7
    && sv.parked.length === 1 && sv.parked[0].id === id
    && sv.abandoned?.id === id,
    `reload keeps progression in ${id}`);
}
// 9b. Migration: a bus save already written under the current key by
// the broken build loads on the fixed build (no key/version bump)
// and beats the older drive23 fallback; same for a fallback-only
// ttruck save.
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'bus', rupees: 900 }));
stub.map.set(FALLBACK_KEY, valid(3));
{ const sv = loadSave();
  ok(sv?.id === 'bus' && sv.rupees === 900,
    'pre-fix bus save migrates, fallback not used'); }
stub.map.delete(SAVE_KEY);
stub.map.set(FALLBACK_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'ttruck', rupees: 450 }));
ok(loadSave()?.id === 'ttruck', 'fallback-only ttruck save loads');
// 9c. On foot after exiting a willys: saveNow still writes
// id:'willys' with onFoot:true -- that reload wiped progression too.
stub.map.delete(FALLBACK_KEY);
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'willys', onFoot: true, rupees: 321, parked: [] }));
{ const sv = loadSave();
  ok(sv?.id === 'willys' && sv.onFoot === true && sv.rupees === 321,
    'on-foot willys save reloads'); }
// 9d. Unknown/future id salvages progression in the default pickup
// instead of voiding the save; a corrupt pose still falls back.
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'hovercraft', rupees: 777 }));
stub.map.set(FALLBACK_KEY, valid(3));
{ const sv = loadSave();
  ok(sv?.id === 'pickup' && sv.rupees === 777,
    'unknown id salvages progression, newer save beats fallback'); }
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 'abc', z: 6,
  id: 'bus', rupees: 777 }));
ok(loadSave()?.x === 3, 'corrupt pose still falls back to drive23');
// 9e. Null coordinate = serialized NaN: the pre-existing isFinite
// rescue (main.ts clampWorld coerces null to 0) must not regress
// into a progression wipe.
stub.map.delete(FALLBACK_KEY);
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: null, z: 6,
  id: 'bus', rupees: 654 }));
{ const sv = loadSave();
  ok(sv?.id === 'bus' && sv.rupees === 654,
    'null-x bus save rescues progression'); }
// 9f. parked/abandoned sanitized with the same id+pose filter: junk
// entries drop, valid six-id entries and progression survive.
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'pickup', rupees: 222,
  parked: [{ id: 'bus', x: 1, z: 2, heading: 0 },
    { id: 'nope', x: 1, z: 2, heading: 0 },
    { id: 'thar', x: 'abc', z: 2, heading: 0 }, null,
    { id: 'willys', x: 3, z: 4, heading: 1 }],
  abandoned: { id: 'nope', x: 1, z: 2 } }));
{ const sv = loadSave();
  ok(sv?.rupees === 222
    && sv.parked.map((p: any) => p.id).join(',') === 'bus,willys'
    && sv.abandoned === null,
    'parked/abandoned junk filtered, valid entries kept'); }
// 9g. Legacy save with no parked field (drive23 era) gains [] so
// main.ts Array.isArray(parked)-gated on-foot restore can run.
stub.map.set(SAVE_KEY, JSON.stringify({ version: 2, x: 5, z: 6,
  id: 'rpickup', onFoot: true, rupees: 111 }));
{ const sv = loadSave();
  ok(sv?.id === 'rpickup' && Array.isArray(sv.parked)
    && sv.parked.length === 0 && sv.abandoned === null,
    'legacy save gains parked:[] + abandoned:null'); }

console.log(`save.test: ${n} PASS`);
