// Procedural WebAudio engine/vehicle sound. No assets, no AudioContext
// until resume() is called from a user gesture (autoplay policy + Ratin
// should never get blasted on page load). Master gain is deliberately
// modest (0.18) behind a compressor acting as a soft limiter.
//
// Model: RPM is derived from road speed (with gear steps where the vehicle
// has gears, so pitch drops on upshift like a real vehicle) plus throttle
// load (rev blip at standstill, harder bark under load). RPM is smoothed
// with a per-vehicle time constant — tractor/truck spool lazily, scooter
// snaps. Cycle has NO engine: chain noise + wind only.
import { SPECS, type VehicleId } from '../sim/vehicles';

interface Profile {
  idleRpm: number;
  maxRpm: number;
  /** Oscillator fundamental = rpm/60 * firing (cylinders/2 for 4-stroke). */
  firing: number;
  gears: number; // 1 = CVT / direct (no pitch steps)
  wave: OscillatorType;
  subWave: OscillatorType;
  subRatio: number; // sub oscillator freq / fundamental
  subGain: number;
  filterIdle: number; // lowpass Hz at idle
  filterMax: number; // lowpass Hz at max rpm + full load
  engineGain: number; // peak, before master
  noiseGain: number; // exhaust/intake noise at full load
  putter: number; // 0..1 amplitude-modulation depth (single-cylinder chug)
  spoolS: number; // RPM smoothing time constant, seconds
  hornHz: [number, number]; // dual-tone horn (second may equal first)
}

const PROFILES: Record<VehicleId, Profile> = {
  // Petrol 4-cyl: mid growl, 5 gears, classic dual-tone horn.
  pickup: {
    idleRpm: 800, maxRpm: 5200, firing: 2, gears: 5,
    wave: 'sawtooth', subWave: 'square', subRatio: 0.5, subGain: 0.35,
    filterIdle: 500, filterMax: 2600, engineGain: 0.5, noiseGain: 0.1,
    putter: 0.08, spoolS: 0.03, hornHz: [440, 554], // drive9 spool .09->.03: smeared gear pitch-drop
  },
  // No engine at all — profile values unused except horn (bell).
  cycle: {
    idleRpm: 0, maxRpm: 1, firing: 1, gears: 1,
    wave: 'sine', subWave: 'sine', subRatio: 1, subGain: 0,
    filterIdle: 400, filterMax: 400, engineGain: 0, noiseGain: 0,
    putter: 0, spoolS: 0.1, hornHz: [2093, 2093],
  },
  // Low diesel putter: slow spool, deep fundamental, strong chug AM,
  // muffled filter that barely opens. Direct drive feel, no gear steps
  // pronounced enough to hear over the putter.
  tractor: {
    idleRpm: 650, maxRpm: 2200, firing: 2, gears: 1,
    wave: 'sawtooth', subWave: 'sine', subRatio: 0.5, subGain: 0.7,
    filterIdle: 260, filterMax: 750, engineGain: 0.65, noiseGain: 0.06,
    putter: 0.55, spoolS: 0.22, hornHz: [330, 415],
  },
  // CVT single: revs jump with throttle and hang there, buzzy square,
  // bright filter. No gear steps — that IS the scooter sound.
  scooter: {
    idleRpm: 1400, maxRpm: 7500, firing: 1, gears: 1,
    wave: 'square', subWave: 'sawtooth', subRatio: 2, subGain: 0.18,
    filterIdle: 700, filterMax: 3400, engineGain: 0.34, noiseGain: 0.08,
    putter: 0.22, spoolS: 0.11, hornHz: [660, 660],
  },
  // Auto-rickshaw single-cylinder: nasal putter, strong chug, mid filter.
  auto: {
    idleRpm: 950, maxRpm: 4600, firing: 1, gears: 3,
    wave: 'sawtooth', subWave: 'square', subRatio: 0.5, subGain: 0.3,
    filterIdle: 450, filterMax: 1800, engineGain: 0.46, noiseGain: 0.09,
    putter: 0.5, spoolS: 0.14, hornHz: [554, 554],
  },
  // Big diesel: lowest idle, 6 gears, deep sub, slow spool, air-horn lows.
  truck: {
    idleRpm: 600, maxRpm: 2600, firing: 3, gears: 6,
    wave: 'sawtooth', subWave: 'sine', subRatio: 0.5, subGain: 0.8,
    filterIdle: 240, filterMax: 950, engineGain: 0.6, noiseGain: 0.12,
    putter: 0.18, spoolS: 0.2, hornHz: [370, 440],
  },
};

const MASTER_GAIN = 0.18;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private kind: VehicleId | null = null;

  // Persistent engine graph (built once in resume()).
  private osc: OscillatorNode | null = null;
  private sub: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private putterGain: GainNode | null = null;
  private putterLfo: OscillatorNode | null = null;
  private putterDepth: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private exhaustGain: GainNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private chainGain: GainNode | null = null;
  private chainAm: GainNode | null = null;
  private chainDepth: GainNode | null = null;
  private chainFilter: BiquadFilterNode | null = null;
  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private skidLevel = 0;
  private scrapeGain: GainNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeLevel = 0;
  private lastCrashAt = -1;
  private noiseBuf: AudioBuffer | null = null;

  private rpm = 0; // smoothed
  private load = 0; // smoothed 0..1

  /** Call from a user gesture (click/keydown). Safe to call repeatedly. */
  async resume(): Promise<void> {
    if (!this.ctx) this.build();
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * Per-frame update. vehicleKind null = on foot (engine/wind fade out).
   * throttle -1..1 (negative = brake/reverse), dt seconds.
   * No-op until resume() has run.
   */
  update(vehicleKind: VehicleId | null, speedKmh: number, throttle: number, dt: number,
         simRpmFrac = -1, shifting = false): void {
    this.kind = vehicleKind;
    if (!this.ctx || !this.osc || !this.sub || !this.engineGain) return;
    const t = this.ctx.currentTime;
    const tc = 0.04; // param smoothing; avoids zipper noise at 60 Hz calls
    const speed = Math.abs(speedKmh);

    if (!vehicleKind) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.windGain?.gain.setTargetAtTime(0, t, 0.1);
      this.chainGain?.gain.setTargetAtTime(0, t, 0.08);
      this.exhaustGain?.gain.setTargetAtTime(0, t, 0.08);
      this.setSkid(0); this.scrapeLevel = 0;
      this.scrapeGain?.gain.setTargetAtTime(0, t, 0.05);
      this.rpm = 0;
      return;
    }

    const p = PROFILES[vehicleKind];
    const speedFrac = clamp01(speed / SPECS[vehicleKind].maxKmh);
    const loadTarget = clamp01(throttle);
    const step = Math.max(0, Math.min(dt, 0.1));
    this.load += (loadTarget - this.load) * Math.min(1, step / 0.12);

    // RPM comes from the sim gearbox (Gate0 fix): pitch drop, torque cut
    // and jolt are the same event. Fallback derivation only if caller
    // does not supply it.
    let rpmFrac: number;
    if (simRpmFrac >= 0) rpmFrac = clamp01(simRpmFrac);
    else {
      rpmFrac = speedFrac;
      const loadBoost = vehicleKind === 'scooter' ? 0.55 : 0.3;
      rpmFrac = clamp01(rpmFrac + this.load * loadBoost * (1 - speedFrac * 0.7));
      if (throttle < 0) rpmFrac *= 0.75;
    }

    const rpmTarget = p.idleRpm + (p.maxRpm - p.idleRpm) * rpmFrac;
    if (this.rpm === 0) this.rpm = p.idleRpm; // start at idle, not silence-sweep
    // Drive9: bypass spool smoothing while shifting — the gear-change
    // pitch drop must land as a crisp step with the torque cut, not a
    // 90ms glide arriving after the jolt.
    if (shifting) this.rpm = rpmTarget;
    else this.rpm += (rpmTarget - this.rpm) * Math.min(1, step / p.spoolS);

    // --- Engine voice ---
    const fundamental = Math.max(18, (this.rpm / 60) * p.firing);
    const tcF = shifting ? 0.008 : tc; // drive9: crisp pitch step on shift
    this.osc.type = p.wave;
    this.osc.frequency.setTargetAtTime(fundamental, t, tcF);
    this.sub.type = p.subWave;
    this.sub.frequency.setTargetAtTime(fundamental * p.subRatio, t, tcF);
    this.subGain?.gain.setTargetAtTime(p.subGain, t, tc);
    this.engineFilter?.frequency.setTargetAtTime(
      p.filterIdle + (p.filterMax - p.filterIdle) * clamp01(rpmFrac * 0.7 + this.load * 0.45),
      t, tc,
    );
    // Idle is audible but quiet; load is what makes it bark.
    const engineLevel = vehicleKind === 'cycle'
      ? 0
      : p.engineGain * (0.45 + 0.55 * Math.max(this.load, rpmFrac * 0.6))
        * (shifting ? 0.45 : 1); // clutch dip during gear change
    this.engineGain.gain.setTargetAtTime(engineLevel, t, tc);

    // Putter AM: chug at firing rate; depth from profile. On the cycle the
    // same LFO ticks the chain when coasting (freewheel), silent pedalling.
    const putterHz = vehicleKind === 'cycle'
      ? 4 + speed * 0.55
      : Math.max(4, this.rpm / 60);
    this.putterLfo?.frequency.setTargetAtTime(putterHz, t, tc);
    const depth = vehicleKind === 'cycle'
      ? (throttle > 0.05 ? 0.05 : 0.4)
      : p.putter * 0.5;
    this.putterDepth?.gain.setTargetAtTime(depth, t, tc);
    this.putterGain?.gain.setTargetAtTime(1 - depth, t, tc);
    this.chainDepth?.gain.setTargetAtTime(depth, t, tc);
    this.chainAm?.gain.setTargetAtTime(1 - depth, t, tc);

    // Exhaust noise rides load + rpm.
    this.exhaustGain?.gain.setTargetAtTime(
      vehicleKind === 'cycle' ? 0 : p.noiseGain * (0.3 + this.load) * (0.4 + rpmFrac),
      t, tc,
    );
    this.exhaustFilter?.frequency.setTargetAtTime(300 + fundamental * 6, t, tc);

    // Drive9 panel scrape: level set by scrape() each contact substep,
    // decays here so it stops when contact ends.
    this.scrapeLevel *= Math.exp(-step * 7);
    this.scrapeGain?.gain.setTargetAtTime(this.scrapeLevel * 0.14, t, 0.03);
    this.scrapeFilter?.frequency.setTargetAtTime(1500 + this.scrapeLevel * 1400, t, 0.03);

    // --- Wind / tyre: every vehicle, grows with speed squared-ish ---
    const windLevel = 0.16 * Math.pow(speedFrac, 1.6) * (vehicleKind === 'cycle' ? 1.3 : 1);
    this.windGain?.gain.setTargetAtTime(windLevel, t, tc);
    this.windFilter?.frequency.setTargetAtTime(350 + speed * 14, t, tc);

    // --- Cycle chain: metallic band noise, louder pedalling under load ---
    const chainLevel = vehicleKind === 'cycle'
      ? clamp01(speed / 32) * (0.05 + 0.1 * this.load)
      : 0;
    this.chainGain?.gain.setTargetAtTime(chainLevel, t, tc);
    this.chainFilter?.frequency.setTargetAtTime(2400 + speed * 45, t, tc);
  }

  /** Short horn for the current vehicle (cycle = bell ding). */
  horn(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const kind = this.kind ?? 'pickup';
    const [a, b] = PROFILES[kind].hornHz;
    const t = this.ctx.currentTime;
    if (kind === 'cycle') {
      // Bell: bright sine + harmonic, fast decay, struck twice.
      for (const dt of [0, 0.16]) {
        for (const [hz, g] of [[a, 0.22], [a * 2.76, 0.07]] as const) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = hz;
          gain.gain.setValueAtTime(g, t + dt);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.45);
          osc.connect(gain).connect(this.master);
          osc.start(t + dt);
          osc.stop(t + dt + 0.5);
        }
      }
      return;
    }
    for (const hz of [a, b]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.setValueAtTime(0.11, t + 0.28);
      gain.gain.linearRampToValueAtTime(0, t + 0.38);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.42);
    }
  }

  /** Tyre skid level 0..1 (drift slip / handbrake / hard cornering).
   *  Call every frame; bandpassed noise whose pitch rides the level.
   *  Stored pre-build so the first frames after resume() are correct. */
  setSkid(level: number): void {
    this.skidLevel = clamp01(isFinite(level) ? level : 0);
    if (!this.ctx || !this.skidGain || !this.skidFilter) return;
    const t = this.ctx.currentTime;
    this.skidGain.gain.setTargetAtTime(this.skidLevel * 0.16, t, 0.05);
    this.skidFilter.frequency.setTargetAtTime(750 + this.skidLevel * 650, t, 0.05);
  }

  /** Drive9 sustained panel scrape (sideswipe / wall rub): harsh
   *  high band noise, level 0..1 from friction force. Call every
   *  substep contact persists; update() decays it when calls stop. */
  scrape(level: number): void {
    this.scrapeLevel = Math.max(this.scrapeLevel, clamp01(isFinite(level) ? level : 0));
  }

  /** Crash/thok: strength 0..1 from closing speed. Noise crunch through
   *  a falling bandpass + body thud + short metallic partials on hard
   *  hits. Rate-limited so grinding contacts don't machine-gun. */
  crash(strength: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const s = clamp01(isFinite(strength) ? strength : 0);
    if (s < 0.04) return;
    const t = this.ctx.currentTime;
    if (t - this.lastCrashAt < 0.09) return;
    this.lastCrashAt = t;
    // Body thud.
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + s * 50, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    oGain.gain.setValueAtTime(0.25 + s * 0.55, t);
    oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(oGain).connect(this.master);
    osc.start(t); osc.stop(t + 0.3);
    // Panel crunch.
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(900 + s * 1600, t);
      bp.frequency.exponentialRampToValueAtTime(240, t + 0.18 + s * 0.15);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.12 + s * 0.5, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2 + s * 0.18);
      src.connect(bp).connect(nGain).connect(this.master);
      src.start(t, Math.random() * 1.5);
      src.stop(t + 0.45);
    }
    // Metallic ring only when it's a real hit, not a parking tap.
    if (s > 0.35) for (const hz of [1240, 1870, 2630]) {
      const m = this.ctx.createOscillator();
      const mGain = this.ctx.createGain();
      m.type = 'square';
      m.frequency.value = hz * (0.94 + Math.random() * 0.12);
      mGain.gain.setValueAtTime(0.035 * s, t);
      mGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      m.connect(mGain).connect(this.master);
      m.start(t); m.stop(t + 0.2);
    }
  }

  /** Shove/hijack thud: pitch-dropping sine + lowpassed noise burst. */
  shove(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);

    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.28, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(filter).connect(nGain).connect(this.master);
      src.start(t, Math.random() * 1.5);
      src.stop(t + 0.16);
    }
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 8;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER_GAIN;
    this.master.connect(comp);

    // Shared white-noise buffer (2 s), looped by every noise voice.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = (): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.start();
      return src;
    };

    // Engine: osc + sub -> filter -> putter AM -> engineGain -> master.
    this.osc = ctx.createOscillator();
    this.sub = ctx.createOscillator();
    this.subGain = ctx.createGain();
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.Q.value = 1.1;
    this.putterGain = ctx.createGain();
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.osc.connect(this.engineFilter);
    this.sub.connect(this.subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.putterGain).connect(this.engineGain).connect(this.master);
    this.osc.start();
    this.sub.start();

    // Putter LFO modulates putterGain.gain around its base value.
    this.putterLfo = ctx.createOscillator();
    this.putterLfo.type = 'sine';
    this.putterDepth = ctx.createGain();
    this.putterDepth.gain.value = 0;
    this.putterLfo.connect(this.putterDepth).connect(this.putterGain.gain);
    this.putterLfo.start();

    // Exhaust noise.
    this.exhaustFilter = ctx.createBiquadFilter();
    this.exhaustFilter.type = 'bandpass';
    this.exhaustFilter.Q.value = 0.7;
    this.exhaustGain = ctx.createGain();
    this.exhaustGain.gain.value = 0;
    noise().connect(this.exhaustFilter).connect(this.exhaustGain).connect(this.master);

    // Wind/tyre noise.
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.5;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise().connect(this.windFilter).connect(this.windGain).connect(this.master);

    // Cycle chain: high metallic band, through the putter AM for
    // freewheel ticking (engineGain is 0 on the cycle, so route chain
    // via putterGain into its own gain, not through engineGain).
    this.chainFilter = ctx.createBiquadFilter();
    this.chainFilter.type = 'bandpass';
    this.chainFilter.Q.value = 2.5;
    this.chainGain = ctx.createGain();
    this.chainGain.gain.value = 0;
    this.chainAm = ctx.createGain();
    noise().connect(this.chainFilter).connect(this.chainAm).connect(this.chainGain).connect(this.master);
    // Share the LFO: second depth tap into chainAm.gain.
    this.chainDepth = ctx.createGain();
    this.chainDepth.gain.value = 0;
    this.putterLfo.connect(this.chainDepth).connect(this.chainAm.gain);

    // Tyre skid: narrow band noise, gain driven by setSkid() per frame.
    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.Q.value = 2.2;
    this.skidFilter.frequency.value = 900;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = this.skidLevel * 0.16;
    noise().connect(this.skidFilter).connect(this.skidGain).connect(this.master);

    // Panel scrape: harsh high band, gain driven by scrape()/update().
    this.scrapeFilter = ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.Q.value = 1.1;
    this.scrapeFilter.frequency.value = 1900;
    this.scrapeGain = ctx.createGain();
    this.scrapeGain.gain.value = 0;
    noise().connect(this.scrapeFilter).connect(this.scrapeGain).connect(this.master);
  }
}
