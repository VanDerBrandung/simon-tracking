// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { ShiftForm } from './ShiftForm';
import type { ShiftDraft } from '../domain/actions';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const draft: ShiftDraft = { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 };
const norm = (s: string | null) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

function setup(props: { isNew?: boolean; onDelete?: () => void; initial?: ShiftDraft } = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  const utils = render(
    <ShiftForm initial={props.initial ?? draft} isNew={props.isNew ?? true} onSave={onSave} onCancel={onCancel} onDelete={props.onDelete} />,
  );
  const field = (label: string) => utils.getByLabelText(label) as HTMLInputElement;
  const card = () => norm(utils.container.querySelector('.total-card')!.textContent);
  return { ...utils, onSave, onCancel, field, card };
}

test('shows pay and calculation for the initial draft', () => {
  const { card } = setup();
  expect(card()).toContain('200,00 €');
  expect(card()).toContain('8 Std. × 25,00 €');
});

test('pay follows a changed end time and rate', () => {
  const { card, field } = setup();
  fireEvent.input(field('Ende'), { target: { value: '07:00' } });
  expect(card()).toContain('225,00 €');
  fireEvent.input(field('Stundenlohn'), { target: { value: '30' } });
  expect(card()).toContain('270,00 €');
});

test('an emptied rate keeps the last valid value, also in the saved draft', () => {
  const { card, field, getByRole, onSave } = setup();
  fireEvent.input(field('Stundenlohn'), { target: { value: '30' } });
  fireEvent.input(field('Stundenlohn'), { target: { value: '' } });
  expect(card()).toContain('240,00 €');
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith({ ...draft, rateCents: 3000 });
});

test('Speichern passes exactly the draft', () => {
  const { getByRole, onSave } = setup();
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith(draft);
});

test('Speichern passes edited values', () => {
  const { getByRole, field, onSave } = setup();
  fireEvent.input(field('Datum'), { target: { value: '2026-12-03' } });
  fireEvent.input(field('Beginn'), { target: { value: '20:30' } });
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith({ ...draft, date: '2026-12-03', start: '20:30' });
});

test('two immediate clicks on Speichern save once', () => {
  const { getByRole, onSave } = setup();
  const button = getByRole('button', { name: 'Speichern' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(onSave).toHaveBeenCalledTimes(1);
});

test('start equal to end shows "Zeit prüfen" and disables Speichern', () => {
  const { getByText, getByRole, field, onSave } = setup();
  fireEvent.input(field('Ende'), { target: { value: '22:00' } });
  expect(getByText('Zeit prüfen')).toBeTruthy();
  const button = getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(onSave).not.toHaveBeenCalled();
});

test('no "Zeit prüfen" for a valid shift', () => {
  expect(setup().queryByText('Zeit prüfen')).toBeNull();
});

test.each([
  ['Datum', '2026-12-01', 'date'],
  ['Beginn', '22:00', 'start'],
  ['Ende', '06:00', 'end'],
])('clearing %s shows the old value again and saves it', (label, old, key) => {
  const { field, getByRole, onSave } = setup();
  fireEvent.input(field(label), { target: { value: '' } });
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.blur(field(label));
  expect(field(label).value).toBe(old);
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ [key]: old }));
});

test('Abbrechen calls onCancel only', () => {
  const onDelete = vi.fn();
  const { getByRole, onCancel, onSave } = setup({ isNew: false, onDelete });
  fireEvent.click(getByRole('button', { name: /Abbrechen/ }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onSave).not.toHaveBeenCalled();
  expect(onDelete).not.toHaveBeenCalled();
});

test('titles differ for new and existing shifts', () => {
  expect(setup({ isNew: true }).getByRole('heading', { name: 'Neue Schicht' })).toBeTruthy();
  cleanup();
  expect(setup({ isNew: false }).getByRole('heading', { name: 'Schicht bearbeiten' })).toBeTruthy();
});

test('"Schicht löschen" only appears with onDelete', () => {
  expect(setup().queryByRole('button', { name: 'Schicht löschen' })).toBeNull();
  cleanup();
  expect(setup({ isNew: false, onDelete: vi.fn() }).getByRole('button', { name: 'Schicht löschen' })).toBeTruthy();
});

test('"Schicht löschen" only deletes when confirmed', () => {
  const onDelete = vi.fn();
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  const { getByRole } = setup({ isNew: false, onDelete });
  fireEvent.click(getByRole('button', { name: 'Schicht löschen' }));
  expect(onDelete).not.toHaveBeenCalled();
  fireEvent.click(getByRole('button', { name: 'Schicht löschen' }));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(onDelete).toHaveBeenCalledTimes(1);
});

test('Pro Kopf is empty for a new shift and saved in cents', () => {
  const { field, getByRole, onSave } = setup();
  expect(field('Pro Kopf').value).toBe('');
  fireEvent.input(field('Pro Kopf'), { target: { value: '38,5' } });
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith({ ...draft, perGuestCents: 3850 });
});

test('a cleared Pro Kopf is saved as null and does not change pay', () => {
  const { field, getByRole, onSave, card } = setup({ isNew: false, initial: { ...draft, perGuestCents: 3850 } });
  expect(norm(field('Pro Kopf').value)).toBe('38,50 €');
  fireEvent.focus(field('Pro Kopf'));
  fireEvent.input(field('Pro Kopf'), { target: { value: '' } });
  fireEvent.blur(field('Pro Kopf'));
  expect(card()).toContain('200,00 €');
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith({ ...draft, perGuestCents: null });
});

test('invalid text in Pro Kopf keeps the last valid value and shows it again on blur', () => {
  const { field, getByRole, onSave } = setup({ isNew: false, initial: { ...draft, perGuestCents: 3850 } });
  fireEvent.focus(field('Pro Kopf'));
  fireEvent.input(field('Pro Kopf'), { target: { value: 'abc' } });
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(onSave).toHaveBeenCalledWith({ ...draft, perGuestCents: 3850 });
  fireEvent.blur(field('Pro Kopf'));
  expect(norm(field('Pro Kopf').value)).toBe('38,50 €');
});
