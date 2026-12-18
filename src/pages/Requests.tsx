import { useMemo } from 'react';
import { Wrench } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { ACTION_LABEL, issueAgeHours, isRepairOverdue, windowText, visitPlanText, nextUpdateDue } from '../data/derive';
import { fmtDateTime, fmtDuration } from '../data/time';
import { StageBadge, EmptyState } from '../components/ui';

const TABS = [
  ['active', 'Active'],
  ['overdue', 'Overdue'],
  ['closed', 'Closed'],
] as const;

export function Requests() {
  const { state } = useStore();
  const { query } = useRoute();
  const tab = query.get('tab') ?? 'active';
  const rows = useMemo(
    () =>
      state.requests
        .map((r) => ({ r, issue: state.issues.find((i) => i.id === r.issueId)!, cooler: state.coolers.find((c) => c.id === r.coolerId)! }))
        .filter((x) => state.zone === 'All' || x.cooler.zone === state.zone)
        .filter(({ r, issue }) => (tab === 'closed' ? r.stage === 'closed' : tab === 'overdue' ? isRepairOverdue(r, issue) : r.stage !== 'closed'))
        .sort((a, b) => Number(isRepairOverdue(b.r, b.issue)) - Number(isRepairOverdue(a.r, a.issue)) || issueAgeHours(b.issue) - issueAgeHours(a.issue)),
    [state, tab],
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Service requests</h1>
          <p className="page-head__sub">Work assigned to technicians, reps and managers. A request is closed only after the cooler is verified working.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Request status">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'is-on' : ''}`} onClick={() => setQuery({ tab: k === 'active' ? null : k })}>{l}</button>
        ))}
      </div>
      <div className="table-card">
        {rows.length === 0 ? (
          <EmptyState icon={<Wrench size={20} />} title="No requests here" body="Nothing matches this view in the selected zone." />
        ) : (
          <div className="table-wrap">
            <table className="table table--clean table--requests">
              <thead>
                <tr>
                  <th scope="col" className="col-id">Request</th>
                  <th scope="col" className="col-shop">Cooler &amp; shop</th>
                  <th scope="col" className="col-stage">Stage</th>
                  <th scope="col" className="col-visit">Visit</th>
                  <th scope="col" className="col-due">Next update</th>
                  <th scope="col" className="col-team">Team</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, issue, cooler }) => {
                  const overdue = isRepairOverdue(r, issue);
                  const due = nextUpdateDue(r);
                  return (
                    <tr key={r.id} className="row-link" onClick={() => navigate(`requests/${r.id}`)}>
                      <td>
                        <a href={`#/requests/${r.id}`} className="cell-link mono" onClick={(e) => e.stopPropagation()}>{r.id}</a>
                        <div className="cell-sub">{ACTION_LABEL[r.actionType]} · {r.stage === 'closed' ? 'closed' : <span className={overdue ? 'text-critical strong' : ''}>{fmtDuration(issueAgeHours(issue))} open</span>}</div>
                      </td>
                      <td>
                        <div className="cell-strong">{cooler.shop}</div>
                        <div className="cell-sub">{cooler.id} · {cooler.area}</div>
                      </td>
                      <td data-label="Stage">
                        <StageBadge stage={r.stage} awaitingSchedule={!r.scheduleConfirmed} />
                        <div className="cell-sub">{overdue ? <span className="text-critical">Overdue · past 48h</span> : `${r.priority} priority`}</div>
                      </td>
                      <td data-label="Visit">{r.scheduleConfirmed ? <>Confirmed<div className="cell-sub">{visitPlanText(r)}</div></> : <>Awaiting schedule<div className="cell-sub">Requested {windowText(r)}</div></>}</td>
                      <td data-label="Next update">{due ? <>{fmtDateTime(due.at)}<div className="cell-sub">{due.label}</div></> : <span className="muted">—</span>}</td>
                      <td data-label="Team" title={r.team}>{r.team.replace(/ \(external partner\)$/, '')}<div className="cell-sub">{r.assignee}</div></td>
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
