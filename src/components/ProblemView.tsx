import { Check, Phone } from 'lucide-react';
import { useStore } from '../state/store';
import { nextUpdate, lastAsk, issueAgeHours, windowText, coolerNow, diagnosisOf, freshness, DIAGNOSIS_LABEL } from '../data/derive';
import { fmtDuration, fmtDateTime, fmtAgo, todayIso } from '../data/time';
import { Timeline } from './ui';
import { NextChip } from './NextChip';
import { useWorkActions } from './WorkActions';

export { DrawerFoot, type FootAction } from './WorkActions';

const ASK_TITLE = { remind: 'Manager requested a follow-up', replace: 'Manager approved a replacement', move: 'Manager approved planning a move', keep: 'Manager decided: keep the cooler here' } as const;

/**
 * One problem (and its repair job) as drawer content, for either role.
 * Used by the cooler drawer's repair view and by the service desk's problem drawer, so both
 * show the same status, owner, next update and actions: all read from the shared workflow.
 */
export function useProblemView(issueId: string | null | undefined) {
  const { state } = useStore();
  const found = issueId ? state.issues.find((i) => i.id === issueId) : undefined;
  const wa = useWorkActions(found?.coolerId, found?.id);
  if (!found || !wa) return null;
  const issue = found;
  const { cooler, req, work: w, step } = wa;

  const desk = state.role === 'desk';
  const age = issueAgeHours(issue);
  const closed = issue.status === 'closed';
  const ask = lastAsk(issue);
  const reminded = lastAsk(issue, ['remind']);
  const now = coolerNow(cooler);
  const diag = diagnosisOf(issue);
  const who = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee) : '';
  const seniorTold = req?.escalations[req.escalations.length - 1];
  const dayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();

  // Workflow status, in a word or two. Separate from priority (the badge) and condition (below).
  const status: { tone: string; text: string } = closed
    ? { tone: 'success', text: 'Fixed and closed' }
    : w.stage === 'close' ? { tone: 'success', text: 'Cold again · ready to close' }
    : w.stage === 'reopen' ? { tone: 'critical', text: 'Verification failed · still not cold' }
    : w.stage === 'verify' ? { tone: 'warning', text: desk ? 'Says fixed · verify cooling' : 'Says fixed · desk is verifying' }
    : w.stage === 'overdue' ? { tone: 'critical', text: `Repair late · open ${fmtDuration(age)}` }
    : w.stage === 'business' ? { tone: desk ? 'neutral' : 'warning', text: desk ? 'Waiting for manager' : 'Waiting for your decision' }
    : w.stage === 'decided' ? { tone: 'warning', text: 'Decided · desk to act' }
    : !req ? { tone: 'warning', text: `Not given to anyone · open ${fmtDuration(age)}` }
    : !req.scheduleConfirmed ? { tone: 'warning', text: `Visit requested · not confirmed · open ${fmtDuration(age)}` }
    : { tone: 'neutral', text: `Visit confirmed · open ${fmtDuration(age)}` };

  const wrong =
    issue.category === 'low_sales'
      ? { text: `Sales are low. ${cooler.casesMonthly} cases a month.`, sub: `Thanda drinks are ${cooler.share}% of the cooler. The cooler itself works.` }
      : issue.category === 'stocking'
        ? { text: 'Cooler is full of other drinks.', sub: `Thanda drinks are only ${cooler.share}% of the cooler.` }
        : { text: now.text, sub: diag && diag.status !== 'not_diagnosed' ? `${DIAGNOSIS_LABEL[diag.status]}: ${diag.detail}` : now.sub };

  // A rep plans the visit in their own phone app (demo stand-in).
  const demo = desk && req && !closed && req.stage !== 'awaiting_verification' && req.actionType !== 'technician'
    ? <a className="btn btn--sm" href={`#/flows/w2?request=${req.id}`}>Open {req.assignee.split(' ')[0]}'s phone app</a>
    : null;

  const done: string[] = [];
  if (seniorTold) done.push(`Senior told: ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (!desk && reminded) done.push(`You requested a follow-up · ${fmtAgo(reminded.at)}`);
  if (issue.shopkeeper) done.push(issue.shopkeeper.working ? `Shop says it is cold · ${fmtAgo(issue.shopkeeper.at)}` : `Shop says still not cold · ${fmtAgo(issue.shopkeeper.at)}`);

  const fresh = freshness(cooler);
  const visit = !req
    ? null
    : req.stage === 'awaiting_verification' ? { text: `Visit done · ${req.actionType === 'technician' ? 'technician says it is fixed' : 'report in'}`, tone: '' }
    : req.stage === 'in_progress' ? { text: `${req.actionType === 'technician' ? 'Technician' : req.assignee.split(' ')[0]} at the shop now`, tone: '' }
    : req.scheduleConfirmed ? { text: `${windowText(req)} · confirmed`, tone: '' }
    : { text: `${windowText(req)} · not confirmed yet`, tone: dayPassed ? 'text-critical' : 'text-warning' };
  const activity = [...issue.events, ...(req?.events ?? [])].sort((x, y) => y.at.localeCompare(x.at));
  const proof = w.proof;

  const body = (
    <>
      <span className={`mi-status mi-status--${status.tone}`}>{status.text}</span>
      {desk && ask && !closed && <p className="pd-ask">{ASK_TITLE[ask.kind]} · {fmtAgo(ask.at)}</p>}

      <section className={`dsimple dsimple--${issue.category === 'cooling_fault' ? now.tone : 'warning'}`} aria-label="Condition">
        <div className="label-sm">Condition</div>
        <p className="dsimple__main">{wrong.text}</p>
        <p className="dsimple__sub">{wrong.sub}</p>
        <p className={`dsimple__sub ${fresh.stale ? 'stale' : ''}`}>Evidence: {fresh.text}</p>
        {issue.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
        {proof && <p className={`dsimple__line ${proof.ok ? 'text-success' : 'text-critical'}`}>{proof.ok && <Check size={15} aria-hidden />} {proof.ok ? 'Cold again' : 'Still not cold'} · {proof.source.toLowerCase()} · {fmtAgo(proof.at)}</p>}
      </section>

      <section className="dsimple" aria-label={closed ? 'Closed' : 'Owner, visit and next action'}>
        <div className="label-sm">{closed ? 'Closed' : 'Owner · visit · next action'}</div>
        {closed ? (
          <p className="dsimple__sub">{issue.closedAt ? fmtDateTime(issue.closedAt) : ''}{issue.verification ? ` · proof: ${issue.verification.source.toLowerCase()}` : ''}</p>
        ) : req && w.stage !== 'decided' ? (
          <>
            <p className="dsimple__line">{who}</p>
            <dl className="pv-facts">
              <dt>Visit</dt><dd className={visit?.tone}>{visit?.text}{dayPassed && ' · day has passed'}</dd>
              <dt>Job</dt><dd><span className="mono">{req.id}</span> · {req.priority === 'High' ? 'urgent' : req.priority === 'Low' ? 'not urgent' : 'normal'}</dd>
              <dt>Next update</dt><dd>{nextUpdate(req)}</dd>
              {req.reason && <><dt>Why this job</dt><dd>{req.reason}</dd></>}
              <dt>Sent by</dt><dd>{req.createdBy} · {fmtDateTime(req.createdAt)}</dd>
            </dl>
          </>
        ) : (
          <>
            <p className={`dsimple__line ${w.owner === 'desk' ? 'text-warning' : ''}`}>{w.ownerName}{w.owner === 'desk' ? ' · nobody assigned yet' : ''}</p>
            <p className="dsimple__sub">No visit planned yet.</p>
          </>
        )}
        {!closed && w.pending && <p className="dsimple__sub pv-pending">{w.pending}</p>}
        <p className="dsimple__contact"><Phone size={13} aria-hidden /> Shop owner {cooler.owner} · Rep {cooler.rep}</p>
        {!closed && <div className="pv-next pv-next--split">
          {step ? <NextChip step={step} /> : <span className="muted small">Nothing for you now.</span>}
          <p className="dsimple__sub">{w.why}</p>
        </div>}
        {done.length > 0 && <ul className="mi-done">{done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}</ul>}
        {demo && <div className="demo-box" aria-label={`Demo: act as ${who}`}><span className="demo-box__tag">Demo</span>{demo}</div>}
      </section>

      <section className="dsimple pv-activity" aria-label="Activity">
        <div className="label-sm">Activity</div>
        {activity.length > 0 ? <Timeline events={activity} /> : <p className="dsimple__sub">Nothing logged yet.</p>}
      </section>
      {wa.node}
    </>
  );

  return { issue, cooler, body, primary: closed ? null : wa.primary, more: closed ? [] : wa.more };
}
