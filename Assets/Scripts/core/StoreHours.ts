// Owns: opening hours: parsing "mon-sat": "09:00-21:00", open now / next opening for an injected time, saying a time ("9:30 pm").  Talks to: nothing.  Must not: read the real clock, throw, or touch Lens.

/** Minutes after midnight; close is not included (open at 09:00, closed at 21:00). */
export interface DayHours {
  open: number;
  close: number;
}
/** Index 0 = Sunday ... 6 = Saturday (like Date.getDay); null = closed all day. */
export type WeekHours = (DayHours | null)[];
export type HoursResult = { ok: true; week: WeekHours } | { ok: false; errors: string[] };

/** "Now" at the venue, given by the caller: day 0 = Sunday, minutes after midnight, and the date (YYYY-MM-DD) for deal end dates. */
export interface VenueTime {
  day: number;
  minutes: number;
  date?: string;
}

export interface OpenState {
  open: boolean;
  /** Today's closing minute while open, else null. */
  closesAt: number | null;
  /** While closed: the next opening (inDays 0 = later today), or null if never open. */
  next: { inDays: number; day: number; opensAt: number } | null;
}

/** Monday-first, so "mon-sun" and "sat-sun" are ranges. */
const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "HH:MM" (00:00 to 24:00) as minutes, or null. */
export function parseTime(s: string): number | null {
  const m = /^(\d\d):([0-5]\d)$/.exec(s);
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return minutes <= 1440 ? minutes : null;
}

/** Monday-first indexes a key covers, or null if the key is not a day, a range or "daily". */
function daysOf(key: string): number[] | null {
  if (key === "daily") return [0, 1, 2, 3, 4, 5, 6];
  const parts = key.split("-");
  if (parts.length > 2) return null;
  const a = DAY_KEYS.indexOf(parts[0]);
  const b = DAY_KEYS.indexOf(parts[parts.length - 1]);
  if (a < 0 || b < a) return null;
  const days: number[] = [];
  for (let d = a; d <= b; d++) days.push(d);
  return days;
}

export function parseHours(raw: unknown): HoursResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, errors: ["hours must be an object"] };
  const errors: string[] = [];
  const week: WeekHours = [null, null, null, null, null, null, null];
  const seen = new Set<number>();
  for (const [key, value] of Object.entries(raw)) {
    const days = daysOf(key);
    if (!days) {
      errors.push(`hours: "${key}" is not a day, a day range or daily`);
      continue;
    }
    let hours: DayHours | null = null;
    if (value !== "closed") {
      const span = String(value).split("-");
      const open = parseTime(span[0]);
      const close = span.length === 2 ? parseTime(span[1]) : null;
      if (open === null || close === null) {
        errors.push(`hours "${key}": "${value}" is not HH:MM-HH:MM or closed`);
        continue;
      }
      if (open >= close) {
        errors.push(`hours "${key}": opens after it closes`);
        continue;
      }
      hours = { open, close };
    }
    for (const d of days) {
      if (seen.has(d)) errors.push(`hours: ${DAY_KEYS[d]} is listed twice`);
      seen.add(d);
      week[(d + 1) % 7] = hours;
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, week };
}

export function openState(week: WeekHours, t: VenueTime): OpenState {
  const today = week[t.day];
  if (today && today.open <= t.minutes && t.minutes < today.close) return { open: true, closesAt: today.close, next: null };
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = (t.day + inDays) % 7;
    const h = week[day];
    if (h && (inDays > 0 || t.minutes < h.open)) return { open: false, closesAt: null, next: { inDays, day, opensAt: h.open } };
  }
  return { open: false, closesAt: null, next: null };
}

/** A time as said aloud: "9 am", "9:30 pm", "noon", "midnight". */
export function formatTime(minutes: number): string {
  if (minutes % 1440 === 0) return "midnight";
  if (minutes === 720) return "noon";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = m === 0 ? "" : `:${m < 10 ? "0" : ""}${m}`;
  return `${h12}${mm} ${h < 12 ? "am" : "pm"}`;
}
