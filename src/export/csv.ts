import type { Analysis } from '../domain/analytics';
import { perGuestOf } from '../domain/actions';
import { shortDate } from '../domain/format';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';

const money = (cents: number) =>
  new Intl.NumberFormat('de-DE', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);

const optionalMoney = (cents: number | null) => (cents === null ? '' : money(cents));

export function exportFileName(from: string, to: string, ext: 'csv' | 'pdf'): string {
  return `stundenbuch-${from}_${to}.${ext}`;
}

/** CSV for German Excel: UTF-8 BOM, ";" separator, decimal comma, CRLF line endings. */
export function analysisToCsv(a: Analysis): string {
  const lines = [
    'Datum;Beginn;Ende;Stunden;Stundenlohn (EUR);Gehalt (EUR);Pro Kopf (EUR)',
    ...a.shifts.map((s) =>
      [
        shortDate(s.date),
        s.start,
        s.end,
        formatMinutesAsHours(shiftMinutes(s)),
        money(s.rateCents),
        money(shiftPay(s)),
        optionalMoney(perGuestOf(s)),
      ].join(';'),
    ),
    ['Summe', '', '', formatMinutesAsHours(a.minutes), '', money(a.cents), ''].join(';'),
  ];
  // The mean is not a sum, so it gets its own row (only when there is a value).
  if (a.perGuest !== null) lines.push(['Ø Pro Kopf', '', '', '', '', '', money(a.perGuest)].join(';'));
  return '﻿' + lines.join('\r\n');
}
