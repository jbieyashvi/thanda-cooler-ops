import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { setQuery } from '../state/router';
import { viewCooler, activeRequestsFor, type CoolerView } from '../data/derive';
import { workOf, stepFor, type ActKey } from '../data/workflow';
import { inlineFor, deskInlineFor, type InlineKind } from '../data/inline';
import type { Cooler, Issue, ServiceRequest } from '../data/types';
import { useWorkActions, type FootAction } from './WorkActions';
import { RepairModal } from './RepairModal';

/**
 * Row actions shared by the Problems table, the Problems board and the Coolers table:
 * one contextual primary button and a ⋯ menu. Both open their dialog straight from the row,
 * centred on the whole screen, without opening the drawer.
 */

/** Short button labels for the desk's own next step. Same step as the drawer, fewer words. */
const DESK_LABEL: Partial<Record<ActKey, string>> = {
  inspect: 'Request inspection',
  diagnose: 'Request inspection',
  assign_tech: 'Assign technician',
  review_misuse: 'Review evidence',
  contact_shop: 'Contact shopkeeper',
  confirm_time: 'Confirm visit time',
  follow_up: 'Follow up',
  update_status: 'Update status',
  verify: 'Verify resolution',
  close: 'Close issue',
  reopen: 'Reopen',
};

export type RowPrimary =
  | { kind: InlineKind; label: string; issueId?: string; tone?: 'danger' }
  | { done: string; tone: 'critical' | 'warning' | 'muted' }
  | null;

/** The one primary action for a problem row, for whoever is looking. */
export function problemPrimary(i: Issue, cooler: Cooler, requests: ServiceRequest[], issues: Issue[], role: 'manager' | 'desk'): RowPrimary {
  if (i.status === 'closed') return { kind: 'resolution', label: 'View resolution', issueId: i.id };
  if (role === 'manager') {
    const a = inlineFor(viewCooler(cooler, issues, requests), requests, issues);
    if (a && 'kind' in a && a.kind === 'inspect') return { ...a, issueId: i.id };
    return a;
  }
  const w = workOf(cooler, i, requests);
  const step = stepFor(w, i, 'desk');
  if (step?.mine && step.act) {
    const label = DESK_LABEL[step.act] ?? step.text[0].toUpperCase() + step.text.slice(1);
    return { kind: 'desk', label, issueId: i.id, tone: step.act === 'follow_up' || step.act === 'reopen' ? 'danger' : undefined };
  }
  const req = activeRequestsFor(i.id, requests)[0];
  if (req) return { kind: 'repair', label: req.actionType === 'technician' ? 'View repair' : 'View visit', issueId: i.id };
  return null;
}

/** The cooler table's primary action (manager and desk), as before. */
export function coolerPrimary(v: CoolerView, requests: ServiceRequest[], issues: Issue[], role: 'manager' | 'desk'): RowPrimary {
  return role === 'manager' ? inlineFor(v, requests, issues) : deskInlineFor(v, requests, issues);
}

/* ---------- Host: one per table or board, runs whatever a row asked for ---------- */

export interface RowPick {
  kind: InlineKind | 'menu';
  coolerId: string;
  issueId?: string;
  /** Menu only: what the row's own button already does, so the menu does not repeat it. */
  primaryLabel?: string;
  /** Menu only: the button it drops from. */
  anchor?: HTMLElement;
  /** Menu only: extra entries the caller adds (the board's "Move to"). */
  extra?: MenuItem[];
  /** Menu only: offer "View details" / "View activity" (they open the problem drawer). */
  details?: boolean;
  /** Menu only: the row's primary action, listed first when the row shows no button for it (board cards). */
  lead?: { kind: InlineKind; label: string; issueId?: string; tone?: 'danger' };
}
export interface MenuItem extends FootAction { group?: string; hint?: string; disabled?: boolean; /** Hands over to another pick (the host replaces the menu). */ handoff?: boolean }

const RowCtx = createContext<{ pick: (p: RowPick | null) => void; cur: RowPick | null }>({ pick: () => {}, cur: null });

export function RowActionHost({ children }: { children: ReactNode }) {
  const [pick, setPick] = useState<RowPick | null>(null);
  return (
    <RowCtx.Provider value={{ pick: setPick, cur: pick }}>
      {children}
      {pick && <PickRunner key={`${pick.kind}-${pick.coolerId}-${pick.issueId ?? ''}`} p={pick} onDone={() => setPick(null)} />}
    </RowCtx.Provider>
  );
}

function PickRunner({ p, onDone }: { p: RowPick; onDone: () => void }) {
  if (p.kind === 'menu') return <MenuRunner p={p} onDone={onDone} />;
  if (p.kind === 'repair' || p.kind === 'resolution' || p.kind === 'request') {
    return p.issueId ? <RepairModal kind={p.kind} coolerId={p.coolerId} issueId={p.issueId} onClose={onDone} /> : null;
  }
  return <ActionRunner p={p} onDone={onDone} />;
}

/** Opens one work dialog without the drawer, and goes away when it closes. */
function ActionRunner({ p, onDone }: { p: RowPick; onDone: () => void }) {
  const wa = useWorkActions(p.coolerId, p.issueId);
  const started = useRef(false);
  const seen = useRef(false);
  useEffect(() => {
    if (!wa || started.current) return;
    started.current = true;
    if (p.kind === 'desk') wa.primary?.onClick();
    else if (p.kind === 'escalate') wa.open.escalate();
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

/** The ⋯ menu: every other valid action for the row, then its dialog, all without the drawer. */
function MenuRunner({ p, onDone }: { p: RowPick; onDone: () => void }) {
  const wa = useWorkActions(p.coolerId, p.issueId);
  const { pick } = useContext(RowCtx);
  const [phase, setPhase] = useState<'menu' | 'running'>('menu');
  const seen = useRef(false);
  const close = (refocus = true) => { onDone(); if (refocus) p.anchor?.focus(); };
  useEffect(() => {
    if (phase !== 'running') return;
    if (!wa) { onDone(); return; }
    if (wa.busy) { seen.current = true; return; }
    if (seen.current) onDone();
  });
  useEffect(() => {
    if (phase !== 'running') return;
    const t = setTimeout(() => { if (!seen.current) onDone(); }, 150);
    return () => clearTimeout(t);
  }, [phase]);
  if (!wa) return null;
  const id = p.issueId ?? wa.issue?.id;
  const items: MenuItem[] = [];
  if (p.details && id) {
    items.push({ label: 'View details', onClick: () => setQuery({ problem: id }, false) });
  }
  const closed = wa.issue?.status === 'closed';
  const lead = p.lead;
  if (lead) items.push({ label: lead.label, tone: lead.tone, group: 'Actions', handoff: true, onClick: () => pick({ kind: lead.kind, coolerId: p.coolerId, issueId: lead.issueId ?? p.issueId }) });
  if (!closed) for (const m of wa.more) if (m.label !== p.primaryLabel && m.label !== `${p.primaryLabel}…`) items.push({ ...m, group: 'Actions' });
  if (p.details && id) {
    items.push({
      label: 'View activity',
      group: items.some((x) => x.group === 'Actions') ? 'More' : undefined,
      onClick: () => {
        setQuery({ problem: id }, false);
        // The drawer mounts on the next frame: open its activity and bring it into view.
        setTimeout(() => {
          const d = document.querySelector<HTMLDetailsElement>('.drawer details[data-activity]');
          if (!d) return;
          d.open = true;
          d.scrollIntoView({ block: 'start' });
          d.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
        }, 80);
      },
    });
  }
  if (p.extra) items.push(...p.extra);
  if (phase === 'running') return wa.node;
  return (
    <>
      <RowMenu
        anchor={p.anchor}
        label={`More actions for ${id ?? p.coolerId}`}
        items={items}
        onClose={close}
        onPick={(m) => {
          const opensDrawer = m.label === 'View details' || m.label === 'View activity';
          if (m.handoff) { m.onClick(); return; }
          if (opensDrawer || m.group === 'Move to') { m.onClick(); onDone(); return; }
          setPhase('running');
          m.onClick();
        }}
      />
      {wa.node}
    </>
  );
}

/** A menu portalled to <body> and placed beside its button, so no table or column edge can clip it. */
function RowMenu({ anchor, label, items, onClose, onPick }: { anchor?: HTMLElement; label: string; items: MenuItem[]; onClose: (refocus?: boolean) => void; onPick: (m: MenuItem) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const place = () => {
    const a = anchor?.getBoundingClientRect();
    const m = ref.current;
    if (!a || !m) return;
    const w = m.offsetWidth, h = m.offsetHeight, gap = 4, pad = 8;
    const up = a.bottom + gap + h > window.innerHeight - pad && a.top - gap - h > pad;
    const left = Math.max(pad, Math.min(a.right - w, window.innerWidth - w - pad));
    setPos({ top: up ? a.top - gap - h : Math.min(a.bottom + gap, window.innerHeight - h - pad), left, up });
  };
  useLayoutEffect(place, []);
  // Focus the first item once the menu is placed (a hidden menu cannot take focus).
  const placed = pos !== null;
  useEffect(() => {
    if (placed) ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
  }, [placed]);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor?.contains(e.target as Node)) onClose(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); } onClose(e.key === 'Escape'); } };
    // Scrolling moves the button: follow it, and close only once it has left the screen.
    const gone = (e: Event) => {
      if (ref.current?.contains(e.target as Node)) return;
      const a = anchor?.getBoundingClientRect();
      if (!a || a.bottom < 0 || a.top > window.innerHeight || a.right < 0 || a.left > window.innerWidth) onClose(false);
      else place();
    };
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('scroll', gone, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', off);
      document.removeEventListener('keydown', esc, true);
      window.removeEventListener('scroll', gone, true);
      window.removeEventListener('resize', place);
    };
  }, []);
  let lastGroup: string | undefined;
  return createPortal(
    <ul
      ref={ref}
      className={`more-menu__list rowmenu ${pos?.up ? 'rowmenu--up' : ''}`}
      role="menu"
      aria-label={label}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? undefined : 'hidden' }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const list = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')];
        const at = list.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length;
        list[next]?.focus({ preventScroll: true });
        list[next]?.scrollIntoView({ block: 'nearest' });
      }}
    >
      {items.length === 0 && <li className="rowmenu__empty" role="none">Nothing else to do here</li>}
      {items.map((m) => {
        const head = m.group && m.group !== lastGroup && m.group !== 'Actions' ? m.group : null;
        const sep = lastGroup !== undefined && m.group !== lastGroup;
        lastGroup = m.group;
        return (
          <li key={`${m.group ?? ''}-${m.label}`} role="none" className={sep ? 'rowmenu__sep' : undefined}>
            {head && <span className="rowmenu__head" aria-hidden>{head}</span>}
            <button
              role="menuitem"
              aria-disabled={m.disabled || undefined}
              title={m.disabled ? m.hint : undefined}
              aria-description={m.hint}
              className={`${m.tone === 'danger' ? 'text-critical' : ''} ${m.disabled ? 'is-off' : ''}`}
              onClick={() => { if (!m.disabled) onPick(m); }}
            >
              <span className="rowmenu__label"><span>{m.label}</span>{m.tag && <span className="more-menu__tag">{m.tag}</span>}</span>
              {m.hint && <span className="rowmenu__sub" aria-hidden>{m.hint}</span>}
            </button>
          </li>
        );
      })}
    </ul>,
    document.body,
  );
}

/* ---------- The buttons in the row ---------- */

/** Primary action plus ⋯, right-aligned. Clicks here never open the drawer. */
export function RowActions({ a, coolerId, issueId, name, menu = true, details = true, extra, compact, menuOnly }: {
  a: RowPrimary;
  coolerId: string;
  issueId?: string;
  /** For screen readers: what the row is. */
  name: string;
  menu?: boolean;
  details?: boolean;
  extra?: MenuItem[];
  compact?: boolean;
  /** Only the ⋯, with the primary action as its first entry (board cards). */
  menuOnly?: boolean;
}) {
  const { pick, cur } = useContext(RowCtx);
  const more = useRef<HTMLButtonElement>(null);
  const open = cur?.kind === 'menu' && !!more.current && cur.anchor === more.current;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className={`rowact ${compact ? 'rowact--compact' : ''}`} onClick={stop} onKeyDown={stop} onDoubleClick={stop} onMouseDown={stop} onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      {!a || menuOnly ? null : 'done' in a ? (
        <span className={`inline-act__done text-${a.tone}`}>{a.done}</span>
      ) : (
        <button
          type="button"
          className={`inline-act inline-act--${a.kind}${a.tone === 'danger' ? ' inline-act--escalate' : ''}`}
          onClick={() => pick({ kind: a.kind, coolerId, issueId: a.issueId ?? issueId })}
          aria-label={`${a.label}, ${name}`}
          aria-haspopup="dialog"
        >{a.label}</button>
      )}
      {menu && (
        <button
          ref={more}
          type="button"
          className="rowact__more"
          aria-label={`More actions, ${name}`}
          aria-haspopup="menu"
          aria-expanded={open}
          title="More actions"
          onClick={() => {
            if (open) { pick(null); return; }
            pick({
              kind: 'menu', coolerId, issueId, anchor: more.current ?? undefined, details, extra,
              primaryLabel: a && 'label' in a ? a.label : undefined,
              lead: menuOnly && a && 'label' in a ? { kind: a.kind, label: a.label, issueId: a.issueId, tone: 'tone' in a ? a.tone : undefined } : undefined,
            });
          }}
        ><MoreHorizontal size={16} aria-hidden /></button>
      )}
    </div>
  );
}
