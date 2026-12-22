// height.test.ts — Drive32 w14 terrain heightfield / farm swell / furrows.
// Run: node --experimental-strip-types src/world/height.test.ts
// Gates: (1) drawn ridge crest = physics crest on EVERY tile (the
// 256-mod-14 phase bug sank tyres a mean 7-8.5 cm, worst a full
// furrowH, through drawn crests); (2) no double-ridge tile seams;
// (3) farm swell up/down range per crop state, zero at bund, flooded
// level, never below grade; (4) field geometry dips into the canal
// cut on the far fields instead of bridging it; (5) crest-to-trough
// furrow step preserved on top of the swell.
declare const process: any;
import {
  FIELD_RECTS, FIELD_TROUGH_Y, CROP_STATES, heightAt, terrainHeight,
  fieldRidgeOffsets, fieldRowSpacing, fieldSwell, fieldVertexY,
  ridgeDist, canalOff, furrowHalfStrip, furrowProfile, trackDist,
  mudDepthAt, surfaceAt,
} from './height.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const toW = (f: typeof FIELD_RECTS[number], lx: number, ly: number) => {
  const cos = Math.cos(f.r), sin = Math.sin(f.r);
  return [f.x + lx * cos - ly * sin, f.z - (lx * sin + ly * cos)] as const;
};

// (1)+(5) crest phase lock + furrow step, sampled away from canal/road.
for (const [i, f] of FIELD_RECTS.entries()) {
  let worst = 0, n = 0, stepMin = 9, stepMax = 0;
  for (const lx of fieldRidgeOffsets(f)) {
    if (f.w / 2 - Math.abs(lx) < 1.2) continue;
    for (const ly of [-f.d / 4, 0, f.d / 4]) {
      const [x, z] = toW(f, lx, ly);
      if (Math.abs(canalOff(x, z)) < 7) continue; // carve owns it there
      if (trackDist(x, z).d < 6) continue; // v08 ring track flattens furrow
      const drawn = fieldVertexY(f, lx, ly,
        FIELD_TROUGH_Y + CROP_STATES[f.state].furrowH);
      worst = Math.max(worst, Math.abs(drawn - heightAt(x, z))); n++;
      // trough half a spacing over: crest-to-trough step ~furrowH
      // (swell gradient over .3 m is <1.5 cm, seam gap widens it less)
      const [tx, tz] = toW(f, lx + fieldRowSpacing(f) / 2, ly);
      if (Math.abs(canalOff(tx, tz)) < 7 || trackDist(tx, tz).d < 6) continue;
      const step = heightAt(x, z) - heightAt(tx, tz);
      stepMin = Math.min(stepMin, step); stepMax = Math.max(stepMax, step);
    }
  }
  chk(`field${i} ${f.state} crest visual=physics (${n} crests)`,
    n > 40 && worst < .005, `worst |drawn-physics| ${worst.toFixed(4)} m`);
  chk(`field${i} ${f.state} furrow step ~${CROP_STATES[f.state].furrowH}`,
    stepMin > CROP_STATES[f.state].furrowH * (f.state === 'flooded' ? .3 : .72) // flooded .02 vs swell gradient
      && stepMax < CROP_STATES[f.state].furrowH * 1.25 + .02,
    `step ${stepMin.toFixed(3)}..${stepMax.toFixed(3)} m`);
  chk(`field${i} ridgeDist(drawn crest)=0`,
    fieldRidgeOffsets(f).every(lx => ridgeDist(f, lx) < 1e-9));
}

// (2) no double-ridge seams: min gap > .8 spacing (seam gap is 18px
// = 1.29 spacing by design of the painted tile; the bug gave .29).
for (const [i, f] of FIELD_RECTS.entries()) {
  const r = fieldRidgeOffsets(f); let mn = 9;
  for (let k = 1; k < r.length; k++) mn = Math.min(mn, r[k] - r[k - 1]);
  chk(`field${i} no tile-seam double ridge`,
    mn > fieldRowSpacing(f) * .8,
    `min gap ${mn.toFixed(3)} spacing ${fieldRowSpacing(f).toFixed(3)}`);
}

// (3) swell: range, bund-zero, grade bound, flooded level.
for (const [i, f] of FIELD_RECTS.entries()) {
  let mn = 9, mx = -9, maxGrade = 0;
  for (let lx = -f.w / 2 + 1; lx < f.w / 2 - 1; lx += 1.3)
    for (let ly = -f.d / 2 + 1; ly < f.d / 2 - 1; ly += 1.3) {
      const v = fieldSwell(f, lx, ly);
      mn = Math.min(mn, v); mx = Math.max(mx, v);
      maxGrade = Math.max(maxGrade,
        Math.abs(fieldSwell(f, lx + 1, ly) - v),
        Math.abs(fieldSwell(f, lx, ly + 1) - v));
    }
  const peak = CROP_STATES[f.state].swell;
  chk(`field${i} ${f.state} swell up/down`,
    mn >= 0 && mx > peak * .55 && mx <= peak + 1e-9 && maxGrade < .06,
    `range ${mn.toFixed(3)}..${mx.toFixed(3)} peak ${peak} maxGrade ${(maxGrade * 100).toFixed(1)}%`);
  chk(`field${i} swell zero at bund perimeter`,
    fieldSwell(f, f.w / 2, 0) === 0 && fieldSwell(f, 0, -f.d / 2) === 0
      && fieldSwell(f, f.w / 2 + 2, 0) === 0);
}

// (4) canal-cut far fields: ridge/trough vertices at the centreline
// sit at the carved bed (-.02 burial), not floating at terrace level;
// physics heightAt agrees (bed, no swell/furrow bridge).
for (const i of [5, 6]) {
  const f = FIELD_RECTS[i];
  // find ly where lx=0 crosses canal centreline
  let lo = -f.d / 2, hi = f.d / 2;
  const offAt = (ly: number) => { const [x, z] = toW(f, 0, ly); return canalOff(x, z); };
  for (let it = 0; it < 40; it++) {
    const mid = (lo + hi) / 2;
    if (offAt(lo) * offAt(mid) <= 0) hi = mid; else lo = mid;
  }
  const lyC = (lo + hi) / 2, [x, z] = toW(f, 0, lyC);
  const ridgeY = fieldVertexY(f, 0, lyC, FIELD_TROUGH_Y + CROP_STATES[f.state].furrowH);
  chk(`field${i} ${f.state} ridge dips into canal cut`,
    ridgeY < -.7 && Math.abs(heightAt(x, z) - (ridgeY + .02)) < .03,
    `lyC ${lyC.toFixed(1)} ridgeY ${ridgeY.toFixed(3)} heightAt ${heightAt(x, z).toFixed(3)}`);
}

// furrowProfile knots unchanged (strip columns = physics profile).
chk('furrowProfile knots 0/.55/1/.55/0',
  furrowProfile(0, .2) === 1 && Math.abs(furrowProfile(.1, .2) - .55) < 1e-9
    && furrowProfile(.2, .2) === 0 && furrowHalfStrip(FIELD_RECTS[0]) > 0);

// Drive42 w06: wet geography outside canal/johad carries a soft
// layer (was mudDepth 0 everywhere there: flooded field / mud track
// could slow a vehicle but never sink/bog it). Canal/ford/johad
// anchors unchanged; dry surfaces stay exactly 0.
{
  const zc = (x: number) => 3 * Math.sin(Math.PI * x / 95);
  chk('w06 flooded fields mud .08 at core',
    Math.abs(mudDepthAt(-36, 24) - .08) < 1e-9
    && Math.abs(mudDepthAt(-188, 95) - .08) < 1e-9
    && surfaceAt(-36, 24).kind === 'mud',
    `core=${mudDepthAt(-36, 24)} ring=${mudDepthAt(-188, 95)}`);
  chk('w06 mud track .07 centre, sand track .04 centre',
    Math.abs(mudDepthAt(-178, 84) - .07) < 1e-9
    && Math.abs(mudDepthAt(42, 36) - .04) < 1e-9
    && Math.abs(mudDepthAt(158, 18) - .04) < 1e-9,
    `mud=${mudDepthAt(-178, 84)} sand=${mudDepthAt(42, 36)}`);
  chk('w06 canal/ford/johad mud anchors unchanged',
    Math.abs(mudDepthAt(20, zc(20)) - .12) < 1e-9
    && Math.abs(mudDepthAt(-40, zc(-40)) - .03) < 1e-9
    && Math.abs(mudDepthAt(20, 40) - .25) < 1e-9);
  chk('w05 culvert/bridge decks mud 0, channel beside .12', mudDepthAt(2, zc(2)) === 0 && mudDepthAt(95, 0) === 0 && mudDepthAt(-95, 0) === 0 && Math.abs(mudDepthAt(6, zc(6)) - .12) < 1e-9);
  chk('w06 dry surfaces mud exactly 0 (crop/grass/kachcha/patri)',
    mudDepthAt(38, 22) === 0 && mudDepthAt(0, -40) === 0
    && mudDepthAt(2, 20) === 0 && mudDepthAt(-28, 8.6) === 0);
  // Bund ring of the flooded field is firm; soft layer feathers in.
  const f = FIELD_RECTS[2]; // flooded (-36,24)
  const [bx, bz] = toW(f, 0, f.d / 2); // on the bund perimeter
  const [ix, iz] = toW(f, 0, f.d / 2 - 1.5); // 1.5 m inside
  chk('w06 flooded bund firm, interior feathers in',
    mudDepthAt(bx, bz) === 0
    && mudDepthAt(ix, iz) > 0 && mudDepthAt(ix, iz) < .08,
    `bund=${mudDepthAt(bx, bz)} inside1.5m=${mudDepthAt(ix, iz).toFixed(3)}`);
}

// terrainHeight still finite/flat inside terraces (swell is micro).
chk('terrain finite at field centres',
  FIELD_RECTS.every(f => isFinite(terrainHeight(f.x, f.z))));

console.log(fail ? `HEIGHT TEST FAIL ${fail}` : 'HEIGHT TEST PASS');
process.exit(fail ? 1 : 0);
