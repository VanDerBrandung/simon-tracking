import { isIsoDate, isValidDraft } from './actions';
import type { AppData, Settings, Shift } from './types';

const APP = 'stundenbuch';
const KIND = 'backup';
const VERSION = 1;
const DAY_MS = 24 * 60 * 60 * 1000;
export const BACKUP_REMINDER_DAYS = 14;

export type MergeSummary = {
  shifts: { added: number; updated: number; unchanged: number };
  rate: { from: number; to: number } | null;
};

export type ParseResult = { ok: true; data: AppData } | { ok: false; error: string };

export function createBackup(d: AppData, now: Date): string {
  return JSON.stringify({ app: APP, kind: KIND, version: VERSION, exportedAt: now.toISOString(), data: d }, null, 2);
}

export function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `stundenbuch-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Exactly the format of `toISOString()`, so plain string comparison orders timestamps correctly. */
function isTimestamp(v: unknown): v is string {
  if (!isStr(v) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)) return false;
  const t = new Date(v);
  return !Number.isNaN(t.getTime()) && t.toISOString() === v;
}

/** Returns a copy with known fields only, or null when anything is invalid. */
function readShift(v: unknown): Shift | null {
  if (!isObj(v)) return null;
  const { id, date, start, end, rateCents, perGuestCents, createdAt, updatedAt } = v;
  if (!isStr(id) || id === '' || !isStr(date) || !isStr(start) || !isStr(end)) return null;
  if (typeof rateCents !== 'number' || !isTimestamp(createdAt) || !isTimestamp(updatedAt)) return null;
  if (perGuestCents !== undefined && perGuestCents !== null && typeof perGuestCents !== 'number') return null;
  const draft = { date, start, end, rateCents, ...(perGuestCents === undefined ? {} : { perGuestCents }) };
  if (!isIsoDate(date) || !isValidDraft(draft)) return null;
  return { id, ...draft, createdAt, updatedAt };
}

function readSettings(v: unknown): Settings | null {
  if (!isObj(v)) return null;
  const { hourlyRateCents, updatedAt } = v;
  if (typeof hourlyRateCents !== 'number' || !Number.isInteger(hourlyRateCents) || hourlyRateCents < 0) return null;
  if (updatedAt !== null && !isTimestamp(updatedAt)) return null;
  return { hourlyRateCents, updatedAt };
}

const bad = (error: string): ParseResult => ({ ok: false, error });

/** Reads a backup file. Anything that is not a complete Stundenbuch backup is rejected. */
export function parseBackup(text: string): ParseResult {
  let env: unknown;
  try {
    env = JSON.parse(text);
  } catch {
    return bad('Die Datei ist kein Stundenbuch-Backup (kein gültiges JSON).');
  }
  if (!isObj(env) || env.app !== APP || env.kind !== KIND) {
    return bad('Die Datei ist kein Stundenbuch-Backup.');
  }
  if (env.version !== VERSION) {
    return bad('Dieses Backup stammt aus einer anderen App-Version und kann nicht importiert werden.');
  }
  const d = env.data;
  if (!isObj(d) || d.version !== VERSION || d.settings === undefined || !Array.isArray(d.shifts)) {
    return bad('Das Backup ist unvollständig.');
  }
  const settings = readSettings(d.settings);
  const shifts = d.shifts.map(readShift);
  if (!settings || shifts.some((s) => s === null)) {
    return bad('Das Backup enthält beschädigte Einträge.');
  }
  return { ok: true, data: { version: 1, settings, shifts: shifts as Shift[] } };
}

/**
 * Merges a backup into the local data, matching only by id. New ids are added;
 * for shifts present on both sides the later `updatedAt` wins. The settings with
 * the later `updatedAt` win; a never-changed (null) side always loses.
 */
export function mergeBackup(local: AppData, incoming: AppData): { data: AppData; summary: MergeSummary } {
  const incomingById = new Map<string, Shift>();
  for (const s of incoming.shifts) if (!incomingById.has(s.id)) incomingById.set(s.id, s);

  let updated = 0;
  let unchanged = 0;
  const seen = new Set<string>();
  const shifts = local.shifts.map((s) => {
    seen.add(s.id);
    const other = incomingById.get(s.id);
    if (!other) return s;
    if (other.updatedAt > s.updatedAt) {
      updated += 1;
      return other;
    }
    unchanged += 1;
    return s;
  });
  const fresh = [...incomingById.values()].filter((s) => !seen.has(s.id));

  const theirs = incoming.settings;
  const takeSettings = theirs.updatedAt !== null && (local.settings.updatedAt === null || theirs.updatedAt > local.settings.updatedAt);
  const settings = takeSettings ? theirs : local.settings;
  const rate = settings.hourlyRateCents !== local.settings.hourlyRateCents
    ? { from: local.settings.hourlyRateCents, to: settings.hourlyRateCents }
    : null;

  return {
    data: { ...local, settings, shifts: [...shifts, ...fresh] },
    summary: { shifts: { added: fresh.length, updated, unchanged }, rate },
  };
}

export function daysSince(lastIso: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(lastIso).getTime()) / DAY_MS);
}

/** A backup is due when there is something to lose and none was made in the last 14 days. */
export function backupDue(lastIso: string | null, now: Date, hasShifts: boolean): boolean {
  if (!hasShifts) return false;
  if (lastIso === null) return true;
  const days = daysSince(lastIso, now);
  return Number.isNaN(days) || days >= BACKUP_REMINDER_DAYS;
}
