// Drive28 B58 (L9 B4): village soundscape — placed procedural ambience.
// Zero assets, zero fetch. Two layers so the logic is unit-testable
// headless (no AudioContext in node):
//   1. SoundscapeScheduler — pure: listener pose + dt -> sparse events
//      {kind, gain, pan} + continuous-voice levels. Deterministic
//      under an injected rng. Per-frame cost is ~10 hypot() calls.
//   2. VillageSoundscape — renders events/levels into WebAudio nodes
//      fed by GameAudio's sfx/music buses (see B58.patch audio.ts).
//
// Anchors are REAL world positions from the current build, not invented
// landmarks: Dakghar (-18,50) main.ts, chaupal charpais (-5.2..1.2,44.7)
// + haveli (-2,41) colliderDebug, Seth shop (-12,49.5) cast, handpumps
// buildings.ts, canal ford (-40,0) / culvert (2,0) colliderDebug.
// PROVISIONAL (world lead to move when geometry lands): temple bell is
// anchored at the chaupal/haveli — no temple mesh exists yet; tubewell
// at the NW field edge; peacock at the canal-ford trees (johad not
// landed, colliderDebug.ts:182). Moving an anchor is a one-line edit.
//
// Level law (L9 B4 accept: no source > -6 dB over engine at cruise):
// engine cruise pre-master ~= 0.25-0.45. Every placed peak below is
// capped <= 0.12 pre-master and distance-attenuated on top, so even
// standing at the source it stays under a cruising engine; on foot
// (engine silent) the same levels read clearly. Exposure (speed)
// ducking mirrors audio.ts updateAmbience: full on foot, 0.12 floor
// at speed so the village never vanishes entirely while driving.

export interface Listener { x: number; z: number; heading: number }
export type PlaceKind =
  | 'templeBell' | 'peacock' | 'tubewell' | 'tapriKettle' | 'tapriClink'
  | 'owl' | 'canalWater' | 'crickets' | 'tapriHiss';

export interface PlaceSource {
  kind: PlaceKind; x: number; z: number;
  /** Distance knee (m): gain = peak / (1 + (d/knee)^2), the same
   *  curve as collision.ts audioDistGain / audio.ts scrape (18 m). */
  knee: number;
  /** Peak pre-master gain at d=0, exposure=1. Capped <= 0.12. */
  peak: number;
  /** Sparse-event interval range [min,max] s; null = continuous. */
  every: [number, number] | null;
  /** Dusk gate 0..1: event/level scaled by smoothstep past this. */
  duskFrom?: number;
}

export const PLACE_SOURCES: PlaceSource[] = [
  // Temple bell: village-wide, sparse, the Dakghar/chaupal identity.
  { kind: 'templeBell', x: -2, z: 44, knee: 55, peak: 0.10, every: [16, 38] },
  // Drive43: fixed peacock anchor RETIRED — it cried whether or
  // not a peacock was there while the four real peacocks were mute.
  // audio.birdCall('peacock') now cries from the real bird.
  // Tubewell chug: NW field edge, rhythmic pulses handled in render
  // as a continuous voice whose level the scheduler reports.
  { kind: 'tubewell', x: -34, z: 26, knee: 26, peak: 0.11, every: null },
  // Seth's tapri: kettle whistle (sparse) + kulhad clink (sparser) +
  // stove hiss (continuous). This is what makes Dakghar != chaupal.
  { kind: 'tapriKettle', x: -12, z: 49.5, knee: 12, peak: 0.07, every: [11, 26] },
  { kind: 'tapriClink', x: -12, z: 49.5, knee: 12, peak: 0.06, every: [7, 19] },
  { kind: 'tapriHiss', x: -12, z: 49.5, knee: 10, peak: 0.045, every: null },
  // Canal water at the culvert: continuous, identifies nahar kinare.
  { kind: 'canalWater', x: 2, z: 0, knee: 12, peak: 0.08, every: null },
  // Dusk layer (day-cycle hook: caller passes dusk 0..1; today main
  // passes 0 = late afternoon, so these stay silent until the cycle
  // lands — stub gain by time, per L9 B4 wording).
  { kind: 'crickets', x: -18, z: 50, knee: 90, peak: 0.05, every: null, duskFrom: 0.35 },
  { kind: 'owl', x: -40, z: 4, knee: 60, peak: 0.07, every: [19, 45], duskFrom: 0.5 },
];

/** Handpump positions (buildings.ts props) for the interact squeak. */
export const HANDPUMPS: [number, number][] = [[-10, 51], [43.7, 49.6], [8, -50]];

const clamp = (x: number, lo: number, hi: number) =>
  isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo;

/** Stereo pan + distance gain for a placed source.
 *  Heading convention matches main.ts: forward = (sin h, cos h),
 *  so right = (-cos h, sin h) in XZ (facing +z, right hand is -x).
 *  Pan clamped +-0.8 like scrape/hornBack. */
export function spatialize(
  l: Listener, sx: number, sz: number, knee: number, peak: number,
): { dist: number; gain: number; pan: number } {
  const dx = sx - l.x, dz = sz - l.z;
  const dist = Math.hypot(dx, dz);
  const gain = peak / (1 + (dist / knee) * (dist / knee));
  const pan = dist < 0.01 ? 0
    : clamp((dx * -Math.cos(l.heading) + dz * Math.sin(l.heading)) / dist, -0.8, 0.8);
  return { dist, gain, pan };
}

export interface PlaceEvent { kind: PlaceKind; gain: number; pan: number }
export interface ContinuousLevel { kind: PlaceKind; gain: number; pan: number }

const duskScale = (dusk: number, from?: number): number => {
  if (from === undefined) return 1;
  const t = clamp((dusk - from) / 0.3, 0, 1);
  return t * t * (3 - 2 * t);
};

export class SoundscapeScheduler {
  private timers: number[];
  private rng: () => number;
  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    // Stagger first events so spawn is never a wall of sound; bell
    // lands inside the first ~20 s so Dakghar reads immediately.
    this.timers = PLACE_SOURCES.map(s =>
      s.every ? 2 + this.rng() * (s.every[0] * 0.8) : 0);
  }

  /** Advance dt seconds. exposure 0..1 (1 on foot, ~0.12 at speed),
   *  dusk 0..1. Returns sparse events fired this frame + continuous
   *  levels (caller smooths them into gain nodes). Events whose
   *  attenuated gain is inaudible (<0.004) are dropped, not queued. */
  /** Drive30 w01: an authored strike (opening bell) just sounded —
   *  push this source's next sparse event out to its max interval so
   *  the rng layer does not double-strike seconds later. */
  cue(kind: PlaceKind): void {
    const i = PLACE_SOURCES.findIndex(s => s.kind === kind);
    if (i >= 0 && PLACE_SOURCES[i].every)
      this.timers[i] = PLACE_SOURCES[i].every![1]; }

  update(l: Listener, dt: number, exposure: number, dusk: number):
    { events: PlaceEvent[]; continuous: ContinuousLevel[] } {
    const step = clamp(dt, 0, 0.1);
    const exp = clamp(exposure, 0, 1);
    const events: PlaceEvent[] = [];
    const continuous: ContinuousLevel[] = [];
    for (let i = 0; i < PLACE_SOURCES.length; i++) {
      const s = PLACE_SOURCES[i];
      const ds = duskScale(dusk, s.duskFrom);
      if (!s.every) {
        const { gain, pan } = spatialize(l, s.x, s.z, s.knee, s.peak);
        continuous.push({ kind: s.kind, gain: gain * exp * ds, pan });
        continue;
      }
      this.timers[i] -= step;
      if (this.timers[i] > 0) continue;
      this.timers[i] = s.every[0] + this.rng() * (s.every[1] - s.every[0]);
      if (ds <= 0) continue;
      const { gain, pan } = spatialize(l, s.x, s.z, s.knee, s.peak);
      const g = gain * exp * ds;
      if (g >= 0.004) events.push({ kind: s.kind, gain: g, pan });
    }
    return { events, continuous };
  }
}

/** Dialogue voice-blip pitch per speaker: stable hash of the name so
 *  Tau is always low, Dadi always high, hero fixed mid. 130..300 Hz. */
export function voicePitchFor(name: string): number {
  if (!name || name.startsWith('Daakiya')) return 185;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return 130 + (h % 170);
}

// ---------------------------------------------------------------------
// WebAudio renderer. Constructed by GameAudio.build() with its sfx and
// music bus gains; all nodes are created lazily on first use so a
// muted/never-resumed context costs nothing.
export class VillageSoundscape {
  private scheduler = new SoundscapeScheduler();
  private cont: Partial<Record<PlaceKind, { gain: GainNode; pan: StereoPannerNode }>> = {};
  private noiseBuf: AudioBuffer | null = null;
  private lastBlipAt = -1;

  private ctx: AudioContext;
  private sfxBus: GainNode;
  private musicBus: GainNode;
  constructor(ctx: AudioContext, sfxBus: GainNode, musicBus: GainNode) {
    this.ctx = ctx; this.sfxBus = sfxBus; this.musicBus = musicBus;
  }

  private noise(): AudioBufferSourceNode {
    if (!this.noiseBuf) {
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    src.start(0, Math.random() * 2);
    return src;
  }

  private out(gain: number, pan: number, bus: GainNode = this.sfxBus): GainNode {
    const g = this.ctx.createGain(); g.gain.value = gain;
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -0.8, 0.8);
    g.connect(p).connect(bus);
    return g;
  }

  /** Per-frame: schedule sparse events, ride continuous levels.
   *  Continuous voices are built once (4 noise/osc chains). */
  update(l: Listener, dt: number, exposure: number, dusk: number): void {
    const { events, continuous } = this.scheduler.update(l, dt, exposure, dusk);
    for (const e of events) this.renderEvent(e);
    const t = this.ctx.currentTime;
    for (const c of continuous) {
      const voice = this.cont[c.kind] ?? this.buildContinuous(c.kind);
      voice.gain.gain.setTargetAtTime(c.gain, t, 0.4);
      voice.pan.pan.setTargetAtTime(c.pan, t, 0.4);
    }
  }

  private buildContinuous(kind: PlaceKind): { gain: GainNode; pan: StereoPannerNode } {
    const ctx = this.ctx;
    const gain = ctx.createGain(); gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    gain.connect(pan).connect(this.sfxBus);
    if (kind === 'tubewell') {
      // Diesel chug: low sine + noise, AM at ~1.15 Hz (putter pattern
      // from audio.ts engine voice, slower and duller).
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 52;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
      const am = ctx.createGain(); am.gain.value = 0.55;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 1.15;
      const depth = ctx.createGain(); depth.gain.value = 0.45;
      lfo.connect(depth).connect(am.gain);
      osc.connect(lp).connect(am).connect(gain); osc.start(); lfo.start();
      const nLp = ctx.createBiquadFilter(); nLp.type = 'lowpass'; nLp.frequency.value = 500;
      this.noise().connect(nLp).connect(am);
    } else if (kind === 'crickets') {
      // Pulsed 4.6 kHz sine, AM 13 Hz — gain rides the dusk level.
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 4600;
      const am = ctx.createGain(); am.gain.value = 0.5;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 13;
      const depth = ctx.createGain(); depth.gain.value = 0.5;
      lfo.connect(depth).connect(am.gain);
      osc.connect(am).connect(gain); osc.start(); lfo.start();
    } else {
      // tapriHiss (stove, bright) / canalWater (soft, low).
      const f = ctx.createBiquadFilter();
      if (kind === 'canalWater') { f.type = 'lowpass'; f.frequency.value = 620; }
      else { f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.5; }
      this.noise().connect(f).connect(gain);
    }
    const voice = { gain, pan };
    this.cont[kind] = voice;
    return voice;
  }

  private tone(hz: number, gain: number, pan: number, at: number, dur: number,
               type: OscillatorType = 'sine', glideTo?: number, bus?: GainNode): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.out(1, pan, bus));
    o.start(at); o.stop(at + dur + 0.05);
  }

  private renderEvent(e: PlaceEvent): void {
    const t = this.ctx.currentTime + 0.03, g = e.gain, pan = e.pan;
    switch (e.kind) {
      case 'templeBell': {
        // Inharmonic partials, long decay; struck twice, second softer.
        for (const [dt0, vol] of [[0, 1], [0.9, 0.55]] as const)
          for (const [ratio, pg] of [[1, 1], [2.02, 0.5], [2.74, 0.32], [3.76, 0.16]] as const)
            this.tone(392 * ratio, g * vol * pg, pan, t + dt0, 2.8 - ratio * 0.35);
        break;
      }
      case 'peacock': {
        // "May-awe": harsh descending two-note cry x2.
        for (const dt0 of [0, 0.65]) {
          this.tone(1500, g * 0.8, pan, t + dt0, 0.22, 'sawtooth', 1150);
          this.tone(1250, g, pan, t + dt0 + 0.24, 0.34, 'sawtooth', 820);
        }
        break;
      }
      case 'tapriKettle':
        this.tone(2350, g * 0.7, pan, t, 0.7, 'sine', 2680);
        this.tone(4700, g * 0.25, pan, t, 0.7, 'sine', 5360);
        break;
      case 'tapriClink':
        for (const dt0 of [0, 0.13])
          this.tone(3100 + Math.random() * 700, g, pan, t + dt0, 0.09, 'sine');
        break;
      case 'owl':
        for (const dt0 of [0, 0.42])
          this.tone(340, g, pan, t + dt0, 0.3, 'sine', 300);
        break;
      default: break; // continuous kinds never arrive as events
    }
  }

  /** Drive30 w01 authored temple-bell strike (opening beat),
   *  spatialized from the bell anchor at full on-foot exposure. */
  templeBell(l: Listener): void {
    const src = PLACE_SOURCES.find(s => s.kind === 'templeBell')!;
    const { gain, pan } = spatialize(l, src.x, src.z, src.knee, src.peak);
    this.scheduler.cue('templeBell');
    this.renderEvent({ kind: 'templeBell', gain, pan }); }

  /** Handpump interact squeak + splash. gain/pan from spatialize()
   *  at the pump, or defaults for a point-blank interact. */
  handpump(gain = 0.09, pan = 0): void {
    const t = this.ctx.currentTime;
    for (const dt0 of [0, 0.38]) // handle down/up
      this.tone(880, gain, pan, t + dt0, 0.3, 'sine', dt0 ? 760 : 1420);
    const src = this.noise();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.3);
    g.gain.exponentialRampToValueAtTime(gain * 0.8, t + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    src.connect(bp).connect(g).connect(this.out(1, pan));
    src.stop(t + 1.05);
  }

  /** Dialogue voice-blip for one line: 2-4 short chirps pitched per
   *  speaker (voicePitchFor), length hinted by line length. Rate-
   *  limited so advance-mashing can't stack them. */
  voiceBlip(speakerName: string, lineChars = 40): void {
    const t = this.ctx.currentTime;
    if (t - this.lastBlipAt < 0.18) return;
    this.lastBlipAt = t;
    const base = voicePitchFor(speakerName);
    const n = 2 + Math.min(2, Math.floor(lineChars / 45));
    for (let i = 0; i < n; i++) {
      const wobble = 1 + ((i * 37) % 5 - 2) * 0.045;
      this.tone(base * wobble, 0.05, 0, t + i * 0.085, 0.07, 'triangle',
        base * wobble * 0.92);
    }
  }

  /** Rank/unlock sting on the music bus: rising pentatonic figure
   *  over a soft tanpura fifth. Unlock = brighter, one note more. */
  sting(kind: 'rank' | 'unlock'): void {
    const t = this.ctx.currentTime + 0.02;
    const notes = kind === 'unlock'
      ? [392, 440, 523, 587, 784] : [392, 440, 523, 659];
    notes.forEach((hz, i) =>
      this.tone(hz, 0.11, 0, t + i * 0.13, 0.85, 'triangle', undefined, this.musicBus));
    for (const hz of [196, 294])
      this.tone(hz, 0.045, 0, t, 1.5, 'sine', undefined, this.musicBus);
  }
}
