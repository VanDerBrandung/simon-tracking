import { describe, expect, test } from 'vitest';
import { analyze, periodRange } from './analytics';
import type { AppData, Shift } from './types';

let n = 0;
function shift(date: string, start = '22:00', end = '06:00', rateCents = 2500): Shift {
  n += 1;
  return { id: `s${n}`, date, start, end, rateCents, createdAt: '', updatedAt: '' };
}
const data = (shifts: Shift[]): AppData => ({
  version: 1,
  settings: { hourlyRateCents: 2500, updatedAt: null },
  shifts,
});

describe('periodRange', () => {
  test('last month crosses the year boundary', () => {
    expect(periodRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });
  test('this month handles leap years', () => {
    expect(periodRange('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
  test('this year', () => {
    expect(periodRange('thisYear', '2026-12-02')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });
  test('a reversed custom range is swapped', () => {
    expect(
      periodRange('custom', '2026-12-02', { from: '2026-12-31', to: '2026-12-01' }),
    ).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('analyze buckets', () => {
  test('December 2026 uses day granularity with 31 buckets', () => {
    const a = analyze(data([shift('2026-12-02')]), '2026-12-01', '2026-12-31');
    expect(a.granularity).toBe('day');
    expect(a.buckets).toHaveLength(31);
    expect(a.buckets[0]).toEqual({ key: '2026-12-01', label: '01.12.', shifts: 0, minutes: 0, cents: 0, perGuestSum: 0, perGuestCount: 0, perGuest: null });
    expect(a.buckets[1].shifts).toBe(1);
    expect(a.buckets[2]).toMatchObject({ shifts: 0, minutes: 0, cents: 0 });
  });

  test('32 days switch to month granularity', () => {
    const a = analyze(data([]), '2026-12-01', '2027-01-01');
    expect(a.granularity).toBe('month');
    expect(a.buckets.map((b) => b.key)).toEqual(['2026-12', '2027-01']);
  });

  test('31 days stay at day granularity', () => {
    expect(analyze(data([]), '2026-12-01', '2026-12-31').granularity).toBe('day');
  });

  test('the year 2026 has 12 month buckets labelled Jan 26 to Dez 26', () => {
    const a = analyze(data([]), '2026-01-01', '2026-12-31');
    expect(a.granularity).toBe('month');
    expect(a.buckets).toHaveLength(12);
    expect(a.buckets[0].label).toBe('Jan 26');
    expect(a.buckets[2].label).toBe('Mär 26');
    expect(a.buckets[11].label).toBe('Dez 26');
  });

  test('ranges over 24 months are clipped to the first and last shift month', () => {
    const a = analyze(data([shift('2026-11-10'), shift('2026-12-05')]), '0001-01-01', '2026-12-31');
    expect(a.buckets.map((b) => b.key)).toEqual(['2026-11', '2026-12']);
    expect(a.buckets.map((b) => b.shifts)).toEqual([1, 1]);
  });

  test('ranges over 24 months without shifts have no buckets', () => {
    expect(analyze(data([]), '0001-01-01', '2026-12-31').buckets).toHaveLength(0);
  });

  test('exactly 24 months are not clipped', () => {
    const a = analyze(data([shift('2026-06-01')]), '2025-01-01', '2026-12-31');
    expect(a.buckets).toHaveLength(24);
  });
});

describe('analyze totals', () => {
  test('both range ends are inclusive, outside shifts are ignored', () => {
    const a = analyze(
      data([shift('2026-11-30'), shift('2026-12-01'), shift('2026-12-31'), shift('2027-01-01')]),
      '2026-12-01',
      '2026-12-31',
    );
    expect(a.shifts.map((s) => s.date)).toEqual(['2026-12-01', '2026-12-31']);
  });

  test('shifts are sorted by date, then start', () => {
    const a = analyze(
      data([shift('2026-12-02', '22:00'), shift('2026-12-01', '23:00'), shift('2026-12-01', '08:00', '12:00')]),
      '2026-12-01',
      '2026-12-31',
    );
    expect(a.shifts.map((s) => `${s.date} ${s.start}`)).toEqual([
      '2026-12-01 08:00',
      '2026-12-01 23:00',
      '2026-12-02 22:00',
    ]);
  });

  test('weekdays: 7 entries Mo to So, a Tuesday shift ending Wednesday counts for Di', () => {
    const a = analyze(data([shift('2026-12-01')]), '2026-12-01', '2026-12-31');
    expect(a.weekdays.map((w) => w.label)).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(a.weekdays[1]).toMatchObject({ shifts: 1, minutes: 480, cents: 20000 });
    expect(a.weekdays[2].shifts).toBe(0);
  });

  test('weekday is correct for the oldest dates too', () => {
    // 0001-01-01 was a Monday in the proleptic Gregorian calendar
    const a = analyze(data([shift('0001-01-01')]), '0001-01-01', '0001-01-31');
    expect(a.weekdays[0].shifts).toBe(1);
    expect(a.buckets[0].key).toBe('0001-01-01');
  });

  test('bucket and weekday cents each add up to the total', () => {
    const shifts = [
      shift('2026-12-01', '22:00', '06:07', 2333),
      shift('2026-12-05', '10:00', '10:31', 1777),
      shift('2026-12-31', '20:00', '23:59', 2500),
    ];
    for (const [from, to] of [['2026-12-01', '2026-12-31'], ['2026-01-01', '2026-12-31']]) {
      const a = analyze(data(shifts), from, to);
      expect(a.cents).toBeGreaterThan(0);
      expect(a.buckets.reduce((s, b) => s + b.cents, 0)).toBe(a.cents);
      expect(a.weekdays.reduce((s, b) => s + b.cents, 0)).toBe(a.cents);
      expect(a.buckets.reduce((s, b) => s + b.minutes, 0)).toBe(a.minutes);
    }
  });

  test('avgMinutes is rounded, 0 without shifts', () => {
    const a = analyze(data([shift('2026-12-01', '10:00', '11:00'), shift('2026-12-02', '10:00', '11:01')]), '2026-12-01', '2026-12-31');
    expect(a.minutes).toBe(121);
    expect(a.avgMinutes).toBe(Math.round(121 / 2));
    expect(analyze(data([]), '2026-12-01', '2026-12-31').avgMinutes).toBe(0);
  });
});

describe('per-guest averages', () => {
  const pg = (date: string, perGuestCents: number | null | undefined) => ({ ...shift(date), perGuestCents });

  test('the period mean ignores shifts without a value', () => {
    const a = analyze(data([pg('2026-12-01', 3000), pg('2026-12-02', 4000), pg('2026-12-03', null), shift('2026-12-04')]), '2026-12-01', '2026-12-31');
    expect(a.perGuest).toBe(3500);
    expect(a.perGuestCount).toBe(2);
  });
  test('the mean is rounded to the cent', () => {
    expect(analyze(data([pg('2026-12-01', 3333), pg('2026-12-02', 3334)]), '2026-12-01', '2026-12-31').perGuest).toBe(3334);
  });
  test('no values give null, not 0', () => {
    const a = analyze(data([shift('2026-12-01'), pg('2026-12-02', null)]), '2026-12-01', '2026-12-31');
    expect(a.perGuest).toBeNull();
    expect(a.perGuestCount).toBe(0);
  });
  test('day buckets average the shifts of that day; days without values are null', () => {
    const a = analyze(data([pg('2026-12-01', 3000), pg('2026-12-01', 4001), shift('2026-12-02')]), '2026-12-01', '2026-12-31');
    expect(a.buckets[0].perGuest).toBe(3501);
    expect(a.buckets[1].perGuest).toBeNull();
    expect(a.buckets[2].perGuest).toBeNull();
  });
  test('month buckets average shifts, not days', () => {
    const a = analyze(data([pg('2026-11-01', 3000), pg('2026-11-01', 3000), pg('2026-11-02', 6000)]), '2026-01-01', '2026-12-31');
    const nov = a.buckets.find((b) => b.key === '2026-11')!;
    expect(nov.perGuest).toBe(4000);
    expect(nov.perGuestCount).toBe(3);
    expect(a.buckets.find((b) => b.key === '2026-10')!.perGuest).toBeNull();
  });
});
