// Drive32 w86: tap-W pedal teaching director tests (w58 finding 4).
// Run: node --experimental-strip-types src/ui/pedalTeach.test.ts
const assert = {
  equal: (a: any, b: any) => { if (a !== b) throw new Error(`expected ${b}, got ${a}`); },
  match: (a: string, r: RegExp) => { if (!r.test(a)) throw new Error(`no match ${r} in ${a}`); },
  ok: (a: any, m: string) => { if (!a) throw new Error(m); },
};
import { PedalTeach, PEDAL_TEACH } from './pedalTeach.ts';

const ctx = (o: any = {}) => ({ onCycle: true, throttleHeld: false,
  braking: false, speedKmh: 12, targetDist: 80, coarse: false,
  forwardLabel: 'W', ...o });
const run = (p: PedalTeach, secs: number, o: any = {}) => {
  for (let t = 0; t < secs; t += 1 / 60) p.update(1 / 60, ctx(o));
};

// Never shows on foot / before mount; settle after mount, then base line
{
  const p = new PedalTeach();
  run(p, 3, { onCycle: false });
  assert.equal(p.line(ctx({ onCycle: false })), null);
  p.update(1 / 60, ctx()); // mount frame
  assert.equal(p.line(ctx()), null); // settle: entry prompt owns screen
  run(p, PEDAL_TEACH.settleS + 0.1);
  assert.match(p.line(ctx())!, /W dabaa-dabaa ke pedal/);
  assert.match(p.line(ctx())!, /dabaye rakhne se dheere/);
  // stable string per state (aria-live must not re-announce per frame)
  assert.equal(p.line(ctx()), p.line(ctx()));
  // remapped forward key + touch label follow the binding
  assert.match(p.line(ctx({ forwardLabel: 'I' }))!, /^I dabaa-dabaa/);
  assert.match(p.line(ctx({ coarse: true }))!, /^▲ dabaa-dabaa/);
}

// Hides near target / while braking; returns after
{
  const p = new PedalTeach(); run(p, 2);
  assert.equal(p.line(ctx({ targetDist: 5 })), null);
  assert.equal(p.line(ctx({ braking: true })), null);
  assert.ok(p.line(ctx()), 'line returns when riding clear');
}

// Holding W escalates to naming the mistake; tapping clears it
{
  const p = new PedalTeach(); run(p, 2);
  run(p, 1, { throttleHeld: true });
  assert.match(p.line(ctx({ throttleHeld: true }))!, /dabaa-dabaa/); // not yet (<1.5s)
  run(p, 1, { throttleHeld: true }); // >1.5s continuous, no taps
  assert.match(p.line(ctx({ throttleHeld: true }))!, /dabaye rakha hai — chhodo-dabao/);
  p.noteTap(); // fresh tap: no longer "holding"
  assert.ok(!/dabaye rakha hai/.test(p.line(ctx({ throttleHeld: true }))!),
    'tap clears hold escalation');
}

// Real rhythm (~2Hz) learns: praise, then retired forever
{
  const p = new PedalTeach(); run(p, 2);
  for (let i = 0; i < PEDAL_TEACH.learnTaps; i++) {
    p.noteTap(); run(p, 0.5, { throttleHeld: i % 2 === 0 });
  }
  assert.equal(p.learned, true);
  assert.match(p.line(ctx())!, /Yahi taal hai/);
  run(p, PEDAL_TEACH.praiseS + 0.1);
  assert.equal(p.retired, true);
  assert.equal(p.line(ctx()), null);
  run(p, 5, { throttleHeld: true }); // never nags again
  assert.equal(p.line(ctx({ throttleHeld: true })), null);
}

// Slow sparse taps (0.9Hz) and mashing (>3.2Hz) do NOT certify;
// mashing gets the slow-down line instead
{
  const slow = new PedalTeach(); run(slow, 2);
  for (let i = 0; i < 6; i++) { slow.noteTap(); run(slow, 1.1); }
  assert.equal(slow.learned, false);
  const mash = new PedalTeach(); run(mash, 2);
  for (let i = 0; i < 6; i++) { mash.noteTap(); run(mash, 0.15); }
  assert.equal(mash.learned, false);
  assert.match(mash.line(ctx())!, /Bahut tez dabaa rahe ho/);
}

// Exposure cap retires without learning (hold-W preference respected)
{
  const p = new PedalTeach(); run(p, PEDAL_TEACH.exposureCapS + 3);
  assert.equal(p.retired, true);
  assert.equal(p.learned, false);
  assert.equal(p.line(ctx()), null);
}

// Mount cap: lesson survives remounts, retires after the cap
{
  const p = new PedalTeach();
  for (let m = 0; m < PEDAL_TEACH.mountCap; m++) {
    run(p, 2); run(p, 1, { onCycle: false });
  }
  assert.equal(p.retired, false);
  run(p, 2); // one mount past the cap
  assert.equal(p.retired, true);
  assert.equal(p.learned, false);
}

// Persisted learned flag: retired from frame 1, no lesson ever
{
  const p = new PedalTeach(true);
  run(p, 3, { throttleHeld: true });
  assert.equal(p.retired, true);
  assert.equal(p.learned, true);
  assert.equal(p.line(ctx({ throttleHeld: true })), null);
}

// Garbage dt never advances or corrupts the director
{
  const p = new PedalTeach();
  p.update(NaN, ctx()); p.update(-1, ctx()); p.update(0, ctx());
  assert.equal(p.line(ctx()), null); // still pre-mount/settle
  run(p, 2);
  assert.ok(p.line(ctx()), 'recovers after garbage dt');
}

console.log('pedalTeach.test: ALL PASS');
