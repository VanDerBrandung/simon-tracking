import type { Analysis } from '../domain/analytics';
import { perGuestOf } from '../domain/actions';
import { formatEuro, shortDate } from '../domain/format';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';

const loadLibs = () => Promise.all([import('jspdf'), import('jspdf-autotable')]);

/**
 * Warms the jsPDF chunks. Called when the export sheet opens so that the PDF can be
 * built and handed to the iOS share sheet quickly, while the tap still counts as a user gesture.
 */
export async function preloadPdfLibs(): Promise<void> {
  await loadLibs();
}

/** Builds the period PDF (A4, monochrome, table over as many pages as needed). jsPDF is loaded on demand. */
export async function analysisToPdf(a: Analysis): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await loadLibs();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  // jsPDF's standard fonts can't render U+00A0 reliably; use a normal space.
  const euro = (cents: number) => formatEuro(cents).replace(/ /g, ' ');
  const count = a.shifts.length;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Stundenbuch', 20, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`${shortDate(a.from)} – ${shortDate(a.to)}`, 20, 35);
  doc.text(
    `${count} ${count === 1 ? 'Schicht' : 'Schichten'} · ${formatMinutesAsHours(a.minutes)} Stunden · ${euro(a.cents)}`,
    20,
    41,
  );

  autoTable(doc, {
    startY: 50,
    margin: { left: 20, right: 20 },
    head: [['Datum', 'Zeit', 'Stunden', 'Stundenlohn', 'Gehalt', 'Pro Kopf']],
    body: a.shifts.map((s) => {
      const perGuest = perGuestOf(s);
      return [
        shortDate(s.date),
        `${s.start}–${s.end}`,
        formatMinutesAsHours(shiftMinutes(s)),
        euro(s.rateCents),
        euro(shiftPay(s)),
        perGuest === null ? '' : euro(perGuest),
      ];
    }),
    foot: [['Summe', '', formatMinutesAsHours(a.minutes), '', euro(a.cents), a.perGuest === null ? '' : `Ø ${euro(a.perGuest)}`]],
    showFoot: 'lastPage',
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 11, textColor: 20, cellPadding: 2.5 },
    headStyles: { fontStyle: 'bold', lineWidth: { bottom: 0.4 }, lineColor: 20 },
    footStyles: { fontStyle: 'bold', lineWidth: { top: 0.4 }, lineColor: 20 },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    didParseCell: (data) => {
      if (data.section !== 'body' && data.column.index > 1) data.cell.styles.halign = 'right';
    },
  });

  return doc.output('blob');
}
