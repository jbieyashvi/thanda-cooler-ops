import { useState } from 'react';
import { ArrowRight, Check, Phone } from 'lucide-react';
import { useStore, actorFor } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, suspectedMisuse, nextUpdate, lastAsk, issueAgeHours, isRepairOverdue, windowText, visitPlanText, coolerNow, needsDecision, diagnosisOf, DIAGNOSIS_LABEL, TARGET_HOURS } from '../data/derive';
import { fmtDuration, fmtDate, fmtDateTime, fmtAgo, todayIso, nowIso, isoDateOnly, addHours } from '../data/time';
import { Drawer, Disclosure, Timeline } from './ui';
import { VerifyDialog } from './VerifyDialog';
import { recommend, routeFor } from '../pages/ActionWizard';
import type { ActionType, ServiceRequest } from '../data/types';

const ACT_TITLE: Record<ActionType, string> = { technician: 'Assign technician', inspection: 'Request inspection', conversation: 'Contact shopkeeper', manager_review: 'Ask manager' };
const ASK_TITLE = { remind: 'Manager requested a follow-up', replace: 'Manager approved a replacement', move: 'Manager approved planning a move', keep: 'Manager decided: keep the cooler here' } as const;
const SLOT = '10:00–13:00';

/**
 * Service desk works a problem from the list without leaving it: opened with ?problem=ID.
 * What is wrong, who is on it, and the one thing to do — done right here.
 */
export function ProblemDrawer() {
  const { query } = useRoute();
  const id = query.get('problem');
  const { state, dispatch, toast } = useStore();
  const [verifyOpen, setVerifyOpen] = useState(false);
  const issue = id ? state.issues.find((i) => i.id === id) : undefined;
  if (!issue || state.role !== 'desk') return null;

  const close = () => setQuery({ problem: null });
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const req = activeRequestsFor(issue.id, state.requests)[0];
  const age = issueAgeHours(issue);
  const closed = issue.status === 'closed';
  const overdue = !!req && isRepairOverdue(req, issue);
  const checking = req?.stage === 'awaiting_verification';
  const decide = needsDecision(issue, state.requests);
  const ask = lastAsk(issue);
  const decided = lastAsk(issue, ['move', 'keep', 'replace']);
  const now = coolerNow(cooler);
  const diag = diagnosisOf(issue);
  const team = req?.team.replace(/\s*\(.*\)$/, '');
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

  const tellSenior = () => {
    if (!req) return;
    const to = req.actionType === 'technician' ? `${team} supervisor` : 'Regional sales manager';
    withUndo(`Told ${to}`, 'warning', () => dispatch({ type: 'ESCALATE', requestId: req.id, to, reason: `Repair late — open ${fmtDuration(age)}`, note: '' }));
  };

  const confirmTime = () => {
    if (!req) return;
    withUndo('Visit time saved', 'success', () => dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: `${req.actionType === 'technician' ? team : req.assignee} (on call)`, ...(dayPassed ? { date: todayIso() } : {}) }));
  };


  // The suggestion the wizard would start with, ready to send in one click.
  const misuse = suspectedMisuse(issue);
  // Suspected misuse is never acted on as fact: a rep checks on site first.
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
  const send = () => {
    const base = `TH-${cooler.id.slice(3)}`;
    let key = base;
    let n = 2;
    while (state.requests.some((r) => r.id === key)) key = `${base}-${n++}`;
    const msgOk = cooler.consent || cooler.contactPref === 'call' || cooler.contactPref === 'none';
    const request: ServiceRequest = {
      id: key,
      issueId: issue.id,
      coolerId: cooler.id,
      actionType: rec.type,
      team: route.team,
      assignee: route.assignee,
      windowDate: sendDate,
      windowSlot: SLOT,
      scheduleConfirmed: false,
      priority,
      reason: rec.because,
      notes: '',
      shopkeeperPref: msgOk ? cooler.contactPref : 'none',
      stage: 'assigned',
      createdAt: nowIso(),
      createdBy: actorFor(state.role, state.zone),
      escalations: [],
      events: [],
    };
    withUndo(`Sent to ${route.assignee}`, 'success', () => dispatch({ type: 'CREATE_REQUEST', request }));
  };

  const status = closed
    ? { tone: 'success', text: 'Fixed and closed' }
    : checking
      ? { tone: 'success', text: 'Says fixed · verify cooling' }
      : overdue
        ? { tone: 'critical', text: `Repair late · open ${fmtDuration(age)}` }
        : decide && !req
          ? { tone: 'neutral', text: 'Waiting for manager' }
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

  const fullPage = () => navigate(`issues/${issue.id}`);
  const wizard = () => navigate(`issues/${issue.id}/act`);

  // ---- The one thing to do, done here ----
  let action: React.ReactNode;
  if (closed) {
    action = <p className="dsimple__sub">{issue.closedAt ? fmtDateTime(issue.closedAt) : ''}{issue.verification ? ` · checked by ${issue.verification.source.toLowerCase()}` : ''}</p>;
  } else if (badInspection) {
    action = (
      <>
        <p className="dsimple__line text-critical">Rep says: {badInspection.cooling === 'not_running' ? 'not running' : 'still not cold'}</p>
        <div className="mi-actions"><button className="btn btn--primary" onClick={() => withUndo('Problem open again · send someone', 'warning', () => dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: `Rep inspection: ${badInspection.finding}` }))}>Not fixed · choose next step</button></div>
      </>
    );
  } else if (checking) {
    action = (
      <>
        <p className={`dsimple__line ${verified ? 'text-success' : ''}`}>{verified ? <><Check size={15} aria-hidden /> Cold now{issue.verification ? ` · ${issue.verification.source.toLowerCase()}` : ' · rep checked'}</> : `Not verified yet · ${cooler.type === 'Smart' ? 'check the sensor' : 'needs a rep check'}`}</p>
        <div className="mi-actions"><button className="btn btn--primary" onClick={() => setVerifyOpen(true)}>Verify cooling <ArrowRight size={16} aria-hidden /></button></div>
      </>
    );
  } else if (overdue && req && !seniorTold) {
    action = (
      <>
        <p className="dsimple__sub">Follow up on repair: it is over 2 days. We tell the {req.actionType === 'technician' ? `${team} supervisor` : 'regional sales manager'}{canMsg ? ' and send the shop a sorry message' : ''}.</p>
        <div className="mi-actions"><button className="btn btn--danger" onClick={tellSenior}>Tell a senior</button></div>
      </>
    );
  } else if (req && !req.scheduleConfirmed) {
    action = (
      <>
        <p className="dsimple__sub">Visit is only requested. Call {req.actionType === 'technician' ? team : req.assignee}, agree the time, then confirm it.</p>
        <div className="mi-actions"><button className="btn btn--primary" onClick={confirmTime}>Confirm visit time · {dayPassed ? 'today' : `${fmtDate(req.windowDate)}, ${req.windowSlot}`}</button></div>
      </>
    );
  } else if (req) {
    action = <p className="dsimple__sub">Nothing to do now. {req.stage === 'in_progress' ? `${req.actionType === 'technician' ? team : req.assignee} is at the shop.` : 'We will show it here if it gets late.'}</p>;
  } else if (decide) {
    action = <p className="dsimple__sub">Nothing for you yet. The manager decides first.</p>;
  } else if (decided) {
    action = (
      <div className="mi-actions">
        <button className="btn btn--primary" onClick={wizard}>{decided.kind === 'move' ? 'Plan the move' : decided.kind === 'replace' ? 'Send a new cooler' : 'Send rep to talk to the shop'} <ArrowRight size={16} aria-hidden /></button>
      </div>
    );
  } else {
    action = (
      <>
        <div className="quick-send" aria-label="Suggested">
          <div className="quick-send__title">{misuse ? 'Review evidence · suspected misuse' : ACT_TITLE[rec.type]}</div>
          <div className="quick-send__line">{route.assignee.replace(/\s*\(.*\)$/, '')} · {fmtDate(sendDate)}, {SLOT}{priority === 'High' ? ' · urgent' : ''}</div>
          <div className="quick-send__line">Why: {why}</div>
          {misuse && <div className="quick-send__line">Evidence: {issue.diagnosis?.detail}</div>}
        </div>
        <div className="mi-actions">
          <button className="btn btn--primary" onClick={send}>Send to {route.assignee.replace(/\s*\(.*\)$/, '').split(' ')[0]} <ArrowRight size={16} aria-hidden /></button>
          <button className="btn" onClick={wizard}>Change</button>
        </div>
      </>
    );
  }

  const who = req ? (req.actionType === 'technician' ? team : req.assignee) : '';
  // Stand-ins for the technician or rep, so the whole flow can be played from this panel.
  // A rep plans the visit in their own phone app, so that link shows even before a time is set.
  const demo = !req || closed || checking ? null
    : req.actionType === 'technician'
      ? !req.scheduleConfirmed ? null
      : req.stage === 'scheduled'
        ? <button className="btn btn--sm" onClick={() => dispatch({ type: 'START_WORK', requestId: req.id })}>Technician reaches shop</button>
        : req.stage === 'in_progress'
          ? <button className="btn btn--sm" onClick={() => dispatch({ type: 'TECH_DONE', requestId: req.id, outcome: 'Compressor relay replaced; cooling restored on site.' })}>Technician says fixed</button>
          : null
      : <a className="btn btn--sm" href={`#/flows/w2?request=${req.id}`}>Open {req.assignee.split(' ')[0]}'s phone app</a>;

  const done: string[] = [];
  if (seniorTold) done.push(`Senior told: ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (issue.shopkeeper) done.push(issue.shopkeeper.working ? `Shop says it is cold · ${fmtAgo(issue.shopkeeper.at)}` : `Shop says still not cold · ${fmtAgo(issue.shopkeeper.at)}`);

  return (
    <Drawer
      open
      onClose={close}
      label={`Problem ${issue.id}`}
      title={
        <div>
          <h2 className="drawer__h">{cooler.shop}</h2>
          <div className="drawer__eyebrow"><span className="mono">{issue.id}</span> · {issue.source} · {cooler.area}</div>
        </div>
      }
      footer={<button className="btn" onClick={fullPage}>Open full page</button>}
    >
      <span className={`mi-status mi-status--${status.tone}`}>{status.text}</span>
      {ask && !closed && <p className="pd-ask">{ASK_TITLE[ask.kind]} · {fmtAgo(ask.at)}</p>}

      <section className={`dsimple dsimple--${issue.category === 'cooling_fault' ? now.tone : 'warning'}`} aria-label="What is wrong">
        <div className="label-sm">What is wrong</div>
        <p className="dsimple__main">{wrong.text}</p>
        <p className="dsimple__sub">{wrong.sub}</p>
        {issue.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
      </section>

      {!closed && (
        <section className="dsimple" aria-label="Who is on it">
          <div className="label-sm">Who is on it</div>
          {req ? (
            <>
              <p className="dsimple__line">{req.actionType === 'technician' ? team : req.assignee} · {checking ? 'says it is fixed' : req.scheduleConfirmed ? visitPlanText(req) : 'visit requested, not confirmed'}</p>
              <p className="dsimple__sub">
                Job <span className="mono">{req.id}</span> · {req.priority === 'High' ? 'urgent' : req.priority === 'Low' ? 'not urgent' : 'normal'}
                <br />Next update: {nextUpdate(req)}
                {dayPassed && <><br /><span className="text-critical">You asked for {windowText(req)}. That day has passed.</span></>}
              </p>
            </>
          ) : decide ? (
            <p className="dsimple__line">Waiting for the manager to move or keep the cooler.</p>
          ) : (
            <p className="dsimple__line text-warning">Nobody yet · waiting {fmtDuration(age)}</p>
          )}
        </section>
      )}

      <section className="dsimple" aria-label="What you do">
        <div className="label-sm">{closed ? 'Closed' : 'What you do'}</div>
        {action}
        {done.length > 0 && (
          <ul className="mi-done">
            {done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}
          </ul>
        )}
        {demo && <div className="demo-box" aria-label={`Demo: act as ${who}`}><span className="demo-box__tag">Demo</span>{demo}</div>}
      </section>

      <VerifyDialog open={verifyOpen && checking} issue={issue} cooler={cooler} req={req} onClose={() => setVerifyOpen(false)} />

      <Disclosure summary="Full details">
        <p className="dsimple__contact"><Phone size={13} aria-hidden /> Shop owner {cooler.owner} · Rep {cooler.rep}</p>
        <Timeline events={issue.events} />
      </Disclosure>
    </Drawer>
  );
}
