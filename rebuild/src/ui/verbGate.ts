// Verb pile (1-9, X mukka, Q, drift teach, R tow) stays behind the
// diary or the third delivery. U controls and J diary stay visible.
// main.ts already draws the hint; this filters it so the pile is
// not on screen from frame 1.

let diaryOpened = false;
let deliveries = 0;

export function noteDeliveries(n: number): void {
  if (Number.isFinite(n) && n > deliveries) deliveries = n;
}

export function noteDiaryOpened(): void {
  diaryOpened = true;
}

export function verbsRevealed(): boolean {
  return diaryOpened || deliveries >= 3;
}

const VERB_CLAUSE = /^(?:Q shove|X mukka|1-9 gaadi(?: badlo)?|🚗 gaadi(?: badlo)?|R rassi \(tractor\)|🪢 rassi \(tractor\))$/;

export function presentHint(hint: string): string {
  const rewritten = hint.replaceAll(
    'dabaye rakha = dheere',
    'dabaye rakha = cruise (par), taal = gold');
  if (!rewritten || verbsRevealed()) return rewritten;
  return rewritten.split(' · ').filter(c => {
    const s = c.trim();
    return !VERB_CLAUSE.test(s) && !/drift/i.test(s);
  }).join(' · ');
}

export const DIARY_VERBS =
  '1-9 gaadi badlo · X mukka · Q shove · drift (handbrake + ulta steer) · R rassi (tractor). U controls aur J diary hamesha.';
