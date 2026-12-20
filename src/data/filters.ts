// Filter and sort buckets shared by the Coolers and Problems tables.
// Each bucket is read from the same rules the drawers use, so a filter never disagrees with a row.
import type { Cooler, Issue, ServiceRequest } from './types';
import { conditionOf, evidenceOf, lastVerified } from './derive';
import { hoursSince } from './time';
import type { Work } from './workflow';

/** Condition, as the table and drawer word it. */
export const COND_FILTER: Record<string, string> = { warm: 'Not cooling', power: 'No power', unknown: 'Condition unknown', ok: 'Cooling fine' };
export function condKey(c: Cooler): keyof typeof COND_FILTER {
  const k = conditionOf(c);
  if (k.unknown) return 'unknown';
  if (k.tone === 'critical') return 'warm';
  if (c.type === 'Smart' && c.condition === 'switched_off') return 'power';
  return 'ok';
}
export const COND_RANK: Record<string, number> = { warm: 0, power: 1, unknown: 2, ok: 3 };

/** How fresh the evidence behind the condition is. */
export const EVIDENCE_FILTER: Record<string, string> = { live: 'Live sensor reading', inspection: 'Recent inspection', stale: 'Out of date' };
export function evidenceKey(c: Cooler): keyof typeof EVIDENCE_FILTER {
  if (evidenceOf(c).stale) return 'stale';
  return c.type === 'Smart' ? 'live' : 'inspection';
}

/** Hours since a sensor or a person last told us something about this cooler. */
export function checkedHours(c: Cooler): number {
  const at = c.type === 'Smart' ? c.lastSignal : lastVerified(c);
  return at ? hoursSince(at) : Number.POSITIVE_INFINITY;
}
export const CHECKED_FILTER: Record<string, string> = { day: 'In the last 24 hours', week: 'In the last 7 days', month: 'In the last 30 days', older: 'More than 30 days ago' };
export function checkedMatches(c: Cooler, k: string) {
  const h = checkedHours(c);
  if (k === 'day') return h <= 24;
  if (k === 'week') return h <= 24 * 7;
  if (k === 'month') return h <= 24 * 30;
  if (k === 'older') return h > 24 * 30;
  return true;
}

/** Where the work stands. One list for both tables, in the order a desk would chase it. */
export const WORK_FILTER: Record<string, string> = {
  overdue: 'Repair late',
  ready_repair: 'Ready for repair',
  unassigned: 'Not assigned yet',
  no_time: 'Assigned · no visit time',
  booked: 'Visit booked',
  in_field: 'Visit in progress',
  findings: 'Visit done · record findings',
  power: 'Waiting on power',
  verify: 'Awaiting verification',
  manager: 'Waiting for manager',
  none: 'No open problem',
  closed: 'Closed',
};
export const WORK_RANK: Record<string, number> = Object.fromEntries(Object.keys(WORK_FILTER).map((k, i) => [k, i]));
export function workKey(w: Work, issue: Issue | undefined, req: ServiceRequest | undefined): keyof typeof WORK_FILTER {
  if (issue?.status === 'closed') return 'closed';
  if (w.stage === 'healthy') return 'none';
  if (w.stage === 'overdue') return 'overdue';
  if (w.stage === 'business') return 'manager';
  if (w.stage === 'assign_tech') return 'ready_repair';
  if (w.stage === 'findings') return 'findings';
  if (w.stage === 'power_check') return 'power';
  if (w.stage === 'verify' || w.stage === 'close' || w.stage === 'reopen') return 'verify';
  if (req?.stage === 'in_progress') return 'in_field';
  if (req) return req.scheduleConfirmed ? 'booked' : 'no_time';
  return 'unassigned';
}

/** Problem age, with "past target" for the ones the desk is already late on. */
export const AGE_FILTER: Record<string, string> = { late: 'Late or past target', d1: 'Under 1 day', d3: '1 to 3 days', older: 'Over 3 days' };
export function ageMatches(hours: number, late: boolean, k: string) {
  if (k === 'late') return late;
  if (k === 'd1') return hours < 24;
  if (k === 'd3') return hours >= 24 && hours <= 72;
  if (k === 'older') return hours > 72;
  return true;
}

/** Same priority choices on both tables. */
export const PRIORITY_FILTER: Record<string, string> = { '': 'Any', any: 'High, medium or low', high: 'High', medium: 'Medium', low: 'Low', none: 'No action needed' };
export function priorityMatches(level: string | null | undefined, k: string) {
  if (!k) return true;
  if (k === 'any') return !!level;
  if (k === 'none') return !level;
  return level === k;
}

export type SortDir = 'asc' | 'desc';
/** Stable sort by one key, falling back to the table's default order. */
export function sortBy<T>(list: T[], get: (t: T) => string | number, dir: SortDir, fallback: (a: T, b: T) => number): T[] {
  const m = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = get(a), y = get(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return c * m || fallback(a, b);
  });
}
