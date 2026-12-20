import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useStore, actorFor } from '../state/store';
import { activeRequestsFor, activeRequestForCooler, openIssueFor, issueAgeHours, canReplace, lastAsk, viewCooler, urgencyOf, deskOwnerOf, deskAgentsFor, managerEscalation, escalationState } from '../data/derive';
import { fmtDuration, fmtDate, fmtDateTime, fmtAgo, todayIso, nowIso, isoDateOnly, addHours, daysSince, hoursSince } from '../data/time';
import { TECH_PARTNER } from '../data/seed';
import { workOf, stepFor, type Work, type Step, type ActKey } from '../data/workflow';
import { Modal } from './ui';
import { VerifyDialog } from './VerifyDialog';
import { DecisionDialog, BusinessReviewDialog, type Decision } from './DecisionDialog';
import { ConfirmDialog, type ConfirmSpec } from './ConfirmDialog';
import { AssignDialog, type AssignInput } from './AssignDialog';
import { FindingsDialog, PowerCheckDialog } from './FindingsDialog';
import { FINDING_LABEL, FINDING_NEXT } from '../data/findings';
import { routeFor } from '../pages/ActionWizard';
import type { ActionType, Cooler, DeskOwner, Issue, IssueCategory, IssueSource, ServiceRequest } from '../data/types';

export interface FootAction { label: string; onClick: () => void; tone?: 'primary' | 'danger'; tag?: string }

/** The desk's send actions, named the same everywhere. */
const SEND_LABEL: Record<ActionType, string> = { technician: 'Assign technician', inspection: 'Request inspection', conversation: 'Contact shopkeeper', manager_review: 'Send to manager' };
const SEND_WHY: Record<ActionType, string> = {
  technician: 'Desk chose a technician visit to repair the cooler.',
  inspection: 'Desk asked the rep to check the cooler on site first.',
  conversation: 'Desk asked the rep to talk to the shopkeeper on the next visit.',
  manager_review: 'Desk asked the zonal manager to decide on this cooler.',
};
/** Stages where the desk still has to send someone, and the work the workflow recommends for each. */
const REC_BY_STAGE: Partial<Record<Work['stage'], ActionType>> = { inspect: 'inspection', diagnose: 'inspection', assign_tech: 'technician', shopkeeper: 'conversation', misuse: 'conversation' };
/**
 * Only the work that fits the problem. No power is never treated as misuse,
 * so it never offers a shopkeeper conversation; sales problems never get a technician.
 */
function sendOptions(category: IssueCategory, stage: Work['stage']): ActionType[] {
  if (stage === 'misuse') return ['conversation', 'inspection'];
  switch (category) {
    case 'stocking': return ['conversation', 'inspection', 'manager_review'];
    case 'low_sales': return ['manager_review', 'conversation'];
    default: return ['inspection', 'technician']; // cooling_fault, power, no_signal, condition_unknown
  }
}

const SLOT = '10:00–13:00';

/**
 * Every action a drawer offers, for one cooler and its open problem, read from the shared workflow.
 * One primary action (the workflow's next step for this role) and the rest in a menu.
 * Each one asks first in a dialog, then shows a toast with Undo.
 */
export function useWorkActions(coolerId: string | undefined, issueId?: string) {
  const { state, dispatch, toast } = useStore();
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [business, setBusiness] = useState(false);
  const [dialog, setDialog] = useState<'reassign' | 'status' | 'reschedule' | null>(null);
  const [assign, setAssign] = useState<{ type: ActionType; reason: string } | null>(null);
  const [statusWant, setStatusWant] = useState<'onsite' | 'fixed' | undefined>(undefined);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [findingsOpen, setFindingsOpen] = useState<'findings' | 'power' | null>(null);
  const cooler = coolerId ? state.coolers.find((c) => c.id === coolerId) : undefined;
  if (!cooler) return null;
  const issue: Issue | undefined = issueId ? state.issues.find((i) => i.id === issueId) : openIssueFor(cooler.id, state.issues);
  const desk = state.role === 'desk';
  const w: Work = workOf(cooler, issue, state.requests);
  const step: Step | null = stepFor(w, issue, state.role);
  const req = issue ? activeRequestsFor(issue.id, state.requests)[0] : undefined;
  const prio = viewCooler(cooler, state.issues, state.requests).priority;
  const urgency = urgencyOf(prio.level);
  const age = issue ? issueAgeHours(issue) : 0;
  const team = req?.team.replace(/\s*\(.*\)$/, '');
  const who = req ? (req.actionType === 'technician' ? team! : req.assignee) : '';
  const seniorFor = req?.actionType === 'technician' ? `${team} supervisor` : 'Regional sales manager';
  const canMsg = cooler.contactPref === 'whatsapp' || cooler.contactPref === 'sms';
  const dayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();

  // Undo puts the whole demo back exactly as it was before the click.
  const withUndo = (msg: string, tone: 'success' | 'warning', run: () => void) => {
    const before = state;
    run();
    toast(msg, tone, { label: 'Undo', run: () => dispatch({ type: 'RESET', state: before }) });
  };

  // ---- Building blocks ----
  const newIssueId = () => {
    let id = `ISS-${cooler.id.slice(3)}`;
    if (state.issues.some((i) => i.id === id)) id = `${id}-${state.issues.filter((i) => i.coolerId === cooler.id).length + 1}`;
    return id;
  };
  const openIssue = (category: IssueCategory, title: string, detail: string, source: IssueSource) => {
    const id = newIssueId();
    dispatch({ type: 'CREATE_ISSUE', issue: { id, coolerId: cooler.id, title, category, confirmation: 'unverified', source, detail } });
    return id;
  };
  const noIssueCase = (): { category: IssueCategory; title: string; detail: string } =>
    cooler.condition === 'too_warm'
      ? { category: 'cooling_fault', title: 'Sensor says warm. Cause not known yet.', detail: `Sensor ${cooler.tempC ?? '—'}°C, above 8°C for ${cooler.hoursAbove8}h. Not confirmed as a fault.` }
      : cooler.condition === 'no_signal'
        ? { category: 'no_signal', title: 'Sensor not sending. Someone needs to check.', detail: `No sensor data since ${cooler.lastSignal ? fmtDateTime(cooler.lastSignal) : 'unknown'}.` }
        : cooler.condition === 'switched_off'
          ? { category: 'power', title: 'No power. Cause not known.', detail: `No power for ${cooler.hoursNoPower}h.` }
          : { category: 'condition_unknown', title: "Can't see this cooler. Someone needs to check.", detail: `Basic cooler not checked for ${daysSince(cooler.lastVisit)} days.` };

  /**
   * Desk sends a job: the shared assign dialog (who, when, why), never a page change.
   * The job then reads "Assigned · visit not confirmed" until Confirm visit time.
   */
  const send = (type: ActionType, reason: string) => setAssign({ type, reason: reason.length >= 10 ? reason : SEND_WHY[type] });
  const doAssign = (type: ActionType, v: AssignInput) => {
    if (activeRequestForCooler(cooler.id, state.requests, type)) { toast('Already assigned · this cooler has an open job of that kind', 'warning'); return; }
    const first = v.assignee.replace(/ dispatch$/, '');
    withUndo(type === 'manager_review' ? `Sent to ${first}` : `Assigned to ${first} · visit not confirmed`, 'success', () => {
      const iid = issue?.id ?? (() => { const n = noIssueCase(); return openIssue(n.category, n.title, n.detail, cooler.type === 'Basic' ? 'Visit gap' : 'Sensor alert'); })();
      const r = buildRequest(iid, type, { team: v.team, assignee: v.assignee }, v.reason, v.notes);
      dispatch({ type: 'CREATE_REQUEST', request: { ...r, windowDate: v.date, windowSlot: v.slot } });
    });
  };
  const buildRequest = (iid: string, type: ActionType, route: { team: string; assignee: string }, reason: string, notes: string): ServiceRequest => {
    const base = `TH-${cooler.id.slice(3)}`;
    let key = base;
    let n = 2;
    while (state.requests.some((r) => r.id === key)) key = `${base}-${n++}`;
    const msgOk = cooler.consent || cooler.contactPref === 'call' || cooler.contactPref === 'none';
    return {
      id: key, issueId: iid, coolerId: cooler.id, actionType: type, team: route.team, assignee: route.assignee,
      windowDate: isoDateOnly(addHours(nowIso(), 24)), windowSlot: SLOT, scheduleConfirmed: false, priority: urgency, reason, notes,
      shopkeeperPref: msgOk ? cooler.contactPref : 'none', stage: 'assigned', createdAt: nowIso(), createdBy: actorFor(state.role, state.zone), escalations: [], events: [],
    };
  };

  const lateWhy = `Repair late — open ${fmtDuration(age)}`;
  const visitNow = !req ? '' : req.stage === 'in_progress' ? 'technician at the shop, not fixed yet'
    : req.scheduleConfirmed ? `visit booked ${fmtDate(req.windowDate)}, ${req.windowSlot}` : 'visit time still not confirmed';
  // Manager: tells someone senior the job is late. Priority, status and owner stay as they are.
  const escalate = () => {
    if (!req || !issue) return;
    const already = managerEscalation(req);
    if (already) { toast(`Already escalated to ${already.to} · ${fmtAgo(already.at)}`, 'warning'); return; }
    const desker = deskOwnerOf(issue, cooler, state.requests);
    setConfirm({
      title: 'Escalate this repair?',
      intro: `${seniorFor} is told the job is late. The service desk still owns it and follows up. Priority and repair status do not change.`,
      facts: [
        ['Cooler', <><span className="mono">{cooler.id}</span> · {cooler.shop}</>],
        ['Problem', <span className="mono">{issue.id}</span>],
        ['Current owner', <>{who} · job <span className="mono">{req.id}</span><div className="muted small">Desk: {desker.agent} · {desker.team}</div></>],
        ['Overdue', <span className="text-critical">Open {fmtDuration(age)}, past the 48h target · {visitNow}</span>],
        ['Escalate to', seniorFor],
      ],
      note: { label: 'Note for the service desk', placeholder: 'e.g. Shop has called twice today' },
      ok: 'Escalate',
      run: (note) => withUndo(`Escalated to ${seniorFor} · service desk to follow up`, 'warning', () => dispatch({ type: 'ESCALATE', requestId: req.id, to: seniorFor, reason: lateWhy, note })),
    });
  };
  // Desk: chases the job. Answers a manager escalation when there is one; it stays in the history.
  const followUp = () => {
    if (!req || !issue) return;
    const es = escalationState(req);
    const lastAt = req.escalations.map((e) => e.followUp?.at ?? '').sort().pop();
    if (!es?.awaiting && lastAt && hoursSince(lastAt) < 4) { toast(`Already followed up · ${fmtAgo(lastAt)}`, 'warning'); return; }
    const desker = deskOwnerOf(issue, cooler, state.requests);
    const e = es?.awaiting ? es.esc : undefined;
    setConfirm({
      title: 'Follow up on this repair?',
      intro: `We chase ${who} and tell ${e?.to ?? seniorFor} the job is late${canMsg ? '. The shop gets a sorry message' : ''}. The job stays with ${who}${e ? ', and the manager sees it as followed up' : ''}.`,
      facts: [
        ['Cooler', <><span className="mono">{cooler.id}</span> · {cooler.shop}</>],
        ['Problem', <span className="mono">{issue.id}</span>],
        ...(e ? [['Escalated by', <span className="text-warning">{e.by ?? 'Zonal manager'} · {fmtDateTime(e.at)}{e.note ? <div className="muted small">“{e.note}”</div> : null}</span>] as [string, ReactNode]] : []),
        ['Current owner', <>{who} · job <span className="mono">{req.id}</span><div className="muted small">Desk: {desker.agent} · {desker.team}</div></>],
        ['Overdue', <span className="text-critical">Open {fmtDuration(age)}, past the 48h target · {visitNow}</span>],
        ['Tell', e?.to ?? seniorFor],
      ],
      note: { label: 'What you did', placeholder: 'e.g. Called CoolServe, technician goes today 4 pm' },
      ok: 'Record follow-up',
      run: (note) => withUndo(e ? `Followed up · ${e.by ?? 'manager'} sees it` : `Followed up · ${seniorFor} told`, 'success', () => dispatch({ type: 'FOLLOW_UP', requestId: req.id, to: e?.to ?? seniorFor, reason: lateWhy, note })),
    });
  };
  const confirmTime = () => {
    if (!req) return;
    const when = dayPassed ? `Today, ${req.windowSlot}` : `${fmtDate(req.windowDate)}, ${req.windowSlot}`;
    setConfirm({
      title: 'Confirm the visit time?',
      intro: `Only confirm after ${who} agreed this time on the call. The shop and the manager will see it as booked.`,
      facts: [['Who', who], ['Visit', <>{when}{dayPassed && <span className="text-warning"> · moved from {fmtDate(req.windowDate)}</span>}</>], ['Job', <span className="mono">{req.id}</span>]],
      ok: 'Confirm visit time',
      run: () => withUndo('Visit time confirmed', 'success', () => dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: `${who} (on call)`, ...(dayPassed ? { date: todayIso() } : {}) })),
    });
  };
  const askInspection = () => {
    const n = noIssueCase();
    if (issue) {
      // The problem is already open: the ask goes to the desk on it, no second problem.
      setConfirm({
        title: 'Ask the service desk for an inspection?',
        intro: 'The service desk sees your request at the top of its list and assigns a rep. You do not assign anyone.',
        facts: [['Shop', `${cooler.shop} · ${cooler.area}`], ['Cooler', `${cooler.id} · ${cooler.type}`], ['Problem', issue.id], ['Why', n.detail], ['Open for', fmtDuration(age)], ['Desk owner', (() => { const d = deskOwnerOf(issue, cooler, state.requests); return `${d.agent} · ${d.team}`; })()], ['Then', `Service desk assigns a rep (usually ${cooler.rep})`]],
        note: { label: 'Note for the service desk', placeholder: 'e.g. Owner is a key account, please send someone today' },
        ok: 'Ask for inspection',
        run: (note) => withUndo('Inspection requested · waiting for the service desk', 'success', () => dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind: 'remind', reason: note || 'Please send a rep to inspect this cooler.' })),
      });
      return;
    }
    setConfirm({
      title: 'Send inspection request to the service desk?',
      intro: 'The service desk gets this request and assigns a rep to check the cooler on site. You do not assign anyone.',
      facts: [['Send to', 'Service desk'], ['Shop', `${cooler.shop} · ${cooler.area}`], ['Cooler', `${cooler.id} · ${cooler.type}`], ['Why', n.detail], ['Then', `Service desk assigns a rep (usually ${cooler.rep})`]],
      note: { label: 'Note for the service desk', placeholder: 'e.g. Shop owner said it smells of burning' },
      ok: 'Send to service desk',
      run: (note) => withUndo('Inspection request sent · waiting for the service desk to assign a rep', 'success', () => {
        const iid = openIssue(n.category, n.title, n.detail, 'Manager request');
        if (note) dispatch({ type: 'SAVE_DRAFT', issueId: iid, draft: { actionType: 'inspection', notes: note } });
      }),
    });
  };
  const remind = () => {
    if (!issue) return;
    setConfirm({
      title: 'Ask the service desk to follow up?',
      intro: 'The service desk sees your request at the top of its list. It still owns the work.',
      facts: [['Shop', `${cooler.shop} · ${cooler.id}`], ['Now', req ? `${who} · ${req.scheduleConfirmed ? 'visit confirmed' : 'visit not confirmed'}` : 'Not given to anyone yet'], ['Open for', fmtDuration(age)]],
      note: { label: 'Note for the service desk', placeholder: 'e.g. Owner is a key account, please call today' },
      ok: 'Request follow-up',
      run: (note) => withUndo('Follow-up requested · waiting for the service desk', 'success', () => dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind: 'remind', ...(note ? { reason: note } : {}) })),
    });
  };
  const actOnDecision = () => {
    if (!issue || !w.decision) return;
    const d = w.decision;
    const type: ActionType = d.kind === 'replace' ? 'technician' : 'conversation';
    const route = routeFor(type, cooler);
    const what = d.kind === 'replace' ? 'Swap in a replacement cooler' : d.kind === 'move' ? 'Plan the move with the shop and find a better outlet' : 'Talk to the shop about stocking more Thanda';
    setConfirm({
      title: d.kind === 'replace' ? 'Arrange the replacement?' : d.kind === 'move' ? 'Start planning the move?' : 'Send the rep to talk to the shop?',
      intro: d.kind === 'replace' && req
        ? `The open job ${req.id} with ${who} ends and ${route.assignee} gets the swap. Nothing is replaced until the swap is done and verified.`
        : `${route.assignee} gets this job. Nothing ${d.kind === 'move' ? 'moves' : 'changes'} until it is done.`,
      facts: [['Decided by', `${d.by} · ${fmtAgo(d.at)}`], ['Manager’s reason', d.reason ?? '—'], ['Job', what], ['Send to', route.assignee]],
      note: { label: 'Note for the visit', placeholder: 'e.g. Call the owner before going' },
      ok: d.kind === 'replace' ? 'Arrange replacement' : d.kind === 'move' ? 'Start planning' : 'Send rep',
      run: (notes) => withUndo(`${route.assignee} has the job · visit time not confirmed yet`, 'success', () => dispatch({ type: 'ARRANGE_DECISION', issueId: issue.id, request: buildRequest(issue.id, type, route, `${what}. ${d.by}: ${d.reason ?? ''}`.trim(), notes) })),
    });
  };
  const closeIt = () => {
    if (!issue || !w.proof?.ok) return;
    const p = w.proof;
    setConfirm({
      title: 'Close this problem?',
      intro: `Closing needs fresh proof it is cold, taken after the repair. This proof is ${fmtAgo(p.at)}.`,
      facts: [['Proof', p.detail], ['From', `${p.source} · ${fmtDateTime(p.at)}`], ['Repair', req?.outcome ?? '—'], ...(canMsg ? [['Shop', `Gets a “fixed” message (${cooler.contactPref === 'sms' ? 'SMS' : 'WhatsApp'})`] as [string, ReactNode]] : [])],
      ok: 'Close issue',
      run: () => withUndo(`${issue.id} closed · proof: ${p.source.toLowerCase()}`, 'success', () => dispatch({ type: 'CLOSE_ISSUE', issueId: issue.id, followUp: null, note: '', tellShop: canMsg })),
    });
  };
  const reopen = () => {
    if (!issue || !w.proof) return;
    const p = w.proof;
    setConfirm({
      title: 'Reopen this problem?',
      intro: `The check after the repair failed. The job with ${who} ends and the problem goes back to you to send someone.`,
      facts: [['Check', p.detail], ['From', `${p.source} · ${fmtDateTime(p.at)}`], ['Job', <span className="mono">{req?.id}</span>]],
      ok: 'Reopen',
      run: () => withUndo('Reopened · send the next person', 'warning', () => dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: `Verification failed: ${p.detail}` })),
    });
  };
  const reviewMisuse = () => {
    if (!issue) return;
    const route = routeFor('conversation', cooler);
    setConfirm({
      title: 'Review the evidence',
      intro: 'Misuse is only suspected. Nothing is decided against the shop. If the evidence holds, the rep talks to the shopkeeper on the next visit.',
      facts: [['Evidence', issue.diagnosis?.detail ?? '—'], ['From', `${issue.diagnosis?.source ?? '—'}${issue.diagnosis?.at ? ` · ${fmtDateTime(issue.diagnosis.at)}` : ''}`], ['Next', `${route.assignee} talks to ${cooler.owner}`]],
      note: { label: 'Note for the rep', placeholder: 'e.g. Ask to keep the vents clear' },
      ok: 'Send rep to talk to the shop',
      run: (notes) => withUndo(`Sent to ${route.assignee} · visit time not confirmed yet`, 'success', () => dispatch({ type: 'CREATE_REQUEST', request: buildRequest(issue.id, 'conversation', route, 'Suspected misuse: talk to the shopkeeper. Not confirmed.', notes) })),
    });
  };

  // ---- The one primary action, by workflow step ----
  // Labels come from the shared workflow, so the button, the table and the menu say the same thing.
  const run: Record<ActKey, (() => void) | undefined> = {
    inspect: () => send('inspection', w.why),
    diagnose: () => send('inspection', w.why),
    assign_tech: () => send('technician', w.why),
    review_misuse: reviewMisuse,
    contact_shop: () => send('conversation', w.why),
    act_decision: actOnDecision,
    confirm_time: confirmTime,
    follow_up: followUp,
    update_status: () => setDialog('status'),
    verify: () => setVerifyOpen(true),
    close: closeIt,
    reopen,
    ask_inspection: askInspection,
    business_review: () => setBusiness(true),
    request_follow_up: remind,
    escalate,
    record_findings: () => setFindingsOpen('findings'),
    check_power: () => setFindingsOpen('power'),
  };
  const primary: FootAction | null = step?.mine && step.act && run[step.act]
    ? { label: step.text[0].toUpperCase() + step.text.slice(1), onClick: run[step.act]!, tone: 'primary' }
    : null;

  // ---- Everything else this role may do, in the menu ----
  const more: (FootAction | null)[] = [];
  const reassign: FootAction = { label: 'Reassign job…', onClick: () => setDialog('reassign') };
  if (desk) {
    const rec = REC_BY_STAGE[w.stage];
    if (rec && !req) {
      const opts = sendOptions(issue?.category ?? noIssueCase().category, w.stage);
      const recFree = !activeRequestForCooler(cooler.id, state.requests, rec);
      const primaryIsRec = !!step?.mine && step.act !== 'review_misuse';
      // The recommended work is the footer button; the menu repeats it only when the footer does something else.
      if (recFree && !primaryIsRec) more.push({ label: SEND_LABEL[rec], onClick: () => send(rec, w.why), tag: 'Recommended' });
      opts.filter((t) => t !== rec && !activeRequestForCooler(cooler.id, state.requests, t))
        .forEach((t) => more.push({ label: SEND_LABEL[t], onClick: () => send(t, SEND_WHY[t]) }));
    }
    if (req && ['schedule', 'overdue', 'in_field'].includes(w.stage)) {
      // Late, but the job still moves: its own next step sits in the menu under the follow-up.
      if (w.stage === 'overdue') more.push(!req.scheduleConfirmed ? { label: 'Confirm visit time', onClick: confirmTime } : req.actionType === 'technician' ? { label: 'Update repair status', onClick: () => setDialog('status') } : null);
      // A booked visit can move to another day; an unconfirmed one is confirmed (or moved) instead.
      if (req.scheduleConfirmed && req.stage === 'scheduled') more.push({ label: 'Reschedule visit…', onClick: () => setDialog('reschedule') });
      more.push(reassign);
    }
    if (w.stage === 'close') more.push({ label: 'Check again', onClick: () => setVerifyOpen(true) });
    if (issue && issue.status !== 'closed') more.push({ label: 'Change desk owner…', onClick: () => setOwnerOpen(true) });
  } else if (issue) {
    if (w.owner !== 'manager' && w.stage !== 'verify' && w.stage !== 'close' && w.stage !== 'reopen' && !lastAsk(issue, ['remind']) && step?.act !== 'request_follow_up' && step?.act !== 'ask_inspection') more.push({ label: 'Request follow-up', onClick: remind });
    if (w.stage === 'overdue' && !managerEscalation(req) && step?.act !== 'escalate') more.push({ label: 'Escalate', onClick: escalate, tone: 'danger' });
    if (canReplace(issue, req) && w.stage !== 'decided') more.push({ label: 'Review replacement…', onClick: () => setDecision('replace') });
  }
  const menu = more.filter((x): x is FootAction => !!x);

  const node = (
    <>
      {issue && <VerifyDialog open={verifyOpen && !!req && req.stage === 'awaiting_verification'} issue={issue} cooler={cooler} req={req} onClose={() => setVerifyOpen(false)} />}
      {issue && <DecisionDialog kind={decision} issue={issue} cooler={cooler} onClose={() => setDecision(null)} />}
      {issue && business && <BusinessReviewDialog issue={issue} cooler={cooler} onClose={() => setBusiness(false)} />}
      {req && dialog === 'reassign' && <ReassignDialog req={req} cooler={cooler} onClose={() => setDialog(null)} />}
      {req && dialog === 'reschedule' && <RescheduleDialog req={req} who={who} onClose={() => setDialog(null)} onSave={(date) => { setDialog(null); withUndo(`Visit moved to ${fmtDate(date)}, ${req.windowSlot}`, 'success', () => dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: `${who} (rescheduled on call)`, date })); }} />}
      {req && dialog === 'status' && <StatusDialog req={req} want={statusWant} onClose={() => { setDialog(null); setStatusWant(undefined); }} />}
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(null)} />
      {issue && req && findingsOpen === 'findings' && (
        <FindingsDialog req={req} issue={issue} cooler={cooler} onClose={() => setFindingsOpen(null)}
          onSave={(f) => { setFindingsOpen(null); withUndo(`Findings saved · ${FINDING_LABEL[f.kind].toLowerCase()} · next: ${FINDING_NEXT[f.kind].toLowerCase()}`, f.kind === 'working' ? 'success' : 'warning', () => dispatch({ type: 'RECORD_FINDINGS', requestId: req.id, findings: f })); }} />
      )}
      {req && findingsOpen === 'power' && (
        <PowerCheckDialog req={req} cooler={cooler} onClose={() => setFindingsOpen(null)}
          onSave={(restored, note) => { setFindingsOpen(null); withUndo(restored ? 'Power back · ready to close' : 'Still no power · check again later', restored ? 'success' : 'warning', () => dispatch({ type: 'POWER_CHECK', requestId: req.id, restored, note })); }} />
      )}
      {desk && issue && ownerOpen && (
        <DeskOwnerDialog
          current={deskOwnerOf(issue, cooler, state.requests)}
          options={deskAgentsFor(cooler)}
          issueId={issue.id}
          onClose={() => setOwnerOpen(false)}
          onSave={(o) => { setOwnerOpen(false); withUndo(`Desk owner: ${o.agent}`, 'success', () => dispatch({ type: 'SET_DESK_OWNER', issueId: issue.id, owner: o })); }}
        />
      )}
      {assign && (
        <AssignDialog
          key={assign.type}
          type={assign.type}
          cooler={cooler}
          issue={issue}
          priority={prio.level}
          reason={assign.reason}
          manager={routeFor('manager_review', cooler).assignee}
          busy={activeRequestForCooler(cooler.id, state.requests, assign.type) ? `${cooler.id} already has an open ${assign.type === 'technician' ? 'repair' : assign.type === 'inspection' ? 'inspection' : 'job'} of this kind. Track that one instead of assigning again.` : undefined}
          onClose={() => setAssign(null)}
          onAssign={(v) => { setAssign(null); doAssign(assign.type, v); }}
        />
      )}
    </>
  );
  /** The same dialogs, opened directly: the board uses these when a card is dropped. */
  const open = {
    assign: (t: ActionType) => send(t, t === REC_BY_STAGE[w.stage] ? w.why : SEND_WHY[t]),
    status: (want: 'onsite' | 'fixed') => { setStatusWant(want); setDialog('status'); },
    verify: () => setVerifyOpen(true),
    close: closeIt,
    reopen,
    escalate,
    askInspection,
    business: () => setBusiness(true),
  };
  const busy = !!confirm || !!assign || !!dialog || !!decision || business || ownerOpen || !!findingsOpen || (verifyOpen && req?.stage === 'awaiting_verification');
  return { cooler, issue, req, work: w, step, primary, more: menu, node, priority: prio, open, busy };
}

/** Secondary actions, out of the way until asked for. */
export function MoreMenu({ items }: { items: FootAction[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className="more-menu" ref={ref}>
      <button ref={btn} className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>More actions <ChevronDown size={14} aria-hidden /></button>
      {open && (
        <ul className="more-menu__list" role="menu">
          {items.map((a) => (
            <li key={a.label} role="none">
              <button role="menuitem" className={a.tone === 'danger' ? 'text-critical' : ''} onClick={() => { btn.current?.focus(); setOpen(false); a.onClick(); }}>{a.label}{a.tag && <span className="more-menu__tag">{a.tag}</span>}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Footer used by every drawer: optional link on the left, the menu, then the one primary action. */
export function DrawerFoot({ primary, more = [], link, idle }: { primary: FootAction | null; more?: FootAction[]; link?: FootAction & { repair?: boolean }; idle?: string }) {
  return (
    <>
      {link && <button className="link-btn drawer__foot-link" onClick={link.onClick} data-repair-open={link.repair || undefined}>{link.label}</button>}
      {!primary && !more.length && idle && <span className="muted small">{idle}</span>}
      <MoreMenu items={more} />
      {primary && (
        <button className={`btn ${primary.tone === 'danger' ? 'btn--danger' : 'btn--primary'}`} onClick={primary.onClick} data-autofocus>
          {primary.label} {primary.tone !== 'danger' && <ArrowRight size={16} aria-hidden />}
        </button>
      )}
    </>
  );
}

/** Move a booked visit to another day, after the person doing it agreed on the call. */
function RescheduleDialog({ req, who, onClose, onSave }: { req: ServiceRequest; who: string; onClose: () => void; onSave: (date: string) => void }) {
  const today = todayIso();
  const days = [0, 1, 2, 3].map((n) => isoDateOnly(addHours(`${today}T12:00:00+05:30`, n * 24)));
  const choices = days.filter((d) => d !== req.windowDate);
  const [pick, setPick] = useState(choices[0]);
  const label = (d: string) => (d === today ? 'Today' : d === days[1] ? 'Tomorrow' : fmtDate(d));
  return (
    <Modal open onClose={onClose} title="Reschedule this visit" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" onClick={() => onSave(pick)}>Reschedule visit</button></>}>
      <p className="small muted">Only after {who} agreed the new day on the call. The shop and the manager see the new time.</p>
      <dl className="pv-facts confirm-facts"><dt>Now</dt><dd>{fmtDate(req.windowDate)}, {req.windowSlot}</dd><dt>Job</dt><dd className="mono">{req.id}</dd></dl>
      <fieldset className="status-pick">
        <legend className="label-sm">New day · same slot ({req.windowSlot})</legend>
        {choices.map((d) => (
          <label key={d} className="check-row">
            <input type="radio" name="reschedule-day" checked={pick === d} onChange={() => setPick(d)} /> {label(d)}{d !== today && d !== days[1] ? '' : <span className="muted"> · {fmtDate(d)}</span>}
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}

const REASSIGN_REASONS = ['Not answering calls', 'On leave', 'Route is full', 'Wrong team for this job'];

/** Give the job to someone else. A new person means the visit time must be confirmed again. */
function ReassignDialog({ req, cooler, onClose }: { req: ServiceRequest; cooler: Cooler; onClose: () => void }) {
  const { state, dispatch, toast } = useStore();
  const tech = req.actionType === 'technician';
  const people = tech
    ? [`${TECH_PARTNER} dispatch`, `${TECH_PARTNER} · backup crew`]
    : [...new Set(state.coolers.filter((c) => c.zone === cooler.zone).map((c) => c.rep))].sort();
  const options = people.filter((p) => p !== req.assignee);
  const [to, setTo] = useState(options[0] ?? '');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const save = () => {
    if (!reason) { setErr('Choose why you are reassigning.'); return; }
    dispatch({ type: 'REASSIGN', requestId: req.id, assignee: to, reason });
    toast(`Reassigned to ${to} · confirm the new visit time`, 'success');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Reassign this job" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" onClick={save}>Reassign</button></>}>
      <p className="small muted">Now with {req.assignee}. The new person must confirm a visit time again.</p>
      <div className="field">
        <label htmlFor="reassign-to">Give it to</label>
        <select id="reassign-to" value={to} onChange={(e) => setTo(e.target.value)}>{options.map((p) => <option key={p}>{p}</option>)}</select>
      </div>
      <div className="field">
        <label htmlFor="reassign-why">Why <span className="muted">(required)</span></label>
        <select id="reassign-why" value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'reassign-err' : undefined}>
          <option value="">Choose a reason</option>
          {REASSIGN_REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        {err && <p id="reassign-err" className="field-error" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}

/** Record what the technician said on the phone. Only the next real step is offered. */
function StatusDialog({ req, want, onClose }: { req: ServiceRequest; want?: 'onsite' | 'fixed'; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const opts = req.stage === 'in_progress' ? (['fixed'] as const) : (['onsite', 'fixed'] as const);
  const [pick, setPick] = useState<'onsite' | 'fixed'>(want && (opts as readonly string[]).includes(want) ? want : opts[0]);
  const save = () => {
    if (pick === 'onsite') { dispatch({ type: 'START_WORK', requestId: req.id }); toast('Status saved · technician at the shop', 'success'); }
    else {
      if (req.stage !== 'in_progress') dispatch({ type: 'START_WORK', requestId: req.id });
      dispatch({ type: 'TECH_DONE', requestId: req.id, outcome: 'Compressor relay replaced; cooling restored on site.' });
      toast('Technician says fixed · not closed: verify cooling next', 'success');
    }
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Update repair status" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" onClick={save}>Save status</button></>}>
      <p className="small muted">Only what the technician told you. “Fixed” is not closed: you still verify it is cold.</p>
      <fieldset className="status-pick">
        <legend className="sr-only">New status</legend>
        {opts.map((o) => (
          <label key={o} className="check-row">
            <input type="radio" name="repair-status" checked={pick === o} onChange={() => setPick(o)} /> {o === 'onsite' ? 'Technician reached the shop' : 'Technician says it is fixed'}
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}

/** Service desk only: which team and agent own this problem. The manager never sees this. */
function DeskOwnerDialog({ current, options, issueId, onClose, onSave }: { current: DeskOwner; options: DeskOwner[]; issueId: string; onClose: () => void; onSave: (o: DeskOwner) => void }) {
  const key = (o: DeskOwner) => `${o.team}|${o.agent}`;
  const [pick, setPick] = useState(key(current));
  const chosen = options.find((o) => key(o) === pick) ?? current;
  const same = key(chosen) === key(current);
  return (
    <Modal open onClose={onClose} title="Change desk owner" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" disabled={same} onClick={() => onSave(chosen)}>Save owner</button></>}>
      <p className="small muted">The desk agent who tracks <span className="mono">{issueId}</span> end to end. Field work stays with whoever is assigned.</p>
      <dl className="pv-facts confirm-facts"><dt>Now</dt><dd>{current.agent} · {current.team}</dd></dl>
      <div className="field">
        <label htmlFor="desk-owner">Desk agent</label>
        <select id="desk-owner" value={pick} onChange={(e) => setPick(e.target.value)} data-autofocus>
          {[...new Set(options.map((o) => o.team))].map((t) => (
            <optgroup key={t} label={t}>
              {options.filter((o) => o.team === t).map((o) => <option key={key(o)} value={key(o)}>{o.agent}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
    </Modal>
  );
}
