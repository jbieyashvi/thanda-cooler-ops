/**
 * Demo clock. All sample data is referenced to 16 Dec 2026, 14:00 IST.
 * Each recorded action nudges the clock forward a few minutes so timelines read naturally.
 */
export const DATA_AS_OF = '2026-12-16T14:00:00+05:30';
const BASE = new Date(DATA_AS_OF).getTime();

let offsetMin = 0;
export function setClockOffset(min: number) {
  offsetMin = min;
}
export function nowMs() {
  return BASE + offsetMin * 60_000;
}
export function nowIso() {
  return toIst(new Date(nowMs()));
}

/** ISO string in +05:30 so stored timestamps stay readable. */
export function toIst(d: Date) {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  return ist.toISOString().replace('Z', '+05:30').replace(/\.\d{3}/, '');
}

export function hoursAgo(h: number) {
  return toIst(new Date(BASE - h * 3600_000));
}
export function daysAgo(d: number, hour = 11, minute = 0) {
  const base = new Date(BASE - d * 86400_000);
  const ist = new Date(base.getTime() + 5.5 * 3600_000);
  ist.setUTCHours(hour, minute, 0, 0);
  return toIst(new Date(ist.getTime() - 5.5 * 3600_000));
}
export function addHours(iso: string, h: number) {
  return toIst(new Date(new Date(iso).getTime() + h * 3600_000));
}

const tz = 'Asia/Kolkata';
export function fmtDate(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: tz }).format(new Date(iso));
}
export function fmtDateYear(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }).format(new Date(iso));
}
export function fmtTime(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(iso));
}
export function fmtDateTime(iso: string) {
  return `${fmtDate(iso)}, ${fmtTime(iso)}`;
}

export function hoursSince(iso: string) {
  return (nowMs() - new Date(iso).getTime()) / 3600_000;
}
/** IST calendar date (yyyy-mm-dd) of the shared demo clock. Every "today" comparison uses this. */
export function todayIso() {
  return isoDateOnly(nowIso());
}
/** Whole IST calendar days from a date to the demo clock (negative = in the future).
 *  The single day calculation used for every visit age, so all screens agree. */
export function daysSince(iso: string) {
  const day = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((day(todayIso()) - day(isoDateOnly(iso))) / 86400_000);
}
/** "today" / "yesterday" / "16 days ago" / "in 2 days" — calendar-day wording for visit dates. */
export function fmtDaysAgo(iso: string) {
  const d = daysSince(iso);
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d === -1) return 'tomorrow';
  return d > 0 ? `${d} days ago` : `in ${-d} days`;
}

/** "52h" / "5d 3h" / "35 min" */
export function fmtDuration(hours: number) {
  const h = Math.max(0, hours);
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${Math.floor(h)}h ${Math.round((h % 1) * 60) ? `${Math.round((h % 1) * 60)}m` : ''}`.trim();
  const d = Math.floor(h / 24);
  const rem = Math.floor(h % 24);
  return rem ? `${d}d ${rem}h` : `${d}d`;
}

export function fmtAgo(iso: string) {
  const h = hoursSince(iso);
  if (h < 1 / 60) return 'just now';
  if (h < 1) return `${Math.round(h * 60)} min ago`;
  if (h < 24) return `${Math.floor(h)}h ago`;
  // Beyond a day, count calendar days with the shared calculation so ages match across screens.
  const d = Math.max(1, daysSince(iso));
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

export function isoDateOnly(iso: string) {
  return toIst(new Date(iso)).slice(0, 10);
}
