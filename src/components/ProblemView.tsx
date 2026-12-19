import { useState } from 'react';
import { Check, Phone } from 'lucide-react';
import { useStore } from '../state/store';
import { nextUpdate, issueAgeHours, windowText, diagnosisOf, viewCooler, conditionOf, evidenceOf, typeLabel, lastAsk, DIAGNOSIS_LABEL } from '../data/derive';
import { fmtDuration, fmtDateTime, fmtAgo, todayIso } from '../data/time';
import { Timeline, PriorityBadge, SimTag } from './ui';
import { NextChip } from './NextChip';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';
import { useWorkActions, type FootAction } from './WorkActions';
import type { Cooler, Issue, ServiceRequest } from '../data/types';
import type { Work } from '../data/workflow';

export { DrawerFoot, type FootAction } from './WorkActions';

/** Drawer header: shop name, then cooler ID with its type as a subtle grey line. Same in every drawer. */
export function PanelHeader({ c }: { c: Cooler }) {
  const sig = coolerSignal(c);
  return (
    <div className="drawer__ident">
      <CoolerGlyph kind={sig.kind} state={sig.state} size={36} title={sig.detail} />
      <div>
        <h2 className="drawer__h">{c.shop}</h2>
        <div className="drawer__eyebrow"><span className="mono">{c.id}</span> · {c.area} {c.simulated && <SimTag />}</div>
        <div className="cooler-type">{typeLabel(c)}</div>
      </div>
    </div>
  );
}

/** Workflow status in a word or two. Kept apart from priority (badge) and condition. */
function workStatus(w: Work, issue: Issue | undefined, req: ServiceRequest | undefined, desk: boolean): { tone: string; text: string } {
  if (!issue) return w.stage === 'healthy' ? { tone: 'success', text: 'No open problem' } : { tone: 'warning', text: 'No request yet' };
  const age = fmtDuration(issueAgeHours(issue));
  if (issue.status === 'closed') return { tone: 'success', text: 'Fixed and closed' };
  switch (w.stage) {
    case 'close': return { tone: 'success', text: 'Cold again · ready to close' };
    case 'reopen': return { tone: 'critical', text: 'Verification failed' };
    case 'verify': return { tone: 'warning', text: 'Repair reported done · verification pending' };
    case 'overdue': return { tone: 'critical', text: `Repair overdue · open ${age}` };
    case 'business': return { tone: desk ? 'neutral' : 'warning', text: desk ? 'Waiting for the manager' : 'Waiting for your decision' };
    case 'decided': return { tone: 'warning', text: 'Decided · waiting for the service desk' };
  }
  if (!req) return { tone: 'warning', text: `Unassigned · open ${age}` };
  if (req.stage === 'in_progress') return { tone: 'neutral', text: 'Visit in progress' };
  return req.scheduleConfirmed ? { tone: 'neutral', text: 'Assigned · visit confirmed' } : { tone: 'warning', text: 'Assigned · visit not confirmed' };
}

/**
 * One cooler (and its open problem, if any) as drawer content, for either role.
 * Compact: the essentials. Expanded (repair details): the same sections, with job facts,
 * contacts and the full activity. Every drawer uses this, so nothing differs between screens.
 */
export function useCoolerPanel(coolerId: string | null | undefined, opts: { issueId?: string; expanded?: boolean; extraMore?: FootAction[]; openFull?: () => void } = {}) {
  const { state } = useStore();
  const [allActivity, setAllActivity] = useState(false);
  const wa = useWorkActions(coolerId ?? undefined, opts.issueId);
  if (!wa) return null;
  const { cooler: c, issue, req, work: w, step } = wa;
  const expanded = !!opts.expanded;
  const desk = state.role === 'desk';
  const closed = issue?.status === 'closed';
  const prio = closed ? null : viewCooler(c, state.issues, state.requests).priority;
  const cond = conditionOf(c);
  const ev = evidenceOf(c);
  const status = workStatus(w, issue, req, desk);
  const proof = w.proof;
  const diag = issue ? diagnosisOf(issue) : undefined;
  const who = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee) : '';
  const dayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();
  const owner = closed ? '—'
    : req && w.stage !== 'decided' ? who
    : w.stage === 'healthy' ? 'Nobody needed'
    : w.owner === 'desk' ? 'Service desk · nobody assigned yet'
    : w.ownerName;
  const visit = !req || w.stage === 'decided' ? null
    : req.stage === 'awaiting_verification' ? `Done · ${req.actionType === 'technician' ? 'technician says it is fixed' : 'report in'}`
    : req.stage === 'in_progress' ? 'At the shop now'
    : `${windowText(req)} · ${req.scheduleConfirmed ? 'confirmed' : dayPassed ? 'not confirmed · day has passed' : 'not confirmed'}`;
  const problem = !issue ? null
    : issue.category === 'low_sales' ? `Low sales · ${c.casesMonthly} cases a month, Thanda ${c.share}% of the cooler`
    : issue.category === 'stocking' ? `Full of other drinks · Thanda ${c.share}% of the cooler`
    : null;
  const activity = issue ? [...issue.events, ...(req?.events ?? [])].sort((x, y) => y.at.localeCompare(x.at)) : [];
  const shown = allActivity ? activity : activity.slice(0, 3);
  const seniorTold = req?.escalations[req.escalations.length - 1];
  const reminded = issue ? lastAsk(issue, ['remind']) : undefined;
  const done: string[] = [];
  if (seniorTold) done.push(`Senior told: ${seniorTold.to} · ${fmtAgo(seniorTold.at)}`);
  if (!desk && reminded && !w.pending) done.push(`You requested a follow-up · ${fmtAgo(reminded.at)}`);
  const demo = expanded && desk && req && !closed && req.stage !== 'awaiting_verification' && req.actionType !== 'technician'
    ? <a className="btn btn--sm" href={`#/flows/w2?request=${req.id}`}>Open {req.assignee.split(' ')[0]}'s phone app</a> : null;
  const contact = c.contactPref === 'whatsapp' ? 'WhatsApp' : c.contactPref === 'sms' ? 'SMS' : c.contactPref === 'call' ? 'phone' : 'no updates';

  const body = (
    <>
      <section className="psec" aria-label="Priority">
        <div className="label-sm">Priority</div>
        <p className="psec__prio"><PriorityBadge level={prio?.level ?? null} />{prio?.level ? <span>{prio.reason}</span> : <span className="muted">{closed ? 'Closed' : 'Nothing needs attention'}</span>}</p>
      </section>

      <section className={`psec psec--${cond.tone}`} aria-label="Condition">
        <div className="label-sm">Condition</div>
        <p className="psec__main">{cond.text}</p>
        {cond.sub && <p className="psec__sub">{cond.sub}</p>}
        <dl className="psec__facts">
          <dt>{ev.label}</dt><dd className={ev.stale ? 'text-warning' : ''}>{ev.value}</dd>
          {proof && <><dt>After repair</dt><dd className={proof.ok ? 'text-success' : 'text-critical'}>{proof.ok ? 'Cold again' : 'Still not cold'} · {proof.source.toLowerCase()} · {fmtAgo(proof.at)}</dd></>}
          {problem && <><dt>Problem</dt><dd>{problem}</dd></>}
          {issue?.complaint && <><dt>Shop said</dt><dd>“{issue.complaint}”</dd></>}
          {expanded && diag && diag.status !== 'not_diagnosed' && <><dt>Diagnosis</dt><dd>{DIAGNOSIS_LABEL[diag.status]}: {diag.detail}</dd></>}
        </dl>
      </section>

      <section className="psec" aria-label="Owner, status and visit">
        <div className="label-sm">Owner · status · visit</div>
        <p className="psec__line">{owner}</p>
        <p><span className={`wstatus wstatus--${status.tone}`}>{status.text}</span></p>
        <dl className="psec__facts">
          {visit && <><dt>Visit</dt><dd className={dayPassed ? 'text-critical' : !req?.scheduleConfirmed && req?.stage === 'assigned' ? 'text-warning' : ''}>{visit}</dd></>}
          {expanded && req && w.stage !== 'decided' && <>
            <dt>Job</dt><dd><span className="mono">{req.id}</span> · {req.priority === 'High' ? 'urgent' : req.priority === 'Low' ? 'not urgent' : 'normal'}</dd>
            <dt>Next update</dt><dd>{nextUpdate(req)}</dd>
            {req.reason && <><dt>Why this job</dt><dd>{req.reason}</dd></>}
            <dt>Sent by</dt><dd>{req.createdBy} · {fmtDateTime(req.createdAt)}</dd>
          </>}
          {expanded && issue && <><dt>Problem ID</dt><dd><span className="mono">{issue.id}</span> · {issue.source} · {fmtDateTime(issue.reportedAt)}</dd></>}
        </dl>
        {!closed && w.pending && <p className="psec__sub pv-pending">{w.pending}</p>}
        {expanded && <p className="dsimple__contact"><Phone size={13} aria-hidden /> Shop owner {c.owner} ({contact}) · Rep {c.rep}</p>}
        {demo && <div className="demo-box" aria-label={`Demo: act as ${who}`}><span className="demo-box__tag">Demo</span>{demo}</div>}
      </section>

      {!closed && (
        <section className="psec" aria-label="Next action">
          <div className="label-sm">Next action</div>
          {step ? <p className="psec__line"><NextChip step={step} /></p> : <p className="psec__sub">Nothing to do now.</p>}
          {w.stage !== 'healthy' && <p className="psec__sub">{w.why}</p>}
          {done.length > 0 && <ul className="mi-done">{done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}</ul>}
        </section>
      )}

      <section className="psec psec--last" aria-label="Recent activity">
        <div className="label-sm">Recent activity</div>
        {shown.length ? <Timeline events={shown} /> : <p className="psec__sub">Nothing logged{c.type === 'Basic' ? ' since the last inspection' : ''}.</p>}
        {activity.length > 3 && (
          <button className="link-btn psec__more" onClick={() => setAllActivity((a) => !a)} aria-expanded={allActivity}>
            {allActivity ? 'Show latest 3' : `Show all ${activity.length}`}
          </button>
        )}
      </section>
      {wa.node}
    </>
  );

  const more = closed ? [] : [...wa.more, ...(opts.extraMore ?? [])];
  if (expanded && issue && opts.openFull) more.push({ label: 'Open full page', onClick: opts.openFull });
  return { cooler: c, issue, req, work: w, body, primary: closed ? null : wa.primary, more };
}
