import { useMemo, useState, useEffect } from 'react';
import { Inbox, List, Columns3, Plus } from 'lucide-react';
import { Search } from 'lucide-react';
import { Select, FiltersButton, FilterChips, SortTh, useSort, useColumns, ColumnsButton, type Chip } from '../components/TableFilters';
import { AGE_FILTER, ageMatches, WORK_FILTER, WORK_RANK, workKey, PRIORITY_FILTER, priorityMatches, sortBy } from '../data/filters';
import { workOf } from '../data/workflow';
import { boardStage } from '../data/board';
import { ProblemBoard } from '../components/ProblemBoard';
import { useStore } from '../state/store';
import { useRoute, setQuery } from '../state/router';
import { activeRequestsFor, lastAsk, needsDecision, issueAgeHours, isRepairOverdue, issueTargetState, symptomState, CATEGORY_LABEL, viewCooler, PRIORITY_RANK, problemCondition, resolvedThisWeek } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtAgo } from '../data/time';
import { RowActionHost, RowActions, problemPrimary } from '../components/RowActions';
import { EscalationTag } from '../components/StatusTags';
import { Badge, EmptyState, Pagination, usePaged, PriorityBadge } from '../components/ui';
import type { Issue, ServiceRequest } from '../data/types';

// The summary-line counts are the filters. Tabs only split open from done.
const TABS = [
  ['open', 'Open'],
  ['reps', 'Rep visits'],
  ['closed', 'Done'],
] as const;
const CARD_TABS = ['overdue', 'unassigned', 'notime', 'verify'];
const CARD_LABEL: Record<string, string> = { overdue: 'Overdue', unassigned: 'Unassigned', notime: 'Awaiting visit', verify: 'Fixed? Check them' };

const doerOf = (r: ServiceRequest) => (r.actionType === 'technician' ? r.team.replace(/\s*\(.*\)$/, '') : r.assignee);
const NOBODY = '_nobody', MANAGER = '_manager';
/** Every filter this table reads from the URL. Clear all removes exactly these (the tab stays). */
const FILTER_KEYS = ['q', 'priority', 'type', 'cat', 'work', 'who', 'age', 'area', 'resolved'] as const;
const ADVANCED = ['cat', 'work', 'who', 'age', 'area'] as const;
const SORT_FIRST = { id: 'asc', priority: 'asc', shop: 'asc', cond: 'asc', age: 'desc', work: 'asc' } as const;
/** The six columns. Problem always shows; the rest can be hidden from "Columns". */
const COLS = ['problem', 'shop', 'cond', 'prio', 'work', 'age'] as const;
type Col = (typeof COLS)[number];
const COL_LABEL: Record<Col, string> = { problem: 'Problem', shop: 'Cooler & Shop', cond: 'Condition', prio: 'Priority', work: 'Owner / Status', age: 'Age' };

/**
 * What the cooler is doing, for this problem, in two or three words, with how fresh that is.
 * Kept apart from priority. No power is never called misuse; misuse is only ever "suspected".
 */
const opts = (r: Record<string, string>, any = 'Any'): [string, string][] => [['', any], ...Object.entries(r)];

export function Issues() {
  const { state } = useStore();
  const { query } = useRoute();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, query.get(k) ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  const q = f.q;
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  const tab = query.get('tab') ?? 'open';
  // List is the default; the board is a desk view of the same rows and filters.
  const board = state.role === 'desk' && query.get('view') === 'board';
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
        const w = workOf(cooler, i, state.requests);
        const stage = boardStage(i, w, req);
        const who = req ? doerOf(req) : i.status === 'closed' ? '' : needsDecision(i, state.requests) ? MANAGER : NOBODY;
        const age = issueAgeHours(i);
        const late = i.status !== 'closed' && issueTargetState(i, state.requests).tone !== 'neutral';
        const cond = problemCondition(i, cooler);
        const owner = req ? doerOf(req) : i.status === 'closed' ? 'Closed' : needsDecision(i, state.requests) ? 'Zonal manager' : 'Service desk';
        return { i, cooler, req, prio, work, who, age, late, cond, w, stage, owner };
      })
      .filter((r) => state.zone === 'All' || r.cooler.zone === state.zone)
      .filter(({ i, req }) => {
        const open = i.status !== 'closed';
        if (tab === 'open') return open || board; // the board's Resolved column
        if (tab === 'overdue') return open && !!req && isRepairOverdue(req, i);
        if (tab === 'unassigned') return open && !req && !needsDecision(i, state.requests);
        if (tab === 'notime') return open && !!req && !req.scheduleConfirmed && req.stage === 'assigned';
        if (tab === 'verify') return req?.stage === 'awaiting_verification';
        // Rep visits, and problems a rep visit just routed (ready for repair, further inspection…) until the next job starts.
        if (tab === 'reps') return open && (req ? req.actionType === 'inspection' || req.actionType === 'conversation' : !!i.findings);
        if (tab === 'closed') return !open;
        return true;
      });
  }, [state, tab, board]);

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
      if (f.resolved === 'week' && !resolvedThisWeek(i)) return false;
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
      cond: (r) => r.cond.rank,
      age: (r) => r.age,
      work: (r) => WORK_RANK[r.work] * 1000 + (r.who === NOBODY ? 0 : r.who === MANAGER ? 1 : 2),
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
  if (f.resolved === 'week') chips.push({ key: 'resolved', label: 'Resolved this week', clear: { resolved: null } });
  const clearAll = () => { setSearch(''); setQuery({ ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])), tab: CARD_TABS.includes(tab) ? null : (query.get('tab')), page: null }, false); };
  const removeChip = (c: Chip) => { if (c.key === 'q') setSearch(''); setQuery({ ...c.clear, page: null }); };
  const advancedCount = ADVANCED.filter((k) => f[k]).length;
  const filtersOn = chips.length > 0;

  const pg = usePaged(rows, query);
  // Owner / Status is off by default (the drawer has both); Columns can turn it back on.
  const cols = useColumns<Col>('thanda.problems.hiddenCols.v2', COLS, ['work']);

  // Desk summary line: the open count and the three things the desk chases. Each count is a filter.
  const today = useMemo(() => {
    const inZone = state.issues.filter((i) => i.status !== 'closed' && (state.zone === 'All' || state.coolers.find((c) => c.id === i.coolerId)?.zone === state.zone));
    let late = 0, noTime = 0, nobody = 0;
    for (const i of inZone) {
      const r = activeRequestsFor(i.id, state.requests)[0];
      if (!r) { if (!needsDecision(i, state.requests)) nobody++; continue; }
      if (isRepairOverdue(r, i)) late++;
      if (r.stage === 'assigned' && !r.scheduleConfirmed) noTime++;
    }
    return { open: inZone.length, late, noTime, nobody };
  }, [state]);
  const summary = [
    [null, today.open, today.open === 1 ? 'open problem' : 'open problems', ''],
    ['overdue', today.late, 'overdue', 'red'],
    ['unassigned', today.nobody, 'unassigned', 'amber'],
    ['notime', today.noTime, 'awaiting visit', 'amber'],
  ] as const;

  return (
    <div className="page page--fill">
      <div className="page-head page-head--compact">
        <div>
          <h1>Problems</h1>
          {state.role === 'desk' ? (
            <p className="psum" aria-label="Open problems summary">
              {summary.map(([k, n, label, tone], idx) => {
                const on = k ? tab === k : tab === 'open';
                return (
                  <span key={label} className="psum__item">
                    {idx > 0 && <span className="psum__dot" aria-hidden>·</span>}
                    <button type="button" aria-pressed={on} title={k ? `Show only ${label}` : 'Show all open problems'}
                      className={`psum__btn ${tone ? `psum__btn--${tone}` : ''} ${n ? '' : 'is-zero'} ${on ? 'is-on' : ''}`}
                      onClick={() => setQuery({ tab: k && tab !== k ? k : null, page: null })}>
                      <b>{n}</b> {label}
                    </button>
                  </span>
                );
              })}
            </p>
          ) : (
            <p className="page-head__sub">Every problem in your zone, late ones at the top. Service desk gives each one to a technician or rep.</p>
          )}
        </div>
        {state.role === 'desk' && (
          <div className="page-head__actions">
            <button type="button" className="btn btn--primary" onClick={() => setQuery({ log: '1' }, false)} data-log-complaint><Plus size={15} aria-hidden /> Log complaint</button>
          </div>
        )}
      </div>
      <div className="filters filters--tabs">
        {state.role === 'desk' && (
          <div className="seg" role="group" aria-label="View">
            <button type="button" className={`seg__btn ${board ? '' : 'is-on'}`} aria-pressed={!board} onClick={() => setQuery({ view: null }, false)}><List size={14} aria-hidden /> List</button>
            <button type="button" className={`seg__btn ${board ? 'is-on' : ''}`} aria-pressed={board} onClick={() => setQuery({ view: 'board', page: null, ...(tab === 'reps' || tab === 'closed' ? { tab: null } : {}) }, false)}><Columns3 size={14} aria-hidden /> Board</button>
          </div>
        )}
        {!board && <div className="tabs" role="tablist" aria-label="Problem status">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k || (k === 'open' && CARD_TABS.includes(tab))} className={`tab ${tab === k || (k === 'open' && CARD_TABS.includes(tab)) ? 'is-on' : ''}`} onClick={() => setQuery({ page: null, tab: k === 'open' ? null : k })}>
              {l}
            </button>
          ))}
        </div>}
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
      <div className={`table-card ${board ? 'table-card--board' : ''}`}>
        <div className="table-toolbar">
          {!board && <ColumnsButton cols={cols} labels={COL_LABEL} locked={['problem']} />}
          <span className="table-toolbar__count" aria-live="polite"><strong>{rows.length}</strong>{rows.length !== base.length && <span className="muted"> of {base.length}</span>} {base.length === 1 ? 'problem' : 'problems'}<span className="muted"> · {state.zone === 'All' ? 'all zones' : `${state.zone} zone`}</span></span>
          <FilterChips chips={chips} onRemove={removeChip} onClearAll={clearAll} />
        </div>
        {board && rows.length > 0 ? (
          <ProblemBoard rows={rows} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Inbox size={20} />} title={filtersOn ? 'No problems match these filters' : 'Nothing here'} body={filtersOn ? 'Try removing a filter, or search by cooler ID, shop or area.' : 'Nothing matches this view in the selected zone.'} action={filtersOn ? <button className="btn" onClick={clearAll}>Clear all</button> : undefined} />
        ) : (
          <RowActionHost>
          <div className="table-wrap">
            <table className={`table table--clean table--issues table--issues-v2 cols-${cols.shown.length}`}>
              <thead>
                <tr>
                  <SortTh k="id" sort={sort} className="col-id">Problem</SortTh>
                  {cols.has('shop') && <SortTh k="shop" sort={sort} className="col-shop">Cooler &amp; Shop</SortTh>}
                  {cols.has('cond') && <SortTh k="cond" sort={sort} className="col-cond">Condition</SortTh>}
                  {cols.has('prio') && <SortTh k="priority" sort={sort} className="col-prio">Priority</SortTh>}
                  {cols.has('work') && <SortTh k="work" sort={sort} className="col-work">Owner / Status</SortTh>}
                  {cols.has('age') && <SortTh k="age" sort={sort} className="col-age">Age</SortTh>}
                  <th scope="col" className="col-act">Action</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map(({ i, cooler, req, prio, work, cond }) => {
                  const age = issueAgeHours(i);
                  const act = problemPrimary(i, cooler, state.requests, state.issues, state.role);
                  const ask = i.status !== 'closed' ? lastAsk(i) : undefined;
                  const owner = req ? doerOf(req) : i.status === 'closed' ? '—' : needsDecision(i, state.requests) ? 'Zonal manager' : 'Service desk';
                  const workTone = work === 'overdue' ? 'critical' : work === 'unassigned' || work === 'no_time' || work === 'findings' || work === 'power' ? 'warning' : work === 'verify' || work === 'ready_repair' ? 'success' : 'neutral';
                  return (
                    <tr key={i.id} className={`row-link row--prio-${prio?.level ?? 'none'} ${query.get('problem') === i.id ? 'is-selected' : ''}`} onClick={() => setQuery({ problem: i.id }, false)}>
                      <td>
                        <a href={`#/issues/${i.id}`} className="cell-link mono" title={`${i.title} · reported ${fmtDateTime(i.reportedAt)} (${i.source})`} onClick={(e) => e.stopPropagation()}>{i.id}</a>
                        <div className="cell-sub">{i.source === 'Helpline complaint' ? 'Shop complaint' : i.source}</div>
                      </td>
                      {cols.has('shop') && (
                        <td data-label="Cooler & Shop">
                          <div className="cell-strong" title={`${cooler.shop} · ${cooler.area}`}>{cooler.shop}</div>
                          <div className="cell-sub"><span className="mono">{cooler.id}</span> · {cooler.type} · {cooler.area}</div>
                        </td>
                      )}
                      {cols.has('cond') && (
                        <td data-label="Condition">
                          <div className={`cond-text cond-text--${cond.tone}`}>{cond.text}</div>
                          <div className="cell-sub">{cond.sub}</div>
                          {!cols.has('work') && i.status !== 'closed' && <EscalationTag req={req} />}
                        </td>
                      )}
                      {cols.has('prio') && (
                        <td data-label="Priority">
                          {prio ? <PriorityBadge level={prio.level} reason={prio.reason} /> : <span className="muted">Closed</span>}
                        </td>
                      )}
                      {cols.has('work') && (
                        <td data-label="Owner / Status">
                          <div className="cell-strong owner-line" title={req?.team}>{owner}{ask && <span className="ask-chip" title={`${ask.by} · ${fmtAgo(ask.at)}`}>Manager: {ask.kind === 'remind' ? 'hurry' : ask.kind === 'replace' ? 'new cooler' : ask.kind === 'move' ? 'move cooler' : 'keep cooler'}</span>}</div>
                          <div className={`cell-sub wtext wtext--${workTone}`}>{WORK_FILTER[work]}</div>
                          {i.status !== 'closed' && <EscalationTag req={req} />}
                        </td>
                      )}
                      {cols.has('age') && (
                        <td data-label="Age">
                          {i.status === 'closed' ? <span className="muted">Closed in {fmtDuration(age)}</span> : (() => { const t = issueTargetState(i, state.requests); return <><span className={t.tone === 'critical' ? 'text-critical strong' : t.tone === 'warning' ? 'text-warning strong' : 'strong'}>{fmtDuration(age)}</span><div className={`cell-sub ${t.tone === 'critical' ? 'text-critical' : t.tone === 'warning' ? 'text-warning' : ''}`}>{t.label}</div></>; })()}
                        </td>
                      )}
                      <td data-label="Action" className="act-cell">
                        <RowActions a={act} coolerId={cooler.id} issueId={i.id} name={`${i.id}, ${cooler.shop}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </RowActionHost>
        )}
        {!board && rows.length > 0 && <Pagination {...pg} always noun="Problems" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />}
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
