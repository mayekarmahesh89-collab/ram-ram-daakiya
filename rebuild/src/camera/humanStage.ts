// Drive86 lane HUMAN-HOOKS: human-frame staging state + tick holds.
// Pure logic, no THREE/DOM. main.ts wires this behind ?proof=1 only:
//   __stage.freezePunch(kind,t) / freezeGuard() / freezeJump(vy) /
//   freezeCrouch(w) / stageNpc(distM) / clearHumanStage()
//   __state.humanStage = stage.snapshot() (+ main.ts live fields)
// While a freeze is active the tick holds that channel at the frozen
// value instead of advancing it (apply*Freeze below, called every
// substep by main.ts); rendering/camera keep running so followCam +
// heroProof asserts stay live. Clear restores normal ticking.
// Contact times / reach come from world/punch.ts PUNCHES (single
// source of truth — drive84 lane12 spec values matched it); jump
// apex/gravity from world/heroActions.ts JUMP. No .mjs twin: the
// drive84 staging module is inlined here as typed TS so the bundler
// and tsc see one file. Gate0 UNPASSED: this proves deterministic
// staging math only, never punch/jump/crouch feel or look.
import { PUNCHES, COMBO, type PunchKind, type PunchState }
  from '../world/punch.ts';
import { JUMP, jumpApexM, type JumpState, type CrouchState }
  from '../world/heroActions.ts';

export type { PunchKind };
// Whiff/connect pair distances (centre-to-centre, jab): spec-fixed.
export const WHIFF_M = 1.20;   // > jab reachM 1.05: must NOT react
export const CONNECT_M = 0.95; // < jab reachM 1.05: must react
export const JUMP_VY = { extend: 3.5, apex: 0, brace: -3.5 } as const;
// Frozen hit-react pose time: hitReactPose rise completes at .07s,
// so the connect frame shows the full head-snap, held.
export const REACT_HOLD_T = 0.07;

export type HumanStageMode = 'punch' | 'guard' | 'jump' | 'crouch';
export interface HumanStageSnapshot {
  active: boolean;
  mode?: HumanStageMode;
  kind?: PunchKind; t?: number; contactS?: number; atContact?: boolean;
  vy?: number; phase?: 'extend' | 'apex' | 'brace'; liftM?: number;
  w?: number; npcDistM?: number | null;
  expectReact?: boolean; reachM?: number;
}
export interface HumanStage {
  freezePunch(kind: PunchKind, t?: number): HumanStageSnapshot;
  freezeGuard(): HumanStageSnapshot;
  freezeJump(vy: number): HumanStageSnapshot;
  freezeCrouch(w?: number): HumanStageSnapshot;
  stageNpc(distM: number): HumanStageSnapshot;
  clear(): HumanStageSnapshot;
  active(): boolean;
  hold(): HumanStageSnapshot | null;
  snapshot(): HumanStageSnapshot;
}

const fin = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/** Apex-consistent lift for a frozen jump vy: on the real ballistic
 *  arc (v0=JUMP.v0, g=JUMP.g) height below apex is vy^2/(2g), so
 *  extend (vy>0) and brace (vy<0) sit symmetrically under the apex
 *  and apex (vy=0) is the full jumpApexM. Clamped at ground. */
export function jumpLiftForVy(vy: number): number {
  return Math.max(0, jumpApexM() - vy * vy / (2 * JUMP.g));
}

export function createHumanStage(): HumanStage {
  let s: HumanStageSnapshot | null = null;
  const fail = (msg: string): never => {
    throw new RangeError(`humanStage: ${msg}`);
  };
  const snap = (): HumanStageSnapshot => {
    if (!s) return { active: false };
    const out: HumanStageSnapshot = { ...s, active: true };
    if (s.mode === 'punch' && s.kind && s.npcDistM != null) {
      out.expectReact = s.npcDistM <= PUNCHES[s.kind].reachM;
      out.reachM = PUNCHES[s.kind].reachM;
    }
    return out;
  };
  return {
    // Freeze punch FSM at absolute t seconds into the strike.
    // t defaults to the kind's contact time (the frame that matters).
    freezePunch(kind, t) {
      const spec = PUNCHES[kind];
      if (!spec) fail(`unknown punch kind ${JSON.stringify(kind)}`);
      const tt = t === undefined ? spec.contactS : t;
      if (!fin(tt) || tt < 0 || tt > spec.cancelS + 0.2)
        fail(`t=${tt} outside [0, ${(spec.cancelS + 0.2).toFixed(2)}] for ${kind}`);
      s = { active: true, mode: 'punch', kind, t: tt,
        contactS: spec.contactS,
        atContact: Math.abs(tt - spec.contactS) < 1e-9,
        npcDistM: s?.npcDistM ?? null };
      return snap();
    },
    freezeGuard() { // idle, punch layer guardW=1 (spec frame "guard")
      s = { active: true, mode: 'guard', npcDistM: s?.npcDistM ?? null };
      return snap();
    },
    // Freeze jump channel at vertical velocity vy (phase by sign/band).
    freezeJump(vy) {
      if (!fin(vy) || vy < -6 || vy > 6) fail(`vy=${vy} outside [-6,6]`);
      const phase = vy > 0.5 ? 'extend' : vy < -0.5 ? 'brace' : 'apex';
      s = { active: true, mode: 'jump', vy, phase,
        liftM: jumpLiftForVy(vy), npcDistM: s?.npcDistM ?? null };
      return snap();
    },
    freezeCrouch(w = 1) {
      if (!fin(w) || w < 0 || w > 1) fail(`crouch w=${w} outside [0,1]`);
      s = { active: true, mode: 'crouch', w,
        npcDistM: s?.npcDistM ?? null };
      return snap();
    },
    // Place the staged NPC centre-to-centre distM in front of hero,
    // facing hero. Independent of freeze mode; survives freeze changes
    // so whiff/connect pairs differ ONLY in distance.
    stageNpc(distM) {
      if (!fin(distM) || distM < 0.4 || distM > 4)
        fail(`npc distM=${distM} outside [0.4,4]`);
      s = { ...(s ?? { active: true, mode: 'guard' as const }),
        npcDistM: distM };
      return snap();
    },
    clear() { s = null; return snap(); },
    active() { return s !== null; },
    // What the tick must hold this frame; null = tick normally.
    hold() { return s ? snap() : null; },
    snapshot: snap,
  };
}

// ---- Tick holds (main.ts calls these instead of stepping) --------
// Each is idempotent: re-applying every substep pins the channel, so
// no clock, decay, gravity or toggle can drift the frozen frame.

/** Force the punch FSM to (kind, t) without advancing its clock.
 *  contactHit is the caller's one-shot hit-test result (null before
 *  contact); it selects whiff/connect recovery shaping in punchPose.
 *  Stamina is untouched — staging must not tire the hero. */
export function applyPunchFreeze(p: PunchState, kind: PunchKind,
    t: number, contactHit: boolean | null): void {
  p.active = kind;
  p.idx = COMBO.indexOf(kind);
  p.t = t;
  p.buffer = 0;
  p.comboWindow = 0;
  p.guardT = 1.1; // STAMINA.guardHoldS: guard layer stays up
  p.contactFired = t >= PUNCHES[kind].contactS;
  p.contactHit = contactHit;
  p.speed = 1;
  p.powerScale = 1;
  p.sincePunch = 0;
  p.exhaustedFlash = 0;
  p.blendFrom = null; // Drive87: frozen frame poses raw, no carryover
}

/** Guard frame: no strike, guard weight pinned at 1. punchPose reads
 *  guardW = clamp01(guardT/.35), so any guardT >= .35 pins gw=1;
 *  hold the full guardHoldS so a clear() mid-capture cannot droop. */
export function applyGuardFreeze(p: PunchState): void {
  p.active = null;
  p.t = 0;
  p.buffer = 0;
  p.guardT = 1.1;
  p.contactFired = false;
  p.contactHit = null;
  p.blendFrom = null; // Drive87: frozen guard poses raw
}

/** Pin the jump channel at vy with lift on the ballistic arc above
 *  baseY (rendered base: terrain + foot offset). Pose channels are
 *  set to their eased targets directly — a frozen frame must not
 *  still be easing toward the pose when the shutter fires.
 *  Returns the lift so main.ts can set heroLift identically. */
export function applyJumpFreeze(j: JumpState, vy: number,
    baseY: number): number {
  const lift = jumpLiftForVy(vy);
  j.air = true;
  j.vy = vy;
  j.y = baseY + lift;
  j.buffer = 0;
  j.coyote = 0;
  j.squash = 0;
  j.squashPeak = 0;
  j.squashT = Infinity;
  j.squashEased = 0;
  const k = Math.max(-1, Math.min(1, vy / JUMP.v0));
  j.posePitch = 0.10 + 0.14 * k;          // stepJump pitch target
  j.poseStretch = 1 + 0.03 * Math.max(0, k);
  return lift;
}

/** Pin crouch amount; toggled mirrors w so clearing the stage does
 *  not snap a full crouch upright in one substep (stepCrouch eases
 *  from the held amount toward the toggle on resume). */
export function applyCrouchFreeze(c: CrouchState, w: number): void {
  c.amount = Math.max(0, Math.min(1, w));
  c.toggled = w > 0.5;
}

/** Staged NPC pose: distM centre-to-centre in front of the hero
 *  (hero forward = (sin h, cos h), main.ts convention), yaw facing
 *  back at the hero. */
export function stagedNpcPose(hx: number, hz: number, heading: number,
    distM: number): { x: number; z: number; yaw: number } {
  return {
    x: hx + Math.sin(heading) * distM,
    z: hz + Math.cos(heading) * distM,
    yaw: heading + Math.PI,
  };
}

/** One-shot hit-react key: main.ts resolves the reaction only when
 *  this changes, so a held contact frame neither re-fires the react
 *  every substep nor keeps a stale whiff after stageNpc moves the
 *  NPC inside reach (whiff/connect pair differ only in distance). */
export function reactKey(hold: HumanStageSnapshot | null): string {
  if (!hold || hold.mode !== 'punch') return '';
  return `${hold.kind}@${hold.t}@${hold.npcDistM ?? 'none'}`;
}
