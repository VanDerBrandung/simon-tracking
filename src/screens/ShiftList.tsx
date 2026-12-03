import type { AppData } from '../domain/types';
import { groupByMonth, perGuestOf } from '../domain/actions';
import { formatDate, formatEuro, formatMonth, perGuestSuffix } from '../domain/format';
import { shiftMinutes, shiftPay } from '../domain/pay';
import { formatMinutesAsHours } from '../domain/time';
import { backupDue, daysSince } from '../domain/backup';
import { getLastBackup } from '../storage/backupMeta';
import { ChevronIcon, PlusIcon } from '../components/Icons';

type Props = { data: AppData; onNew: () => void; onOpen: (id: string) => void; onBackup: () => void };

export function ShiftList({ data, onNew, onOpen, onBackup }: Props) {
  const groups = groupByMonth(data);
  const lastBackup = getLastBackup();
  const now = new Date();
  const due = backupDue(lastBackup, now, data.shifts.length > 0);

  return (
    <>
      <header class="header">
        <h1>Schichten</h1>
        <button type="button" class="round-button" aria-label="Neue Schicht" onClick={onNew}><PlusIcon /></button>
      </header>
      <div class="scroll">
        {due && (
          <button type="button" class="backup-banner" onClick={onBackup}>
            <span>{lastBackup ? `Letztes Backup vor ${daysSince(lastBackup, now)} Tagen` : 'Noch kein Backup'}</span>
            <strong>Jetzt sichern</strong>
          </button>
        )}
        {groups.length === 0 && (
          <div class="empty">
            <p>Noch keine Schichten.</p>
            <p class="muted">Tippe auf +, um eine Schicht anzulegen.</p>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.month} class="month">
            <div class="month-head">
              <div>
                <h2 class="section-label">{formatMonth(g.month)}</h2>
                <small class="muted">{g.shifts.length} {g.shifts.length === 1 ? 'Schicht' : 'Schichten'} · {formatMinutesAsHours(g.minutes)} Std.</small>
              </div>
              <strong class="amount">{formatEuro(g.cents)}</strong>
            </div>
            <ul class="card-list">
              {g.shifts.map((s) => (
                <li key={s.id} class="shift-row">
                  <button type="button" class="shift-card" onClick={() => onOpen(s.id)}>
                    <span class="shift-main">
                      <strong>{formatDate(s.date)}</strong>
                      <small>{s.start}–{s.end} · {formatMinutesAsHours(shiftMinutes(s))} Std.{perGuestSuffix(perGuestOf(s))}</small>
                    </span>
                    <span class="amount">{formatEuro(shiftPay(s))}</span>
                    <ChevronIcon />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
