import { ArrowLeft, Radio, MessageSquare, ClipboardCheck, Server, Check } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { activeRequestsFor, nextUpdate, issueAgeHours, isRepairOverdue, visitPlanText, windowText, coolerNow, lastAsk, needsDecision, canReplace, UNASSIGNED_LATE_HOURS } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtAgo, todayIso } from '../data/time';
import { Timeline, Disclosure } from '../components/ui';
import { useState } from 'react';
import { DecisionDialog, type Decision } from '../components/DecisionDialog';
import type { Evidence, Issue } from '../data/types';

const EV_ICON: Record<Evidence['kind'], typeof Radio> = { sensor: Radio, complaint: MessageSquare, inspection: ClipboardCheck, system: Server };

/** The zonal manager's view of one problem: what is wrong, who is fixing it, what you can do. */
export function ManagerIssue({ issue }: { issue: Issue }) {
  const { state, dispatch, toast } = useStore();
  const [dialog, setDialog] = useState<Decision | null>(null);
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const req = activeRequestsFor(issue.id, state.requests)[0];
  const age = issueAgeHours(issue);
  const closed = issue.status === 'closed';
  const overdue = !!req && isRepairOverdue(req, issue);
  const checking = req?.stage === 'awaiting_verification';
  const decide = needsDecision(issue, state.requests);
  const replace = canReplace(issue, req);
  const now = coolerNow(cooler);
  const reminded = lastAsk(issue, ['remind']);
  const decided = lastAsk(issue, ['move', 'keep', 'replace']);
  const seniorTold = req?.escalations[req.escalations.length - 1];

  const status = closed
    ? { tone: 'success', text: 'Fixed and closed' }
    : checking
      ? { tone: 'success', text: 'Repair done · checking it is cold' }
      : overdue
        ? { tone: 'critical', text: `Repair late · open ${fmtDuration(age)}` }
        : decide
          ? { tone: 'warning', text: 'Waiting for your decision' }
          : !req
            ? { tone: 'warning', text: `Not given to anyone · open ${fmtDuration(age)}` }
            : { tone: 'neutral', text: `Being fixed · open ${fmtDuration(age)}` };

  const wrong =
    issue.category === 'low_sales'
      ? { text: `Sales are low. ${cooler.casesMonthly} cases a month.`, sub: `Thanda drinks are ${cooler.share}% of the cooler. The cooler itself works.` }
      : issue.category === 'stocking'
        ? { text: 'Cooler is full of other drinks.', sub: `Thanda drinks are only ${cooler.share}% of the cooler.` }
        : { text: now.text, sub: now.sub };

  const team = req?.team.replace(/\s*\(.*\)$/, '');
  const unassignedLate = !req && age >= UNASSIGNED_LATE_HOURS;
  const askedDayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();
  const who = closed
    ? null
    : checking
      ? { text: `${team} says it is fixed.`, sub: 'The service desk is checking it is cold before closing.' }
      : req
        ? { text: `${req.actionType === 'technician' ? team : req.assignee} · ${req.scheduleConfirmed ? visitPlanText(req) : 'visit requested, not confirmed'}`, sub: askedDayPassed ? `They were asked for ${windowText(req)}. That day has passed.` : undefined }
        : { text: 'Nobody yet.', sub: unassignedLate ? `Waiting ${fmtDuration(age)} for the service desk to send someone.` : `The service desk will send ${issue.category === 'cooling_fault' ? 'a technician' : `${cooler.rep} (rep) to check`}.` };

  const ask = (kind: 'remind' | 'replace' | 'move' | 'keep', msg: string) => {
    dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind });
    toast(msg, 'success');
  };
  const tellSenior = () => {
    if (!req) return;
    const to = req.actionType === 'technician' ? `${team} supervisor` : 'Regional sales manager';
    dispatch({ type: 'ESCALATE', requestId: req.id, to, reason: 'Repair late — over 2 days', note: '' });
    toast(`Told ${to}`, 'warning');
  };

  const done: string[] = [];
  if (seniorTold) done.push(`You told ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (reminded) done.push(`You asked the service desk to follow up · ${fmtAgo(reminded.at)}`);
  if (decided) done.push(decided.kind === 'replace' ? `You approved a replacement · ${fmtAgo(decided.at)} · service desk is arranging it` : decided.kind === 'move' ? `You approved planning a move · ${fmtAgo(decided.at)} · service desk is planning it` : `You decided to keep the cooler here · ${fmtAgo(decided.at)}`);

  return (
    <div className="page page--narrow">
      <button className="back-link" onClick={() => (history.length > 1 ? history.back() : navigate('coolers'))}><ArrowLeft size={14} aria-hidden /> Back</button>
      <div className="mi-head">
        <div className="eyebrow">{cooler.area} · sells {cooler.casesMonthly} cases a month</div>
        <h1>{cooler.shop}</h1>
        <span className={`mi-status mi-status--${status.tone}`}>{status.text}</span>
      </div>

      <section className="card mi-card" aria-label="Problem">
        <div className={`dsimple dsimple--${issue.category === 'cooling_fault' ? now.tone : 'warning'}`}>
          <div className="label-sm">What is wrong</div>
          <p className="dsimple__main">{wrong.text}</p>
          <p className="dsimple__sub">{wrong.sub}</p>
          {issue.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
        </div>
        {who && (
          <div className="dsimple">
            <div className="label-sm">Who is fixing it</div>
            <p className={`dsimple__line ${req ? '' : 'text-warning'}`}>{who.text}</p>
            {who.sub && <p className="dsimple__sub"><span className={askedDayPassed || unassignedLate ? 'text-critical' : ''}>{who.sub}</span></p>}
            <p className="dsimple__sub">Next update: {nextUpdate(req)}</p>
          </div>
        )}
        {!closed && (
          <div className="dsimple">
            <div className="label-sm">What you can do</div>
            <div className="mi-actions">
              {overdue && !seniorTold && <button className="btn btn--danger" onClick={tellSenior}>Escalate to a senior</button>}
              {decide && (
                <>
                  <button className="btn btn--primary" onClick={() => setDialog('move')}>Move the cooler…</button>
                  <button className="btn" onClick={() => ask('keep', 'Cooler stays at this shop')}>Keep it here</button>
                </>
              )}
              {!reminded && !checking && !decide && <button className={`btn ${overdue ? '' : 'btn--primary'}`} onClick={() => ask('remind', 'Service desk will see your request at the top')}>Request service desk follow-up</button>}
              {replace && <button className="btn" onClick={() => setDialog('replace')}>Replace cooler…</button>}
              {checking && !done.length && <span className="muted small">Nothing for you. The service desk closes it once it is cold.</span>}
            </div>
            {done.length > 0 && (
              <ul className="mi-done">
                {done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}
              </ul>
            )}
          </div>
        )}
      </section>

      <DecisionDialog kind={dialog} issue={issue} cooler={cooler} onClose={() => setDialog(null)} />

      <div className="card mi-more">
        <Disclosure summary="Full details">
          <ol className="evidence">
            {issue.evidence.map((e) => {
              const Icon = EV_ICON[e.kind];
              return (
                <li key={e.id} className={`evidence__item evidence__item--${e.kind}`}>
                  <span className="evidence__icon" aria-hidden><Icon size={16} /></span>
                  <div className="evidence__body">
                    <div className="evidence__label">{e.label}</div>
                    <div className="evidence__value">{e.value}</div>
                    <div className="evidence__meta">{e.source.replace(/ · 15-min interval/, '')} · <time dateTime={e.at}>{fmtDateTime(e.at)}</time></div>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="label-sm mi-more__h">What happened so far</div>
          <Timeline events={issue.events} />
        </Disclosure>
      </div>
    </div>
  );
}
