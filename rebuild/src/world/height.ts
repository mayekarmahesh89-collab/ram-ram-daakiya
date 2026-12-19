// Shared world geometry constants + analytic ground height. Single source
// for testLoop geometry, trees placement, main grounding/suspension —
// kills the mirrored-constants problem heightAt had inside main.ts.
//
// Gate0 fix 2026-12-19: LOOP enlarged 70x48 -> 95x65. Tight-end radius
// 32.9 m -> 44.5 m, lap 374 m -> ~505 m, so village speeds (40-60 km/h)
// follow curves at partial lock and top speed still holds the ends.
export const LOOP = { a: 95, b: 65, roadHalf: 4.0 };

/** Speed breakers on the loop (ellipse parameter t, x=a sin t, z=b cos t).
 *  Geometry in testLoop, height here — same list, per-wheel suspension
 *  excitation on the road itself. */
export const BREAKERS = [0.62, 2.15, 3.75, 5.3];
export const BREAKER_H = .085;

// Matches the VISUAL bank in testLoop (crest .46 @|off|3.6, feather to
// 5.6): the old profile sat ~20cm under the mesh on the outer bank, so
// tyres drove half-buried along it.
const CANAL_PROFILE: [number, number][] = [
  [-5.6, 0], [-4.7, .1], [-4.0, .3], [-3.6, .46], [-3.0, .34], [-2.4, .12],
  [0, .015], [2.4, .12], [3.0, .34], [3.6, .46], [4.0, .3], [4.7, .1], [5.6, 0],
];
const smooth01 = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t);
};

/** Distance from point to road centreline (approx, ellipse-normalised). */
export function roadDist(x: number, z: number): number {
  return Math.abs(Math.sqrt((x / LOOP.a) ** 2 + (z / LOOP.b) ** 2) - 1)
    * Math.min(LOOP.a, LOOP.b);
}

export function heightAt(x: number, z: number): number {
  if (!isFinite(x) || !isFinite(z)) return 0;
  let h = 0;
  const dRoad = roadDist(x, z);
  if (dRoad <= LOOP.roadHalf) {
    h = Math.max(h, .06);
    // Speed breakers + faint tar roughness so each tyre works on-road.
    const t = Math.atan2(x / LOOP.a, z / LOOP.b);
    const arc = Math.hypot(LOOP.a * Math.cos(t), LOOP.b * Math.sin(t));
    for (const bt of BREAKERS) {
      let d = Math.abs(t - bt); d = Math.min(d, Math.PI * 2 - d);
      const dArc = d * arc;
      if (dArc < 1.6) h = Math.max(h, .06 + BREAKER_H * Math.exp(-((dArc / .5) ** 2))
        * (1 - smooth01(3.2, LOOP.roadHalf, dRoad)));
    }
    h += .004 * Math.sin(x * 2.1 + z * 1.3) * Math.sin(z * 1.7 - x * .6);
  } else if (dRoad <= 6.6) h = Math.max(h, .03); // shoulder ribbon
  // Canal banks: centreline z = 3*sin(pi*x/LOOP.a), flattened at bridges.
  if (Math.abs(x) <= 170) {
    const slope = 3 * Math.PI / LOOP.a * Math.cos(Math.PI * x / LOOP.a);
    const off = (z - 3 * Math.sin(Math.PI * x / LOOP.a)) * Math.hypot(1, slope);
    if (Math.abs(off) <= 5.6) {
      let ph = .015;
      for (let i = 1; i < CANAL_PROFILE.length; i++) {
        if (off <= CANAL_PROFILE[i][0]) {
          const [o0, h0] = CANAL_PROFILE[i - 1], [o1, h1] = CANAL_PROFILE[i];
          ph = h0 + (h1 - h0) * (off - o0) / (o1 - o0);
          break;
        }
      }
      const hScale = smooth01(4.8, 10.5, Math.abs(Math.abs(x) - LOOP.a))
        * (.2 + .8 * (1 - smooth01(156, 170, Math.abs(x))));
      h = Math.max(h, .015 + (ph - .015) * hScale);
    }
  }
  // Bridge decks at x = +-LOOP.a, approach ramps easing to the road.
  if (Math.abs(Math.abs(x) - LOOP.a) <= 4.0) {
    const az = Math.abs(z);
    if (az <= 5.3) h = Math.max(h, .105);
    else if (az <= 6.55) h = Math.max(h, .105 + (.064 - .105) * (az - 5.3) / 1.25);
  }
  return Math.max(0, Math.min(.55, h));
}
