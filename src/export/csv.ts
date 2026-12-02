import type { Analysis } from '../domain/analytics';
import { shortDate } from '../domain/format';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';

const money = (cents: number) =>
  new Intl.NumberFormat('de-DE', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);

export function exportFileName(from: string, to: string, ext: 'csv' | 'pdf'): string {
  return `stundenbuch-${from}_${to}.${ext}`;
}

/** CSV for German Excel: UTF-8 BOM, ";" separator, decimal comma, CRLF line endings. */
export function analysisToCsv(a: Analysis): string {
  const lines = [
    'Datum;Beginn;Ende;Stunden;Stundenlohn (EUR);Gehalt (EUR)',
    ...a.shifts.map((s) =>
      [
        shortDate(s.date),
        s.start,
        s.end,
        formatMinutesAsHours(shiftMinutes(s)),
        money(s.rateCents),
        money(shiftPay(s)),
      ].join(';'),
    ),
    ['Summe', '', '', formatMinutesAsHours(a.minutes), '', money(a.cents)].join(';'),
  ];
  return '﻿' + lines.join('\r\n');
}
