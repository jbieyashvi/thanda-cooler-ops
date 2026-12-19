import { useState } from 'react';
import { Modal, KV } from './ui';
import { useStore } from '../state/store';
import type { Cooler, Issue } from '../data/types';

export type Decision = 'replace' | 'move';

const COPY: Record<Decision, { title: string; approve: string; next: string; toast: string; hint: string }> = {
  replace: {
    title: 'Approve a replacement cooler?',
    approve: 'Approve replacement',
    next: 'The service desk gets a task to arrange a new cooler and book the swap with the shop. The old cooler stays in place until the swap is done.',
    toast: 'Replacement approved · waiting for the service desk to arrange it',
    hint: 'e.g. Repair is late again and the shop sells well',
  },
  move: {
    title: 'Approve planning a move?',
    approve: 'Approve relocation planning',
    next: 'The service desk gets a task to find a better shop and plan the move with the rep. Nothing moves until that plan is done.',
    toast: 'Move approved · waiting for the service desk to plan it',
    hint: 'e.g. Low sales for 3 months, Thanda share is low',
  },
};

/** A consequential manager decision always asks first and needs a reason. Approving creates a desk task; it never says the cooler moved. */
export function DecisionDialog({ kind, issue, cooler, onClose }: { kind: Decision | null; issue: Issue; cooler: Cooler; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  if (!kind) return null;
  const c = COPY[kind];
  const close = () => { setReason(''); setErr(''); onClose(); };
  const approve = () => {
    const r = reason.trim();
    if (r.length < 5) { setErr('Write a short reason (at least 5 letters).'); return; }
    dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind, reason: r });
    toast(c.toast, 'success');
    close();
  };
  return (
    <Modal
      open
      onClose={close}
      title={c.title}
      footer={<>
        <button className="btn" onClick={close}>Cancel</button>
        <button className="btn btn--primary" onClick={approve}>{c.approve}</button>
      </>}
    >
      <KV items={[
        ['Cooler', `${cooler.id} · ${cooler.shop}`],
        [kind === 'move' ? 'Now at' : 'Shop', `${cooler.area}`],
        ['Problem', issue.title],
      ]} />
      <div className="field">
        <label htmlFor="decision-reason">Reason <span className="muted">(required)</span></label>
        <textarea id="decision-reason" rows={2} autoFocus value={reason} placeholder={c.hint} onChange={(e) => { setReason(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'decision-err' : undefined} />
        {err && <p id="decision-err" className="field-error" role="alert">{err}</p>}
      </div>
      <p className="decision-next"><strong>What happens next:</strong> {c.next}</p>
    </Modal>
  );
}

/**
 * Business review (low sales): the manager decides keep or move, with a reason. Nothing moves:
 * the decision becomes the service desk's next job.
 */
export function BusinessReviewDialog({ issue, cooler, onClose }: { issue: Issue; cooler: Cooler; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const [pick, setPick] = useState<'keep' | 'move' | ''>('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const save = () => {
    if (!pick) { setErr('Choose keep or move.'); return; }
    const r = reason.trim();
    if (r.length < 5) { setErr('Write a short reason (at least 5 letters).'); return; }
    dispatch({ type: 'MANAGER_ASK', issueId: issue.id, kind: pick, reason: r });
    toast(pick === 'move' ? 'Move approved · waiting for the service desk to plan it' : 'Keep decided · waiting for the service desk to send the rep', 'success');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Business review" footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" onClick={save}>{pick === 'move' ? 'Approve move planning' : pick === 'keep' ? 'Keep it here' : 'Save decision'}</button></>}>
      <KV items={[
        ['Cooler', `${cooler.id} · ${cooler.shop}`],
        ['Sales', `${cooler.casesMonthly} cases a month · Thanda ${cooler.share}% of the cooler`],
        ['History', issue.reopenCount ? `Raised ${issue.reopenCount + 1} times` : 'First time raised'],
        ['Cooling', 'Works · this is a sales question, not a fault'],
      ]} />
      <fieldset className="status-pick">
        <legend className="sr-only">Decision</legend>
        <label className="check-row"><input type="radio" name="biz" checked={pick === 'keep'} onChange={() => { setPick('keep'); setErr(''); }} /> Keep it here · the rep talks to the shop about stocking Thanda</label>
        <label className="check-row"><input type="radio" name="biz" checked={pick === 'move'} onChange={() => { setPick('move'); setErr(''); }} /> Plan a move to a better shop</label>
      </fieldset>
      <div className="field">
        <label htmlFor="biz-reason">Reason <span className="muted">(required)</span></label>
        <textarea id="biz-reason" rows={2} value={reason} placeholder="e.g. Low sales for 3 months, Thanda share is low" onChange={(e) => { setReason(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'biz-err' : undefined} />
        {err && <p id="biz-err" className="field-error" role="alert">{err}</p>}
      </div>
      <p className="decision-next"><strong>What happens next:</strong> the service desk gets the job. The cooler stays where it is until that job is done.</p>
    </Modal>
  );
}
