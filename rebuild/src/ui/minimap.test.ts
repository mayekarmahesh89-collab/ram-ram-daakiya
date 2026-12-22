// Drive32 w21: minimap tests (none existed; module was not even
// node-importable — extensionless imports). Fake 2D context records
// draw calls; assertions are on marker geometry, not pixels.
// Run: node --experimental-strip-types src/ui/minimap.test.ts
import { Minimap, clampRimPoint, DEFAULT_TRACKS, DEFAULT_PLACES }
  from './minimap.ts';

let n = 0;
const ok = (c: boolean, label: string, extra = '') => {
  n++; if (!c) throw new Error(`minimap.test FAIL ${label} ${extra}`);
};
// Rim clamp: inside unchanged, outside keeps direction at radius r.
ok(clampRimPoint(50, 50, 60, 50, 40).join() === '60,50', 'rim inside');
const [rx, ry] = clampRimPoint(50, 50, 150, 50, 40);
ok(rx === 90 && ry === 50, 'rim outside direction kept', `${rx},${ry}`);
ok(DEFAULT_TRACKS.length > 5 && DEFAULT_PLACES.length === 3, 'derived layers');

function fakeCanvas() {
  const calls: string[] = [];
  const ctx: any = new Proxy({}, {
    get: (_t, k) => {
      if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
      return (...a: any[]) => { calls.push(`${String(k)}(${a.map(
        v => typeof v === 'number' ? v.toFixed(1) : v).join(',')})`); };
    },
    set: () => true,
  });
  const el: any = { clientWidth: 132, width: 0, height: 0,
    getContext: () => ctx };
  return { el, calls };
}
const state = (o: any = {}) => ({ px: 0, pz: 0, heading: 0, kmh: 0,
  tx: -18, tz: 50, carrying: false, dakghar: { x: -18, z: 50 },
  parked: [], traffic: [], t: 1, ...o });

// Coincident objective == Dakghar (not carrying): stamp square is
// drawn (fillRect 8x8) and no filled objective dot covers it —
// exactly one small arc (dark core) would mean the old bug.
{
  const { el, calls } = fakeCanvas();
  new Minimap(el).draw(state());
  ok(calls.some(c => c.startsWith('fillRect') && c.includes(',8.0,8.0')),
    'coincident: dakghar stamp drawn', calls.join(' '));
  const coreArcs = calls.filter(c => c.startsWith('arc') && c.includes(',1.4,'));
  ok(coreArcs.length === 0, 'coincident: no objective core over stamp');
}
// Distinct objective: ring + core + stamp all present.
{
  const { el, calls } = fakeCanvas();
  new Minimap(el).draw(state({ carrying: true, tx: 52, tz: -31 }));
  ok(calls.some(c => c.startsWith('arc') && c.includes(',1.4,')),
    'distinct: objective core drawn');
  ok(calls.some(c => c.includes(',8.0,8.0')), 'distinct: stamp drawn');
}
// NaN pose: frame skipped, nothing painted, no throw.
{
  const { el, calls } = fakeCanvas();
  new Minimap(el).draw(state({ px: NaN }));
  ok(calls.length === 0, 'NaN pose skipped', calls.join(' '));
}
// North-up wedge rotates by -heading; heading-up wedge points up.
{
  const a = fakeCanvas(); new Minimap(a.el).draw(state({ heading: 1 }));
  const b = fakeCanvas();
  new Minimap(b.el).draw(state({ heading: 1, northUp: true }));
  ok(a.calls.includes('rotate(0.0)'), 'heading-up wedge up');
  ok(b.calls.includes('rotate(-1.0)'), 'north-up wedge rotated');
}
console.log(`minimap.test: PASS (${n} checks)`);
