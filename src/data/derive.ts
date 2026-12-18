import type { Cooler, Issue, ServiceRequest, ActionType, Stage, Condition, IssueCategory, Diagnosis, DiagnosisStatus } from './types';
import { hoursSince, daysSince, fmtAgo, fmtDaysAgo, nowMs, addHours, fmtDate, todayIso } from './time';

export const TARGET_HOURS = 48;
export const STALE_VISIT_DAYS = 14;
export const VERY_STALE_VISIT_DAYS = 30;

export const STAGES: { key: Stage; label: string }[] = [
  { key: 'reported', label: 'Reported' },
  { key: 'under_review', label: 'Under review' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'awaiting_verification', label: 'Awaiting verification' },
  { key: 'closed', label: 'Closed' },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.key === s)!.label;

export const ACTION_LABEL: Record<ActionType, string> = {
  technician: 'Send technician',
  inspection: 'Request rep inspection',
  conversation: 'Shopkeeper conversation',
  manager_review: 'Manager review',
};

export const CONDITION_LABEL: Record<Condition, string> = {
  cooling: 'Cooling',
  too_warm: 'Too warm',
  switched_off: 'No power',
  no_signal: 'No signal',
  no_live_data: 'No live data',
};

export const CATEGORY_LABEL: Record<IssueCategory, string> = {
  cooling_fault: 'Cooling issue',
  power: 'Power loss',
  no_signal: 'No signal',
  condition_unknown: 'Condition unknown',
  stocking: 'Stocking concern',
  low_sales: 'Low sales',
};

/** What we know about the symptom (is something wrong?) — separate from the cause. */
export function symptomState(i: Issue): { tone: 'critical' | 'warning' | 'neutral'; label: string; help: string } {
  if (i.confirmation === 'confirmed') {
    if (i.category === 'cooling_fault')
      return { tone: 'critical', label: 'Cooling issue detected', help: 'Sensor above 8°C for 2h+, or a rep found the cooler not cold. This shows a problem, not its cause.' };
    return { tone: 'neutral', label: 'Seen by rep', help: 'Recorded by a rep at a visit.' };
  }
  if (i.confirmation === 'suspected') {
    if (i.category === 'power') return { tone: 'warning', label: 'Power loss · cause unknown', help: 'Could be an area power cut or the cooler switched off. Not treated as misuse.' };
    return { tone: 'warning', label: 'Suspected', help: 'Likely explanation, not verified.' };
  }
  return { tone: 'neutral', label: 'Unverified report', help: 'Reported, not yet checked by anyone from Thanda.' };
}

export const DIAGNOSIS_LABEL: Record<DiagnosisStatus, string> = {
  not_diagnosed: 'Cause not diagnosed',
  suspected: 'Fault suspected',
  confirmed: 'Technical fault confirmed',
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
  if (issue.status === 'closed') return { tone: 'neutral', label: 'Closed' };
  if (issue.category === 'stocking' || issue.category === 'low_sales') return { tone: 'neutral', label: 'Commercial · no repair target' };
  const active = activeRequestsFor(issue.id, requests);
  const tech = active.find((r) => r.actionType === 'technician');
  if (tech && isRepairOverdue(tech, issue)) return { tone: 'critical', label: 'Repair overdue' };
  if (tech?.stage === 'awaiting_verification') return { tone: 'neutral', label: 'Repair done · verify' };
  if (age > TARGET_HOURS && !tech) return { tone: 'warning', label: active.length ? '48h passed · checking first' : '48h passed · no repair yet' };
  if (age > TARGET_HOURS - 12) return { tone: 'warning', label: `${Math.max(0, Math.round(TARGET_HOURS - age))}h to target` };
  return { tone: 'neutral', label: 'Within target' };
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
      (c.type === 'Basic' && (issue?.confirmation === 'unverified' || visitDays > VERY_STALE_VISIT_DAYS)));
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
    nextAction: nextAction(c, issue, request, overdue, visitDays),
    freshness: freshness(c),
    visitDays,
    needsVerification: needsVerification,
  };
}

function nextAction(c: Cooler, issue: Issue | undefined, r: ServiceRequest | undefined, overdue: boolean, visitDays: number) {
  if (r) {
    if (r.stage === 'awaiting_verification') return 'Verify and close';
    if (overdue) return 'Escalate overdue repair';
    if (r.actionType === 'technician') return r.scheduleConfirmed ? 'Track repair' : 'Track — awaiting schedule';
    if (r.actionType === 'inspection') return 'Track inspection';
    if (r.actionType === 'manager_review') return 'Manager decision';
    return 'Track shopkeeper visit';
  }
  if (issue) {
    if (issue.category === 'cooling_fault' && issue.confirmation === 'confirmed') return 'Send technician to diagnose';
    if (issue.category === 'power') return 'Check power cause';
    if (issue.category === 'stocking') return 'Arrange conversation';
    if (issue.category === 'low_sales') return 'Review relocation';
    return 'Request inspection';
  }
  if (c.condition === 'too_warm') return 'Review alert';
  if (c.condition === 'no_signal') return 'Check connectivity';
  if (c.type === 'Basic' && visitDays > VERY_STALE_VISIT_DAYS) return 'Request inspection';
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
      return { at: addHours(lastEventAt(r, 'Request created') ?? r.createdAt, 4), label: r.actionType === 'technician' ? 'Partner to confirm visit slot' : 'Owner to confirm visit' };
    case 'scheduled':
      return { at: `${r.windowDate}T${r.windowSlot.split('–')[1] ?? '18:00'}:00+05:30`, label: 'Visit outcome' };
    case 'in_progress':
      return { at: addHours(lastEventAt(r) ?? r.createdAt, 4), label: 'Work outcome' };
    case 'awaiting_verification':
      return { at: addHours(lastEventAt(r) ?? r.createdAt, 24), label: 'Verification by manager' };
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
