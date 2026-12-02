# Stundenbuch – Design

Date: 2026-12-02 · Status: approved by user in chat

Markers: **[user]** = decided by the user, **[call]** = proposal by the builder, open to correction.

## Intent

Simon, who runs the shifts, wants to see for himself when he worked, how much, and what he earned for it. It is his personal overview, not a payroll or legal time record. **[user]**

## Goals

- Record a shift with date, start and end. **[user]**
- Calculate his pay from an hourly rate; the default rate is stored in the settings and starts at 25 €. **[user]**
- Analysis page: when he worked how much. **[user]**
- Export. **[user]** As PDF or CSV for the period selected on the analysis page. **[call]**
- Settings with backup and import, and the same reminder as in Schichtbuch (14 days). **[user]**
- Installable offline iPhone PWA on GitHub Pages. **[user]**

## Non-goals

- Other people, positions, tips. **[user]**
- Breaks. **[user]**
- Taxes, social contributions, night or holiday surcharges. **[call]**
- Sync, accounts, server. **[call]** (same as Schichtbuch)

## Anti-goals

- Changing the default rate must never change the pay of past shifts.
- The shifts shown must always add up to the total shown, to the cent.
- The app must never read or overwrite Schichtbuch's data. Both are served from `vanderbrandung.github.io` and may share `localStorage` in a browser.

## Constraints

- Repo `VanDerBrandung/simon-tracking`, base path `/simon-tracking/`; work on `dev`, push to `main` deploys.
- German UI; code, docs and commits in English.
- `localStorage` only. iOS deletes it when the home-screen app is removed, so backup and import are part of the first release, and name and icon should be final before Simon installs it.

## Approaches

1. **Take over the skeleton, write the domain new – chosen.** Copy build, deploy, design tokens, input fields, tab bar, share and backup flow from `simon-trinkgeld` (`main` on GitHub; the local clone is outdated). Write data model, shift screen and analysis new for one person. Trade-off: a bug in copied parts must be fixed in both apps. Recommended by the builder, picked by the user. **[user]**
2. **Shared package for both apps.** One place for fixes, but it means refactoring an app already in use and maintaining a third project.
3. Dropped: Schichtbuch with people hidden (a "team of one" leaks through all the code); a tab inside Schichtbuch (a separate app is wanted).

## Data model

```ts
type Shift = {
  id: string;            // random UUID
  date: string;          // YYYY-MM-DD, the day the shift starts
  start: string;         // "HH:MM", 24h
  end: string;           // "HH:MM", may be earlier than start (past midnight)
  rateCents: number;     // hourly rate of this shift, integer cents
  createdAt: string;
  updatedAt: string;
};
type Settings = {
  hourlyRateCents: number;   // default for new shifts, initially 2500
  updatedAt: string | null;  // null = never changed
};
type AppData = { version: 1; settings: Settings; shifts: Shift[] };
```

Storage keys: `stundenbuch:v1`, `stundenbuch:lastBackupAt`, `stundenbuch:v1:corrupt-<ts>`. Unreadable data is copied to the corrupt key before starting empty. If saving fails, the user sees an error message instead of silently losing data. **[call]**

## Rules

- **Minutes:** `(end − start + 1440) mod 1440`. Start equal to end is "Zeit prüfen" and cannot be saved. **[call]**
- **Pay per shift:** `round(minutes × rateCents / 60)` in integer cents. Totals are sums of these rounded values, so lists always add up. **[call]**
- **Rate:** a new shift copies the default rate. It can be overridden per shift. Changing the default affects new shifts only. **[call]**
- **New shift:** times come from the most recently created shift (first ever 22:00–06:00). The date is yesterday before 12:00, otherwise today. Same as Schichtbuch. **[call]**
- **Date:** a shift belongs entirely to the day it starts, also across month ends. Several shifts per day are allowed. Future dates are allowed and count. **[call]**

## Screens

Same look as Schichtbuch: dark, monochrome, Montserrat, three tabs. Layout rules from the handoff apply (pinned screen, one scroll area, safe areas, 44 px targets, time inputs at least 104 px).

```
 Schichten                  (+)     ‹ Abbrechen                     
 ┌────────────────────────────┐      Neue Schicht                   
 │ Letztes Backup vor 15 Tagen│      DATUM                          
 │              Jetzt sichern │      [ 01.12.2026              ]    
 └────────────────────────────┘      BEGINN         ENDE            
 DEZEMBER 2026                       [ 22:00 ]      [ 06:00 ]       
 2 Schichten · 15,5 Std. 387,50 €    STUNDENLOHN                    
 ┌────────────────────────────┐      [ 25,00 €                 ]    
 │ Di, 01.12.2026    200,00 € ›│     ┌───────────────────────────┐  
 │ 22:00–06:00 · 8 Std.       │      │ GEHALT                    │  
 ├────────────────────────────┤      │ 200,00 €                  │  
 │ ...                        │      │ 8 Std. × 25,00 €          │  
 └────────────────────────────┘      └───────────────────────────┘  
 [Schichten] [Auswertung] [Einst.]   [        Speichern         ]   
```

```
 01.12.2026 – 31.12.2026             Einstellungen                  
 Auswertung              (Export)                                   
 [Monat|Letzter|Jahr|Eigener]        STUNDENLOHN                    
 ┌───────────┐ ┌───────────┐         [ 25,00 €                 ]    
 │ STUNDEN   │ │ GEHALT    │         Gilt für neue Schichten.       
 │ 15,5      │ │ 387,50 €  │                                        
 ├───────────┤ ├───────────┤         SICHERN                        
 │ SCHICHTEN │ │ Ø STD.    │         [     Backup sichern       ]   
 │ 2         │ │ 7,75      │         Letztes Backup: gestern        
 └───────────┘ └───────────┘                                        
 VERLAUF      [Stunden|Gehalt]       WIEDERHERSTELLEN               
   ▂ ▅   █  ▃    (bars)              [     Backup importieren     ] 
 WOCHENTAGE                                                         
 Mo 0 · Di 1 Schicht, 8 Std. · …                                    
 SCHICHTEN IM ZEITRAUM                                              
 Di, 01.12.  22:00–06:00  200,00 €                                  
```

- **Schichten:** newest first, grouped by month with the month's sums. "+" opens the shift form; tapping a shift opens the same form for editing.
- **Shift form:** works on a draft. "Speichern" stores it, "Abbrechen" discards it. Pay updates live. Existing shifts also have "Schicht löschen" with a confirmation. An empty or invalid field reverts to its last valid value.
- **Auswertung:** presets Dieser Monat, Letzter Monat, Dieses Jahr, Eigener. KPIs: hours, pay, shifts, average hours per shift. The bar chart shows one bar per day for ranges up to 31 days, otherwise one per month, including empty ones. Below it: shifts and hours per weekday (by start day) and the shifts in the period. Chart.js is loaded only with this tab.
- **Export sheet:** PDF or CSV of the selected period: date, start, end, hours, rate, pay, sum row; file name `stundenbuch-<from>_<to>.<ext>`. CSV is for German Excel (UTF-8 BOM, `;`, decimal comma, CRLF). The PDF may span several pages. Disabled when the period is empty.
- **Einstellungen:** default rate, backup, import.

## Backup and reminder

- File `stundenbuch-backup-YYYY-MM-DD.json`, envelope `{ app: "stundenbuch", kind: "backup", version: 1, exportedAt, data }`. Every field is validated, including date, time and rate values. Anything else, also a Schichtbuch backup, is rejected with a clear message.
- Import shows a preview, then merges by id: new shifts are added; for the same id the later `updatedAt` wins. Importing twice adds nothing. Deleted shifts that are still in the backup come back (accepted, as in Schichtbuch).
- Settings: the later `updatedAt` wins; a never-changed default (`null`) always loses. So a fresh phone restores Simon's rate, and an old backup doesn't reset a newer one. The preview names a rate change.
- Reminder banner on the shift list when there are shifts and the last backup is missing or at least 14 days old; tapping it makes a backup. The timestamp lives outside `AppData` and is set unless the share sheet was cancelled.

## Name and icon

- Name "Stundenbuch", as the counterpart to "Schichtbuch". **[call]**
- Icon: the image supplied by the user (cartoon monkey with cap, dollar glasses and bikini), kept as `assets/icon-source.webp`. **[user]** Square crop on a plain light background, checked at small size. **[call]**

## Testing

Unit tests for time, pay (including odd minutes and sums), actions, period ranges, aggregation, backup, storage and CSV; DOM tests for the shift form, backup panel and inputs. Before release: full tests, type check, production build, and a click-through at 390 × 844. Real iPhone behaviour can only be checked by the user.

## Left to the builder

Component structure, exact German copy, chart details, spacing.
