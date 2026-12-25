// Drive28 B59 (L9 B5): Dak Diary — diegetic ledger panel.
// Key J / tap the minimap toggles. Shows deliveries, rupees, rank,
// people met (talked>0), best par-beat per mission kind, unlocks,
// north-up map toggle, and new-game/reset behind a two-step confirm
// (no window.confirm — it breaks pointer lock / touch flow).
// Pure data in, DOM out; main.ts supplies a snapshot + callbacks and
// owns pausing input while open (diaryOpen flag in the key handler).
import { noteDiaryOpened, DIARY_VERBS } from './verbGate.ts';
import { payContractHtml } from './paySlip.ts';
export interface DiaryPerson { name: string; role: string; talked: number }
export interface DiaryData {
  deliveries: number; rupees: number; izzat: number; shor: number;
  rank: string; streak: number;
  people: DiaryPerson[];
  bestTimes: Record<string, number>; // mission kind -> best seconds
  northUp: boolean;
}
export interface DiaryCallbacks {
  onToggleNorthUp: (northUp: boolean) => void;
  onReset: () => void; // confirmed new game; main clears save+reloads
  onClose: () => void;
}

const esc = (s: string) => s.replace(/[&<>"]/g,
  ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

export function unlockLines(izzat: number, deliveries: number): string[] {
  const row = (open: boolean, label: string) =>
    `${open ? 'Khula' : 'Band'} — ${label}`;
  return [
    row(izzat >= 25 || deliveries >= 4, 'Darwaza parcel (Izzat 25)'),
    row(izzat >= 50, 'Nazuk / bhari parcel (Izzat 50)'),
    row(deliveries >= 3, 'Rank: Naya Daakiya (3 deliveries)'),
    row(deliveries >= 10, 'Rank: Pakka Daakiya (10 deliveries)'),
    row(deliveries >= 25, 'Rank: Daakiya Sardar (25 deliveries)'),
  ];
}

export function diaryHtml(d: DiaryData, confirmReset: boolean): string {
  const met = d.people.filter(p => p.talked > 0);
  const people = met.length
    ? met.map(p => `<li>${esc(p.name)} <small>${esc(p.role)} · ${p.talked} baar baat</small></li>`).join('')
    : '<li><small>Abhi kisi se baat nahi hui</small></li>';
  const best = Object.entries(d.bestTimes)
    .filter(([, t]) => isFinite(t) && t > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, t]) => `<li>${esc(k)} <small>best ${t.toFixed(0)}s</small></li>`).join('')
    || '<li><small>Abhi koi delivery nahi</small></li>';
  const unlocks = unlockLines(d.izzat, d.deliveries)
    .map(u => `<li>${esc(u)}</li>`).join('');
  return `<div class="diary-card" role="dialog" aria-modal="true" aria-label="Dak diary">` +
    `<h2>Dak Diary</h2>` +
    `<p class="diary-sum">${d.deliveries} deliveries · ₹${d.rupees}` +
    `${d.rank ? ' · ' + esc(d.rank) : ''} · streak x${d.streak}<br>` +
    `Izzat ${Math.round(d.izzat)} · Shor ${Math.round(d.shor)}` +
    `${d.shor > 45 ? ' (log mana karenge)' : ''}</p>` +
    `<h3>Log jinse mile</h3><ul>${people}</ul>` +
    `<h3>Best time</h3><ul>${best}</ul>` +
    `<h3>Khula / band</h3><ul>${unlocks}</ul>` +
    payContractHtml('diary') +
    `<h3>Controls</h3><p>${DIARY_VERBS}</p>` +
    `<div class="diary-row"><button data-act="north">Map: ${d.northUp ? 'North-up' : 'Heading-up'}</button>` +
    `<button data-act="close">Band karo (J)</button></div>` +
    (confirmReset
      ? `<div class="diary-row diary-danger"><span>Pakka? Saari progress jayegi.</span>` +
        `<button data-act="reset-yes">Haan, naya khel</button>` +
        `<button data-act="reset-no">Nahi</button></div>`
      : `<div class="diary-row"><button data-act="reset">Naya khel / reset</button></div>`) +
    `</div>`;
}

export class Diary {
  private confirmReset = false;
  open = false;
  private lastHtml = ''; // w23 render cache, see render()
  private returnFocus: HTMLElement | null = null;
  private settingsEl: HTMLElement | null = null; // Drive29 w10 panel slot
  /** Host the unified settings panel under the ledger card. The node
   *  is re-appended after each render (innerHTML wipe), so its
   *  listeners/slider state survive diary re-renders. */
  setSettingsPanel(el: HTMLElement): void {
    this.settingsEl = el; if (this.open) this.render();
  }
  private el: HTMLElement; private cb: DiaryCallbacks;
  constructor(el: HTMLElement, cb: DiaryCallbacks) {
    this.el = el; this.cb = cb;
    el.addEventListener('click', e => {
      const act = (e.target as HTMLElement).closest?.('[data-act]')
        ?.getAttribute('data-act');
      if (!act) return;
      if (act === 'close') this.toggle(false);
      else if (act === 'north') this.cb.onToggleNorthUp(!this.last.northUp);
      else if (act === 'reset') { this.confirmReset = true; this.render(); }
      else if (act === 'reset-no') { this.confirmReset = false; this.render(); }
      else if (act === 'reset-yes') { this.confirmReset = false; this.cb.onReset(); }
    });
    // Drive32 w23 focus trap: aria-modal is a promise — Tab used to
    // walk out to the credits summary behind the overlay.
    el.addEventListener('keydown', e => {
      if (!this.open || e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>(
        'button,input,[tabindex]')].filter(n => !n.hasAttribute('disabled'));
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    });
  }
  private last: DiaryData = { deliveries: 0, rupees: 0, izzat: 0, shor: 0,
    rank: '', streak: 0, people: [], bestTimes: {}, northUp: false };
  toggle(open = !this.open): void {
    if (open) noteDiaryOpened();
    if (open === this.open) { if (open) this.render(); return; }
    this.open = open;
    this.confirmReset = false;
    this.el.style.display = open ? 'flex' : 'none';
    if (open) {
      // w23: move focus in (was: focus stayed on body/minimap, SR
      // and keyboard users got no signal the dialog existed) and
      // remember where to return it on close.
      const ae = document.activeElement as HTMLElement | null;
      this.returnFocus = ae && ae !== document.body ? ae : null;
      this.lastHtml = ''; this.render();
      this.el.querySelector<HTMLElement>('[data-act="close"]')?.focus();
    } else {
      this.cb.onClose();
      this.returnFocus?.focus?.(); this.returnFocus = null;
    }
  }
  update(d: DiaryData): void { this.last = d; if (this.open) this.render(); }
  private render(): void {
    // Drive32 w23: main.ts calls update() on every HUD tick while
    // open (~10Hz). Rewriting innerHTML each time destroyed the
    // focused button 10x/s, ate clicks spanning a tick, and reset
    // screen-reader reading position. Skip identical markup; when
    // markup does change, restore focus to the same action.
    const html = diaryHtml(this.last, this.confirmReset);
    if (html === this.lastHtml) {
      if (this.settingsEl && !this.el.contains(this.settingsEl))
        this.el.querySelector('.diary-card')?.append(this.settingsEl);
      return;
    }
    this.lastHtml = html;
    const ae = document.activeElement as HTMLElement | null;
    const act = ae && this.el.contains(ae) ? ae.dataset?.act : undefined;
    this.el.innerHTML = html;
    if (this.settingsEl) this.el.querySelector('.diary-card')?.append(this.settingsEl);
    if (act) this.el.querySelector<HTMLElement>(`[data-act="${act}"]`)?.focus();
  }
}
