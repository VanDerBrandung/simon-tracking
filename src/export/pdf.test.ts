import { expect, test } from 'vitest';
import { analyze } from '../domain/analytics';
import type { AppData, Shift } from '../domain/types';
import { analysisToPdf } from './pdf';

const shifts = (count: number): Shift[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`, date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, start: '22:00', end: '06:00',
    rateCents: 2500, createdAt: '', updatedAt: '',
  })).sort((x, y) => x.date.localeCompare(y.date));
const pdfText = async (count: number) => {
  const a = analyze({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: shifts(count) } as AppData, '2026-12-01', '2026-12-31');
  const blob = await analysisToPdf(a);
  return new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
};

test('produces a PDF document', async () => {
  const text = await pdfText(3);
  expect(text.startsWith('%PDF')).toBe(true);
  expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
});

test('80 shifts span several pages, the sum row appears once', async () => {
  const text = await pdfText(80);
  expect(text.startsWith('%PDF')).toBe(true);
  expect(text.match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(1);
  expect(text.match(/Summe/g)).toHaveLength(1);
});

test('contains no non-breaking spaces', async () => {
  expect(await pdfText(3)).not.toContain(' ');
});
