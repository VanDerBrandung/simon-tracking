import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { STORAGE_KEY, loadData, saveData } from './store';
import { addShift, emptyData } from '../domain/actions';

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
  keys() { return [...this.m.keys()]; }
}

let storage: MemoryStorage;
beforeEach(() => { storage = new MemoryStorage(); });
afterEach(() => vi.restoreAllMocks());
// Every start happens at a later time, so each copy would get its own key.
const tick = () => { let t = 1_700_000_000_000; vi.spyOn(Date, 'now').mockImplementation(() => (t += 1000)); };

test('storage key', () => {
  expect(STORAGE_KEY).toBe('stundenbuch:v1');
});

test('round trip', () => {
  const d = addShift(emptyData(), { date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 });
  saveData(d, storage);
  expect(loadData(storage)).toEqual(d);
});

test('empty storage gives emptyData', () => {
  expect(loadData(storage)).toEqual(emptyData());
});

test('a trinkgeld:v2 entry is neither read nor changed', () => {
  storage.setItem('trinkgeld:v2', '{"version":2,"shifts":[1]}');
  expect(loadData(storage)).toEqual(emptyData());
  saveData(emptyData(), storage);
  expect(storage.getItem('trinkgeld:v2')).toBe('{"version":2,"shifts":[1]}');
  expect(storage.keys().filter((k) => k.includes('corrupt'))).toEqual([]);
});

describe('unreadable data', () => {
  test.each(['{not json', '{"version":2}', '{"version":1,"shifts":[]}'])('%s is copied to a corrupt key', (raw) => {
    storage.setItem(STORAGE_KEY, raw);
    expect(loadData(storage)).toEqual(emptyData());
    const keys = storage.keys().filter((k) => k.startsWith('stundenbuch:v1:corrupt-'));
    expect(keys).toHaveLength(1);
    expect(storage.getItem(keys[0])).toBe(raw);
  });
});

test('unreadable data is copied only once across repeated starts', () => {
  tick();
  storage.setItem(STORAGE_KEY, '{not json');
  loadData(storage);
  loadData(storage);
  loadData(storage);
  expect(storage.keys().filter((k) => k.startsWith('stundenbuch:v1:corrupt-'))).toHaveLength(1);
});

test('a different unreadable content still gets its own copy', () => {
  tick();
  storage.setItem(STORAGE_KEY, '{not json');
  loadData(storage);
  storage.setItem(STORAGE_KEY, '{"version":2}');
  loadData(storage);
  expect(storage.keys().filter((k) => k.startsWith('stundenbuch:v1:corrupt-'))).toHaveLength(2);
});
