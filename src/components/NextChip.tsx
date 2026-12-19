import { ArrowRight } from 'lucide-react';
import { activeRequestsFor, isRepairOverdue, needsDecision, lastAsk, issueAgeHours, suspectedMisuse, UNASSIGNED_LATE_HOURS } from '../data/derive';
import { fmtDate, todayIso } from '../data/time';
import { recommend } from '../pages/ActionWizard';
import type { Cooler, Issue, ServiceRequest, Role } from '../data/types';

export type NextStep = { mine: boolean; who: string; text: string; tone: 'critical' | 'warning' | 'primary' | 'success' | 'neutral' };

const SEND: Record<string, string> = { technician: 'assign technician', inspection: 'request inspection', conversation: 'contact shopkeeper', manager_review: 'ask manager' };

/**
 * The one next step on a problem, and whose step it is. Same rules on every list,
 * worded for whoever is looking: "You" when it is their job, the name of who acts otherwise.
 */
export function nextStep(issue: Issue | undefined, cooler: Cooler, requests: ServiceRequest[], role: Role, needsCheck = false): NextStep | null {
  const desk = role === 'desk';
  // A cooler we can't see, with no problem opened yet: someone has to go and look.
  // Both roles may ask for an inspection; the desk then sends the rep (the manager never schedules).
  if (!issue) return needsCheck ? { mine: true, who: 'You', text: 'request inspection', tone: 'primary' } : null;
  if (issue.status === 'closed') return null;
  const req = activeRequestsFor(issue.id, requests)[0];
  const doer = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '').replace(/\s+Technicians?$/, '') : req.assignee) : '';
  const overdue = !!req && isRepairOverdue(req, issue);
  const seniorTold = !!req?.escalations.length;
  const you = (text: string, tone: NextStep['tone']): NextStep => ({ mine: true, who: 'You', text, tone });
  const them = (who: string, text: string): NextStep => ({ mine: false, who, text, tone: 'neutral' });
  const deskOr = (text: string, tone: NextStep['tone']) => (desk ? you(text, tone) : them('Desk', text));

  if (needsDecision(issue, requests)) return desk ? them('Manager', 'move or keep?') : you('move or keep?', 'primary');
  if (req?.stage === 'awaiting_verification') return deskOr('verify cooling', 'success');
  // Late repair: the desk chases it; the manager only asks the desk, never does desk work.
  if (overdue && !seniorTold) return desk ? you('follow up on repair', 'critical') : lastAsk(issue, ['remind']) ? them('Desk', 'follow up on repair') : you('request desk follow-up', 'critical');
  if (!req) {
    if (!desk && issueAgeHours(issue) >= UNASSIGNED_LATE_HOURS && !lastAsk(issue, ['remind'])) return you('request desk follow-up', 'warning');
    const decided = lastAsk(issue, ['move', 'keep', 'replace']);
    if (decided) return deskOr(decided.kind === 'move' ? 'plan the move' : decided.kind === 'replace' ? 'send new cooler' : 'send rep to talk', 'primary');
    if (suspectedMisuse(issue)) return deskOr('review evidence', 'warning');
    return deskOr(SEND[recommend(issue, cooler).type], 'primary');
  }
  if (!req.scheduleConfirmed) return deskOr('confirm visit time', 'warning');
  if (req.stage === 'in_progress') return them(doer, 'at the shop now');
  return them(doer, `visit ${req.windowDate === todayIso() ? 'today' : fmtDate(req.windowDate)}`);
}

/** One small line. A filled chip means it is your job; plain grey text means someone else is on it. */
export function NextChip({ step, shown }: { step: NextStep | null; shown?: string }) {
  if (!step) return null;
  // Don't repeat a name the row already shows next to it.
  const label = !step.mine && shown && shown.startsWith(step.who) ? step.text[0].toUpperCase() + step.text.slice(1) : `${step.who}: ${step.text}`;
  return step.mine
    ? <span className={`next-chip next-chip--${step.tone}`} title={`Next step is yours: ${step.text}`}><ArrowRight size={12} aria-hidden />{label}</span>
    : <span className="next-chip next-chip--other" title={`Next step: ${step.who}: ${step.text}`}>{label}</span>;
}
