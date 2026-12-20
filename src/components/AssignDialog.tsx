import { useState } from 'react';
import { Modal, PriorityBadge } from './ui';
import { AREAS, TECH_PARTNER } from '../data/seed';
import { evidenceOf, typeLabel } from '../data/derive';
import { isoDateOnly, addHours, nowIso, todayIso } from '../data/time';
import type { ActionType, Cooler, Issue } from '../data/types';
import type { PriorityLevel } from '../data/derive';

export const VISIT_SLOTS = ['09:00–12:00', '10:00–13:00', '12:00–15:00', '14:00–17:00', '16:00–19:00'];

export interface AssignInput { assignee: string; team: string; date: string; slot: string; reason: string; notes: string }

const TITLE: Record<ActionType, string> = { inspection: 'Request inspection', technician: 'Assign technician', conversation: 'Contact shopkeeper', manager_review: 'Send to manager' };
const OK: Record<ActionType, string> = { inspection: 'Assign inspection', technician: 'Assign technician', conversation: 'Assign rep', manager_review: 'Send to manager' };

/** Who may take this job: field reps of the cooler's zone (route owner first), or the technician partner. */
export function eligibleFor(type: ActionType, c: Cooler, manager: string): { assignee: string; team: string; note?: string }[] {
  if (type === 'technician') return [
    { assignee: `${TECH_PARTNER} dispatch`, team: TECH_PARTNER, note: `${c.zone} repair team` },
    { assignee: `${TECH_PARTNER} · backup crew`, team: TECH_PARTNER, note: 'if dispatch is full' },
  ];
  if (type === 'manager_review') return [{ assignee: manager, team: `Zonal sales · ${c.zone}`, note: 'zonal manager' }];
  const reps = AREAS[c.zone] ?? [];
  const owner = { assignee: c.rep, team: `Field sales · ${c.area}`, note: 'route owner' };
  return [owner, ...reps.filter((r) => r.rep !== c.rep).map((r) => ({ assignee: r.rep, team: `Field sales · ${r.area}`, note: r.area }))];
}

/**
 * The one dialog every desk send goes through, from any drawer: who, when, why.
 * The visit stays "not confirmed" after this; only Confirm visit time confirms it.
 */
export function AssignDialog({ type, cooler: c, issue, priority, reason: defaultReason, manager, busy, onClose, onAssign }: {
  type: ActionType; cooler: Cooler; issue?: Issue; priority: PriorityLevel | null; reason: string; manager: string;
  /** Set when this cooler already has an active job of this type: the dialog says so and will not assign. */
  busy?: string;
  onClose: () => void; onAssign: (v: AssignInput) => void;
}) {
  const people = eligibleFor(type, c, manager);
  const visit = type !== 'manager_review';
  const [who, setWho] = useState(people[0].assignee);
  const [date, setDate] = useState(isoDateOnly(addHours(nowIso(), 24)));
  const [slot, setSlot] = useState(VISIT_SLOTS[1]);
  const [reason, setReason] = useState(defaultReason);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ date?: string; reason?: string }>({});
  const [sent, setSent] = useState(false);
  const ev = evidenceOf(c);
  const today = todayIso();

  const submit = () => {
    if (sent || busy) return;
    const e: typeof errors = {};
    if (visit && !date) e.date = 'Choose a visit date.';
    else if (visit && date < today) e.date = 'Visit date can’t be in the past.';
    if (reason.trim().length < 5) e.reason = 'Say why in a few words.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSent(true); // one click, one job: a double click never assigns twice
    const p = people.find((x) => x.assignee === who)!;
    onAssign({ assignee: p.assignee, team: p.team, date, slot, reason: reason.trim(), notes: notes.trim() });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${TITLE[type]}${type === 'manager_review' ? '?' : ''}`}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" onClick={submit} disabled={sent || !!busy} data-autofocus>{OK[type]}</button>
      </>}
    >
      <dl className="pv-facts confirm-facts assign__ids">
        <dt>Problem</dt><dd>{issue ? <span className="mono">{issue.id}</span> : <span className="muted">New problem, opened when you assign</span>}</dd>
        <dt>Cooler</dt><dd><span className="mono">{c.id}</span> · {typeLabel(c)} · {c.shop}, {c.area}</dd>
        <dt>{c.type === 'Smart' ? 'Sensor evidence' : 'Field inspection'}</dt><dd className={ev.stale ? 'text-warning' : ''}>{ev.value}</dd>
        {type === 'technician' && issue?.diagnosis?.status === 'confirmed' && <><dt>Fault confirmed</dt><dd data-fault-confirmed>{issue.diagnosis.detail}{issue.diagnosis.source ? <span className="small muted"> · {issue.diagnosis.source}</span> : null}</dd></>}
        <dt>Priority</dt><dd><PriorityBadge level={priority} /> <span className="small muted">follows the shared priority</span></dd>
      </dl>
      {busy && <p className="field-error" role="alert">{busy}</p>}

      <div className="field">
        <label htmlFor="as-who">{type === 'technician' ? 'Technician team' : type === 'manager_review' ? 'Send to' : 'Field rep'}</label>
        <select id="as-who" value={who} onChange={(e) => setWho(e.target.value)} disabled={people.length === 1}>
          {people.map((p) => <option key={p.assignee} value={p.assignee}>{p.assignee}{p.note ? ` · ${p.note}` : ''}</option>)}
        </select>
      </div>

      {visit && (
        <div className="assign__row">
          <div className="field">
            <label htmlFor="as-date">Visit date</label>
            <input id="as-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} aria-describedby={errors.date ? 'as-date-err' : undefined} />
            {errors.date && <p id="as-date-err" className="field-error">{errors.date}</p>}
          </div>
          <div className="field">
            <label htmlFor="as-slot">{type === 'technician' ? 'Visit time' : 'Preferred time'}</label>
            <select id="as-slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
              {VISIT_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      )}
      {visit && <p className="small muted assign__hint">Shown as “Visit not confirmed” until {who.replace(/ dispatch$/, '')} agrees the time and you confirm it.</p>}

      <div className="field">
        <label htmlFor="as-reason">Reason</label>
        <textarea id="as-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'as-reason-err' : undefined} />
        {errors.reason && <p id="as-reason-err" className="field-error">{errors.reason}</p>}
      </div>
      <div className="field">
        <label htmlFor="as-notes">Notes <span className="muted">(optional)</span></label>
        <textarea id="as-notes" rows={2} value={notes} placeholder="e.g. Shop closes 13:00–15:00" onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
