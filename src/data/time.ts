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
export function daysSince(iso: string) {
  return Math.floor(hoursSince(iso) / 24);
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
  const d = Math.floor(h / 24);
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

export function isoDateOnly(iso: string) {
  return toIst(new Date(iso)).slice(0, 10);
}
