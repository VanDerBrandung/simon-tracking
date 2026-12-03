// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import type { Bucket } from '../domain/analytics';

type FakeChart = {
  data: { labels: string[]; datasets: { data: number[] }[] };
  options: {
    scales: { y: { ticks: { stepSize?: number; callback: (v: number) => string } } };
    plugins: { tooltip: { callbacks: { label: (item: { raw: number }) => string } } };
  };
  update: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
};
const created = vi.hoisted(() => [] as unknown[]);

vi.mock('chart.js', () => {
  class Chart {
    static register = vi.fn();
    data: unknown;
    options: unknown;
    update = vi.fn();
    destroy = vi.fn();
    constructor(_canvas: unknown, config: { data: unknown; options: unknown }) {
      this.data = config.data;
      this.options = config.options;
      created.push(this);
    }
  }
  const stub = class {};
  return { Chart, BarController: stub, BarElement: stub, CategoryScale: stub, LinearScale: stub, Tooltip: stub };
});

import { HoursChart, hourStepMinutes } from './HoursChart';

const bucket = (label: string, minutes: number, cents = 0, perGuest: number | null = null): Bucket => ({
  key: label, label, shifts: minutes ? 1 : 0, minutes, cents, perGuestSum: perGuest ?? 0, perGuestCount: perGuest === null ? 0 : 1, perGuest,
});
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const chart = () => created[created.length - 1] as FakeChart;

beforeEach(() => { created.length = 0; });
afterEach(cleanup);

test('creates one chart and feeds it labels and values', () => {
  render(<HoursChart buckets={[bucket('01.12.', 480), bucket('02.12.', 0)]} metric="minutes" />);
  expect(created).toHaveLength(1);
  expect(chart().data.labels).toEqual(['01.12.', '02.12.']);
  expect(chart().data.datasets[0].data).toEqual([480, 0]);
});

test('rerender with another metric and buckets updates data and callbacks without a new chart', () => {
  const a = [bucket('01.12.', 90, 5000)];
  const { rerender } = render(<HoursChart buckets={a} metric="minutes" />);
  expect(chart().options.plugins.tooltip.callbacks.label({ raw: 90 })).toBe('1,5 Std.');
  expect(chart().options.scales.y.ticks.callback(120)).toBe('2');

  rerender(<HoursChart buckets={a} metric="cents" />);
  expect(created).toHaveLength(1);
  expect(chart().data.datasets[0].data).toEqual([5000]);
  expect(chart().options.plugins.tooltip.callbacks.label({ raw: 5000 })).toMatch(/^50,00\s€$/);
  expect(chart().options.scales.y.ticks.callback(5000)).toMatch(/^50\s€$/);
  expect(chart().options.scales.y.ticks.stepSize).toBeUndefined();

  rerender(<HoursChart buckets={[bucket('03.12.', 30, 1), bucket('04.12.', 60, 2)]} metric="minutes" />);
  expect(chart().data.labels).toEqual(['03.12.', '04.12.']);
  expect(chart().data.datasets[0].data).toEqual([30, 60]);
  expect(chart().update).toHaveBeenCalled();
});

test('unmount destroys the chart', () => {
  const { unmount } = render(<HoursChart buckets={[bucket('01.12.', 60)]} metric="minutes" />);
  const c = chart();
  expect(c.destroy).not.toHaveBeenCalled();
  act(() => unmount());
  expect(c.destroy).toHaveBeenCalledTimes(1);
});

test.each([480, 10000, 30, 0])('hour ticks are whole multiples of 60 minutes for a maximum of %i', (max) => {
  render(<HoursChart buckets={[bucket('a', max), bucket('b', 0)]} metric="minutes" />);
  const step = chart().options.scales.y.ticks.stepSize!;
  expect(step).toBeGreaterThan(0);
  expect(step % 60).toBe(0);
  expect(Math.ceil(max / step)).toBeLessThanOrEqual(4);
  expect(hourStepMinutes(max)).toBe(step);
});

test('example steps: 8 h -> 2 h, 10000 min -> 50 h', () => {
  expect(hourStepMinutes(480)).toBe(120);
  expect(hourStepMinutes(10000)).toBe(3000);
});

test('the aria-label lists only non-empty buckets', () => {
  const { getByRole } = render(<HoursChart buckets={[bucket('01.12.', 480), bucket('02.12.', 0)]} metric="minutes" />);
  expect(getByRole('img').getAttribute('aria-label')).toBe('01.12.: 8 Std.');
});

test('per guest: buckets without a value have no bar and are left out of the aria-label', () => {
  const { getByRole } = render(<HoursChart buckets={[bucket('01.12.', 480, 0, 3850), bucket('02.12.', 480, 0, null)]} metric="perGuest" />);
  expect(chart().data.datasets[0].data).toEqual([3850, null]);
  expect(chart().options.plugins.tooltip.callbacks.label({ raw: 3850 })).toMatch(/^38,50\s€\sp\.\sP\.$/);
  expect(chart().options.scales.y.ticks.callback(4000)).toMatch(/^40\s€$/);
  expect(chart().options.scales.y.ticks.stepSize).toBeUndefined();
  expect(norm(getByRole('img').getAttribute('aria-label'))).toBe('01.12.: 38,50 € p. P.');
});

test('per guest: tapping an empty column shows no 0 € tooltip', () => {
  render(<HoursChart buckets={[bucket('01.12.', 480, 0, null)]} metric="perGuest" />);
  const filter = (chart().options.plugins.tooltip as unknown as { filter: (i: { raw: unknown }) => boolean }).filter;
  expect(filter({ raw: null })).toBe(false);
  expect(filter({ raw: 3850 })).toBe(true);
  expect(filter({ raw: 0 })).toBe(true);
});

test('per guest without any value: the y-axis gets a euro range instead of repeated 0 € ticks', () => {
  const { rerender } = render(<HoursChart buckets={[bucket('01.12.', 480, 0, null), bucket('02.12.', 0, 0, null)]} metric="perGuest" />);
  const y = () => chart().options.scales.y as unknown as { suggestedMax?: number };
  expect(y().suggestedMax).toBe(5000);
  rerender(<HoursChart buckets={[bucket('01.12.', 480, 0, 3850)]} metric="perGuest" />);
  expect(y().suggestedMax).toBeUndefined();
});

test('per guest: a real 0 € value is listed in the aria-label', () => {
  const { getByRole } = render(<HoursChart buckets={[bucket('01.12.', 480, 0, 0), bucket('02.12.', 480, 0, null)]} metric="perGuest" />);
  expect(norm(getByRole('img').getAttribute('aria-label'))).toBe('01.12.: 0,00 € p. P.');
});
