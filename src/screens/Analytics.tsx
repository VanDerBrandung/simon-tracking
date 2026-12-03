import { useMemo, useState } from 'preact/hooks';
import type { AppData } from '../domain/types';
import { analyze, periodRange, type PeriodPreset } from '../domain/analytics';
import { perGuestOf } from '../domain/actions';
import { formatDate, formatEuro, perGuestSuffix, shortDate, todayIso } from '../domain/format';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';
import { DateField } from '../components/DateField';
import { ExportSheet } from '../components/ExportSheet';
import { HoursChart, type Metric } from '../components/HoursChart';
import { Segmented } from '../components/Segmented';

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: 'thisMonth', label: 'Dieser Monat' },
  { value: 'lastMonth', label: 'Letzter Monat' },
  { value: 'thisYear', label: 'Dieses Jahr' },
  { value: 'custom', label: 'Eigener' },
];

const METRICS: { value: Metric; label: string }[] = [
  { value: 'minutes', label: 'Stunden' },
  { value: 'cents', label: 'Gehalt' },
  { value: 'perGuest', label: 'Pro Kopf' },
];

export function Analytics({ data }: { data: AppData }) {
  const today = todayIso();
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const [custom, setCustom] = useState(() => periodRange('thisMonth', today));
  const [metric, setMetric] = useState<Metric>('minutes');
  const [exporting, setExporting] = useState(false);

  const range = useMemo(() => periodRange(preset, today, custom), [preset, today, custom]);
  const analysis = useMemo(() => analyze(data, range.from, range.to), [data, range.from, range.to]);
  const empty = analysis.shifts.length === 0;

  return (
    <>
      <header class="header">
        <div>
          <span class="eyebrow">{shortDate(range.from)} – {shortDate(range.to)}</span>
          <h1>Auswertung</h1>
        </div>
        <button type="button" class="link strong" disabled={empty} onClick={() => setExporting(true)}>Exportieren</button>
      </header>
      <div class="scroll">
        <div class="field">
          <Segmented<PeriodPreset> label="Zeitraum" compact value={preset} onChange={setPreset} options={PERIODS} />
          {preset === 'custom' && (
            <div class="time-pair">
              <div class="field">
                <span class="section-label">Von</span>
                <DateField aria-label="Von" value={custom.from} onCommit={(from) => setCustom((c) => ({ ...c, from }))} />
              </div>
              <div class="field">
                <span class="section-label">Bis</span>
                <DateField aria-label="Bis" value={custom.to} onCommit={(to) => setCustom((c) => ({ ...c, to }))} />
              </div>
            </div>
          )}
        </div>

        {empty ? (
          <p class="empty muted">Keine Schichten in diesem Zeitraum</p>
        ) : (
          <>
            <dl class="kpi-grid">
              <div class="kpi"><dt>Stunden</dt><dd>{formatMinutesAsHours(analysis.minutes)}</dd></div>
              <div class="kpi"><dt>Gehalt</dt><dd>{formatEuro(analysis.cents)}</dd></div>
              <div class="kpi"><dt>Schichten</dt><dd>{analysis.shifts.length}</dd></div>
              <div class="kpi"><dt>Ø Std.</dt><dd>{formatMinutesAsHours(analysis.avgMinutes)}</dd></div>
              <div class="kpi wide">
                <dt>Ø Pro Kopf</dt>
                <dd>{analysis.perGuest === null ? '–' : formatEuro(analysis.perGuest)}</dd>
                <small class="muted">
                  aus {analysis.perGuestCount} von {analysis.shifts.length} {analysis.shifts.length === 1 ? 'Schicht' : 'Schichten'}
                </small>
              </div>
            </dl>

            <section class="field">
              <h2 class="section-label">Verlauf</h2>
              <Segmented<Metric> label="Kennzahl" value={metric} onChange={setMetric} options={METRICS} />
              <div class="group chart-group">
                <HoursChart buckets={analysis.buckets} metric={metric} />
              </div>
            </section>

            <section class="field">
              <h2 class="section-label">Wochentage</h2>
              <ul class="group">
                {analysis.weekdays.map((w) => (
                  <li key={w.key} class="entry-line weekday-row">
                    <span class="name">{w.label}</span>
                    <span class="count">{w.shifts}</span>
                    <span class="hours">{formatMinutesAsHours(w.minutes)} Std.</span>
                  </li>
                ))}
              </ul>
              <p class="hint">Schichten und Stunden je Wochentag, nach Beginn der Schicht.</p>
            </section>

            <section class="field">
              <h2 class="section-label">Schichten im Zeitraum</h2>
              <ul class="group">
                {analysis.shifts.map((s) => (
                  <li key={s.id} class="entry-line period-shift">
                    <span class="shift-main">
                      <strong>{formatDate(s.date)}</strong>
                      <small>{s.start}–{s.end} · {formatMinutesAsHours(shiftMinutes(s))} Std.{perGuestSuffix(perGuestOf(s))}</small>
                    </span>
                    <span class="amount">{formatEuro(shiftPay(s))}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
      {exporting && <ExportSheet analysis={analysis} onClose={() => setExporting(false)} />}
    </>
  );
}
