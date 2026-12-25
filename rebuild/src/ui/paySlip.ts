// Pickup pay contract, drawn from the quote quotePay() just stashed.
// Rupees are the settle() amounts; seconds are rounded the same way
// the pickup toast rounds them, so the slip cannot disagree.

import { activePayQuote } from '../sim/missions.ts';

function esc(s: string): string {
  return s.replace(/[&<>"]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;');
}

export function payContractHtml(mode: 'slip' | 'diary', name = ''): string {
  const q = activePayQuote();
  if (!q) return '';
  const goldS = Math.round(q.goldS);
  const parS = Math.round(q.parS);
  const who = name ? ` — ${esc(name)}` : '';
  const body =
    `Gold ${goldS}s · ₹${q.gold}<br>Par ${parS}s · ₹${q.par}<br>Late (after ${parS}s) · ₹${q.late}`;
  if (mode === 'diary') {
    return `<section class="pay-slip"><h3>Dakghar slip${who}</h3><p>${body}</p></section>`;
  }
  return `<div class="pay-slip" style="position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:6;pointer-events:none;background:#f4e7c8;color:#3a2a14;border:1px solid #8a6a3a;padding:8px 12px;font:13px/1.35 system-ui,sans-serif;text-align:center;min-width:200px">` +
    `<div style="font-weight:700">Dakghar slip${who}</div>${body}</div>`;
}
