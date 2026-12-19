import { useMemo, useState, useEffect } from 'react';
import { Wrench } from 'lucide-react';
import { Search, X } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { ACTION_LABEL, issueAgeHours, isRepairOverdue, windowText, visitPlanText, nextUpdateDue } from '../data/derive';
import { fmtDateTime, fmtDuration, hoursSince } from '../data/time';
import { StageBadge, EmptyState, Pagination, usePaged } from '../components/ui';

const TABS = [
  ['active', 'Active'],
  ['overdue', 'Late'],
  ['closed', 'Done'],
] as const;

export function Requests() {
  const { state } = useStore();
  const { query } = useRoute();
  const q = query.get('q') ?? '';
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  const tab = query.get('tab') ?? 'active';
  const rows = useMemo(
    () =>
      state.requests
        .map((r) => ({ r, issue: state.issues.find((i) => i.id === r.issueId)!, cooler: state.coolers.find((c) => c.id === r.coolerId)! }))
        .filter((x) => state.zone === 'All' || x.cooler.zone === state.zone)
        .filter(({ r, cooler }) => !q.trim() || `${r.id} ${cooler.id} ${cooler.shop} ${cooler.area} ${r.team} ${r.assignee}`.toLowerCase().includes(q.trim().toLowerCase()))
        .filter(({ r, issue }) => (tab === 'closed' ? r.stage === 'closed' : tab === 'overdue' ? isRepairOverdue(r, issue) : r.stage !== 'closed'))
        .sort((a, b) => Number(isRepairOverdue(b.r, b.issue)) - Number(isRepairOverdue(a.r, a.issue)) || issueAgeHours(b.issue) - issueAgeHours(a.issue)),
    [state, tab, q],
  );

  const pg = usePaged(rows, query);

  return (
    <div className="page page--fill">
      <div className="page-head page-head--compact">
        <div>
          <h1>Repair jobs</h1>
          <p className="page-head__sub">Jobs given to technicians and reps. A job is closed only after someone checks the cooler is cold.</p>
        </div>
      </div>
      <div className="filters filters--tabs">
        <div className="tabs" role="tablist" aria-label="Request status">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'is-on' : ''}`} onClick={() => setQuery({ page: null, tab: k === 'active' ? null : k })}>{l}</button>
          ))}
        </div>
        <label className="search">
          <Search size={16} aria-hidden />
          <span className="sr-only">Search jobs</span>
          <input type="search" placeholder="Search job, cooler or shop" value={search} onChange={(e) => { setSearch(e.target.value); setQuery({ q: e.target.value || null, page: null }); }} />
        </label>
      </div>
      <div className="table-card">
        <div className="table-toolbar">
          <span className="table-toolbar__count" aria-live="polite"><strong>{rows.length}</strong> {rows.length === 1 ? 'job' : 'jobs'}<span className="muted"> · {state.zone === 'All' ? 'all zones' : `${state.zone} zone`}</span></span>
          {q && <div className="chips"><span className="chip">Search: “{q}”<button onClick={() => { setSearch(''); setQuery({ q: null, page: null }); }} aria-label={`Remove search ${q}`}><X size={12} /></button></span></div>}
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Wrench size={20} />} title={q ? `No jobs match “${q}”` : 'Nothing here'} body={q ? 'Try a cooler ID, shop name or area, or clear the search.' : 'Nothing matches this view in the selected zone.'} action={q ? <button className="btn" onClick={() => { setSearch(''); setQuery({ q: null, page: null }); }}>Clear search</button> : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="table table--clean table--requests">
              <thead>
                <tr>
                  <th scope="col" className="col-id">Job</th>
                  <th scope="col" className="col-shop">Cooler &amp; shop</th>
                  <th scope="col" className="col-stage">Where it is</th>
                  <th scope="col" className="col-visit">Visit time</th>
                  <th scope="col" className="col-due">Waiting for</th>
                  <th scope="col" className="col-team">Team</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map(({ r, issue, cooler }) => {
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
                        <div className="cell-sub">{cooler.area}</div>
                      </td>
                      <td data-label="Where it is">
                        <StageBadge stage={r.stage} awaitingSchedule={!r.scheduleConfirmed} compact />
                        <div className="cell-sub">{overdue ? <span className="text-critical">Late · over 2 days</span> : `${r.priority === 'High' ? 'Urgent' : r.priority === 'Low' ? 'Not urgent' : 'Normal'}`}</div>
                      </td>
                      <td data-label="Visit">{r.scheduleConfirmed ? visitPlanText(r) : <><span className="text-warning">No visit time yet</span><div className="cell-sub">Asked for {windowText(r)}</div></>}</td>
                      <td data-label="Next update">{due ? <>{due.label}<div className={`cell-sub ${hoursSince(due.at) > 0 ? 'text-critical' : ''}`}>{hoursSince(due.at) > 0 ? `${fmtDuration(hoursSince(due.at))} late` : `by ${fmtDateTime(due.at)}`}</div></> : <span className="muted">—</span>}</td>
                      <td data-label="Team" title={r.team}>{r.team.replace(/ \(external partner\)$/, '')}<div className="cell-sub">{r.assignee}</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pg} noun="Jobs" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />
      </div>
    </div>
  );
}
