import { useCallback, useRef, useState } from 'preact/hooks';
import type { AppData } from '../domain/types';
import { loadData, saveData } from './store';

export type Update = (fn: (d: AppData) => AppData) => void;

/** App state backed by localStorage: every update is saved immediately. */
export function useAppData(): [AppData, Update] {
  const [data, setData] = useState<AppData>(() => loadData());
  const ref = useRef(data);
  const update = useCallback<Update>((fn) => {
    const next = fn(ref.current);
    if (next === ref.current) return;
    ref.current = next;
    try {
      saveData(next);
    } catch {
      alert('Speichern fehlgeschlagen. Die Änderung ist nur vorübergehend sichtbar; bitte Speicherplatz prüfen.');
    }
    setData(next);
  }, []);
  return [data, update];
}
