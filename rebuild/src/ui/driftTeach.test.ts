// Drive126 driftTeach pure-director pins.
// Run: node --experimental-strip-types src/ui/driftTeach.test.ts
declare const process: any;
import { DriftTeach, type DriftTeachCtx } from './driftTeach.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const ctx = (o: Partial<DriftTeachCtx> = {}): DriftTeachCtx => ({
  driving: true, dir: 1, steer: 1, handbrake: true, throttle: 1,
  kmh: 24, sustainKmh: 22, coarse: false, leftLabel: 'A',
  rightLabel: 'D', forwardLabel: 'W', handbrakeLabel: 'Space',
  ...o });
const run = (t: DriftTeach, c: DriftTeachCtx, s: number) => {
  for (let i = 0; i < s * 60; i++) t.update(1 / 60, c);
};
import { noteDeliveries } from './verbGate.ts';
{ const locked = new DriftTeach();
  run(locked, ctx(), 1);
  chk('drift teach hidden until diary or delivery 3', locked.line(ctx()) === null);
  noteDeliveries(3);
}
{ const t = new DriftTeach();
  chk('grip/no-slide: silent', t.line(ctx({ dir: 0 })) === null);
  run(t, ctx(), .5);
  chk('into-hold <0.7s: silent (initiation grace)',
    t.line(ctx()) === null);
  run(t, ctx(), .5);
  const l = t.line(ctx()) ?? '';
  chk('into-hold >=0.7s: names counter key D + cap 22',
    l.includes('D ulta') && l.includes('22 km/h'), l);
  const bog = t.line(ctx({ kmh: 8 })) ?? '';
  chk('bogged: escalates, recovery promised',
    bog.includes('bog gayi') && bog.includes('D ulta'), bog);
  const rec = t.line(ctx({ steer: -1, kmh: 14 })) ?? '';
  chk('countering below cap: hold/recovery line',
    rec.includes('Aise hi rakho') && rec.includes('22'), rec);
  chk('countering at cap: prompt quiet (HUD chip carries)',
    t.line(ctx({ steer: -1, kmh: 22 })) === null);
  run(t, ctx({ steer: -1, kmh: 22 }), 3.2);
  chk('sustained at cap 3s: learned + praise',
    t.learned && (t.line(ctx()) ?? '').includes('Yahi donut'));
  run(t, ctx(), 3);
  chk('praise expires: retired, silent',
    t.retired && t.line(ctx()) === null);
}
{ const t = new DriftTeach();
  run(t, ctx({ dir: -1, steer: -1 }), 1);
  chk('right slide: counter key is A',
    (t.line(ctx({ dir: -1, steer: -1 })) ?? '').includes('A ulta'));
  chk('coarse: arrow glyph, no key names',
    (t.line(ctx({ coarse: true })) ?? '').includes('▶'));
  chk('no sustain cap (cycle/tractor): silent',
    t.line(ctx({ sustainKmh: 0 })) === null);
}
console.log(fail ? `driftTeach: ${fail} FAIL` : 'driftTeach: ALL PASS');
process.exit(fail ? 1 : 0);
