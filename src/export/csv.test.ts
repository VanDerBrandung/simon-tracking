import { expect, test } from 'vitest';
import { analyze } from '../domain/analytics';
import type { AppData, Shift } from '../domain/types';
import { analysisToCsv, exportFileName } from './csv';

let n = 0;
const shift = (date: string, start: string, end: string, rateCents = 2500): Shift => {
  n += 1;
  return { id: `s${n}`, date, start, end, rateCents, createdAt: '', updatedAt: '' };
};
const analysisOf = (shifts: Shift[], from = '2026-12-01', to = '2026-12-31') =>
  analyze({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts } as AppData, from, to);

const a = analysisOf([shift('2026-12-01', '22:00', '06:00'), shift('2026-12-02', '22:00', '05:30')]);

test('builds the file name from the period', () => {
  expect(exportFileName('2026-12-01', '2026-12-31', 'csv')).toBe('stundenbuch-2026-12-01_2026-12-31.csv');
  expect(exportFileName('2026-12-01', '2026-12-31', 'pdf')).toBe('stundenbuch-2026-12-01_2026-12-31.pdf');
});

test('writes BOM, German header, one row per shift and a sum row with CRLF', () => {
  expect(analysisToCsv(a)).toBe('﻿' + [
    'Datum;Beginn;Ende;Stunden;Stundenlohn (EUR);Gehalt (EUR);Pro Kopf (EUR)',
    '01.12.2026;22:00;06:00;8;25,00;200,00;',
    '02.12.2026;22:00;05:30;7,5;25,00;187,50;',
    'Summe;;;15,5;;387,50;',
  ].join('\r\n'));
});

test('an empty period yields header and a zero sum row', () => {
  expect(analysisToCsv(analysisOf([])).slice(1).split('\r\n')).toEqual([
    'Datum;Beginn;Ende;Stunden;Stundenlohn (EUR);Gehalt (EUR);Pro Kopf (EUR)',
    'Summe;;;0;;0,00;',
  ]);
});

test('uses each shift rate and writes large pay without thousands separators', () => {
  const lines = analysisToCsv(analysisOf([shift('2026-12-03', '00:00', '23:00', 12345)])).slice(1).split('\r\n');
  expect(lines[1]).toBe('03.12.2026;00:00;23:00;23;123,45;2839,35;');
  expect(lines[2]).toBe('Summe;;;23;;2839,35;');
});

test('writes the per-guest value per shift and its mean in an extra row', () => {
  const lines = analysisToCsv(analysisOf([
    { ...shift('2026-12-01', '22:00', '06:00'), perGuestCents: 3850 },
    shift('2026-12-02', '22:00', '06:00'),
    { ...shift('2026-12-03', '22:00', '06:00'), perGuestCents: 3150 },
  ])).slice(1).split('\r\n');
  expect(lines[1]).toBe('01.12.2026;22:00;06:00;8;25,00;200,00;38,50');
  expect(lines[2]).toBe('02.12.2026;22:00;06:00;8;25,00;200,00;');
  expect(lines[4]).toBe('Summe;;;24;;600,00;');
  expect(lines[5]).toBe('Ø Pro Kopf;;;;;;35,00');
  expect(lines).toHaveLength(6);
});
