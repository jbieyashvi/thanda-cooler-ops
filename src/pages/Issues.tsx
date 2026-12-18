import { useMemo } from 'react';
import { Inbox } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, issueAgeHours, isRepairOverdue, issueTargetState, ACTION_LABEL } from '../data/derive';
import { fmtDateTime, fmtDuration } from '../data/time';
import { Badge, StageBadge, EmptyState, SimTag } from '../components/ui';
import type { Issue } from '../data/types';

const TABS = [
  ['open', 'Open'],
  ['unassigned', 'No work assigned'],
  ['verify', 'Awaiting verification'],
  ['closed', 'Closed'],
  ['all', 'All'],
] as const;

export function Issues() {
  const { state } = useStore();
  const { query } = useRoute();
  const tab = query.get('tab') ?? 'open';

  const rows = useMemo(() => {
    return state.issues
      .map((i) => {
        const cooler = state.coolers.find((c) => c.id === i.coolerId)!;
        const req = activeRequestsFor(i.id, state.requests)[0];
        return { i, cooler, req };
      })
      .filter((r) => state.zone === 'All' || r.cooler.zone === state.zone)
      .filter(({ i, req }) => {
        if (tab === 'open') return i.status !== 'closed';
        if (tab === 'unassigned') return i.status !== 'closed' && !req;
        if (tab === 'verify') return req?.stage === 'awaiting_verification';
        if (tab === 'closed') return i.status === 'closed';
        return true;
      })
      .sort((a, b) => {
        const oa = a.req && isRepairOverdue(a.req, a.i) ? 1 : 0;
        const ob = b.req && isRepairOverdue(b.req, b.i) ? 1 : 0;
        return ob - oa || (a.i.confirmation === 'confirmed' ? -1 : 0) - (b.i.confirmation === 'confirmed' ? -1 : 0) || issueAgeHours(b.i) - issueAgeHours(a.i);
      });
  }, [state, tab]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Issues</h1>
          <p className="page-head__sub">Complaints, sensor alerts and rep reports. Each issue has at most one active request per action type.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Issue status">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'is-on' : ''}`} onClick={() => setQuery({ tab: k === 'open' ? null : k })}>
            {l}
          </button>
        ))}
      </div>
      <div className="table-card">
        {rows.length === 0 ? (
          <EmptyState icon={<Inbox size={20} />} title="No issues here" body="Nothing matches this view in the selected zone." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Issue</th>
                  <th scope="col">Cooler and shop</th>
                  <th scope="col">Assessment</th>
                  <th scope="col">Source</th>
                  <th scope="col">Age vs 48h</th>
                  <th scope="col">Current work</th>
                  <th scope="col">Owner</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ i, cooler, req }) => {
                  const age = issueAgeHours(i);
                  return (
                    <tr key={i.id} className="row-link" onClick={() => navigate(`issues/${i.id}`)}>
                      <td>
                        <a href={`#/issues/${i.id}`} className="cell-link mono" onClick={(e) => e.stopPropagation()}>{i.id}</a>
                        <div className="cell-sub">{i.title}</div>
                      </td>
                      <td>
                        <div className="cell-strong">{cooler.shop}</div>
                        <div className="cell-sub mono-sub">{cooler.id} · {cooler.type} · {cooler.area} {cooler.simulated && <SimTag />}</div>
                      </td>
                      <td><Conf i={i} /></td>
                      <td>
                        {i.source}
                        <div className="cell-sub">{fmtDateTime(i.reportedAt)}</div>
                      </td>
                      <td>
                        {i.status === 'closed' ? <span className="muted">Closed in {fmtDuration(age)}</span> : (() => { const t = issueTargetState(i, state.requests); return <><span className={t.tone === 'critical' ? 'text-critical strong' : t.tone === 'warning' ? 'text-warning strong' : ''}>{fmtDuration(age)}</span><div className={`cell-sub ${t.tone === 'critical' ? 'text-critical' : t.tone === 'warning' ? 'text-warning' : ''}`}>{t.label}</div></>; })()}
                      </td>
                      <td>
                        {req ? (
                          <>
                            <div className="cell-strong small">{ACTION_LABEL[req.actionType]} · <span className="mono">{req.id}</span></div>
                            <StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} />
                          </>
                        ) : i.status === 'closed' ? (
                          <Badge tone="success">Closed</Badge>
                        ) : (
                          <Badge tone="warning">No work assigned</Badge>
                        )}
                      </td>
                      <td className="small">{req ? req.assignee : i.status === 'closed' ? '—' : 'Service Desk queue'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function Conf({ i }: { i: Issue }) {
  const cat = { cooling_fault: 'Cooling fault', power: 'Power loss', no_signal: 'No signal', condition_unknown: 'Condition unknown', stocking: 'Stocking concern', low_sales: 'Low sales' }[i.category];
  return (
    <div>
      <Badge tone={i.confirmation === 'confirmed' ? 'critical' : i.confirmation === 'suspected' ? 'warning' : 'neutral'}>
        {i.confirmation === 'confirmed' ? 'Confirmed' : i.confirmation === 'suspected' ? 'Suspected' : 'Unverified'}
      </Badge>
      <div className="cell-sub">{cat}</div>
    </div>
  );
}
