import { useEffect, useState } from 'preact/hooks';
import type { Analysis } from '../domain/analytics';
import { shortDate } from '../domain/format';
import { analysisToCsv, exportFileName } from '../export/csv';
import { analysisToPdf, preloadPdfLibs } from '../export/pdf';
import { shareOrDownload } from '../export/share';

export function ExportSheet({ analysis, onClose }: { analysis: Analysis; onClose: () => void }) {
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);

  useEffect(() => {
    preloadPdfLibs().catch(() => {});
  }, []);

  async function run(kind: 'csv' | 'pdf') {
    setBusy(kind);
    try {
      const blob = kind === 'csv'
        ? new Blob([analysisToCsv(analysis)], { type: 'text/csv;charset=utf-8' })
        : await analysisToPdf(analysis);
      await shareOrDownload(blob, exportFileName(analysis.from, analysis.to, kind));
      onClose();
    } catch (err) {
      alert(`Export fehlgeschlagen: ${(err as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div class="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <button type="button" class="sheet-dismiss" aria-label="Schließen" onClick={onClose} />
      <div class="sheet">
        <h2 id="export-title">Zeitraum exportieren</h2>
        <p class="muted">{shortDate(analysis.from)} – {shortDate(analysis.to)}</p>
        <button type="button" class="sheet-option" disabled={busy !== null} onClick={() => run('csv')}>
          <span class="badge">CSV</span>
          <span><strong>{busy === 'csv' ? 'Wird erstellt …' : 'Als CSV'}</strong><small>Für Excel</small></span>
        </button>
        <button type="button" class="sheet-option" disabled={busy !== null} onClick={() => run('pdf')}>
          <span class="badge">PDF</span>
          <span><strong>{busy === 'pdf' ? 'Wird erstellt …' : 'Als PDF'}</strong><small>Übersicht zum Weiterleiten oder Ablegen</small></span>
        </button>
      </div>
    </div>
  );
}
