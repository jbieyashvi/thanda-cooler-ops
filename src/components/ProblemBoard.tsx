import { useEffect, useRef, useState } from 'react';
import { GripVertical, MoveRight } from 'lucide-react';
import { useStore } from '../state/store';
import { setQuery } from '../state/router';
import { issueAgeHours, issueTargetState, type PriorityLevel } from '../data/derive';
import { fmtDuration } from '../data/time';
import { BOARD_STAGES, BOARD_LABEL, checkMove, type BoardStage, type MoveAct } from '../data/board';
import type { Work } from '../data/workflow';
import type { Cooler, Issue, ServiceRequest } from '../data/types';
import { PriorityBadge } from './ui';
import { useWorkActions } from './WorkActions';

export interface BoardRow {
  i: Issue; cooler: Cooler; req?: ServiceRequest; w: Work; stage: BoardStage; owner: string;
  prio: { level: PriorityLevel | null; reason?: string } | null;
  cond: { text: string; tone: string };
}
interface Pending { issueId: string; coolerId: string; from: BoardStage; to: BoardStage; act: MoveAct; label: string }

const RESOLVED_SHOWN = 8;

/**
 * Desk board: one column per stage, read from the shared workflow.
 * Dragging (or "Move to…") only asks: the drawer's own dialog commits the move, Cancel leaves it where it was.
 */
export function ProblemBoard({ rows }: { rows: BoardRow[] }) {
  const { toast } = useStore();
  const [drag, setDrag] = useState<{ id: string; from: BoardStage } | null>(null);
  const [over, setOver] = useState<BoardStage | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [live, setLive] = useState('');

  const tryMove = (r: BoardRow, to: BoardStage) => {
    const c = checkMove(r.stage, to, r.i, r.w, r.req);
    if (!c.ok) { if (r.stage !== to) { toast(`Can’t move to ${BOARD_LABEL[to]} · ${c.why}`, 'warning'); setLive(c.why); } return; }
    setPending({ issueId: r.i.id, coolerId: r.cooler.id, from: r.stage, to, act: c.act, label: c.label });
    setLive(`${c.label}: confirm in the dialog to move ${r.i.id} to ${BOARD_LABEL[to]}.`);
  };
  const done = () => {
    const p = pending;
    setPending(null);
    if (!p) return;
    // Focus goes back to the card, wherever it ended up.
    setTimeout(() => document.querySelector<HTMLElement>(`[data-card="${p.issueId}"]`)?.focus(), 30);
  };

  const shownStage = (r: BoardRow) => (pending?.issueId === r.i.id ? pending.to : r.stage);
  const byStage = (s: BoardStage) => rows.filter((r) => shownStage(r) === s);

  return (
    <div className="kboard" aria-label="Problems board">
      <p className="sr-only" aria-live="polite">{live}</p>
      {BOARD_STAGES.map((s) => {
        const all = byStage(s);
        const cards = s === 'resolved' ? [...all].sort((a, b) => (b.i.closedAt ?? '').localeCompare(a.i.closedAt ?? '')).slice(0, RESOLVED_SHOWN) : all;
        const from = drag ? rows.find((r) => r.i.id === drag.id) : undefined;
        const check = from && drag!.from !== s ? checkMove(drag!.from, s, from.i, from.w, from.req) : null;
        const state = !drag || drag.from === s ? '' : check?.ok ? 'can-drop' : 'no-drop';
        return (
          <section
            key={s}
            className={`kcol ${state} ${over === s && drag ? 'is-over' : ''}`}
            aria-label={`${BOARD_LABEL[s]}, ${all.length} ${all.length === 1 ? 'problem' : 'problems'}`}
            onDragOver={(e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } if (over !== s) setOver(s); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); setOver(null); const r = drag && rows.find((x) => x.i.id === drag.id); setDrag(null); if (r) tryMove(r, s); }}
          >
            <header className="kcol__head">
              <span className="kcol__title">{BOARD_LABEL[s]}</span>
              <span className="kcol__count">{all.length}</span>
            </header>
            {drag && check && !check.ok && over === s && <p className="kcol__why">{check.why}</p>}
            <div className="kcol__list">
              {cards.map((r) => (
                <Card
                  key={r.i.id}
                  r={r}
                  pending={pending?.issueId === r.i.id ? pending.label : undefined}
                  dragging={drag?.id === r.i.id}
                  menuOpen={menuFor === r.i.id}
                  onMenu={(o) => setMenuFor(o ? r.i.id : null)}
                  onDragStart={() => setDrag({ id: r.i.id, from: r.stage })}
                  onDragEnd={() => { setDrag(null); setOver(null); }}
                  onMove={(to) => { setMenuFor(null); tryMove(r, to); }}
                  locked={!!pending}
                />
              ))}
              {!all.length && <p className="kcol__empty">{drag && check?.ok ? 'Drop here' : 'Nothing here'}</p>}
              {s === 'resolved' && all.length > RESOLVED_SHOWN && (
                <button className="link-btn kcol__more" onClick={() => setQuery({ view: null, tab: 'closed', page: null })}>See all {all.length} in Done</button>
              )}
            </div>
          </section>
        );
      })}
      {pending && <MoveRunner key={pending.issueId + pending.to} p={pending} onDone={done} />}
    </div>
  );
}

function Card({ r, pending, dragging, menuOpen, locked, onMenu, onDragStart, onDragEnd, onMove }: {
  r: BoardRow; pending?: string; dragging: boolean; menuOpen: boolean; locked: boolean;
  onMenu: (open: boolean) => void; onDragStart: () => void; onDragEnd: () => void; onMove: (to: BoardStage) => void;
}) {
  const { i, cooler, prio, cond } = r;
  const closed = i.status === 'closed';
  const { state } = useStore();
  const target = closed ? null : issueTargetState(i, state.requests);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const off = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) onMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onMenu(false); menuRef.current?.querySelector<HTMLElement>('.kcard__move')?.focus(); } };
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc, true);
    setTimeout(() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus(), 0);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc, true); };
  }, [menuOpen]);
  const open = () => setQuery({ problem: i.id }, false);
  return (
    <article
      className={`kcard kcard--${prio?.level ?? 'none'} ${pending ? 'is-pending' : ''} ${dragging ? 'is-dragging' : ''}`}
      draggable={!closed && !locked}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.id); onDragStart(); }}
      onDragEnd={onDragEnd}
      onClick={open}
    >
      <div className="kcard__top">
        <button className="kcard__id mono" data-card={i.id} onClick={(e) => { e.stopPropagation(); open(); }} aria-label={`${i.id}, ${cooler.shop}. Open details`}>{i.id}</button>
        {prio ? <PriorityBadge level={prio.level} reason={prio.reason} /> : <span className="muted small">Closed</span>}
        {!closed && <GripVertical size={14} className="kcard__grip" aria-hidden />}
      </div>
      <div className="kcard__shop" title={`${cooler.shop} · ${cooler.area}`}>{cooler.shop}</div>
      <div className="kcard__sub"><span className="mono">{cooler.id}</span> · {cooler.type}</div>
      <div className={`kcard__cond cond-text--${cond.tone}`}>{cond.text}</div>
      <div className="kcard__foot">
        <span className="kcard__owner" title="Assigned to">{r.owner}</span>
        <span className={target?.tone === 'critical' ? 'text-critical' : target?.tone === 'warning' ? 'text-warning' : 'muted'} title={target?.label}>{closed ? `Closed in ${fmtDuration(issueAgeHours(i))}` : fmtDuration(issueAgeHours(i))}</span>
      </div>
      {pending ? (
        <p className="kcard__pending" role="status">{pending} · confirm to move</p>
      ) : !closed && (
        <div className="kcard__actions" ref={menuRef} onClick={(e) => e.stopPropagation()}>
          <button className="kcard__move" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => onMenu(!menuOpen)} disabled={locked}>
            <MoveRight size={14} aria-hidden /> Move to…
          </button>
          {menuOpen && (
            <ul className="more-menu__list kcard__menu" role="menu" aria-label={`Move ${i.id} to`}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                e.preventDefault();
                const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
                const at = items.indexOf(document.activeElement as HTMLElement);
                items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
              }}>
              {BOARD_STAGES.filter((s) => s !== r.stage).map((s) => {
                const c = checkMove(r.stage, s, i, r.w, r.req);
                return (
                  <li key={s} role="none">
                    <button role="menuitem" aria-disabled={!c.ok} className={c.ok ? '' : 'is-off'} title={c.ok ? undefined : c.why}
                      onClick={() => (c.ok ? onMove(s) : undefined)}>
                      <span>{BOARD_LABEL[s]}</span>
                      <span className="kcard__menu-sub">{c.ok ? c.label : c.why}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

/** Opens the drawer's own dialog for the move; reports back when it closes, confirmed or not. */
function MoveRunner({ p, onDone }: { p: Pending; onDone: () => void }) {
  const wa = useWorkActions(p.coolerId, p.issueId);
  const started = useRef(false);
  const seen = useRef(false);
  const chained = useRef(false);
  useEffect(() => {
    if (!wa || started.current) return;
    started.current = true;
    const a = p.act;
    if (a.kind === 'assign') wa.open.assign(a.type);
    else if (a.kind === 'status') wa.open.status(a.want);
    else if (a.kind === 'verify') wa.open.verify();
    else if (a.kind === 'close') wa.open.close();
    else wa.open.reopen();
    // Nothing opened (the rules changed underneath): give the card back.
    const t = setTimeout(() => { if (!seen.current) onDone(); }, 150);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!wa) { onDone(); return; }
    if (wa.busy) { seen.current = true; return; }
    if (!seen.current) return;
    // Verified cold: closing is the second half of the same move, still asked first.
    if (p.to === 'resolved' && p.act.kind === 'verify' && !chained.current && wa.work.stage === 'close') {
      chained.current = true;
      seen.current = false;
      wa.open.close();
      return;
    }
    onDone();
  });
  return wa?.node ?? null;
}
