import { CoolerTag } from '../components/CoolerGlyph';
import { useMemo, useState, useEffect } from 'react';
import { Inbox } from 'lucide-react';
import { Search, X, Stethoscope } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, issueAgeHours, isRepairOverdue, issueTargetState, ACTION_LABEL, symptomState, CATEGORY_LABEL, diagnosisOf, DIAGNOSIS_LABEL } from '../data/derive';
import { fmtDateTime, fmtDuration } from '../data/time';
import { Badge, StageBadge, EmptyState, Pagination, usePaged, SimTag } from '../components/ui';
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
  const q = query.get('q') ?? '';
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  const tab = query.get('tab') ?? 'open';

  const rows = useMemo(() => {
    return state.issues
      .map((i) => {
        const cooler = state.coolers.find((c) => c.id === i.coolerId)!;
        const req = activeRequestsFor(i.id, state.requests)[0];
        return { i, cooler, req };
      })
      .filter((r) => state.zone === 'All' || r.cooler.zone === state.zone)
      .filter(({ i, cooler, req }) => !q.trim() || `${i.id} ${cooler.id} ${cooler.shop} ${cooler.area} ${req?.id ?? ''} ${req?.assignee ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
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
  }, [state, tab, q]);

  const pg = usePaged(rows, query);

  return (
    <div className="page page--fill">
      <div className="page-head page-head--compact">
        <div>
          <h1>Issues</h1>
          <p className="page-head__sub">Complaints, sensor alerts and rep reports. Each issue has at most one active request per action type.</p>
        </div>
      </div>
      <div className="filters filters--tabs">
        <div className="tabs" role="tablist" aria-label="Issue status">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'is-on' : ''}`} onClick={() => setQuery({ page: null, tab: k === 'open' ? null : k })}>
              {l}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={16} aria-hidden />
          <span className="sr-only">Search issues</span>
          <input type="search" placeholder="Search issue, cooler or shop" value={search} onChange={(e) => { setSearch(e.target.value); setQuery({ q: e.target.value || null, page: null }); }} />
        </label>
      </div>
      <div className="table-card">
        <div className="table-toolbar">
          <span className="table-toolbar__count" aria-live="polite"><strong>{rows.length}</strong> {rows.length === 1 ? 'issue' : 'issues'}<span className="muted"> · {state.zone === 'All' ? 'all zones' : `${state.zone} zone`}</span></span>
          {q && <div className="chips"><span className="chip">Search: “{q}”<button onClick={() => { setSearch(''); setQuery({ q: null, page: null }); }} aria-label={`Remove search ${q}`}><X size={12} /></button></span></div>}
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Inbox size={20} />} title={q ? `No issues match “${q}”` : 'No issues here'} body={q ? 'Try a cooler ID, shop name or area, or clear the search.' : 'Nothing matches this view in the selected zone.'} action={q ? <button className="btn" onClick={() => { setSearch(''); setQuery({ q: null, page: null }); }}>Clear search</button> : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="table table--clean table--issues">
              <thead>
                <tr>
                  <th scope="col" className="col-id">Issue</th>
                  <th scope="col" className="col-shop">Cooler &amp; shop</th>
                  <th scope="col" className="col-sym">Symptom &amp; cause</th>
                  <th scope="col" className="col-age">Age</th>
                  <th scope="col" className="col-work">Current work</th>
                  <th scope="col" className="col-owner">Owner</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map(({ i, cooler, req }) => {
                  const age = issueAgeHours(i);
                  return (
                    <tr key={i.id} className="row-link" onClick={() => navigate(`issues/${i.id}`)}>
                      <td>
                        <a href={`#/issues/${i.id}`} className="cell-link mono" title={i.title} onClick={(e) => e.stopPropagation()}>{i.id}</a>
                        <div className="cell-sub" title={`Reported ${fmtDateTime(i.reportedAt)}`}>{i.source}</div>
                      </td>
                      <td>
                        <div className="cell-strong">{cooler.shop}</div>
                        <div className="cell-sub"><CoolerTag c={cooler} /> · {cooler.id} · {cooler.area} {cooler.simulated && <SimTag />}</div>
                      </td>
                      <td data-label="Symptom & cause">
                        <Conf i={i} withCategory={false} />
                        {(() => { const d = diagnosisOf(i); return d
                          ? <div className={`cell-sub diag-text diag-text--${d.status}`}><Stethoscope size={12} aria-hidden />{DIAGNOSIS_LABEL[d.status]}</div>
                          : i.category !== 'cooling_fault' ? <div className="cell-sub">{CATEGORY_LABEL[i.category]}</div> : null; })()}
                      </td>
                      <td data-label="Age">
                        {i.status === 'closed' ? <span className="muted">Closed in {fmtDuration(age)}</span> : (() => { const t = issueTargetState(i, state.requests); return <><span className={t.tone === 'critical' ? 'text-critical strong' : t.tone === 'warning' ? 'text-warning strong' : 'strong'}>{fmtDuration(age)}</span><div className={`cell-sub ${t.tone === 'critical' ? 'text-critical' : t.tone === 'warning' ? 'text-warning' : ''}`}>{t.label}</div></>; })()}
                      </td>
                      <td data-label="Current work">
                        {req ? (
                          <>
                            <StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} compact />
                            <div className="cell-sub">{req.stage === 'assigned' && !req.scheduleConfirmed ? <span className="text-warning">Awaiting schedule</span> : ACTION_LABEL[req.actionType]} · <span className="mono">{req.id}</span></div>
                          </>
                        ) : i.status === 'closed' ? (
                          <Badge tone="success">Closed</Badge>
                        ) : (
                          <Badge tone="warning">No work assigned</Badge>
                        )}
                      </td>
                      <td data-label="Owner">{req ? req.assignee : i.status === 'closed' ? '—' : 'Service Desk queue'}{req && <div className="cell-sub" title={req.team}>{req.team.replace(/ \(external partner\)$/, '')}</div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pg} noun="Issues" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />
      </div>
    </div>
  );
}

export function Conf({ i, withCategory = true }: { i: Issue; withCategory?: boolean }) {
  const sym = symptomState(i);
  return (
    <div>
      <Badge tone={sym.tone} title={sym.help}>{sym.label}</Badge>
      {withCategory && <div className="cell-sub">{CATEGORY_LABEL[i.category]}</div>}
    </div>
  );
}
