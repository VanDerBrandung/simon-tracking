import { useRef, useState } from 'preact/hooks';
import { isValidDraft, perGuestOf, type ShiftDraft } from '../domain/actions';
import { formatEuro } from '../domain/format';
import { parseDecimal } from '../domain/parse';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';
import { BackIcon } from '../components/Icons';
import { DateField } from '../components/DateField';
import { NumberField } from '../components/NumberField';
import { TimeField } from '../components/TimeField';

type Props = {
  initial: ShiftDraft;
  isNew: boolean;
  onSave: (x: ShiftDraft) => void;
  onCancel: () => void;
  onDelete?: () => void;
};

const formatRate = (euros: number) => formatEuro(Math.round(euros * 100));

export function ShiftForm({ initial, isNew, onSave, onCancel, onDelete }: Props) {
  const [draft, setDraft] = useState<ShiftDraft>(initial);
  const saved = useRef(false);
  const minutes = shiftMinutes(draft);
  const valid = isValidDraft(draft);
  const perGuest = perGuestOf(draft);
  const set = (patch: Partial<ShiftDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = () => {
    if (saved.current || !valid) return;
    saved.current = true;
    onSave(draft);
  };

  return (
    <>
      <div class="nav-bar">
        <button type="button" class="link" onClick={onCancel}>
          <BackIcon /> Abbrechen
        </button>
      </div>
      <header class="header compact">
        <h1>{isNew ? 'Neue Schicht' : 'Schicht bearbeiten'}</h1>
      </header>
      <div class="scroll">
        <div class="field">
          <label class="section-label" for="shift-date">Datum</label>
          <DateField id="shift-date" aria-label="Datum" value={draft.date} onCommit={(date) => set({ date })} />
        </div>
        <div class="time-pair">
          <div class="field">
            <label class="section-label" for="shift-start">Beginn</label>
            <TimeField id="shift-start" aria-label="Beginn" value={draft.start} onCommit={(start) => set({ start })} />
          </div>
          <div class="field">
            <label class="section-label" for="shift-end">Ende</label>
            <TimeField id="shift-end" aria-label="Ende" value={draft.end} onCommit={(end) => set({ end })} />
          </div>
        </div>
        <div class="field">
          <label class="section-label" for="shift-rate">Stundenlohn</label>
          <NumberField
            id="shift-rate"
            aria-label="Stundenlohn"
            class="input"
            value={draft.rateCents / 100}
            format={formatRate}
            parse={parseDecimal}
            onCommit={(euros) => set({ rateCents: Math.round(euros * 100) })}
          />
        </div>
        <div class="field">
          <label class="section-label" for="shift-per-guest">Pro Kopf</label>
          <NumberField
            optional
            id="shift-per-guest"
            aria-label="Pro Kopf"
            class="input"
            placeholder="–"
            value={perGuest === null ? null : perGuest / 100}
            format={formatRate}
            parse={parseDecimal}
            onCommit={(euros) => set({ perGuestCents: euros === null ? null : Math.round(euros * 100) })}
          />
          <p class="hint">Umsatz pro Gast laut Kasse. Kann leer bleiben und später ergänzt werden.</p>
        </div>
        <div class="total-card">
          <span class="label">Gehalt</span>
          <div class="total-input">{formatEuro(shiftPay(draft))}</div>
          {minutes > 0 ? (
            <small>{formatMinutesAsHours(minutes)} Std. × {formatEuro(draft.rateCents)}</small>
          ) : (
            <small class="check-label">Zeit prüfen</small>
          )}
        </div>
        {onDelete && (
          <button
            type="button"
            class="secondary-button wide danger-text"
            onClick={() => {
              if (confirm('Schicht löschen?')) onDelete();
            }}
          >
            Schicht löschen
          </button>
        )}
      </div>
      <div class="footer">
        <button type="button" class="primary-button" disabled={!valid} onClick={save}>Speichern</button>
      </div>
    </>
  );
}
