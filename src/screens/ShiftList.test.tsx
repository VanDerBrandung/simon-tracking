// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { ShiftList } from './ShiftList';
import type { AppData, Shift } from '../domain/types';

const shift = (id: string, date: string, start: string, end: string): Shift => ({
  id, date, start, end, rateCents: 2500, createdAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z',
});
const data = (shifts: Shift[]): AppData => ({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts });
const two = data([shift('a', '2026-12-01', '22:00', '06:00'), shift('b', '2026-12-02', '22:30', '06:00')]);

const norm = (s: string | null) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function renderList(d: AppData) {
  const props = { onNew: vi.fn(), onOpen: vi.fn(), onBackup: vi.fn() };
  return { ...render(<ShiftList data={d} {...props} />), ...props };
}

test('groups by month with count, hours and pay', () => {
  const { getByRole, container } = renderList(two);
  expect(getByRole('heading', { name: 'Dezember 2026' })).toBeTruthy();
  const text = norm(container.textContent);
  expect(text).toContain('2 Schichten · 15,5 Std.');
  expect(text).toContain('387,50 €');
});

test('a row shows date, times, hours and pay, newest first', () => {
  const { container } = renderList(two);
  const rows = [...container.querySelectorAll('.shift-card')].map((r) => norm(r.textContent));
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain('Mi, 02.12.2026');
  expect(rows[1]).toContain('Di, 01.12.2026');
  expect(rows[1]).toContain('22:00–06:00 · 8 Std.');
  expect(rows[1]).toContain('200,00 €');
});

test('tapping a row opens it', () => {
  const { container, onOpen } = renderList(two);
  fireEvent.click(container.querySelectorAll('.shift-card')[1]);
  expect(onOpen).toHaveBeenCalledWith('a');
});

test('the plus button creates a new shift', () => {
  const { getByRole, onNew } = renderList(two);
  fireEvent.click(getByRole('button', { name: 'Neue Schicht' }));
  expect(onNew).toHaveBeenCalledTimes(1);
});

test('empty state', () => {
  const { getByText } = renderList(data([]));
  expect(getByText('Noch keine Schichten.')).toBeTruthy();
});

test('reminds to back up when there are shifts and no backup yet', () => {
  const { getByRole, getByText, onBackup } = renderList(two);
  expect(getByText('Noch kein Backup')).toBeTruthy();
  fireEvent.click(getByRole('button', { name: /Jetzt sichern/ }));
  expect(onBackup).toHaveBeenCalledTimes(1);
});

test('names the age of an old backup', () => {
  localStorage.setItem('stundenbuch:lastBackupAt', new Date(Date.now() - 15 * 86400000).toISOString());
  expect(renderList(two).getByText('Letztes Backup vor 15 Tagen')).toBeTruthy();
});

test('does not remind right after a backup', () => {
  localStorage.setItem('stundenbuch:lastBackupAt', new Date().toISOString());
  expect(renderList(two).queryByRole('button', { name: /Jetzt sichern/ })).toBeNull();
});

test('does not remind when there is nothing to lose', () => {
  const { queryByText } = renderList(data([]));
  expect(queryByText('Noch kein Backup')).toBeNull();
  expect(queryByText('Jetzt sichern')).toBeNull();
});

test('a card shows the per-guest value only when there is one', () => {
  const { container } = renderList(data([{ ...shift('a', '2026-12-01', '22:00', '06:00'), perGuestCents: 3850 }, shift('b', '2026-12-02', '22:00', '06:00')]));
  const cards = [...container.querySelectorAll('.shift-card')].map((c) => norm(c.textContent));
  expect(cards[1]).toContain('22:00–06:00 · 8 Std. · 38,50 € p. P.');
  expect(cards[0]).not.toContain('p. P.');
});
