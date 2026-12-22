// Drive32 w23: diary render cache — main.ts update()s at HUD tick
// rate while open; identical markup must not rewrite innerHTML
// (that destroyed focus/clicks/screen-reader position 10x/s).
// Run: node --experimental-strip-types src/ui/diary.test.ts
export {}; // module scope for tsc (top-level await + no global clash)
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };
let writes = 0;
const el: any = {
  style: {}, _html: '',
  addEventListener() {}, contains: () => false,
  querySelector: () => null, querySelectorAll: () => [],
  set innerHTML(v: string) { writes++; this._html = v; },
  get innerHTML() { return this._html; },
};
(globalThis as any).document = { activeElement: null, body: {} };
const { Diary } = await import('./diary.ts');
const data = (rupees: number) => ({ deliveries: 1, rupees, izzat: 3,
  shor: 0, rank: '', streak: 0, people: [], bestTimes: {},
  northUp: false });
let closed = 0;
const d = new Diary(el, { onToggleNorthUp() {}, onReset() {},
  onClose: () => closed++ });
d.update(data(10)); d.toggle(true);
ok(d.open && writes === 1 && el.style.display === 'flex', 'open renders once');
for (let i = 0; i < 20; i++) d.update(data(10)); // HUD ticks
ok(writes === 1, 'identical update x20 = no DOM rewrite');
d.update(data(25));
ok(writes === 2 && el.innerHTML.includes('₹25'), 'changed data re-renders');
d.toggle(true); // redundant open: no onClose, no churn beyond cache
ok(d.open && closed === 0, 'redundant toggle(true) is a no-op');
d.toggle(false);
ok(!d.open && closed === 1 && el.style.display === 'none', 'close fires once');
d.toggle(false);
ok(closed === 1, 'redundant toggle(false) does not re-fire onClose');
console.log(`diary.test: ${n} PASS`);
