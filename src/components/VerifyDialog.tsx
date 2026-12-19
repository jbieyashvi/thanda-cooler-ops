import { useState } from 'react';
import { Radio, ShieldCheck } from 'lucide-react';
import { Modal, KV } from './ui';
import { useStore } from '../state/store';
import { fmtDateTime } from '../data/time';
import type { Cooler, Issue, ServiceRequest } from '../data/types';

/**
 * Close only after proof the cooler is cold again. "Technician says fixed" is not proof:
 * a sensor reading (smart) or a rep check on site (basic) is. Only the service desk closes.
 */
export function VerifyDialog({ open, issue, cooler, req, onClose }: { open: boolean; issue: Issue; cooler: Cooler; req?: ServiceRequest; onClose: () => void }) {
  const { state, dispatch, toast } = useStore();
  const [sure, setSure] = useState(false);
  const [tellShop, setTellShop] = useState(true);
  const [err, setErr] = useState('');
  if (!open) return null;

  const insp = state.requests.filter((r) => r.issueId === issue.id && r.inspection?.cooling === 'cold').map((r) => r.inspection!).pop();
  const proof = issue.verification
    ? { what: issue.verification.detail, source: `${issue.verification.source} · ${fmtDateTime(issue.verification.at)}` }
    : insp
      ? { what: `${insp.by}: cold on site`, source: `Rep inspection · ${fmtDateTime(insp.at)}` }
      : null;
  const smart = cooler.type === 'Smart';
  const canMsg = cooler.contactPref === 'whatsapp' || cooler.contactPref === 'sms';
  const done = () => { setSure(false); setErr(''); onClose(); };

  const closeIt = () => {
    if (!proof) { setErr(smart ? 'Check the sensor first. You cannot close without proof it is cold.' : 'A rep must check it on site first. You cannot close without proof it is cold.'); return; }
    if (!sure) { setErr('Tick the box to confirm the cooler is cold again.'); return; }
    dispatch({ type: 'CLOSE_ISSUE', issueId: issue.id, followUp: null, note: '', tellShop: canMsg && tellShop });
    toast(`${issue.id} closed after verification`, 'success');
    done();
  };
  const notFixed = () => {
    dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: proof ? 'Not cold after repair' : 'Verification asked for another check' });
    toast('Problem open again · choose the next step', 'warning');
    done();
  };

  return (
    <Modal
      open
      onClose={done}
      title="Verify cooling, then close"
      footer={<>
        <button className="btn" onClick={notFixed}>{proof ? 'Not fixed · reopen' : 'Request another check'}</button>
        <button className="btn btn--primary" onClick={closeIt} aria-disabled={!proof || !sure} aria-describedby={err ? 'verify-err' : undefined}>Close problem</button>
      </>}
    >
      <KV items={[
        ['Cooler', `${cooler.id} · ${cooler.shop}`],
        ['Repair outcome', req?.outcome ?? 'Not reported'],
        ['Latest evidence', proof ? proof.what : 'None yet'],
        ['Verified by', proof ? proof.source : smart ? 'Not yet · check the sensor' : 'Not yet · needs a rep check'],
      ]} />
      {!proof && (
        <div className="verify-get">
          {smart ? (
            <button className="btn btn--sm" onClick={() => { dispatch({ type: 'SENSOR_CHECK', issueId: issue.id }); setErr(''); }}><Radio size={14} aria-hidden /> Check sensor reading</button>
          ) : (
            <>
              <p className="small muted">No sensor. Rep {cooler.rep} must check it is cold.</p>
              <button className="btn btn--sm" onClick={() => { dispatch({ type: 'REP_VERIFY', issueId: issue.id, by: cooler.rep }); setErr(''); }}><span className="demo-box__tag">Demo</span> Rep checks on site</button>
            </>
          )}
        </div>
      )}
      {proof && <p className="verif"><ShieldCheck size={16} aria-hidden /> Proof it is cold: {proof.source}</p>}
      <label className="check-row">
        <input type="checkbox" checked={sure} disabled={!proof} onChange={(e) => { setSure(e.target.checked); setErr(''); }} /> I confirm the cooler is cold again
      </label>
      {canMsg && proof && (
        <label className="check-row">
          <input type="checkbox" checked={tellShop} onChange={(e) => setTellShop(e.target.checked)} /> Tell the shop it is fixed ({cooler.contactPref === 'sms' ? 'SMS' : 'WhatsApp'})
        </label>
      )}
      <p className="small muted">Only the service desk closes. “Technician says fixed” is not enough.</p>
      {err && <p id="verify-err" className="field-error" role="alert">{err}</p>}
    </Modal>
  );
}
