import { useMemo, useState, useEffect, useRef, createContext, useContext } from 'react';
import { Search, SearchX, Info, List, Map as MapIcon } from 'lucide-react';
import { CoolerMap } from '../components/CoolerMap';
import { useStore } from '../state/store';
import { useViews } from '../state/selectors';
import { useRoute, setQuery } from '../state/router';
import { AREAS, ZONES } from '../data/seed';
import { byPriority, typeLabel, PRIORITY_RANK, type CoolerView } from '../data/derive';
import { fmtDuration, fmtAgo } from '../data/time';
import { useWorkActions } from '../components/WorkActions';
import { RepairModal } from '../components/RepairModal';
import type { Issue, ServiceRequest } from '../data/types';
import { issueAgeHours, lastAsk, recentlyClosed } from '../data/derive';
import { NextChip } from '../components/NextChip';
import { workOf, stepFor } from '../data/workflow';
import { CoolerGlyph, coolerSignal } from '../components/CoolerGlyph';
import { ConditionBadge, EmptyState, Callout, Pagination, usePaged, PriorityBadge } from '../components/ui';
import { UNASSIGNED_LATE_HOURS } from '../data/derive';
import { Select, FiltersButton, FilterChips, SortTh, useSort, type Chip, type SortState } from '../components/TableFilters';
import { COND_FILTER, COND_RANK, condKey, EVIDENCE_FILTER, evidenceKey, CHECKED_FILTER, checkedMatches, checkedHours, WORK_FILTER, WORK_RANK, workKey, PRIORITY_FILTER, priorityMatches, sortBy } from '../data/filters';
import type { ZoneFilter } from '../data/types';

const opts = (r: Record<string, string>, any = 'Any'): [string, string][] => [['', any], ...Object.entries(r)];
/** Every filter this table reads from the URL. Clear all removes exactly these. */
const FILTER_KEYS = ['q', 'priority', 'type', 'cond', 'ev', 'area', 'checked', 'work'] as const;
const SORT_FIRST = { id: 'asc', shop: 'asc', priority: 'asc', cond: 'asc', checked: 'desc', work: 'asc' } as const;

export function Coolers() {
  const { state, dispatch } = useStore();
  const views = useViews();
  const { query } = useRoute();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, query.get(k) ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  const manager = state.role === 'manager';
  const sort = useSort('priority', SORT_FIRST);
  const isMap = query.get('view') === 'map';
  const openId = query.get('cooler');
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [search, setSearch] = useState(f.q);
  useEffect(() => setSearch(f.q), [f.q]);
  // Any filter change goes back to page 1; drawers only touch ?cooler, so filters stay put.
  const set = (k: string, v: string) => setQuery({ [k]: v || null, page: null });

  useEffect(() => {
    // Keep the area filter valid when the zone changes.
    if (f.area && !views.some((v) => v.cooler.area === f.area)) setQuery({ area: null });
  }, [state.zone, f.area, views]);

  // The work status is read once per row, from the same workflow the drawer uses.
  const rows = useMemo(() => views.map((v) => ({ v, work: workKey(workOf(v.cooler, v.issue, state.requests), v.issue, v.request) })), [views, state.requests]);

  const filtered = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    const list = rows.filter(({ v, work }) => {
      const c = v.cooler;
      if (s && !`${c.id} ${c.shop} ${c.area} ${c.city} ${c.owner} ${c.rep}`.toLowerCase().includes(s)) return false;
      if (!priorityMatches(v.priority.level, f.priority)) return false;
      if (f.type && c.type !== f.type) return false;
      if (f.cond && condKey(c) !== f.cond) return false;
      if (f.ev && evidenceKey(c) !== f.ev) return false;
      if (f.area && c.area !== f.area) return false;
      if (f.checked && !checkedMatches(c, f.checked)) return false;
      if (f.work && work !== f.work) return false;
      return true;
    });
    const fallback = (a: (typeof list)[number], b: (typeof list)[number]) => byPriority(a.v, b.v);
    const get: Record<string, (r: (typeof list)[number]) => string | number> = {
      id: (r) => r.v.cooler.id,
      shop: (r) => r.v.cooler.shop,
      priority: (r) => (r.v.priority.level ? PRIORITY_RANK[r.v.priority.level] : 9),
      cond: (r) => COND_RANK[condKey(r.v.cooler)],
      checked: (r) => checkedHours(r.v.cooler),
      work: (r) => WORK_RANK[r.work],
    };
    return sortBy(list, get[sort.key] ?? get.priority, sort.dir, fallback).map((r) => r.v);
  }, [rows, f.q, f.priority, f.type, f.cond, f.ev, f.area, f.checked, f.work, sort.key, sort.dir]);

  const pg = usePaged(filtered, query);
  const areas = (state.zone === 'All' ? ZONES : [state.zone]).flatMap((z) => AREAS[z]);
  const advanced = ['cond', 'ev', 'area', 'checked', 'work'] as const;
  const advancedCount = advanced.filter((k) => f[k]).length;

  const chips: Chip[] = [];
  if (f.q) chips.push({ key: 'q', label: `Search: “${f.q}”`, clear: { q: null } });
  if (f.priority) chips.push({ key: 'priority', label: `Priority: ${PRIORITY_FILTER[f.priority]}`, clear: { priority: null } });
  if (f.type) chips.push({ key: 'type', label: `${f.type} coolers`, clear: { type: null } });
  if (f.cond) chips.push({ key: 'cond', label: `Condition: ${COND_FILTER[f.cond]}`, clear: { cond: null } });
  if (f.ev) chips.push({ key: 'ev', label: `Evidence: ${EVIDENCE_FILTER[f.ev]}`, clear: { ev: null } });
  if (f.area) chips.push({ key: 'area', label: `Area: ${f.area}`, clear: { area: null } });
  if (f.checked) chips.push({ key: 'checked', label: `Last checked: ${CHECKED_FILTER[f.checked].toLowerCase()}`, clear: { checked: null } });
  if (f.work) chips.push({ key: 'work', label: `Work: ${WORK_FILTER[f.work]}`, clear: { work: null } });

  const clearAll = () => { setSearch(''); setQuery({ ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])), page: null }, false); };
  const removeChip = (c: Chip) => { if (c.key === 'q') setSearch(''); setQuery({ ...c.clear, page: null }); };
  const scope = state.zone === 'All' ? 'all zones' : `${state.zone} zone`;
  const total = views.length;

  return (
    <div className="page page--fill">
      <div className="page-head page-head--compact">
        <div>
          <h1>{manager ? 'My coolers' : 'Coolers'}</h1>
          <p className="page-head__sub">{manager ? 'Every cooler in your zone. Coolers with a problem are at the top.' : 'Find any cooler. Open it to see the shop, or log a shop complaint.'}</p>
        </div>
        <div className="view-toggle" role="radiogroup" aria-label="Show coolers as">
          <button role="radio" aria-checked={!isMap} className={!isMap ? 'is-on' : ''} onClick={() => setQuery({ view: null })}><List size={15} aria-hidden /> List</button>
          <button role="radio" aria-checked={isMap} className={isMap ? 'is-on' : ''} onClick={() => setQuery({ view: 'map', page: null })}><MapIcon size={15} aria-hidden /> Map</button>
        </div>
      </div>

      <div className="filters" role="search">
        <label className="search">
          <Search size={16} aria-hidden />
          <span className="sr-only">Search coolers</span>
          <input type="search" placeholder="Search cooler ID, shop or area" value={search} onChange={(e) => { setSearch(e.target.value); set('q', e.target.value); }} />
        </label>
        <Select label="Priority" visibleLabel value={f.priority} onChange={(v) => set('priority', v)} options={Object.entries(PRIORITY_FILTER)} />
        <Select label="Cooler type" visibleLabel value={f.type} onChange={(v) => set('type', v)} options={[['', 'Any'], ['Smart', 'Smart'], ['Basic', 'Basic']]} />
        <FiltersButton count={advancedCount} onReset={() => setQuery({ ...Object.fromEntries(advanced.map((k) => [k, null])), page: null })}>
          <Select label="Condition" visibleLabel value={f.cond} onChange={(v) => set('cond', v)} options={opts(COND_FILTER)} />
          <Select label="Evidence freshness" visibleLabel value={f.ev} onChange={(v) => set('ev', v)} options={opts(EVIDENCE_FILTER)} />
          <Select label="Area" visibleLabel value={f.area} onChange={(v) => set('area', v)} options={[['', 'All areas'], ...areas.map((a) => [a.area, a.area] as [string, string])]} />
          <Select label="Last checked" visibleLabel value={f.checked} onChange={(v) => set('checked', v)} options={opts(CHECKED_FILTER, 'Any time')} />
          <Select label="Work status" visibleLabel value={f.work} onChange={(v) => set('work', v)} options={opts(WORK_FILTER)} />
          <Select label="Zone" visibleLabel value={state.zone} onChange={(v) => { dispatch({ type: 'SET_ZONE', zone: v as ZoneFilter }); setQuery({ page: null }); }} options={[['All', 'All zones'], ...ZONES.map((z) => [z, `${z} zone`] as [string, string])]} />
        </FiltersButton>
      </div>

      {f.type === 'Basic' && filtered.length > 0 && (
        <Callout tone="neutral" icon={<Info size={16} />} title="These coolers have no sensor">
          We <strong>can't see</strong> them right now. You see what the rep found on the last visit. Ask the rep to visit to check again.
        </Callout>
      )}

      {isMap ? (
        <div className="mapview">
          <div className="mapview__list">
            <div className="mapview__head" aria-live="polite">
              <strong>{filtered.length}</strong> {filtered.length === 1 ? 'cooler' : 'coolers'}
              <span className="muted"> · {f.area || scope}</span>
              {chips.length > 0 && <button className="link-btn" onClick={clearAll}>Clear all</button>}
            </div>
            <p className="mapview__note">
              Bubble numbers count coolers matching the current filters. Badges:{' '}
              <span className="mapview__key"><i className="mbub__b mbub__b--red" aria-hidden /> high priority</span>{' '}
              <span className="mapview__key"><i className="mbub__b mbub__b--amber" aria-hidden /> medium priority</span>
            </p>
            {filtered.length === 0 ? (
              <EmptyState icon={<SearchX size={20} />} title="No coolers match these filters" body="Try removing a filter or switching zone." action={<button className="btn" onClick={clearAll}>Clear all</button>} />
            ) : (
              <ul className="mapview__items">
                {filtered.map((v) => <MapItem key={v.cooler.id} v={v} active={v.cooler.id === openId} onHover={setHoverId} />)}
              </ul>
            )}
          </div>
          <div className="mapview__map">
            <CoolerMap views={filtered} activeId={openId} hoverId={hoverId} onOpen={(id) => setQuery({ cooler: id }, false)} onArea={(a) => set('area', a)} />
            <div className="map-legend" aria-label="Map legend">
              <span><i className="mpin mpin--critical mpin--smart" />High priority</span>
              <span><i className="mpin mpin--warning mpin--smart" />Medium priority</span>
              <span><i className="mpin mpin--low mpin--smart" />Low priority</span>
              <span><i className="mpin mpin--ok mpin--smart" />No action needed</span>
              <span className="map-legend__note">Filled = has sensor · empty = no sensor · places are approximate</span>
            </div>
          </div>
        </div>
      ) : (
      <div className="table-card">
        <div className="table-toolbar">
          <span className="table-toolbar__count" aria-live="polite">
            <strong>{filtered.length}</strong>{filtered.length !== total && <span className="muted"> of {total}</span>} {total === 1 ? 'cooler' : 'coolers'}
            <span className="muted"> · {scope}</span>
          </span>
          <FilterChips chips={chips} onRemove={removeChip} onClearAll={clearAll} />
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<SearchX size={20} />}
            title="No coolers match these filters"
            body={`Nothing in the ${state.zone === 'All' ? 'selected zones' : `${state.zone} zone`} matches. Try removing a filter or switching zone.`}
            action={<button className="btn" onClick={clearAll}>Clear all</button>}
          />
        ) : (
          <CoolerTable rows={pg.rows} sort={sort} />
        )}
        <Pagination {...pg} noun="Coolers" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />
      </div>
      )}
    </div>
  );
}

/** The cooler table. Coolers and the Overview priority queue share it, so rows look and behave the same. */
export function CoolerTable({ rows, label, sort }: { rows: CoolerView[]; label?: string; sort?: SortState }) {
  const manager = useStore().state.role === 'manager';
  const [inline, setInline] = useState<InlinePick | null>(null);
  return (
    <div className="table-wrap">
      <InlineCtx.Provider value={setInline}>
        <table className="table table--queue table--clean table--coolers" aria-label={label}>
          <thead>
            <tr>
              <SortTh k="id" sort={sort} className="col-id">Cooler</SortTh>
              <SortTh k="shop" sort={sort} className="col-shop">Shop</SortTh>
              <SortTh k="priority" sort={sort} className="col-prio">Priority</SortTh>
              <SortTh k="cond" sort={sort} className="col-cond">Is it cooling?</SortTh>
              <SortTh k="checked" sort={sort} className="col-ev">Last checked</SortTh>
              <SortTh k="work" sort={sort} className="col-issue">{manager ? 'Action' : 'Who is on it'}</SortTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => <Row key={v.cooler.id} v={v} />)}
          </tbody>
        </table>
      </InlineCtx.Provider>
      {inline && <InlineRunner key={`${inline.kind}-${inline.coolerId}`} p={inline} onDone={() => setInline(null)} />}
    </div>
  );
}

/* ---------- Manager inline actions: one button under "Who is on it", straight to a centred dialog ---------- */

type InlineKind = 'escalate' | 'inspect' | 'repair' | 'resolution' | 'review';
interface InlinePick { kind: InlineKind; coolerId: string; issueId?: string }
const InlineCtx = createContext<(p: InlinePick) => void>(() => {});

/**
 * The one thing a zonal manager can do from the row. Managers request or escalate; the service desk
 * assigns. Once a request or escalation is in, the row says so instead of offering it again.
 */
export function inlineFor(v: CoolerView, requests: ServiceRequest[], issues: Issue[]):
  | { kind: InlineKind; label: string; issueId?: string }
  | { done: string; tone: 'critical' | 'muted' }
  | null {
  const c = v.cooler;
  const issue = v.issue;
  if (!issue) {
    const closed = recentlyClosed(c.id, issues);
    if (closed) return { kind: 'resolution', label: 'View resolution', issueId: closed.id };
    const w = workOf(c, undefined, requests);
    return w.stage === 'healthy' ? null : { kind: 'inspect', label: 'Request inspection' };
  }
  const w = workOf(c, issue, requests);
  if (w.owner === 'manager') return { kind: 'review', label: 'Review', issueId: issue.id };
  if (w.stage === 'decided') return null;
  const req = w.req;
  if (req) {
    if (v.overdue) {
      const esc = req.escalations[req.escalations.length - 1];
      return esc ? { done: `Escalated · ${fmtAgo(esc.at)}`, tone: 'critical' } : { kind: 'escalate', label: 'Escalate', issueId: issue.id };
    }
    return { kind: 'repair', label: req.actionType === 'technician' ? 'View repair' : 'View visit', issueId: issue.id };
  }
  if (issue.source === 'Manager request') return { done: `Inspection requested · ${fmtAgo(issue.reportedAt)}`, tone: 'muted' };
  const asked = lastAsk(issue, ['remind']);
  if (asked) return { done: `Inspection requested · ${fmtAgo(asked.at)}`, tone: 'muted' };
  return { kind: 'inspect', label: 'Request inspection', issueId: issue.id };
}

function InlineAction({ v }: { v: CoolerView }) {
  const { state } = useStore();
  const pick = useContext(InlineCtx);
  const a = inlineFor(v, state.requests, state.issues);
  if (!a) return <span className="muted">—</span>;
  if ('done' in a) return <span className={`inline-act__done text-${a.tone}`}>{a.done}</span>;
  return (
    <button
      type="button"
      className={`inline-act inline-act--${a.kind}`}
      onClick={(e) => { e.stopPropagation(); pick({ kind: a.kind, coolerId: v.cooler.id, issueId: a.issueId }); }}
      aria-label={`${a.label}, ${v.cooler.id} ${v.cooler.shop}`}
      aria-haspopup="dialog"
    >{a.label}</button>
  );
}

/** Opens the chosen dialog without the drawer, and goes away when it closes. */
function InlineRunner({ p, onDone }: { p: InlinePick; onDone: () => void }) {
  if (p.kind === 'repair' || p.kind === 'resolution') {
    return p.issueId ? <RepairModal kind={p.kind} coolerId={p.coolerId} issueId={p.issueId} onClose={onDone} /> : null;
  }
  return <ActionRunner p={p} onDone={onDone} />;
}

function ActionRunner({ p, onDone }: { p: InlinePick; onDone: () => void }) {
  const wa = useWorkActions(p.coolerId, p.issueId);
  const started = useRef(false);
  const seen = useRef(false);
  useEffect(() => {
    if (!wa || started.current) return;
    started.current = true;
    if (p.kind === 'escalate') wa.open.escalate();
    else if (p.kind === 'review') wa.open.business();
    else wa.open.askInspection();
    const t = setTimeout(() => { if (!seen.current) onDone(); }, 150);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!wa) { onDone(); return; }
    if (wa.busy) { seen.current = true; return; }
    if (seen.current) onDone();
  });
  return wa?.node ?? null;
}

function MapItem({ v, active, onHover }: { v: CoolerView; active: boolean; onHover: (id: string | null) => void }) {
  const c = v.cooler;
  const sig = coolerSignal(c);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (active) ref.current?.scrollIntoView({ block: 'nearest' }); }, [active]);
  return (
    <li>
      <button
        ref={ref}
        className={`mapitem mapitem--${v.priority.level ?? 'none'} ${active ? 'is-active' : ''}`}
        onClick={() => setQuery({ cooler: c.id }, false)}
        onMouseEnter={() => onHover(c.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(c.id)}
        onBlur={() => onHover(null)}
      >
        <CoolerGlyph kind={sig.kind} state={sig.state} size={24} title={sig.detail} />
        <span className="mapitem__body">
          <span className="mapitem__top"><b>{c.shop}</b><span className="mono muted">{c.id}</span></span>
          <span className="mapitem__sub">{c.area}, {c.city}</span>
          <span className="mapitem__meta">
            <ConditionBadge c={c} />
            {v.priority.level && <PriorityBadge level={v.priority.level} reason={v.priority.reason} />}
          </span>
        </span>
      </button>
    </li>
  );
}

function Row({ v }: { v: CoolerView }) {
  const { state: { role } } = useStore();
  const { query } = useRoute();
  const manager = role === 'manager';
  const c = v.cooler;
  // Only the query changes: filters, page and scroll stay as they are.
  const open = () => setQuery({ cooler: c.id, panel: null }, false);
  const openRepair = (e: React.MouseEvent) => { e.stopPropagation(); setQuery({ cooler: c.id, panel: 'repair' }, false); };
  const sig = coolerSignal(c);
  const selected = query.get('cooler') === c.id;
  return (
    <tr className={`row-link row--prio-${v.priority.level ?? 'none'} ${selected ? 'is-selected' : ''}`} onClick={open} aria-selected={selected}>
      <td>
        <div className="cid">
          <CoolerGlyph kind={sig.kind} state={sig.state} size={26} title={sig.detail} />
          <div>
            <button className="cell-link mono" onClick={(e) => { e.stopPropagation(); open(); }} aria-label={`Open ${c.id}, ${c.shop}`}>{c.id}</button>
            <div className="cooler-type">{typeLabel(c)}</div>
          </div>
        </div>
      </td>
      <td>
        <div className="cell-strong">{c.shop}</div>
        <div className="cell-sub">{c.area}, {c.city}</div>
      </td>
      <td data-label="Priority">
        <div className="prio-cell"><PriorityBadge level={v.priority.level} reason={v.priority.reason} />{v.priority.level && <small>{v.priority.reason}</small>}</div>
      </td>
      <td data-label="Is it cooling?">
        <ConditionBadge c={c} />
      </td>
      <td data-label="Last checked">
        <span className={v.freshness.stale ? 'stale' : ''}>{v.freshness.text}</span>
      </td>
      <td data-label={manager ? 'Action' : 'Who is on it'} className="next-cell">
        {manager ? (
          <InlineAction v={v} />
        ) : v.issue ? (
          <button className="cell-repair" onClick={openRepair} aria-label={`Repair details, ${c.shop}`}><WhoCell v={v} desk /></button>
        ) : <WhoCell v={v} desk />}
      </td>
    </tr>
  );
}

/** Who is dealing with this cooler, and one small line for the next step and whose it is. Read from the shared workflow. */
function WhoCell({ v, desk = false }: { v: CoolerView; desk?: boolean }) {
  const { state } = useStore();
  const c = v.cooler;
  const w = workOf(c, v.issue, state.requests);
  const step = stepFor(w, v.issue, state.role);
  if (w.stage === 'healthy') return <span className="muted">{c.type === 'Basic' ? 'Checked recently' : 'All fine'}</span>;
  if (w.owner === 'manager') return (<><span className="strong">Waiting for manager</span><span><NextChip step={step} /></span></>);
  if (w.req && w.stage !== 'decided') {
    const who = w.req.actionType === 'technician' ? w.req.team.replace(/\s*\(.*\)$/, '') : w.req.assignee;
    return (<><span className="strong">{who}</span>{v.overdue && !desk && <span className="cell-sub text-critical strong">Repair late</span>}<span><NextChip step={step} shown={who} /></span></>);
  }
  if (w.stage === 'decided') return (<><span className="strong">Service desk</span><span><NextChip step={step} shown="Desk" /></span></>);
  if (!v.issue) return (<><span className="text-warning strong">Nobody yet</span><span><NextChip step={step} /></span></>);
  // Assigning is the service desk's job. The manager only sees if it waited too long.
  const waited = issueAgeHours(v.issue);
  return (<><span className="text-warning strong">Nobody yet{waited >= UNASSIGNED_LATE_HOURS && <span className="text-critical"> · {fmtDuration(waited)}</span>}</span><span><NextChip step={step} /></span></>);
}
