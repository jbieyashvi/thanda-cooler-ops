import { useState } from 'react';
import { Check, Phone } from 'lucide-react';
import { useStore } from '../state/store';
import { nextUpdate, issueAgeHours, windowText, diagnosisOf, viewCooler, conditionOf, evidenceOf, typeLabel, lastAsk, problemCondition, deskOwnerOf } from '../data/derive';
import { fmtDuration, fmtDateTime, fmtAgo, todayIso, hoursSince } from '../data/time';
import { Timeline, PriorityBadge, SimTag } from './ui';
import { NextChip } from './NextChip';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';
import { useWorkActions, type FootAction } from './WorkActions';
import type { Cooler, Issue, ServiceRequest } from '../data/types';
import type { Work } from '../data/workflow';

export { DrawerFoot, type FootAction } from './WorkActions';

/** Drawer header: shop name, then problem ID, cooler ID and type on one quiet line. Same in every drawer. */
export function PanelHeader({ c, issueId }: { c: Cooler; issueId?: string }) {
  const sig = coolerSignal(c);
  return (
    <div className="drawer__ident">
      <CoolerGlyph kind={sig.kind} state={sig.state} size={36} title={sig.detail} />
      <div className="drawer__ident-text">
        <h2 className="drawer__h">{c.shop}</h2>
        <div className="drawer__eyebrow">
          <span className="mono">{c.id}</span>
          {issueId && <><span aria-hidden>·</span><span className="mono">{issueId}</span></>}
          <span aria-hidden>·</span><span>{c.area}</span>
        </div>
        <div className="drawer__type">
          <span>{typeLabel(c)}</span><span aria-hidden>·</span>
          <span>{c.type === 'Smart' ? 'live sensor' : 'no sensor, checked on visits'}</span>
          {c.simulated && <SimTag />}
        </div>
      </div>
    </div>
  );
}

/** True when most words of `part` are already on screen, so it would only repeat. */
function repeats(part: string, said: string) {
  const words = (x: string) => x.toLowerCase().replace(/[^a-z0-9%° ]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !['the', 'and', 'for', 'not'].includes(t));
  const have = new Set(words(said));
  const w = words(part);
  return w.length === 0 || w.filter((t) => have.has(t)).length / w.length >= 0.5;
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
    case 'overdue': return { tone: 'critical', text: 'Repair overdue' };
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
  // Smart: how fresh the sensor is (the reading itself is in the headline). Basic: the last inspection.
  const fresh = c.type === 'Smart'
    ? { label: 'Sensor updated', value: `${c.lastSignal ? fmtAgo(c.lastSignal) : 'never'}${c.condition === 'no_signal' ? ' · nothing since' : ''}`, stale: ev.stale }
    : ev;
  const status = workStatus(w, issue, req, desk);
  const proof = w.proof;
  const diag = issue ? diagnosisOf(issue) : undefined;
  const who = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee) : '';
  const dayPassed = !!req && !req.scheduleConfirmed && req.windowDate < todayIso();
  const owner = closed ? '—'
    : req && w.stage !== 'decided' ? who
    : w.stage === 'healthy' ? 'Nobody needed'
    : w.owner === 'desk' ? 'Service desk'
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

  // A manager following up is told why: the desk is late, not the desk's own reason.
  const why = !desk && step?.act === 'ask_inspection'
    ? `${c.type === 'Smart' ? 'Nobody is on it yet' : 'Too long since anyone looked'}. Only the service desk can send a rep.`
    : !desk && step?.mine && step.act === 'request_follow_up' && w.stage !== 'overdue'
    ? w.stage === 'decided' && w.decision
      ? `Desk has not acted on your decision for ${fmtDuration(hoursSince(w.decision.at))}.`
      : `Not given to anyone for ${fmtDuration(issue ? issueAgeHours(issue) : 0)}. Desk should ${w.action.toLowerCase()}.`
    : w.why;
  const latest = activity[0];
  // Headline = the table's Condition column, so a problem reads the same everywhere.
  // The line under it only adds what the headline and evidence do not already say.
  const pc = issue ? problemCondition(issue, c) : null;
  let headline = issue && problem ? problem : pc ? pc.text : cond.text;
  const parts = [...(prio?.reason ? prio.reason.split(' · ').filter((x) => x !== 'No action needed') : []), ...(pc && !/^(Sensor|Checked|No sensor)/.test(pc.sub) ? [pc.sub] : [])];
  if (pc && !problem) {
    const longer = parts.find((x) => x.toLowerCase().startsWith(headline.toLowerCase().split(' ·')[0]) && x.length > headline.length);
    if (longer && !headline.includes('·')) headline = longer;
  }
  const sub: string[] = [];
  for (const part of parts) {
    const said = [headline, ...sub, step?.text ?? '', issue ? status.text : '', fresh.label, fresh.value].join(' ');
    if (!repeats(part, said)) sub.push(part);
  }
  const showCond = !repeats(cond.text, [headline, ...sub].join(' '));
  // Said once: the status pill already says unassigned or waiting, so only a named ask is added.
  const pendingNote = !closed && w.pending && !w.pending.startsWith('Waiting') && w.stage !== 'decided' ? w.pending : null;
  const body = (
    <>
      {/* 1. Issue summary: priority, what the cooler is doing, the latest evidence. */}
      <section className={`psec psec--${cond.tone}`} aria-label={desk ? 'Issue summary' : 'Priority and condition'}>
        <div className="psec__head">
          <span className="label-sm">{desk ? 'Issue summary' : 'Priority & condition'}</span>
          <PriorityBadge level={prio?.level ?? null} />
        </div>
        <p className="psec__main">{headline}</p>
        {sub.length > 0 && <p className="psec__sub">{sub.join(' · ')}</p>}
        <dl className="psec__facts">
          <dt>{fresh.label}</dt><dd className={fresh.stale ? 'text-warning' : ''}>{fresh.value}</dd>
          {showCond && <><dt>{c.type === 'Smart' ? 'Sensor' : 'Last check'}</dt><dd>{cond.text}</dd></>}
          {proof && <><dt>After repair</dt><dd className={proof.ok ? 'text-success' : 'text-critical'}>{proof.ok ? 'Cold again' : 'Still not cold'} · {proof.source.toLowerCase()} · {fmtAgo(proof.at)}</dd></>}
          {issue?.complaint && <><dt>Shop said</dt><dd>“{issue.complaint}”</dd></>}
          {diag && diag.status !== 'not_diagnosed' && <><dt>{diag.status === 'suspected' ? 'Suspected' : 'Diagnosis'}</dt><dd>{diag.detail}{diag.status === 'suspected' ? ' · not confirmed' : ''}</dd></>}
        </dl>
      </section>

      {/* 2. Recommended next action, with one short reason. */}
      {!closed && (
        <section className="psec" aria-label={desk ? 'Recommended next action' : 'Next action'}>
          <div className="label-sm">{desk ? 'Recommended next action' : 'Next action'}</div>
          {step ? <p className="psec__line"><NextChip step={step} /></p> : <p className="psec__line">Nothing to do now</p>}
          {w.stage !== 'healthy' && <p className="psec__sub">{why}</p>}
          {done.length > 0 && <ul className="mi-done">{done.map((d) => <li key={d}><Check size={14} aria-hidden /> {d}</li>)}</ul>}
        </section>
      )}

      {/* 3. Repair progress: who has it, where it stands, when the visit is. */}
      {issue && (
        <section className="psec" aria-label="Repair progress">
          <div className="label-sm">Repair progress</div>
          <dl className="psec__facts">
            <dt>Owner</dt><dd>{owner}</dd>
            {!closed && (() => { const d = deskOwnerOf(issue, c, state.requests); return <><dt>Desk owner</dt><dd data-desk-owner>{d.agent} <span className="muted">· {d.team}</span></dd></>; })()}
            <dt>Status</dt><dd><span className={`wstatus wstatus--${status.tone}`}>{status.text}</span></dd>
            {visit && <><dt>Visit</dt><dd className={dayPassed ? 'text-critical' : !req?.scheduleConfirmed && req?.stage === 'assigned' ? 'text-warning' : ''}>{visit}</dd></>}
            {expanded && req && w.stage !== 'decided' && <><dt>Next update</dt><dd>{nextUpdate(req)}</dd></>}
          </dl>
          {pendingNote && <p className="psec__sub pv-pending">{pendingNote}</p>}
          {demo && <div className="demo-box" aria-label={`Demo: act as ${who}`}><span className="demo-box__tag">Demo</span>{demo}</div>}
        </section>
      )}

      {/* 4. Contacts and history, out of the way until asked for. */}
      <details className="psec psec--last psec--fold" data-activity>
        <summary>
          <span className="label-sm">{desk ? 'Contact details and activity' : 'Activity and contacts'}</span>
          <span className="psec__fold-hint">{activity.length ? `${activity.length} update${activity.length === 1 ? '' : 's'}${latest ? ` · latest ${fmtAgo(latest.at)}` : ''}` : 'No updates yet'}</span>
        </summary>
        <dl className="psec__facts">
          <dt>Shop owner</dt><dd><Phone size={12} aria-hidden /> {c.owner} · prefers {contact}</dd>
          <dt>Rep</dt><dd>{c.rep}</dd>
          {req && w.stage !== 'decided' && req.actionType === 'technician' && <><dt>Technician</dt><dd>{who}</dd></>}
          {issue && <><dt>Reported</dt><dd>{issue.source} · {fmtDateTime(issue.reportedAt)}</dd></>}
        </dl>
        <div className="psec__history">
          {shown.length ? <Timeline events={shown} /> : <p className="psec__sub">Nothing logged{c.type === 'Basic' ? ' since the last inspection' : ''}.</p>}
          {activity.length > 3 && (
            <button className="link-btn psec__more" onClick={() => setAllActivity((a) => !a)} aria-expanded={allActivity}>
              {allActivity ? 'Show latest 3' : `Show all ${activity.length}`}
            </button>
          )}
        </div>
      </details>
      {wa.node}
    </>
  );

  const more = closed ? [] : [...wa.more, ...(opts.extraMore ?? [])];
  if (expanded && issue && opts.openFull) more.push({ label: 'Open full page', onClick: opts.openFull });
  // Resolved: nothing left to do, so the one button shows how it was fixed, in place.
  const viewResolution: FootAction = {
    label: 'View resolution',
    onClick: () => {
      const d = document.querySelector<HTMLDetailsElement>('.drawer details[data-activity]');
      if (!d) return;
      d.open = true;
      setAllActivity(true);
      d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      d.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
    },
  };
  return { cooler: c, issue, req, work: w, body, primary: closed ? viewResolution : wa.primary, more };
}
