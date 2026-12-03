// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { Analytics } from './Analytics';
import type { AppData, Shift } from '../domain/types';

// jsdom has no canvas: the chart is replaced by a stub that exposes its props.
vi.mock('../components/HoursChart', () => ({
  HoursChart: (p: { metric: string; buckets: unknown[] }) => (
    <div data-testid="chart" data-metric={p.metric} data-buckets={p.buckets.length} />
  ),
}));

const shift = (id: string, date: string, start: string, end: string): Shift => ({
  id, date, start, end, rateCents: 2500, createdAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z',
});
const data: AppData = {
  version: 1,
  settings: { hourlyRateCents: 2500, updatedAt: null },
  shifts: [shift('a', '2026-12-01', '22:00', '06:00'), shift('b', '2026-12-02', '22:30', '06:00')],
};

const norm = (s: string | null) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 12));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const kpi = (container: Element, label: string) =>
  norm([...container.querySelectorAll('.kpi')].find((k) => norm(k.querySelector('dt')!.textContent).toLowerCase() === label.toLowerCase())!.querySelector('dd')!.textContent);

test('shows the period range and the four KPIs', () => {
  const { container, getByText } = render(<Analytics data={data} />);
  expect(getByText('01.12.2026 – 31.12.2026')).toBeTruthy();
  expect(kpi(container, 'Stunden')).toBe('15,5');
  expect(kpi(container, 'Gehalt')).toBe('387,50 €');
  expect(kpi(container, 'Schichten')).toBe('2');
  expect(kpi(container, 'Ø Std.')).toBe('7,75');
});

test('offers the four period presets', () => {
  const { getByRole } = render(<Analytics data={data} />);
  for (const name of ['Dieser Monat', 'Letzter Monat', 'Dieses Jahr', 'Eigener']) {
    expect(getByRole('button', { name })).toBeTruthy();
  }
});

test('an empty period says so and disables the export', () => {
  const { getByRole, getByText, queryByTestId } = render(<Analytics data={data} />);
  expect((getByRole('button', { name: 'Exportieren' }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(getByRole('button', { name: 'Letzter Monat' }));
  expect(getByText('Keine Schichten in diesem Zeitraum')).toBeTruthy();
  expect((getByRole('button', { name: 'Exportieren' }) as HTMLButtonElement).disabled).toBe(true);
  expect(queryByTestId('chart')).toBeNull();
});

test('the year preset covers all months', () => {
  const { getByRole, getByText } = render(<Analytics data={data} />);
  fireEvent.click(getByRole('button', { name: 'Dieses Jahr' }));
  expect(getByText('01.01.2026 – 31.12.2026')).toBeTruthy();
});

test('Eigener shows Von and Bis and applies the range', () => {
  const { getByRole, getByLabelText, getByText, container } = render(<Analytics data={data} />);
  expect(() => getByLabelText('Von')).toThrow();
  fireEvent.click(getByRole('button', { name: 'Eigener' }));
  const von = getByLabelText('Von') as HTMLInputElement;
  expect(getByLabelText('Bis')).toBeTruthy();
  expect(von.value).toBe('2026-12-01');
  fireEvent.input(von, { target: { value: '2026-12-02' } });
  expect(getByText('02.12.2026 – 31.12.2026')).toBeTruthy();
  expect(kpi(container, 'Schichten')).toBe('1');
});

test('a reversed custom range is read the other way round', () => {
  const { getByRole, getByLabelText, getByText } = render(<Analytics data={data} />);
  fireEvent.click(getByRole('button', { name: 'Eigener' }));
  fireEvent.input(getByLabelText('Von'), { target: { value: '2026-12-31' } });
  fireEvent.input(getByLabelText('Bis'), { target: { value: '2026-12-01' } });
  expect(getByText('01.12.2026 – 31.12.2026')).toBeTruthy();
  expect(getByText('Wochentage')).toBeTruthy();
});

test('a cleared date field keeps the range and reverts on blur', () => {
  const { getByRole, getByLabelText, getByText } = render(<Analytics data={data} />);
  fireEvent.click(getByRole('button', { name: 'Eigener' }));
  const von = getByLabelText('Von') as HTMLInputElement;
  fireEvent.input(von, { target: { value: '' } });
  expect(getByText('01.12.2026 – 31.12.2026')).toBeTruthy();
  fireEvent.blur(von);
  expect(von.value).toBe('2026-12-01');
  expect(getByText('01.12.2026 – 31.12.2026')).toBeTruthy();
});

test('the metric switch is passed to the chart', () => {
  const { getByRole, getByTestId } = render(<Analytics data={data} />);
  expect(getByTestId('chart').getAttribute('data-metric')).toBe('minutes');
  fireEvent.click(getByRole('button', { name: 'Gehalt' }));
  expect(getByTestId('chart').getAttribute('data-metric')).toBe('cents');
  fireEvent.click(getByRole('button', { name: 'Stunden' }));
  expect(getByTestId('chart').getAttribute('data-metric')).toBe('minutes');
});

test('lists all seven weekdays with count and hours', () => {
  const { container } = render(<Analytics data={data} />);
  const rows = [...container.querySelectorAll('.weekday-row')].map((r) => [...r.children].map((c) => norm(c.textContent)));
  expect(rows).toHaveLength(7);
  expect(rows.map((r) => r[0])).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
  expect(rows[1]).toEqual(['Di', '1', '8 Std.']);
  expect(rows[0]).toEqual(['Mo', '0', '0 Std.']);
});

test('lists each shift of the period with times and pay', () => {
  const { container } = render(<Analytics data={data} />);
  const rows = [...container.querySelectorAll('.period-shift')].map((r) => norm(r.textContent));
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain('Di, 01.12.2026');
  expect(rows[0]).toContain('22:00–06:00');
  expect(rows[0]).toContain('200,00 €');
  expect(rows[1]).toContain('Mi, 02.12.2026');
  expect(rows[1]).toContain('187,50 €');
});

test('Exportieren opens the export sheet', () => {
  const { getByRole } = render(<Analytics data={data} />);
  fireEvent.click(getByRole('button', { name: 'Exportieren' }));
  expect(getByRole('dialog')).toBeTruthy();
});

const withPerGuest: AppData = {
  ...data,
  shifts: [
    { ...shift('a', '2026-12-01', '22:00', '06:00'), perGuestCents: 3000 },
    { ...shift('b', '2026-12-02', '22:30', '06:00'), perGuestCents: 4000 },
    shift('c', '2026-12-03', '22:00', '06:00'),
  ],
};

test('Ø Pro Kopf shows the mean and how many shifts it comes from', () => {
  const { container } = render(<Analytics data={withPerGuest} />);
  expect(kpi(container, 'Ø Pro Kopf')).toBe('35,00 €');
  expect(norm(container.querySelector('.kpi.wide')!.textContent)).toContain('aus 2 von 3 Schichten');
});

test('Ø Pro Kopf shows a dash without values, also for shifts stored before the field existed', () => {
  const { container } = render(<Analytics data={data} />);
  expect(kpi(container, 'Ø Pro Kopf')).toBe('–');
  expect(norm(container.textContent)).not.toMatch(/NaN|undefined/);
});

test('the chart can show Pro Kopf, and the period list shows the value', () => {
  const { getByRole, getByTestId, container } = render(<Analytics data={withPerGuest} />);
  fireEvent.click(getByRole('button', { name: 'Pro Kopf' }));
  expect(getByTestId('chart').getAttribute('data-metric')).toBe('perGuest');
  const rows = [...container.querySelectorAll('.period-shift')].map((r) => norm(r.textContent));
  expect(rows[0]).toContain('30,00 € p. P.');
  expect(rows[2]).not.toContain('p. P.');
});
