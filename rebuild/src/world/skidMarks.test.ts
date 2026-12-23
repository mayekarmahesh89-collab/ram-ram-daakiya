// Drive37 X07 skid-mark gates: pure math only (surface honesty,
// hysteresis, feather, hold-fade, scrub width, subdivision, edge).
// Ribbon rendering itself needs the capture stage; these asserts pin
// the numbers the renderer consumes so they cannot silently drift.
declare const process: any;
import { MARK_STYLES, MARK_EDGE, MARK_GAP_BREAK_M, markBaseAlpha,
  markFadeAlpha, nextMarking, paintGate, scrubHalfW, segmentCount,
  edgeAlpha, burnoutStampDue, type PaintGateInput } from './skidMarks.ts';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
};
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

// --- surface honesty (prep T1 §3 table) ---
const pucca = MARK_STYLES.pucca!, kachcha = MARK_STYLES.kachcha!,
  grass = MARK_STYLES.grass!, kharanja = MARK_STYLES.kharanja!;
ok('tarmac black .85, hold45+fade15',
  pucca.maxAlpha === .85 && pucca.holdS === 45 && pucca.lifeS === 60
  && pucca.col.every(c => c < .05));
ok('dirt furrow not black, .55, 90s',
  kachcha.maxAlpha === .55 && kachcha.lifeS === 90
  && kachcha.col[0] > .15 && kachcha.col[0] > kachcha.col[2]);
ok('kharanja pale scuff .45, grass pale streak .30',
  kharanja.maxAlpha === .45 && kharanja.col[0] > .3
  && grass.maxAlpha === .30 && grass.col[1] > grass.col[0]);
ok('wet kinds lay no mark',
  MARK_STYLES.mud === null && MARK_STYLES.ford === null
  && MARK_STYLES.water === null && MARK_STYLES.johad === null);
ok('every dry kind has a style with hold<life',
  (Object.values(MARK_STYLES).filter(Boolean) as typeof pucca[])
    .every(s => s.holdS < s.lifeS && s.maxAlpha > 0 && s.maxAlpha <= .85));

// --- base alpha: graded, feathered, no onset pop ---
ok('full slip full alpha after feather',
  near(markBaseAlpha(pucca, 1, 5), .85));
ok('strip start feathered to 0, half at .6m',
  markBaseAlpha(pucca, 1, 0) === 0
  && near(markBaseAlpha(pucca, 1, .6), .425));
ok('onset intensity .26 is faint, not old .455 pop',
  markBaseAlpha(pucca, .26, 5) < .4,
  markBaseAlpha(pucca, .26, 5).toFixed(3));
ok('HB-lock intensity .62 still clearly black',
  markBaseAlpha(pucca, .62, 5) > .6);
ok('dirt/grass caps respected at full slip',
  near(markBaseAlpha(kachcha, 1, 5), .55)
  && near(markBaseAlpha(grass, 1, 5), .30));
ok('NaN-safe base alpha',
  markBaseAlpha(pucca, NaN, NaN) === 0
  && isFinite(markBaseAlpha(pucca, 5, 5)));

// --- hold-then-fade ---
ok('tarmac holds full 45s (donut start not half-gone)',
  markFadeAlpha(.85, 25, pucca.holdS, pucca.lifeS) === .85);
ok('fade midpoint and end',
  near(markFadeAlpha(.85, 52.5, 45, 60), .425)
  && markFadeAlpha(.85, 60, 45, 60) === 0
  && markFadeAlpha(.85, 90, 45, 60) === 0);
ok('fade monotonic after hold, NaN-safe', (() => {
  let prev = 1;
  for (let age = 45; age <= 60; age += 1) {
    const a = markFadeAlpha(.85, age, 45, 60);
    if (a > prev) return false; prev = a;
  }
  return markFadeAlpha(NaN, 1, 45, 60) === 0
    && markFadeAlpha(.85, NaN, 45, 60) === 0;
})());

// --- hysteresis ---
ok('start needs gate + intensity>.25',
  !nextMarking(false, .9, false) && !nextMarking(false, .25, true)
  && nextMarking(false, .26, true));
ok('tail continues to .12 without gate, then ends',
  nextMarking(true, .2, false) && nextMarking(true, .13, false)
  && !nextMarking(true, .12, false) && !nextMarking(true, NaN, true));

// --- paint gate: negatives first (clean driving lays nothing) ---
const base: PaintGateInput = { kind: 'pucca', spd: 18, latPaint: false,
  longAt: .3, longSlip: false, launch: false, ws: .96,
  handbrake: false, rear: true, cycleFront: false, contact: true };
ok('clean full-lock corner (ws .96, no true slip) lays nothing',
  !paintGate(base));
ok('drift latPaint paints tarmac AND dirt AND grass',
  paintGate({ ...base, latPaint: true })
  && paintGate({ ...base, latPaint: true, kind: 'kachcha' })
  && paintGate({ ...base, latPaint: true, kind: 'grass' }));
ok('no paint in ford/mud/water even at full slip',
  !paintGate({ ...base, latPaint: true, longAt: .95, kind: 'ford' })
  && !paintGate({ ...base, longAt: .95, kind: 'mud' })
  && !paintGate({ ...base, longAt: .95, kind: 'water' }));
ok('crawl paints nothing (tractor pivot, no bow-tie)',
  !paintGate({ ...base, spd: 2.2, latPaint: true, longAt: .95 }));
ok('S-brake long .84 and HB rear .64 paint; HB front does not',
  paintGate({ ...base, longAt: .84 })
  && paintGate({ ...base, handbrake: true, longAt: .64 })
  && !paintGate({ ...base, handbrake: true, longAt: .64, rear: false }));
ok('launch wheelspin paints from ~standstill, rear only',
  paintGate({ ...base, launch: true, spd: 1.2, ws: .72 })
  && !paintGate({ ...base, launch: true, spd: 1.2, ws: .72, rear: false })
  && !paintGate({ ...base, launch: true, spd: .5, ws: .72 })
  && !paintGate({ ...base, launch: true, spd: 1.2, ws: .5 }));
ok('cycle front never paints, cycle rear HB does',
  !paintGate({ ...base, cycleFront: true, longAt: .95 })
  && paintGate({ ...base, handbrake: true, longAt: .7 }));
ok('NaN speed paints nothing', !paintGate({ ...base, spd: NaN, latPaint: true }));
// Drive50 w16: one lifted corner lays nothing, whatever the slip
// terms say (they lag via smoothed wheel loads); grounded twin does.
ok('lifted tyre paints nothing (drift/HB/launch)',
  !paintGate({ ...base, contact: false, latPaint: true, longAt: .95 })
  && !paintGate({ ...base, contact: false, handbrake: true, longAt: .95 })
  && !paintGate({ ...base, contact: false, launch: true, spd: 1.2, ws: .72 })
  && paintGate({ ...base, latPaint: true }));

// --- scrub width / subdivision / edge ---
ok('straight brake width = tyre width',
  near(scrubHalfW(.11, 0), .11));
ok('drift alpha16 widens pickup trace ~19%',
  scrubHalfW(.11, 16) > .125 && scrubHalfW(.11, 16) < .14,
  scrubHalfW(.11, 16).toFixed(3));
ok('scrub width NaN/clamp safe',
  scrubHalfW(.11, NaN) === .11 && scrubHalfW(NaN, 10) === 0
  && scrubHalfW(.11, 90) === scrubHalfW(.11, 40));
ok('segment subdivision bounds chord, gap break separate',
  segmentCount(.3) === 1 && segmentCount(.45) === 1
  && segmentCount(.9) === 2 && segmentCount(2.2) === 5
  // w16: chord bound holds right up to the 3m gap break (was cap
  // 6 => .50m chords at 3m); beyond it the caller breaks instead.
  && segmentCount(2.99) === 7 && 2.99 / segmentCount(2.99) <= .45
  && segmentCount(3) === 7 && segmentCount(99) === 7
  && MARK_GAP_BREAK_M === 3);
ok('soft edge: 0 at rim, 1 centre, symmetric',
  edgeAlpha(0) === 0 && edgeAlpha(1) === 0 && edgeAlpha(.5) === 1
  && near(edgeAlpha(.15), edgeAlpha(.85))
  && edgeAlpha(MARK_EDGE) === 1 && edgeAlpha(.15) > .4 && edgeAlpha(.15) < .6);

// Drive64 lane12: burnout stamp gate. Ungated, emitSkid stamped
// every frame: 600 seg/tyre/10s straight AND donut (ring 4000
// recycled ~33s, ~100x alpha overlap). Simulate emitSkid's
// spacing logic with the gate: straight creep still stamps a
// growing patch (~8/s), donut rear keeps .30m arc spacing.
{
  const emitCount = (tyreSpeed: number, fps = 60, secs = 10) => {
    let last = 0, x = 0, segs = 0, lastStamp = -1e9;
    for (let i = 0; i < fps * secs; i++) {
      x += tyreSpeed / fps;
      let moved = Math.abs(x - last);
      if (moved < .30 && burnoutStampDue(moved, i / fps - lastStamp)) {
        lastStamp = i / fps; last = x - .30; moved = .30;
      }
      if (moved < .30) continue;
      segs++; last = x;
    }
    return segs;
  };
  const straight = emitCount(.17), donut = emitCount(3.5);
  ok('burnout stamp: straight patch ~8/s, not 60/s (lane12)',
    straight >= 60 && straight <= 100, `${straight} seg/tyre/10s`);
  ok('burnout stamp: donut arc keeps .30m spacing (lane12)',
    donut >= 100 && donut <= 130, `${donut} seg/tyre/10s`);
  ok('burnout stamp gate edges (lane12)',
    burnoutStampDue(.003, .12) && !burnoutStampDue(.003, .05)
    && !burnoutStampDue(.06, 1) && !burnoutStampDue(NaN, 1)
    && !burnoutStampDue(.003, NaN));
}

console.log(`skidMarks: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
console.log('ALL PASS');
