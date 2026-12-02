import { expect, test } from 'vitest';
import { payCents, shiftMinutes, shiftPay, sumShifts } from './pay';
import type { Shift } from './types';

const m1: Shift = {
  id: 'x', date: '2026-12-01', start: '10:00', end: '10:01', rateCents: 2500,
  createdAt: '', updatedAt: '',
};

test('payCents rounds to whole cents', () => {
  expect(payCents(480, 2500)).toBe(20000);
  expect(payCents(465, 2500)).toBe(19375);
  expect(payCents(1, 2500)).toBe(42);
  expect(payCents(0, 2500)).toBe(0);
});

test('shiftMinutes and shiftPay wrap past midnight', () => {
  expect(shiftMinutes({ start: '22:00', end: '06:00' })).toBe(480);
  expect(shiftPay({ start: '22:00', end: '06:00', rateCents: 2500 })).toBe(20000);
});

test('sumShifts adds rounded per-shift values, not the rounded total', () => {
  expect(sumShifts([m1, m1, m1])).toEqual({ minutes: 3, cents: 126 });
  expect(sumShifts([])).toEqual({ minutes: 0, cents: 0 });
});
