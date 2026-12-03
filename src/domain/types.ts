export type Shift = {
  id: string; // random UUID
  date: string; // YYYY-MM-DD, the day the shift starts
  start: string; // "HH:MM", 24h
  end: string; // "HH:MM", may be earlier than start (past midnight)
  rateCents: number; // hourly rate of this shift, integer cents
  perGuestCents?: number | null; // average revenue per guest from the till, integer cents; null/missing = none
  createdAt: string;
  updatedAt: string;
};

export type Settings = {
  hourlyRateCents: number; // default for new shifts, initially 2500
  updatedAt: string | null; // null = never changed
};

export type AppData = { version: 1; settings: Settings; shifts: Shift[] };
