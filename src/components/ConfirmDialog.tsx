import { Fragment, useState, type ReactNode } from 'react';
import { Modal } from './ui';

export interface ConfirmSpec {
  title: string;
  /** One sentence: what happens when you confirm. */
  intro: ReactNode;
  /** The facts this step will use, shown as a short list. */
  facts?: [string, ReactNode][];
  /** Optional free-text note sent with the step. */
  note?: { label: string; placeholder?: string };
  ok: string;
  tone?: 'primary' | 'danger';
  run: (note: string) => void;
}

/** Every drawer action that changes something goes through this review step first. */
export function ConfirmDialog({ spec, onClose }: { spec: ConfirmSpec | null; onClose: () => void }) {
  if (!spec) return null;
  return <ConfirmBody key={spec.title} spec={spec} onClose={onClose} />;
}

function ConfirmBody({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const [note, setNote] = useState('');
  const confirm = () => { spec.run(note.trim()); onClose(); };
  return (
    <Modal
      open
      onClose={onClose}
      title={spec.title}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className={`btn ${spec.tone === 'danger' ? 'btn--danger' : 'btn--primary'}`} onClick={confirm} data-autofocus>{spec.ok}</button>
        </>
      }
    >
      <p className="small muted">{spec.intro}</p>
      {spec.facts && spec.facts.length > 0 && (
        <dl className="pv-facts confirm-facts">
          {spec.facts.map(([k, v]) => (
            <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>
          ))}
        </dl>
      )}
      {spec.note && (
        <div className="field">
          <label htmlFor="confirm-note">{spec.note.label} <span className="muted">(optional)</span></label>
          <textarea id="confirm-note" rows={3} value={note} placeholder={spec.note.placeholder} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
    </Modal>
  );
}
