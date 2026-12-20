import type { Cooler, Issue, ServiceRequest, ActionType, Stage, Condition, IssueCategory, Diagnosis, DiagnosisStatus, ManagerAsk, ManagerAskKind, DeskOwner } from './types';
import { DESK_TEAMS, DESK_LEAD } from './seed';
import { workOf } from './workflow';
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
/** Field-app findings that mean no power at the shop, not a cooler fault. */
export const POWER_FINDINGS = ['Power cut in area', 'Cooler switched off by shop'];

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
  /** Shared priority: the one ranking every screen uses. Separate from condition, evidence and repair status. */
  priority: Priority;
}

export function viewCooler(c: Cooler, issues: Issue[], requests: ServiceRequest[]): CoolerView {
  const issue = openIssueFor(c.id, issues);
  const request = issue ? activeRequestsFor(issue.id, requests)[0] : undefined;
  const overdue = !!(request && isRepairOverdue(request, issue));
  const visitDays = daysSince(c.lastVisit);
  const awaitingVerification = request?.stage === 'awaiting_verification';

  const confirmed =
    !awaitingVerification &&
    (c.condition === 'too_warm' || faultConfirmed(issue));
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
    // The shared workflow names the next action, so every table and drawer says the same thing.
    nextAction: workOf(c, issue, requests).action,
    freshness: freshness(c),
    visitDays,
    needsVerification: needsVerification,
    priority: priorityOf(c, issue, request, overdue),
  };
}

export function freshness(c: Cooler) {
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

/**
 * A cooling fault counts as confirmed only when a person saw it (a rep inspection after the
 * report found it not cold) or a technician diagnosed it. A sensor reading or a complaint alone never confirms it.
 */
export function faultConfirmed(i: Issue | undefined) {
  if (!i || i.category !== 'cooling_fault') return false;
  if (i.diagnosis?.status === 'confirmed') return true;
  return i.evidence.some((e) => e.kind === 'inspection' && e.at >= i.reportedAt && /not cold|not running|not cooling/i.test(e.value));
}

/** When the work on a request was reported done: the start of the window for fresh proof. */
export function doneAt(r: ServiceRequest) {
  const e = [...r.events].reverse().find((x) => /repair done|Inspection synced/i.test(x.title));
  return e?.at ?? r.inspection?.syncedAt ?? r.createdAt;
}

/** How long a "cold again" check stays good enough to close on. */
export const PROOF_FRESH_HOURS = 24;

export interface Proof { ok: boolean; at: string; source: string; detail: string }
/**
 * The proof on a job waiting for verification: a sensor reading or rep check taken after the work
 * was reported done. A technician saying "fixed" is never proof. null = no proof yet.
 */
export function proofOf(i: Issue, r: ServiceRequest | undefined): Proof | null {
  if (!r || r.stage !== 'awaiting_verification') return null;
  const since = doneAt(r);
  if (i.verifyFailed && i.verifyFailed.at >= since) return { ok: false, at: i.verifyFailed.at, source: i.verifyFailed.source, detail: i.verifyFailed.detail };
  if (i.shopkeeper && !i.shopkeeper.working && i.shopkeeper.at >= since) return { ok: false, at: i.shopkeeper.at, source: 'Shopkeeper', detail: 'Shop says it is still not cold' };
  // What the desk recorded from the rep visit is the proof when it says the cooler works.
  if (r.findings?.kind === 'working') return { ok: true, at: r.findings.at, source: 'Rep visit', detail: `${r.findings.by}: cooler working · ${r.findings.detail}` };
  if (r.findings?.kind === 'power' && r.findings.restored) return { ok: true, at: r.findings.restored.at, source: 'Power check', detail: r.findings.restored.detail };
  if (r.inspection && r.inspection.cooling !== 'not_checked') {
    const ok = r.inspection.cooling === 'cold';
    return { ok, at: r.inspection.at, source: 'Rep inspection', detail: `${r.inspection.by}: ${ok ? 'cold on site' : r.inspection.cooling === 'not_running' ? 'not running' : 'not cold'} · ${r.inspection.finding}` };
  }
  if (i.verification && i.verification.at >= since && hoursSince(i.verification.at) <= PROOF_FRESH_HOURS) return { ok: true, at: i.verification.at, source: i.verification.source, detail: i.verification.detail };
  return null;
}

/** The one default urgency for a new job: it follows the shared priority, on every screen and in the wizard. */
export function urgencyOf(level: PriorityLevel | null): ServiceRequest['priority'] {
  return level === 'high' ? 'High' : level === 'low' || level === null ? 'Low' : 'Medium';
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

/** "Smart cooler" / "Basic cooler": the subtle type line under a cooler ID, everywhere. */
export const typeLabel = (c: Cooler) => (c.type === 'Smart' ? 'Smart cooler' : 'Basic cooler');

/**
 * Current condition, for drawers. Old or missing evidence says "Current condition unknown":
 * it never shows a stale reading as if it were now.
 */
export function conditionOf(c: Cooler): { tone: 'critical' | 'warning' | 'success' | 'neutral'; text: string; sub?: string; unknown: boolean } {
  if (c.type !== 'Smart') {
    if (basicCheckDue(c)) return { tone: 'warning', text: 'Current condition unknown', sub: 'No sensor, and the last inspection is too old to rely on.', unknown: true };
    const insp = c.lastInspection;
    const bad = insp && (insp.cooling === 'not_cold' || insp.cooling === 'not_running');
    return { tone: bad ? 'critical' : 'neutral', text: bad ? 'Not cold at the last inspection' : 'Cold at the last inspection', sub: 'No sensor: nothing live since then.', unknown: false };
  }
  if (c.condition === 'no_signal') return { tone: 'warning', text: 'Current condition unknown', sub: 'The sensor stopped sending.', unknown: true };
  if (c.condition === 'switched_off') return { tone: 'warning', text: `No power for ${c.hoursNoPower} hours`, sub: 'Power cut or switched off at the shop. Cause not known yet.', unknown: false };
  if (c.condition === 'too_warm') return { tone: 'critical', text: `Not cooling · ${c.tempC}°C`, sub: `Above 8°C for ${c.hoursAbove8} hours.`, unknown: false };
  return { tone: 'success', text: `Cooling fine · ${c.tempC}°C`, sub: 'Below 8°C.', unknown: false };
}

/** Where the condition comes from, with a clear label. Smart: sensor reading and time. Basic: last inspection date and rep. */
export function evidenceOf(c: Cooler): { label: string; value: string; stale: boolean } {
  if (c.type !== 'Smart') {
    const at = lastVerified(c);
    const insp = c.lastInspection;
    const by = insp && (insp.syncedAt ?? insp.at) === at ? insp.by : c.rep;
    return { label: 'Last inspection', value: `${fmtDate(at)} (${fmtDaysAgo(at)}) · Rep ${by}`, stale: basicCheckDue(c) };
  }
  const when = c.lastSignal ? fmtAgo(c.lastSignal) : 'never';
  if (c.condition === 'no_signal') return { label: 'Last sensor reading', value: `${when} · nothing since`, stale: true };
  if (c.condition === 'switched_off') return { label: 'Last sensor update', value: `${when} · power lost`, stale: false };
  return { label: 'Sensor reading', value: `${c.tempC}°C · updated ${when}`, stale: false };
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

// ---------------------------------------------------------------------------
// Priority. Proposed prototype rules, not agreed policy: every threshold lives here.
// ---------------------------------------------------------------------------

/** Thresholds behind the priority rules. Change them here; every screen follows. */
export const PRIORITY_RULES = {
  /** Smart sensor above 8°C for at least this long counts as a confirmed cooling problem (High). */
  warmHoursHigh: 2,
  /** A problem that came back this many times... */
  repeatFailures: 1,
  /** ...at a shop selling at least this many cases a month is High (significant business impact). */
  highImpactCases: 25,
  /** No power for at least this long, cause unknown (Medium). */
  noPowerHours: 2,
  /** Sensor silent for at least this long (Medium). */
  silentSensorHours: 6,
  /** Basic cooler not checked by a person for more than this many days: inspection overdue (Medium). */
  overdueInspectionDays: VERY_STALE_VISIT_DAYS,
  /** Basic cooler not checked for more than this many days: routine inspection due (Low). */
  routineInspectionDays: 21,
} as const;

export type PriorityLevel = 'high' | 'medium' | 'low';
export interface Priority {
  /** null = healthy, fresh evidence: "No action needed", outside the priority queue. */
  level: PriorityLevel | null;
  /** Why it has this priority, in a few words. */
  reason: string;
  /** How long it has waited past its target (overdue repair) or since it started, in hours. Sorts within a level. */
  waitingHours: number;
}

export const PRIORITY_LABEL: Record<PriorityLevel, string> = { high: 'High', medium: 'Medium', low: 'Low' };
export const PRIORITY_HINT: Record<PriorityLevel, string> = {
  high: 'Warm 2h+ on the sensor, not cooling seen on site, repair overdue or repeated failure',
  medium: 'Condition unknown: no power, sensor silent, inspection overdue, complaint not confirmed',
  low: 'Routine inspection or non-urgent follow-up',
};
export const PRIORITY_RANK: Record<PriorityLevel, number> = { high: 0, medium: 1, low: 2 };

const hrs = (h: number) => (h < 48 ? `${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'}` : `${Math.round(h / 24)} days`);

/**
 * The one priority rule set, first match wins. Uses the problem's real state, so it moves
 * as soon as a demo action changes it (assign, verify, close, reopen).
 * A basic cooler is never High just because it has no sensor.
 */
export function priorityOf(c: Cooler, issue: Issue | undefined, request: ServiceRequest | undefined, overdue: boolean): Priority {
  const R = PRIORITY_RULES;
  const awaiting = request?.stage === 'awaiting_verification';
  const age = issue ? issueAgeHours(issue) : 0;
  const warm = c.condition === 'too_warm' && c.hoursAbove8 >= R.warmHoursHigh;
  // Seen by a person or diagnosed. A warm sensor is High on its own rule, but it is never called a confirmed fault.
  const repConfirmed = faultConfirmed(issue);
  const reportedWarm = !repConfirmed && issue?.category === 'cooling_fault' && c.condition !== 'too_warm';
  const symptom = c.condition === 'too_warm' ? `Warm for ${hrs(c.hoursAbove8)}` : repConfirmed ? 'Not cooling · seen on site' : reportedWarm ? 'Reported not cooling' : issue ? CATEGORY_LABEL[issue.category] : '';
  const checkDays = daysSince(lastVerified(c));

  // ---- High ----
  if (awaiting && issue && proofOf(issue, request)?.ok === false) return { level: 'high', reason: `Still not cold after the repair · Reopen`, waitingHours: age };
  if (overdue) return { level: 'high', reason: `${symptom} · Repair overdue`, waitingHours: age - TARGET_HOURS };
  if (!awaiting && (warm || repConfirmed)) {
    const again = issue && issue.reopenCount >= R.repeatFailures ? ' · Failed again' : '';
    return { level: 'high', reason: `${symptom}${again}`, waitingHours: issue ? age : c.hoursAbove8 };
  }
  if (issue && issue.status !== 'closed' && issue.reopenCount >= R.repeatFailures && c.casesMonthly >= R.highImpactCases && issue.category === 'cooling_fault')
    return { level: 'high', reason: `Failed ${issue.reopenCount + 1} times · ${c.casesMonthly} cases a month`, waitingHours: age };

  // ---- Medium ----
  if (c.condition === 'switched_off' && c.hoursNoPower >= R.noPowerHours) return { level: 'medium', reason: `No power for ${hrs(c.hoursNoPower)} · Cause unknown`, waitingHours: c.hoursNoPower };
  if (c.condition === 'no_signal' && c.lastSignal && hoursSince(c.lastSignal) >= R.silentSensorHours) return { level: 'medium', reason: `Sensor silent for ${hrs(hoursSince(c.lastSignal))}`, waitingHours: hoursSince(c.lastSignal) };
  if (c.condition === 'too_warm' && !awaiting) return { level: 'medium', reason: `Warm for ${hrs(c.hoursAbove8)} · Watch`, waitingHours: c.hoursAbove8 };
  if (reportedWarm && !awaiting && issue.status !== 'closed') return { level: 'medium', reason: `${issue.source === 'Helpline complaint' ? 'Shop reports not cooling' : 'Reported not cooling'} · Not confirmed`, waitingHours: age };
  if (c.type === 'Basic' && checkDays > R.overdueInspectionDays) return { level: 'medium', reason: `Last inspected ${checkDays} days ago`, waitingHours: checkDays * 24 };
  // A requested inspection is not a complaint: it keeps the priority of what caused it (rules above / below).
  const inspectionAsk = issue && (issue.category === 'condition_unknown' || issue.category === 'no_signal');
  if (issue && !awaiting && !inspectionAsk && (issue.confirmation === 'unverified' || issue.confirmation === 'suspected') && issue.category !== 'stocking' && issue.category !== 'low_sales')
    return { level: 'medium', reason: suspectedMisuse(issue) && issue.category !== 'power' && c.condition !== 'switched_off' ? 'Suspected misuse · Not confirmed' : issue.source === 'Helpline complaint' ? 'Shop complaint · Not checked yet' : `${CATEGORY_LABEL[issue.category]} · Not checked yet`, waitingHours: age };

  // ---- Low ----
  if (awaiting) return { level: 'low', reason: 'Repair reported done · Verify resolution', waitingHours: age };
  if (issue && issue.category === 'low_sales') return { level: 'low', reason: `Low sales · ${c.casesMonthly} cases a month`, waitingHours: age };
  if (issue && issue.category === 'stocking') return { level: 'low', reason: `Other drinks in cooler · Thanda ${c.share}%`, waitingHours: age };
  if (inspectionAsk) return { level: 'low', reason: `Inspection requested · checked ${checkDays} days ago`, waitingHours: age };
  if (issue) return { level: 'low', reason: `${CATEGORY_LABEL[issue.category]} · Follow-up open`, waitingHours: age };
  if (c.type === 'Basic' && checkDays > R.routineInspectionDays) return { level: 'low', reason: `Routine inspection due · ${checkDays} days`, waitingHours: checkDays * 24 };
  if (c.condition === 'switched_off' || c.condition === 'no_signal') return { level: 'low', reason: 'Brief signal gap · Planned check', waitingHours: 0 };

  return { level: null, reason: 'No action needed', waitingHours: 0 };
}

/** Sort by urgency, then by how long it has waited, then by sales. */
export function byPriority(a: CoolerView, b: CoolerView) {
  const ra = a.priority.level ? PRIORITY_RANK[a.priority.level] : 9;
  const rb = b.priority.level ? PRIORITY_RANK[b.priority.level] : 9;
  return ra - rb || b.priority.waitingHours - a.priority.waitingHours || b.cooler.casesMonthly - a.cooler.casesMonthly;
}

/** A problem's condition in a few words: the table's Condition column and the drawer's headline. Never misuse for no power. */
export function problemCondition(i: Issue, c: Cooler): { tone: 'critical' | 'warning' | 'success' | 'neutral'; text: string; sub: string; rank: number } {
  const seen = c.type === 'Smart' ? (c.lastSignal ? `Sensor ${fmtAgo(c.lastSignal)}` : 'No sensor reading') : `Checked ${fmtAgo(lastVerified(c))}`;
  const stale = c.type !== 'Smart' && basicCheckDue(c);
  const sub = stale ? `${seen} · out of date` : seen;
  if (i.status === 'closed') return { tone: 'success', text: 'Fixed', sub: `Closed ${i.closedAt ? fmtAgo(i.closedAt) : ''}`.trim(), rank: 9 };
  if (i.category === 'power' || (c.type === 'Smart' && c.condition === 'switched_off')) return { tone: 'warning', text: 'No power', sub: 'Cause unknown', rank: 2 };
  if (i.category === 'stocking') return { tone: 'neutral', text: 'Stocking concern', sub: `Thanda ${c.share}% of the cooler`, rank: 6 };
  if (i.category === 'low_sales') return { tone: 'neutral', text: 'Low sales', sub: `${c.casesMonthly} cases a month`, rank: 7 };
  if (faultConfirmed(i)) return { tone: 'critical', text: 'Fault confirmed', sub, rank: 0 };
  if (suspectedMisuse(i) && c.condition !== 'switched_off') return { tone: 'warning', text: 'Misuse suspected', sub: 'Not confirmed', rank: 3 };
  if (c.type === 'Smart' && c.condition === 'too_warm') return { tone: 'critical', text: `Not cooling · ${c.tempC}°C`, sub, rank: 1 };
  if (i.source === 'Helpline complaint' && i.confirmation !== 'confirmed') return { tone: 'warning', text: 'Shop says not cooling', sub: 'Not checked yet', rank: 4 };
  const cond = conditionOf(c);
  if (cond.unknown) return { tone: 'warning', text: 'Condition unknown', sub, rank: 5 };
  const sym = symptomState(i);
  return { tone: sym.tone === 'critical' ? 'critical' : cond.tone === 'critical' ? 'critical' : 'neutral', text: sym.tone === 'critical' ? sym.label : cond.tone === 'critical' ? 'Not cold at last check' : 'Reported, not checked', sub, rank: 4 };
}

/**
 * The service desk team and agent who own a problem. Set explicitly by the desk; otherwise the agent
 * who sent the current job; otherwise the zone team's first agent.
 */
export function deskOwnerOf(i: Issue | undefined, c: Cooler, requests: ServiceRequest[]): DeskOwner {
  const t = DESK_TEAMS[c.zone];
  if (i?.deskOwner) return i.deskOwner;
  const req = i ? activeRequestsFor(i.id, requests)[0] : undefined;
  const by = req?.createdBy.replace(/^Service Desk · /, '');
  const agent = by && (by === DESK_LEAD || t.agents.includes(by)) ? by : t.agents[0];
  return { team: t.team, agent };
}

/** Desk agents anyone may own a problem: the zone team first, then the national lead. */
export function deskAgentsFor(c: Cooler): DeskOwner[] {
  const t = DESK_TEAMS[c.zone];
  return [...t.agents.map((agent) => ({ team: t.team, agent })), { team: 'Service desk · National', agent: DESK_LEAD }];
}

/** The problem on this cooler closed most recently, if within `days` days. */
export function recentlyClosed(coolerId: string, issues: Issue[], days = 14): Issue | undefined {
  return issues
    .filter((i) => i.coolerId === coolerId && i.status === 'closed' && i.closedAt && hoursSince(i.closedAt) <= days * 24)
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))[0];
}

/** The latest escalation a zonal manager raised on this job, if any. */
export function managerEscalation(req: ServiceRequest | undefined) {
  return req ? [...req.escalations].reverse().find((e) => e.role === 'manager') : undefined;
}

/**
 * What the desk and the manager both see about an escalation, said the same everywhere:
 * "Escalated by Manager", then "Awaiting follow-up" until the desk records one.
 */
export function escalationState(req: ServiceRequest | undefined) {
  const esc = managerEscalation(req);
  if (!esc) return null;
  return { esc, awaiting: !esc.followUp, label: 'Escalated by Manager', status: esc.followUp ? `Followed up · ${fmtAgo(esc.followUp.at)}` : 'Awaiting follow-up' };
}

/** Resolved within the last 7 days: what the manager's "Resolved this week" counts. */
export const RESOLVED_WEEK_HOURS = 7 * 24;
export const resolvedThisWeek = (i: Issue) => i.status === 'closed' && !!i.closedAt && hoursSince(i.closedAt) <= RESOLVED_WEEK_HOURS;

/**
 * How a problem was resolved, read the same in the drawer, the resolution dialog and the tables.
 * Smart coolers are proven by the sensor when it reports; basic ones by a field inspection.
 */
export function resolutionOf(issue: Issue, cooler: Cooler, requests: ServiceRequest[]) {
  const reqs = requests.filter((r) => r.issueId === issue.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const req = reqs.find((r) => r.stage !== 'closed') ?? reqs[0];
  const who = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee) : undefined;
  const v = issue.verification;
  const closedEv = [...issue.events].reverse().find((e) => e.title.startsWith('Closed'));
  const doneEv = [...issue.events, ...(req?.events ?? [])].filter((e) => /reports repair done|Inspection synced/.test(e.title)).sort((a, b) => b.at.localeCompare(a.at))[0];
  const verifiedBy = !v ? undefined
    : v.source === 'Sensor reading' ? 'Smart sensor (automatic)'
    : v.source === 'Rep inspection' ? `${v.detail.split(':')[0]} · field inspection`
    : who ?? 'Technician';
  const sensorOk = cooler.type === 'Smart' && cooler.condition !== 'no_signal' && cooler.condition !== 'no_live_data';
  return {
    req,
    closed: issue.status === 'closed',
    reportedDone: req?.stage === 'awaiting_verification' || issue.status === 'closed',
    completedAt: doneEv?.at,
    repair: req?.outcome ?? (req ? `${who} · ${req.actionType === 'technician' ? 'repair' : 'visit'} done` : undefined),
    repairedBy: who,
    evidence: v ? { kind: v.source === 'Sensor reading' ? 'Sensor reading' : 'Field inspection', detail: v.detail, at: v.at } : undefined,
    /** What will prove it, while it waits: the sensor if it reports, otherwise a rep on site. */
    needs: sensorOk ? 'Sensor reading below 8°C' : 'Field inspection by the rep',
    verifiedBy,
    closedAt: issue.closedAt,
    closedBy: closedEv?.actor.replace(/^Service Desk · /, '').replace(/^Zonal Manager · /, ''),
  };
}
