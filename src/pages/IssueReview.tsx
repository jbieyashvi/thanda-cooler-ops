import { CoolerTag } from '../components/CoolerGlyph';
import { ArrowRight, Radio, MessageSquare, ClipboardCheck, Server, ShieldCheck, Wrench, ArrowLeft } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { activeRequestsFor, issueAgeHours, isRepairOverdue, ACTION_LABEL, windowText, visitPlanText, TARGET_HOURS, nextUpdateDue, CONDITION_LABEL, symptomState, CATEGORY_LABEL, diagnosisOf, stageLabel } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtDate, fmtAgo } from '../data/time';
import { Card, KV, SlaBar, StageBadge, Timeline, Callout, Badge, ConditionBadge, ShareBar, SimTag, EmptyState, DiagnosisBadge, Disclosure } from '../components/ui';
import type { Evidence } from '../data/types';

const EV_ICON: Record<Evidence['kind'], typeof Radio> = { sensor: Radio, complaint: MessageSquare, inspection: ClipboardCheck, system: Server };

/** A1 — issue review: evidence, existing work, age vs 48h, owner. */
export function IssueReview({ issueId }: { issueId: string }) {
  const { state } = useStore();
  const issue = state.issues.find((i) => i.id === issueId);
  if (!issue) return <div className="page"><EmptyState title="Issue not found" body={`${issueId} does not exist in this demo. It may have been removed by a reset.`} action={<a className="btn" href="#/issues">Back to issues</a>} /></div>;
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const active = activeRequestsFor(issue.id, state.requests);
  const past = state.requests.filter((r) => r.issueId === issue.id && r.stage === 'closed');
  const req = active[0];
  const age = issueAgeHours(issue);
  const overdue = !!(req && isRepairOverdue(req, issue));
  const closed = issue.status === 'closed';
  const awaitingVerification = req?.stage === 'awaiting_verification';
  const owner = req ? req.assignee : closed ? '—' : 'Service Desk queue — not yet assigned';
  const due = req ? nextUpdateDue(req) : null;
  const sym = symptomState(issue);
  const latest = [...issue.evidence].sort((a, b) => b.at.localeCompare(a.at))[0];
  const diag = diagnosisOf(issue);
  const nextStep = closed
    ? { text: 'None — issue closed', sub: issue.followUpVisit ? `Follow-up visit ${fmtDate(issue.followUpVisit)}` : undefined }
    : awaitingVerification
      ? { text: 'Verify the cooler is cold, then close', sub: 'Closure needs a rep inspection or sensor reading' }
      : overdue && req
        ? { text: `Escalate ${req.id}`, sub: 'Past the 48-hour target with no confirmed visit' }
        : req
          ? { text: `Track ${req.id}`, sub: due ? `${due.label} · ${fmtDateTime(due.at)}` : undefined }
          : { text: 'Choose and assign the next action', sub: 'No work assigned yet' };
  const primary = closed ? (
    <a className="btn" href={`#/flows/w4?issue=${issue.id}`}>View closure</a>
  ) : awaitingVerification ? (
    <a className="btn btn--primary" href={`#/flows/w4?issue=${issue.id}`}>Verify and close <ArrowRight size={16} aria-hidden /></a>
  ) : (
    <>
      {overdue && req && <a className="btn btn--danger-ghost" href={`#/requests/${req.id}?escalate=1`}>Escalate repair</a>}
      <button className="btn btn--primary" onClick={() => navigate(`issues/${issue.id}/act`)}>Choose next action <ArrowRight size={16} aria-hidden /></button>
    </>
  );

  return (
    <div className="page">
      <button className="back-link" onClick={() => history.length > 1 ? history.back() : navigate('issues')}><ArrowLeft size={14} aria-hidden /> Back</button>
      <div className="page-head">
        <div>
          <div className="eyebrow"><span className="mono">{issue.id}</span> · {issue.source}</div>
          <h1>{issue.title}</h1>
          <p className="page-head__sub">
            <button className="link-btn" onClick={() => navigate(`coolers?cooler=${cooler.id}`)}>{cooler.shop}</button> · <span className="mono">{cooler.id}</span> · <CoolerTag c={cooler} /> · {cooler.area}, {cooler.city} {cooler.simulated && <SimTag />}
          </p>
        </div>
        <div className="page-head__actions">{primary}</div>
      </div>

      {overdue && req && (
        <Callout tone="critical" title={`Repair overdue — open ${fmtDuration(age)}, target ${TARGET_HOURS}h`}>
          {req.id} was assigned to {req.team} but no visit has been confirmed. The requested window ({windowText(req)}) has passed without a confirmed slot. Escalate or track from the next step.
        </Callout>
      )}
      {closed && <Callout tone="success" title={`Closed ${issue.closedAt ? fmtDateTime(issue.closedAt) : ''}`}>{issue.verification ? `Verified by ${issue.verification.source.toLowerCase()} · ${fmtDateTime(issue.verification.at)}` : 'Closed after verification.'}</Callout>}
      {issue.reopenCount > 0 && !closed && <Callout tone="warning">This issue has been reopened {issue.reopenCount} time{issue.reopenCount > 1 ? 's' : ''}. Check whether the previous fix addressed the cause.</Callout>}

      <section className="card issue-summary" aria-label="Issue summary">
        <div className="summary-grid">
          <div>
            <div className="summary__label">What is wrong</div>
            <Badge tone={sym.tone}>{sym.label}</Badge>
            <div className="summary__sub">{issue.category !== 'cooling_fault' && <>{CATEGORY_LABEL[issue.category]} · </>}{latest ? <>Latest: {latest.label.toLowerCase()} · {latest.source}, <time dateTime={latest.at}>{fmtDateTime(latest.at)}</time></> : null}</div>
          </div>
          <div>
            <div className="summary__label">Cause</div>
            {diag ? <DiagnosisBadge issue={issue} withDetail /> : (
              <div className="summary__value">
                {issue.category === 'power' ? 'Power lost — reason unknown' : issue.category === 'no_signal' ? 'Not reporting — condition unknown' : issue.category === 'condition_unknown' ? 'Not checked yet' : 'Commercial concern, not a fault'}
                <div className="summary__sub">{issue.category === 'power' ? 'Could be a supply cut or the shop switching it off. Not treated as a fault or misuse.' : issue.category === 'no_signal' ? 'Could be power, network or sensor. Needs a check.' : issue.category === 'condition_unknown' ? 'Basic cooler: no sensor data until a rep inspects.' : 'Based on shelf share at last visit.'}</div>
              </div>
            )}
          </div>
          <div>
            <div className="summary__label">Current owner</div>
            <div className="summary__value">{req ? req.assignee : closed ? '—' : 'Service Desk queue'}</div>
            <div className="summary__sub">{req ? `${req.team} · ${stageLabel(req.stage)}${req.scheduleConfirmed ? '' : ' · awaiting schedule'}` : closed ? 'Closed' : 'Not yet assigned'}</div>
          </div>
          <div>
            <div className="summary__label">Next action</div>
            <div className={`summary__value ${overdue ? 'text-critical' : ''}`}>{nextStep.text}</div>
            {nextStep.sub && <div className="summary__sub">{nextStep.sub}</div>}
          </div>
        </div>
      </section>

      <div className="grid-main">
        <div className="stack">
          <Card title="Evidence" info="Each item shows its source and time. A detected symptom (for example, above 8°C) is not proof of its cause: a technical fault is confirmed only by a rep who saw it on site or a technician report.">
            <p className="small muted assess-note">{sym.help}</p>
            <ol className="evidence">
              {issue.evidence.map((e) => {
                const Icon = EV_ICON[e.kind];
                return (
                  <li key={e.id} className={`evidence__item evidence__item--${e.kind}`}>
                    <span className="evidence__icon" aria-hidden><Icon size={16} /></span>
                    <div className="evidence__body">
                      <div className="evidence__label">{e.label}</div>
                      <div className="evidence__value">{e.value}</div>
                      <div className="evidence__meta">{e.source} · <time dateTime={e.at}>{fmtDateTime(e.at)}</time> ({fmtAgo(e.at)})</div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {cooler.type === 'Basic' && (
              <Callout tone="neutral">Basic cooler — no sensor. Evidence is limited to complaints and rep visits; current condition is unknown until someone checks.</Callout>
            )}
          </Card>

          <Card className="card--disc">
            <Disclosure summary="Activity history" count={issue.events.length}>
              <Timeline events={issue.events} />
            </Disclosure>
          </Card>
        </div>

        <div className="stack">
          <Card title="Repair age vs 48-hour target">
            <SlaBar hours={age} closed={closed} />
            <KV
              items={[
                ['First reported', `${fmtDateTime(issue.reportedAt)} · ${issue.reportedBy}`],
                ['Open for', closed ? `Closed after ${fmtDuration(age)}` : fmtDuration(age)],
                ['Owner', owner],
              ]}
            />
          </Card>

          <Card title="Existing work" subtitle={active.length ? 'Only one active request per action type is allowed.' : undefined}>
            {active.length === 0 ? (
              <p className="muted small">No active request. {closed ? '' : 'Choose the next action to assign work.'}</p>
            ) : (
              active.map((r) => (
                <div className="work" key={r.id}>
                  <div className="work__head">
                    <Wrench size={15} aria-hidden />
                    <a className="cell-link mono" href={`#/requests/${r.id}`}>{r.id}</a>
                    <span>{ACTION_LABEL[r.actionType]}</span>
                    <StageBadge stage={r.stage} awaitingSchedule={!r.scheduleConfirmed} />
                  </div>
                  <KV
                    items={[
                      ['Team', r.team],
                      ['Assignee', r.assignee],
                      ['Visit', r.scheduleConfirmed ? visitPlanText(r) : <span><Badge tone="warning">Awaiting schedule</Badge> <span className="small muted">requested {windowText(r)}</span></span>],
                      ['Priority', r.priority + (r.escalations.length ? ` · escalated ${r.escalations.length}×` : '')],
                      ...(due ? [['Next update due', `${due.label} · ${fmtDateTime(due.at)}`] as [string, string]] : []),
                    ]}
                  />
                  <a className="btn btn--sm" href={`#/requests/${r.id}`}>Open tracking</a>
                </div>
              ))
            )}
            {past.length > 0 && (
              <div className="small muted past-work">
                Earlier: {past.map((r) => <a key={r.id} href={`#/requests/${r.id}`} className="mono">{r.id}</a>)} (closed)
              </div>
            )}
          </Card>

          <Card title="Cooler">
            <div className="stack-sm">
              <ConditionBadge c={cooler} withSub />
              <KV
                items={[
                  ['Type', cooler.type === 'Smart' ? 'Smart · 15-min sensor' : 'Basic · no sensor'],
                  ['Condition', cooler.type === 'Basic' ? 'Unknown — no live data' : CONDITION_LABEL[cooler.condition]],
                  ['Last rep visit', `${fmtDate(cooler.lastVisit)} · ${cooler.lastInspection?.by ?? cooler.rep}`],
                  ['Shop owner', `${cooler.owner} · ${cooler.contactPref === 'whatsapp' ? 'WhatsApp' : cooler.contactPref === 'sms' ? 'SMS' : cooler.contactPref === 'call' ? 'Call' : 'No updates'}`],
                ]}
              />
              <div>
                <div className="label-sm">Thanda shelf share (commercial)</div>
                <ShareBar value={cooler.share} caption={`at last visit ${fmtDate(cooler.lastVisit)}`} />
              </div>
            </div>
          </Card>

          {issue.verification && (
            <Card title="Verification">
              <div className="verif"><ShieldCheck size={16} aria-hidden /> {issue.verification.source} · {fmtDateTime(issue.verification.at)}</div>
              <p className="small">{issue.verification.detail}</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
