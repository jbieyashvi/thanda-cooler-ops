import type { CoolerView } from './derive';
import { lastAsk, recentlyClosed, managerEscalation } from './derive';
import { workOf, stepFor } from './workflow';
import { fmtAgo } from './time';
import type { Issue, ServiceRequest } from './types';

/** What a job's row button says once it is with someone else. */
export function viewLabel(r: ServiceRequest) {
  return r.actionType === 'technician' ? 'View repair' : r.actionType === 'inspection' ? 'View inspection' : 'View visit';
}

/** The one contextual action a cooler offers, shared by the table row and the drawer footer. */
export type InlineKind = 'escalate' | 'inspect' | 'repair' | 'resolution' | 'review' | 'desk' | 'request';

/**
 * The one thing a zonal manager can do from the row. Managers request or escalate; the service desk
 * assigns. Once a request or escalation is in, the row says so instead of offering it again.
 */
export function inlineFor(v: CoolerView, requests: ServiceRequest[], issues: Issue[]):
  | { kind: InlineKind; label: string; issueId?: string }
  | { done: string; tone: 'critical' | 'warning' | 'muted' }
  | null {
  const c = v.cooler;
  const issue = v.issue;
  if (!issue) {
    const closed = recentlyClosed(c.id, issues);
    if (closed) return { kind: 'resolution', label: 'View resolution', issueId: closed.id };
    const w = workOf(c, undefined, requests);
    return w.stage === 'healthy' ? null : { kind: 'inspect', label: 'Request inspection' };
  }
  const w = workOf(c, issue, requests);
  if (w.owner === 'manager') return { kind: 'review', label: 'Review', issueId: issue.id };
  if (w.stage === 'decided') return null;
  const req = w.req;
  if (req) {
    if (v.overdue) {
      const esc = managerEscalation(req);
      return esc ? { done: esc.followUp ? `Escalated · followed up ${fmtAgo(esc.followUp.at)}` : `Escalated · awaiting follow-up`, tone: 'warning' } : { kind: 'escalate', label: 'Escalate', issueId: issue.id };
    }
    return { kind: 'repair', label: viewLabel(req), issueId: issue.id };
  }
  // A rep visit already found the cause: the desk owns the next step, so the manager sees where it stands.
  if (issue.findings?.kind === 'fault') return { done: `Ready for repair · desk assigning technician`, tone: 'muted' };
  if (issue.findings?.kind === 'unclear') return { done: `Cause unclear · desk sending further inspection`, tone: 'muted' };
  if (issue.findings?.kind === 'misuse') return { done: `Incorrect usage · desk contacting the shop`, tone: 'muted' };
  if (issue.source === 'Manager request') return { done: `Inspection requested · ${fmtAgo(issue.reportedAt)}`, tone: 'muted' };
  const asked = lastAsk(issue, ['remind']);
  if (asked) return { done: `Inspection requested · ${fmtAgo(asked.at)}`, tone: 'muted' };
  return { kind: 'inspect', label: 'Request inspection', issueId: issue.id };
}

/**
 * Service desk: its own next step from the shared workflow (assign, confirm time, verify…), opened as a dialog.
 * When the next move is someone else's, the job summary instead.
 */
export function deskInlineFor(v: CoolerView, requests: ServiceRequest[], issues: Issue[]):
  | { kind: InlineKind; label: string; issueId?: string; tone?: 'danger' }
  | null {
  const w = workOf(v.cooler, v.issue, requests);
  const step = stepFor(w, v.issue, 'desk');
  if (step?.mine && step.act) {
    return { kind: 'desk', label: step.act === 'follow_up' ? 'Follow up' : w.action, issueId: v.issue?.id };
  }
  if (v.issue && w.req) return { kind: 'repair', label: viewLabel(w.req), issueId: v.issue.id };
  if (!v.issue) {
    const closed = recentlyClosed(v.cooler.id, issues);
    if (closed) return { kind: 'resolution', label: 'View resolution', issueId: closed.id };
  }
  return null;
}

