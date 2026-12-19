import * as THREE from 'three';

// Unified auto camera (plan): always behind velocity, engage 0.5 m/s, zero
// grace, drag is temporary and springs back over ~1.2 s, reverse swing with
// hysteresis, speed FOV/pullback, obstacle pull-in so the camera does not
// clip through buildings/trees. No stacked lags: yaw has heading-rate
// feedforward and camera position is set directly (only yaw/dist smooth;
// pull-in smooths a distance fraction, never yaw, so alignment feel is
// unchanged).
export const CAM = {
  engage: 0.5, grace: 0, springback: 1.2, slipLeadMax: 0.15,
  // yaw correction angular cap: normal driving errors are small and never
  // reach it; a reverse swing (pi error) takes ~0.9 s instead of whipping
  // at rate*error = ~15.7 rad/s. Landing thump: max dip (m) and duration.
  swingRate: 5.0, thumpDip: 0.35, thumpTime: 0.45, // h14 swingRate: reverse t90 ~0.6s (was 0.87s side-on) thumpDip: 0.35, thumpTime: 0.45,
  // pull-in: pad added to each obstacle radius (near plane is 0.1, so 0.35
  // keeps the lens clear of the wall), closest the camera may get to the
  // target, smoothing rates (fast in so a swing into a wall barely clips,
  // slower out so leaving a wall does not pop), extra height at full pull.
  pullPad: 0.35, pullMin: 1.2, pullInRate: 16, pullOutRate: 6, pullLift: 2.2, // h14: 45/s snapped 2.9m in one frame
};

// atan2 form: the ((a+3pi)%2pi)-pi shortcut breaks for a < -3pi (JS %
// keeps the dividend's sign), which sustained left turns / disengaged
// rotation can reach since heading accumulates unbounded.
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class ChaseCamera {
  yaw = 0; pitch = .24; dist = 8;
  baseDist = 8.5; pullMinDist = 3.4; // h14: per-vehicle framing/pull floor, set by main.ts
  private dragYaw = 0; private dragPitch = 0; private dragging = false;
  private prevHeading: number | null = null;
  private reversing = false;
  // Smoothed fraction of `dist` the pull-in currently allows (1 = clear).
  // A fraction, not an absolute distance, so when clear the speed pullback
  // in `dist` passes through with zero added lag.
  private pullFrac = 1;
  private alignTarget: number | null = null; // drive8: eased re-enter alignment
  private alignT = 0; // drive9: align expires (was: never, fought steering)
  private smoothY: number | null = null; // drive4: breaker bob filter
  private thumpT = Infinity; private thumpAmp = 0;
  private prevY: number | null = null; private prevVy = 0;
  // Highest target.y since the current fall began (drop accumulation).
  private fallPeak: number | null = null;
  cam: THREE.PerspectiveCamera;
  constructor(cam: THREE.PerspectiveCamera) { this.cam = cam; }

  drag(dx: number, dy: number, _now: number) {
    this.dragging = true;
    this.dragYaw = Math.max(-2.6, Math.min(2.6, this.dragYaw - dx * .005));
    this.dragPitch = Math.max(-.25, Math.min(.45, this.dragPitch + dy * .003));
  }
  releaseDrag() { this.dragging = false; }

  /** Drive8: ease yaw behind `heading` instead of snapping (E re-enter
   *  could jump the camera up to 180° in one frame). update() arcs at
   *  swingRate until aligned, even at standstill. */
  alignTo(heading: number) { this.alignTarget = heading; this.alignT = 1.2; this.reversing = false; }

  /** Landing thump (plan): brief damped camera dip. Integrator may call
   *  this on touchdown (strength 0..1); update() also auto-detects a fall
   *  stopping from target.y. main.ts passes real ground height
   *  (heightAt: road .06, bridge deck .105, canal bank crest .42), so
   *  the drops that exist are ~.25-.42 m bank-to-grade, not airborne
   *  falls: detection is drop-accumulation based (below), with the
   *  fast-fall path kept for any future airborne physics. */
  thump(strength = 1) {
    this.thumpAmp = Math.max(this.thumpAmp, Math.max(0, Math.min(1, strength)));
    this.thumpT = 0;
  }

  // `obstacles` (optional, world colliders as XZ circles, treated as
  // vertical cylinders) enables pull-in; omit it and behaviour is exactly
  // as before. The integrator passes the world's colliders here.
  update(dt: number, now: number, target: THREE.Vector3, heading: number, speed: number, slip: number, onFoot: boolean, obstacles?: { x: number; z: number; r: number }[],
         boxes?: { x: number; z: number; hw: number; hd: number; rot: number }[],
         steerIn = 0, throttleIn = 0) {
    // Reverse swing on throttle INTENT (drive9): waiting for speed<-0.25
    // then arcing at soft gain took 1.35s to get behind the velocity and
    // 1.42s back. Pressing S at a standstill / slow roll starts the
    // swing now; pressing W while reversing swings back before the car
    // has stopped. Speed hysteresis remains as the no-input fallback.
    if (onFoot) this.reversing = false;
    else if (throttleIn < 0 && speed < 0.8) this.reversing = true;
    else if (throttleIn > 0) this.reversing = false; // W intent: swing back now, not after stopping
    else if (speed < -0.25) this.reversing = true;
    else if (speed > -0.05) this.reversing = false;

    // clamp: max authored yaw is 80 deg/s (1.4 rad/s); anything faster is
    // a heading discontinuity (teleport/switch/dialogue), not a turn, and
    // must not whip the camera through feedforward in one frame
    const headingRate = this.prevHeading === null || dt <= 0 ? 0
      : Math.max(-2.5, Math.min(2.5, wrapPi(heading - this.prevHeading) / dt));
    this.prevHeading = heading;

    // Drive9 align: REPLACES normal correction under one cap (was:
    // stacked on top, 573deg/s combined) and cancels on steer input,
    // speed above engage, or after 1.2s (was: never expired, fought
    // steering with +31deg lag 2s after re-enter).
    if (this.alignTarget !== null) {
      this.alignT -= Math.max(0, dt);
      if (this.alignT <= 0 || Math.abs(steerIn) > .01 || Math.abs(speed) > CAM.engage)
        this.alignTarget = null;
    }
    if (this.alignTarget !== null && dt > 0) {
      const err = wrapPi(this.alignTarget - this.yaw);
      if (Math.abs(err) < .01) { this.yaw += err; this.alignTarget = null; }
      else {
        // Gain/cap sized to COMPLETE a 180deg ease inside the 1.2s
        // window (probe: 3.2/2.8 expired at ~14deg off, then standstill
        // has no normal correction to finish it). Single cap 240deg/s
        // vs the old stacked 573deg/s.
        const step = err * (1 - Math.exp(-dt * 6));
        const cap = 4.2 * dt;
        this.yaw += Math.max(-cap, Math.min(cap, step));
      }
    } else if (onFoot || Math.abs(speed) >= CAM.engage || throttleIn !== 0
        || (Math.abs(speed) >= .15 && Math.abs(headingRate) > .02)) { // throttleIn: reverse swing starts at standstill, not at engage speed // drive5: parking-speed heading change accumulated 1:1 as lag
      const lead = Math.max(-CAM.slipLeadMax, Math.min(CAM.slipLeadMax, slip));
      // Drive9 small yaw lead into the turn (heading-rate anticipates
      // where the nose is going; capped ~5deg so it never feels glued).
      const turnLead = Math.max(-.09, Math.min(.09, headingRate * .09));
      const want = heading - slip + lead + turnLead + (this.reversing ? Math.PI : 0); // h14: behind VELOCITY (heading-slip), lead toward nose
      // feedforward carries most of the turn; feedback cleans the rest.
      // Steady-state lag in a sustained turn ~3deg at Rmin@50, ~7deg at
      // full lock (drive3 softer gains; measured, verifier 2026-12-19).
      // Drive3: less feedforward (.8->.55) + softer feedback (3.6->2.6):
      // camera trails the turn with visible weight instead of rotating
      // locked to the nose (glued camera hid the steering transient).
      // Drive9: big errors (reverse swing, drift recovery) get faster
      // feedback + higher cap — pi error reaches +-20deg in ~0.5s
      // (was 1.35s); small-error driving feel is unchanged.
      this.yaw += headingRate * dt * .55;
      const err = wrapPi(want - this.yaw);
      const big = Math.abs(err) > .5;
      const corr = err * (1 - Math.exp(-Math.max(0, dt) * (big ? 7 : 2.6)));
      const cap = (big ? 7.5 : CAM.swingRate) * Math.max(0, dt);
      this.yaw += Math.max(-cap, Math.min(cap, corr));
    }
    if (!this.dragging) {
      // spring back over ~1.2 s (90% returned), starting at release;
      // snap the exponential tail to exactly zero
      const k = Math.exp(-dt * (Math.log(10) / CAM.springback));
      this.dragYaw *= k; this.dragPitch *= k;
      if (Math.abs(this.dragYaw) < 5e-4) this.dragYaw = 0;
      if (Math.abs(this.dragPitch) < 5e-4) this.dragPitch = 0;
    }
    // Landing detection from target.y. The world is flat with sampled
    // surface heights (main heightAt), so a "landing" is a continuous
    // descent of >=.16 m (canal bank crest -> grade is .25-.42 m; road
    // edge steps are .03-.06 m and must not thump, however fast the
    // one-frame vy looks) that then stops, having actually been
    // falling (prevVy < -.45 m/s: walking down a bank is ~-.55,
    // driving off one at speed -1..-3, creeping -.2). Strength scales
    // with drop and fall speed; a genuine fast fall (prevVy < -2.5,
    // future airborne physics) thumps harder. A big one-frame jump
    // from not-falling is a teleport/vehicle switch, never a landing:
    // reset, no thump. (Verified offline against bank/road/deck/
    // teleport height traces.)
    const ty = isFinite(target.y) ? target.y : (this.prevY ?? 0);
    if (dt > 0 && this.prevY !== null && this.fallPeak !== null) {
      const dy = ty - this.prevY, vy = dy / dt;
      if (Math.abs(dy) > 1.5 || (Math.abs(dy) > .15 && Math.abs(this.prevVy) < .55)) { // h12 verifier: .16-.25m enter/exit teleport must not thump
        this.fallPeak = ty; this.prevVy = 0;
      } else {
        if (ty > this.fallPeak) this.fallPeak = ty;
        const drop = this.fallPeak - ty;
        if (vy >= -.4 && drop >= .16 && this.prevVy < -2.5)
          this.thump(Math.min(1, -this.prevVy / 8));
        else if (vy >= -.4 && drop >= .16 && this.prevVy < -.45)
          this.thump(Math.min(1, drop / .45) * Math.min(1, .3 - this.prevVy / 2.5));
        if (vy >= -.05) this.fallPeak = ty; // grounded/rising: next fall starts here
        this.prevVy = vy;
      }
    } else if (this.fallPeak === null) this.fallPeak = ty;
    this.prevY = ty;
    this.thumpT += Math.max(0, dt);
    // damped dip: down fast, one small rebound, gone by thumpTime
    const thumpDip = this.thumpT < CAM.thumpTime
      ? this.thumpAmp * CAM.thumpDip * 3.0 * Math.sin(Math.PI * this.thumpT / CAM.thumpTime) // h14: envelope peaked at .33x, dip was 11cm invisible
        * Math.exp(-3 * this.thumpT / CAM.thumpTime) : 0;
    if (this.thumpT >= CAM.thumpTime) this.thumpAmp = 0;
    const yaw = this.yaw + this.dragYaw;
    const pitch = Math.max(.05, Math.min(.75, this.pitch + this.dragPitch));
    const wantDist = this.baseDist + Math.min(.7, Math.abs(speed) * .035); // drive5: pullback muted speed sensation
    this.dist += (wantDist - this.dist) * (1 - Math.exp(-Math.max(0, dt) * 2.5));

    // Obstacle pull-in: cast the XZ segment target -> desired camera
    // position against each obstacle circle (vertical cylinder, so height
    // is ignored) and cap the horizontal reach at the nearest entry point.
    // Runs after yaw/pitch/dist are settled, so it composes with drag,
    // reverse swing and speed pullback without touching any of them.
    const cosPitch = Math.cos(pitch);
    const horizDist = this.dist * cosPitch;
    let allowedHoriz = horizDist;
    if (obstacles && obstacles.length && horizDist > 1e-6) {
      // Unit XZ direction from target toward the desired camera position.
      const ux = -Math.sin(yaw), uz = -Math.cos(yaw);
      for (const o of obstacles) {
        if (!(o.r >= 0)) continue; // also skips NaN radius
        const R = o.r + CAM.pullPad;
        const dx = o.x - target.x, dz = o.z - target.z;
        const tc = dx * ux + dz * uz; // centre's distance along the ray
        if (!(tc > -R && tc < horizDist + R)) continue; // behind / beyond
        const perp2 = dx * dx + dz * dz - tc * tc;
        if (!(perp2 < R * R)) continue; // ray misses the circle
        const enter = tc - Math.sqrt(R * R - perp2);
        // enter < 0: target centre inside this (approximate) circle —
        // normal when a vehicle's nose/tail touches a house/tree, since
        // footprint contact leaves the centre inside the collider. If the
        // obstacle centre lies toward the camera (tc > 0) the camera ray
        // exits through the obstacle: pull to minimum. Only ignore when
        // the camera heads away from the centre.
        if (enter < 0) { if (tc > 0) allowedHoriz = 0; continue; }
        if (enter < allowedHoriz) allowedHoriz = enter;
      }
    }
    // Drive8: buildings are OBBs — circle colliders alone let the camera
    // clip through house walls/corners. Slab ray test in box-local space
    // (inverse THREE rotation, same convention as sim/collision.ts),
    // box inflated by pullPad.
    if (boxes && boxes.length && horizDist > 1e-6) {
      const ux = -Math.sin(yaw), uz = -Math.cos(yaw);
      for (const b of boxes) {
        const dx = target.x - b.x, dz = target.z - b.z;
        if (dx * dx + dz * dz > (horizDist + Math.hypot(b.hw, b.hd) + CAM.pullPad) ** 2) continue;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const ox = dx * cos - dz * sin, oz = dx * sin + dz * cos; // origin, local
        const lx = ux * cos - uz * sin, lz = ux * sin + uz * cos; // ray dir, local
        let tMin = -Infinity, tMax = Infinity, miss = false;
        for (const [o, d, half] of [[ox, lx, b.hw + CAM.pullPad], [oz, lz, b.hd + CAM.pullPad]] as const) {
          if (Math.abs(d) < 1e-9) { if (Math.abs(o) > half) { miss = true; break; } continue; }
          let t1 = (-half - o) / d, t2 = (half - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) { miss = true; break; }
        }
        if (miss || tMax < 0) continue; // box behind the camera ray
        if (tMin < 0) { // target inside inflated box: ray exits through it
          if ((b.x - target.x) * ux + (b.z - target.z) * uz > 0) allowedHoriz = 0;
          continue;
        }
        if (tMin < allowedHoriz) allowedHoriz = tMin;
      }
    }
    // Convert the horizontal cap back to a `dist` fraction (same pitch),
    // never closer than pullMin to the target even if the obstacle is.
    const minFrac = Math.min(1, this.pullMinDist / this.dist); // h14: floor from vehicle centre must clear its half-length
    // Drive9: when the ray is truly blocked BEFORE the floor (backed
    // up to a house), the floor embedded the camera inside the wall.
    // Allow pulling below the floor to CAM.pullMin, compensated by
    // extra lift below so it looks down over the tail, not into it.
    const blockedBeforeFloor = allowedHoriz < this.pullMinDist * cosPitch;
    const floorFrac = blockedBeforeFloor
      ? Math.min(1, CAM.pullMin / this.dist) : minFrac;
    const wantFrac = horizDist > 1e-6
      ? Math.max(floorFrac, Math.min(1, allowedHoriz / horizDist)) : 1;
    const rate = wantFrac < this.pullFrac ? CAM.pullInRate : CAM.pullOutRate;
    this.pullFrac += (wantFrac - this.pullFrac) * (1 - Math.exp(-Math.max(0, dt) * rate));
    const effDist = Math.max(CAM.pullMin, this.dist * this.pullFrac);
    // Raise as the pull hardens (quadratic: negligible for a graze, ~1.7 m
    // at minimum distance) so a camera backed into a wall looks down over
    // the hero/vehicle instead of into its back.
    const pulled = 1 - this.pullFrac;
    const lift = pulled * pulled * CAM.pullLift
      + Math.max(0, this.pullMinDist - effDist) * .9; // drive9 below-floor lift

    // Camera Y rides the filtered body height, not raw centre ground:
    // a breaker at 50 bobbed the camera 8.5cm in 0.12s (drive4).
    if (this.smoothY === null || Math.abs(ty - this.smoothY) > 1) this.smoothY = ty;
    else this.smoothY += (ty - this.smoothY) * (1 - Math.exp(-Math.max(0, dt) / .15));
    const p = new THREE.Vector3(
      target.x - Math.sin(yaw) * cosPitch * effDist,
      Math.max(1.2, this.smoothY + Math.sin(pitch) * effDist + 1.6 + lift - thumpDip),
      target.z - Math.cos(yaw) * cosPitch * effDist);
    this.cam.position.copy(p);
    // lookAt dips less than the camera, so the thump reads as a nod
    this.cam.lookAt(target.x, this.smoothY + 1.4 - thumpDip * .4, target.z);
    const fov = 58 + Math.min(11, Math.abs(speed) * .5); // drive5: FOV carries speed feel, pullback doesn't
    const newFov = this.cam.fov + (fov - this.cam.fov) * (1 - Math.exp(-Math.max(0, dt) * 3));
    if (Math.abs(newFov - this.cam.fov) > .01) {
      this.cam.fov = newFov;
      this.cam.updateProjectionMatrix();
    }
  }
}
