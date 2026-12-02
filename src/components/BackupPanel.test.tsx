// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { BackupPanel } from './BackupPanel';
import { createBackup } from '../domain/backup';
import type { AppData, Shift } from '../domain/types';

const STAMP = '2026-11-01T10:00:00.000Z';
const shift = (id: string, updatedAt = STAMP): Shift => ({
  id, date: '2026-11-01', start: '22:00', end: '06:00', rateCents: 2500, createdAt: STAMP, updatedAt,
});
const local: AppData = { version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: [shift('a')] };
const incoming: AppData = {
  version: 1,
  settings: { hourlyRateCents: 3000, updatedAt: '2026-11-20T10:00:00.000Z' },
  shifts: [shift('a'), shift('b')],
};
const norm = (s: string | null) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function pick(input: HTMLInputElement, text: string) {
  const file = new File([text], 'backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
}

test('shows what an import would change and merges only after confirming', async () => {
  const update = vi.fn();
  const { getByLabelText, findByText, getByRole, container } = render(<BackupPanel data={local} update={update} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(incoming, new Date()));
  await findByText(/1 neue Schicht/);
  expect(norm(container.querySelector('.import-preview')!.textContent)).toContain('Stundenlohn: 25,00 € → 30,00 €');
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(getByRole('button', { name: 'Importieren' }));
  expect(update).toHaveBeenCalledTimes(1);
  const merged = update.mock.calls[0][0](local) as AppData;
  expect(merged.shifts.map((s) => s.id)).toEqual(['a', 'b']);
  expect(merged.settings.hourlyRateCents).toBe(3000);
});

test('summary lines with count 0 are left out', async () => {
  const { getByLabelText, findByText, container } = render(<BackupPanel data={local} update={vi.fn()} />);
  const sameRate = { ...incoming, settings: local.settings };
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(sameRate, new Date()));
  await findByText(/1 neue Schicht/);
  const text = norm(container.querySelector('.import-preview')!.textContent);
  expect(text).not.toMatch(/aktualisiert/);
  expect(text).not.toMatch(/Stundenlohn/);
});

test('a changed shift is listed as updated', async () => {
  const { getByLabelText, findByText } = render(<BackupPanel data={local} update={vi.fn()} />);
  const newer: AppData = { ...local, shifts: [shift('a', '2026-11-05T10:00:00.000Z')] };
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(newer, new Date()));
  await findByText(/1 Schicht wird aktualisiert/);
});

test('rejects a file that is not a backup and changes nothing', async () => {
  const update = vi.fn();
  const { getByLabelText, findByRole } = render(<BackupPanel data={local} update={update} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, 'Datum;Name;Position');
  const alert = await findByRole('alert');
  expect(alert.textContent).toMatch(/Stundenbuch-Backup/);
  expect(update).not.toHaveBeenCalled();
});

test('an unreadable file shows the alert and changes nothing', async () => {
  const update = vi.fn();
  const { getByLabelText, findByRole } = render(<BackupPanel data={local} update={update} />);
  const input = getByLabelText('Backup-Datei auswählen') as HTMLInputElement;
  const file = { text: () => Promise.reject(new Error('boom')) } as unknown as File;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
  expect((await findByRole('alert')).textContent).toMatch(/gelesen/);
  expect(update).not.toHaveBeenCalled();
});

test('the file input is reset after a pick so the same file can be chosen again', async () => {
  const { getByLabelText, findByRole } = render(<BackupPanel data={local} update={vi.fn()} />);
  const input = getByLabelText('Backup-Datei auswählen') as HTMLInputElement;
  const value = vi.spyOn(input, 'value', 'set');
  pick(input, 'kaputt');
  await findByRole('alert');
  expect(value).toHaveBeenCalledWith('');
});

test('an already imported backup disables Importieren', async () => {
  const { getByLabelText, findByText, getByRole } = render(<BackupPanel data={local} update={vi.fn()} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(local, new Date()));
  await findByText(/bereits vorhanden/);
  expect((getByRole('button', { name: 'Importieren' }) as HTMLButtonElement).disabled).toBe(true);
});

test('Abbrechen closes the preview without merging', async () => {
  const update = vi.fn();
  const { getByLabelText, findByText, getByRole, queryByText } = render(<BackupPanel data={local} update={update} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(incoming, new Date()));
  await findByText(/1 neue Schicht/);
  fireEvent.click(getByRole('button', { name: 'Abbrechen' }));
  expect(queryByText(/1 neue Schicht/)).toBeNull();
  expect(update).not.toHaveBeenCalled();
});

test('the preview follows data that changes before Importieren', async () => {
  const { getByLabelText, findByText, rerender, getByRole } = render(<BackupPanel data={local} update={vi.fn()} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(incoming, new Date()));
  await findByText(/1 neue Schicht/);
  rerender(<BackupPanel data={{ ...local, shifts: [shift('a'), shift('b')], settings: incoming.settings }} update={vi.fn()} />);
  await findByText(/bereits vorhanden/);
  expect((getByRole('button', { name: 'Importieren' }) as HTMLButtonElement).disabled).toBe(true);
});

test('shows when the last backup was made', async () => {
  localStorage.setItem('stundenbuch:lastBackupAt', new Date(Date.now() - 3 * 86400000).toISOString());
  const { getByText } = render(<BackupPanel data={local} update={vi.fn()} />);
  await waitFor(() => getByText('Letztes Backup: vor 3 Tagen'));
});

test('hints talk about shifts and the hourly rate', () => {
  const { container } = render(<BackupPanel data={local} update={vi.fn()} />);
  const text = container.textContent ?? '';
  expect(text).toMatch(/Schichten und den Stundenlohn/);
  expect(text).not.toMatch(/Team|Positionen/);
});

test('confirms the import only when it was saved', async () => {
  const update = vi.fn().mockReturnValue(true);
  const { getByLabelText, findByText, getByRole, findByRole } = render(<BackupPanel data={local} update={update} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(incoming, new Date()));
  await findByText(/1 neue Schicht/);
  fireEvent.click(getByRole('button', { name: 'Importieren' }));
  expect((await findByRole('status')).textContent).toBe('Backup importiert.');
});

test('no success message when saving the import failed', async () => {
  const update = vi.fn().mockReturnValue(false);
  const { getByLabelText, findByText, getByRole, queryByText } = render(<BackupPanel data={local} update={update} />);
  pick(getByLabelText('Backup-Datei auswählen') as HTMLInputElement, createBackup(incoming, new Date()));
  await findByText(/1 neue Schicht/);
  fireEvent.click(getByRole('button', { name: 'Importieren' }));
  expect(update).toHaveBeenCalledTimes(1);
  expect(queryByText('Backup importiert.')).toBeNull();
});
