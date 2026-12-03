// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import type { Analysis } from '../domain/analytics';

vi.mock('../export/pdf', () => ({
  analysisToPdf: vi.fn(async () => new Blob(['%PDF'], { type: 'application/pdf' })),
  preloadPdfLibs: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../export/share', () => ({ shareOrDownload: vi.fn() }));
import { analysisToPdf, preloadPdfLibs } from '../export/pdf';
import { shareOrDownload } from '../export/share';
import { ExportSheet } from './ExportSheet';

const analysis: Analysis = {
  from: '2026-12-01', to: '2026-12-31', shifts: [], minutes: 0, cents: 0, avgMinutes: 0, perGuest: null, perGuestCount: 0,
  granularity: 'day', buckets: [], weekdays: [],
};

beforeEach(() => {
  vi.mocked(shareOrDownload).mockReset().mockResolvedValue('shared');
  vi.mocked(preloadPdfLibs).mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('shows title, period and both options', () => {
  render(<ExportSheet analysis={analysis} onClose={() => {}} />);
  expect(screen.getByText('Zeitraum exportieren')).toBeTruthy();
  expect(screen.getByText(/01\.12\.2026/)).toBeTruthy();
  expect(screen.getByText(/31\.12\.2026/)).toBeTruthy();
  expect(screen.getByText('Als CSV')).toBeTruthy();
  expect(screen.getByText('Für Excel')).toBeTruthy();
  expect(screen.getByText('Als PDF')).toBeTruthy();
  expect(screen.getByText('Übersicht zum Weiterleiten oder Ablegen')).toBeTruthy();
});

test('starts loading the PDF library as soon as the sheet opens', () => {
  render(<ExportSheet analysis={analysis} onClose={() => {}} />);
  expect(preloadPdfLibs).toHaveBeenCalledTimes(1);
});

test('choosing CSV shares the file under the period name and closes', async () => {
  const onClose = vi.fn();
  render(<ExportSheet analysis={analysis} onClose={onClose} />);
  fireEvent.click(screen.getByText('Als CSV'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(shareOrDownload).toHaveBeenCalledTimes(1);
  expect(vi.mocked(shareOrDownload).mock.calls[0][1]).toBe('stundenbuch-2026-12-01_2026-12-31.csv');
});

test('choosing PDF builds the PDF, shares it and closes', async () => {
  const onClose = vi.fn();
  render(<ExportSheet analysis={analysis} onClose={onClose} />);
  fireEvent.click(screen.getByText('Als PDF'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(analysisToPdf).toHaveBeenCalledWith(analysis);
  expect(vi.mocked(shareOrDownload).mock.calls[0][1]).toBe('stundenbuch-2026-12-01_2026-12-31.pdf');
});

test('a cancelled share sheet closes without an error', async () => {
  vi.mocked(shareOrDownload).mockResolvedValue('cancelled');
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
  const onClose = vi.fn();
  render(<ExportSheet analysis={analysis} onClose={onClose} />);
  fireEvent.click(screen.getByText('Als CSV'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(alertSpy).not.toHaveBeenCalled();
});

test('a failing export shows an alert and keeps the sheet open', async () => {
  vi.mocked(analysisToPdf).mockRejectedValueOnce(new Error('kaputt'));
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
  const onClose = vi.fn();
  render(<ExportSheet analysis={analysis} onClose={onClose} />);
  fireEvent.click(screen.getByText('Als PDF'));
  await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Export fehlgeschlagen: kaputt'));
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByText('Als PDF')).toBeTruthy();
});
