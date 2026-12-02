import { emptyData } from '../domain/actions';
import type { AppData } from '../domain/types';

export const STORAGE_KEY = 'stundenbuch:v1';

function isAppData(value: unknown): value is AppData {
  const v = value as AppData;
  return (
    !!v &&
    v.version === 1 &&
    !!v.settings &&
    typeof v.settings.hourlyRateCents === 'number' &&
    Array.isArray(v.shifts)
  );
}

/** Loads stored data. Unreadable data is copied to a corrupt key instead of being silently discarded. */
export function loadData(storage: Storage = localStorage): AppData {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return emptyData();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isAppData(parsed)) return parsed;
  } catch {
    // fall through to the corrupt copy
  }
  try {
    storage.setItem(`${STORAGE_KEY}:corrupt-${Date.now()}`, raw);
  } catch {
    // no room for the copy: the original stays under STORAGE_KEY until the next save
  }
  return emptyData();
}

export function saveData(data: AppData, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}
