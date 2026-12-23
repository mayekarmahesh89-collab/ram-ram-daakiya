// Drive61 wB: vehicle-vs-body (NPC / animal) momentum reaction.
//
// Before this, a player gaadi hitting a villager set a capped 8 m/s
// stagger velocity that the NPC loop then re-capped to the 1.7 m/s
// dodge speed in the same frame — the knockback was deleted before
// it moved anyone, nobody ever fell, and a creeping (<0.4 m/s)
// vehicle skipped contact entirely and passed through the body.
// Animals teleported to a flee target with no velocity at all.
//
// This module is the pure law; main.ts (NPCs) and animals.ts wire it.
// Impulse model: soft-body restitution e=0.12, victim delta-v along
// the contact normal = (1+e) * M/(M+m_eff) * closing, where m_eff =
// victimMass * brace (planted stock braces: a buffalo is not a 650 kg
// billiard ball, its legs/ground friction anchor it). Tangential
// friction carry is a smaller fraction. Vehicle scrub is the Newton
// reaction -(m_eff/M)*dvVictim, capped as a fraction of closing so a
// braced buffalo cannot reverse a truck through this term alone
// (animals.ts keeps its lossCap/stop vehicle numbers on top).
// Tiers are by victim delta-v, so mass and speed both matter: a
// cycle at 18 km/h knocks a person down, a truck at 4 km/h only
// staggers them, a truck at 22 km/h is severe.

export type CrushTier = 'nudge' | 'stagger' | 'knockdown' | 'severe';

export interface CrushImpact {
  tier: CrushTier;
  closing: number;        // m/s along normal, > 0
  dv: number;             // victim delta-v magnitude, m/s
  victimVx: number; victimVz: number;   // victim velocity after hit
  vehDvx: number; vehDvz: number;       // vehicle velocity change (scrub)
  launchVy: number;       // initial vertical velocity, m/s
  tumbleRate: number;     // rad/s pitch (person) / roll (quadruped)
  staggerFor: number;     // s of stagger (stagger tier; else 0)
  downFor: number;        // s lying down after landing (0 = stays up)
  getUpFor: number;       // s to rise once downFor elapses
  thud: number;           // 0..1 impact thud strength for audio.crash
  severity: number;       // 0..1
}

const clamp = (x: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, x));

export function crushTierFor(dv: number): CrushTier {
  if (!isFinite(dv) || dv < 1.1) return 'nudge';
  if (dv < 2.8) return 'stagger';
  if (dv < 5.5) return 'knockdown';
  return 'severe';
}

/** Momentum impact of a vehicle on a body. (nx,nz) is the unit
 *  contact normal pointing vehicle -> victim. Returns null when
 *  separating / non-finite (no phantom impulse, no NaN velocity). */
export function crushImpact(o: {
  vehVx: number; vehVz: number; vehMass: number;
  victimVx: number; victimVz: number; victimMass: number;
  nx: number; nz: number;
  brace?: number;          // planted-body anchor multiplier, default 1
  glancing?: boolean;      // victim already dodging away: softer hit
  vehScrubCapFrac?: number; // cap |veh normal dv| / closing, default .9
}): CrushImpact | null {
  const vals = [o.vehVx, o.vehVz, o.vehMass, o.victimVx, o.victimVz,
    o.victimMass, o.nx, o.nz];
  if (!vals.every(isFinite) || o.vehMass <= 0 || o.victimMass <= 0)
    return null;
  const nl = Math.hypot(o.nx, o.nz);
  if (nl < 1e-6) return null;
  const nx = o.nx / nl, nz = o.nz / nl;
  const relVx = o.vehVx - o.victimVx, relVz = o.vehVz - o.victimVz;
  const closing = relVx * nx + relVz * nz;
  if (closing <= 0) return null;
  const brace = clamp(isFinite(o.brace ?? 1) ? (o.brace ?? 1) : 1, .5, 10);
  const mEff = o.victimMass * brace;
  const share = o.vehMass / (o.vehMass + mEff); // mass transfer share
  const soft = o.glancing ? .55 : 1;
  const dvN = 1.12 * share * closing * soft;
  // Tangential friction carry: body is dragged sideways a little by
  // the panel, never launched along it.
  const tx = -nz, tz = nx;
  const relT = relVx * tx + relVz * tz;
  const dvT = .22 * share * relT * soft;
  let dvx = nx * dvN + tx * dvT, dvz = nz * dvN + tz * dvT;
  // Cap the resulting victim speed: past ~13 m/s a body is sliding/
  // tumbling on the ground, not flying faster with vehicle speed.
  let victimVx = o.victimVx + dvx, victimVz = o.victimVz + dvz;
  const vSpd = Math.hypot(victimVx, victimVz);
  if (vSpd > 13) {
    victimVx *= 13 / vSpd; victimVz *= 13 / vSpd;
    dvx = victimVx - o.victimVx; dvz = victimVz - o.victimVz;
  }
  const dv = Math.hypot(dvx, dvz);
  const tier = crushTierFor(dv);
  // Vehicle scrub: Newton reaction on the effective mass, capped.
  let vehDvx = -(mEff / o.vehMass) * dvx;
  let vehDvz = -(mEff / o.vehMass) * dvz;
  const capFrac = clamp(o.vehScrubCapFrac ?? .9, 0, 1);
  const scrubN = -(vehDvx * nx + vehDvz * nz); // + = speed scrubbed
  if (scrubN > closing * capFrac) {
    const k = closing * capFrac / scrubN;
    vehDvx *= k; vehDvz *= k;
  }
  const over = Math.max(0, dv - 2.8);
  return {
    tier, closing, dv, victimVx, victimVz, vehDvx, vehDvz,
    launchVy: tier === 'knockdown' ? Math.min(2, .8 + over * .35)
      : tier === 'severe' ? Math.min(3.6, 2.0 + (dv - 5.5) * .4)
      : tier === 'stagger' ? .25 : 0,
    tumbleRate: tier === 'knockdown' ? 2.2 + dv * .45
      : tier === 'severe' ? Math.min(7.5, 4.2 + dv * .4)
      : tier === 'stagger' ? .8 + dv * .3 : 0,
    staggerFor: tier === 'stagger' ? .7 + dv * .3
      : tier === 'nudge' ? .35 : 0,
    downFor: tier === 'knockdown' ? 2.4 + over * .9
      : tier === 'severe' ? Math.min(14, 6 + (dv - 5.5) * 1.2) : 0,
    getUpFor: tier === 'severe' ? 1.8 : tier === 'knockdown' ? 1.1 : 0,
    thud: clamp(1 - Math.exp(-dv / 3.2), tier === 'nudge' ? .08 : .18, 1),
    severity: clamp(dv / 8, 0, 1),
  };
}

// ---- Ragdoll-lite body: airborne tumble -> ground slide -> lying
// down -> get up. Caller integrates x/z from vx/vz and resolves
// against the world; this owns y, pitch/roll and phase timing so a
// knocked body travels continuously (no teleport to a flee point,
// no instant stand-up). pitch is signed: + falls forward onto the
// face/chest, - onto the back; quadruped callers map it to roll.
export type CrushPhase = 'air' | 'down' | 'getup' | 'done';
export interface CrushBody {
  phase: CrushPhase; tier: CrushTier;
  vx: number; vz: number; y: number; vy: number;
  pitch: number; pitchVel: number; roll: number; rollVel: number;
  t: number; downFor: number; getUpFor: number; landed: boolean;
  fallSign: 1 | -1; bounced: boolean;
  falls: boolean; // knockdown/severe lie flat; stagger body stays up
}
export function startCrush(imp: CrushImpact, fallSign: 1 | -1 = 1,
    rollSeed = 0): CrushBody {
  return {
    phase: imp.downFor > 0 ? 'air' : 'done', tier: imp.tier,
    vx: imp.victimVx, vz: imp.victimVz, y: 0, vy: imp.launchVy,
    pitch: 0, pitchVel: imp.tumbleRate * fallSign,
    roll: 0, rollVel: rollSeed * imp.tumbleRate * .35,
    t: 0, downFor: imp.downFor, getUpFor: Math.max(.1, imp.getUpFor),
    landed: imp.launchVy <= 0, fallSign, bounced: false,
    falls: imp.downFor > 0,
  };
}
/** Advance one step. Returns 'landed' on first ground contact (thud
 *  cue), 'up' when the body has fully risen, else null. */
export function stepCrush(b: CrushBody, dt: number): 'landed' | 'up' | null {
  if (b.phase === 'done' || !(dt > 0) || !isFinite(dt)) return null;
  b.t += dt;
  let ev: 'landed' | 'up' | null = null;
  const lying = b.falls ? 1.45 * b.fallSign : 0; // ~83deg flat, or upright stagger
  if (b.phase === 'air') {
    b.vy -= 9.8 * dt;
    b.y += b.vy * dt;
    b.pitch += b.pitchVel * dt;
    b.roll += b.rollVel * dt;
    // Tumble settles toward lying instead of spinning through the
    // ground: spring past the lying angle, damp the rate.
    if (Math.abs(b.pitch) > Math.abs(lying)) {
      b.pitchVel += (lying - b.pitch) * 30 * dt;
      b.pitchVel *= Math.exp(-4.5 * dt);
      b.pitch = clamp(b.pitch, -1.72, 1.72); // never fold through ground
    }
    b.rollVel *= Math.exp(-2 * dt);
    if (b.y <= 0 && b.vy <= 0) {
      b.y = 0;
      if (!b.landed) { b.landed = true; ev = 'landed'; }
      // One small bounce on a hard landing, then ground slide.
      if (b.vy < -2.6 && !b.bounced) { b.vy = -b.vy * .22; b.bounced = true; }
      else { b.vy = 0; b.phase = 'down'; b.t = 0; }
    }
    // Air drag only; ground friction starts at contact.
    const drag = Math.exp(-.12 * dt);
    b.vx *= drag; b.vz *= drag;
  }
  if (b.phase === 'down') {
    // Ground slide: cloth/dirt friction ~4.5 m/s^2, stops dead
    // (no exponential creep across the village).
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0) {
      const ns = Math.max(0, sp - 4.5 * dt);
      b.vx *= ns / sp; b.vz *= ns / sp;
    }
    // Settle flat, breathing-room roll decay.
    b.pitchVel += ((lying - b.pitch) * 18 - b.pitchVel * 6) * dt;
    b.pitch += b.pitchVel * dt;
    b.rollVel += (-b.roll * 10 - b.rollVel * 5) * dt;
    b.roll += b.rollVel * dt;
    if (b.t >= b.downFor && sp < .45) { b.phase = 'getup'; b.t = 0; }
  } else if (b.phase === 'getup') {
    const u = clamp(b.t / b.getUpFor, 0, 1);
    const s = u * u * (3 - 2 * u); // smoothstep rise, no pop
    b.pitch = lying * (1 - s);
    b.roll *= 1 - s;
    b.vx = 0; b.vz = 0;
    if (u >= 1) { b.phase = 'done'; b.pitch = 0; b.roll = 0; ev = 'up'; }
  }
  return ev;
}
/** Render pose from a crush body: pitch/roll to apply on the group
 *  (YXZ order) and y lift so the torso rests on the ground instead
 *  of the feet-origin rotation burying it. */
export function crushPose(b: CrushBody): { pitch: number; roll: number; yOff: number } {
  const flat = Math.sin(Math.min(Math.abs(b.pitch), Math.PI / 2));
  return { pitch: b.pitch, roll: b.roll, yOff: b.y + .14 * flat };
}

// ---- Low-speed avoidance. shouldDodge (npcGait) only fires above
// 3.5 m/s, so a gaadi rolling at walking pace toward a villager
// produced no reaction until contact. This covers 0.7..3.6 m/s:
// sidestep laterally out of the corridor, urgency rising as TTC
// falls; dead-ahead and very close = hurry forward-and-out (flee).
export function lowSpeedAvoid(nx: number, nz: number,
    vehX: number, vehZ: number, heading: number, speed: number,
    tieSide: 1 | -1 = 1, corridor = 1.7): // lane16: horse passes 1.05
    { vx: number; vz: number; urgency: number } | null {
  const sp = Math.abs(speed);
  if (!isFinite(sp) || sp < .7 || sp > 3.6) return null;
  const dir = speed < 0 ? -1 : 1;
  const fx = Math.sin(heading) * dir, fz = Math.cos(heading) * dir;
  const dx = nx - vehX, dz = nz - vehZ;
  const ahead = dx * fx + dz * fz;
  const lateral = dx * fz - dz * fx; // + = travel-right
  if (ahead < -.4 || Math.abs(lateral) > corridor) return null;
  const ttc = ahead / sp;
  if (ahead > Math.max(2.6, sp * 2.2) || ttc > 2.4) return null;
  const urgency = clamp(1 - ttc / 2.4, .15, 1);
  const side = Math.abs(lateral) < .15 ? tieSide : Math.sign(lateral);
  const rx = fz * side, rz = -fx * side; // lateral escape direction
  const cap = 1.1 + urgency * .7; // 1.2..1.8 m/s: hurried, strideable
  const fwd = ahead < 1.3 && Math.abs(lateral) < .6 ? .55 : .15;
  const lat = Math.sqrt(Math.max(0, 1 - fwd * fwd));
  return { vx: (rx * lat + fx * fwd) * cap,
           vz: (rz * lat + fz * fwd) * cap, urgency };
}

/** Drive69 lane10: shove a DOWN body aside without deleting its
 *  momentum. Both main.ts down-body sites overwrote b.vx/vz =
 *  .5*vehicle velocity: a body already sliding faster than that
 *  (knocked down at speed, then clipped by a creeping gaadi) was
 *  slowed to the second vehicle's half-speed — momentum deleted,
 *  same defect Drive68 fixed for knockable props. Impulse form:
 *  add only the deficit along the vehicle direction up to the
 *  .5 carry speed; existing faster/sideways motion is preserved. */
export function downBodyShove(bvx: number, bvz: number,
    vehVx: number, vehVz: number): { vx: number; vz: number } {
  if (![bvx, bvz, vehVx, vehVz].every(Number.isFinite))
    return { vx: bvx, vz: bvz };
  const spd = Math.hypot(vehVx, vehVz);
  if (spd <= 0) return { vx: bvx, vz: bvz };
  const ux = vehVx / spd, uz = vehVz / spd;
  const along = bvx * ux + bvz * uz, target = .5 * spd;
  if (along >= target) return { vx: bvx, vz: bvz };
  return { vx: bvx + ux * (target - along),
           vz: bvz + uz * (target - along) };
}
