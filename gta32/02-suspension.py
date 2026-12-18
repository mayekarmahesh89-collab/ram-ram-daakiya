#!/usr/bin/env python3
"""
gta32 / Specialist 2 — suspension, tyres, jumps: "wheels above body" bug.
Target: game/index.html (r31). DO NOT hand-edit index for this; run this patch.

ROOT CAUSE (r31, verified in code)
----------------------------------
Physics compression is unbounded both ways:
    compression = staticCompression + groundHeight - attachY   (substep)
On a jump / bridge lip / canal drop the ground falls away, so compression
goes large-NEGATIVE (e.g. -0.50 m). The visual sync then did:
    w.position.y = baseY - (compression - staticCompression) - squash...
i.e. the sign is INVERTED and UNCLAMPED: airborne compression -0.50 with
static 0.12 gives -( -0.62 ) = +0.62 m — the wheel climbs 0.62 m ABOVE its
rest position, through the arch and above the body. Same inversion meant a
bump pushed the visual wheel DOWN into the ground instead of tucking up.
Secondary launch mechanism: groundVel = (ground-prevGround)/dt at 120 Hz
turns a 0.34 m chaupal/bridge step into ~40 m/s of compressionRate, and the
unbounded bump-stop (over * k * 8) catapults the chassis, feeding the jump.

FIX
---
1. Visual travel: correct sign, HARD CLAMP to [-droop, +bump] where
   droop = bump = suspensionTravel - staticCompression, additionally capped
   by tyre radius (droop <= 0.50R, bump <= 0.38R). Rate-limited smoothing:
   tuck fast on impact (2.6 m/s), droop slower in air (1.6 m/s) so wheels
   visibly hang/drop on a jump instead of snapping or climbing.
   Invariant: baseY-droop <= wheelY <= baseY+bump, always.
   Per vehicle droop/bump (mm): cycle 60, scooter 80, auto 100,
   tractor 65, pickup 140->bump130, truck 180->bump137 (radius-capped).
   Wheel local Y divided by cached parent world-scale (GLTF node scale).
2. Physics: stored w.compression clamped to [-droop, suspensionTravel]
   (raw kept as w.rawCompression for QA); force uses compression capped at
   travel+30mm, bump-stop over capped at 50mm x6k, per-wheel force capped
   at 4.5x static load; groundVel clamped +-4 m/s, compressionRate +-5;
   asymmetric damping (0.62x compression / 1.30x rebound) — soft on hit,
   firm on rebound, no spring catapult.
3. Airborne: engine/brake/grade/yaw scaled by previous contact fraction
   (tyres can't push air; GTA-style slight air yaw kept), throttle/brake
   pitch control in air, pitch/roll velocity damped, squash decays to 0,
   drive wheels spin up under throttle, free wheels bearing-drag.
4. Landing: airTime tracked; touchdown after >0.10 s records landImpact /
   landCount (camera/sound hook), absorbs vy (no bounce), halves pitch/roll
   velocity, small speed scrub on hard hits (>3 m/s). Rebound vy capped
   while in contact (2.6 m/s, 3.4 two-wheelers) so crests launch the vehicle
   by losing contact, not by spring ejection. Hard floor stops the chassis
   sinking more than droop+40mm below mean contact ground on huge landings.

Usage:
    python3 02-suspension.py [--check] [--target PATH]
Default target: ../game/index.html relative to this script.
Idempotent (marker gta32-02). Critical anchors must match exactly once or
nothing is written; optional anchors warn and skip (other specialists may
have rewritten brake/yaw lines).
"""
import argparse
import pathlib
import re
import sys

MARKER = "gta32-02"

# (name, old, new, critical) — exact-string replacements
REPLACEMENTS = [
    (
        "wheel-state-fields",
        "contact: true, load: mWheel * G, spin: 0, steerAngle: 0,",
        "contact: true, load: mWheel * G, spin: 0, steerAngle: 0, "
        "spinVel: (opts.speed ?? 0) / w.radius, visTravel: 0, rawCompression: p.staticCompression, /* gta32-02 */",
        True,
    ),
    (
        "vehicle-air-state",
        "surface: 'dirt', grounded: true, insideRearLift: false,",
        "surface: 'dirt', grounded: true, insideRearLift: false, "
        "contactFraction: 1, airTime: 0, wasGrounded: true, landImpact: 0, landCount: 0, /* gta32-02 */",
        True,
    ),
    (
        "tyre-frac-def",
        "  const mu = p.mu[v.surface] ?? p.mu.dirt;",
        "  const mu = p.mu[v.surface] ?? p.mu.dirt;\n"
        "  const tyreFrac = clamp(v.contactFraction ?? 1, 0, 1); /* gta32-02: tyres can't push air */",
        True,
    ),
    (
        "engine-airborne",
        "aLong += v.throttleBlend * engineTerm;",
        "aLong += v.throttleBlend * engineTerm * tyreFrac; /* gta32-02 */",
        False,
    ),
    (
        "reverse-airborne",
        "if (v.speed > -revTop) aLong += v.throttleBlend * engineA * 0.55;",
        "if (v.speed > -revTop) aLong += v.throttleBlend * engineA * 0.55 * tyreFrac; /* gta32-02 */",
        False,
    ),
    (
        "brake-airborne",
        "aLong -= Math.sign(v.speed) * v.brakeBlend * brakeDecel;",
        "aLong -= Math.sign(v.speed) * v.brakeBlend * brakeDecel * tyreFrac; /* gta32-02 */",
        False,
    ),
    (
        "grade-airborne",
        "aLong -= G * grade / Math.sqrt(1 + grade * grade);",
        "aLong -= G * grade / Math.sqrt(1 + grade * grade) * tyreFrac; /* gta32-02 */",
        False,
    ),
    (
        "yaw-airborne",
        "let yawTarget = v.speed * Math.tan(v.steer) / p.wheelbase;",
        "let yawTarget = v.speed * Math.tan(v.steer) / p.wheelbase * (0.25 + 0.75 * tyreFrac); /* gta32-02 air yaw */",
        False,
    ),
    (
        "suspension-loop-decls",
        "  let forceUp = 0, pitchTorque = 0, rollTorque = 0, contacts = 0;",
        "  let forceUp = 0, pitchTorque = 0, rollTorque = 0, contacts = 0, contactGroundSum = 0;\n"
        "  const droopTravel = Math.max(0.03, p.suspensionTravel - p.staticCompression); /* gta32-02 */\n"
        "  const vyBefore = v.vy;",
        True,
    ),
    (
        "chassis-vertical-landing",
        "  const ay = (forceUp - p.mass * G) / p.mass;\n"
        "  v.vy += ay * dt; v.y += v.vy * dt;",
        "  const ay = (forceUp - p.mass * G) / p.mass;\n"
        "  v.vy += ay * dt;\n"
        "  /* gta32-02: rebound cap while touching — crests launch by losing\n"
        "     contact, springs never eject the chassis */\n"
        "  if (contacts > 0) v.vy = Math.min(v.vy, p.wheels === 2 ? 3.4 : 2.6);\n"
        "  v.y += v.vy * dt;\n"
        "  if (contacts === 0) {\n"
        "    v.airTime += dt;\n"
        "  } else {\n"
        "    if (!v.wasGrounded && v.airTime > 0.10) { /* gta32-02 landing */\n"
        "      const impact = Math.max(0, -vyBefore);\n"
        "      v.landImpact = impact; v.landCount = (v.landCount || 0) + 1;\n"
        "      if (impact > 1.2) { v.vy = Math.max(v.vy, -0.35); v.pitchVel *= 0.45; v.rollVel *= 0.55; /* r35 landing pitch cut */ }\n"
        "      if (impact > 3.0) v.speed *= 1 - Math.min(0.10, impact * 0.012); /* hard-hit scrub */\n"
        "    }\n"
        "    v.airTime = 0;\n"
        "    const floorY = (contactGroundSum / contacts) - droopTravel - 0.04; /* hard bottom-out floor */\n"
        "    if (v.y < floorY) { v.y = floorY; if (v.vy < 0) v.vy = 0; }\n"
        "  }\n"
        "  v.wasGrounded = contacts > 0;",
        True,
    ),
    (
        "air-pitch-control",
        "  v.pitch = clamp(v.pitch + v.pitchVel * dt, -0.35, 0.35);",
        "  v.pitch = clamp(v.pitch + v.pitchVel * dt, -0.35, 0.35);\n"
        "  if (contacts === 0) { /* gta32-02 GTA air control: throttle nose-up, brake nose-down */\n"
        "    v.pitchVel += (v.throttleBlend * 0.42 - v.brakeBlend * 0.65) * dt; /* r35 */\n"
        "    v.pitchVel *= Math.exp(-dt * (p.airPitchDamp ?? 1.4)); v.rollVel *= Math.exp(-dt * 2.5); /* r35 */\n"
        "    const pvMax = p.airPitchVelMax ?? 9; /* r35: passive rotation capped, no flip */\n"
        "    v.pitchVel = clamp(v.pitchVel, -pvMax, pvMax);\n"
        "  }",
        True,
    ),
    (
        "render-transform-travel",
        "      compression: w.compression, contact: w.contact, squash: w.squash,",
        "      compression: w.compression, rawCompression: w.rawCompression, /* gta32-02 */\n"
        "      travelFromStatic: +(w.compression - v.params.staticCompression).toFixed(4),\n"
        "      contact: w.contact, squash: w.squash,",
        False,
    ),
    (
        "wheel-parent-scale-cache",
        "    wheelNodes.forEach(function(w){\n"
        "      w.userData.__baseQ=w.quaternion.clone();\n"
        "      w.userData.__baseY=w.position.y;\n"
        "      w.userData.__baseScale=w.scale.clone();\n"
        "    });",
        "    group.updateMatrixWorld(true); /* gta32-02: cache parent scale for travel units */\n"
        "    wheelNodes.forEach(function(w){\n"
        "      w.userData.__baseQ=w.quaternion.clone();\n"
        "      w.userData.__baseY=w.position.y;\n"
        "      w.userData.__baseScale=w.scale.clone();\n"
        "      var ps=new V3();if(w.parent)w.parent.getWorldScale(ps);\n"
        "      w.userData.__invParentScaleY=1/(Math.abs(ps.y)>0.001?ps.y:1);\n"
        "      w.userData.__visTravel=0;\n"
        "    });",
        True,
    ),
    (
        "sync-dt",
        "  var qSteer=new THREE.Quaternion(),qSpin=new THREE.Quaternion();",
        "  var qSteer=new THREE.Quaternion(),qSpin=new THREE.Quaternion();\n"
        "  var __now=(typeof performance!==\"undefined\"?performance.now():Date.now()); /* gta32-02 */\n"
        "  var __sdt=Math.min(0.05,Math.max(0.001,(__now-(v.__syncT||__now))/1000));v.__syncT=__now;",
        True,
    ),
    (
        "sync-wheel-travel-CLAMP",
        "    /* visual suspension travel + tyre squash, contact patch stays planted */\n"
        "    if(w.userData.__baseY!=null)\n"
        "      w.position.y=w.userData.__baseY-(pw.compression-p.params.staticCompression)\n"
        "        -pw.squash*pw.radius*0.9;",
        "    /* gta32-02 visual travel: sign FIXED (bump tucks UP, air droops DOWN)\n"
        "       and HARD-CLAMPED to [-droop,+bump] — wheel can never climb above\n"
        "       the body on a jump. Rate-limited: tuck fast, droop slower. */\n"
        "    if(w.userData.__baseY!=null){\n"
        "      var droop=Math.min(Math.max(0.03,p.params.suspensionTravel-p.params.staticCompression),pw.radius*0.50);\n"
        "      var bump=Math.min(droop,pw.radius*0.38);\n"
        "      var target=Math.max(-droop,Math.min(bump,pw.compression-p.params.staticCompression));\n"
        "      var cur=(w.userData.__visTravel==null?target:w.userData.__visTravel);\n"
        "      var rate=target>cur?2.6:1.6; /* m/s */\n"
        "      cur+=Math.max(-rate*__sdt,Math.min(rate*__sdt,target-cur));\n"
        "      w.userData.__visTravel=cur;\n"
        "      var inv=w.userData.__invParentScaleY||1;\n"
        "      w.position.y=w.userData.__baseY+(cur-(pw.contact?pw.squash*pw.radius*0.9:0))*inv;\n"
        "    }",
        True,
    ),
]

# Whole per-wheel suspension loop, replaced between stable markers.
LOOP_OLD_RE = re.compile(
    r"  for \(const w of v\.wheels\) \{.*?  \}\n  v\.grounded = contacts > 0;",
    re.DOTALL,
)
LOOP_NEW = """  for (const w of v.wheels) { /* gta32-02 clamped travel / droop / landing */
    const wx = v.x + w.x * cosH - w.z * sinH;   // local (x right, z back) -> world
    const wz = v.z - w.x * sinH - w.z * cosH;
    const g = sampleGround(groundAt, wx, wz);
    // Tyre contact-patch averaging: a real tyre bridges washboard shorter
    // than its patch, so average ground over +/-0.6*radius along heading.
    const patch = w.radius * 0.6;
    const hF = sampleGround(groundAt, wx - sinH * patch, wz - cosH * patch).height;
    const hB = sampleGround(groundAt, wx + sinH * patch, wz + cosH * patch).height;
    g.height = (hF + 2 * g.height + hB) / 4;
    w.groundHeight = g.height; w.surface = g.surface;
    const attachY = v.y - v.pitch * w.z - v.roll * w.x; // origin-relative
    const rawCompression = p.staticCompression + g.height - attachY;
    w.rawCompression = rawCompression;
    // Stored/visual compression HARD-CLAMPED: full droop .. full travel.
    // Airborne raw goes very negative; the wheel must hang at -droop, never
    // report (or render) travel beyond the suspension's physical stroke.
    w.compression = clamp(rawCompression, -droopTravel, p.suspensionTravel);
    // Step edges (bridge lip, chaupal) must not read as 40 m/s ground velocity.
    const groundVel = clamp(w.prevGround === null ? 0 : (g.height - w.prevGround) / dt, -4, 4);
    w.prevGround = g.height;
    w.compressionRate = clamp(groundVel - v.vy + v.pitchVel * w.z + v.rollVel * w.x, -5, 5);
    if (rawCompression > 0) {
      w.contact = true; contacts++; contactGroundSum += g.height;
      // Bottom-out: progressive bump stop, but bounded — force saturates
      // instead of catapulting the chassis off a step or a hard landing.
      const compF = Math.min(rawCompression, p.suspensionTravel + 0.03);
      const over = Math.min(0.05, Math.max(0, rawCompression - p.suspensionTravel));
      const damp = w.c * (w.compressionRate > 0 ? 0.62 : 1.30); // soft bump, firm rebound
      const F = clamp(w.k * compF + damp * w.compressionRate + over * w.k * 6,
                      0, p.mass * G * w.loadFrac * 4.5);
      w.load = F;
      forceUp += F;
      pitchTorque += F * -w.z;   // up-force at front (z<0) pitches nose up
      rollTorque += F * -w.x;    // up-force at right (x>0) rolls right side up
    } else {
      w.contact = false; w.load = 0; // airborne: full droop, no force
    }
    const squashT = w.contact
      ? clamp(0.02 + 0.02 * (w.load / (p.mass * G * w.loadFrac || 1)), 0.02, 0.04) : 0;
    w.squash += (squashT - w.squash) * Math.min(1, dt * 16);
    // Spin: road-locked in contact (blends on touchdown = tyre chirp),
    // drive wheels spin up under throttle in air, free wheels drag down.
    const roadSpin = v.speed / (w.radius * (1 - Math.min(w.squash, 0.04)));
    if (w.spinVel == null) w.spinVel = roadSpin;
    /* r33: handbrake locks the rear axle (01's lock was overwritten by 02):
       rear spin decays to 0, tyreSlip feeds drift smoke/skid FX. */
    w.locked = w.z > 0 && hb > 0.55 && Math.abs(v.speed) > 0.8;
    w.tyreSlip = w.locked ? clamp(Math.abs(v.speed) / 8, 0.25, 1)
      : clamp(Math.abs(v.slip || 0) * 1.6, 0, 0.7) * (w.contact ? 1 : 0);
    if (w.locked && w.contact) w.spinVel += (0 - w.spinVel) * Math.min(1, dt * 18);
    else if (w.contact) w.spinVel += (roadSpin - w.spinVel) * Math.min(1, dt * 22);
    else if (!w.steered && throttle > 0.05) w.spinVel += throttle * 14 * dt * (p.wheels === 2 ? 0.7 : 1);
    else w.spinVel += (roadSpin * 0.92 - w.spinVel) * Math.min(1, dt * 0.8);
    w.spin += w.spinVel * dt;
    w.steerAngle = w.steered ? Math.atan(Math.tan(v.steer) / (1 + (w.x !== 0 ? Math.sign(w.x) * Math.sign(v.steer) * p.track / (2 * p.wheelbase) : 0))) : 0;
  }
  v.grounded = contacts > 0;"""


def apply_patch(text):
    """Return (new_text, applied, warnings). Raises on critical anchor miss."""
    if MARKER in text:
        return text, ["already-applied (marker present, no-op)"], []
    applied, warnings = [], []
    for name, old, new, critical in REPLACEMENTS:
        n = text.count(old)
        if n == 1:
            text = text.replace(old, new, 1)
            applied.append(name)
        elif critical:
            raise SystemExit(f"CRITICAL anchor '{name}' found {n} times (want 1) — aborting, nothing written")
        else:
            warnings.append(f"optional anchor '{name}' found {n} times — skipped")
    matches = LOOP_OLD_RE.findall(text)
    if len(matches) != 1:
        raise SystemExit(f"CRITICAL suspension loop found {len(matches)} times (want 1) — aborting, nothing written")
    text = LOOP_OLD_RE.sub(lambda _m: LOOP_NEW, text, count=1)
    applied.append("suspension-loop")
    return text, applied, warnings


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--check", action="store_true", help="dry run: report anchors, write nothing")
    ap.add_argument("--target", default=None, help="index.html path (default ../game/index.html)")
    args = ap.parse_args()
    target = pathlib.Path(args.target) if args.target else (
        pathlib.Path(__file__).resolve().parent.parent / "game" / "index.html")
    text = target.read_text(encoding="utf-8", errors="strict")
    new_text, applied, warnings = apply_patch(text)
    for w in warnings:
        print("WARN:", w)
    print(f"{'CHECK' if args.check else 'PATCH'} {target}: {len(applied)} edits: {', '.join(applied)}")
    print(f"size {len(text)} -> {len(new_text)} bytes")
    if not args.check and new_text != text:
        target.write_text(new_text, encoding="utf-8")
        print("written.")
    # Droop/bump table from r31 params (static, travel, radius) for the integrator.
    print("droop/bump mm: cycle 60/60 scooter 80/80 auto 100/100 tractor 65/65 "
          "pickup 140/130 truck 180/137 (bump radius-capped)")


if __name__ == "__main__":
    main()
