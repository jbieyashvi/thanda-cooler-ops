// Compact table toolbar pieces shared by Coolers and Problems:
// inline selects, one Filters popover for the advanced options, active chips, and sortable headers.
import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X, ArrowUp, ArrowDown, ChevronsUpDown, Columns3 } from 'lucide-react';
import { useRoute, setQuery } from '../state/router';
import type { SortDir } from '../data/filters';

export function Select({ label, value, onChange, options, visibleLabel }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; visibleLabel?: boolean }) {
  return (
    <label className={`select ${visibleLabel ? 'select--labelled' : ''} ${value ? 'is-set' : ''}`}>
      <span className={visibleLabel ? 'select__label' : 'select__label sr-only'}>{label}</span>
      {/* The hidden sizer holds the chosen label, so the box is as wide as what it shows, not its longest option. */}
      <span className="select__box">
        <span className="select__sizer" aria-hidden>{options.find(([v]) => v === value)?.[1] ?? options[0]?.[1]}</span>
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </span>
    </label>
  );
}

/** One "Filters" button. Advanced filters live in its popover, never as a dropdown per column. */
export function FiltersButton({ count, children, onReset }: { count: number; children: React.ReactNode; onReset?: () => void }) {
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
      <button type="button" className={`more-filters__btn ${count ? 'is-active' : ''}`} aria-expanded={open} aria-controls="filters-panel" onClick={() => setOpen((o) => !o)}>
        <SlidersHorizontal size={15} aria-hidden /> Filters{count ? <span className="more-filters__count">{count}</span> : null}
      </button>
      {open && (
        <div className="more-filters__panel more-filters__panel--grid" id="filters-panel" role="group" aria-label="Filters">
          <div className="more-filters__head">Filters</div>
          <div className="more-filters__grid">{children}</div>
          <div className="more-filters__foot">
            {onReset && count ? <button type="button" className="link-btn" onClick={onReset}>Reset these</button> : <span />}
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

export interface Chip { key: string; label: string; clear: Record<string, null> }

/** Active filters as removable chips, with one Clear all. */
export function FilterChips({ chips, onRemove, onClearAll }: { chips: Chip[]; onRemove: (c: Chip) => void; onClearAll: () => void }) {
  if (!chips.length) return null;
  return (
    <div className="chips" aria-label="Active filters">
      {chips.map((c) => (
        <span className="chip" key={c.key}>
          {c.label}
          <button onClick={() => onRemove(c)} aria-label={`Remove filter ${c.label}`}><X size={12} /></button>
        </span>
      ))}
      <button className="link-btn" onClick={onClearAll}>Clear all</button>
    </div>
  );
}

/** Sort read from the URL (?sort=&dir=), so it survives drawers and reloads. */
export function useSort(defaultKey: string, firstDir: Record<string, SortDir>) {
  const { query } = useRoute();
  const key = query.get('sort') ?? defaultKey;
  const dir = (query.get('dir') as SortDir | null) ?? firstDir[key] ?? 'asc';
  const toggle = (k: string) => {
    const first = firstDir[k] ?? 'asc';
    const next: SortDir = k === key ? (dir === 'asc' ? 'desc' : 'asc') : first;
    setQuery({ sort: k === defaultKey && next === first ? null : k, dir: next === first ? null : next, page: null }, false);
  };
  return { key, dir, toggle };
}
export type SortState = ReturnType<typeof useSort>;

/** A column header that sorts. Unsorted columns show a faint double arrow. */
export function SortTh({ k, sort, children, className }: { k: string; sort?: SortState; children: React.ReactNode; className?: string }) {
  if (!sort) return <th scope="col" className={className}>{children}</th>;
  const on = sort.key === k;
  const Icon = !on ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" className={className} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={`th-sort ${on ? 'is-on' : ''}`} onClick={(e) => { e.stopPropagation(); sort.toggle(k); }}>
        {children}<Icon size={13} aria-hidden />
      </button>
    </th>
  );
}

/** Column visibility, remembered per table in this browser. Columns in `locked` can't be hidden. */
/** Columns the user can show or hide. `hidden` are off until the user turns them on. */
export function useColumns<K extends string>(storeKey: string, all: readonly K[], hidden: readonly K[] = []) {
  const read = (): K[] => {
    try { const v = JSON.parse(localStorage.getItem(storeKey) ?? 'null'); if (Array.isArray(v)) return all.filter((k) => !v.includes(k)); } catch { /* ignore */ }
    return all.filter((k) => !hidden.includes(k));
  };
  const [shown, setShown] = useState<K[]>(read);
  const toggle = (k: K) => setShown((s) => {
    const next = s.includes(k) ? s.filter((x) => x !== k) : all.filter((x) => x === k || s.includes(x));
    try { localStorage.setItem(storeKey, JSON.stringify(all.filter((x) => !next.includes(x)))); } catch { /* ignore */ }
    return next;
  });
  const reset = () => { try { localStorage.removeItem(storeKey); } catch { /* ignore */ } setShown(all.filter((k) => !hidden.includes(k))); };
  return { shown, has: (k: K) => shown.includes(k), toggle, reset };
}

export function ColumnsButton<K extends string>({ cols, labels, locked = [] }: { cols: ReturnType<typeof useColumns<K>>; labels: Record<K, string>; locked?: K[] }) {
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
  const keys = Object.keys(labels) as K[];
  const hidden = keys.filter((k) => !cols.has(k)).length;
  return (
    <div className="more-filters cols-menu" ref={ref}>
      <button type="button" className={`more-filters__btn ${hidden ? 'is-active' : ''}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <Columns3 size={15} aria-hidden /> Columns{hidden ? <span className="more-filters__count">{keys.length - hidden}/{keys.length}</span> : null}
      </button>
      {open && (
        <div className="more-filters__panel cols-menu__panel" role="group" aria-label="Show columns">
          <div className="more-filters__head">Show columns</div>
          <ul className="cols-menu__list">
            {keys.map((k) => (
              <li key={k}>
                <label className={locked.includes(k) ? 'is-locked' : ''}>
                  <input type="checkbox" checked={cols.has(k)} disabled={locked.includes(k)} onChange={() => cols.toggle(k)} />
                  {labels[k]}{locked.includes(k) && <small>Always shown</small>}
                </label>
              </li>
            ))}
          </ul>
          <div className="more-filters__foot">
            {hidden ? <button type="button" className="link-btn" onClick={cols.reset}>Show all</button> : <span />}
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
