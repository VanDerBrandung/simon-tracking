// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/preact';
import { useAppData } from './useAppData';
import { addShift, setHourlyRate } from '../domain/actions';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('two update() calls in one tick both apply', () => {
  const { result } = renderHook(() => useAppData());
  act(() => {
    result.current[1]((d) => setHourlyRate(d, 3000));
    result.current[1]((d) => addShift(d, { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 3000 }));
  });
  expect(result.current[0].settings.hourlyRateCents).toBe(3000);
  expect(result.current[0].shifts).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem('stundenbuch:v1')!).shifts).toHaveLength(1);
});

test('a failing save alerts and still returns the new data', () => {
  const alertSpy = vi.fn();
  vi.stubGlobal('alert', alertSpy);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  const { result } = renderHook(() => useAppData());
  act(() => { result.current[1]((d) => setHourlyRate(d, 3000)); });
  expect(alertSpy).toHaveBeenCalledWith(expect.stringMatching(/Speichern fehlgeschlagen/));
  expect(result.current[0].settings.hourlyRateCents).toBe(3000);
});

test('update reports whether the change was saved', () => {
  vi.stubGlobal('alert', vi.fn());
  const { result } = renderHook(() => useAppData());
  let ok: boolean | undefined;
  act(() => { ok = result.current[1]((d) => setHourlyRate(d, 3000)); });
  expect(ok).toBe(true);
  act(() => { ok = result.current[1]((d) => d); });
  expect(ok).toBe(true);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  act(() => { ok = result.current[1]((d) => setHourlyRate(d, 3500)); });
  expect(ok).toBe(false);
});
