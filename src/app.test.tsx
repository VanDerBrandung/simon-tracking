// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { App } from './app';
import { loadData } from './storage/store';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
  fireEvent.change(getByLabelText('Ende'), { target: { value: '07:00' } });
  fireEvent.click(getByRole('button', { name: 'Speichern' }));
  expect(loadData().shifts[0].end).toBe('07:00');

  fireEvent.click(container.querySelector('.shift-card')!);
  fireEvent.click(getByRole('button', { name: 'Schicht löschen' }));
  expect(loadData().shifts).toHaveLength(0);
  expect(getByText('Noch keine Schichten.')).toBeTruthy();
});
