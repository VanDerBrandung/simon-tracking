import { useCallback, useRef, useState } from 'preact/hooks';
import type { AppData } from '../domain/types';
import { loadData, saveData } from './store';

/** Returns true when the change was saved (or there was nothing to save), false when saving failed. */
export type Update = (fn: (d: AppData) => AppData) => boolean;

/** App state backed by localStorage: every update is saved immediately. */
export function useAppData(): [AppData, Update] {
  const [data, setData] = useState<AppData>(() => loadData());
  const ref = useRef(data);
  const update = useCallback<Update>((fn) => {
    const next = fn(ref.current);
    if (next === ref.current) return true;
    ref.current = next;
    let saved = true;
    try {
      saveData(next);
    } catch {
      saved = false;
      alert('Speichern fehlgeschlagen. Die Änderung ist nur vorübergehend sichtbar; bitte Speicherplatz prüfen.');
    }
    setData(next);
    return saved;
  }, []);
  return [data, update];
}
