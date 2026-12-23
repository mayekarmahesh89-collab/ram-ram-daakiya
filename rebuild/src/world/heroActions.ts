// heroActions.ts — Drive60 w08: hero jump (Space), crouch (C toggle;
// Drive67 lane12 removed the Ctrl hold — Ctrl+W closes the tab, so
// crouch must never invite holding Ctrl while pressing W) and
// openable doors (house + vehicle, B / prompt tap).
// Pure logic, no THREE/DOM: main.ts owns meshes, registry colliders,
// keys and prompts; this file owns the numbers so they are unit-tested
// headless like stepUp.ts / entryPath.ts.
//
// Base state this fixes (Drive58 2f42dc8): no jump or crouch at all
// (Space was handbrake/dialogue only, C/B unbound); Dakghar + haveli doors were
// permanently-open gaps with fixed leaves; pickup/truck driver doors
// swung only inside the entry/exit animation and could not be opened
// or closed standing beside the gaadi; hero.glb carries only
// Idle/Walk/Run clips, so jump/crouch pose is procedural (pitch +
// squash in main.ts) until a Jump/Crouch clip is authored.

// ---- Jump ------------------------------------------------------------
// GTA-ish hop, not moon gravity: v0 4.35 m/s, g 13.2 m/s^2 gives
// apex 0.72 m (clears bunds .34, chabutra .32, crate .64 at the top
// of the arc), air time 0.66 s. Release Space early = short hop
// (vy cut), press slightly before landing = buffered re-jump, run
// off a ledge = 0.10 s coyote window. Landing on a higher support
// (crate/chabutra top) is main.ts supplying a higher groundY.
export const JUMP = {
  v0: 4.35,          // takeoff velocity m/s
  g: 13.2,           // gravity m/s^2 (heavier than 9.81: snappy arc)
  coyoteS: 0.10,     // grace after leaving ground without jumping
  bufferS: 0.12,     // press this early before landing still jumps
  releaseCutVy: 1.6, // variable height: early release caps rise
  ledgeDropM: 0.18,  // ground falling away more than this = airborne
  carryV0Scale: 0.82,// parcel in arms: lower hop (heavy = no jump, main)
} as const;
export const jumpApexM = (v0: number = JUMP.v0) => v0 * v0 / (2 * JUMP.g);
export const jumpAirS = (v0: number = JUMP.v0) => 2 * v0 / JUMP.g;

export interface JumpState {
  /** Absolute feet Y while airborne; tracks groundY while grounded. */
  y: number;
  vy: number;
  air: boolean;
  coyote: number;   // seconds of coyote grace left
  buffer: number;   // seconds of buffered press left
  squash: number;   // 0..1 landing squash, ramps in then decays
  airT: number;     // seconds airborne (landing thump / pose)
  // Drive72 lane03: eased pose channels. jumpPose used to read
  // vy/squash raw: pitch snapped 13.3deg and squash .725 in the
  // single takeoff/touchdown frame (probe) — the body teleported
  // into the lean and the landing dip. Pose now eases (tau
  // ~.09 s pitch/stretch, squash ramps over ~.08 s to its peak
  // then decays), so takeoff reads as extension and landing as
  // absorption. Physics (apex/air/landVy) unchanged.
  posePitch: number;
  poseStretch: number;
  squashPeak: number;
  squashT: number; // seconds since touchdown (Infinity = none)
  squashEased: number; // envelope output for pose (main landW)
}
export const createJump = (groundY = 0): JumpState => ({
  y: groundY, vy: 0, air: false, coyote: 0, buffer: 0, squash: 0, airT: 0,
  posePitch: 0, poseStretch: 1, squashPeak: 0, squashT: Infinity, squashEased: 0,
});
/** Space pressed (edge, not repeat): arm the buffer. */
export function pressJump(s: JumpState): void { s.buffer = JUMP.bufferS; }
/** Space released: short hop if still rising fast. */
export function releaseJump(s: JumpState): void {
  if (s.air && s.vy > JUMP.releaseCutVy) s.vy = JUMP.releaseCutVy;
}
export interface JumpEvent {
  tookOff: boolean;
  landed: boolean;
  /** Downward speed at touchdown m/s (0 when not landed). */
  fallSpeed: number;
  /** Feet height above the supplied ground after the step (>= 0). */
  lift: number;
}
/** Advance one substep. groundY = support top under the hero now
 *  (terrain + step support, main.ts heroSupport). canJump gates
 *  takeoff (dialogue/entry/seated/heavy parcel) without eating a
 *  buffered press that becomes legal inside the buffer window. */
export function stepJump(s: JumpState, dt: number, groundY: number,
  canJump: boolean, v0Scale = 1): JumpEvent {
  const ev: JumpEvent = { tookOff: false, landed: false, fallSpeed: 0, lift: 0 };
  if (!(dt > 0)) { ev.lift = Math.max(0, s.y - groundY); return ev; }
  s.buffer = Math.max(0, s.buffer - dt);
  // Drive72: squash envelope for the POSE — ramp to peak in
  // .12 s (knees give), then decay. s.squash itself keeps its
  // armed-peak semantics (tests/HUD); squashEased is what the
  // body renders. Was: full dip in the touchdown frame.
  s.squash = Math.max(0, s.squash - dt * 5);
  s.squashT += dt;
  s.squashEased = s.squashT < .12
    ? s.squashPeak * Math.sin(Math.PI / 2 * s.squashT / .12)
    : Math.max(0, s.squashPeak * Math.exp(-(s.squashT - .12) * 5));
  if (!s.air) {
    if (groundY < s.y - JUMP.ledgeDropM) {
      // Walked/ran off a ledge: fall, with coyote grace to still jump.
      s.air = true; s.vy = 0; s.coyote = JUMP.coyoteS; s.airT = 0;
    } else {
      s.y = groundY; s.vy = 0; s.coyote = JUMP.coyoteS;
    }
  }
  if (s.buffer > 0 && canJump && (!s.air || s.coyote > 0)) {
    s.air = true; s.vy = JUMP.v0 * v0Scale; s.y = Math.max(s.y, groundY);
    s.buffer = 0; s.coyote = 0; s.airT = 0; ev.tookOff = true;
  }
  if (s.air) {
    s.coyote = Math.max(0, s.coyote - dt);
    s.airT += dt;
    // Exact ballistic substep (semi-implicit Euler lost 3.6cm apex).
    s.y += s.vy * dt - 0.5 * JUMP.g * dt * dt;
    s.vy -= JUMP.g * dt;
    if (s.vy <= 0 && s.y <= groundY) {
      // Drive67 lane12: impact at the ground crossing, not step-end
      // (step-end overshoot inflated fallSpeed by up to g*dt=.22m/s,
      // the bug jump.ts already fixed for the mantle state).
      ev.landed = true;
      ev.fallSpeed = Math.sqrt(Math.max(0,
        s.vy * s.vy - 2 * JUMP.g * (groundY - s.y)));
      s.y = groundY; s.vy = 0; s.air = false; s.airT = 0;
      s.coyote = JUMP.coyoteS;
      // Squash scales with touchdown speed, capped: a ledge drop
      // thumps, a hop barely dips. Buffered press re-jumps next step.
      s.squashPeak = Math.min(1, ev.fallSpeed / 6);
      s.squash = s.squashPeak; s.squashT = 0; s.squashEased = 0;
    }
  }
  // Drive72: ease pose channels toward their targets (see state).
  { const k = Math.max(-1, Math.min(1, s.vy / JUMP.v0));
    const pitchT = s.air ? 0.10 + 0.14 * k : 0;
    const stretchT = s.air ? 1 + 0.03 * Math.max(0, k)
      : 1 - 0.04 * s.squashEased;
    const e = 1 - Math.exp(-dt / .09);
    s.posePitch += (pitchT - s.posePitch) * e;
    s.poseStretch += (stretchT - s.poseStretch) * e; }
  ev.lift = Math.max(0, s.y - groundY);
  return ev;
}
/** Procedural air pose (no Jump clip in hero.glb): lean into the
 *  rise, level at apex, brace on the fall. Pitch rad, + = forward. */
export function jumpPose(s: JumpState): { pitch: number; stretchY: number } {
  // Drive62 lane07: landing absorption is mostly joint flexion
  // (main.ts wires s.squash into setJumpCrouch landW); group
  // scaleY only hints it. Drive72: return the EASED channels
  // stepJump maintains — raw vy/squash snapped pitch 13.3deg
  // and squash .725 in one frame. States built by hand in
  // tests (no stepJump) fall back to the raw targets.
  if (s.posePitch !== undefined && s.poseStretch !== undefined
      && (s.posePitch !== 0 || s.poseStretch !== 1
        || s.squashT < Infinity))
    return { pitch: s.posePitch, stretchY: s.poseStretch };
  if (!s.air) return { pitch: 0, stretchY: 1 - 0.04 * s.squash };
  const k = Math.max(-1, Math.min(1, s.vy / JUMP.v0));
  return { pitch: 0.10 + 0.14 * k, stretchY: 1 + 0.03 * Math.max(0, k) };
}

// ---- Crouch ----------------------------------------------------------
// C toggle only (main.ts resolves want; never Ctrl — Ctrl+W closes
// the tab). Amount eases at
// ~0.14 s so it reads as knees bending, not a scale pop. Crouch-walk
// cap 0.95 m/s (GTA sneak), no sprint, collider height 1.72 -> 1.15
// so low lintels/clotheslines/clutter overhead stop blocking; the
// hero may not stand back up into a solid (canStand).
export const CROUCH = {
  ratePerS: 7,        // amount 0..1 per second
  walkCapMps: 0.95,   // full-crouch ground speed cap
  standHeightM: 1.72, // hero collider height (resolveWorld 1.7 today)
  crouchHeightM: 1.15,
  // Drive62 lane07 pose de-stack: these group offsets compose
  // ON TOP of the Drive60 w01 bone pose (heroGait heroCrouchPose:
  // hips -.27m, spine +.34rad, thigh/shin flex, FK-measured in
  // personAnim.test.ts WITHOUT the group layer). At the old
  // .74/.42 the two full crouches stacked: modelled head height
  // ~0.85m (collider crouchHeightM 1.15), trunk pitch ~44deg,
  // body shrunk 26% — a dwarf squat, not a crouch. .86/.10 tops
  // the bone pose up to head ~1.18m and trunk ~25deg (jump.ts
  // CROUCH_DROP .34 / 24deg anchors), shrink 14%.
  squashY: 0.86,      // group scaleY top-up at full crouch
  pitchRad: 0.10,     // group pitch top-up at full crouch
  camDropM: 0.32,     // chase target drop at full crouch (head
                      // drops ~.54m; .32 keeps him framed, lens
                      // and lookAt both ride smoothY in chase.ts)
  camDropRateMps: 0.44, // rate cap: chase.ts landing-thump fires
                      // on target.y drops >=.16m with prevVy<-.45,
                      // so a pose-rate (7/s) camera drop thumped
                      // on every crouch. .44 never crosses it.
} as const;
/** Chase-target crouch drop, rate-capped (see camDropRateMps).
 *  Full drop in .32/.44 = .73s: a glide, not a snap or a thump. */
export function stepCamCrouchDrop(cur: number, amount: number,
  dt: number): number {
  const want = CROUCH.camDropM
    * Math.max(0, Math.min(1, amount));
  const d = want - cur, maxD = CROUCH.camDropRateMps * Math.max(0, dt);
  return cur + Math.max(-maxD, Math.min(maxD, d));
}
/** Takeoff v0 scale from crouch amount: crouch-jump is 0.8x v0
 *  (apex .64x, jump.ts anchor), standing is 1. main.ts multiplies
 *  the carry scale by this; before Drive67 a full-crouch jump got
 *  the full standing arc. */
export const crouchJumpV0Scale = (amount: number): number =>
  1 - 0.2 * Math.max(0, Math.min(1, amount));
export interface CrouchState { amount: number; toggled: boolean }
export const createCrouch = (): CrouchState => ({ amount: 0, toggled: false });
/** Advance amount toward want (0/1). headroomOk=false pins a crouched
 *  hero down even after the key is released (under a low solid). */
export function stepCrouch(s: CrouchState, dt: number, want: boolean,
  headroomOk = true): number {
  const target = want || !headroomOk ? 1 : 0;
  const d = target - s.amount, maxD = CROUCH.ratePerS * Math.max(0, dt);
  s.amount += Math.max(-maxD, Math.min(maxD, d));
  s.amount = Math.max(0, Math.min(1, s.amount));
  return s.amount;
}
export const crouchHeightM = (amount: number): number =>
  CROUCH.standHeightM + (CROUCH.crouchHeightM - CROUCH.standHeightM)
    * Math.max(0, Math.min(1, amount));
/** Speed cap under crouch: blends the caller's cap down to sneak. */
export const crouchSpeedCap = (baseCap: number, amount: number): number =>
  Math.min(baseCap, baseCap + (CROUCH.walkCapMps - baseCap)
    * Math.max(0, Math.min(1, amount)));
export function crouchPose(amount: number):
  { pitch: number; scaleY: number } {
  const a = Math.max(0, Math.min(1, amount));
  return { pitch: CROUCH.pitchRad * a, scaleY: 1 - (1 - CROUCH.squashY) * a };
}
/** May the hero stand here? False when a hard-ish solid's underside
 *  sits between crouch head height and stand head height over the
 *  hero circle. Colliders are registry-shaped {y0,y1,cls}; main.ts
 *  pre-filters by XZ distance. Soft/trigger/nonSolid never pin. */
export function canStand(
  solids: readonly { y0: number; y1: number; cls: string }[],
  footY: number): boolean {
  const crouchTop = footY + CROUCH.crouchHeightM;
  const standTop = footY + CROUCH.standHeightM;
  return !solids.some(c =>
    c.cls !== 'soft' && c.cls !== 'trigger' && c.cls !== 'nonSolid'
    && c.y0 >= crouchTop - 0.02 && c.y0 < standTop && c.y1 > c.y0);
}

// ---- Doors -----------------------------------------------------------
// One state machine for house leaves and vehicle driver doors.
// frac 0 = shut, 1 = fully open; target flips on toggle. Swing takes
// ~0.65 s with ease-in-out on the ANGLE (visual + collider share
// doorAngleRad, so the leaf you see is the leaf that blocks you).
// A door never closes through the hero standing in the doorway, and
// never swings open through him either: stepDoor holds (blocked)
// until he steps clear — no crush, no leaf-through-body.
export const DOOR = {
  swingPerS: 1.55,     // frac per second (~0.65 s full swing)
  reachM: 2.4,         // prompt / toggle range to door centre
  houseOpenRad: 1.85,  // ~106 deg: leaf flat-ish inside, gap fully clear
} as const;
export interface DoorState { frac: number; target: 0 | 1 }
export const createDoor = (open: boolean): DoorState =>
  ({ frac: open ? 1 : 0, target: open ? 1 : 0 });
export const doorIsOpen = (d: DoorState): boolean => d.target === 1;
/** Flip open<->shut. Returns the new target (1 = opening). */
export function toggleDoor(d: DoorState): 0 | 1 {
  d.target = d.target === 1 ? 0 : 1;
  return d.target;
}
const easeInOut = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
/** Swing angle for a frac: eased, so latch + full-open are gentle. */
export const doorAngleRad = (frac: number, maxRad: number): number =>
  easeInOut(frac) * maxRad;
export interface DoorStep { moved: boolean; blocked: boolean; settled: boolean }
/** Advance the swing. heroInWay = hero inside the doorway/swing arc
 *  on the side the leaf is moving toward (main.ts geometry); the
 *  leaf holds position instead of pushing through him. */
export function stepDoor(d: DoorState, dt: number,
  heroInWay = false): DoorStep {
  const diff = d.target - d.frac;
  if (diff === 0) return { moved: false, blocked: false, settled: true };
  if (heroInWay) return { moved: false, blocked: true, settled: false };
  const maxD = DOOR.swingPerS * Math.max(0, dt);
  d.frac += Math.max(-maxD, Math.min(maxD, diff));
  d.frac = Math.max(0, Math.min(1, d.frac));
  return { moved: true, blocked: false, settled: d.frac === d.target };
}
/** Vehicle door left open must not stay open at speed / while the
 *  player drives: caller forces target shut past this speed. */
export const vehicleDoorAutoClose = (speedMps: number): boolean =>
  Math.abs(speedMps) > 2.5;

export interface LeafGeom {
  /** Leaf centre (world) for the registry OBB collider. */
  cx: number; cz: number;
  /** OBB rotation (colliders.ts convention: local +x -> (cos, -sin)). */
  rot: number;
  /** Free edge (handle end) world point. */
  tipX: number; tipZ: number;
  /** Leaf direction unit vector, hinge -> tip. */
  dirX: number; dirZ: number;
}
/** Leaf geometry for a hinged door. closedDir = unit direction the
 *  leaf points when shut (hinge -> tip); it rotates by
 *  sign * doorAngleRad(frac, maxRad) in the XZ plane (positive sign
 *  = counterclockwise seen from +Y, i.e. dir rotates toward -Z for a
 *  +X leaf — matching THREE rotation.y positive). */
export function leafGeom(hingeX: number, hingeZ: number, lengthM: number,
  closedDirX: number, closedDirZ: number, frac: number,
  maxRad: number, sign: 1 | -1): LeafGeom {
  const a = sign * doorAngleRad(frac, maxRad);
  const cos = Math.cos(a), sin = Math.sin(a);
  // THREE rotation.y=a maps (x,z) -> (x cos a + z sin a, -x sin a + z cos a)
  const dirX = closedDirX * cos + closedDirZ * sin;
  const dirZ = -closedDirX * sin + closedDirZ * cos;
  const tipX = hingeX + dirX * lengthM, tipZ = hingeZ + dirZ * lengthM;
  return {
    cx: (hingeX + tipX) / 2, cz: (hingeZ + tipZ) / 2,
    rot: Math.atan2(-dirZ, dirX), tipX, tipZ, dirX, dirZ,
  };
}
/** Circle-vs-leaf-segment push-out (vehicle door panel vs hero, and
 *  the swing-arc test). Returns null when clear; pen is how far to
 *  move the circle centre along (nx,nz) to clear leaf + radius. */
export function circleLeafPush(px: number, pz: number, r: number,
  ax: number, az: number, bx: number, bz: number, halfThickM = 0.04):
  { nx: number; nz: number; pen: number; dist: number } | null {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1,
    ((px - ax) * abx + (pz - az) * abz) / len2));
  const qx = ax + abx * t, qz = az + abz * t;
  const dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz);
  const min = r + halfThickM;
  if (d >= min) return null;
  if (d > 1e-6) return { nx: dx / d, nz: dz / d, pen: min - d, dist: d };
  // Centre on the leaf line: push perpendicular, either side.
  const len = Math.sqrt(len2);
  return { nx: -abz / len, nz: abx / len, pen: min, dist: 0 };
}
/** Is the hero where the leaf will sweep / where it must latch?
 *  True when his circle intersects the leaf segment at its target
 *  pose OR the doorway segment (hinge -> closed tip) while closing.
 *  Caller passes the leaf at the pose being moved toward. */
export function heroBlocksDoor(px: number, pz: number, heroR: number,
  leaf: LeafGeom, hingeX: number, hingeZ: number): boolean {
  return circleLeafPush(px, pz, heroR, hingeX, hingeZ,
    leaf.tipX, leaf.tipZ) !== null;
}
/** Drive66 lane04: does the leaf sweep through the hero between two
 *  swing fracs? heroBlocksDoor alone only tests the TARGET pose:
 *  measured on house-b-s (leaf 1.16m), a hero standing inside at
 *  30-70deg of the arc (r=.8 from hinge) is clear of BOTH the shut
 *  and open leaf, so the old check let the leaf swing straight
 *  through him opening or closing. Caller passes the next substep's
 *  frac, so the leaf stops just short of him and resumes when he
 *  steps clear, instead of refusing the whole swing up front.
 *  Samples every ~3.4deg of arc (tip moves <=.07m/sample at 1.16m,
 *  well under hero r .35, so no sample can jump over him). */
export function leafSweepBlocks(px: number, pz: number, heroR: number,
  hingeX: number, hingeZ: number, lengthM: number,
  closedDirX: number, closedDirZ: number,
  fracFrom: number, fracTo: number, maxRad: number,
  sign: 1 | -1): boolean {
  const steps = Math.max(1, Math.ceil(
    Math.abs(doorAngleRad(fracTo, maxRad) -
      doorAngleRad(fracFrom, maxRad)) / .06));
  for (let i = 0; i <= steps; i++) {
    const g = leafGeom(hingeX, hingeZ, lengthM, closedDirX, closedDirZ,
      fracFrom + (fracTo - fracFrom) * i / steps, maxRad, sign);
    if (circleLeafPush(px, pz, heroR, hingeX, hingeZ,
        g.tipX, g.tipZ) !== null) return true;
  }
  return false;
}

// ---- Door prompt / selection ----------------------------------------
export interface DoorCandidate {
  id: string;
  label: string;      // 'Dakghar darwaza' / 'pickup darwaza'
  x: number; z: number;
  dist: number;       // hero -> door centre
  facingDot: number;  // hero facing . direction-to-door, -1..1
  losClear: boolean;  // no wall between hero and door
  open: boolean;      // current target
}
/** Nearest legal door for the prompt/toggle: in reach, roughly
 *  faced (or point-blank), line of sight clear. Null = no prompt,
 *  so the prompt never promises a toggle that would refuse. */
export function pickDoor(cands: readonly DoorCandidate[]):
  DoorCandidate | null {
  let best: DoorCandidate | null = null;
  for (const c of cands) {
    if (c.dist > DOOR.reachM || !c.losClear) continue;
    if (c.facingDot < -0.15 && c.dist > 0.9) continue;
    if (!best || c.dist < best.dist) best = c;
  }
  return best;
}
/** Prompt line. keyLabel is 'B' on keyboard, 'Tap' on coarse —
 *  caller owns the binding label like enterLbl/exitLbl. */
export function doorPrompt(c: DoorCandidate, keyLabel: string): string {
  return keyLabel + ' — ' + c.label + (c.open ? ' band karo' : ' kholo');
}
