const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

export function formatEuro(cents: number): string {
  return euro.format(cents / 100);
}

/** "2026-11-28" → "Sa, 28.11.2026" (computed from the parts, no timezone shift). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}

/** "2026-12-01" → "01.12.2026". */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** Today's local calendar date as "YYYY-MM-DD" (no timezone shift, unlike toISOString). */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "2026-12" → "Dezember 2026". */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Shift date = the day the shift started: before noon local time, the shift began yesterday. */
export function shiftDateFor(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getHours() < 12 ? 1 : 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 3850 → "38,50 € p. P." with non-breaking spaces, so a narrow line never splits the value. */
export function formatPerGuest(cents: number): string {
  return `${formatEuro(cents)} p. P.`;
}

/** Suffix for a shift's detail line: " · 38,50 € p. P.", or "" without a value. */
export function perGuestSuffix(cents: number | null): string {
  return cents === null ? '' : ` · ${formatPerGuest(cents)}`;
}
