# Pro-Kopf-Umsatz – Design

Date: 2026-12-03 · Status: approved by user in chat · Size: small change

Markers: **[user]** = decided by the user, **[call]** = proposal by the builder, approved with the design.

## Intent

Simon wants to track how he develops as a server. After each shift the till shows his average revenue per guest; he enters it per shift and watches the average over time. **[user]**

## Goals

- Each shift can carry one per-guest value, entered in euros, stored in integer cents. It can be added or changed later, also for old shifts. **[user]**
- It belongs to the shift, not to the day (two shifts on one day have their own values). **[user]**
- The analysis shows the average over all shifts with a value for the selected period, and its development over time. **[user]**
- The average is the plain mean of the shift values (option A), no guest counts. **[user]**

## Non-goals

- Guest counts, revenue, weighted averages. **[user]**
- Per-guest value per weekday, per-guest value in the month header of the shift list. **[call]**
- Any effect on pay. **[call]**

## Anti-goals

- Old shifts and old backups must keep working without the value.
- Periods, days or months without values must not show as 0 € (that would look like a drop).

## Approaches

1. **Optional field on the shift, data version stays 1 – chosen.** Missing means "no value", so stored data and old backups need no migration. Picked by the user.
2. Data version 2 with a migration: only worth it when existing fields change; adds risk to importing old backups.
3. Separate list of values by date: ambiguous with two shifts on one day, values orphaned when a shift is deleted.

## Design

- **Data:** `Shift.perGuestCents?: number | null` — integer cents ≥ 0; `null` or missing = no value. `ShiftDraft` carries it. **[call]**
- **Form:** field "Pro Kopf" below "Stundenlohn", euro input like the rate. Empty for a new shift (not copied from the last shift). Clearing it is allowed and removes the value (unlike the rate, which reverts). **[call]**
- **Shift list:** second line of a card gets ` · 38,50 € p. P.` when a value exists. **[call]**
- **Analysis:**
  - KPI tile "Ø Pro Kopf" (mean, rounded to the cent) with "aus X von Y Schichten"; "–" when no shift in the period has a value. **[call]**
  - Chart switch "Stunden | Gehalt | Pro Kopf"; per bucket (day or month, as today) the mean of the shifts with a value; buckets without values show no bar. **[call]**
  - "Schichten im Zeitraum" shows the value. **[call]**
- **Export:** CSV gets a column "Pro Kopf (EUR)" (empty when none) and, when any value exists, a row "Ø Pro Kopf". PDF gets a column "Pro Kopf" and "Ø …" in the foot row. **[call]**
- **Backup:** value included; on import it must be missing, `null`, or an integer ≥ 0, otherwise the backup is rejected as damaged. Merge stays per shift by `updatedAt`. **[call]**

## Left to the builder

Exact copy, placeholder text, tile layout, chart details.
