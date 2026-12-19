import { useMemo, useState, useEffect } from 'react';
import { Inbox } from 'lucide-react';
import { Search, Stethoscope } from 'lucide-react';
import { Select, FiltersButton, FilterChips, SortTh, useSort, type Chip } from '../components/TableFilters';
import { AGE_FILTER, ageMatches, WORK_FILTER, WORK_RANK, workKey, PRIORITY_FILTER, priorityMatches, sortBy } from '../data/filters';
import { workOf } from '../data/workflow';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, lastAsk, needsDecision, issueAgeHours, isRepairOverdue, issueTargetState, symptomState, CATEGORY_LABEL, diagnosisOf, DIAGNOSIS_LABEL, viewCooler, typeLabel, PRIORITY_RANK } from '../data/derive';
import { fmtDateTime, fmtDuration } from '../data/time';
import { NextChip, nextStep } from '../components/NextChip';
import { Badge, EmptyState, Pagination, usePaged, PriorityBadge } from '../components/ui';
import type { Issue, ServiceRequest } from '../data/types';

// The four "chase" cards are the filters. Tabs only split open from done.
const TABS = [
  ['open', 'Open'],
  ['reps', 'Rep visits'],
  ['closed', 'Done'],
] as const;
const CARD_TABS = ['overdue', 'unassigned', 'notime', 'verify'];
const CARD_LABEL: Record<string, string> = { overdue: 'Repairs late', unassigned: 'Not given to anyone', notime: 'No visit time yet', verify: 'Fixed? Check them' };

const doerOf = (r: ServiceRequest) => (r.actionType === 'technician' ? r.team.replace(/\s*\(.*\)$/, '') : r.assignee);
const NOBODY = '_nobody', MANAGER = '_manager';
/** Every filter this table reads from the URL. Clear all removes exactly these (the tab stays). */
const FILTER_KEYS = ['q', 'priority', 'type', 'cat', 'work', 'who', 'age', 'area'] as const;
const ADVANCED = ['cat', 'work', 'who', 'age', 'area'] as const;
const SORT_FIRST = { id: 'asc', priority: 'asc', shop: 'asc', cat: 'asc', age: 'desc', who: 'asc' } as const;
const opts = (r: Record<string, string>, any = 'Any'): [string, string][] => [['', any], ...Object.entries(r)];

export function Issues() {
  const { state } = useStore();
  const { query } = useRoute();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, query.get(k) ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  const q = f.q;
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  const tab = query.get('tab') ?? 'open';
  const sort = useSort('priority', SORT_FIRST);
  // Any filter change goes back to page 1; the drawer only touches ?problem, so filters stay put.
  const set = (k: string, v: string) => setQuery({ [k]: v || null, page: null });

  // Every problem in the zone and tab, with the facts the filters and sorts read.
  const base = useMemo(() => {
    return state.issues
      .map((i) => {
        const cooler = state.coolers.find((c) => c.id === i.coolerId)!;
        const req = activeRequestsFor(i.id, state.requests)[0];
        // Same priority the cooler has everywhere else (shared rules in derive.ts).
        const prio = i.status === 'closed' ? null : viewCooler(cooler, state.issues, state.requests).priority;
        const work = workKey(workOf(cooler, i.status === 'closed' ? undefined : i, state.requests), i, req);
        const who = req ? doerOf(req) : i.status === 'closed' ? '' : needsDecision(i, state.requests) ? MANAGER : NOBODY;
        const age = issueAgeHours(i);
        const late = i.status !== 'closed' && issueTargetState(i, state.requests).tone !== 'neutral';
        return { i, cooler, req, prio, work, who, age, late };
      })
      .filter((r) => state.zone === 'All' || r.cooler.zone === state.zone)
      .filter(({ i, req }) => {
        const open = i.status !== 'closed';
        if (tab === 'open') return open;
        if (tab === 'overdue') return open && !!req && isRepairOverdue(req, i);
        if (tab === 'unassigned') return open && !req && !needsDecision(i, state.requests);
        if (tab === 'notime') return open && !!req && !req.scheduleConfirmed && req.stage === 'assigned';
        if (tab === 'verify') return req?.stage === 'awaiting_verification';
        if (tab === 'reps') return open && !!req && (req.actionType === 'inspection' || req.actionType === 'conversation');
        if (tab === 'closed') return !open;
        return true;
      });
  }, [state, tab]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = base.filter(({ i, cooler, req, prio, work, who, age, late }) => {
      if (s && !`${i.id} ${cooler.id} ${cooler.shop} ${cooler.area} ${req?.id ?? ''} ${req?.assignee ?? ''} ${req?.team ?? ''}`.toLowerCase().includes(s)) return false;
      if (f.priority && !(prio && priorityMatches(prio.level, f.priority))) return false;
      if (f.type && cooler.type !== f.type) return false;
      if (f.cat && i.category !== f.cat) return false;
      if (f.work && work !== f.work) return false;
      if (f.who && who !== f.who) return false;
      if (f.age && !ageMatches(age, late, f.age)) return false;
      if (f.area && cooler.area !== f.area) return false;
      return true;
    });
    type R = (typeof list)[number];
    const byDefault = (a: R, b: R) => {
        const oa = a.req && isRepairOverdue(a.req, a.i) ? 1 : 0;
        const ob = b.req && isRepairOverdue(b.req, b.i) ? 1 : 0;
        const ma = a.i.status !== 'closed' && lastAsk(a.i) ? 1 : 0;
        const mb = b.i.status !== 'closed' && lastAsk(b.i) ? 1 : 0;
        const pa = a.prio?.level ? PRIORITY_RANK[a.prio.level] : 9;
        const pb = b.prio?.level ? PRIORITY_RANK[b.prio.level] : 9;
        return mb - ma || pa - pb || ob - oa || (a.i.confirmation === 'confirmed' ? -1 : 0) - (b.i.confirmation === 'confirmed' ? -1 : 0) || issueAgeHours(b.i) - issueAgeHours(a.i);
    };
    if (sort.key === 'priority') return sort.dir === 'asc' ? [...list].sort(byDefault) : [...list].sort((a, b) => byDefault(b, a));
    const get: Record<string, (r: R) => string | number> = {
      id: (r) => r.i.id,
      shop: (r) => r.cooler.shop,
      cat: (r) => CATEGORY_LABEL[r.i.category],
      age: (r) => r.age,
      who: (r) => (r.who === NOBODY ? ' ' : r.who === MANAGER ? '~' : r.who || '~~') ,
      work: (r) => WORK_RANK[r.work],
    };
    return sortBy(list, get[sort.key] ?? get.age, sort.dir, byDefault);
  }, [base, q, f.priority, f.type, f.cat, f.work, f.who, f.age, f.area, sort.key, sort.dir]);

  const whoOptions = useMemo(() => {
    const names = [...new Set(base.map((r) => r.who).filter((w) => w && w !== NOBODY && w !== MANAGER))].sort();
    return [['', 'Anyone'], [NOBODY, 'Nobody yet'], [MANAGER, 'Waiting for manager'], ...names.map((n) => [n, n])] as [string, string][];
  }, [base]);
  const areaOptions = useMemo(() => [['', 'All areas'], ...[...new Set(base.map((r) => r.cooler.area))].sort().map((a) => [a, a])] as [string, string][], [base]);
  const whoLabel = (w: string) => (w === NOBODY ? 'Nobody yet' : w === MANAGER ? 'Waiting for manager' : w);

  const chips: Chip[] = [];
  if (CARD_TABS.includes(tab)) chips.push({ key: 'tab', label: `Showing: ${CARD_LABEL[tab]}`, clear: { tab: null } });
  if (q) chips.push({ key: 'q', label: `Search: “${q}”`, clear: { q: null } });
  if (f.priority) chips.push({ key: 'priority', label: `Priority: ${PRIORITY_FILTER[f.priority]}`, clear: { priority: null } });
  if (f.type) chips.push({ key: 'type', label: `${f.type} coolers`, clear: { type: null } });
  if (f.cat) chips.push({ key: 'cat', label: `Problem: ${CATEGORY_LABEL[f.cat as Issue['category']]}`, clear: { cat: null } });
  if (f.work) chips.push({ key: 'work', label: `Status: ${WORK_FILTER[f.work]}`, clear: { work: null } });
  if (f.who) chips.push({ key: 'who', label: `Assigned to: ${whoLabel(f.who)}`, clear: { who: null } });
  if (f.age) chips.push({ key: 'age', label: `Age: ${AGE_FILTER[f.age]}`, clear: { age: null } });
  if (f.area) chips.push({ key: 'area', label: `Area: ${f.area}`, clear: { area: null } });
  const clearAll = () => { setSearch(''); setQuery({ ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])), tab: CARD_TABS.includes(tab) ? null : (query.get('tab')), page: null }, false); };
  const removeChip = (c: Chip) => { if (c.key === 'q') setSearch(''); setQuery({ ...c.clear, page: null }); };
  const advancedCount = ADVANCED.filter((k) => f[k]).length;
  const filtersOn = chips.length > 0;

  const pg = usePaged(rows, query);

  // Desk "today" strip: the four things the service desk must chase, in plain words.
  const today = useMemo(() => {
    const inZone = state.issues.filter((i) => i.status !== 'closed' && (state.zone === 'All' || state.coolers.find((c) => c.id === i.coolerId)?.zone === state.zone));
    let late = 0, noTime = 0, check = 0, nobody = 0;
    for (const i of inZone) {
      const r = activeRequestsFor(i.id, state.requests)[0];
      if (!r) { if (!needsDecision(i, state.requests)) nobody++; continue; }
      if (isRepairOverdue(r, i)) late++;
      if (r.stage === 'awaiting_verification') check++;
      else if (!r.scheduleConfirmed && r.stage === 'assigned') noTime++;
    }
    return { late, noTime, check, nobody };
  }, [state]);

  return (
    <div className="page page--fill">
      <div className="page-head page-head--compact">
        <div>
          <h1>Problems</h1>
          <p className="page-head__sub">{state.role === 'desk' ? 'Every problem: shop complaints, sensor alerts and rep reports. Late ones are at the top.' : 'Every problem in your zone, late ones at the top. Service desk gives each one to a technician or rep.'}</p>
        </div>
      </div>
      {state.role === 'desk' && (
      <section className="desk-today" aria-label="What to chase today">
        <h2 className="desk-today__h">What to chase today</h2>
        <div className="desk-today__grid">
          {([
            ['overdue', 'red', today.late, today.late === 1 ? 'repair is late' : 'repairs are late', 'Follow up on repair'],
            ['unassigned', 'amber', today.nobody, 'not given to anyone', 'Assign or request inspection'],
            ['notime', 'amber', today.noTime, 'no visit time yet', 'Confirm visit time'],
            ['verify', 'green', today.check, 'fixed? check them', 'Verify cooling, then close'],
          ] as const).map(([k, tone, n, label, hint]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setQuery({ tab: tab === k ? null : k, page: null })} className={`dt dt--${tone} ${n ? '' : 'is-zero'} ${tab === k ? 'is-on' : ''}`}><b>{n}</b><span>{label}</span><small>{hint}</small></button>
          ))}
        </div>
      </section>
      )}
      <div className="filters filters--tabs">
        <div className="tabs" role="tablist" aria-label="Problem status">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k || (k === 'open' && CARD_TABS.includes(tab))} className={`tab ${tab === k || (k === 'open' && CARD_TABS.includes(tab)) ? 'is-on' : ''}`} onClick={() => setQuery({ page: null, tab: k === 'open' ? null : k })}>
              {l}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={16} aria-hidden />
          <span className="sr-only">Search problems</span>
          <input type="search" placeholder="Search problem, cooler or shop" value={search} onChange={(e) => { setSearch(e.target.value); set('q', e.target.value); }} />
        </label>
        <Select label="Priority" visibleLabel value={f.priority} onChange={(v) => set('priority', v)} options={Object.entries(PRIORITY_FILTER).filter(([k]) => k !== 'none')} />
        <Select label="Cooler type" visibleLabel value={f.type} onChange={(v) => set('type', v)} options={[['', 'Any'], ['Smart', 'Smart'], ['Basic', 'Basic']]} />
        <FiltersButton count={advancedCount} onReset={() => setQuery({ ...Object.fromEntries(ADVANCED.map((k) => [k, null])), page: null })}>
          <Select label="Problem type" visibleLabel value={f.cat} onChange={(v) => set('cat', v)} options={opts(CATEGORY_LABEL)} />
          <Select label="Workflow status" visibleLabel value={f.work} onChange={(v) => set('work', v)} options={opts(Object.fromEntries(Object.entries(WORK_FILTER).filter(([k]) => k !== 'none')))} />
          <Select label="Assigned to" visibleLabel value={f.who} onChange={(v) => set('who', v)} options={whoOptions} />
          <Select label="Age / overdue" visibleLabel value={f.age} onChange={(v) => set('age', v)} options={opts(AGE_FILTER)} />
          <Select label="Area" visibleLabel value={f.area} onChange={(v) => set('area', v)} options={areaOptions} />
        </FiltersButton>
      </div>
      <div className="table-card">
        <div className="table-toolbar">
          <span className="table-toolbar__count" aria-live="polite"><strong>{rows.length}</strong>{rows.length !== base.length && <span className="muted"> of {base.length}</span>} {base.length === 1 ? 'problem' : 'problems'}<span className="muted"> · {state.zone === 'All' ? 'all zones' : `${state.zone} zone`}</span></span>
          <FilterChips chips={chips} onRemove={removeChip} onClearAll={clearAll} />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Inbox size={20} />} title={filtersOn ? 'No problems match these filters' : 'Nothing here'} body={filtersOn ? 'Try removing a filter, or search by cooler ID, shop or area.' : 'Nothing matches this view in the selected zone.'} action={filtersOn ? <button className="btn" onClick={clearAll}>Clear all</button> : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="table table--clean table--issues">
              <thead>
                <tr>
                  <SortTh k="id" sort={sort} className="col-id">Problem</SortTh>
                  <SortTh k="priority" sort={sort} className="col-prio">Priority</SortTh>
                  <SortTh k="shop" sort={sort} className="col-shop">Cooler &amp; shop</SortTh>
                  <SortTh k="cat" sort={sort} className="col-sym">What is wrong</SortTh>
                  <SortTh k="age" sort={sort} className="col-age">Age</SortTh>
                  <SortTh k="who" sort={sort} className="col-work">Who is on it</SortTh>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map(({ i, cooler, req, prio }) => {
                  const age = issueAgeHours(i);
                  return (
                    <tr key={i.id} className={`row-link row--prio-${prio?.level ?? 'none'} ${query.get('problem') === i.id ? 'is-selected' : ''}`} onClick={() => (state.role === 'desk' ? setQuery({ problem: i.id }, false) : navigate(`issues/${i.id}`))}>
                      <td>
                        <a href={`#/issues/${i.id}`} className="cell-link mono" title={i.title} onClick={(e) => e.stopPropagation()}>{i.id}</a>
                        <div className="cell-sub" title={`Reported ${fmtDateTime(i.reportedAt)}`}>{i.source}</div>
                      </td>
                      <td data-label="Priority">
                        {prio ? <div className="prio-cell"><PriorityBadge level={prio.level} reason={prio.reason} />{prio.level && <small>{prio.reason}</small>}</div> : <span className="muted">Closed</span>}
                      </td>
                      <td>
                        <div className="cell-strong">{cooler.shop}</div>
                        <div className="cell-sub">{cooler.area} · <span className="mono">{cooler.id}</span></div>
                        <div className="cooler-type">{typeLabel(cooler)}</div>
                        {(() => { const a = lastAsk(i); return a && i.status !== 'closed' ? <div className="ask-chip">Manager: {a.kind === 'remind' ? 'hurry' : a.kind === 'replace' ? 'new cooler' : a.kind === 'move' ? 'move cooler' : 'keep cooler'}</div> : null; })()}
                      </td>
                      <td data-label="What is wrong">
                        <Conf i={i} withCategory={false} />
                        {(() => { const d = diagnosisOf(i); return d
                          ? <div className={`cell-sub diag-text diag-text--${d.status}`}><Stethoscope size={12} aria-hidden />{DIAGNOSIS_LABEL[d.status]}</div>
                          : i.category !== 'cooling_fault' ? <div className="cell-sub">{CATEGORY_LABEL[i.category]}</div> : null; })()}
                      </td>
                      <td data-label="Age">
                        {i.status === 'closed' ? <span className="muted">Closed in {fmtDuration(age)}</span> : (() => { const t = issueTargetState(i, state.requests); return <><span className={t.tone === 'critical' ? 'text-critical strong' : t.tone === 'warning' ? 'text-warning strong' : 'strong'}>{fmtDuration(age)}</span><div className={`cell-sub ${t.tone === 'critical' ? 'text-critical' : t.tone === 'warning' ? 'text-warning' : ''}`}>{t.label}</div></>; })()}
                      </td>
                      <td data-label="Who is on it">
                        {req ? (
                          <div className="strong" title={req.team}>{doerOf(req)}</div>
                        ) : i.status === 'closed' ? (
                          <Badge tone="success">Done</Badge>
                        ) : needsDecision(i, state.requests) ? (
                          <Badge tone="neutral">Waiting for manager</Badge>
                        ) : (
                          <Badge tone="warning">Nobody yet</Badge>
                        )}
                        <div><NextChip step={nextStep(i, cooler, state.requests, state.role)} shown={req ? doerOf(req) : undefined} /></div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pg} noun="Problems" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />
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
