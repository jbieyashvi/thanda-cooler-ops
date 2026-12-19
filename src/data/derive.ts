import type { Cooler, Issue, ServiceRequest, ActionType, Stage, Condition, IssueCategory, Diagnosis, DiagnosisStatus, ManagerAsk, ManagerAskKind } from './types';
import { hoursSince, daysSince, fmtAgo, fmtDaysAgo, nowMs, addHours, fmtDate, fmtDateTime, todayIso } from './time';

export const TARGET_HOURS = 48;
/** A problem nobody has been given for this long shows up red for the manager. */
export const UNASSIGNED_LATE_HOURS = 6;
export const STALE_VISIT_DAYS = 14;
export const VERY_STALE_VISIT_DAYS = 30;

export const STAGES: { key: Stage; label: string }[] = [
  { key: 'reported', label: 'Reported' },
  { key: 'under_review', label: 'Being looked at' },
  { key: 'assigned', label: 'Given to someone' },
  { key: 'scheduled', label: 'Visit booked' },
  { key: 'in_progress', label: 'Work going on' },
  { key: 'awaiting_verification', label: 'Check if fixed' },
  { key: 'closed', label: 'Done' },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.key === s)!.label;

export const ACTION_LABEL: Record<ActionType, string> = {
  technician: 'Assign technician',
  inspection: 'Request inspection',
  conversation: 'Contact shopkeeper',
  manager_review: 'Manager to decide',
};

/** Misuse is only ever suspected from evidence (photo, rep note). It is never confirmed by the system. */
export const suspectedMisuse = (i: Issue | undefined) => !!i && i.diagnosis?.status === 'suspected' && /overload|vents|other products|switched off on purpose/i.test(i.diagnosis.detail);

export const CONDITION_LABEL: Record<Condition, string> = {
  cooling: 'Cooling',
  too_warm: 'Too warm',
  switched_off: 'No power',
  no_signal: 'Sensor not sending',
  no_live_data: 'No sensor',
};

export const CATEGORY_LABEL: Record<IssueCategory, string> = {
  cooling_fault: 'Not cooling',
  power: 'No power',
  no_signal: 'Sensor not sending',
  condition_unknown: "Can't see",
  stocking: 'Stock problem',
  low_sales: 'Low sales',
};

/** What we know about the symptom (is something wrong?) — separate from the cause. */
export function symptomState(i: Issue): { tone: 'critical' | 'warning' | 'neutral'; label: string; help: string } {
  if (i.confirmation === 'confirmed') {
    if (i.category === 'cooling_fault')
      return { tone: 'critical', label: 'Not cooling', help: 'Sensor above 8°C for 2+ hours, or the rep found it not cold. We know there is a problem, not why.' };
    return { tone: 'neutral', label: 'Seen by rep', help: 'Recorded by a rep at a visit.' };
  }
  if (i.confirmation === 'suspected') {
    if (i.category === 'power') return { tone: 'warning', label: 'No power · reason not known', help: 'Maybe a power cut, or the shop switched it off. Not treated as misuse.' };
    return { tone: 'warning', label: 'Maybe', help: 'Likely reason, not checked yet.' };
  }
  return { tone: 'neutral', label: 'Reported, not checked', help: 'Someone reported it. Nobody from Thanda has checked yet.' };
}

export const DIAGNOSIS_LABEL: Record<DiagnosisStatus, string> = {
  not_diagnosed: 'Reason not found yet',
  suspected: 'Maybe a fault',
  confirmed: 'Fault found',
};

/** Diagnosis only applies to cooling issues. A sensor alert alone never confirms a fault. */
export function diagnosisOf(i: Issue): Diagnosis | null {
  if (i.category !== 'cooling_fault') return null;
  return i.diagnosis ?? { status: 'not_diagnosed', detail: 'No inspection or technician report yet. A temperature above 8°C does not show the cause.' };
}

/** Map a rep's recorded finding to a diagnosis. Only what the rep saw on site counts as confirmed. */
export function diagnosisFromInspection(finding: string, cooling: string, by: string, at: string): Diagnosis | undefined {
  const src = `Rep inspection · ${by}`;
  if (cooling === 'cold') return undefined;
  if (/door seal|सील/i.test(finding)) return { status: 'confirmed', detail: 'Door seal damaged — seen on site by the rep.', source: src, at };
  if (/compressor|कंप्रेसर/i.test(finding)) return { status: 'suspected', detail: 'Rep suspects a compressor fault. Needs a technician to diagnose.', source: src, at };
  if (/overloaded|vents|वेंट/i.test(finding)) return { status: 'suspected', detail: 'Blocked vents or overloading seen; may explain poor cooling. Not an equipment fault yet.', source: src, at };
  if (cooling === 'not_cold' || cooling === 'not_running') return { status: 'not_diagnosed', detail: 'Rep found the cooler not cold. Cause not identified on site.', source: src, at };
  return undefined;
}

export const isActive = (r: ServiceRequest) => r.stage !== 'closed';

export function openIssueFor(coolerId: string, issues: Issue[]) {
  return issues.find((i) => i.coolerId === coolerId && i.status !== 'closed');
}
export function activeRequestsFor(issueId: string, requests: ServiceRequest[]) {
  return requests.filter((r) => r.issueId === issueId && isActive(r));
}
export function activeRequestForCooler(coolerId: string, requests: ServiceRequest[], type?: ActionType) {
  return requests.find((r) => r.coolerId === coolerId && isActive(r) && (!type || r.actionType === type));
}

/** Age of the underlying issue — the 48h target runs from first report. */
export function issueAgeHours(issue: Issue) {
  const end = issue.closedAt ? new Date(issue.closedAt).getTime() : nowMs();
  return (end - new Date(issue.reportedAt).getTime()) / 3600_000;
}

export function isRepairOverdue(r: ServiceRequest, issue?: Issue) {
  if (r.actionType !== 'technician') return false;
  if (r.stage === 'closed' || r.stage === 'awaiting_verification') return false;
  return issue ? issueAgeHours(issue) > TARGET_HOURS : hoursSince(r.createdAt) > TARGET_HOURS;
}

/** One shared reading of an issue against the 48-hour repair target, used by every screen. */
export type TargetState = { tone: 'critical' | 'warning' | 'neutral'; label: string };
export function issueTargetState(issue: Issue, requests: ServiceRequest[]): TargetState {
  const age = issueAgeHours(issue);
  if (issue.status === 'closed') return { tone: 'neutral', label: 'Done' };
  if (issue.category === 'stocking' || issue.category === 'low_sales') return { tone: 'neutral', label: 'Not a repair' };
  const active = activeRequestsFor(issue.id, requests);
  const tech = active.find((r) => r.actionType === 'technician');
  if (tech && isRepairOverdue(tech, issue)) return { tone: 'critical', label: 'Repair late' };
  if (tech?.stage === 'awaiting_verification') return { tone: 'neutral', label: 'Fixed? Check it' };
  if (age > TARGET_HOURS && !tech) return { tone: 'warning', label: active.length ? 'Over 2 days · being checked' : 'Over 2 days · no repair sent' };
  if (age > TARGET_HOURS - 12) return { tone: 'warning', label: `${Math.max(0, Math.round(TARGET_HOURS - age))}h left` };
  return { tone: 'neutral', label: 'On time' };
}

/** 'confirmed' = a cooling issue is detected (sensor or rep). It says nothing about the cause. */
export type Tier = 'confirmed' | 'verify' | 'none';

export interface CoolerView {
  cooler: Cooler;
  issue?: Issue;
  request?: ServiceRequest;
  tier: Tier;
  overdue: boolean;
  score: number;
  nextAction: string;
  freshness: { text: string; source: string; stale: boolean };
  visitDays: number;
  needsVerification: boolean;
}

export function viewCooler(c: Cooler, issues: Issue[], requests: ServiceRequest[]): CoolerView {
  const issue = openIssueFor(c.id, issues);
  const request = issue ? activeRequestsFor(issue.id, requests)[0] : undefined;
  const overdue = !!(request && isRepairOverdue(request, issue));
  const visitDays = daysSince(c.lastVisit);
  const awaitingVerification = request?.stage === 'awaiting_verification';

  const confirmed =
    !awaitingVerification &&
    (c.condition === 'too_warm' || (issue?.confirmation === 'confirmed' && issue.category === 'cooling_fault'));
  const needsVerification =
    !confirmed &&
    (c.condition === 'no_signal' ||
      c.condition === 'switched_off' ||
      awaitingVerification ||
      (c.type === 'Basic' && (issue?.confirmation === 'unverified' || basicCheckDue(c))));
  const commercial = !confirmed && !needsVerification && issue && (issue.category === 'stocking' || issue.category === 'low_sales');

  const tier: Tier = confirmed ? 'confirmed' : needsVerification || commercial ? 'verify' : 'none';

  let score = 0;
  if (confirmed) score = 80 + (overdue ? 15 : 0) + Math.min(5, c.hoursAbove8 / 4) - (request?.stage === 'scheduled' ? 6 : 0);
  else if (c.condition === 'switched_off') score = 62;
  else if (awaitingVerification) score = 58;
  else if (issue?.confirmation === 'unverified') score = 54 + Math.min(6, issue ? issueAgeHours(issue) / 24 : 0);
  else if (c.condition === 'no_signal') score = 50;
  else if (commercial) score = 44;
  else if (needsVerification) score = 40 + Math.min(8, visitDays / 10);

  return {
    cooler: c,
    issue,
    request,
    tier,
    overdue,
    score,
    nextAction: nextAction(c, issue, request, overdue),
    freshness: freshness(c),
    visitDays,
    needsVerification: needsVerification,
  };
}

function nextAction(c: Cooler, issue: Issue | undefined, r: ServiceRequest | undefined, overdue: boolean) {
  if (r) {
    if (r.stage === 'awaiting_verification') return 'Verify cooling';
    if (overdue) return 'Follow up on repair';
    if (!r.scheduleConfirmed) return 'Confirm visit time';
    if (r.actionType === 'technician') return 'Follow repair';
    if (r.actionType === 'inspection') return 'Follow rep visit';
    if (r.actionType === 'manager_review') return 'Manager to decide';
    return 'Follow shop visit';
  }
  if (issue) {
    if (suspectedMisuse(issue)) return 'Review evidence';
    if (issue.category === 'cooling_fault' && issue.confirmation === 'confirmed') return 'Assign technician';
    if (issue.category === 'stocking') return 'Contact shopkeeper';
    if (issue.category === 'low_sales') return 'Ask manager';
    return 'Request inspection';
  }
  if (c.condition === 'too_warm') return 'Check the alert';
  if (c.condition === 'no_signal' || c.condition === 'switched_off') return 'Request inspection';
  if (basicCheckDue(c)) return 'Request inspection';
  return 'No action needed';
}

function freshness(c: Cooler) {
  if (c.type === 'Basic') {
    const d = daysSince(c.lastVisit);
    return { text: `Rep visit ${fmtDaysAgo(c.lastVisit)}`, source: 'Rep visit', stale: d > STALE_VISIT_DAYS };
  }
  if (c.condition === 'no_signal' && c.lastSignal) {
    return { text: `Last signal ${fmtAgo(c.lastSignal)}`, source: 'Sensor', stale: true };
  }
  if (c.condition === 'switched_off' && c.lastSignal) {
    return { text: `Power lost ${fmtAgo(c.lastSignal)}`, source: 'Sensor', stale: false };
  }
  return { text: `Sensor ${c.lastSignal ? fmtAgo(c.lastSignal) : '—'}`, source: 'Sensor', stale: false };
}

export function shareLabel(c: Cooler) {
  return `${c.share}% at visit ${fmtDate(c.lastVisit)}`;
}

/** 24h of 15-minute readings, consistent with the cooler's current state. */
export function tempHistory(c: Cooler): { t: number; v: number | null }[] {
  if (c.type !== 'Smart') return [];
  const pts: { t: number; v: number | null }[] = [];
  const end = nowMs();
  const seed = parseInt(c.id.replace(/\D/g, ''), 10);
  const noise = (i: number) => (Math.sin(i * 1.7 + seed) + Math.sin(i * 0.43 + seed / 3)) * 0.45;
  const lastSignalT = c.lastSignal ? new Date(c.lastSignal).getTime() : end;
  for (let i = 96; i >= 0; i--) {
    const t = end - i * 15 * 60_000;
    let v: number | null = 4.5 + noise(i);
    const hrsAgo = (end - t) / 3600_000;
    if (c.condition === 'too_warm' && c.tempC != null) {
      const start = c.hoursAbove8 + 1.5;
      if (hrsAgo <= start) {
        const p = 1 - hrsAgo / start;
        v = 5 + (c.tempC - 5) * Math.min(1, p * 1.15) + noise(i) * 0.4;
      }
    }
    if ((c.condition === 'switched_off' || c.condition === 'no_signal') && t > lastSignalT) v = null;
    if (c.condition === 'cooling' && c.tempC != null) v = c.tempC + noise(i) * 0.6;
    pts.push({ t, v: v == null ? null : Math.round(v * 10) / 10 });
  }
  if (c.condition === 'too_warm' && c.tempC != null) pts[pts.length - 1].v = c.tempC;
  return pts;
}

/** When the next update on a request is expected, by stage. */
export function nextUpdateDue(r: ServiceRequest): { at: string; label: string } | null {
  switch (r.stage) {
    case 'assigned':
      return { at: addHours(lastEventAt(r, 'Request created') ?? r.createdAt, 4), label: r.actionType === 'technician' ? 'Technician to give visit time' : 'Rep to give visit time' };
    case 'scheduled':
      return { at: `${r.windowDate}T${r.windowSlot.split('–')[1] ?? '18:00'}:00+05:30`, label: 'Visit result' };
    case 'in_progress':
      return { at: addHours(lastEventAt(r) ?? r.createdAt, 4), label: 'Work result' };
    case 'awaiting_verification':
      return { at: addHours(lastEventAt(r) ?? r.createdAt, 24), label: 'Service desk checks it is cold' };
    default:
      return null;
  }
}
function lastEventAt(r: ServiceRequest, title?: string) {
  const evs = title ? r.events.filter((e) => e.title === title) : r.events;
  return evs.length ? evs[evs.length - 1].at : undefined;
}

/** Confirmed route visit relative to the shared demo date: future → "Scheduled for …", today → "On today's route · slot". */
export function visitPlanText(r: ServiceRequest, lang: 'en' | 'hi' | 'kn' = 'en') {
  const when = r.windowDate > todayIso() ? 'future' : r.windowDate === todayIso() ? 'today' : 'past';
  if (lang === 'hi') return when === 'future' ? `${windowText(r)} के लिए निर्धारित` : when === 'today' ? `आज के रूट पर · ${r.windowSlot}` : `विज़िट तय थी ${windowText(r)}`;
  if (lang === 'kn') return when === 'future' ? `${windowText(r)} ಕ್ಕೆ ನಿಗದಿಯಾಗಿದೆ` : when === 'today' ? `ಇಂದಿನ ಮಾರ್ಗದಲ್ಲಿ · ${r.windowSlot}` : `ಭೇಟಿ ${windowText(r)} ಕ್ಕೆ ನಿಗದಿಯಾಗಿತ್ತು`;
  return when === 'future' ? `Scheduled for ${windowText(r)}` : when === 'today' ? `On today’s route · ${r.windowSlot}` : `Visit was booked for ${windowText(r)}`;
}

export function windowText(r: ServiceRequest) {
  const d = new Date(`${r.windowDate}T12:00:00+05:30`);
  const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(d);
  return `${day}, ${r.windowSlot}`;
}

/** The newest thing the zonal manager asked for on this problem, optionally of one kind. */
export function lastAsk(i: Issue, kinds?: ManagerAskKind[]): ManagerAsk | undefined {
  const asks = (i.managerAsks ?? []).filter((a) => !kinds || kinds.includes(a.kind));
  return asks[asks.length - 1];
}

/** A problem only the zonal manager can settle: move the cooler or keep it. */
export function needsDecision(i: Issue, requests: ServiceRequest[]) {
  if (i.status === 'closed' || lastAsk(i, ['move', 'keep'])) return false;
  return i.category === 'low_sales' || activeRequestsFor(i.id, requests).some((r) => r.actionType === 'manager_review');
}

/** A repair that is late or keeps failing: the manager may approve a new cooler. */
export function canReplace(i: Issue, req: ServiceRequest | undefined) {
  if (i.status === 'closed' || i.category !== 'cooling_fault' || req?.stage === 'awaiting_verification' || lastAsk(i, ['replace'])) return false;
  return (!!req && isRepairOverdue(req, i)) || issueAgeHours(i) >= 72 || i.reopenCount > 0;
}

/** Last time a person verified a basic cooler: the later of the last inspection and the last rep visit. */
export function lastVerified(c: Cooler) {
  const insp = c.lastInspection?.syncedAt ?? c.lastInspection?.at;
  return insp && insp > c.lastVisit ? insp : c.lastVisit;
}

/**
 * The one rule for a cooler with no sensor, used by every screen: an old check is not evidence.
 * Over VERY_STALE_VISIT_DAYS since a person last looked, its condition is unknown.
 */
export function basicCheckDue(c: Cooler) {
  return c.type === 'Basic' && daysSince(lastVerified(c)) > VERY_STALE_VISIT_DAYS;
}

/** One plain sentence about the cooler right now, and one line of detail. */
export function coolerNow(c: Cooler): { tone: 'critical' | 'warning' | 'success' | 'neutral'; text: string; sub: string } {
  if (c.type !== 'Smart') {
    const v = lastVerified(c);
    if (basicCheckDue(c)) return { tone: 'warning', text: 'Current condition unknown.', sub: `No sensor. Last checked ${fmtDaysAgo(v)} (${fmtDate(v)}). Needs an inspection.` };
    return { tone: 'neutral', text: `No sensor. Rep checked it ${fmtDaysAgo(v)}.`, sub: `Found then: ${c.lastInspection ? c.lastInspection.finding : 'cooling OK'}. No live reading since.` };
  }
  if (c.condition === 'no_signal') return { tone: 'warning', text: 'Sensor not sending.', sub: `Last report ${c.lastSignal ? fmtDateTime(c.lastSignal) : '—'}. Current condition unknown.` };
  if (c.condition === 'switched_off') return { tone: 'warning', text: `No power for ${c.hoursNoPower} hours.`, sub: 'Power cut or switched off at the shop. We do not know yet.' };
  if (c.condition === 'too_warm') return { tone: 'critical', text: `Not cooling. ${c.tempC}°C now.`, sub: `Warm (above 8°C) for ${c.hoursAbove8} hours.` };
  return { tone: 'success', text: `Cooling fine. ${c.tempC}°C now.`, sub: 'Cold enough (below 8°C).' };
}

/** When the next news on a problem is due, in plain words. Same on every page and role. */
export function nextUpdate(r: ServiceRequest | undefined): string {
  if (!r) return 'When the service desk gives it to someone';
  const who = r.actionType === 'technician' ? 'the technician team' : r.assignee;
  if (r.stage === 'awaiting_verification') return 'When the service desk verifies it is cold';
  if (!r.scheduleConfirmed) return `When ${who} confirms the visit time`;
  if (r.stage === 'in_progress') return 'When the work is finished';
  return `After the visit · ${windowText(r)}`;
}
