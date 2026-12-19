import { ArrowRight, Radio, MessageSquare, ClipboardCheck, Server, ArrowLeft, Check } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { activeRequestsFor, nextUpdate, lastAsk, issueAgeHours, isRepairOverdue, windowText, visitPlanText, coolerNow, needsDecision, suspectedMisuse, ACTION_LABEL, diagnosisOf, DIAGNOSIS_LABEL, CONDITION_LABEL } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtDate, fmtAgo, todayIso } from '../data/time';
import { Callout, EmptyState, Timeline, Disclosure, KV, SlaBar, SimTag } from '../components/ui';
import { ManagerIssue } from './ManagerIssue';
import { recommend } from './ActionWizard';
import type { Evidence } from '../data/types';

const EV_ICON: Record<Evidence['kind'], typeof Radio> = { sensor: Radio, complaint: MessageSquare, inspection: ClipboardCheck, system: Server };
const ASK_TITLE = { remind: 'Manager requested a follow-up', replace: 'Manager approved a replacement', move: 'Manager approved planning a move', keep: 'Manager decided: keep the cooler here' } as const;

/**
 * Service desk view of one problem. Same shape as the manager's page:
 * what is wrong, who is on it, one button. Everything else sits in "Full details".
 */
export function IssueReview({ issueId }: { issueId: string }) {
  const { state } = useStore();
  const issue = state.issues.find((i) => i.id === issueId);
  if (!issue) return <div className="page"><EmptyState title="Problem not found" body={`${issueId} does not exist in this demo. It may have been removed by a reset.`} action={<a className="btn" href="#/issues">Back to problems</a>} /></div>;
  if (state.role === 'manager') return <ManagerIssue issue={issue} />;

  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const req = activeRequestsFor(issue.id, state.requests)[0];
  const past = state.requests.filter((r) => r.issueId === issue.id && r.stage === 'closed');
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
  const askedDayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();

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
            : { tone: 'neutral', text: `Being fixed · open ${fmtDuration(age)}` };

  const wrong =
    issue.category === 'low_sales'
      ? { text: `Sales are low. ${cooler.casesMonthly} cases a month.`, sub: `Thanda drinks are ${cooler.share}% of the cooler. The cooler itself works.` }
      : issue.category === 'stocking'
        ? { text: 'Cooler is full of other drinks.', sub: `Thanda drinks are only ${cooler.share}% of the cooler.` }
        : { text: now.text, sub: diag && diag.status !== 'not_diagnosed' ? `${DIAGNOSIS_LABEL[diag.status]}: ${diag.detail}` : now.sub };

  const who = closed
    ? null
    : req
      ? {
          text: `${req.actionType === 'technician' ? team : req.assignee} · ${checking ? 'says it is fixed' : req.scheduleConfirmed ? visitPlanText(req) : 'visit requested, not confirmed'}`,
          sub: askedDayPassed ? `You asked for ${windowText(req)}. That day has passed.` : undefined,
        }
      : decide
        ? { text: 'Waiting for the manager.', sub: 'The manager decides to move or keep this cooler.' }
        : { text: 'Nobody yet.', sub: `Waiting ${fmtDuration(age)}.` };

  // One main button. "Tell a senior" only appears when the repair is late.
  const main = closed
    ? { label: 'See how it was closed', href: `#/flows/w4?issue=${issue.id}`, tone: '' }
    : checking
      ? { label: 'Verify cooling', href: `#/issues?problem=${issue.id}`, tone: 'btn--primary' }
      : overdue && req && !seniorTold
        ? { label: 'Follow up on repair', href: `#/requests/${req.id}?escalate=1`, tone: 'btn--danger' }
        : req
          ? { label: 'See the job', href: `#/requests/${req.id}`, tone: '' }
          : decide
            ? null
            : decided
              ? { label: decided.kind === 'move' ? 'Plan the move' : decided.kind === 'replace' ? 'Send a new cooler' : 'Send rep to talk to the shop', href: `#/issues/${issue.id}/act`, tone: 'btn--primary' }
              : { label: suspectedMisuse(issue) ? 'Review evidence' : ACTION_LABEL[recommend(issue, cooler).type], href: `#/issues/${issue.id}/act`, tone: 'btn--primary' };

  const done: string[] = [];
  if (seniorTold) done.push(`Senior told: ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (issue.shopkeeper) done.push(issue.shopkeeper.working ? `Shop says it is cold · ${fmtAgo(issue.shopkeeper.at)}` : `Shop says still not cold · ${fmtAgo(issue.shopkeeper.at)}`);

  return (
    <div className="page page--narrow">
      {/* Always the list, never browser history: history can bounce back into the wizard. */}
      <button className="back-link" onClick={() => navigate(`issues?problem=${issue.id}`)}><ArrowLeft size={14} aria-hidden /> Back to problems</button>
      <div className="mi-head">
        <div className="eyebrow"><span className="mono">{issue.id}</span> · {issue.source} · {cooler.area} {cooler.simulated && <SimTag />}</div>
        <h1>{cooler.shop}</h1>
        <span className={`mi-status mi-status--${status.tone}`}>{status.text}</span>
      </div>

      {ask && !closed && (
        <Callout tone="warning" title={ASK_TITLE[ask.kind]}>{ask.by} · {fmtAgo(ask.at)}</Callout>
      )}
      {issue.reopenCount > 0 && !closed && <Callout tone="warning">Reopened {issue.reopenCount} time{issue.reopenCount > 1 ? 's' : ''}. Check the last repair really fixed it.</Callout>}

      <section className="card mi-card" aria-label="Problem">
        <div className={`dsimple dsimple--${issue.category === 'cooling_fault' ? now.tone : 'warning'}`}>
          <div className="label-sm">What is wrong</div>
          <p className="dsimple__main">{wrong.text}</p>
          <p className="dsimple__sub">{wrong.sub}</p>
          {issue.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
        </div>
        {who && (
          <div className="dsimple">
            <div className="label-sm">Who is on it</div>
            <p className={`dsimple__line ${req || decide ? '' : 'text-warning'}`}>{who.text}</p>
            {who.sub && <p className="dsimple__sub"><span className={askedDayPassed || overdue ? 'text-critical' : ''}>{who.sub}</span></p>}
            {!decide && <p className="dsimple__sub">Next update: {nextUpdate(req)}</p>}
          </div>
        )}
        <div className="dsimple">
          <div className="label-sm">{closed ? 'Closed' : 'What you do'}</div>
          {closed && <p className="dsimple__sub">{issue.closedAt ? fmtDateTime(issue.closedAt) : ''}{issue.verification ? ` · checked by ${issue.verification.source.toLowerCase()}` : ''}{issue.followUpVisit ? ` · rep visits again ${fmtDate(issue.followUpVisit)}` : ''}</p>}
          <div className="mi-actions">
            {main ? <a className={`btn ${main.tone}`} href={main.href}>{main.label} {main.tone && <ArrowRight size={16} aria-hidden />}</a> : <span className="muted small">Nothing for you yet. The manager decides first.</span>}
          </div>
          {done.length > 0 && (
            <ul className="mi-done">
              {done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}
            </ul>
          )}
        </div>
      </section>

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
          <div className="label-sm mi-more__h">Time used (fix within 2 days)</div>
          <SlaBar hours={age} closed={closed} />
          <div className="label-sm mi-more__h">Cooler and shop</div>
          <KV
            items={[
              ['Cooler', `${cooler.id} · ${cooler.type === 'Smart' ? 'has sensor' : 'no sensor'} · ${cooler.type === 'Basic' ? "can't see now" : CONDITION_LABEL[cooler.condition]}`],
              ['Shop owner', `${cooler.owner} · ${cooler.contactPref === 'whatsapp' ? 'WhatsApp' : cooler.contactPref === 'sms' ? 'SMS' : cooler.contactPref === 'call' ? 'Call' : 'No updates'}`],
              ['Rep', `${cooler.rep} · last visit ${fmtDate(cooler.lastVisit)}`],
              ...(req ? [['Job', <a key="j" className="mono" href={`#/requests/${req.id}`}>{req.id}</a>] as [string, React.ReactNode]] : []),
              ...(past.length ? [['Earlier jobs', <span key="p">{past.map((r) => <a key={r.id} className="mono" href={`#/requests/${r.id}`}>{r.id} </a>)}</span>] as [string, React.ReactNode]] : []),
            ]}
          />
          <div className="label-sm mi-more__h">What happened so far</div>
          <Timeline events={issue.events} />
        </Disclosure>
      </div>
    </div>
  );
}
