import type { Cooler, Issue, ServiceRequest, ManagerAsk } from './types';
import {
  activeRequestsFor, isRepairOverdue, needsDecision, lastAsk, suspectedMisuse, faultConfirmed, proofOf, basicCheckDue,
  lastVerified, PRIORITY_RULES, issueAgeHours, UNASSIGNED_LATE_HOURS, type Proof,
} from './derive';
import { daysSince, fmtAgo, fmtDate, hoursSince, todayIso } from './time';

/**
 * The one workflow every screen reads: what stage a cooler's problem is in, who acts next and
 * what that action is called. Overview, Coolers, Problems and both drawers all use this, so a
 * click in one place moves every other place the same way.
 *
 * Priority (how urgent), condition (what the cooler is doing) and stage (where the work is) are
 * three separate things: this file is only the stage.
 */
export type StageKey =
  | 'healthy'      // nothing wrong, fresh evidence
  | 'inspect'      // no power, sensor silent, basic cooler not checked: someone must look
  | 'diagnose'     // sensor says too warm, cause unknown
  | 'assign_tech'  // a fault confirmed on site or by a technician
  | 'misuse'       // misuse suspected from a photo: review the evidence first
  | 'shopkeeper'   // other drinks in the cooler: talk to the shop
  | 'business'     // low sales: the manager decides keep or move
  | 'decided'      // the manager decided; the desk acts on it
  | 'schedule'     // assigned, visit time not confirmed
  | 'overdue'      // repair past the 48h target
  | 'in_field'     // visit booked or under way: the assignee acts
  | 'findings'     // the rep visited: the desk records what the visit found
  | 'power_check'  // the rep found a power cut: check power is back before closing
  | 'verify'       // reported done: needs fresh proof it is cold
  | 'close'        // fresh proof it is cold: close it
  | 'reopen'       // the check found it still not cold
  | 'closed';

export type Owner = 'desk' | 'manager' | 'field' | null;

export interface Work {
  stage: StageKey;
  owner: Owner;
  /** Who acts next, as people read it: "Service desk", "Zonal manager", "CoolServe", "Vikram Singh". */
  ownerName: string;
  /** The next action, in the words of the table everyone agreed: "Request inspection", "Confirm visit time"… */
  action: string;
  /** One line on why this is the next step. */
  why: string;
  /** Pending ownership, said plainly, when someone asked and the owner has not acted yet. */
  pending?: string;
  req?: ServiceRequest;
  proof: Proof | null;
  decision?: ManagerAsk;
}

const doerOf = (r: ServiceRequest) => (r.actionType === 'technician' ? r.team.replace(/\s*\(.*\)$/, '').replace(/\s+Technicians?$/, '') : r.assignee);

/** A decision the desk has not acted on yet: no job was created after it. */
export function openDecision(i: Issue, requests: ServiceRequest[]) {
  const d = lastAsk(i, ['move', 'keep', 'replace']);
  if (!d) return undefined;
  return requests.some((r) => r.issueId === i.id && r.createdAt >= d.at) ? undefined : d;
}

/** No live view of the cooler, or a basic cooler due a check: someone has to go and look. */
export function needsLook(c: Cooler) {
  return c.condition === 'no_signal' || c.condition === 'switched_off' || basicCheckDue(c) || (c.type === 'Basic' && daysSince(lastVerified(c)) > PRIORITY_RULES.routineInspectionDays);
}

export function workOf(c: Cooler, issue: Issue | undefined, requests: ServiceRequest[]): Work {
  const desk = (stage: StageKey, action: string, why: string, extra: Partial<Work> = {}): Work => ({ stage, owner: 'desk', ownerName: 'Service desk', action, why, proof: null, ...extra });

  if (!issue) {
    if (c.condition === 'too_warm') return desk('diagnose', 'Request inspection', 'Sensor says warm. Cause not known yet.');
    if (needsLook(c)) {
      if (c.condition === 'no_signal' || c.condition === 'switched_off') return desk('inspect', 'Request inspection', c.condition === 'no_signal' ? 'Sensor is not sending. Cause not known.' : 'No power. Could be a power cut or switched off.');
      return desk('inspect', 'Request inspection', `Basic cooler, data stale. Last checked ${daysSince(lastVerified(c))} days ago.`);
    }
    return { stage: 'healthy', owner: null, ownerName: '', action: 'No action', why: c.type === 'Smart' ? 'Sensor says it is cold.' : 'Checked recently.', proof: null };
  }
  if (issue.status === 'closed') return { stage: 'closed', owner: null, ownerName: '', action: 'No action', why: 'Fixed, verified and closed.', proof: null };

  const req = activeRequestsFor(issue.id, requests)[0];
  const asked = issue.source === 'Manager request' && !req ? `Requested by ${issue.reportedBy} · ${fmtAgo(issue.reportedAt)} · not assigned yet` : undefined;
  const reminded = lastAsk(issue, ['remind']);
  const nudge = reminded && (!req || req.createdAt < reminded.at) ? `Follow-up requested by ${reminded.by} · ${fmtAgo(reminded.at)}` : undefined;

  // The manager's decision comes first: it can end a job that is still open (a replacement).
  const decision = openDecision(issue, requests);
  if (decision) {
    const action = decision.kind === 'move' ? 'Plan the move' : decision.kind === 'replace' ? 'Arrange replacement' : 'Send rep to talk to the shop';
    return desk('decided', action, `${decision.by} decided ${fmtAgo(decision.at)}${decision.reason ? `: ${decision.reason}` : ''}.`, { decision, pending: `${decision.kind === 'keep' ? 'Keep decided' : decision.kind === 'move' ? 'Move approved' : 'Replacement approved'} by ${decision.by} · service desk has not acted yet`, req });
  }

  if (req) {
    const who = doerOf(req);
    if (req.stage === 'awaiting_verification') {
      // A rep visit is read by the desk first: one of five findings decides the next step.
      if (req.actionType === 'inspection' && !req.findings && req.inspection?.cooling !== 'cold') {
        return desk('findings', 'Record visit findings', `${who} visited${req.inspection ? `: ${req.inspection.finding}` : ''}. Record what the visit found.`, { req });
      }
      if (req.findings?.kind === 'power' && !req.findings.restored) {
        return desk('power_check', 'Check power restoration', `${who} found a power cut at the shop. Check power is back and the cooler is cold.`, { req });
      }
      const proof = proofOf(issue, req);
      if (proof && !proof.ok) return desk('reopen', 'Reopen', `${proof.source} found it still not cold.`, { req, proof });
      if (proof?.ok) return desk('close', 'Close issue', `Fresh proof it is cold: ${proof.source.toLowerCase()}.`, { req, proof });
      return desk('verify', 'Verify resolution', `${req.actionType === 'technician' ? 'Technician says fixed' : 'Visit done'}. Needs fresh proof it is cold.`, { req, proof });
    }
    if (isRepairOverdue(req, issue)) return desk('overdue', 'Follow up on repair', `Open ${Math.round(issueAgeHours(issue))}h, past the 48h target.`, { req, proof: null, pending: nudge });
    if (!req.scheduleConfirmed) return desk('schedule', 'Confirm visit time', `${who} has not confirmed a visit time.`, { req, pending: nudge });
    // A confirmed rep visit whose day has come: the desk records what it found.
    if (req.actionType === 'inspection' && !req.findings && (req.stage === 'in_progress' || req.windowDate <= todayIso())) {
      return desk('findings', 'Record visit findings', `${who}'s visit was confirmed for ${fmtDate(req.windowDate)}, ${req.windowSlot}. Record what the visit found.`, { req });
    }
    return { stage: 'in_field', owner: 'field', ownerName: who, action: req.actionType === 'technician' ? 'Update repair status' : req.stage === 'in_progress' ? 'At the shop now' : 'Visit booked', why: req.actionType === 'technician' ? 'Record what the technician reports.' : `${who} updates it from the phone app.`, req, proof: null, pending: nudge };
  }

  if (needsDecision(issue, requests)) return { stage: 'business', owner: 'manager', ownerName: 'Zonal manager', action: 'Business review', why: 'Low sales. Only the manager decides to keep or move the cooler.', proof: null };
  const pending = asked ?? nudge ?? `Waiting ${Math.round(issueAgeHours(issue))}h · not assigned yet`;
  // What the last rep visit found decides the next step on the same problem.
  const f = issue.findings;
  if (f?.kind === 'fault' && issue.category === 'cooling_fault') return desk('assign_tech', 'Assign technician', `Ready for repair: ${f.fault ?? 'technical fault'} confirmed on the rep visit.`, { pending });
  if (f?.kind === 'unclear') return desk('inspect', 'Request further inspection', `Rep visit could not find the cause: ${f.detail}`, { pending });
  if (f?.kind === 'misuse') return desk('misuse', 'Contact shopkeeper', `Rep saw incorrect usage: ${f.detail}`, { pending });
  // Power is never misuse: misuse is only ever suspected for a cooler that has power.
  if (suspectedMisuse(issue) && issue.category !== 'power' && c.condition !== 'switched_off') return desk('misuse', 'Review evidence', 'Misuse only suspected from a photo. Not confirmed.', { pending });
  if (issue.category === 'stocking') return desk('shopkeeper', 'Contact shopkeeper', 'Other drinks fill the cooler. Cooling is fine.', { pending });
  if (issue.category === 'cooling_fault' && faultConfirmed(issue)) return desk('assign_tech', 'Assign technician', 'Fault confirmed on site. A technician repairs it.', { pending });
  if (issue.category === 'power' || c.condition === 'switched_off' || c.condition === 'no_signal') return desk('inspect', 'Request inspection', issue.category === 'power' || c.condition === 'switched_off' ? 'No power. Could be a power cut or switched off.' : 'Sensor is not sending. Cause not known.', { pending });
  if (issue.source === 'Helpline complaint') return desk('diagnose', 'Request inspection', 'Shop complaint, not checked yet.', { pending });
  if (issue.category === 'cooling_fault') return desk('diagnose', 'Request inspection', c.type === 'Smart' && c.condition === 'too_warm' ? 'Sensor says warm. Cause not known yet.' : 'Fault suspected, not confirmed.', { pending });
  return desk('inspect', 'Request inspection', c.type === 'Basic' ? 'Basic cooler, data stale. Someone must check on site.' : 'No live data. Someone must check on site.', { pending });
}

/** Has the manager been waiting on the desk long enough to ask for a follow-up? */
export function deskIsLate(issue: Issue | undefined, w: Work) {
  if (!issue || w.owner !== 'desk' || w.stage === 'close' || w.stage === 'verify' || lastAsk(issue, ['remind'])) return false;
  if (w.stage === 'overdue') return true;
  // After a manager decision the desk's clock starts at the decision, not when the problem was raised.
  if (w.stage === 'decided' && w.decision) return hoursSince(w.decision.at) >= UNASSIGNED_LATE_HOURS;
  return !w.req && issueAgeHours(issue) >= UNASSIGNED_LATE_HOURS;
}

/** The one action a role can take next. The drawer wires each key to its dialog. */
export type ActKey =
  | 'inspect' | 'diagnose' | 'assign_tech' | 'review_misuse' | 'contact_shop' | 'act_decision'
  | 'confirm_time' | 'follow_up' | 'update_status' | 'verify' | 'close' | 'reopen'
  | 'ask_inspection' | 'business_review' | 'request_follow_up' | 'escalate'
  | 'record_findings' | 'check_power';

export type Tone = 'critical' | 'warning' | 'primary' | 'success' | 'neutral';
export interface Step { mine: boolean; who: string; text: string; tone: Tone; act?: ActKey }

const DESK_ACT: Partial<Record<StageKey, ActKey>> = {
  inspect: 'inspect', diagnose: 'diagnose', assign_tech: 'assign_tech', misuse: 'review_misuse', shopkeeper: 'contact_shop',
  decided: 'act_decision', schedule: 'confirm_time', overdue: 'follow_up', verify: 'verify', close: 'close', reopen: 'reopen',
  findings: 'record_findings', power_check: 'check_power',
};
const TONE: Partial<Record<StageKey, Tone>> = { overdue: 'critical', reopen: 'critical', misuse: 'warning', schedule: 'warning', verify: 'success', close: 'success', power_check: 'warning' };

/**
 * The next step for whoever is looking. Manager: reviews, asks the desk, escalates, decides the
 * business case. Desk: assigns, schedules, tracks, verifies and closes. Same input, same answer, on every screen.
 */
export function stepFor(w: Work, issue: Issue | undefined, role: 'manager' | 'desk'): Step | null {
  if (w.stage === 'healthy' || w.stage === 'closed') return null;
  const tone = TONE[w.stage] ?? 'primary';
  const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
  if (role === 'desk') {
    if (w.owner === 'manager') return { mine: false, who: 'Manager', text: 'business review', tone: 'neutral' };
    if (w.owner === 'field') return w.req?.actionType === 'technician' ? { mine: true, who: 'You', text: 'update repair status', tone: 'neutral', act: 'update_status' } : { mine: false, who: w.ownerName, text: lower(w.action), tone: 'neutral' };
    return { mine: true, who: 'You', text: lower(w.action), tone, act: DESK_ACT[w.stage] };
  }
  // Manager
  if (!issue) return { mine: true, who: 'You', text: 'ask desk for inspection', tone: 'primary', act: 'ask_inspection' };
  if (w.owner === 'manager') return { mine: true, who: 'You', text: 'business review', tone: 'primary', act: 'business_review' };
  if (w.stage === 'overdue') {
    if (!lastAsk(issue, ['remind'])) return { mine: true, who: 'You', text: 'request follow-up', tone: 'critical', act: 'request_follow_up' };
    if (!w.req?.escalations.some((e) => e.role === 'manager')) return { mine: true, who: 'You', text: 'escalate', tone: 'critical', act: 'escalate' };
  }
  // A basic cooler nobody has looked at: the manager's ask is an inspection, said in those words.
  if (w.stage === 'inspect' && !w.req && issue.source === 'Visit gap' && !lastAsk(issue, ['remind'])) return { mine: true, who: 'You', text: 'ask desk for inspection', tone: 'primary', act: 'ask_inspection' };
  if (deskIsLate(issue, w)) return { mine: true, who: 'You', text: 'request follow-up', tone: 'warning', act: 'request_follow_up' };
  return { mine: false, who: w.owner === 'field' ? w.ownerName : 'Desk', text: lower(w.action), tone: 'neutral' };
}
