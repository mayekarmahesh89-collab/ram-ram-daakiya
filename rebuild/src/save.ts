// Drive27 W07 Gate1 split: save storage extracted from main.ts.
// Storage only — applying a loaded save to the vehicle/mission state
// and deciding WHEN to save (?auto/?fresh guards, 2s timer, pagehide)
// stay in main.ts. Keys, purge order, validation and error swallowing
// are byte-for-byte the pre-split behaviour; do not "tidy" the legacy
// list (drive24/26 keys never existed, drive23 is the live fallback).
import type { VehicleId } from './sim/vehicles';
import { normalizeSettings, defaultSettings, type Settings } from './ui/settings.ts'; // Drive29 w10 unified; .ts ext so node tests can import save.ts (w23)

export const SAVE_KEY = 'daakiya-save-drive25';
// Drive25 W26/W33: migrate drive23 instead of wiping on the key bump.
// First VALID save wins (drive25, else drive23); a corrupt drive25
// must not shadow a good drive23. writeSave drops drive23 after writing.
export const FALLBACK_KEY = 'daakiya-save-drive23';
// Drive12: versioned key, fresh Tacoma spawn for the drive12 gate
// (drive9 key inherited stale state, audit-0108 item 8).
// Read current, drop older keys (drive22..7/legacy) in this order.
const LEGACY_KEYS = [
  'daakiya-save-drive22', 'daakiya-save-drive21', 'daakiya-save-drive20',
  'daakiya-save-drive19', 'daakiya-save-drive18', 'daakiya-save-drive17',
  'daakiya-save-drive16', 'daakiya-save-drive15', 'daakiya-save-drive14',
  'daakiya-save-drive13', 'daakiya-save-drive12', 'daakiya-save-drive11',
  'daakiya-save-drive10', 'daakiya-save-drive9', 'daakiya-save-drive8',
  'daakiya-save-drive7', 'daakiya-save',
];
// Drive126 SAVE-IDS (playtest125 blocker 1): IDS froze at the Drive59
// nine while the fleet grew to 15 (Drive79 bus/thar/ptruck/rpickup,
// Drive95 willys/ttruck), so a save written in -- or on foot after
// exiting -- one of those six failed loadSave validity and reload
// silently discarded ALL progression in it (rupees/mission/izzat/
// parked), falling back to drive23/null. No SAVE_KEY/version bump:
// those saves already sit under daakiya-save-drive25 at version 2,
// so widening the list alone migrates them on first fixed boot; a
// bump would orphan exactly the saves being rescued. `satisfies`
// plus the Exclude guard make tsc (build script) fail if VehicleId
// ever gains a member this list lacks -- the union is the single
// source, the list can no longer drift behind it silently. Exported
// so main.ts parked-restore IDS2 can dedupe onto it later.
export const SAVE_VEHICLE_IDS = ['pickup', 'cycle', 'tractor', 'scooter',
  'auto', 'truck', 'sedan', 'lorry', 'bike', 'bus', 'thar', 'ptruck',
  'rpickup', 'willys', 'ttruck'] as const satisfies readonly VehicleId[];
type IdsCoverFleet = Exclude<VehicleId, typeof SAVE_VEHICLE_IDS[number]>;
const idsCoverFleet: IdsCoverFleet extends never ? true : never = true;
void idsCoverFleet;
const isVehicleId = (id: any): id is VehicleId =>
  (SAVE_VEHICLE_IDS as readonly string[]).includes(id);

// Shape main.ts writes (Drive25 fields ride along; a drive23 save
// simply defaults them on restore, where every field is clamped).
// Drive28 B59 payload version/bestTimes/settings; Drive29 w10: the
// settings block is the ONE unified schema (ui/settings.ts) merging
// B58 audio + B59 northUp + B60 accessibility/keys. sanitizeSettings
// migrates any of the three legacy shapes, preserves unknown
// siblings, never wipes. Same SAVE_KEY as Drive25/28.
export type SaveSettings = Settings;
export const DEFAULT_SETTINGS: SaveSettings = defaultSettings();
export function sanitizeSettings(raw: any, osReducedMotion = false): SaveSettings {
  return normalizeSettings(raw, osReducedMotion);
}
/** Best par-beat seconds per mission kind ('npc'|'door'|future). */
export function sanitizeBestTimes(raw: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object')
    for (const [k, v] of Object.entries(raw))
      // Drive49 w10: typeof guard — global isFinite coerces, so
      // '12'/true/[30] passed verbatim and crashed diary t.toFixed.
      if (/^[a-z][a-z0-9-]{0,23}$/.test(k) && typeof v === 'number'
          && Number.isFinite(v) && v > 0 && v <= 3600)
        out[k] = v as number;
  return out;
}

export interface SavePayload {
  version: 2;
  bestTimes: Record<string, number>;
  settings: SaveSettings;
  x: number; z: number; heading: number; id: VehicleId;
  shor: number; rupees: number; missionIdx: number;
  carrying: boolean; onFoot: boolean;
  footOffset?: number; // Drive62 lane12: on-foot height (roof) with XZ; absent in legacy saves = ground
  izzat: number; deliveries: number; streak: number;
  missionT: number; parcelDist: number;
  missionKind: 'npc' | 'door'; doorIdx: number; missionSeq: number;
  parcelKind: '' | 'fragile' | 'heavy';
  talked: number[];
  openingBeat?: string; // Drive28 B55 resume
  pedalLearned?: boolean; // Drive32 w86 tap-W rhythm demonstrated
  parked: { id: VehicleId; x: number; z: number; heading: number; seeded?: boolean }[]; // Drive59 w03 seeded fleet survives reload
  abandoned?: { id: VehicleId; x: number; z: number } | null; // Drive28 B26
}

// Drive32 w23: a save written by a NEWER build (version > 2) must
// neither be half-read by this build nor clobbered by its 2s
// autosave — downgrading the page used to erase future progress.
// loadSave latches this; writeSave refuses until clearSave (the
// player's explicit reset) releases it.
let futureSaveBlocked = false;
export const isFutureSaveBlocked = () => futureSaveBlocked;

// Drive126 SAVE-IDS: one validity/sanitize pass for BOTH keys.
// Pose gate keeps the pre-existing global-isFinite semantics on
// purpose: JSON.stringify writes a NaN/Infinity coordinate as null,
// isFinite(null) is true, and main.ts clampWorld coerces null to 0,
// so a pose-corrupt save still rescues its progression at the
// origin. A typeof-number tightening here would reintroduce a
// progression wipe for exactly that save (contrast sanitizeBestTimes
// above, whose values reach toFixed verbatim; x/z reach Math.min/max
// in clampWorld, which coerces safely).
// Unknown id (future gaadi this build predates, hand edit) no longer
// voids the whole save either: progression is the valuable part, so
// the save loads in the default pickup at its saved pose, and the
// newer current save still beats an older drive23 fallback. Only a
// missing/corrupt pose (or unparseable JSON, handled by read) falls
// through to the fallback/null as before.
// parked/abandoned get the same id+pose filter main.ts already
// applied on restore (parked IDS2, abandoned match-by-id), done here
// so junk entries cannot eat main.ts slice(0, PARKED_MAX) slots and
// the contract holds whatever main.ts does next. parked missing or
// not an array (drive23-era save) becomes []: main.ts gates its
// whole parked + on-foot restore on Array.isArray(parked), so a
// legacy on-foot save previously never detached the seated hero.
function sanitizeLoadedSave(s: any): any {
  if (!s || typeof s !== 'object' || !isFinite(s.x) || !isFinite(s.z))
    return null;
  if (!isVehicleId(s.id)) s.id = 'pickup';
  s.parked = Array.isArray(s.parked)
    ? s.parked.filter((p: any) => p && isVehicleId(p.id)
        && isFinite(p.x) && isFinite(p.z))
    : [];
  const ab = s.abandoned;
  if (!ab || !isVehicleId(ab.id) || !isFinite(ab.x) || !isFinite(ab.z))
    s.abandoned = null;
  return s;
}

// Purge legacy keys, then return the first valid save (untrusted JSON:
// main.ts clamps every field it restores), or null. Never throws —
// corrupt/blocked storage must not brick boot; defaults stand.
// Drive32 w23: purge is per-key best-effort — one throwing removeItem
// (blocked/sandboxed storage) used to abort the whole read and hide
// a perfectly good current save behind it.
export function loadSave(): any {
  futureSaveBlocked = false; // Drive36 w08: latch re-detected per load, not sticky
  for (const k of LEGACY_KEYS) {
    try { localStorage.removeItem(k); } catch { /* keep reading */ }
  }
  const read = (k: string) => { try {
    return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const future = (s: any) => { const v = typeof s?.version === 'string'
    ? Number(s.version) : s?.version; return isFinite(v) && v > 2; };
  // Drive36 w08: scan BOTH keys before loading either. Was: future
  // current latched writes but valid fallback still loaded (doomed
  // session, progress lost), and valid current + future fallback
  // deleted the future save on next writeSave fallback-drop.
  const cur = read(SAVE_KEY), fb = read(FALLBACK_KEY);
  if (future(cur) || future(fb)) { futureSaveBlocked = true; return null; }
  return sanitizeLoadedSave(cur) || sanitizeLoadedSave(fb);
}

// Write the current save and drop the drive23 fallback. The payload is
// a thunk evaluated INSIDE the try: main.ts fields are declared below
// saveNow, and a TDZ throw on early pagehide must stay caught here,
// not escape at the call site. Returns whether the save landed, so
// main.ts can warn once instead of failing silently forever
// (sandboxed iframe / storage disabled / quota). Drive32 w23: on a
// quota throw, drop legacy+fallback (older than what we are saving)
// and retry once before giving up.
export function writeSave(make: () => SavePayload): boolean {
  if (futureSaveBlocked) return false;
  let json: string;
  try { json = JSON.stringify(make()); } catch { return false; }
  try {
    localStorage.setItem(SAVE_KEY, json);
  } catch {
    try {
      for (const k of [...LEGACY_KEYS, FALLBACK_KEY])
        try { localStorage.removeItem(k); } catch { /* best effort */ }
      localStorage.setItem(SAVE_KEY, json);
    } catch { return false; }
  }
  try { localStorage.removeItem(FALLBACK_KEY); } catch { /* landed */ }
  return true;
}

// Drive32 w82 (w63 B5): does a `storage` event from ANOTHER tab mean
// this tab must stop autosaving? A write to SAVE_KEY is a takeover
// (w23), and so is a DELETE of it — newValue === null is another
// tab's reset, which the w23 handler ignored (it required newValue),
// so this tab's 2s autosave resurrected the just-reset save. A null
// key is localStorage.clear() in the other tab: same takeover.
// Legacy/fallback-key events do not suppress: another tab's boot
// purge or writeSave fallback-drop must not freeze a live tab (the
// accompanying SAVE_KEY write, if any, suppresses on its own).
export function saveTakeoverEvent(key: string | null): boolean {
  return key === SAVE_KEY || key === null;
}

// B59 diary reset: drop current + fallback + legacy (legacy purge
// normally ran on load, but a ?fresh/?auto boot never called
// loadSave, so reset left them behind). Releases the future-save
// latch: reset is the player's explicit choice. Never throws.
// Caller must ALSO suppress its pagehide autosave before reloading,
// or the unload handler resurrects the save being reset (w23, main).
export function clearSave(): void {
  futureSaveBlocked = false;
  for (const k of [SAVE_KEY, FALLBACK_KEY, ...LEGACY_KEYS])
    try { localStorage.removeItem(k); } catch { /* never throws */ }
}
