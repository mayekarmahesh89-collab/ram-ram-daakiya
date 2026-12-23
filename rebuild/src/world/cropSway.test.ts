// cropSway.test.ts — Drive63 lane11. Run:
// node --experimental-strip-types src/world/cropSway.test.ts
// Covers Ratin's ask (crops shake with wind/horse/driving) as
// measurable laws: wind amplitude band, disturbance radius/decay/
// recovery over seconds, and the perf cap (fixed ring, no alloc).
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { CropWake, WAKE_MAX, WAKE_PLAYER_MAX, WAKE_AMBIENT_MAX,
  CROP_AMP_SARSON,
  CROP_AMP_STUBBLE, CROP_WIND_X, CROP_WIND_Z, cropGust, cropWindBend,
  cropActorRadius, cropActorStrength, cropShake, wakeSpacing, cropAirScale,
  cropAmbientRadius, cropAmbientStrength,
  cropPushWeight, CROP_WIND_SPEED,
  wakeAmpAt, cropSwayGlsl, cropWorldToLocal,
  cropActorHalfLen, cropCapsule, cropActorInfluence,
  cropDustRate, cropDustStrength, CROP_PALETTE, cropInstanceTint,
  CROP_AMP_TUFT, TUFT_TONES, TUFT_ROOT, TUFT_TIP, grassTuftTint,
  type WakeUniform } from './cropSway.ts';

let pass = 0, fail = 0;
const chk = (name: string, ok: boolean, extra = '') => {
  if (ok) pass++; else { fail++; console.log('FAIL', name, extra); }
};
const near = (a: number, b: number, eps = .01) => Math.abs(a - b) <= eps;

// --- Wind: gust band, travelling front, bend amplitude ------------
{
  let gMin = 1, gMax = 0, gSum = 0, n = 0;
  let bMin = 1e9, bMax = 0, bSum = 0;
  for (let t = 0; t < 180; t += .05)
    for (const [x, z] of [[0, 0], [37, -52], [-80, 64]] as const) {
      const g = cropGust(t, x, z);
      gMin = Math.min(gMin, g); gMax = Math.max(gMax, g);
      gSum += g; n++;
      const [dx, dz] = cropWindBend(t, x, z, CROP_AMP_SARSON, 1);
      const b = Math.hypot(dx, dz);
      bMin = Math.min(bMin, b); bMax = Math.max(bMax, b); bSum += b;
      // Bend always downwind (+x, +z — Drive60 leaned -z, against
      // the cloth) and parallel to the wind direction.
      if (!(dx > 0 && dz > 0)) chk('bend downwind', false, `${dx},${dz}`);
      if (!near(dz / dx, CROP_WIND_Z / CROP_WIND_X, .001))
        chk('bend parallel to wind', false);
    }
  chk('gust in [0,1]', gMin >= 0 && gMax <= 1, `${gMin}..${gMax}`);
  chk('gust has calm + real gusts', gMin < .15 && gMax > .85,
    `${gMin.toFixed(2)}..${gMax.toFixed(2)}`);
  chk('gust mean ~.45', near(gSum / n, .45, .06), `${(gSum / n).toFixed(3)}`);
  // Sarson tip: visible (mean several cm), capped at amp, never dead.
  chk('sarson tip bend capped at amp', bMax <= CROP_AMP_SARSON * 1.01,
    `max=${bMax.toFixed(3)}`);
  chk('sarson tip bend reaches near amp in gusts', bMax > .11,
    `max=${bMax.toFixed(3)}`);
  chk('sarson never statue-still', bMin > .008, `min=${bMin.toFixed(4)}`);
  chk('sarson mean bend visible 3-9cm',
    bSum / n > .03 && bSum / n < .09, `mean=${(bSum / n).toFixed(3)}`);
  // Spatial: same instant, different downwind metres -> different
  // gust (front travels; field does not pulse in lockstep).
  let spread = 0;
  for (let t = 0; t < 60; t += .25) {
    let lo = 1, hi = 0;
    for (let d = 0; d <= 160; d += 8) {
      const g = cropGust(t, d * CROP_WIND_X, d * CROP_WIND_Z);
      lo = Math.min(lo, g); hi = Math.max(hi, g);
    }
    spread = Math.max(spread, hi - lo);
  }
  chk('gust front is spatial', spread > .3, `spread=${spread.toFixed(2)}`);
  // Root pinned, quadratic up the stalk; stubble stiffer than sarson.
  const root = cropWindBend(3, 10, 10, CROP_AMP_SARSON, 0);
  chk('root pinned', root[0] === 0 && root[1] === 0);
  const mid = Math.hypot(...cropWindBend(3, 10, 10, CROP_AMP_SARSON, .5));
  const tip = Math.hypot(...cropWindBend(3, 10, 10, CROP_AMP_SARSON, 1));
  chk('bend quadratic in uv.y', near(mid, tip * .25, .0001));
  chk('stubble amp < sarson amp', CROP_AMP_STUBBLE < CROP_AMP_SARSON);
}

// --- Actor profiles: radius + strength by mode --------------------
{
  chk('radius foot < horse < vehicle',
    cropActorRadius('foot') < cropActorRadius('horse')
    && cropActorRadius('horse') < cropActorRadius('vehicle'));
  chk('vehicle radius clears tyre line', cropActorRadius('vehicle') >= 1.9);
  // Drive66: radius grows with speed (was speed-blind).
  chk('radius speed-scaled horse/vehicle/foot',
    near(cropActorRadius('horse', 0), 1.8)
    && near(cropActorRadius('horse', 9), 2.475)
    && near(cropActorRadius('horse', 16.7), 2.7)
    && near(cropActorRadius('vehicle', 10), 2.62, .02)
    && near(cropActorRadius('vehicle', 18), 3.2)
    && near(cropActorRadius('vehicle', 40), 3.2)
    && near(cropActorRadius('foot', 4.5), 1.05),
    `horse9=${cropActorRadius('horse', 9)} veh18=${cropActorRadius('vehicle', 18)}`);
  chk('standing foot parts, no shake',
    near(cropActorStrength('foot', 0), .30)
    && cropShake(cropActorStrength('foot', 0)) === 0);
  chk('standing horse/vehicle part more',
    cropActorStrength('horse', 0) > cropActorStrength('foot', 0)
    && cropActorStrength('vehicle', 0) > cropActorStrength('horse', 0));
  chk('sprint/gallop/fast-drive reach full strength',
    cropActorStrength('foot', 4.6) === 1
    && cropActorStrength('horse', 12) === 1
    && cropActorStrength('vehicle', 16) === 1);
  chk('strength monotonic + capped',
    cropActorStrength('foot', 1) < cropActorStrength('foot', 3)
    && cropActorStrength('vehicle', 40) === 1
    && cropActorStrength('horse', -6) > cropActorStrength('horse', 0));
  chk('shake gate: walk faint, full at 1',
    cropShake(.5) === 0 && cropShake(1) === 1
    && cropShake(.75) > 0 && cropShake(.75) < .5);
}

// --- Wake: radius falloff, decay, recovery over seconds -----------
{
  const w = new CropWake();
  chk('stamp accepted', w.stamp(0, 0, 1.9, 1, 100));
  chk('centre influence = strength', near(w.influence(0, 0, 100), 1));
  chk('half-radius influence ~half',
    near(w.influence(.95, 0, 100), .5, .02),
    `${w.influence(.95, 0, 100).toFixed(3)}`);
  chk('at radius influence 0', w.influence(1.9, 0, 100) === 0);
  chk('beyond radius influence 0', w.influence(4, 0, 100) === 0);
  // Recovery (Drive66 spring): back to ~upright by .44 s, small
  // overshoot past upright, rebound ~34% at .9 s, tail ~6% at 4 s,
  // gone by ~5.5-6.5 s. Shake dies as the spring settles.
  const at = (age: number) => w.influence(0, 0, 100 + age);
  chk('spring back near upright at .44s', Math.abs(at(.44)) < .1,
    `${at(.44).toFixed(3)}`);
  let mn = 9, mx = -9;
  for (let age = .3; age <= .65; age += .01) mn = Math.min(mn, at(age));
  for (let age = .7; age <= 1.15; age += .01) mx = Math.max(mx, at(age));
  chk('spring overshoots past upright (negative, small)',
    mn < 0 && mn > -.12, `min=${mn.toFixed(3)}`);
  chk('spring rebound peak 25-45% at ~.9s', mx > .25 && mx < .45,
    `peak=${mx.toFixed(3)}`);
  chk('wake tail ~6% at 4s', near(at(4), .06, .03), `${at(4).toFixed(3)}`);
  chk('wake recovered by 6.5s', at(6.5) === 0);
  chk('shake dies before parting',
    cropShake(at(2)) === 0 && cropShake(at(0)) === 1 && at(2) > .05);
  chk('wakeAmpAt cutoff', wakeAmpAt(1, 20) === 0
    && wakeAmpAt(.5, 0) === .5 && wakeAmpAt(.5, -1) === .5);
  // Spacing: crawl does not spam stamps; trail length is bounded.
  const w2 = new CropWake();
  let stamped = 0;
  for (let x = 0; x <= 20; x += .1)
    if (w2.stamp(x, 0, cropActorRadius('vehicle'), 1, x)) stamped++;
  // .1 m steps quantize the .76 m spacing to .8 m: ~26 stamps.
  chk('stamp spacing honoured',
    stamped >= 20 / (wakeSpacing(1.9) + .1)
    && stamped <= Math.ceil(20 / wakeSpacing(1.9)) + 1,
    `stamped=${stamped}`);
  // Ring cap: oldest recycled, active never exceeds WAKE_MAX.
  const out: WakeUniform[] = Array.from({ length: WAKE_MAX },
    () => ({ x: 0, y: 0, z: 1, w: 0 }));
  w2.update(20, out);
  chk('active capped at WAKE_MAX', w2.active <= WAKE_MAX,
    `active=${w2.active}`);
  chk('oldest trail recycled (start of 20m drive forgotten)',
    w2.influence(0, 0, 20) === 0);
  chk('recent trail still disturbed', w2.influence(19, 0, 20) > .3);
  // Overlap cap: stacked stamps cannot exceed the influence cap.
  const w3 = new CropWake();
  for (let i = 0; i < WAKE_MAX; i++)
    w3.stamp(i * .8, 0, 1.9, 1, 0);
  chk('overlap influence capped', w3.influence(6, 0, 0) <= 1.15,
    `${w3.influence(6, 0, 0).toFixed(2)}`);
}

// --- Drive65 laneG: wake survives gallop / fast driving -----------
// Fixed spacing recycled stamps at amp .68 (gallop) / .71 (20 m/s):
// trail snapped shut ~12 m behind, tau decay never seen. Speed-
// stretched spacing must keep ~tau of trail, without dotted gaps.
{
  chk('spacing floor at crawl unchanged',
    wakeSpacing(1.9, 0) === wakeSpacing(1.9)
    && wakeSpacing(.8, 1) === .45);
  chk('spacing grows with speed, capped at radius',
    wakeSpacing(1.9, 10) > wakeSpacing(1.9, 5)
    && wakeSpacing(1.8, 16.7) === 1.8 * 1.25
    && wakeSpacing(1.9, 40) === 1.9 * 1.25
    && wakeSpacing(1.9, -10) === wakeSpacing(1.9, 10));
  chk('ring spans ~4.8s where radius cap allows (Drive66 lane09)',
    near(WAKE_PLAYER_MAX * wakeSpacing(1.9, 5) / 5, 4.8, .05)
    && WAKE_PLAYER_MAX * wakeSpacing(1.9, 10) / 10 > 4);
  // Simulate passes: point disturbed 1.5 s ago must still be in
  // the ring (pre-fix: recycled, influence exactly 0).
  for (const [mode, v] of [['horse', 16.7], ['vehicle', 20]] as const) {
    const w = new CropWake(), r = cropActorRadius(mode);
    for (let t = 0; t <= 3; t += 1 / 60)
      w.stamp(v * t, 0, r, 1, t, v);
    const behind = w.influence(v * 1.5, 0, 3); // passed at t=1.5
    chk(`${mode} wake alive 1.5s behind at ${v} m/s`,
      behind > .08, `influence=${behind.toFixed(3)}`);
  }
  // Continuity at the spacing cap: midpoint between two stamps a
  // full radius apart sums both falloffs to ~full amp, not a gap.
  const wc = new CropWake();
  wc.stamp(0, 0, 1.9, 1, 0, 40);
  wc.stamp(1.9 * 1.25, 0, 1.9, 1, 0, 40); // max spacing 1.25r
  chk('no dotted gap at max spacing',
    wc.influence(1.9 * .625, 0, 0) > .4,
    `mid=${wc.influence(1.9 * .625, 0, 0).toFixed(3)}`);
}

// --- Perf guard: fixed cap, no per-frame allocation ---------------
{
  chk('WAKE_MAX = 24 player + 6 ambient (shader loop bound)',
    WAKE_PLAYER_MAX === 24 && WAKE_AMBIENT_MAX === 6 && WAKE_MAX === 30);
  const w = new CropWake();
  const out: WakeUniform[] = Array.from({ length: WAKE_MAX },
    () => ({ x: 0, y: 0, z: 1, w: 0 }));
  const ids = [...out];
  for (let f = 0; f < 600; f++) { // 10 s at 60 fps driving a field
    w.stamp(f * .25, Math.sin(f * .1) * 3, 1.9, 1, f / 60);
    w.update(f / 60, out);
  }
  chk('update writes in place (same uniform objects)',
    out.every((o, i) => o === ids[i]));
  chk('uniform amps finite + signed-bounded (spring overshoot)',
    out.every(o => isFinite(o.w) && o.w >= -1 && o.w <= 1));
  chk('active bounded after 600 frames', w.active <= WAKE_MAX);
  const glsl = cropSwayGlsl(CROP_AMP_SARSON);
  chk('GLSL loop bound = WAKE_MAX',
    glsl.includes(`ci < ${WAKE_MAX}`));
  chk('GLSL no reversed smoothstep (undefined in spec)',
    !/smoothstep\(uCrop|smoothstep\(cs\.z/.test(glsl)
    && glsl.includes('1.0 - smoothstep(0.0, uCropActor.z'));
  chk('GLSL wind direction matches CPU',
    glsl.includes(`cbend * vec2(${CROP_WIND_X.toFixed(3)}, `
      + `${CROP_WIND_Z.toFixed(3)})`));
  // Drive64: offsets must be converted world -> plant-local, never
  // added raw to transformed (instance yaw/scale would rotate and
  // rescale them — the pre-fix shader did exactly that).
  chk('GLSL converts offset via instance basis columns',
    glsl.includes('vec2(dot(ccol0, coff), dot(ccol2, coff))')
    && glsl.includes('instanceMatrix[0].xz')
    && glsl.includes('instanceMatrix[2].xz')
    && !glsl.includes('transformed.x +=')
    && !glsl.includes('transformed.z +='));
  chk('GLSL dip unscaled by instance height',
    glsl.includes('/ max(instanceMatrix[1].y, .0001)'));
}

// --- Drive64: world offset survives instance yaw + scale ----------
// Plants get hash yaw 0..pi and xz scale .85-1.35 (testLoop plant()).
// Forward-transform the local offset through three's Y-rotation
// basis columns (col0.xz = s*(cos,-sin), col2.xz = s*(sin,cos);
// project_vertex: mvPosition = instanceMatrix * vec4(transformed,1))
// and demand the intended WORLD offset back, for wind and for an
// actor parting push in every direction.
{
  let worst = 0, worstMag = 0;
  const winds: [number, number][] = [
    [CROP_WIND_X * CROP_AMP_SARSON, CROP_WIND_Z * CROP_AMP_SARSON]];
  for (let a = 0; a < Math.PI * 2; a += .37)
    winds.push([Math.cos(a) * .22, Math.sin(a) * .22]); // parting push
  for (const yaw of [0, .35, .7, 1.2, Math.PI / 2, 2.4, Math.PI, 4.2])
    for (const s of [.85, 1, 1.35])
      for (const [wx, wz] of winds) {
        const [lx, lz] = cropWorldToLocal(wx, wz, yaw, s);
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const bx = s * c * lx + s * sn * lz;   // col0.x*lx + col2.x*lz
        const bz = -s * sn * lx + s * c * lz;  // col0.z*lx + col2.z*lz
        worst = Math.max(worst, Math.hypot(bx - wx, bz - wz));
        worstMag = Math.max(worstMag,
          Math.abs(Math.hypot(bx, bz) - Math.hypot(wx, wz)));
      }
  chk('world offset exact after instance yaw/scale (wind+parting)',
    worst < 1e-9, `worst=${worst.toExponential(2)}`);
  chk('tip bend magnitude unscaled by plant size', worstMag < 1e-9,
    `worst=${worstMag.toExponential(2)}`);
  // Regression witness: the old raw-local add at yaw pi/2, s=1.35
  // sent the wind to (+.076,-.174) instead of (+.129,+.056).
  const [ox, oz] = [CROP_WIND_Z * CROP_AMP_SARSON * 1.35,
    -CROP_WIND_X * CROP_AMP_SARSON * 1.35];
  chk('old raw-local wind really was wrong at yaw pi/2',
    ox > 0 && oz < 0 && Math.hypot(ox, oz) > CROP_AMP_SARSON * 1.3);
}

// --- Drive66: travelling gust, speed spacing, push centre --------
{
  // Gust front advects downwind at CROP_WIND_SPEED: the gust 30 m
  // downwind now equals the gust here 30/6 = 5 s ago (correlation
  // lag search, not just formula constants). Old chop term had no
  // spatial phase and flutter travelled upwind.
  let bestLag = -1, bestErr = 1e9;
  for (let lag = 0; lag <= 10; lag += .1) {
    let err = 0, n = 0;
    for (let t = 20; t < 80; t += .2) {
      const d = cropGust(t + lag, 30 * CROP_WIND_X, 30 * CROP_WIND_Z)
        - cropGust(t, 0, 0);
      err += d * d; n++;
    }
    if (err / n < bestErr) { bestErr = err / n; bestLag = lag; }
  }
  chk('gust front travels downwind at ~6 m/s',
    near(bestLag, 30 / CROP_WIND_SPEED, .35) && bestErr < .01,
    `lag=${bestLag.toFixed(1)}s err=${bestErr.toFixed(4)}`);
  // Whole bend (gust + flutter) repeats 30 m downwind, 5 s later.
  let bendErr = 0;
  for (let t = 20; t < 80; t += .2) {
    const a = cropWindBend(t, 0, 0, CROP_AMP_SARSON, 1);
    const b = cropWindBend(t + 5, 30 * CROP_WIND_X, 30 * CROP_WIND_Z,
      CROP_AMP_SARSON, 1);
    bendErr = Math.max(bendErr, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  chk('bend pattern advects downwind (flutter included)',
    bendErr < .01, `maxErr=${bendErr.toFixed(4)}m`);
  // Speed-aware spacing: ring spans ~4.8 s at gallop/fast drive,
  // so stamps are recycled near the cutoff, not at 41-69% amp.
  chk('spacing speed-aware, ring spans ~4.8s',
    near(wakeSpacing(cropActorRadius('horse', 9), 9), 1.8)
    && near(wakeSpacing(cropActorRadius('vehicle', 18), 18), 3.6)
    && near(WAKE_PLAYER_MAX * wakeSpacing(3.2, 18) / 18, 4.8)
    && near(wakeSpacing(3.2, 25), 4.0), // 1.25R overlap cap
    `veh18=${wakeSpacing(3.2, 18)} veh25=${wakeSpacing(3.2, 25)}`);
  chk('stamp recycled near cutoff amp, not mid-spring',
    Math.abs(wakeAmpAt(1, 4.8)) < .08,
    `amp@4.8s=${wakeAmpAt(1, 4.8).toFixed(3)}`);
  // Centre push fade: no sideways shove at d=0, full by .35 m.
  chk('push weight fades at centre',
    cropPushWeight(0) === 0 && cropPushWeight(.35) === 1
    && cropPushWeight(.175) > .4 && cropPushWeight(.175) < .6);
  const glsl = cropSwayGlsl(CROP_AMP_SARSON);
  chk('GLSL signed wake + shake along push + centre fade',
    glsl.includes('abs(cs.w)')
    && glsl.includes('cdir * cshake')
    && glsl.includes('smoothstep(0.0, .35, cdist)')
    && glsl.includes('clamp(cak, 0.0, 1.0)')
    && !glsl.includes('vec2(cshake, -cshake)'));
  chk('GLSL gust/flutter advect downwind (k = omega/6)',
    glsl.includes('calong * .117') && glsl.includes('calong * .285')
    && glsl.includes('calong * .267'));
}

// --- Drive67: ambient bodies (unridden horse/stock/small/NPC) -----
// Pre-fix the only disturbance source was the player: a loose horse
// crossing sarson parted/shook nothing. Ambient lane + actor2 fix.
{
  // Profiles: horse = ridden profile exactly; stock narrower;
  // small stock narrow slot, never full shake; NPC = foot.
  chk('ambient horse = player horse profile',
    cropAmbientRadius('horse', 6.5) === cropActorRadius('horse', 6.5)
    && cropAmbientStrength('horse', 6.5)
      === cropActorStrength('horse', 6.5));
  chk('ambient foot = player foot profile',
    cropAmbientRadius('foot', 2) === cropActorRadius('foot', 2)
    && cropAmbientStrength('foot', 2) === cropActorStrength('foot', 2));
  chk('stock parts standing, below horse radius',
    cropAmbientRadius('stock', 0) === 1.5
    && cropAmbientStrength('stock', 0) === .45
    && cropAmbientRadius('stock', 6) < cropAmbientRadius('horse', 6));
  chk('small stock narrow, capped below full shake',
    near(cropAmbientRadius('small', 4.6), .85)
    && near(cropAmbientStrength('small', 4.6), .70)
    && cropShake(cropAmbientStrength('small', 4.6)) < .5
    && cropShake(cropAmbientStrength('horse', 6.5)) > .4
    && cropShake(cropAmbientStrength('horse', 11)) === 1,
    `smallShake=${cropShake(cropAmbientStrength('small', 4.6)).toFixed(2)}`);
  chk('ambient radii all > 0 (smoothstep edge1)',
    (['horse', 'stock', 'small', 'foot'] as const)
      .every(k => cropAmbientRadius(k, 0) > 0));
  // Lane isolation: a full ambient trail cannot evict the player's
  // stamps, and a full player trail cannot evict the ambient's.
  const w = new CropWake();
  w.stamp(0, 0, 2.6, 1, 0, 10); // player stamp at origin
  for (let i = 0; i < 40; i++) // ambient churn far away
    w.stamp(100 + i * 3, 100, 2.4, 1, i * .1, 6.5, 'ambient');
  chk('ambient churn cannot evict player stamp',
    w.influence(0, 0, .1) > .5, `${w.influence(0, 0, .1).toFixed(3)}`);
  const w2 = new CropWake();
  w2.stamp(50, 50, 2.4, 1, 0, 6.5, 'ambient');
  for (let i = 0; i < 60; i++) // player driving far away
    w2.stamp(i * 2, -50, 2.6, 1, i * .2, 10);
  chk('player trail cannot evict ambient stamp',
    w2.influence(50, 50, .1) > .5, `${w2.influence(50, 50, .1).toFixed(3)}`);
  // Ambient spacing law: 6-stamp lane, fleeing horse (6.5 m/s,
  // animals SPEC flee) spaces at the 1.25r cap, trail ~18 m.
  const hr = cropAmbientRadius('horse', 6.5);
  chk('ambient spacing capped at 1.25r, trail bounded',
    near(wakeSpacing(hr, 6.5, WAKE_AMBIENT_MAX), hr * 1.25)
    && WAKE_AMBIENT_MAX * wakeSpacing(hr, 6.5, WAKE_AMBIENT_MAX) < 20,
    `r=${hr.toFixed(2)} sp=${wakeSpacing(hr, 6.5, WAKE_AMBIENT_MAX).toFixed(2)}`);
  // Simulate the caller gate: fleeing horse crosses a field, point
  // passed 1 s ago still disturbed; 4 s ago recovered (spring+tail).
  const w3 = new CropWake();
  let lx = 1e9, lz = 1e9, stamps = 0;
  for (let t = 0; t <= 5; t += 1 / 60) {
    const x = 6.5 * t;
    const sp = wakeSpacing(hr, 6.5, WAKE_AMBIENT_MAX);
    if (Math.hypot(x - lx, 0 - lz) >= sp) {
      lx = x; lz = 0; stamps++;
      w3.stamp(x, 0, hr, cropAmbientStrength('horse', 6.5), t, 6.5,
        'ambient');
    }
  }
  chk('fleeing horse leaves wake 1s behind',
    w3.influence(6.5 * 4, 0, 5) > .05,
    `influence=${w3.influence(6.5 * 4, 0, 5).toFixed(3)} stamps=${stamps}`);
  chk('ambient wake recovered 4s behind',
    Math.abs(w3.influence(6.5 * 1, 0, 5)) < .1,
    `${w3.influence(6.5 * 1, 0, 5).toFixed(3)}`);
  chk('ambient stamps bounded by lane over 5s flee',
    stamps <= Math.ceil(6.5 * 5 / wakeSpacing(hr, 6.5,
      WAKE_AMBIENT_MAX)) + 1, `stamps=${stamps}`);
  // GLSL: second actor parting present, same centre fade.
  const glsl = cropSwayGlsl(CROP_AMP_SARSON);
  chk('GLSL actor2 parting + centre fade',
    glsl.includes('uCropActor2.w')
    && glsl.includes('smoothstep(0.0, uCropActor2.z, cdist2)')
    && glsl.includes('smoothstep(0.0, .35, cdist2)'));
}

// --- Wiring: shader + main actually drive it -----------------------
{
  const here = dirname(fileURLToPath(import.meta.url));
  const world = readFileSync(join(here, 'testLoop.ts'), 'utf8');
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('testLoop injects cropSwayGlsl + wake uniform',
    world.includes('cropSwayGlsl(amp)')
    && world.includes('sh.uniforms.uCropWake = cropWakeU'));
  chk('main stamps wake only moving in crop, ticks always',
    main.includes("surfKind === 'crop'")
    && main.includes('disturbCrops(ix, iz, cropR, cropStr, cropNow, spdA)')
    && world.includes('cropWake.stamp(x, z, radius, strength, nowS, speed)')
    && main.includes('tickCropWake(cropNow)'));
  chk('main modes: horse/foot/vehicle profiles',
    main.includes("riding ? 'horse' : onFoot ? 'foot' : 'vehicle'"));
  // Drive64 audit: the whole chain is live, not dead code — world
  // built at boot, both plant pools created + compaction-registered,
  // shader clock ticked per render, actor uniform written per frame,
  // compaction driven from main's frame loop.
  chk('main builds world + drives compaction per frame',
    main.includes('buildWorld(scene')
    && main.includes('updateWorldInstances(cam, sun)'));
  chk('testLoop creates sarson+wheat pools, registers compaction',
    world.includes('plant(true, sarsonIdx')
    && world.includes('plant(false, stubbleIdx')
    && world.includes('registerCompactable(mesh,'));
  chk('shader clock + actor uniform actually written',
    world.includes('mesh.onBeforeRender = () => { cropTimeU.value') // Drive70 shared clock
    && main.includes('cropActor.value.set(ix, iz, cropR, cropStr)'));
  // Drive67: ambient chain is live — animals feed (no-alloc), main
  // gates per body + writes actor2, testLoop binds the uniform and
  // the ambient stamp entry; edge sampling replaces centre-only.
  const animals = readFileSync(join(here, 'animals.ts'), 'utf8');
  chk('animals cropActors feed exists, ridden flagged',
    animals.includes('cropActors(out:')
    && animals.includes('o.ridden = !!a.ridden'));
  chk('main drives ambient bodies + actor2 + edge sampling',
    main.includes('animals.cropActors(cropAmbSlots)')
    && main.includes('disturbCropsAmbient(x, z, r, str, cropNow)')
    && main.includes('cropActor2.value.set(ambX, ambZ, ambR, ambStr)')
    && main.includes("nearCrop(ix, iz, cropR)")
    && main.includes("ambBody(32 + j, n.x, n.z"));
  chk('testLoop binds actor2 uniform + ambient stamp',
    world.includes('sh.uniforms.uCropActor2 = cropActor2')
    && world.includes("cropWake.stamp(x, z, radius, strength, nowS, 0, 'ambient')"));
}

chk('Drive68 airborne crop wash scales down, floor .25',
  cropAirScale(0) === 1 && cropAirScale(-1) === 1
  && Math.abs(cropAirScale(1.13) - .3785) < .01
  && cropAirScale(3) === .25
  && cropAirScale(.5) > cropAirScale(1));
{ const main2 = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'main.ts'), 'utf8');
  chk('Drive68 main: no wake stamps airborne, landing burst, hoof dust',
    main2.includes('cropAirScale(ridePose.y)')
    && main2.includes('rideLandBurst')
    && main2.includes('rideEffects(ridePose.speed)')); }
// --- Drive68 lane09: capsule actor, crop dust, rusty palette -----
{
  // Half-lengths: foot point, horse body, vehicle footprint half.
  chk('halfLen foot/horse/truck/cycle',
    cropActorHalfLen('foot', 2.1) === 0
    && near(cropActorHalfLen('horse'), 1.05)
    && near(cropActorHalfLen('vehicle', 2.1), 2.1)
    && near(cropActorHalfLen('vehicle', .45), .45)
    && cropActorHalfLen('vehicle', 99) === 2.4);
  // Truck at origin heading +z, standstill radius 1.9 strength .5:
  // plant at the nose (z=3.0) was OUTSIDE the old centre circle
  // (influence 0, through the cab); capsule parts it. Same tail,
  // and beside the cab. Side plant unchanged vs circle.
  const r = cropActorRadius('vehicle', 0), st = cropActorStrength('vehicle', 0);
  const noseOld = cropActorInfluence(0, 3.0, 0, 0, 0, 1, 0, r, st);
  const nose = cropActorInfluence(0, 3.0, 0, 0, 0, 1, 2.1, r, st);
  const tail = cropActorInfluence(0, -3.0, 0, 0, 0, 1, 2.1, r, st);
  const cabSide = cropActorInfluence(1.2, 2.1, 0, 0, 0, 1, 2.1, r, st);
  const cabSideOld = cropActorInfluence(1.2, 2.1, 0, 0, 0, 1, 0, r, st);
  const noseFast = cropActorInfluence(0, 3.0, 0, 0, 0, 1, 2.1,
    cropActorRadius('vehicle', 18), cropActorStrength('vehicle', 18));
  chk('truck nose/tail/cab-side now parted (was 0)',
    noseOld === 0 && cabSideOld === 0
    && nose > .25 && tail > .25 && cabSide > .12 && noseFast > .7,
    `nose=${nose.toFixed(2)} tail=${tail.toFixed(2)} cab=${cabSide.toFixed(2)}`);
  // Capsule distance: on-segment plant dist = lateral offset only;
  // beyond the end it is distance to the endpoint; heading rotates.
  chk('capsule dist lateral/endpoint/rotated',
    near(cropCapsule(1.2, 2.1, 0, 0, 0, 1, 2.1)[0], 1.2)
    && near(cropCapsule(0, 3.0, 0, 0, 0, 1, 2.1)[0], .9)
    && near(cropCapsule(3.0, 0, 0, 0, 1, 0, 2.1)[0], .9)
    && near(cropCapsule(5, 5, 5, 5, .6, .8, 1.05)[0], 0));
  // Horse head plant (1.6 m ahead, gallop radius 2.7): capsule
  // influence near-full where circle gave ~half.
  const hNose = cropActorInfluence(0, 1.6, 0, 0, 0, 1,
    cropActorHalfLen('horse'), cropActorRadius('horse', 16.7), 1);
  const hOld = cropActorInfluence(0, 1.6, 0, 0, 0, 1, 0,
    cropActorRadius('horse', 16.7), 1);
  chk('horse head plants shake near-full', hNose > .85 && hOld < .75,
    `capsule=${hNose.toFixed(2)} circle=${hOld.toFixed(2)}`);
  const glsl = cropSwayGlsl(CROP_AMP_SARSON);
  chk('GLSL capsule segment clamp',
    glsl.includes('uCropActorDir.xy * clamp(')
    && glsl.includes('-uCropActorDir.z, uCropActorDir.z)'));
  // Dust: crop fires per mode/speed (was grass-only in main);
  // walking none, gallop/fast-drive a plume, caps pool-safe.
  chk('crop dust foot walk 0 / sprint >0 capped',
    cropDustRate('crop', 'foot', 1.4) === 0
    && cropDustRate('crop', 'foot', 4.5) > 3
    && cropDustRate('crop', 'foot', 9) === 6);
  chk('crop dust horse trot/gallop',
    cropDustRate('crop', 'horse', 1) === 0
    && cropDustRate('crop', 'horse', 6) > 8
    && cropDustRate('crop', 'horse', 16.7) === 24);
  chk('crop dust vehicle field drive',
    cropDustRate('crop', 'vehicle', 1) === 0
    && cropDustRate('crop', 'vehicle', 10) > 15
    && cropDustRate('crop', 'vehicle', 25) === 30);
  chk('grass dust rate unchanged, other surfaces 0',
    near(cropDustRate('grass', 'vehicle', 10), 20)
    && cropDustRate('grass', 'foot', 1) === 0
    && cropDustRate('pucca', 'vehicle', 20) === 0
    && cropDustRate('water', 'horse', 12) === 0);
  chk('dust strength grows with speed, capped 1',
    cropDustStrength('horse', 0) < cropDustStrength('horse', 12)
    && cropDustStrength('vehicle', 15) === 1
    && cropDustStrength('foot', 4.5) === .3);
  // Rusty palette: no saturated toy yellow/green left; tint warm,
  // never brightens past 1 (old max 1.08/1.04/.92).
  const hex = (h: string) => [1, 3, 5].map(i =>
    parseInt(h.slice(i, i + 2), 16) / 255);
  const sat = (h: string) => { const c = hex(h);
    return Math.max(...c) - Math.min(...c); };
  chk('palette flowers dusty (sat < .62, was .75)',
    CROP_PALETTE.flowers.every(f => sat(f) < .62)
    && !CROP_PALETTE.flowers.includes('#f7dc5a' as never),
    CROP_PALETTE.flowers.map(f => sat(f).toFixed(2)).join(','));
  let tintOk = true;
  for (let k = 0; k <= 1; k += .05) {
    const [tr, tg, tb] = cropInstanceTint(k);
    if (!(tr <= 1 && tg <= 1 && tb <= 1 && tr > tb && tg > tb)) tintOk = false;
  }
  chk('instance tint warm rusty, never >1', tintOk
    && near(cropInstanceTint(1)[0], .98) && near(cropInstanceTint(0)[2], .66));
  // Wiring: capsule uniform + dust + theme env actually driven.
  const here = dirname(fileURLToPath(import.meta.url));
  const world = readFileSync(join(here, 'testLoop.ts'), 'utf8');
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('testLoop capsule uniform + fodder env + palette/tint',
    world.includes('sh.uniforms.uCropActorDir = cropActorDir')
    && world.includes('uniform vec4 uCropActorDir;')
    && world.includes('envMapIntensity: THEME_RECIPE.fodder.envMapIntensity')
    && world.includes('CROP_PALETTE.flowers')
    && world.includes('cropInstanceTint(pl.k)')
    && !world.includes('#f7dc5a') && !world.includes('#6d8438'));
  chk('main sets capsule dir + crop dust behind actor',
    main.includes('cropActorDir.value.set(Math.sin(ih), Math.cos(ih), cropHalf, 0)')
    && main.includes('cropDustRate(surfKind, cropMode, spdA)')
    && main.includes("-Math.sin(ih) * iSpeed")
    && main.includes("kind === 'crop'")
    && main.includes('ambDustAcc')); // Drive68 ambient pollen
}

// --- Drive70 lane12: scrub tufts sway/part + rusty palette -----
{
  // Tuft amp: visible tip bend, stiffer than sarson/stubble.
  chk('tuft amp band', CROP_AMP_TUFT > .03 && CROP_AMP_TUFT < CROP_AMP_STUBBLE
    && cropSwayGlsl(CROP_AMP_TUFT).includes(CROP_AMP_TUFT.toFixed(3)));
  // Palette: no channel > .78, spread <= .34 (old tone 1.05/.92/.58
  // spread .47), root darker than tip, tip never near-white.
  chk('tuft tones dusty bounded',
    TUFT_TONES.length === 5
    && TUFT_TONES.every(tn => Math.max(...tn) <= .78
      && Math.max(...tn) - Math.min(...tn) <= .34)
    && TUFT_ROOT.every((c, i) => c < TUFT_TIP[i])
    && Math.max(...TUFT_TIP) <= .64);
  // Worst effective tip albedo (tone x factor x tip) <= .52,
  // was .97/.89/.33 (1.05 x 1.18 x .78) — the lime-white read.
  let worst = 0, tintOk = true;
  for (let i = 0; i < TUFT_TONES.length; i++)
    for (let k = 0; k <= 1; k += .1) {
      const c = grassTuftTint(i, k);
      worst = Math.max(worst, c[0] * TUFT_TIP[0], c[1] * TUFT_TIP[1],
        c[2] * TUFT_TIP[2]);
      if (c.some((v, j) => v > TUFT_TONES[i][j] * 1.021)) tintOk = false;
    }
  chk('tuft worst tip albedo <=.52 (was .97)', worst <= .52 && tintOk,
    `worst=${worst.toFixed(3)}`);
  chk('tuft tint wraps/clamps safely',
    grassTuftTint(-1, 2)[0] === grassTuftTint(4, 1)[0]
    && grassTuftTint(0, -1)[0] < grassTuftTint(0, 1)[0]);
  // Wiring: tuft mat shares shader+uniforms+fodder env, geo has
  // uv.y, shared clock, old bright tones gone; main stamps grass.
  const here = dirname(fileURLToPath(import.meta.url));
  const world = readFileSync(join(here, 'testLoop.ts'), 'utf8');
  const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
  chk('testLoop tufts sway on fodder recipe',
    world.includes('cropSwayGlsl(CROP_AMP_TUFT)')
    && world.includes("tuftMat.customProgramCacheKey = () => 'grass-tuft-crop-sway'")
    && world.includes('grassTuftTint(toneIdx, hash2(i, salt + 2))')
    && world.includes("tuftGeo.setAttribute('uv'")
    && world.includes('export const cropTimeU')
    && !world.includes('[1.05, .92, .58]')
    && !world.includes('[.78, .82, .48]'));
  chk('main wake stamps grass (tuft trail recovers)',
    main.includes("surfKind === 'crop' || surfKind === 'grass'"));
}

console.log(`cropSway: ${pass} pass, ${fail} fail`);
if (fail) throw new Error(`${fail} cropSway checks failed`);
