import { perGuestOf } from './actions';
import { sumShifts, shiftMinutes, shiftPay } from './pay';
import type { AppData, Shift } from './types';

export type PeriodPreset = 'thisMonth' | 'lastMonth' | 'thisYear' | 'custom';

export type Bucket = {
  key: string;
  label: string;
  shifts: number;
  minutes: number;
  cents: number;
  perGuestSum: number;
  perGuestCount: number;
  /** Mean per-guest value of the shifts with one, in cents; null when none has a value. */
  perGuest: number | null;
};

export type Analysis = {
  from: string;
  to: string;
  shifts: Shift[];
  minutes: number;
  cents: number;
  avgMinutes: number;
  /** Mean per-guest value over the shifts with one; null when none has a value. */
  perGuest: number | null;
  perGuestCount: number;
  granularity: 'day' | 'month';
  buckets: Bucket[];
  weekdays: Bucket[];
};

const MONTH_LABELS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const WEEKDAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MAX_DAY_BUCKET_DAYS = 31;
const MAX_UNCLIPPED_MONTHS = 24;

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

function daysInMonth(y: number, m: number): number {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** Days since 0000-03-01 style epoch (civil calendar), valid for every year incl. 0001. */
function dayNumber(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}

/** 0 = Monday … 6 = Sunday. */
function weekdayIndex(date: string): number {
  const [y, m, d] = parts(date);
  // 1970-01-01 was a Thursday (index 3).
  return (((dayNumber(y, m, d) - dayNumber(1970, 1, 1) + 3) % 7) + 7) % 7;
}

function addMonths(y: number, m: number, delta: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + delta;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

/** Inclusive ISO date range for a preset, computed from the date string parts. */
export function periodRange(
  preset: PeriodPreset,
  today: string,
  custom?: { from: string; to: string },
): { from: string; to: string } {
  const [y, m] = parts(today);
  if (preset === 'custom' && custom) {
    return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
  }
  if (preset === 'thisYear') return { from: iso(y, 1, 1), to: iso(y, 12, 31) };
  const p = preset === 'lastMonth' ? addMonths(y, m, -1) : { y, m };
  return { from: iso(p.y, p.m, 1), to: iso(p.y, p.m, daysInMonth(p.y, p.m)) };
}

function emptyBucket(key: string, label: string): Bucket {
  return { key, label, shifts: 0, minutes: 0, cents: 0, perGuestSum: 0, perGuestCount: 0, perGuest: null };
}

function add(b: Bucket, s: Shift): void {
  b.shifts += 1;
  b.minutes += shiftMinutes(s);
  b.cents += shiftPay(s);
  const pg = perGuestOf(s);
  if (pg !== null) {
    b.perGuestSum += pg;
    b.perGuestCount += 1;
    b.perGuest = Math.round(b.perGuestSum / b.perGuestCount);
  }
}

/** Plain mean of the shift values, rounded to the cent; shifts without a value are ignored. */
function perGuestMean(shifts: Shift[]): { perGuest: number | null; perGuestCount: number } {
  let sum = 0;
  let count = 0;
  for (const s of shifts) {
    const pg = perGuestOf(s);
    if (pg !== null) {
      sum += pg;
      count += 1;
    }
  }
  return { perGuest: count === 0 ? null : Math.round(sum / count), perGuestCount: count };
}

function dayBuckets(from: string, to: string): Bucket[] {
  const out: Bucket[] = [];
  let [y, m, d] = parts(from);
  const end = dayNumber(...parts(to));
  for (let n = dayNumber(y, m, d); n <= end; n++) {
    out.push(emptyBucket(iso(y, m, d), `${pad(d)}.${pad(m)}.`));
    if (d < daysInMonth(y, m)) d += 1;
    else {
      d = 1;
      ({ y, m } = addMonths(y, m, 1));
    }
  }
  return out;
}

function monthBuckets(from: string, to: string, shifts: Shift[]): Bucket[] {
  let [y, m] = parts(from);
  const [ey, em] = parts(to);
  const total = (ey - y) * 12 + (em - m) + 1;
  let first = 0;
  let count = total;
  if (total > MAX_UNCLIPPED_MONTHS) {
    if (shifts.length === 0) return [];
    // shifts are sorted by date, so first/last give the clip range
    const [fy, fm] = parts(shifts[0].date);
    const [ly, lm] = parts(shifts[shifts.length - 1].date);
    first = (fy - y) * 12 + (fm - m);
    count = (ly - fy) * 12 + (lm - fm) + 1;
  }
  const out: Bucket[] = [];
  for (let i = first; i < first + count; i++) {
    const p = addMonths(y, m, i);
    out.push(emptyBucket(`${String(p.y).padStart(4, '0')}-${pad(p.m)}`, `${MONTH_LABELS[p.m - 1]} ${pad(p.y % 100)}`));
  }
  return out;
}

export function analyze(d: AppData, from: string, to: string): Analysis {
  const shifts = d.shifts
    .filter((s) => s.date >= from && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const { minutes, cents } = sumShifts(shifts);

  const days = dayNumber(...parts(to)) - dayNumber(...parts(from)) + 1;
  const granularity = days <= MAX_DAY_BUCKET_DAYS ? 'day' : 'month';
  const buckets = granularity === 'day' ? dayBuckets(from, to) : monthBuckets(from, to, shifts);
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  const weekdays = WEEKDAY_LABELS.map((label) => emptyBucket(label, label));

  for (const s of shifts) {
    const b = byKey.get(granularity === 'day' ? s.date : s.date.slice(0, 7));
    if (b) add(b, s);
    add(weekdays[weekdayIndex(s.date)], s);
  }
  const avgMinutes = shifts.length === 0 ? 0 : Math.round(minutes / shifts.length);
  return { from, to, shifts, minutes, cents, avgMinutes, ...perGuestMean(shifts), granularity, buckets, weekdays };
}
