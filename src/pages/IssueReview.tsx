import { CoolerTag } from '../components/CoolerGlyph';
import { ArrowRight, Radio, MessageSquare, ClipboardCheck, Server, ShieldCheck, Wrench, ArrowLeft } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { activeRequestsFor, lastAsk, issueAgeHours, isRepairOverdue, ACTION_LABEL, windowText, visitPlanText, nextUpdateDue, CONDITION_LABEL, symptomState, CATEGORY_LABEL, diagnosisOf, stageLabel } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtDate, fmtAgo } from '../data/time';
import { Card, KV, SlaBar, StageBadge, Timeline, Callout, Badge, ConditionBadge, ShareBar, SimTag, EmptyState, DiagnosisBadge, Disclosure } from '../components/ui';
import { DeskOnly } from '../components/Role';
import { ManagerIssue } from './ManagerIssue';
import type { Evidence } from '../data/types';

const EV_ICON: Record<Evidence['kind'], typeof Radio> = { sensor: Radio, complaint: MessageSquare, inspection: ClipboardCheck, system: Server };

/** A1 — issue review: evidence, existing work, age vs 48h, owner. */
export function IssueReview({ issueId }: { issueId: string }) {
  const { state } = useStore();
  const issue = state.issues.find((i) => i.id === issueId);
  if (!issue) return <div className="page"><EmptyState title="Problem not found" body={`${issueId} does not exist in this demo. It may have been removed by a reset.`} action={<a className="btn" href="#/issues">Back to issues</a>} /></div>;
  if (state.role === 'manager') return <ManagerIssue issue={issue} />;
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const active = activeRequestsFor(issue.id, state.requests);
  const past = state.requests.filter((r) => r.issueId === issue.id && r.stage === 'closed');
  const req = active[0];
  const age = issueAgeHours(issue);
  const overdue = !!(req && isRepairOverdue(req, issue));
  const closed = issue.status === 'closed';
  const awaitingVerification = req?.stage === 'awaiting_verification';
  const due = req ? nextUpdateDue(req) : null;
  const sym = symptomState(issue);
  const latest = [...issue.evidence].sort((a, b) => b.at.localeCompare(a.at))[0];
  const diag = diagnosisOf(issue);
  const nextStep = closed
    ? { text: 'Nothing — this is done', sub: issue.followUpVisit ? `Follow-up visit ${fmtDate(issue.followUpVisit)}` : undefined }
    : awaitingVerification
      ? { text: 'Check the cooler is cold, then close', sub: 'A rep visit or sensor reading must show it is cold' }
      : overdue && req
        ? { text: `Repair late — tell a senior about ${req.id}`, sub: 'Over 2 days and no visit time fixed' }
        : req
          ? { text: `Follow ${req.id}`, sub: due ? `${due.label} · ${fmtDateTime(due.at)}` : undefined }
          : { text: 'Decide what to do and give it to someone', sub: 'Not given to anyone yet' };
  const primary = closed ? (
    <a className="btn" href={`#/flows/w4?issue=${issue.id}`}>See how it was closed</a>
  ) : awaitingVerification ? (
    <DeskOnly what="check it is cold and close it"><a className="btn btn--primary" href={`#/flows/w4?issue=${issue.id}`}>Check it is cold, then close <ArrowRight size={16} aria-hidden /></a></DeskOnly>
  ) : (
    <>
      {overdue && req && <a className="btn btn--danger-ghost" href={`#/requests/${req.id}?escalate=1`}>Repair late · tell a senior</a>}
      <DeskOnly what={req ? 'follow this job' : 'give this to a technician or rep'}><button className="btn btn--primary" onClick={() => navigate(`issues/${issue.id}/act`)}>What to do next <ArrowRight size={16} aria-hidden /></button></DeskOnly>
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
        <Callout tone="critical" title={`Repair late — open ${fmtDuration(age)}, should be fixed in 2 days`}>
          {req.id} was given to {req.team}, but they never gave a visit time. The day we asked for ({windowText(req)}) has passed. Tell a senior so it gets done.
        </Callout>
      )}
      {closed && <Callout tone="success" title={`Closed ${issue.closedAt ? fmtDateTime(issue.closedAt) : ''}`}>{issue.verification ? `Checked by ${issue.verification.source.toLowerCase()} · ${fmtDateTime(issue.verification.at)}` : 'Closed after checking it is cold.'}</Callout>}
      {(() => { const a = lastAsk(issue); return a && !closed ? <Callout tone="warning" title={a.kind === 'remind' ? 'Manager asked you to hurry' : a.kind === 'replace' ? 'Manager approved a new cooler' : a.kind === 'move' ? 'Manager decided: move the cooler' : 'Manager decided: keep the cooler here'}>{a.by} · {fmtDateTime(a.at)}</Callout> : null; })()}
      {issue.reopenCount > 0 && !closed && <Callout tone="warning">This issue has been reopened {issue.reopenCount} time{issue.reopenCount > 1 ? 's' : ''}. Check if the last repair really fixed it.</Callout>}

      <section className="card issue-summary" aria-label="Issue summary">
        <div className="summary-grid">
          <div>
            <div className="summary__label">What is wrong</div>
            <Badge tone={sym.tone}>{sym.label}</Badge>
            <div className="summary__sub">{issue.category !== 'cooling_fault' && <>{CATEGORY_LABEL[issue.category]} · </>}{latest ? <>Latest: {latest.label.toLowerCase()} · {latest.source}, <time dateTime={latest.at}>{fmtDateTime(latest.at)}</time></> : null}</div>
          </div>
          <div>
            <div className="summary__label">Why</div>
            {diag ? <DiagnosisBadge issue={issue} withDetail /> : (
              <div className="summary__value">
                {issue.category === 'power' ? 'Power lost — reason unknown' : issue.category === 'no_signal' ? "Sensor not sending. We can't see it now." : issue.category === 'condition_unknown' ? 'Not checked yet' : 'Commercial concern, not a fault'}
                <div className="summary__sub">{issue.category === 'power' ? 'Could be a supply cut or the shop switching it off. Not treated as a fault or misuse.' : issue.category === 'no_signal' ? 'Could be power, network or sensor. Needs a check.' : issue.category === 'condition_unknown' ? 'Basic cooler: no sensor data until a rep inspects.' : 'Based on shelf share at last visit.'}</div>
              </div>
            )}
          </div>
          <div>
            <div className="summary__label">Who is on it now</div>
            <div className="summary__value">{req ? req.assignee : closed ? '—' : 'Service Desk queue'}</div>
            <div className="summary__sub">{req ? `${req.team} · ${stageLabel(req.stage)}${req.scheduleConfirmed ? '' : ' · no visit time yet'}` : closed ? 'Closed' : 'Not given to anyone yet'}</div>
          </div>
          <div>
            <div className="summary__label">What to do next</div>
            <div className={`summary__value ${overdue ? 'text-critical' : ''}`}>{nextStep.text}</div>
            {nextStep.sub && <div className="summary__sub">{nextStep.sub}</div>}
          </div>
        </div>
      </section>

      <div className="grid-main">
        <div className="stack">
          <Card title="What we know" info="Each item shows its source and time. A detected symptom (for example, above 8°C) is not proof of its cause: a technical fault is confirmed only by a rep who saw it on site or a technician report.">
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
              <Callout tone="neutral">No sensor on this cooler. We only know what the shop told us and what the rep saw. We can't see it now until someone checks.</Callout>
            )}
          </Card>

          <Card className="card--disc">
            <Disclosure summary="Activity history" count={issue.events.length}>
              <Timeline events={issue.events} />
            </Disclosure>
          </Card>
        </div>

        <div className="stack">
          <Card title="Time used (must fix in 2 days)">
            <SlaBar hours={age} closed={closed} />
            <KV
              items={[
                ['Shop first told us', `${fmtDateTime(issue.reportedAt)} · ${issue.reportedBy}`],
                ['Open for', closed ? `Closed after ${fmtDuration(age)}` : fmtDuration(age)],
              ]}
            />
          </Card>

          <Card title="Work already given">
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
                      ['Person', r.assignee],
                      ['Visit', r.scheduleConfirmed ? visitPlanText(r) : <span><Badge tone="warning">No visit time yet</Badge> <span className="small muted">asked for {windowText(r)}</span></span>],
                      ['How urgent', (r.priority === 'High' ? 'Urgent' : r.priority === 'Low' ? 'Not urgent' : 'Normal') + (r.escalations.length ? ` · senior told ${r.escalations.length}×` : '')],
                      ...(due ? [['Next update due', `${due.label} · ${fmtDateTime(due.at)}`] as [string, string]] : []),
                    ]}
                  />
                  <a className="btn btn--sm" href={`#/requests/${r.id}`}>See the job</a>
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
                  ['Type', cooler.type === 'Smart' ? 'Has sensor' : 'No sensor'],
                  ['Is it cooling?', cooler.type === 'Basic' ? "Can't see — no sensor" : CONDITION_LABEL[cooler.condition]],
                  ['Last rep visit', `${fmtDate(cooler.lastVisit)} · ${cooler.lastInspection?.by ?? cooler.rep}`],
                  ['Shop owner', `${cooler.owner} · ${cooler.contactPref === 'whatsapp' ? 'WhatsApp' : cooler.contactPref === 'sms' ? 'SMS' : cooler.contactPref === 'call' ? 'Call' : 'No updates'}`],
                ]}
              />
              {(issue.category === 'low_sales' || issue.category === 'stocking') && (
                <div>
                  <div className="label-sm">Thanda share of shelf (sales)</div>
                  <ShareBar value={cooler.share} caption={`at last visit ${fmtDate(cooler.lastVisit)}`} />
                </div>
              )}
            </div>
          </Card>

          {issue.verification && (
            <Card title="Is it fixed?">
              <div className="verif"><ShieldCheck size={16} aria-hidden /> {issue.verification.source} · {fmtDateTime(issue.verification.at)}</div>
              <p className="small">{issue.verification.detail}</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
