import { expect, test } from 'vitest';
import { analyze } from '../domain/analytics';
import type { AppData, Shift } from '../domain/types';
import { analysisToPdf } from './pdf';

const shifts = (count: number, perGuestCents?: (i: number) => number | null): Shift[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`, date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, start: '22:00', end: '06:00',
    rateCents: 2500, createdAt: '', updatedAt: '', ...(perGuestCents ? { perGuestCents: perGuestCents(i) } : {}),
  })).sort((x, y) => x.date.localeCompare(y.date));
const pdfText = async (count: number, perGuestCents?: (i: number) => number | null) => {
  const a = analyze({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: shifts(count, perGuestCents) } as AppData, '2026-12-01', '2026-12-31');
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

test('has a Pro Kopf column and the mean in the foot row', async () => {
  const text = await pdfText(3, (i) => (i === 1 ? null : 3000 + i * 1000));
  expect(text).toContain('Pro Kopf');
  expect(text).toContain('50,00');
  expect(text).toContain('Ø 40,00');
});

test('without per-guest values the foot row has no mean', async () => {
  expect(await pdfText(3)).not.toContain('Ø');
});
