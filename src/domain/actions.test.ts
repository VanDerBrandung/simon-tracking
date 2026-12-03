import { describe, expect, test } from 'vitest';
import {
  addShift, deleteShift, emptyData, groupByMonth, isIsoDate, isValidDraft, newDraft,
  setHourlyRate, sortedShifts, updateShift, draftOf, perGuestOf,
} from './actions';
import type { ShiftDraft } from './actions';

const draft: ShiftDraft = { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 };
const t1 = new Date(2026, 11, 2, 9);
const t2 = new Date(2026, 11, 3, 9);

test('emptyData has the default rate and no shifts', () => {
  expect(emptyData()).toEqual({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: [] });
});

describe('newDraft', () => {
  test('first ever shift uses 22:00-06:00 and yesterday before noon', () => {
    expect(newDraft(emptyData(), new Date(2026, 11, 2, 9))).toEqual({
      date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500,
    });
  });
  test('uses today from noon', () => {
    expect(newDraft(emptyData(), new Date(2026, 11, 2, 12)).date).toBe('2026-12-02');
  });
  test('takes times from the shift with the latest createdAt, rate from settings', () => {
    let d = addShift(emptyData(), { ...draft, start: '18:00', end: '23:00' }, t1);
    d = addShift(d, { ...draft, date: '2026-11-01', start: '20:00', end: '02:00' }, t2);
    d = addShift(d, { ...draft, date: '2026-12-20', start: '07:00', end: '09:00' }, t1);
    d = setHourlyRate(d, 3000, t2);
    expect(newDraft(d, new Date(2026, 11, 5, 15))).toEqual({
      date: '2026-12-05', start: '20:00', end: '02:00', rateCents: 3000,
    });
  });
});

describe('isIsoDate', () => {
  test.each([
    ['2026-12-01', true], ['2028-02-29', true], ['2026-02-30', false], ['2026-13-01', false],
    ['', false], ['2026-1-1', false], ['01.12.2026', false],
  ])('%s -> %s', (s, ok) => expect(isIsoDate(s)).toBe(ok));
});

describe('isValidDraft', () => {
  test('accepts a normal draft and a rate of 0', () => {
    expect(isValidDraft(draft)).toBe(true);
    expect(isValidDraft({ ...draft, rateCents: 0 })).toBe(true);
  });
  test.each([
    ['start equals end', { start: '08:00', end: '08:00' }],
    ['empty date', { date: '' }],
    ['impossible date', { date: '2026-02-30' }],
    ['invalid time', { start: '25:00' }],
    ['negative rate', { rateCents: -1 }],
    ['fractional rate', { rateCents: 2500.5 }],
    ['NaN rate', { rateCents: NaN }],
    ['infinite rate', { rateCents: Infinity }],
  ])('rejects %s', (_n, patch) => expect(isValidDraft({ ...draft, ...patch })).toBe(false));
});

describe('addShift', () => {
  test('adds a shift with id and timestamps', () => {
    const d = addShift(emptyData(), draft, t1);
    expect(d.shifts).toHaveLength(1);
    expect(d.shifts[0]).toMatchObject({ ...draft, createdAt: t1.toISOString(), updatedAt: t1.toISOString() });
    expect(d.shifts[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
  test.each([
    { start: '08:00', end: '08:00' }, { date: '' }, { date: '2026-02-30' },
    { rateCents: -5 }, { rateCents: 2500.5 },
  ])('returns the same object for invalid draft %j', (patch) => {
    const d = emptyData();
    expect(addShift(d, { ...draft, ...patch }, t1)).toBe(d);
  });
});

describe('updateShift', () => {
  const base = addShift(emptyData(), draft, t1);
  const id = base.shifts[0].id;
  test('keeps id and createdAt, bumps updatedAt', () => {
    const d = updateShift(base, id, { ...draft, end: '07:00' }, t2);
    expect(d.shifts[0]).toMatchObject({
      id, end: '07:00', createdAt: t1.toISOString(), updatedAt: t2.toISOString(),
    });
  });
  test('returns the same object for an invalid draft', () => {
    expect(updateShift(base, id, { ...draft, start: '06:00', end: '06:00' }, t2)).toBe(base);
    expect(updateShift(base, id, { ...draft, date: '2026-02-30' }, t2)).toBe(base);
    expect(updateShift(base, id, { ...draft, rateCents: -1 }, t2)).toBe(base);
    expect(updateShift(base, id, { ...draft, rateCents: 1.5 }, t2)).toBe(base);
  });
  test('returns the same object for an unknown id', () => {
    expect(updateShift(base, 'nope', draft, t2)).toBe(base);
  });
});

test('deleteShift removes only that shift', () => {
  let d = addShift(emptyData(), draft, t1);
  d = addShift(d, { ...draft, date: '2026-12-02' }, t2);
  expect(deleteShift(d, d.shifts[0].id).shifts).toEqual([d.shifts[1]]);
});

describe('setHourlyRate', () => {
  test('changes settings with updatedAt, existing shifts keep their rate', () => {
    const d = setHourlyRate(addShift(emptyData(), draft, t1), 3000, t2);
    expect(d.settings).toEqual({ hourlyRateCents: 3000, updatedAt: t2.toISOString() });
    expect(d.shifts[0].rateCents).toBe(2500);
  });
  test.each([2500, NaN, -1, 25.5, Infinity])('returns the same object for %s', (v) => {
    const d = emptyData();
    expect(setHourlyRate(d, v, t2)).toBe(d);
  });
});

describe('sortedShifts and groupByMonth', () => {
  let d = emptyData();
  d = addShift(d, { ...draft, date: '2026-11-30' }, t1);
  d = addShift(d, { ...draft, date: '2026-12-01', start: '08:00', end: '09:00' }, t1);
  d = addShift(d, { ...draft, date: '2026-12-01', start: '20:00', end: '21:00' }, t2);
  d = addShift(d, { ...draft, date: '2026-10-15', rateCents: 2000 }, t1);

  test('sortedShifts is newest first and does not mutate', () => {
    const before = d.shifts.map((s) => s.id);
    expect(sortedShifts(d).map((s) => s.date + ' ' + s.start)).toEqual([
      '2026-12-01 20:00', '2026-12-01 08:00', '2026-11-30 22:00', '2026-10-15 22:00',
    ]);
    expect(d.shifts.map((s) => s.id)).toEqual(before);
  });

  test('groupByMonth: months descending, month-end shift stays in its start month', () => {
    const g = groupByMonth(d);
    expect(g.map((x) => x.month)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(g[1].shifts.map((s) => s.date)).toEqual(['2026-11-30']);
    expect(g[1]).toMatchObject({ minutes: 480, cents: 20000 });
    expect(g[2]).toMatchObject({ minutes: 480, cents: 16000 });
  });

  test('group cents equal the sum of its per-shift rounded pay', () => {
    const g = groupByMonth(d)[0];
    expect(g.shifts).toHaveLength(2);
    expect(g.minutes).toBe(120);
    expect(g.cents).toBe(2 * 2500);
  });
});

describe('per-guest value', () => {
  test('a new draft has no per-guest value, also after a shift with one', () => {
    const d = addShift(emptyData(), { ...draft, perGuestCents: 4200 }, t1);
    expect(perGuestOf(newDraft(d, t2))).toBeNull();
  });
  test('addShift stores the value, null when the draft has none', () => {
    const d = addShift(addShift(emptyData(), { ...draft, perGuestCents: 3850 }, t1), draft, t2);
    expect(d.shifts.map((s) => s.perGuestCents)).toEqual([3850, null]);
  });
  test('updateShift sets and clears the value', () => {
    let d = addShift(emptyData(), draft, t1);
    const id = d.shifts[0].id;
    d = updateShift(d, id, { ...draft, perGuestCents: 3850 }, t2);
    expect(d.shifts[0].perGuestCents).toBe(3850);
    d = updateShift(d, id, { ...draftOf(d.shifts[0]), perGuestCents: null }, t2);
    expect(d.shifts[0].perGuestCents).toBeNull();
  });
  test.each([
    [null, true], [undefined, true], [0, true], [3850, true], [-1, false], [38.5, false], [Number.NaN, false],
  ])('isValidDraft with perGuestCents %s -> %s', (v, ok) => {
    expect(isValidDraft({ ...draft, perGuestCents: v as number | null })).toBe(ok);
  });
  test('draftOf keeps the shift fields and treats a missing value as null', () => {
    const d = addShift(emptyData(), draft, t1);
    const { perGuestCents: _drop, ...legacy } = d.shifts[0];
    expect(draftOf(legacy)).toEqual({ ...draft, perGuestCents: null });
    expect(perGuestOf(legacy)).toBeNull();
  });
});
