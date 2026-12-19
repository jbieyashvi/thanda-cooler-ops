import { useMemo, useState, useEffect, useRef } from 'react';
import { Search, X, SearchX, Info, SlidersHorizontal, List, Map as MapIcon } from 'lucide-react';
import { CoolerMap } from '../components/CoolerMap';
import { useStore } from '../state/store';
import { useViews } from '../state/selectors';
import { useRoute, setQuery } from '../state/router';
import { AREAS, ZONES } from '../data/seed';
import { CONDITION_LABEL, byPriority, type CoolerView } from '../data/derive';
import { fmtDuration } from '../data/time';
import { issueAgeHours } from '../data/derive';
import { NextChip } from '../components/NextChip';
import { workOf, stepFor } from '../data/workflow';
import { CoolerGlyph, coolerSignal } from '../components/CoolerGlyph';
import { ConditionBadge, EmptyState, Callout, Pagination, usePaged, PriorityBadge } from '../components/ui';
import { UNASSIGNED_LATE_HOURS } from '../data/derive';
import type { Condition, ZoneFilter } from '../data/types';

const ATTENTION: Record<string, string> = {
  needs: 'Needs attention',
  confirmed: 'Not cooling',
  overdue: 'Repair late',
  verify: 'Need a check',
  unknown: "Can't see right now",
  all: 'All coolers',
};
const PRIORITY_FILTER: Record<string, string> = { '': 'Any priority', any: 'High, medium or low', high: 'High', medium: 'Medium', low: 'Low', none: 'No action needed' };


export function Coolers() {
  const { state, dispatch } = useStore();
  const views = useViews();
  const { query } = useRoute();
  const q = query.get('q') ?? '';
  const area = query.get('area') ?? '';
  const type = query.get('type') ?? '';
  const cond = (query.get('cond') ?? '') as Condition | '';
  const manager = state.role === 'manager';
  const defaultAttention = 'all';
  const attention = query.get('attention') ?? defaultAttention;
  const prio = query.get('priority') ?? '';
  const visit = query.get('visit') ?? '';
  const signal = query.get('signal') ?? '';
  const sort = query.get('sort') ?? 'priority';
  const isMap = query.get('view') === 'map';
  const openId = query.get('cooler');
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);

  useEffect(() => {
    // Keep the area filter valid when the zone changes.
    if (area && !views.some((v) => v.cooler.area === area)) setQuery({ area: null });
  }, [state.zone, area, views]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = views.filter((v) => {
      const c = v.cooler;
      if (s && !`${c.id} ${c.shop} ${c.area} ${c.city} ${c.owner} ${c.rep}`.toLowerCase().includes(s)) return false;
      if (area && c.area !== area) return false;
      if (type && c.type !== type) return false;
      if (cond && c.condition !== cond) return false;
      if (visit === 'within30' ? v.visitDays > 30 : visit && v.visitDays < Number(visit)) return false;
      if (signal === 'live' && !(c.type === 'Smart' && (c.condition === 'cooling' || c.condition === 'too_warm'))) return false;
      if (prio === 'any' ? !v.priority.level : prio === 'none' ? !!v.priority.level : prio && v.priority.level !== prio) return false;
      if (attention === 'needs' && v.tier === 'none') return false;
      if (attention === 'confirmed' && v.tier !== 'confirmed') return false;
      if (attention === 'overdue' && !v.overdue) return false;
      if (attention === 'verify' && v.tier !== 'verify') return false;
      if (attention === 'unknown' && !(c.type === 'Basic' || c.condition === 'no_signal' || c.condition === 'switched_off')) return false;
      return true;
    });
    list = [...list].sort((a, b) => (sort === 'visit' ? b.visitDays - a.visitDays : byPriority(a, b)));
    return list;
  }, [views, q, area, type, cond, attention, prio, visit, signal, sort]);

  const pg = usePaged(filtered, query);
  const moreActive = [cond, visit, signal].filter(Boolean).length;

  const chips: { key: string; label: string; clear: Record<string, null> }[] = [];
  if (attention !== defaultAttention) chips.push({ key: 'attention', label: `Status: ${ATTENTION[attention]}`, clear: { attention: null } });
  if (prio) chips.push({ key: 'priority', label: `Priority: ${PRIORITY_FILTER[prio]}`, clear: { priority: null } });
  if (q) chips.push({ key: 'q', label: `Search: “${q}”`, clear: { q: null } });
  if (area) chips.push({ key: 'area', label: `Area: ${area}`, clear: { area: null } });
  if (type) chips.push({ key: 'type', label: `Type: ${type}`, clear: { type: null } });
  if (cond) chips.push({ key: 'cond', label: `Status: ${CONDITION_LABEL[cond]}`, clear: { cond: null } });
  if (visit) chips.push({ key: 'visit', label: visit === 'within30' ? 'Checked in last 30 days' : `Last visit ${visit}+ days ago`, clear: { visit: null } });
  if (signal) chips.push({ key: 'signal', label: 'Sensor working', clear: { signal: null } });

  const clearAll = () => { setSearch(''); setQuery({ q: null, area: null, type: null, cond: null, attention: null, priority: null, visit: null, signal: null, page: null }, false); };
  const basicOnly = type === 'Basic';
  const areas = (state.zone === 'All' ? ZONES : [state.zone]).flatMap((z) => AREAS[z]);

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
          <input
            type="search"
            placeholder="Search cooler ID, shop or area"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setQuery({ q: e.target.value || null, page: null });
            }}
          />
        </label>
        <Select label="Priority" value={prio} onChange={(v) => setQuery({ priority: v || null, page: null })} options={Object.entries(PRIORITY_FILTER)} />
        <Select label="Status" value={attention} onChange={(v) => setQuery({ attention: v === defaultAttention ? null : v, page: null })} options={Object.entries(ATTENTION)} />
        <Select label="Area" value={area} onChange={(v) => setQuery({ area: v || null, page: null })} options={[['', 'All areas'], ...areas.map((a) => [a.area, a.area] as [string, string])]} />
        <Select label="Cooler type" value={type} onChange={(v) => setQuery({ type: v || null, page: null })} options={[['', 'All types'], ['Smart', 'Smart'], ['Basic', 'Basic']]} />
        <MoreFilters count={moreActive} onReset={() => setQuery({ cond: null, visit: null, signal: null, page: null })}>
          <Select label="Zone" visibleLabel value={state.zone} onChange={(v) => { dispatch({ type: 'SET_ZONE', zone: v as ZoneFilter }); setQuery({ page: null }); }} options={[['All', 'All zones'], ...ZONES.map((z) => [z, `${z} zone`] as [string, string])]} />
          <Select label="Sensor" visibleLabel value={signal} onChange={(v) => setQuery({ signal: v || null, page: null })} options={[['', 'Any'], ['live', 'Sensor working']]} />
          <Select label="Is it cooling?" visibleLabel value={cond} onChange={(v) => setQuery({ cond: v || null, page: null })} options={[['', 'Any'], ...Object.entries(CONDITION_LABEL)]} />
          <Select label="Last visit" visibleLabel value={visit} onChange={(v) => setQuery({ visit: v || null, page: null })} options={[['', 'Any last visit'], ['within30', 'Checked in last 30 days'], ['14', 'Visited 14+ days ago'], ['30', 'Visited 30+ days ago']]} />
        </MoreFilters>
      </div>

      {basicOnly && filtered.length > 0 && (
        <Callout tone="neutral" icon={<Info size={16} />} title="These coolers have no sensor">
          We <strong>can't see</strong> them right now. You see what the rep found on the last visit. Ask the rep to visit to check again.
        </Callout>
      )}

      {isMap ? (
        <div className="mapview">
          <div className="mapview__list">
            <div className="mapview__head" aria-live="polite">
              <strong>{filtered.length}</strong> {filtered.length === 1 ? 'cooler' : 'coolers'}
              <span className="muted"> · {area || (state.zone === 'All' ? 'all zones' : `${state.zone} zone`)}</span>
              {chips.length > 0 && <button className="link-btn" onClick={clearAll}>Clear filters</button>}
            </div>
            <p className="mapview__note">
              Bubble numbers count coolers matching the current filters. Badges:{' '}
              <span className="mapview__key"><i className="mbub__b mbub__b--red" aria-hidden /> high priority</span>{' '}
              <span className="mapview__key"><i className="mbub__b mbub__b--amber" aria-hidden /> medium priority</span>
            </p>
            {filtered.length === 0 ? (
              <EmptyState icon={<SearchX size={20} />} title="No coolers match these filters" body="Try removing a filter or switching zone." action={<button className="btn" onClick={clearAll}>Clear filters</button>} />
            ) : (
              <ul className="mapview__items">
                {filtered.map((v) => <MapItem key={v.cooler.id} v={v} active={v.cooler.id === openId} onHover={setHoverId} />)}
              </ul>
            )}
          </div>
          <div className="mapview__map">
            <CoolerMap views={filtered} activeId={openId} hoverId={hoverId} onOpen={(id) => setQuery({ cooler: id }, false)} onArea={(a) => setQuery({ area: a, page: null })} />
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
            <strong>{filtered.length}</strong> {filtered.length === 1 ? 'cooler' : 'coolers'}
            <span className="muted"> · {state.zone === 'All' ? 'all zones' : `${state.zone} zone`} demo dataset</span>
          </span>
          {chips.length > 0 && (
            <div className="chips">
              {chips.map((c) => (
                <span className="chip" key={c.key}>
                  {c.label}
                  <button onClick={() => { if (c.key === 'q') setSearch(''); setQuery({ ...c.clear, page: null }); }} aria-label={`Remove filter ${c.label}`}><X size={12} /></button>
                </span>
              ))}
              <button className="link-btn" onClick={clearAll}>Clear filters</button>
            </div>
          )}
          <label className="field--inline resultbar__sort">
            Sort by
            <select value={sort} onChange={(e) => setQuery({ sort: e.target.value === 'priority' ? null : e.target.value, page: null })}>
              <option value="priority">Priority</option>
              <option value="visit">Last visit (oldest first)</option>
            </select>
          </label>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<SearchX size={20} />}
            title="No coolers match these filters"
            body={`Nothing in the ${state.zone === 'All' ? 'selected zones' : `${state.zone} zone`} matches. Try removing a filter or switching zone.`}
            action={<button className="btn" onClick={clearAll}>Clear filters</button>}
          />
        ) : (
          <CoolerTable rows={pg.rows} />
        )}
        <Pagination {...pg} noun="Coolers" onPage={(p) => setQuery({ page: p === 1 ? null : String(p) })} onSize={(n) => setQuery({ size: n === 10 ? null : String(n), page: null })} />
      </div>
      )}
    </div>
  );
}

/** The cooler table. Coolers and the Overview priority queue share it, so rows look and behave the same. */
export function CoolerTable({ rows, label }: { rows: CoolerView[]; label?: string }) {
  return (
    <div className="table-wrap">
      <table className="table table--queue table--clean table--coolers" aria-label={label}>
        <thead>
          <tr>
            <th scope="col" className="col-id">Cooler</th>
            <th scope="col" className="col-shop">Shop</th>
            <th scope="col" className="col-prio">Priority</th>
            <th scope="col" className="col-ev">Last checked</th>
            <th scope="col" className="col-issue">Who is on it</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => <Row key={v.cooler.id} v={v} />)}
        </tbody>
      </table>
    </div>
  );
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
      <td data-label="Last checked">
        <span className={v.freshness.stale ? 'stale' : ''}>{v.freshness.text}</span>
      </td>
      <td data-label="Who is on it" className="next-cell">
        {v.issue ? (
          <button className="cell-repair" onClick={openRepair} aria-label={`Repair details, ${c.shop}`}><WhoCell v={v} desk={!manager} /></button>
        ) : <WhoCell v={v} desk={!manager} />}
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

function Select({ label, value, onChange, options, visibleLabel }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; visibleLabel?: boolean }) {
  return (
    <label className={`select ${visibleLabel ? 'select--labelled' : ''}`}>
      <span className={visibleLabel ? 'select__label' : 'select__label sr-only'}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function MoreFilters({ count, children, onReset }: { count: number; children: React.ReactNode; onReset?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector<HTMLButtonElement>('.more-filters__btn')?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="more-filters" ref={ref}>
      <button type="button" className={`more-filters__btn ${count ? 'is-active' : ''}`} aria-expanded={open} aria-controls="more-filters-panel" onClick={() => setOpen((o) => !o)}>
        <SlidersHorizontal size={15} aria-hidden /> More filters{count ? <span className="more-filters__count">{count}</span> : null}
      </button>
      {open && (
        <div className="more-filters__panel" id="more-filters-panel" role="group" aria-label="More filters">
          <div className="more-filters__head">More filters</div>
          {children}
          <div className="more-filters__foot">
            {onReset && count ? <button type="button" className="link-btn" onClick={onReset}>Reset</button> : <span />}
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
