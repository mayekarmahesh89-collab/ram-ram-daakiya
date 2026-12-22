// Drive28 B58 (L9 B4): audio settings schema — the shared payload shape
// L9 sequencing note requires B4/B6 to agree BEFORE either writes.
// B58 owns this block; B59/B60 (diary/accessibility UI) read/write it
// through GameAudio.setSettings(), never by inventing a second shape.
//
// Persisted inside the save payload as `settings.audio` (see B58.patch,
// save.ts hunk). All values are 0..1 multipliers, NOT raw gains:
// GameAudio keeps its calibrated MASTER_GAIN and multiplies by these,
// so defaults reproduce today's mix exactly (master 1, sfx 1).
// `music` defaults 0.7: stings are new, sit under dialogue/engine.

export interface AudioSettings {
  /** Overall multiplier on the calibrated master gain. 0..1. */
  master: number;
  /** Rank/unlock stings only (no BGM loop exists). 0..1. */
  music: number;
  /** Engine/vehicle/village one-shots + placed ambience. 0..1. */
  sfx: number;
  /** Persisted mute (M key). Survives reload — L9 B4 accept line. */
  muted: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 1, music: 0.7, sfx: 1, muted: false,
};

const clamp01 = (x: unknown, fallback: number): number =>
  typeof x === 'number' && isFinite(x)
    ? Math.max(0, Math.min(1, x)) : fallback;

/** Untrusted save JSON -> valid settings. Never throws; a drive25/23
 *  save with no settings block yields defaults (no wipe, L9 B5 rule). */
export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const r = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {};
  return {
    master: clamp01(r.master, DEFAULT_AUDIO_SETTINGS.master),
    music: clamp01(r.music, DEFAULT_AUDIO_SETTINGS.music),
    sfx: clamp01(r.sfx, DEFAULT_AUDIO_SETTINGS.sfx),
    muted: r.muted === true,
  };
}

/** Merge a partial UI edit over current settings, re-sanitized.
 *  Sliders (B59/B60) call this via GameAudio.setSettings(partial). */
export function mergeAudioSettings(
  cur: AudioSettings, patch: Partial<AudioSettings>,
): AudioSettings {
  return sanitizeAudioSettings({ ...cur, ...patch });
}
