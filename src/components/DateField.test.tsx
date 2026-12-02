// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { DateField } from './DateField';

afterEach(cleanup);

function setup(value = '2026-12-01') {
  const onCommit = vi.fn();
  const utils = render(<DateField value={value} onCommit={onCommit} aria-label="Datum" />);
  const input = utils.getByLabelText('Datum') as HTMLInputElement;
  return { input, onCommit };
}

test('renders a native date input with the value', () => {
  const { input } = setup();
  expect(input.type).toBe('date');
  expect(input.value).toBe('2026-12-01');
});

test('commits a valid date', () => {
  const { input, onCommit } = setup();
  fireEvent.input(input, { target: { value: '2026-12-05' } });
  expect(onCommit).toHaveBeenCalledWith('2026-12-05');
});

test('an emptied input is ignored while typing and reverts on blur without committing', () => {
  const { input, onCommit } = setup();
  fireEvent.input(input, { target: { value: '' } });
  expect(onCommit).not.toHaveBeenCalled();
  expect(input.value).toBe('');
  fireEvent.blur(input);
  expect(input.value).toBe('2026-12-01');
  expect(onCommit).not.toHaveBeenCalled();
});

test('intermediate invalid values are not committed and do not reset the field', () => {
  const { input, onCommit } = setup();
  fireEvent.input(input, { target: { value: '' } });
  expect(input.value).toBe('');
  fireEvent.input(input, { target: { value: '0002-11-15' } });
  expect(input.value).toBe('0002-11-15');
  expect(onCommit).not.toHaveBeenCalled();
  fireEvent.input(input, { target: { value: '2025-11-15' } });
  expect(onCommit).toHaveBeenCalledTimes(1);
  expect(onCommit).toHaveBeenCalledWith('2025-11-15');
});

test('blur with an empty value reverts', () => {
  const { input, onCommit } = setup();
  input.value = '';
  fireEvent.blur(input);
  expect(onCommit).not.toHaveBeenCalled();
  expect(input.value).toBe('2026-12-01');
});
