// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { App } from './app';
import { loadData, saveData } from './storage/store';
import { addShift, emptyData } from './domain/actions';
import { getLastBackup } from './storage/backupMeta';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.assign(navigator, { canShare: undefined, share: undefined });
});

test('a new shift is stored only after Speichern', () => {
  const { getByRole, getByText } = render(<App />);
  fireEvent.click(getByRole('button', { name: 'Neue Schicht' }));
  expect(loadData().shifts).toHaveLength(0);
  fireEvent.click(getByRole('button', { name: /Abbrechen/ }));
  expect(loadData().shifts).toHaveLength(0);
  expect(getByText('Noch keine Schichten.')).toBeTruthy();

  fireEvent.click(getByRole('button', { name: 'Neue Schicht' }));
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(loadData().shifts).toHaveLength(1);
  expect(getByText(/1 Schicht · 8 Std\./)).toBeTruthy();
});

test('an existing shift can be edited and deleted', () => {
  vi.stubGlobal('confirm', () => true);
  const { getByRole, getByLabelText, container, getByText } = render(<App />);
  fireEvent.click(getByRole('button', { name: 'Neue Schicht' }));
  fireEvent.click(getByRole('button', { name: 'Speichern' }));

  fireEvent.click(container.querySelector('.shift-card')!);
  fireEvent.input(getByLabelText('Ende'), { target: { value: '07:00' } });
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(loadData().shifts[0].end).toBe('07:00');

  fireEvent.click(container.querySelector('.shift-card')!);
  fireEvent.click(getByRole('button', { name: 'Schicht löschen' }));
  expect(loadData().shifts).toHaveLength(0);
  expect(getByText('Noch keine Schichten.')).toBeTruthy();
});

describe('backup banner', () => {
  const seed = () => saveData(addShift(emptyData(), { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 }));
  const banner = (q: ReturnType<typeof render>) => q.queryByRole('button', { name: /Jetzt sichern/ });

  test('two quick taps open the share sheet once', async () => {
    seed();
    let finish!: (v?: unknown) => void;
    const share = vi.fn(() => new Promise((r) => { finish = r; }));
    Object.assign(navigator, { canShare: () => true, share });
    const q = render(<App />);
    fireEvent.click(banner(q)!);
    fireEvent.click(banner(q)!);
    expect(share).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(banner(q)).toBeNull());
  });

  test('a cancelled sheet stamps nothing, keeps the banner and can be retried', async () => {
    seed();
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    const share = vi.fn().mockRejectedValueOnce(abort).mockResolvedValue(undefined);
    Object.assign(navigator, { canShare: () => true, share });
    const q = render(<App />);
    fireEvent.click(banner(q)!);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(getLastBackup()).toBeNull();
    expect(banner(q)).not.toBeNull();
    fireEvent.click(banner(q)!);
    await waitFor(() => expect(banner(q)).toBeNull());
    expect(share).toHaveBeenCalledTimes(2);
    expect(getLastBackup()).not.toBeNull();
  });
});
