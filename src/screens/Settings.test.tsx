// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { Settings } from './Settings';
import { createBackup } from '../domain/backup';
import type { AppData } from '../domain/types';
import { useAppData } from '../storage/useAppData';

const data: AppData = { version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: [] };
const norm = (s: string | null) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test('shows the default rate with its hint and the backup panel', () => {
  localStorage.setItem('stundenbuch:lastBackupAt', new Date(Date.now() - 3 * 86400000).toISOString());
  const { getByLabelText, getByText } = render(<Settings data={data} update={vi.fn()} />);
  expect(norm((getByLabelText('Stundenlohn') as HTMLInputElement).value)).toBe('25,00 €');
  getByText('Gilt für neue Schichten. Bestehende bleiben unverändert.');
  getByText('Letztes Backup: vor 3 Tagen');
});

test('a typed rate is stored in cents', () => {
  const update = vi.fn();
  const { getByLabelText } = render(<Settings data={data} update={update} />);
  fireEvent.input(getByLabelText('Stundenlohn'), { target: { value: '27,5' } });
  expect(update).toHaveBeenCalledTimes(1);
  expect((update.mock.calls[0][0](data) as AppData).settings.hourlyRateCents).toBe(2750);
});

test('an emptied rate stores nothing', () => {
  const update = vi.fn();
  const { getByLabelText } = render(<Settings data={data} update={update} />);
  fireEvent.input(getByLabelText('Stundenlohn'), { target: { value: '' } });
  expect(update).not.toHaveBeenCalled();
});

test('the rate field follows a changed rate from outside', () => {
  const { getByLabelText, rerender } = render(<Settings data={data} update={vi.fn()} />);
  rerender(<Settings data={{ ...data, settings: { hourlyRateCents: 3000, updatedAt: null } }} update={vi.fn()} />);
  expect(norm((getByLabelText('Stundenlohn') as HTMLInputElement).value)).toBe('30,00 €');
});

test('the rate field shows the rate of an imported backup', async () => {
  function Live() {
    const [d, update] = useAppData();
    return <Settings data={d} update={update} />;
  }
  const backup: AppData = { ...data, settings: { hourlyRateCents: 3000, updatedAt: '2026-11-20T10:00:00.000Z' } };
  const { getByLabelText, getByRole, findByText } = render(<Live />);
  const input = getByLabelText('Backup-Datei auswählen') as HTMLInputElement;
  const file = new File([createBackup(backup, new Date())], 'backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
  await findByText(/Stundenlohn: /);
  fireEvent.click(getByRole('button', { name: 'Importieren' }));
  await waitFor(() => expect(norm((getByLabelText('Stundenlohn') as HTMLInputElement).value)).toBe('30,00 €'));
});
