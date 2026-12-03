// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { useState } from 'preact/hooks';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { NumberField } from './NumberField';
import { parseDecimal } from '../domain/parse';
const formatHours = (n: number) => String(n).replace('.', ',');

afterEach(cleanup);


function setup(value = 8) {
  const onCommit = vi.fn();
  const utils = render(
    <NumberField value={value} format={formatHours} parse={parseDecimal} onCommit={onCommit} aria-label="Stunden" />,
  );
  const input = utils.getByLabelText('Stunden') as HTMLInputElement;
  return { input, onCommit };
}

test('keeps an intermediate value while typing and commits the parsed number', () => {
  const { input, onCommit } = setup();
  fireEvent.input(input, { target: { value: '7,' } });
  expect(input.value).toBe('7,');
  expect(onCommit).toHaveBeenLastCalledWith(7);
});

function Controlled() {
  const [v, setV] = useState(8);
  return <NumberField value={v} format={formatHours} parse={parseDecimal} onCommit={setV} aria-label="Stunden" />;
}

test('shows the formatted committed value after blur', () => {
  const input = render(<Controlled />).getByLabelText('Stunden') as HTMLInputElement;
  fireEvent.input(input, { target: { value: '7,50' } });
  fireEvent.blur(input);
  expect(input.value).toBe('7,5');
});

test('does not commit invalid input and marks the field invalid', () => {
  const { input, onCommit } = setup();
  fireEvent.input(input, { target: { value: 'abc' } });
  expect(onCommit).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-invalid')).toBe('true');
});

test('reflects external value changes when not editing', () => {
  const onCommit = vi.fn();
  const { rerender, getByLabelText } = render(
    <NumberField value={8} format={formatHours} parse={parseDecimal} onCommit={onCommit} aria-label="Stunden" />,
  );
  rerender(<NumberField value={8.5} format={formatHours} parse={parseDecimal} onCommit={onCommit} aria-label="Stunden" />);
  expect((getByLabelText('Stunden') as HTMLInputElement).value).toBe('8,5');
});

function steppedDelete(onCommit: (n: number) => void, input: HTMLInputElement) {
  fireEvent.focus(input);
  for (const raw of ['25,0', '25', '2', '']) fireEvent.input(input, { target: { value: raw } });
  fireEvent.blur(input);
  return onCommit;
}

test('an emptied field is restored to the value at focus on blur', () => {
  function Rate() {
    const [v, setV] = useState(25);
    return <NumberField value={v} format={formatHours} parse={parseDecimal} onCommit={(n) => { onCommit(n); setV(n); }} aria-label="Stunden" />;
  }
  const onCommit = vi.fn();
  const input = render(<Rate />).getByLabelText('Stunden') as HTMLInputElement;
  steppedDelete(onCommit, input);
  expect(onCommit).toHaveBeenLastCalledWith(25);
  expect(input.value).toBe('25');
});

test('blur on an untouched empty-free field does not commit again', () => {
  const { input, onCommit } = setup(8);
  fireEvent.focus(input);
  fireEvent.blur(input);
  expect(onCommit).not.toHaveBeenCalled();
});

test('a new valid value still commits live and survives blur', () => {
  const { input, onCommit } = setup(8);
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: '9' } });
  expect(onCommit).toHaveBeenLastCalledWith(9);
  fireEvent.blur(input);
  expect(onCommit).toHaveBeenCalledTimes(1);
});

function Optional({ initial = 38.5 as number | null, onCommit = (_: number | null) => {} }) {
  const [v, setV] = useState<number | null>(initial);
  return (
    <NumberField
      optional
      value={v}
      format={formatHours}
      parse={parseDecimal}
      onCommit={(n) => { setV(n); onCommit(n); }}
      aria-label="Pro Kopf"
      placeholder="–"
    />
  );
}

test('optional: an emptied field commits null and stays empty after blur', () => {
  const onCommit = vi.fn();
  const input = render(<Optional onCommit={onCommit} />).getByLabelText('Pro Kopf') as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: '3' } });
  fireEvent.input(input, { target: { value: '' } });
  expect(onCommit).toHaveBeenLastCalledWith(null);
  expect(input.getAttribute('aria-invalid')).toBe('false');
  fireEvent.blur(input);
  expect(input.value).toBe('');
  expect(onCommit).toHaveBeenLastCalledWith(null);
});

test('optional: null shows the placeholder, invalid text commits nothing', () => {
  const onCommit = vi.fn();
  const input = render(<Optional initial={null} onCommit={onCommit} />).getByLabelText('Pro Kopf') as HTMLInputElement;
  expect(input.value).toBe('');
  expect(input.placeholder).toBe('–');
  fireEvent.input(input, { target: { value: 'abc' } });
  expect(onCommit).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  fireEvent.input(input, { target: { value: '38,' } });
  expect(onCommit).toHaveBeenLastCalledWith(38);
});
