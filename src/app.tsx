import { Suspense, lazy } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { addShift, deleteShift, draftOf, newDraft, updateShift } from './domain/actions';
import { saveBackup } from './export/backupFile';
import { useAppData } from './storage/useAppData';
import { TabBar, type Tab } from './components/TabBar';
import { ShiftForm } from './screens/ShiftForm';
import { Settings } from './screens/Settings';
import { ShiftList } from './screens/ShiftList';

// Chart.js (and the export sheet) load only with this tab.
const Analytics = lazy(() => import('./screens/Analytics').then((m) => ({ default: m.Analytics })));

type View = { tab: Tab } | { screen: 'shift'; id: string | null };

export function App() {
  const [data, update] = useAppData();
  const [view, setView] = useState<View>({ tab: 'shifts' });
  // Re-render the shift list after a backup so the reminder disappears.
  const [, setBackupTick] = useState(0);
  const backingUp = useRef(false);
  const backToList = () => setView({ tab: 'shifts' });

  if ('screen' in view) {
    const { id } = view;
    const existing = id === null ? undefined : data.shifts.find((s) => s.id === id);
    // A shift id that no longer exists falls through to the list.
    if (id === null || existing) {
      return (
        <div class="screen">
          <ShiftForm
            key={id ?? 'new'}
            initial={existing ? draftOf(existing) : newDraft(data, new Date())}
            isNew={id === null}
            onSave={(draft) => {
              update((d) => (id === null ? addShift(d, draft) : updateShift(d, id, draft)));
              backToList();
            }}
            onCancel={backToList}
            onDelete={
              id === null
                ? undefined
                : () => {
                    update((d) => deleteShift(d, id));
                    backToList();
                  }
            }
          />
        </div>
      );
    }
  }

  const tab = 'tab' in view ? view.tab : 'shifts';
  return (
    <div class="screen">
      {tab === 'shifts' ? (
        <ShiftList
          data={data}
          onNew={() => setView({ screen: 'shift', id: null })}
          onOpen={(id) => setView({ screen: 'shift', id })}
          onBackup={() => {
            if (backingUp.current) return;
            backingUp.current = true;
            saveBackup(data)
              .then((saved) => {
                if (saved) setBackupTick((n) => n + 1);
              })
              .catch((err: Error) => alert(`Backup fehlgeschlagen: ${err.message}`))
              .finally(() => {
                backingUp.current = false;
              });
          }}
        />
      ) : tab === 'settings' ? (
        <Settings data={data} update={update} />
      ) : (
        <Suspense fallback={<div class="scroll" />}>
          <Analytics data={data} />
        </Suspense>
      )}
      <TabBar active={tab} onSelect={(t) => setView({ tab: t })} />
    </div>
  );
}
