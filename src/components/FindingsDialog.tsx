import { useState } from 'react';
import { Modal } from './ui';
import { FINDINGS, FAULT_PARTS, FAULT_PROOF } from '../data/findings';
import { POWER_FINDINGS } from '../data/derive';
import { fmtDate, fmtDateTime } from '../data/time';
import type { Cooler, FindingKind, Issue, ServiceRequest, VisitFindings } from '../data/types';

export type FindingsInput = Omit<VisitFindings, 'requestId' | 'recordedBy' | 'at' | 'restored'>;

/** A first guess from what the field app sent, so the desk confirms rather than retypes. */
function guess(req: ServiceRequest): FindingKind | null {
  const i = req.inspection;
  if (!i) return null;
  if (i.cooling === 'cold') return 'working';
  if (POWER_FINDINGS.includes(i.finding)) return 'power';
  if (/door seal|compressor|सील|कंप्रेसर/i.test(i.finding)) return 'fault';
  if (/overloaded|vents|वेंट/i.test(i.finding)) return 'misuse';
  return 'unclear';
}

/**
 * Record visit findings: what the rep saw on a confirmed visit, in one of five findings.
 * Each finding moves the same problem to its next step; a technical fault needs the fault and proof.
 */
export function FindingsDialog({ req, issue, cooler, onClose, onSave }: {
  req: ServiceRequest; issue: Issue; cooler: Cooler; onClose: () => void; onSave: (f: FindingsInput) => void;
}) {
  const [kind, setKind] = useState<FindingKind | null>(() => guess(req));
  const [detail, setDetail] = useState(req.inspection?.finding ?? '');
  const [fault, setFault] = useState('');
  const [proof, setProof] = useState<string[]>(req.inspection?.photo ? ['Photo taken on site'] : []);
  const [temp, setTemp] = useState(req.inspection?.tempC != null ? String(req.inspection.tempC) : '');
  const [errs, setErrs] = useState<{ kind?: string; detail?: string; fault?: string; proof?: string; temp?: string }>({});
  const [sent, setSent] = useState(false);
  const done = !!req.findings;

  const save = () => {
    if (sent || done) return;
    const e: typeof errs = {};
    if (!kind) e.kind = 'Choose what the visit found.';
    if (detail.trim().length < 5) e.detail = 'Say what the rep saw in a few words.';
    if (kind === 'fault' && !fault) e.fault = 'Choose the fault.';
    if (kind === 'fault' && proof.length === 0) e.proof = 'Add at least one piece of evidence.';
    const t = temp.trim() === '' ? null : Number(temp);
    if (t != null && (Number.isNaN(t) || t < -10 || t > 45)) e.temp = 'Enter a temperature between −10 and 45°C.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setSent(true); // one click, one record
    onSave({
      kind: kind!,
      by: req.inspection?.by ?? req.assignee,
      detail: detail.trim(),
      ...(kind === 'fault' ? { fault, evidence: proof.join(', '), photo: proof.includes('Photo taken on site') } : {}),
      tempC: t,
    });
  };
  const pick = FINDINGS.find((f) => f.kind === kind);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Record visit findings"
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" onClick={save} disabled={sent || done} data-autofocus>{pick ? `Save · ${pick.next.toLowerCase()}` : 'Save findings'}</button>
      </>}
    >
      <dl className="pv-facts confirm-facts assign__ids">
        <dt>Problem</dt><dd><span className="mono">{issue.id}</span> · stays the same problem</dd>
        <dt>Cooler</dt><dd><span className="mono">{cooler.id}</span> · {cooler.type} · {cooler.shop}, {cooler.area}</dd>
        <dt>Rep visit</dt><dd><span className="mono">{req.id}</span> · {req.assignee} · {req.inspection ? `synced ${fmtDateTime(req.inspection.syncedAt ?? req.inspection.at)}` : `confirmed for ${fmtDate(req.windowDate)}, ${req.windowSlot}`}</dd>
        {req.inspection && <><dt>Field app</dt><dd>{req.inspection.finding}{req.inspection.tempC != null ? ` · ${req.inspection.tempC}°C` : ''}</dd></>}
      </dl>
      {done && <p className="field-error" role="alert">Findings for {req.id} are already recorded. Nothing to save again.</p>}

      <fieldset className="field field--full">
        <legend>What did the visit find?</legend>
        <div className="fd-opts" role="radiogroup" aria-label="Visit findings" aria-invalid={!!errs.kind}>
          {FINDINGS.map((f) => (
            <label key={f.kind} className={`fd-opt ${kind === f.kind ? 'is-on' : ''}`} data-finding={f.kind}>
              <input type="radio" name="fd-kind" value={f.kind} checked={kind === f.kind} onChange={() => { setKind(f.kind); setErrs((x) => ({ ...x, kind: undefined })); }} />
              <span><strong>{f.label}</strong><span className="small muted">{f.help}</span><span className="fd-opt__next">Next: {f.next}</span></span>
            </label>
          ))}
        </div>
        {errs.kind && <p className="field-error" role="alert">{errs.kind}</p>}
      </fieldset>

      {kind === 'fault' && (
        <div className="fd-fault" data-fault-fields>
          <div className="assign__row">
            <div className="field">
              <label htmlFor="fd-fault">Fault</label>
              <select id="fd-fault" value={fault} onChange={(e) => { setFault(e.target.value); setErrs((x) => ({ ...x, fault: undefined })); }} aria-invalid={!!errs.fault}>
                <option value="">Choose the fault…</option>
                {FAULT_PARTS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              {errs.fault && <p className="field-error">{errs.fault}</p>}
            </div>
            <div className="field">
              <label htmlFor="fd-temp">Temperature on site <span className="muted">(°C, optional)</span></label>
              <input id="fd-temp" type="number" step="0.1" inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} aria-invalid={!!errs.temp} placeholder="e.g. 12.5" />
              {errs.temp && <p className="field-error">{errs.temp}</p>}
            </div>
          </div>
          <fieldset className="field field--full">
            <legend>Evidence</legend>
            <div className="fd-proof">
              {FAULT_PROOF.map((p) => (
                <label key={p} className="check-row">
                  <input type="checkbox" checked={proof.includes(p)} onChange={(e) => { setProof((x) => (e.target.checked ? [...x, p] : x.filter((y) => y !== p))); setErrs((x) => ({ ...x, proof: undefined })); }} /> {p}
                </label>
              ))}
            </div>
            {errs.proof && <p className="field-error" role="alert">{errs.proof}</p>}
          </fieldset>
        </div>
      )}

      <div className="field">
        <label htmlFor="fd-detail">{kind === 'fault' ? 'Fault details' : 'What the rep saw'}</label>
        <textarea id="fd-detail" rows={2} value={detail} onChange={(e) => { setDetail(e.target.value); setErrs((x) => ({ ...x, detail: undefined })); }} aria-invalid={!!errs.detail}
          placeholder={kind === 'fault' ? 'e.g. Compressor clicks and stops; cabinet at 12°C after 2 hours' : kind === 'power' ? 'e.g. Area power cut since morning, cooler switched off' : 'e.g. Cold on site, 4°C'} />
        {errs.detail && <p className="field-error">{errs.detail}</p>}
      </div>
      {kind === 'fault' && <p className="small muted">Moves {issue.id} to <strong>Ready for repair</strong>. Assign a technician next.</p>}
      {kind === 'unclear' && <p className="small muted">No repair job yet. {issue.id} goes back to you to send a further inspection.</p>}
      {kind === 'misuse' && <p className="small muted">No repair job. The rep talks to {cooler.owner} about how the cooler is used.</p>}
    </Modal>
  );
}

/** After a power cut: check that power is back and the cooler is cold before closing. */
export function PowerCheckDialog({ req, cooler, onClose, onSave }: { req: ServiceRequest; cooler: Cooler; onClose: () => void; onSave: (restored: boolean, note: string) => void }) {
  const [pick, setPick] = useState<'back' | 'off' | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const save = () => {
    if (sent) return;
    if (!pick) { setErr('Choose what the check found.'); return; }
    setSent(true);
    onSave(pick === 'back', note);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Check power restoration"
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" onClick={save} disabled={sent} data-autofocus>Save check</button>
      </>}
    >
      <dl className="pv-facts confirm-facts assign__ids">
        <dt>Cooler</dt><dd><span className="mono">{cooler.id}</span> · {cooler.shop}, {cooler.area}</dd>
        <dt>Rep found</dt><dd>{req.findings?.detail ?? '—'}</dd>
        <dt>Shop</dt><dd>{cooler.owner}</dd>
      </dl>
      <fieldset className="status-pick">
        <legend className="small muted">Call the shop or check the sensor</legend>
        <label className="check-row"><input type="radio" name="power-check" checked={pick === 'back'} onChange={() => { setPick('back'); setErr(''); }} /> Power is back and the cooler is cold</label>
        <label className="check-row"><input type="radio" name="power-check" checked={pick === 'off'} onChange={() => { setPick('off'); setErr(''); }} /> Still no power</label>
        {err && <p className="field-error" role="alert">{err}</p>}
      </fieldset>
      <div className="field">
        <label htmlFor="pc-note">Note <span className="muted">(optional)</span></label>
        <textarea id="pc-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Owner says power came back at 11:00, drinks cold" />
      </div>
      <p className="small muted">{pick === 'off' ? 'Nothing closes. Check again later.' : 'When power is back, close the problem as the next step.'}</p>
    </Modal>
  );
}
