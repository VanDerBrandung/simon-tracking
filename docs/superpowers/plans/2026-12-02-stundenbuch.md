# Stundenbuch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline iPhone PWA in which Simon records his own shifts, sees his pay, analyses when he worked how much, exports periods and backs up his data.

**Architecture:** Same three layers as Schichtbuch: pure domain functions, thin `localStorage` module, thin Preact screens that change data only through `update(d => action(d, …))`. Build, deploy, styles and input components are copied from the template; data model, shift form and analysis are new.

**Tech Stack:** Vite 8, TypeScript strict, Preact 11, vite-plugin-pwa, Chart.js 4, jsPDF + autotable, Vitest, Testing Library.

**Spec:** [docs/superpowers/specs/2026-12-02-stundenbuch-design.md](../specs/2026-12-02-stundenbuch-design.md)

**Template (called `REF` below):** `https://github.com/VanDerBrandung/simon-trinkgeld` at `f76413d` (`main`). Clone it outside the repo. Don't use or change `C:\Projects\simon-trinkgeld`, it is outdated.

## Global Constraints

- Base path `/simon-tracking/`. Manifest `name` and `short_name`: `Stundenbuch`. Colours `#0B0B0B`.
- Storage keys: `stundenbuch:v1`, `stundenbuch:lastBackupAt`, `stundenbuch:v1:corrupt-<ts>`. No `trinkgeld:` key anywhere in `src/`.
- Money is integer cents. Default rate `2500`. First-ever times `22:00`–`06:00`. Reminder after 14 days.
- German UI; code, docs, commits in English. No breaks, tips, people, positions.
- No new dependencies beyond the template's; `sortablejs` and `@types/sortablejs` are dropped.
- Chart.js and jsPDF must not be in the main chunk.
- Tests run in `node` by default; DOM tests start with `// @vitest-environment jsdom`.
- Work on `dev`; commit locally with the noreply identity set in the repo; don't push.

## Review Focus

1. Cleared native date or time picker (iOS yields `""`) → the field reverts, nothing invalid is saved. (Task 5)
2. Saving fails (quota, private mode) → the user sees an error and the shift stays in memory. (Task 2)
3. "Speichern" tapped twice quickly → exactly one shift. (Task 5)
4. Custom range reversed or spanning decades → read the other way round; the chart stays bounded. (Task 3)
5. Backup with well-formed JSON but impossible values (`2026-02-30`, `25:00`, negative rate) → rejected, nothing changed. (Task 4)

## File Structure

| Path | Responsibility |
| --- | --- |
| `src/domain/types.ts` | `Shift`, `Settings`, `AppData` |
| `src/domain/time.ts`, `format.ts`, `parse.ts` | Copied; `format.ts` gains month labels |
| `src/domain/pay.ts` | Minutes and pay per shift, sums |
| `src/domain/actions.ts` | Drafts, shift CRUD, default rate, month groups |
| `src/domain/analytics.ts` | Periods, buckets, weekdays |
| `src/domain/backup.ts` | Envelope, validation, merge, reminder rule |
| `src/storage/` | `store.ts`, `useAppData.ts`, `backupMeta.ts` |
| `src/export/` | `csv.ts`, `pdf.ts`, `share.ts`, `backupFile.ts` |
| `src/components/` | `TimeField`, `DateField`, `NumberField`, `Segmented`, `TabBar`, `Icons`, `BackupPanel`, `ExportSheet`, `HoursChart` |
| `src/screens/` | `ShiftList`, `ShiftForm`, `Analytics`, `Settings` |

---

### Task 1: Scaffold, shared parts, icons

**Files:**
- Copy from `REF` unchanged: `.github/workflows/deploy.yml`, `.gitignore`, `tsconfig.json`, `src/main.tsx`, `src/domain/{time,parse}{,.test}.ts`, `src/export/share{,.test}.ts`, `src/components/{NumberField,TimeField,Segmented}{,.test}.tsx`
- Copy and adapt: `package.json`, `package-lock.json`, `vite.config.ts`, `index.html`, `src/styles.css`, `src/components/{Icons,TabBar,TabBar.test}.tsx`
- Create: `src/app.tsx`, `public/{apple-touch-icon,icon-192,icon-512,icon-maskable-512}.png`

**Interfaces:**
- Produces: `type Tab = 'shifts' | 'analytics' | 'settings'`; `TabBar({ active, onSelect })`; `parseTime`, `durationMinutes`, `needsCheck`, `formatMinutesAsHours`; `parseEuroToCents`; `shareOrDownload(blob, fileName): Promise<'shared'|'downloaded'|'cancelled'>`.

- [ ] **Step 1:** Copy the files. Adapt: package name `simon-tracking`, without sortablejs; `base` `/simon-tracking/`; manifest name, short name and description `Eigene Schichten, Stunden und Gehalt im Blick`; `index.html` title, apple title and touch-icon path; tab `team` → `settings` in `TabBar` and its test. In `styles.css` drop `.team-row`, `.drag-*`, `.check*` rows, `.matrix*`, `.position-select`, `.select-wrap`, `.add-row`. In `Icons` drop the icons without a use at the end of Task 8.
- [ ] **Step 2:** Icons from `assets/icon-source.webp` (1114×1411, transparent): crop `(0,0,1114,1114)`, scale 0.96 bottom-aligned and centred on `rgb(231,229,224)`; sizes 180, 192, 512. Maskable 512: same crop at scale 0.78, bottom-aligned. No alpha in the output.
- [ ] **Step 3:** Minimal `App` that renders `.screen` with `TabBar` and an empty `.scroll`.
- [ ] **Step 4:** `npm install`, `npm test`, `npm run build` → all pass; `dist/manifest.webmanifest` has `"start_url":"/simon-tracking/"`; `grep -ri "trinkgeld\|schichtbuch" src index.html vite.config.ts package.json` prints nothing.
- [ ] **Step 5:** Commit `chore: scaffold vite preact pwa with pages deploy`.

### Task 2: Domain core and storage

**Files:** Create `src/domain/{types,pay,actions,format}.ts`, `src/storage/{store,useAppData}.ts`, each with a test (`useAppData.test.tsx` in jsdom). `format.ts` and its test start from `REF`.

**Interfaces:**
- Produces: the spec's types, plus
  - `pay.ts`: `payCents(minutes: number, rateCents: number): number`; `shiftMinutes(s: {start: string; end: string}): number`; `shiftPay(s: {start: string; end: string; rateCents: number}): number`; `sumShifts(shifts: Shift[]): { minutes: number; cents: number }`
  - `actions.ts`: `DEFAULT_RATE_CENTS`, `DEFAULT_TIMES`; `type ShiftDraft = Pick<Shift, 'date'|'start'|'end'|'rateCents'>`; `emptyData(): AppData`; `newDraft(d: AppData, now: Date): ShiftDraft`; `isIsoDate(s: string): boolean`; `isValidDraft(x: ShiftDraft): boolean`; `addShift(d, draft, now?: Date): AppData`; `updateShift(d, id: string, draft, now?: Date): AppData`; `deleteShift(d, id): AppData`; `setHourlyRate(d, cents: number, now?: Date): AppData`; `sortedShifts(d): Shift[]` (newest first); `groupByMonth(d): { month: string; minutes: number; cents: number; shifts: Shift[] }[]`
  - `format.ts`: adds `formatMonth('2026-12'): 'Dezember 2026'`, `shortDate('2026-12-01'): '01.12.2026'`
  - `store.ts`: `STORAGE_KEY`, `loadData(storage?)`, `saveData(data, storage?)`; `useAppData(): [AppData, Update]`, `type Update = (fn: (d: AppData) => AppData) => void`

- [ ] **Step 1:** Write failing tests:

```ts
// pay
expect(payCents(480, 2500)).toBe(20000);
expect(payCents(465, 2500)).toBe(19375);
expect(payCents(1, 2500)).toBe(42);              // 41.67 rounds
expect(payCents(0, 2500)).toBe(0);
expect(shiftPay({ start: '22:00', end: '06:00', rateCents: 2500 })).toBe(20000);
// three 1-minute shifts at 25 €: sum of rounded values, not round(3 min)
expect(sumShifts([m1, m1, m1])).toEqual({ minutes: 3, cents: 126 });

// actions
expect(emptyData()).toEqual({ version: 1, settings: { hourlyRateCents: 2500, updatedAt: null }, shifts: [] });
expect(newDraft(emptyData(), new Date(2026, 11, 2, 9))).toEqual({ date: '2026-12-01', start: '22:00', end: '06:00', rateCents: 2500 });
expect(newDraft(emptyData(), new Date(2026, 11, 2, 12)).date).toBe('2026-12-02');
// newDraft takes times from the shift with the latest createdAt, but the rate from settings
// setHourlyRate(d, 3000): settings change with updatedAt, existing shifts keep rateCents 2500
// setHourlyRate with the current value, NaN or a negative value returns the same object
// addShift / updateShift with start === end, date '' or '2026-02-30', negative or fractional rate return the same object
// updateShift keeps id and createdAt, bumps updatedAt
// groupByMonth: months descending; a 2026-11-30 22:00–06:00 shift belongs to '2026-11'; group cents equal the sum of its shifts

// store
expect(STORAGE_KEY).toBe('stundenbuch:v1');
// round trip; empty storage → emptyData(); a 'trinkgeld:v2' entry is neither read nor changed
// '{not json', {"version":2}, {"version":1,"shifts":[]} → emptyData() and raw copied to 'stundenbuch:v1:corrupt-…'

// useAppData (jsdom): two update() calls in one tick both apply;
// when localStorage.setItem throws: alert called with /Speichern fehlgeschlagen/ and the new data is still returned
```

- [ ] **Step 2:** `npx vitest run src/domain src/storage` → new tests fail (modules missing).
- [ ] **Step 3:** Implement. `payCents` = `Math.round(minutes * rateCents / 60)`. `useAppData` keeps the current data in a ref, computes the next value outside the state setter, saves in try/catch.
- [ ] **Step 4:** Same command → pass; `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit `feat: shifts with pay, default rate and local persistence`.

### Task 3: Analytics domain

**Files:** Create `src/domain/analytics.ts`, `analytics.test.ts`. Month helpers come from `REF`.

**Interfaces:**
- Consumes: `shiftMinutes`, `shiftPay`, `sumShifts`.
- Produces: `type PeriodPreset = 'thisMonth'|'lastMonth'|'thisYear'|'custom'`; `periodRange(preset, today: string, custom?: {from: string; to: string}): {from: string; to: string}` (a reversed custom range is swapped here); `type Bucket = { key: string; label: string; shifts: number; minutes: number; cents: number }`; `type Analysis = { from: string; to: string; shifts: Shift[]; minutes: number; cents: number; avgMinutes: number; granularity: 'day'|'month'; buckets: Bucket[]; weekdays: Bucket[] }`; `analyze(d: AppData, from: string, to: string): Analysis`. `shifts` ascending by date, then start.

- [ ] **Step 1:** Write failing tests:

```ts
expect(periodRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
expect(periodRange('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
expect(periodRange('thisYear', '2026-12-02')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
expect(periodRange('custom', '2026-12-02', { from: '2026-12-31', to: '2026-12-01' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
// December 2026: granularity 'day', 31 buckets, first { key: '2026-12-01', label: '01.12.' }, empty days 0
// 32 days: 'month'; the year 2026: 12 buckets, labels 'Jan 26' … 'Dez 26'
// '0001-01-01'–'2026-12-31' with shifts only in Nov and Dec 2026: 2 buckets (ranges over 24 months are clipped to first…last shift month)
// same range without shifts: 0 buckets
// weekdays: 7 entries labelled Mo…So; a shift on 2026-12-01 counts for 'Di' although it ends on Wednesday
// both range ends inclusive; bucket and weekday cents each add up to analysis.cents
// avgMinutes = Math.round(minutes / shifts.length), 0 without shifts
```

- [ ] **Step 2:** Run `npx vitest run src/domain/analytics.test.ts` → fails.
- [ ] **Step 3:** Implement with string/`Date.UTC` maths only, no local-time `Date`.
- [ ] **Step 4:** Run again → pass.
- [ ] **Step 5:** Commit `feat: analytics by period, day, month and weekday`.

### Task 4: Backup domain and file

**Files:** Create `src/domain/backup{,.test}.ts`, `src/storage/backupMeta{,.test}.ts`, `src/export/backupFile.ts` (from `REF`, key `stundenbuch:lastBackupAt`).

**Interfaces:**
- Produces: `createBackup(d, now): string`; `backupFileName(now): string`; `parseBackup(text): { ok: true; data: AppData } | { ok: false; error: string }`; `type MergeSummary = { shifts: { added: number; updated: number; unchanged: number }; rate: { from: number; to: number } | null }`; `mergeBackup(local, incoming): { data: AppData; summary: MergeSummary }`; `daysSince(iso, now)`; `backupDue(lastIso, now, hasShifts)`; `getLastBackup()`, `setLastBackup(iso)`; `saveBackup(d, now?): Promise<boolean>`.

- [ ] **Step 1:** Write failing tests:

```ts
expect(backupFileName(new Date(2026, 11, 2))).toBe('stundenbuch-backup-2026-12-02.json');
// parseBackup(createBackup(d)) returns d
// a Schichtbuch envelope ({app:'schichtbuch',kind:'backup',version:2,…}) → error /kein Stundenbuch-Backup/
// 'Datum;Beginn' → error /kein Stundenbuch-Backup/ ; version 2 → /anderen App-Version/
// one shift each with date '2026-02-30', start '25:00', start === end, rateCents -1, 25.5 and "2500", createdAt 'x' → /beschädigte Einträge/
// merge: new id added; same id later updatedAt wins, earlier or equal keeps local; duplicate id inside the file added once
// merging twice: second summary { shifts: { added: 0, updated: 0, unchanged: n }, rate: null }
// rate: local null + incoming '2026-12-01T…' 3000 → 3000, summary.rate { from: 2500, to: 3000 }
// rate: incoming null never wins; older incoming never wins
// backupDue: false without shifts; true for null; false at 13 days, true at 14
```

- [ ] **Step 2:** Run `npx vitest run src/domain/backup.test.ts src/storage` → fails.
- [ ] **Step 3:** Implement; reuse `isIsoDate`, `isValidDraft`. Timestamps must match `toISOString()` format so string comparison is valid.
- [ ] **Step 4:** Run again → pass.
- [ ] **Step 5:** Commit `feat: backup file with validation, merge and reminder rule`.

### Task 5: Shift list and shift form

**Files:** Create `src/components/DateField{,.test}.tsx`, `src/screens/ShiftForm{,.test}.tsx`, `src/screens/ShiftList{,.test}.tsx`; modify `src/app.tsx`, `src/styles.css`.

**Interfaces:**
- Produces: `DateField({ id?, 'aria-label'?, value, onCommit })` (reverts on empty or invalid, like `TimeField`); `ShiftForm({ initial: ShiftDraft, isNew: boolean, onSave: (x: ShiftDraft) => void, onCancel: () => void, onDelete?: () => void })`; `ShiftList({ data, onNew, onOpen: (id: string) => void, onBackup: () => void })`.

- [ ] **Step 1:** Write failing DOM tests:
  - Form shows `200,00 €` and `8 Std. × 25,00 €` for 22:00–06:00; changing the end to 07:00 shows `225,00 €`; rate `30` then shows `270,00 €`.
  - "Speichern" passes exactly the draft; two immediate clicks call `onSave` once.
  - Start = end: "Zeit prüfen" visible, "Speichern" disabled.
  - Clearing the date or a time field: the field shows the old value again and "Speichern" passes the old value.
  - "Abbrechen" calls `onCancel` only. "Schicht löschen" appears only with `onDelete` and only acts when `confirm` returns true.
  - List: heading `Dezember 2026` with `2 Schichten · 15,5 Std.` and `387,50 €`; row `Di, 01.12.2026`, `22:00–06:00 · 8 Std.`; empty state `Noch keine Schichten.`; banner `Noch kein Backup` / `Jetzt sichern` only with shifts and when due.
- [ ] **Step 2:** Run `npx vitest run src/screens src/components` → fails.
- [ ] **Step 3:** Implement and wire in `App`: view state `{ tab: Tab } | { screen: 'shift'; id: string | null }`; new shifts start from `newDraft(data, new Date())`; nothing is stored before "Speichern". Backup from the banner as in `REF/src/app.tsx`.
- [ ] **Step 4:** Run again → pass; `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit `feat: shift list by month and shift form with live pay`.

### Task 6: Settings

**Files:** Create `src/components/BackupPanel{,.test}.tsx` (from `REF`), `src/screens/Settings{,.test}.tsx`; modify `src/app.tsx`.

**Interfaces:**
- Consumes: `setHourlyRate`, `parseBackup`, `mergeBackup`, `saveBackup`, `NumberField`.
- Produces: `BackupPanel({ data, update })`, `Settings({ data, update })`.

- [ ] **Step 1:** Write failing DOM tests: the rate field labelled `Stundenlohn` shows `25,00 €`, typing `27,5` stores 2750, an empty field stores nothing; hint `Gilt für neue Schichten. Bestehende bleiben unverändert.`; import preview shows `1 neue Schicht` and `Stundenlohn: 25,00 € → 30,00 €` and merges only after "Importieren"; a wrong file shows an alert and changes nothing; an already imported backup disables "Importieren"; `Letztes Backup: vor 3 Tagen`.
- [ ] **Step 2:** Run `npx vitest run src/screens/Settings.test.tsx src/components/BackupPanel.test.tsx` → fails.
- [ ] **Step 3:** Implement; summary lines with count 0 are left out.
- [ ] **Step 4:** Run again → pass.
- [ ] **Step 5:** Commit `feat: settings with default rate, backup and import`.

### Task 7: Exports

**Files:** Create `src/export/{csv,pdf}{,.test}.ts`, `src/components/ExportSheet{,.test}.tsx` (all from `REF`).

**Interfaces:**
- Consumes: `Analysis`.
- Produces: `exportFileName(from: string, to: string, ext: 'csv'|'pdf'): string`; `analysisToCsv(a: Analysis): string`; `analysisToPdf(a: Analysis): Promise<Blob>`; `preloadPdfLibs()`; `ExportSheet({ analysis, onClose })`.

- [ ] **Step 1:** Write failing tests:

```ts
expect(exportFileName('2026-12-01', '2026-12-31', 'csv')).toBe('stundenbuch-2026-12-01_2026-12-31.csv');
expect(analysisToCsv(a)).toBe('\uFEFF' + [
  'Datum;Beginn;Ende;Stunden;Stundenlohn (EUR);Gehalt (EUR)',
  '01.12.2026;22:00;06:00;8;25,00;200,00',
  '02.12.2026;22:00;05:30;7,5;25,00;187,50',
  'Summe;;;15,5;;387,50',
].join('\r\n'));
// PDF: blob starts with '%PDF', also with 80 shifts (several pages)
// ExportSheet: choosing CSV calls shareOrDownload with the file name above and closes
```

- [ ] **Step 2:** Run `npx vitest run src/export src/components/ExportSheet.test.tsx` → fails.
- [ ] **Step 3:** Implement. PDF title `Stundenbuch`, period line, KPI line, table, sum row on the last page only (`showFoot: 'lastPage'`), non-breaking spaces replaced.
- [ ] **Step 4:** Run again → pass.
- [ ] **Step 5:** Commit `feat: csv and pdf export for a period`.

### Task 8: Analytics screen

**Files:** Create `src/components/HoursChart.tsx` (from `REF` `PersonChart`), `src/screens/Analytics{,.test}.tsx`; modify `src/app.tsx`, `src/styles.css`, `src/components/Icons.tsx`.

**Interfaces:**
- Consumes: `periodRange`, `analyze`, `ExportSheet`, `DateField`, `Segmented`.
- Produces: `HoursChart({ buckets: Bucket[], metric: 'minutes'|'cents' })`; `Analytics({ data })`, lazy-loaded in `App`.

- [ ] **Step 1:** Write failing DOM tests (with `vi.mock` for `HoursChart`, jsdom has no canvas; `today` from `vi.setSystemTime(2026-12-02)`): KPIs `15,5`, `387,50 €`, `2`, `7,75`; switching to "Letzter Monat" without shifts shows `Keine Schichten in diesem Zeitraum` and disables "Exportieren"; "Eigener" shows Von/Bis; weekday row `Di` shows `1` and `8 Std.`; the shift list shows each shift with pay.
- [ ] **Step 2:** Run `npx vitest run src/screens/Analytics.test.tsx` → fails.
- [ ] **Step 3:** Implement. Vertical bars, 220 px high, presets labelled `Monat`, `Letzter Monat`, `Jahr`, `Eigener`, chart labels auto-skipped, tooltip with hours or euros, `aria-label` listing the non-empty buckets.
- [ ] **Step 4:** `npm test` and `npm run build` → pass; the main chunk contains neither `jspdf` nor `BarController`.
- [ ] **Step 5:** Commit `feat: analytics page with chart, weekdays and export`.

### Task 9: README and release check

**Files:** Create `README.md` (German, structure of `REF/README.md`: features, installation from `https://vanderbrandung.github.io/simon-tracking/`, data and backup note, development, publishing).

- [ ] **Step 1:** Write the README.
- [ ] **Step 2:** `npm test`, `npx tsc --noEmit`, `npm run build` → all pass.
- [ ] **Step 3:** Click through `npm run preview` at 390 × 844: create a shift, edit, delete; change the rate and confirm the old shift keeps its pay; all periods; both exports; backup, clear storage, import; reload offline. No console errors, no horizontal overflow, only `.scroll` scrolls.
- [ ] **Step 4:** Commit `docs: readme with install and deploy steps`.
- [ ] **Step 5:** Whole-branch review, then ask the user before pushing, enabling Pages or opening a PR.
