import { useEffect, useRef } from 'preact/hooks';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import type { Bucket } from '../domain/analytics';
import { formatEuro, formatPerGuest } from '../domain/format';
import { formatMinutesAsHours } from '../domain/time';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

export type Metric = 'minutes' | 'cents' | 'perGuest';

const TEXT = '#E7E5E0';
const MUTED = '#9A9893';
const GRID = '#262626';
const FONT = "Montserrat, Jost, 'Avenir Next', system-ui, sans-serif";
const EMPTY_PER_GUEST_MAX = 5000; // 50 €: y-axis range when no bucket has a per-guest value

function formatValue(metric: Metric, v: number): string {
  if (metric === 'perGuest') return formatPerGuest(v);
  return metric === 'cents' ? formatEuro(v) : `${formatMinutesAsHours(v)} Std.`;
}

/** Axis tick: compact values (whole euros / hours). */
function formatTick(metric: Metric, v: number): string {
  return metric === 'minutes' ? formatMinutesAsHours(v) : `${Math.round(v / 100)} €`;
}

/** Y-axis step in minutes: a "nice" whole number of hours giving at most four intervals. */
export function hourStepMinutes(maxMinutes: number): number {
  const maxHours = maxMinutes / 60;
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((h) => maxHours / h <= 4) ?? 1000;
  return step * 60;
}

export function HoursChart({ buckets, metric }: { buckets: Bucket[]; metric: Metric }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart<'bar', (number | null)[]> | null>(null);
  const metricRef = useRef<Metric>(metric);
  metricRef.current = metric;

  useEffect(() => {
    if (!canvas.current) return;
    const c = new Chart(canvas.current, {
      type: 'bar',
      data: { labels: [], datasets: [{ data: [], backgroundColor: TEXT, hoverBackgroundColor: TEXT, borderRadius: 4, borderSkipped: 'bottom', barPercentage: 0.7, categoryPercentage: 0.9 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        // Tapping anywhere in a column (also an empty one) shows its tooltip.
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            grid: { display: false },
            border: { color: GRID },
            ticks: { color: MUTED, font: { family: FONT, size: 11 }, autoSkip: true, maxRotation: 0 },
          },
          y: {
            beginAtZero: true,
            grid: { color: GRID },
            border: { display: false },
            ticks: { color: MUTED, font: { family: FONT, size: 11 }, maxTicksLimit: 5, callback: (v) => formatTick(metricRef.current, Number(v)) },
          },
        },
        plugins: {
          tooltip: {
            backgroundColor: '#232323',
            borderColor: GRID,
            borderWidth: 1,
            titleColor: TEXT,
            bodyColor: TEXT,
            titleFont: { family: FONT, weight: 600 },
            bodyFont: { family: FONT },
            displayColors: false,
            // Chart.js still picks a null bar on tap (mode 'index'); an empty bucket must not read as 0 €.
            filter: (item) => item.raw != null,
            callbacks: { label: (item) => formatValue(metricRef.current, Number(item.raw)) },
          },
        },
      },
    });
    chart.current = c;
    return () => {
      c.destroy();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    c.data.labels = buckets.map((b) => b.label);
    // Per guest: a bucket without values has no bar (null), it must not look like 0 €.
    const values = buckets.map((b) => b[metric]);
    c.data.datasets[0].data = values;
    // Hours: whole-hour ticks (3,33 h would be unreadable). Euros: automatic.
    const y = c.options.scales!.y as { suggestedMax?: number; ticks: { stepSize?: number } };
    y.ticks.stepSize = metric === 'minutes' ? hourStepMinutes(Math.max(0, ...values.map((v) => v ?? 0))) : undefined;
    // Without any per-guest value Chart.js would use 0..1 cents, i.e. a column of "0 €" ticks.
    y.suggestedMax = metric === 'perGuest' && values.every((v) => v === null) ? EMPTY_PER_GUEST_MAX : undefined;
    c.update('none');
  });

  const summary = buckets
    .flatMap((b) => {
      const v = b[metric];
      // Hours and pay: empty buckets are 0 and skipped. Per guest: null is empty, a real 0 € counts.
      return v !== null && (metric === 'perGuest' || v > 0) ? [`${b.label}: ${formatValue(metric, v)}`] : [];
    })
    .join(', ');

  return (
    <div class="chart-box" style={{ height: '220px' }}>
      <canvas ref={canvas} role="img" aria-label={summary || 'Keine Werte im Zeitraum'} />
    </div>
  );
}
