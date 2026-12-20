import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, CheckCircle2, Circle, CircleDot, Clock, HelpCircle, Power, Snowflake, Thermometer, WifiOff, X, Flame, Info, ChevronDown, Stethoscope, ChevronLeft, ChevronRight, ArrowLeft,
} from 'lucide-react';
import type { Condition, Stage, TimelineEvent, Cooler, Issue } from '../data/types';
import { PRIORITY_LABEL, type PriorityLevel, CONDITION_LABEL, STAGES, TARGET_HOURS, stageLabel, diagnosisOf, DIAGNOSIS_LABEL, type Tier } from '../data/derive';
import { fmtDateTime, fmtDuration } from '../data/time';

type Tone = 'success' | 'warning' | 'critical' | 'neutral' | 'info' | 'primary';

/** Cause of a cooling issue, kept separate from the symptom. Renders nothing for non-cooling issues. */
export function DiagnosisBadge({ issue, withDetail }: { issue: Issue; withDetail?: boolean }) {
  const d = diagnosisOf(issue);
  if (!d) return null;
  const tone: Tone = d.status === 'confirmed' ? 'critical' : d.status === 'suspected' ? 'warning' : 'neutral';
  return (
    <div className="diag">
      <Badge tone={tone} icon={<Stethoscope size={12} aria-hidden />}>{DIAGNOSIS_LABEL[d.status]}</Badge>
      {withDetail && (
        <div className="diag__detail">
          {d.detail}
          {d.source && <div className="diag__meta">{d.source}{d.at ? <> · <time dateTime={d.at}>{fmtDateTime(d.at)}</time></> : null}</div>}
        </div>
      )}
    </div>
  );
}

/** Small "i" button that reveals a secondary explanation on hover, focus or tap. */
export function InfoTip({ label, children, align = 'left' }: { label: string; children: ReactNode; align?: 'left' | 'right' }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hover || pinned;
  const setOpen = (v: boolean) => { setPinned(v); if (!v) setHover(false); };
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  // Keep the popover inside the viewport (e.g. an icon near the right edge on a 360px phone).
  useLayoutEffect(() => {
    if (!open || !popRef.current) { setShift(0); return; }
    const r = popRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const base = r.left - shift;
    const right = base + r.width;
    setShift(right > vw - 8 ? vw - 8 - right : base < 8 ? 8 - base : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setPinned(false); setHover(false); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPinned(false); setHover(false); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <span className={`tip ${open ? 'is-open' : ''}`} ref={ref} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" className="tip__btn" aria-label={label} aria-expanded={open} aria-describedby={open ? id : undefined} onClick={(e) => { e.stopPropagation(); setOpen(!pinned); }}>
        <Info size={14} aria-hidden />
      </button>
      {open && <span role="tooltip" id={id} ref={popRef} className={`tip__pop tip__pop--${align}`} style={shift ? { transform: `translateX(${shift}px)` } : undefined}>{children}</span>}
    </span>
  );
}

/** Collapsible section for supporting detail (history, older evidence). */
export function Disclosure({ summary, count, children, defaultOpen = false }: { summary: ReactNode; count?: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={`disc ${open ? 'is-open' : ''}`}>
      <button type="button" className="disc__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <ChevronDown size={16} aria-hidden className="disc__chev" />
        <span>{summary}</span>
        {count != null && <span className="disc__count">{count}</span>}
      </button>
      <div id={id} hidden={!open} className="disc__body">{children}</div>
    </div>
  );
}

/** Small, restrained priority badge. Same look on every screen. */
export function PriorityBadge({ level, reason }: { level: PriorityLevel | null; reason?: string }) {
  if (!level) return <span className="prio-badge prio-badge--none" title={reason}>No action needed</span>;
  return <span className={`prio-badge prio-badge--${level}`} title={reason ? `${PRIORITY_LABEL[level]} priority: ${reason}` : undefined}><i aria-hidden />{PRIORITY_LABEL[level]}</span>;
}

export function Badge({ tone = 'neutral', icon, children, title }: { tone?: Tone; icon?: ReactNode; children: ReactNode; title?: string }) {
  return (
    <span className={`badge badge--${tone}`} title={title}>
      {icon}
      {children}
    </span>
  );
}

const condTone: Record<Condition, Tone> = {
  cooling: 'success',
  too_warm: 'critical',
  switched_off: 'warning',
  no_signal: 'neutral',
  no_live_data: 'neutral',
};
const condIcon: Record<Condition, ReactNode> = {
  cooling: <Snowflake size={13} aria-hidden />,
  too_warm: <Thermometer size={13} aria-hidden />,
  switched_off: <Power size={13} aria-hidden />,
  no_signal: <WifiOff size={13} aria-hidden />,
  no_live_data: <HelpCircle size={13} aria-hidden />,
};

export function ConditionBadge({ c, withSub }: { c: Cooler; withSub?: boolean }) {
  const sub =
    c.condition === 'too_warm' ? `${c.tempC}°C · ${c.hoursAbove8}h above 8°C`
    : c.condition === 'cooling' ? `${c.tempC}°C`
    : c.condition === 'switched_off' ? `No power for ${c.hoursNoPower} hours · reason not known`
    : c.condition === 'no_signal' ? 'Sensor not sending'
    : "Can't see right now";
  return (
    <div className="cond">
      <Badge tone={condTone[c.condition]} icon={condIcon[c.condition]}>
        {CONDITION_LABEL[c.condition]}
      </Badge>
      {withSub && <span className="cond__sub">{sub}</span>}
    </div>
  );
}

export function TierBadge({ tier, overdue }: { tier: Tier; overdue?: boolean }) {
  if (tier === 'confirmed')
    return (
      <Badge tone="critical" icon={<AlertTriangle size={12} aria-hidden />}>
        {overdue ? 'Not cooling · repair late' : 'Not cooling'}
      </Badge>
    );
  if (tier === 'verify') return <Badge tone="warning" icon={<HelpCircle size={12} aria-hidden />}>Need a check</Badge>;
  return <Badge tone="neutral">All fine</Badge>;
}

const stageTone: Record<Stage, Tone> = {
  reported: 'neutral',
  under_review: 'info',
  assigned: 'info',
  scheduled: 'primary',
  in_progress: 'primary',
  awaiting_verification: 'warning',
  closed: 'success',
};
export function StageBadge({ stage, awaitingSchedule, compact }: { stage: Stage; awaitingSchedule?: boolean; compact?: boolean }) {
  return (
    <Badge tone={stageTone[stage]}>
      {stageLabel(stage)}
      {awaitingSchedule && stage === 'assigned' && !compact ? ' · no visit time yet' : ''}
    </Badge>
  );
}

export function ShareBar({ value, caption }: { value: number; caption?: string }) {
  return (
    <div className="share">
      <div className="share__row">
        <span className="share__val">{value}%</span>
        <span className="share__track" aria-hidden>
          <span className="share__fill" style={{ width: `${value}%` }} />
        </span>
      </div>
      {caption && <span className="share__cap">{caption}</span>}
    </div>
  );
}

export function SlaBar({ hours, closed }: { hours: number; closed?: boolean }) {
  const pct = Math.min(100, (hours / TARGET_HOURS) * 100);
  const over = hours > TARGET_HOURS;
  const near = !over && hours > TARGET_HOURS * 0.75;
  return (
    <div className={`sla ${over ? 'sla--over' : near ? 'sla--near' : ''}`}>
      <div className="sla__head">
        <span>
          <Clock size={13} aria-hidden /> {fmtDuration(hours)} {closed ? 'to close' : 'used'}
        </span>
        <span className="sla__target">{over ? `${fmtDuration(hours - TARGET_HOURS)} late` : `${fmtDuration(TARGET_HOURS - hours)} left of 2 days`}</span>
      </div>
      <div className="sla__track" role="progressbar" aria-valuemin={0} aria-valuemax={TARGET_HOURS} aria-valuenow={Math.round(hours)} aria-label="Time used out of 2 days">
        <span className="sla__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Stepper({ stage }: { stage: Stage }) {
  const idx = STAGES.findIndex((s) => s.key === stage);
  return (
    <ol className="stepper" aria-label="Where the job is">
      {STAGES.map((s, i) => {
        const state = i < idx || stage === 'closed' ? 'done' : i === idx ? 'current' : 'todo';
        return (
          <li key={s.key} className={`stepper__item stepper__item--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="stepper__dot" aria-hidden>
              {state === 'done' ? <CheckCircle2 size={16} /> : state === 'current' ? <CircleDot size={16} /> : <Circle size={16} />}
            </span>
            <span className="stepper__label">{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <ol className="timeline">
      {sorted.map((e) => (
        <li key={e.id} className={`timeline__item timeline__item--${e.tone ?? 'default'}`}>
          <span className="timeline__dot" aria-hidden />
          <div className="timeline__body">
            <div className="timeline__title">{e.title}</div>
            {e.detail && <div className="timeline__detail">{e.detail}</div>}
            <div className="timeline__meta">
              <time dateTime={e.at}>{fmtDateTime(e.at)}</time> · {e.actor}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Card({ title, actions, children, className = '', subtitle, info }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; info?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card__head">
          <div>
            {title && <h2 className="card__title">{title}{info && <InfoTip label={`About ${typeof title === 'string' ? title : 'this section'}`}>{info}</InfoTip>}</h2>}
            {subtitle && <p className="card__sub">{subtitle}</p>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function KV({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {items.map(([k, v], i) => (
        <div className="kv__row" key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// Open dialogs, newest last. Only the top one reacts to Escape and Tab, so a dialog inside a drawer closes alone.
const trapStack: HTMLElement[] = [];

function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    // If the opener disappears (e.g. an item in a closed "More" menu), return focus to that menu's button.
    const fallback = prev?.closest('.more-menu')?.querySelector<HTMLElement>(':scope > button') ?? null;
    const el = ref.current;
    if (el) trapStack.push(el);
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? []).filter((x) => !x.hasAttribute('disabled'));
    setTimeout(() => (el?.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0])?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (trapStack[trapStack.length - 1] !== el) return;
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const at = el ? trapStack.lastIndexOf(el) : -1;
      if (at >= 0) trapStack.splice(at, 1);
      if (prev?.isConnected) prev.focus?.();
      else if (fallback?.isConnected) fallback.focus();
    };
  }, [open]);
  return ref;
}

/**
 * Right-side panel. `view` switches content inside the same panel (no nested drawers);
 * `back` shows a back button in the header. Header and footer stay put while the body slides.
 */
export function Drawer({ open, onClose, title, children, footer, label, back, view = 'main', dir = 'fwd', wide = false, modeless = false }: { wide?: boolean; modeless?: boolean; open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; label: string; back?: { label: string; onClick: () => void }; view?: string; dir?: 'fwd' | 'back' }) {
  const ref = useFocusTrap(open, onClose);
  if (!open) return null;
  return (
    // Modeless (map view): no dimming, and the map and list behind stay usable, so picking another cooler just swaps the drawer.
    <div className={`overlay${modeless ? ' overlay--modeless' : ''}`} onMouseDown={(e) => !modeless && e.target === e.currentTarget && onClose()}>
      <div className={`drawer${wide ? ' drawer--wide' : ''}`} role="dialog" aria-modal={modeless ? undefined : true} aria-label={label} ref={ref}>
        <header className="drawer__head">
          <div className="drawer__title">
            {back && <button className="drawer__back" onClick={back.onClick} data-view-focus><ArrowLeft size={14} aria-hidden /> {back.label}</button>}
            {title}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close panel">
            <X size={18} />
          </button>
        </header>
        <div className="drawer__body">
          <div key={view} className={`drawer-view drawer-view--${dir}`}>{children}</div>
        </div>
        {footer && <footer key={`f-${view}`} className="drawer__foot drawer-view--fade">{footer}</footer>}
      </div>
    </div>
  );
}

/** Stop the page behind from scrolling while any modal is open (counted, so stacked modals work). */
let scrollLocks = 0;
function useScrollLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const body = document.body;
    if (scrollLocks++ === 0) {
      const gap = window.innerWidth - document.documentElement.clientWidth;
      body.dataset.prevOverflow = body.style.overflow;
      body.dataset.prevPad = body.style.paddingRight;
      body.style.overflow = 'hidden';
      if (gap > 0) body.style.paddingRight = `${gap}px`;
    }
    return () => {
      if (--scrollLocks === 0) {
        body.style.overflow = body.dataset.prevOverflow ?? '';
        body.style.paddingRight = body.dataset.prevPad ?? '';
      }
    };
  }, [on]);
}

/**
 * Centred dialog. Always portalled to <body>, so it is centred on the browser window
 * even when opened from inside a drawer (the drawer's transform would otherwise trap it).
 * Escape closes, Tab stays inside, focus goes back to the opener; the drawer underneath stays open.
 */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useFocusTrap(open, onClose);
  useScrollLock(open);
  if (!open) return null;
  return createPortal(
    <div className="overlay overlay--center overlay--modal" onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }} onClick={(e) => e.stopPropagation()}>
      <div className={`modal ${wide ? 'modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal__head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty__icon" aria-hidden>{icon ?? <Info size={20} />}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function SimTag({ children = 'Simulated' }: { children?: ReactNode }) {
  return <span className="simtag">{children}</span>;
}

export function Callout({ tone = 'info', title, children, icon }: { tone?: 'info' | 'warning' | 'critical' | 'success' | 'neutral'; title?: ReactNode; children?: ReactNode; icon?: ReactNode }) {
  const defaultIcon =
    tone === 'critical' ? <Flame size={16} /> : tone === 'warning' ? <AlertTriangle size={16} /> : tone === 'success' ? <CheckCircle2 size={16} /> : <Info size={16} />;
  return (
    <div className={`callout callout--${tone}`} role={tone === 'critical' ? 'alert' : undefined}>
      <span className="callout__icon" aria-hidden>{icon ?? defaultIcon}</span>
      <div>
        {title && <div className="callout__title">{title}</div>}
        {children && <div className="callout__body">{children}</div>}
      </div>
    </div>
  );
}

/* ── Shared pagination: URL-backed (?page, ?size) so back/forward and links keep position ── */
export const PAGE_SIZES = [10, 25, 50] as const;

export function usePaged<T>(list: T[], query: URLSearchParams) {
  const sizeQ = Number(query.get('size'));
  const size = (PAGE_SIZES as readonly number[]).includes(sizeQ) ? sizeQ : 10;
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(Math.max(1, Number(query.get('page')) || 1), pages);
  return { page, size, pages, total: list.length, rows: list.slice((page - 1) * size, page * size) };
}

function pageList(cur: number, pages: number): (number | '…')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: (number | '…')[] = [1];
  const lo = Math.max(2, cur - 1), hi = Math.min(pages - 1, cur + 1);
  if (lo > 2) out.push('…');
  for (let p = lo; p <= hi; p++) out.push(p);
  if (hi < pages - 1) out.push('…');
  out.push(pages);
  return out;
}

export function Pagination({ page, size, pages, total, noun, onPage, onSize, always = false }: { page: number; size: number; pages: number; total: number; noun: string; onPage: (p: number) => void; onSize: (s: number) => void; always?: boolean }) {
  // New page / size / result set: bring the scrollable rows back to the top.
  useEffect(() => { document.querySelectorAll<HTMLElement>('.page--fill .table-wrap').forEach((el) => { el.scrollTop = 0; }); }, [page, size, total]);
  if (total === 0 || (!always && total <= PAGE_SIZES[0])) return null;
  const from = (page - 1) * size + 1, to = Math.min(page * size, total);
  return (
    <nav className="pager" aria-label={`${noun} pages`}>
      <span className="pager__count" aria-live="polite">Showing {from}–{to} of {total}</span>
      <label className="pager__size">
        Rows per page
        <select value={size} onChange={(e) => onSize(Number(e.target.value))}>
          {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      {(pages > 1 || always) && (
        <div className="pager__btns">
          <button className="pager__btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} aria-hidden /></button>
          {pageList(page, pages).map((p, i) =>
            p === '…' ? <span key={`e${i}`} className="pager__gap" aria-hidden>…</span> : (
              <button key={p} className={`pager__btn ${p === page ? 'is-on' : ''}`} aria-current={p === page ? 'page' : undefined} aria-label={`Page ${p}`} onClick={() => onPage(p)}>{p}</button>
            ),
          )}
          <button className="pager__btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16} aria-hidden /></button>
        </div>
      )}
    </nav>
  );
}

/** Truncated table text reveals its full value on hover/focus via a native tooltip. */
export function useTruncationTitles() {
  useEffect(() => {
    const on = (e: Event) => {
      const el = (e.target as HTMLElement | null)?.closest?.('.table--clean .cell-sub, .table--clean td, .table--clean .badge') as HTMLElement | null;
      if (!el || el.title) return;
      if (el.scrollWidth > el.clientWidth + 1) el.title = el.textContent?.trim() ?? '';
    };
    document.addEventListener('mouseover', on);
    document.addEventListener('focusin', on);
    return () => { document.removeEventListener('mouseover', on); document.removeEventListener('focusin', on); };
  }, []);
}
