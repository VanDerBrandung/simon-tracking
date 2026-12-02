import { setHourlyRate } from '../domain/actions';
import { formatEuro } from '../domain/format';
import { parseDecimal } from '../domain/parse';
import type { AppData } from '../domain/types';
import type { Update } from '../storage/useAppData';
import { BackupPanel } from '../components/BackupPanel';
import { NumberField } from '../components/NumberField';

const formatRate = (euros: number) => formatEuro(Math.round(euros * 100));

export function Settings({ data, update }: { data: AppData; update: Update }) {
  return (
    <>
      <header class="header">
        <h1>Einstellungen</h1>
      </header>
      <div class="scroll">
        <div class="field">
          <label class="section-label" for="default-rate">Stundenlohn</label>
          <NumberField
            id="default-rate"
            aria-label="Stundenlohn"
            class="input"
            value={data.settings.hourlyRateCents / 100}
            format={formatRate}
            parse={parseDecimal}
            onCommit={(euros) => update((d) => setHourlyRate(d, Math.round(euros * 100)))}
          />
          <p class="hint">Gilt für neue Schichten. Bestehende bleiben unverändert.</p>
        </div>
        <BackupPanel data={data} update={update} />
      </div>
    </>
  );
}
