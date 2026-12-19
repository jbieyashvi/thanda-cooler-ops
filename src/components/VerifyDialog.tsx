import { useState } from 'react';
import { Radio, ShieldCheck } from 'lucide-react';
import { Modal, KV } from './ui';
import { useStore } from '../state/store';
import { fmtDateTime } from '../data/time';
import { doneAt, PROOF_FRESH_HOURS } from '../data/derive';
import type { Cooler, Issue, ServiceRequest } from '../data/types';

/**
 * Verify cooling: get fresh proof it is cold, taken after the repair was reported done.
 * "Technician says fixed" is not proof: a sensor reading (smart) or a rep check on site (basic) is.
 * This only records the result. Closing (or reopening) is its own next step, with its own confirmation.
 */
export function VerifyDialog({ open, issue, cooler, req, onClose }: { open: boolean; issue: Issue; cooler: Cooler; req?: ServiceRequest; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  // Demo stand-in for the real reading: what the sensor or the rep will find.
  const [result, setResult] = useState<'cold' | 'warm'>('cold');
  if (!open || !req) return null;
  const smart = cooler.type === 'Smart' && cooler.condition !== 'no_signal';
  const record = () => {
    const ok = result === 'cold';
    if (smart) dispatch({ type: 'SENSOR_CHECK', issueId: issue.id, ok });
    else dispatch({ type: 'REP_VERIFY', issueId: issue.id, by: cooler.rep, ok });
    toast(ok ? `${smart ? 'Sensor reads 5.1°C' : `${cooler.rep} found it cold`} · ready to close` : `${smart ? 'Sensor still 11.4°C' : `${cooler.rep} found it still not cold`} · reopen it`, ok ? 'success' : 'warning');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Verify resolution"
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" onClick={record} data-autofocus>{smart ? 'Read sensor now' : 'Record rep check'}</button>
      </>}
    >
      <KV items={[
        ['Cooler', `${cooler.id} · ${cooler.shop}`],
        ['Repair outcome', req.outcome ?? 'Not reported'],
        ['Reported done', fmtDateTime(doneAt(req))],
        ['Proof needed', smart ? `A sensor reading below 8°C, taken after the repair (good for ${PROOF_FRESH_HOURS}h)` : `Rep ${cooler.rep} checks it on site, after the repair (good for ${PROOF_FRESH_HOURS}h)`],
      ]} />
      <fieldset className="status-pick">
        <legend className="small muted"><span className="demo-box__tag">Demo</span> {smart ? 'What the sensor will read' : 'What the rep will find'}</legend>
        <label className="check-row"><input type="radio" name="verify-result" checked={result === 'cold'} onChange={() => setResult('cold')} /> Cold again</label>
        <label className="check-row"><input type="radio" name="verify-result" checked={result === 'warm'} onChange={() => setResult('warm')} /> Still not cold</label>
      </fieldset>
      <p className="verif">{smart ? <Radio size={16} aria-hidden /> : <ShieldCheck size={16} aria-hidden />} This records the check only. You close or reopen it as the next step.</p>
    </Modal>
  );
}
