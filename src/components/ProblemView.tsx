import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Phone } from 'lucide-react';
import { useStore, actorFor } from '../state/store';
import { navigate } from '../state/router';
import { activeRequestsFor, suspectedMisuse, nextUpdate, lastAsk, issueAgeHours, isRepairOverdue, windowText, coolerNow, needsDecision, canReplace, diagnosisOf, freshness, DIAGNOSIS_LABEL, TARGET_HOURS } from '../data/derive';
import { fmtDuration, fmtDate, fmtDateTime, fmtAgo, todayIso, nowIso, isoDateOnly, addHours } from '../data/time';
import { TECH_PARTNER } from '../data/seed';
import { Disclosure, Timeline, Modal } from './ui';
import { VerifyDialog } from './VerifyDialog';
import { DecisionDialog, type Decision } from './DecisionDialog';
import { recommend, routeFor } from '../pages/ActionWizard';
import { NextChip, nextStep } from './NextChip';
import { ConfirmDialog, type ConfirmSpec } from './ConfirmDialog';
import type { ActionType, Cooler, ServiceRequest } from '../data/types';

const ACT_TITLE: Record<ActionType, string> = { technician: 'Assign technician', inspection: 'Request inspection', conversation: 'Contact shopkeeper', manager_review: 'Ask manager' };
const ASK_TITLE = { remind: 'Manager requested a follow-up', replace: 'Manager approved a replacement', move: 'Manager approved planning a move', keep: 'Manager decided: keep the cooler here' } as const;
const SLOT = '10:00–13:00';

export interface FootAction { label: string; onClick: () => void; tone?: 'primary' | 'danger' }

/** Footer used by every drawer: optional link on the left, secondary actions, then the one primary action. */
export function DrawerFoot({ actions, link, idle }: { actions: FootAction[]; link?: FootAction; idle?: string }) {
  return (
    <>
      {link && <button className="link-btn drawer__foot-link" onClick={link.onClick}>{link.label}</button>}
      {actions.length === 0 && idle && <span className="muted small">{idle}</span>}
      {actions.map((a) => (
        <button key={a.label} className={`btn ${a.tone === 'primary' ? 'btn--primary' : a.tone === 'danger' ? 'btn--danger' : ''}`} onClick={a.onClick} data-autofocus={a.tone ? true : undefined}>
          {a.label} {a.tone === 'primary' && <ArrowRight size={16} aria-hidden />}
        </button>
      ))}
    </>
  );
}

/**
 * One problem (and its repair job) as drawer content, for either role.
 * Used by the cooler drawer's repair view and by the service desk's problem drawer,
 * so both show the same status, owner, next update and role actions.
 */
export function useProblemView(issueId: string | null | undefined) {
  const { state, dispatch, toast } = useStore();
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [dialog, setDialog] = useState<'reassign' | 'status' | null>(null);
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);
  const issue = issueId ? state.issues.find((i) => i.id === issueId) : undefined;
  if (!issue) return null;

  const desk = state.role === 'desk';
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const req = activeRequestsFor(issue.id, state.requests)[0];
  const age = issueAgeHours(issue);
  const closed = issue.status === 'closed';
  const overdue = !!req && isRepairOverdue(req, issue);
  const checking = req?.stage === 'awaiting_verification';
  const decide = needsDecision(issue, state.requests);
  const ask = lastAsk(issue);
  const reminded = lastAsk(issue, ['remind']);
  const decided = lastAsk(issue, ['move', 'keep', 'replace']);
  const replace = canReplace(issue, req);
  const now = coolerNow(cooler);
  const diag = diagnosisOf(issue);
  const team = req?.team.replace(/\s*\(.*\)$/, '');
  const who = req ? (req.actionType === 'technician' ? team! : req.assignee) : '';
  const seniorTold = req?.escalations[req.escalations.length - 1];
  const dayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();
  const canMsg = cooler.contactPref === 'whatsapp' || cooler.contactPref === 'sms';
  const coldInspection = state.requests.some((r) => r.issueId === issue.id && r.inspection?.cooling === 'cold');
  const badInspection = checking && req?.inspection && req.inspection.cooling !== 'cold' ? req.inspection : undefined;
  const verified = !!issue.verification || coldInspection;

  // Undo puts the whole demo back exactly as it was before the click.
  const withUndo = (msg: string, tone: 'success' | 'warning', run: () => void) => {
    const before = state;
    run();
    toast(msg, tone, { label: 'Undo', run: () => dispatch({ type: 'RESET', state: before }) });
  };
  const seniorFor = req?.actionType === 'technician' ? `${team} supervisor` : 'Regional sales manager';
  const escalate = () => {
    if (!req) return;
    const lateWhy = `Repair late — open ${fmtDuration(age)}`;
    setConfirm({
      title: desk ? 'Follow up on this repair?' : 'Escalate this repair?',
      intro: `We tell the ${req.actionType === 'technician' ? seniorFor : seniorFor.toLowerCase()} the job is late${desk && canMsg ? ' and send the shop a sorry message' : ''}. You can undo this right after.`,
      facts: [['Job', <><span className="mono">{req.id}</span> · {who}</>], ['Tell', seniorFor], ['Why', lateWhy]],
      note: { label: 'Note for them', placeholder: 'e.g. Shop has called twice today' },
      ok: desk ? 'Follow up' : 'Escalate',
      tone: 'danger',
      run: (note) => withUndo(`Told ${seniorFor}`, 'warning', () => dispatch({ type: 'ESCALATE', requestId: req.id, to: seniorFor, reason: lateWhy, note })),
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
      run: () => withUndo('Visit time saved', 'success', () => dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: `${who} (on call)`, ...(dayPassed ? { date: todayIso() } : {}) })),
    });
  };
  const askDesk = (kind: 'remind' | 'keep') => {
    const keep = kind === 'keep';
    setConfirm({
      title: keep ? 'Keep the cooler at this shop?' : 'Ask the service desk to follow up?',
      intro: keep
        ? 'The cooler stays where it is. The service desk sends the rep to talk to the shop about stocking more Thanda.'
        : 'This puts the problem at the top of the service desk list with your request.',
      facts: keep
        ? [['Shop', `${cooler.shop} · ${cooler.area}`], ['Sales', `${cooler.casesMonthly} cases a month · Thanda ${cooler.share}% of the cooler`]]
        : [['Shop', `${cooler.shop} · ${cooler.id}`], ['Now', req ? `${who} · ${req.scheduleConfirmed ? 'visit confirmed' : 'visit not confirmed'}` : 'Not given to anyone yet'], ['Open for', fmtDuration(age)]],
      note: { label: keep ? 'Why keep it' : 'Note for the service desk', placeholder: keep ? 'e.g. Shop promised to clear the other drinks' : 'e.g. Owner is a key account, please call today' },
      ok: keep ? 'Keep it here' : 'Request follow-up',
      run: (note) => withUndo(keep ? 'Cooler stays at this shop' : 'Service desk will see your request at the top', 'success', () => dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind, ...(note ? { reason: note } : {}) })),
    });
  };

  // The suggestion the wizard would start with, ready to send in one click.
  const misuse = suspectedMisuse(issue);
  const rec = misuse ? { type: 'inspection' as const, because: 'Misuse is only suspected from a photo. A rep checks on site before anything else.' } : recommend(issue, cooler);
  const route = routeFor(rec.type, cooler);
  const sendDate = isoDateOnly(addHours(nowIso(), 24));
  const why =
    rec.type === 'technician'
      ? cooler.type === 'Smart' && cooler.condition === 'too_warm' ? `Sensor shows ${cooler.tempC ?? '—'}°C for ${cooler.hoursAbove8}h` : 'Rep found it not cooling'
      : misuse ? 'Suspected only · not confirmed'
      : issue.category === 'power' ? `No power for ${cooler.hoursNoPower}h`
      : rec.type === 'conversation' ? `Thanda is only ${cooler.share}% of the cooler`
      : cooler.type === 'Basic' ? `No sensor · last visit ${fmtDate(cooler.lastVisit)}`
      : 'Sensor is not sending';
  const priority: ServiceRequest['priority'] = issue.confirmation === 'confirmed' || age > TARGET_HOURS ? 'High' : 'Medium';
  const sendTo = route.assignee.replace(/\s*\(.*\)$/, '');
  const send = () => {
    const base = `TH-${cooler.id.slice(3)}`;
    let key = base;
    let n = 2;
    while (state.requests.some((r) => r.id === key)) key = `${base}-${n++}`;
    const msgOk = cooler.consent || cooler.contactPref === 'call' || cooler.contactPref === 'none';
    const request: ServiceRequest = {
      id: key, issueId: issue.id, coolerId: cooler.id, actionType: rec.type, team: route.team, assignee: route.assignee,
      windowDate: sendDate, windowSlot: SLOT, scheduleConfirmed: false, priority, reason: rec.because, notes: '',
      shopkeeperPref: msgOk ? cooler.contactPref : 'none', stage: 'assigned', createdAt: nowIso(), createdBy: actorFor(state.role, state.zone), escalations: [], events: [],
    };
    setConfirm({
      title: `${misuse ? 'Request inspection' : ACT_TITLE[rec.type]}?`,
      intro: `${route.assignee} gets this job now and must confirm the visit time with you.`,
      facts: [['Send to', route.assignee], ['Visit', `${fmtDate(sendDate)}, ${SLOT} · to be confirmed`], ['Urgency', priority === 'High' ? 'Urgent' : 'Normal'], ['Why', why], ['Shop', `${cooler.shop} · ${cooler.owner}`]],
      note: { label: 'Note for the visit', placeholder: 'e.g. Shop closes 13:00–15:00' },
      ok: `Send to ${sendTo.split(' ')[0]}`,
      run: (notes) => withUndo(`Sent to ${route.assignee}`, 'success', () => dispatch({ type: 'CREATE_REQUEST', request: { ...request, notes } })),
    });
  };
  const wizard = () => navigate(`issues/${issue.id}/act`);

  const status = closed
    ? { tone: 'success', text: 'Fixed and closed' }
    : checking
      ? { tone: 'success', text: desk ? 'Says fixed · verify cooling' : 'Repair done · desk is checking it is cold' }
      : overdue
        ? { tone: 'critical', text: `Repair late · open ${fmtDuration(age)}` }
        : decide && !req
          ? { tone: desk ? 'neutral' : 'warning', text: desk ? 'Waiting for manager' : 'Waiting for your decision' }
          : !req
            ? { tone: 'warning', text: `Not given to anyone · open ${fmtDuration(age)}` }
            : !req.scheduleConfirmed
              ? { tone: 'warning', text: `Visit requested · not confirmed · open ${fmtDuration(age)}` }
              : { tone: 'neutral', text: `Visit confirmed · open ${fmtDuration(age)}` };

  const wrong =
    issue.category === 'low_sales'
      ? { text: `Sales are low. ${cooler.casesMonthly} cases a month.`, sub: `Thanda drinks are ${cooler.share}% of the cooler. The cooler itself works.` }
      : issue.category === 'stocking'
        ? { text: 'Cooler is full of other drinks.', sub: `Thanda drinks are only ${cooler.share}% of the cooler.` }
        : { text: now.text, sub: diag && diag.status !== 'not_diagnosed' ? `${DIAGNOSIS_LABEL[diag.status]}: ${diag.detail}` : now.sub };

  // ---- What this role does now: a short line in the body, the buttons in the footer ----
  const actions: FootAction[] = [];
  let note: ReactNode = null;
  const reassign: FootAction = { label: 'Reassign', onClick: () => setDialog('reassign') };
  if (closed) {
    note = <p className="dsimple__sub">{issue.closedAt ? fmtDateTime(issue.closedAt) : ''}{issue.verification ? ` · checked by ${issue.verification.source.toLowerCase()}` : ''}</p>;
  } else if (desk) {
    if (badInspection) {
      note = <p className="dsimple__line text-critical">Rep says: {badInspection.cooling === 'not_running' ? 'not running' : 'still not cold'}</p>;
      actions.push({ label: 'Not fixed · choose next step', tone: 'primary', onClick: () => setConfirm({
        title: 'Mark as not fixed?',
        intro: 'The problem opens again and you choose who to send next. The current job ends.',
        facts: [['Rep found', badInspection.cooling === 'not_running' ? 'Not running' : 'Still not cold'], ['Finding', badInspection.finding], ['Job', <span className="mono">{req!.id}</span>]],
        ok: 'Open the problem again',
        tone: 'danger',
        run: () => withUndo('Problem open again · send someone', 'warning', () => dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: `Rep inspection: ${badInspection.finding}` })),
      }) });
    } else if (checking) {
      note = <p className={`dsimple__line ${verified ? 'text-success' : ''}`}>{verified ? <><Check size={15} aria-hidden /> Cold now{issue.verification ? ` · ${issue.verification.source.toLowerCase()}` : ' · rep checked'}</> : `Not verified yet · ${cooler.type === 'Smart' ? 'check the sensor' : 'needs a rep check'}. Close only after proof.`}</p>;
      actions.push({ label: 'Request verification', tone: 'primary', onClick: () => setVerifyOpen(true) });
    } else if (overdue && req && !seniorTold) {
      note = <p className="dsimple__sub">Follow up on repair: it is over 2 days. We tell the {seniorFor.toLowerCase()}{canMsg ? ' and send the shop a sorry message' : ''}. Or give it to someone else.</p>;
      // Late, but the job still moves: offer its next step next to the follow-up.
      const step: FootAction = !req.scheduleConfirmed ? { label: 'Confirm visit time', onClick: confirmTime } : { label: 'Update status', onClick: () => setDialog('status') };
      actions.push(reassign, step, { label: 'Follow up on repair', tone: 'danger', onClick: escalate });
    } else if (req && !req.scheduleConfirmed) {
      note = <p className="dsimple__sub">Visit is only requested for {dayPassed ? 'a day that has passed' : `${fmtDate(req.windowDate)}, ${req.windowSlot}`}. Call {who}, agree the time, then confirm it{dayPassed ? ' for today' : ''}.</p>;
      actions.push(reassign, { label: 'Confirm visit time', tone: 'primary', onClick: confirmTime });
    } else if (req) {
      const tech = req.actionType === 'technician';
      note = <p className="dsimple__sub">{req.stage === 'in_progress' ? `${who} is at the shop.` : `Visit is booked.`} {tech ? 'When the technician calls, update the status.' : `${req.assignee.split(' ')[0]} updates it from the phone app.`}</p>;
      actions.push(reassign);
      if (tech) actions.push({ label: 'Update status', tone: 'primary', onClick: () => setDialog('status') });
    } else if (decide) {
      note = <p className="dsimple__sub">Nothing for you yet. The manager decides first.</p>;
    } else if (decided) {
      actions.push({ label: decided.kind === 'move' ? 'Plan the move' : decided.kind === 'replace' ? 'Send a new cooler' : 'Send rep to talk to the shop', tone: 'primary', onClick: wizard });
    } else {
      note = (
        <div className="quick-send" aria-label="Suggested">
          <div className="quick-send__title">{misuse ? 'Review evidence · suspected misuse' : ACT_TITLE[rec.type]}</div>
          <div className="quick-send__line">{sendTo} · {fmtDate(sendDate)}, {SLOT}{priority === 'High' ? ' · urgent' : ''}</div>
          <div className="quick-send__line">Why: {why}</div>
          {misuse && <div className="quick-send__line">Evidence: {issue.diagnosis?.detail}</div>}
        </div>
      );
      actions.push({ label: 'Change', onClick: wizard }, { label: `Send to ${sendTo.split(' ')[0]}`, tone: 'primary', onClick: send });
    }
  } else {
    // Manager: set priorities and approve exceptions. The service desk does the work.
    if (checking) note = <p className="dsimple__sub">Nothing for you. The service desk closes it once it is cold.</p>;
    else if (decide) {
      actions.push({ label: 'Keep it here', onClick: () => askDesk('keep') }, { label: 'Move the cooler…', tone: 'primary', onClick: () => setDecision('move') });
    } else {
      if (replace) actions.push({ label: 'Review replacement', onClick: () => setDecision('replace') });
      if (!reminded) actions.push({ label: 'Request follow-up', tone: overdue && !seniorTold ? undefined : 'primary', onClick: () => askDesk('remind') });
      if (overdue && req && !seniorTold) actions.push({ label: 'Escalate', tone: 'danger', onClick: escalate });
      if (!actions.length) note = <p className="dsimple__sub">Nothing for you now. The service desk is on it.</p>;
    }
  }

  // A rep plans the visit in their own phone app (demo stand-in).
  const demo = desk && req && !closed && !checking && req.actionType !== 'technician'
    ? <a className="btn btn--sm" href={`#/flows/w2?request=${req.id}`}>Open {req.assignee.split(' ')[0]}'s phone app</a>
    : null;

  const done: string[] = [];
  if (seniorTold) done.push(`Senior told: ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (!desk && reminded) done.push(`You asked the service desk to follow up · ${fmtAgo(reminded.at)}`);
  if (!desk && decided) done.push(decided.kind === 'replace' ? `You approved a replacement · ${fmtAgo(decided.at)} · service desk is arranging it` : decided.kind === 'move' ? `You approved planning a move · ${fmtAgo(decided.at)} · service desk is planning it` : `You decided to keep the cooler here · ${fmtAgo(decided.at)}`);
  if (issue.shopkeeper) done.push(issue.shopkeeper.working ? `Shop says it is cold · ${fmtAgo(issue.shopkeeper.at)}` : `Shop says still not cold · ${fmtAgo(issue.shopkeeper.at)}`);

  // Evidence, schedule and activity: the facts both roles need without opening anything.
  const fresh = freshness(cooler);
  const step = closed ? null : nextStep(issue, cooler, state.requests, state.role, true);
  const visit = !req
    ? null
    : checking ? { text: 'Visit done · technician says it is fixed', tone: '' }
    : req.stage === 'in_progress' ? { text: `${req.actionType === 'technician' ? 'Technician' : req.assignee.split(' ')[0]} at the shop now`, tone: '' }
    : req.scheduleConfirmed ? { text: `${windowText(req)} · confirmed`, tone: '' }
    : { text: `${windowText(req)} · not confirmed yet`, tone: dayPassed ? 'text-critical' : 'text-warning' };
  const activity = [...issue.events, ...(req?.events ?? [])].sort((x, y) => y.at.localeCompare(x.at));

  const body = (
    <>
      <span className={`mi-status mi-status--${status.tone}`}>{status.text}</span>
      {desk && ask && !closed && <p className="pd-ask">{ASK_TITLE[ask.kind]} · {fmtAgo(ask.at)}</p>}

      <section className={`dsimple dsimple--${issue.category === 'cooling_fault' ? now.tone : 'warning'}`} aria-label="Condition">
        <div className="label-sm">Condition</div>
        <p className="dsimple__main">{wrong.text}</p>
        <p className="dsimple__sub">{wrong.sub}</p>
        <p className={`dsimple__sub ${fresh.stale ? 'stale' : ''}`}>Evidence: {fresh.text}</p>
      </section>

      {!closed && (
        <section className="dsimple" aria-label="Owner and visit">
          <div className="label-sm">Owner · visit</div>
          {req ? (
            <>
              <p className="dsimple__line">{who}</p>
              <dl className="pv-facts">
                <dt>Visit</dt><dd className={visit?.tone}>{visit?.text}{dayPassed && ' · day has passed'}</dd>
                <dt>Job</dt><dd><span className="mono">{req.id}</span> · {req.priority === 'High' ? 'urgent' : req.priority === 'Low' ? 'not urgent' : 'normal'}</dd>
                <dt>Next update</dt><dd>{nextUpdate(req)}</dd>
              </dl>
            </>
          ) : decide ? (
            <p className="dsimple__line">Waiting for the manager to move or keep the cooler.</p>
          ) : (
            <>
              <p className="dsimple__line text-warning">Nobody yet · waiting {fmtDuration(age)}</p>
              <p className="dsimple__sub">No visit planned yet.</p>
            </>
          )}
        </section>
      )}

      {(step || note || done.length > 0 || demo) && (
        <section className="dsimple" aria-label={closed ? 'Closed' : 'Next action'}>
          <div className="label-sm">{closed ? 'Closed' : 'Next action'}</div>
          {step && <div className="pv-next"><NextChip step={step} /></div>}
          {note}
          {done.length > 0 && <ul className="mi-done">{done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}</ul>}
          {demo && <div className="demo-box" aria-label={`Demo: act as ${who}`}><span className="demo-box__tag">Demo</span>{demo}</div>}
        </section>
      )}

      {activity.length > 0 && (
        <section className="dsimple pv-activity" aria-label="Latest activity">
          <div className="label-sm">Latest activity</div>
          <Timeline events={activity.slice(0, 2)} />
        </section>
      )}

      <VerifyDialog open={verifyOpen && checking} issue={issue} cooler={cooler} req={req} onClose={() => setVerifyOpen(false)} />
      <DecisionDialog kind={decision} issue={issue} cooler={cooler} onClose={() => setDecision(null)} />
      {req && dialog === 'reassign' && <ReassignDialog req={req} cooler={cooler} onClose={() => setDialog(null)} />}
      {req && dialog === 'status' && <StatusDialog req={req} onClose={() => setDialog(null)} />}
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(null)} />

      <Disclosure summary="Full details">
        {issue.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
        {req?.reason && <p className="dsimple__sub">Why this job: {req.reason}</p>}
        {req && <p className="dsimple__sub">Sent by {req.createdBy} · {fmtDateTime(req.createdAt)}</p>}
        <p className="dsimple__contact"><Phone size={13} aria-hidden /> Shop owner {cooler.owner} · Rep {cooler.rep}</p>
        {activity.length > 2 && <div className="label-sm pv-all">All activity</div>}
        {activity.length > 2 && <Timeline events={activity} />}
      </Disclosure>
    </>
  );

  return { issue, cooler, body, actions };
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
    toast(`Reassigned to ${to}. Confirm the new visit time.`, 'success');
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
function StatusDialog({ req, onClose }: { req: ServiceRequest; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const opts = req.stage === 'in_progress' ? (['fixed'] as const) : (['onsite', 'fixed'] as const);
  const [pick, setPick] = useState<'onsite' | 'fixed'>(opts[0]);
  const save = () => {
    if (pick === 'onsite') { dispatch({ type: 'START_WORK', requestId: req.id }); toast('Status saved · technician at the shop', 'success'); }
    else {
      if (req.stage !== 'in_progress') dispatch({ type: 'START_WORK', requestId: req.id });
      dispatch({ type: 'TECH_DONE', requestId: req.id, outcome: 'Compressor relay replaced; cooling restored on site.' });
      toast('Status saved · now verify it is cold before closing', 'success');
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
