import { durationMinutes } from './time';
import type { Shift } from './types';

/** Pay in integer cents for a duration at an hourly rate. */
export function payCents(minutes: number, rateCents: number): number {
  return Math.round((minutes * rateCents) / 60);
}

export function shiftMinutes(s: { start: string; end: string }): number {
  return durationMinutes(s.start, s.end);
}

export function shiftPay(s: { start: string; end: string; rateCents: number }): number {
  return payCents(shiftMinutes(s), s.rateCents);
}

/** Totals are sums of per-shift rounded pay, so lists always add up. */
export function sumShifts(shifts: Shift[]): { minutes: number; cents: number } {
  let minutes = 0;
  let cents = 0;
  for (const s of shifts) {
    minutes += shiftMinutes(s);
    cents += shiftPay(s);
  }
  return { minutes, cents };
}
