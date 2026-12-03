import { afterEach, expect, test, vi } from 'vitest';
import { formatDate, formatEuro, formatMonth, formatPerGuest, shiftDateFor, shortDate, todayIso } from './format';

test('formats cents as German euro amount', () => {
  expect(formatEuro(18650)).toBe('186,50 €');
});

test('formats ISO date with German weekday without timezone shift', () => {
  expect(formatDate('2026-11-28')).toBe('Sa, 28.11.2026');
});

test.each([
  [[2026, 12, 1, 6, 0], '2026-11-30'],
  [[2026, 12, 1, 12, 0], '2026-12-01'],
  [[2026, 12, 1, 23, 30], '2026-12-01'],
  [[2027, 1, 1, 3, 0], '2026-12-31'],
  [[2028, 3, 1, 5, 0], '2028-02-29'],
])('shiftDateFor %j -> %s (before noon counts as the previous day)', ([y, m, d, h, min], expected) => {
  expect(shiftDateFor(new Date(y, m - 1, d, h, min))).toBe(expected);
});

test('formats a month in German', () => {
  expect(formatMonth('2026-12')).toBe('Dezember 2026');
  expect(formatMonth('2027-03')).toBe('März 2027');
});

test('formats a short date', () => {
  expect(shortDate('2026-12-01')).toBe('01.12.2026');
});

afterEach(() => vi.useRealTimers());

test('todayIso is the local calendar date, also shortly after midnight', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 12));
  expect(todayIso()).toBe('2026-12-02');
  vi.setSystemTime(new Date(2026, 0, 5, 0, 30));
  expect(todayIso()).toBe('2026-01-05');
});

test('formats a per-guest value', () => {
  expect(formatPerGuest(3850).replace(/\s/g, ' ')).toBe('38,50 € p. P.');
});

test('a per-guest value has no breakable spaces', () => {
  expect(formatPerGuest(3850)).not.toMatch(/ /);
});
