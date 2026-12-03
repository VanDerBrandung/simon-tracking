import { parseTime } from './time';
import { shiftDateFor } from './format';
import { shiftMinutes, sumShifts } from './pay';
import type { AppData, Shift } from './types';

export const DEFAULT_RATE_CENTS = 2500;
export const DEFAULT_TIMES = { start: '22:00', end: '06:00' };

export type ShiftDraft = Pick<Shift, 'date' | 'start' | 'end' | 'rateCents' | 'perGuestCents'>;

const newId = () => crypto.randomUUID();

/** The per-guest value in cents, or null when none was entered (also for shifts stored before the field existed). */
export function perGuestOf(s: ShiftDraft): number | null {
  return s.perGuestCents ?? null;
}

/** The editable fields of a stored shift. */
export function draftOf(s: ShiftDraft): ShiftDraft {
  return { date: s.date, start: s.start, end: s.end, rateCents: s.rateCents, perGuestCents: perGuestOf(s) };
}

export function emptyData(): AppData {
  return { version: 1, settings: { hourlyRateCents: DEFAULT_RATE_CENTS, updatedAt: null }, shifts: [] };
}

/** Values for a new shift: times of the most recently created shift, rate from settings. */
export function newDraft(d: AppData, now: Date): ShiftDraft {
  let last: Shift | undefined;
  for (const s of d.shifts) if (!last || s.createdAt >= last.createdAt) last = s;
  return {
    date: shiftDateFor(now),
    start: last?.start ?? DEFAULT_TIMES.start,
    end: last?.end ?? DEFAULT_TIMES.end,
    rateCents: d.settings.hourlyRateCents,
  };
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, day));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === day;
}

function isRate(n: number): boolean {
  return Number.isInteger(n) && n >= 0;
}

export function isValidDraft(x: ShiftDraft): boolean {
  return (
    isIsoDate(x.date) &&
    parseTime(x.start) !== null &&
    parseTime(x.end) !== null &&
    shiftMinutes(x) > 0 &&
    isRate(x.rateCents) &&
    (x.perGuestCents == null || isRate(x.perGuestCents))
  );
}

export function addShift(d: AppData, draft: ShiftDraft, now: Date = new Date()): AppData {
  if (!isValidDraft(draft)) return d;
  const stamp = now.toISOString();
  const shift: Shift = {
    id: newId(),
    date: draft.date,
    start: draft.start,
    end: draft.end,
    rateCents: draft.rateCents,
    perGuestCents: perGuestOf(draft),
    createdAt: stamp,
    updatedAt: stamp,
  };
  return { ...d, shifts: [...d.shifts, shift] };
}

export function updateShift(d: AppData, id: string, draft: ShiftDraft, now: Date = new Date()): AppData {
  if (!isValidDraft(draft) || !d.shifts.some((s) => s.id === id)) return d;
  const stamp = now.toISOString();
  return {
    ...d,
    shifts: d.shifts.map((s) =>
      s.id === id
        ? { ...s, ...draftOf(draft), updatedAt: stamp }
        : s,
    ),
  };
}

export function deleteShift(d: AppData, id: string): AppData {
  return { ...d, shifts: d.shifts.filter((s) => s.id !== id) };
}

/** Changes the default rate for new shifts only; existing shifts keep theirs. */
export function setHourlyRate(d: AppData, cents: number, now: Date = new Date()): AppData {
  if (!isRate(cents) || cents === d.settings.hourlyRateCents) return d;
  return { ...d, settings: { hourlyRateCents: cents, updatedAt: now.toISOString() } };
}

/** Newest first: by date, then start time, then creation. */
export function sortedShifts(d: AppData): Shift[] {
  const key = (s: Shift) => `${s.date} ${s.start} ${s.createdAt}`;
  return [...d.shifts].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
}

/** Groups by the month of the start date, months descending. */
export function groupByMonth(d: AppData): { month: string; minutes: number; cents: number; shifts: Shift[] }[] {
  const groups: { month: string; shifts: Shift[] }[] = [];
  for (const s of sortedShifts(d)) {
    const month = s.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.shifts.push(s);
    else groups.push({ month, shifts: [s] });
  }
  return groups.map((g) => ({ ...g, ...sumShifts(g.shifts) }));
}
