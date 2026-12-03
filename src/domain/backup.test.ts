import { describe, expect, test } from 'vitest';
import {
  backupDue, backupFileName, createBackup, daysSince, mergeBackup, parseBackup,
} from './backup';
import { addShift, emptyData, setHourlyRate } from './actions';
import type { AppData, Shift } from './types';

const T0 = new Date('2026-12-01T10:00:00.000Z');
const draft = { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 };

function sample(): AppData {
  let d = addShift(emptyData(), draft, T0);
  d = addShift(d, { ...draft, date: '2026-12-02', rateCents: 2750 }, new Date('2026-12-02T10:00:00.000Z'));
  return setHourlyRate(d, 3000, new Date('2026-12-02T11:00:00.000Z'));
}

function shift(over: Partial<Shift> = {}): Shift {
  return {
    id: 'a', date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500,
    createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', ...over,
  };
}

function envelope(data: unknown, over: Record<string, unknown> = {}): string {
  return JSON.stringify({ app: 'stundenbuch', kind: 'backup', version: 1, exportedAt: T0.toISOString(), data, ...over });
}

const withShifts = (shifts: unknown[], settings: unknown = { hourlyRateCents: 2500, updatedAt: null }) =>
  envelope({ version: 1, settings, shifts });

test('file name uses the local date', () => {
  expect(backupFileName(new Date(2026, 11, 2))).toBe('stundenbuch-backup-2026-12-02.json');
});

describe('createBackup / parseBackup', () => {
  test('envelope shape', () => {
    const d = sample();
    const env = JSON.parse(createBackup(d, T0));
    expect(env).toEqual({ app: 'stundenbuch', kind: 'backup', version: 1, exportedAt: T0.toISOString(), data: d });
  });

  test('round trip returns the same data', () => {
    const d = sample();
    expect(parseBackup(createBackup(d, T0))).toEqual({ ok: true, data: d });
  });

  test('empty data round trips', () => {
    expect(parseBackup(createBackup(emptyData(), T0))).toEqual({ ok: true, data: emptyData() });
  });

  test('extra properties in the file are not taken over', () => {
    const d = sample();
    const text = envelope({
      ...d,
      evil: 1,
      settings: { ...d.settings, x: 1 },
      shifts: d.shifts.map((s) => ({ ...s, note: 'x' })),
    });
    expect(parseBackup(text)).toEqual({ ok: true, data: d });
  });

  test('a Schichtbuch backup is rejected', () => {
    const text = JSON.stringify({ app: 'schichtbuch', kind: 'backup', version: 2, exportedAt: T0.toISOString(), data: {} });
    const r = parseBackup(text);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/kein Stundenbuch-Backup/);
  });

  test('CSV and other non-backups are rejected', () => {
    for (const text of ['Datum;Beginn', '', '[]', 'null', '42', '{}', envelope({}, { kind: 'export' })]) {
      const r = parseBackup(text);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(/kein Stundenbuch-Backup/);
    }
  });

  test('another version is rejected with its own message', () => {
    const r = parseBackup(envelope(sample(), { version: 2 }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/anderen App-Version/);
  });

  test('data with a wrong version or shape is incomplete', () => {
    const s = sample().settings;
    const bad = [
      null, [], 'x',
      { version: 2, settings: s, shifts: [] },
      { version: 1, shifts: [] },
      { version: 1, settings: s },
      { version: 1, settings: s, shifts: {} },
    ];
    for (const data of bad) {
      const r = parseBackup(envelope(data));
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(/unvollständig/);
    }
  });

  test.each([
    ['impossible date', { date: '2026-02-30' }],
    ['malformed date', { date: '2026-2-3' }],
    ['hour 25', { start: '25:00' }],
    ['end hour 25', { end: '25:00' }],
    ['start equals end', { start: '22:00', end: '22:00' }],
    ['negative rate', { rateCents: -1 }],
    ['fractional rate', { rateCents: 25.5 }],
    ['rate as string', { rateCents: '2500' }],
    ['rate null', { rateCents: null }],
    ['createdAt garbage', { createdAt: 'x' }],
    ['updatedAt garbage', { updatedAt: 'x' }],
    ['updatedAt without millis', { updatedAt: '2026-12-01T10:00:00Z' }],
    ['updatedAt impossible', { updatedAt: '2026-13-01T10:00:00.000Z' }],
    ['empty id', { id: '' }],
    ['numeric id', { id: 5 }],
    ['missing start', { start: undefined }],
    ['per-guest value as string', { perGuestCents: '3850' }],
    ['negative per-guest value', { perGuestCents: -1 }],
    ['fractional per-guest value', { perGuestCents: 38.5 }],
  ])('rejects a shift with %s', (_name, over) => {
    const r = parseBackup(withShifts([shift(over as unknown as Partial<Shift>)]));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/beschädigte Einträge/);
  });

  test('a non-object shift is rejected', () => {
    for (const bad of [null, 'x', 5, []]) {
      const r = parseBackup(withShifts([shift(), bad]));
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(/beschädigte Einträge/);
    }
  });

  test.each([
    ['negative rate', { hourlyRateCents: -1, updatedAt: null }],
    ['fractional rate', { hourlyRateCents: 25.5, updatedAt: null }],
    ['string rate', { hourlyRateCents: '2500', updatedAt: null }],
    ['garbage updatedAt', { hourlyRateCents: 2500, updatedAt: 'x' }],
    ['numeric updatedAt', { hourlyRateCents: 2500, updatedAt: 5 }],
    ['missing updatedAt', { hourlyRateCents: 2500 }],
    ['settings not an object', 'x'],
    ['settings null', null],
  ])('rejects settings with %s', (_name, settings) => {
    const r = parseBackup(withShifts([], settings));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/beschädigte Einträge/);
  });

  test('per-guest values: missing, null and cents are accepted as they are', () => {
    const r = parseBackup(withShifts([shift(), shift({ id: 'b', perGuestCents: null }), shift({ id: 'c', perGuestCents: 3850 })]));
    expect(r.ok && r.data.shifts.map((s) => s.perGuestCents)).toEqual([undefined, null, 3850]);
  });

  test('a backup with per-guest values round-trips', () => {
    const d = addShift(sample(), { ...draft, date: '2026-12-03', perGuestCents: 3850 }, T0);
    const r = parseBackup(createBackup(d, T0));
    expect(r.ok && r.data).toEqual(d);
  });

  test('one bad shift rejects the whole file', () => {
    const r = parseBackup(withShifts([shift(), shift({ id: 'b', date: '2026-02-30' })]));
    expect(r.ok).toBe(false);
  });
});

describe('mergeBackup', () => {
  const local = (shifts: Shift[], settings = { hourlyRateCents: 2500, updatedAt: null as string | null }): AppData => ({
    version: 1, settings, shifts,
  });

  test('a new id is added', () => {
    const { data, summary } = mergeBackup(local([shift()]), local([shift({ id: 'b' })]));
    expect(data.shifts.map((s) => s.id)).toEqual(['a', 'b']);
    expect(summary.shifts).toEqual({ added: 1, updated: 0, unchanged: 0 });
  });

  test('the same id with a later updatedAt wins', () => {
    const later = shift({ start: '20:00', updatedAt: '2026-12-02T10:00:00.000Z' });
    const { data, summary } = mergeBackup(local([shift()]), local([later]));
    expect(data.shifts).toEqual([later]);
    expect(summary.shifts).toEqual({ added: 0, updated: 1, unchanged: 0 });
  });

  test('an earlier or equal updatedAt keeps the local shift', () => {
    const mine = shift({ updatedAt: '2026-12-02T10:00:00.000Z' });
    const earlier = shift({ start: '20:00', updatedAt: '2026-12-01T10:00:00.000Z' });
    const equal = shift({ start: '21:00', updatedAt: '2026-12-02T10:00:00.000Z' });
    for (const other of [earlier, equal]) {
      const { data, summary } = mergeBackup(local([mine]), local([other]));
      expect(data.shifts).toEqual([mine]);
      expect(summary.shifts).toEqual({ added: 0, updated: 0, unchanged: 1 });
    }
  });

  test('a duplicate id inside the file is added once', () => {
    const { data, summary } = mergeBackup(local([]), local([shift({ id: 'b' }), shift({ id: 'b', start: '20:00' })]));
    expect(data.shifts).toHaveLength(1);
    expect(summary.shifts.added).toBe(1);
  });

  test('merging twice changes nothing the second time', () => {
    const incoming = local([shift({ id: 'b' }), shift({ id: 'c' })], { hourlyRateCents: 3000, updatedAt: '2026-12-01T10:00:00.000Z' });
    const first = mergeBackup(local([shift()]), incoming);
    const second = mergeBackup(first.data, incoming);
    expect(second.summary).toEqual({ shifts: { added: 0, updated: 0, unchanged: 2 }, rate: null });
    expect(second.data).toEqual(first.data);
  });

  test('does not mutate its inputs', () => {
    const l = local([shift()]);
    const i = local([shift({ id: 'b' })], { hourlyRateCents: 3000, updatedAt: '2026-12-01T10:00:00.000Z' });
    const lCopy = structuredClone(l);
    const iCopy = structuredClone(i);
    mergeBackup(l, i);
    expect(l).toEqual(lCopy);
    expect(i).toEqual(iCopy);
  });

  test('a never-changed local rate loses to a dated incoming rate', () => {
    const incoming = local([], { hourlyRateCents: 3000, updatedAt: '2026-12-01T10:00:00.000Z' });
    const { data, summary } = mergeBackup(local([]), incoming);
    expect(data.settings).toEqual(incoming.settings);
    expect(summary.rate).toEqual({ from: 2500, to: 3000 });
  });

  test('an incoming null rate never wins', () => {
    const mine = local([], { hourlyRateCents: 2800, updatedAt: '2026-11-01T10:00:00.000Z' });
    const { data, summary } = mergeBackup(mine, local([], { hourlyRateCents: 3000, updatedAt: null }));
    expect(data.settings).toEqual(mine.settings);
    expect(summary.rate).toBeNull();
  });

  test('an older incoming rate never wins, an equal timestamp keeps local', () => {
    const mine = local([], { hourlyRateCents: 2800, updatedAt: '2026-12-01T10:00:00.000Z' });
    for (const at of ['2026-11-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z']) {
      const { data, summary } = mergeBackup(mine, local([], { hourlyRateCents: 3000, updatedAt: at }));
      expect(data.settings).toEqual(mine.settings);
      expect(summary.rate).toBeNull();
    }
  });

  test('a newer incoming rate wins', () => {
    const mine = local([], { hourlyRateCents: 2800, updatedAt: '2026-11-01T10:00:00.000Z' });
    const incoming = local([], { hourlyRateCents: 3000, updatedAt: '2026-12-01T10:00:00.000Z' });
    const { data, summary } = mergeBackup(mine, incoming);
    expect(data.settings).toEqual(incoming.settings);
    expect(summary.rate).toEqual({ from: 2800, to: 3000 });
  });

  test('a newer incoming timestamp with the same rate reports no change but takes the timestamp', () => {
    const mine = local([], { hourlyRateCents: 3000, updatedAt: '2026-11-01T10:00:00.000Z' });
    const incoming = local([], { hourlyRateCents: 3000, updatedAt: '2026-12-01T10:00:00.000Z' });
    const { data, summary } = mergeBackup(mine, incoming);
    expect(summary.rate).toBeNull();
    expect(data.settings.updatedAt).toBe('2026-12-01T10:00:00.000Z');
  });
});

describe('reminder rule', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');

  test('daysSince counts whole days', () => {
    expect(daysSince('2026-12-01T12:00:00.000Z', now)).toBe(14);
    expect(daysSince('2026-12-01T12:00:01.000Z', now)).toBe(13);
  });

  test('no shifts, no reminder', () => {
    expect(backupDue(null, now, false)).toBe(false);
    expect(backupDue('2020-01-01T00:00:00.000Z', now, false)).toBe(false);
  });

  test('due when there never was a backup', () => {
    expect(backupDue(null, now, true)).toBe(true);
  });

  test('not due at 13 days, due at 14', () => {
    expect(backupDue('2026-12-01T13:00:00.000Z', now, true)).toBe(false);
    expect(backupDue('2026-12-01T12:00:00.000Z', now, true)).toBe(true);
  });

  test('an unreadable stored timestamp counts as no backup', () => {
    expect(backupDue('garbage', now, true)).toBe(true);
  });
});

describe('mergeBackup with per-guest values', () => {
  const local = (shifts: Shift[]): AppData => ({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts });
  test('a newer incoming shift sets the value', () => {
    const { data } = mergeBackup(local([shift()]), local([shift({ perGuestCents: 3850, updatedAt: '2026-12-02T10:00:00.000Z' })]));
    expect(data.shifts[0].perGuestCents).toBe(3850);
  });
  test('a newer incoming shift clears the value', () => {
    const { data } = mergeBackup(local([shift({ perGuestCents: 3850 })]), local([shift({ perGuestCents: null, updatedAt: '2026-12-02T10:00:00.000Z' })]));
    expect(data.shifts[0].perGuestCents).toBeNull();
  });
  test('an older incoming shift does not overwrite the local value', () => {
    const { data } = mergeBackup(local([shift({ perGuestCents: 3850, updatedAt: '2026-12-02T10:00:00.000Z' })]), local([shift({ perGuestCents: 1000 })]));
    expect(data.shifts[0].perGuestCents).toBe(3850);
  });
});
