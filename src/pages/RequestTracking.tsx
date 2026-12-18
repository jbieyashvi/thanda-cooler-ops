import { CoolerTag } from '../components/CoolerGlyph';
import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertTriangle, MessageSquare, Smartphone, ShieldCheck, Clock } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { ACTION_LABEL, issueAgeHours, isRepairOverdue, nextUpdateDue, windowText, visitPlanText, TARGET_HOURS, stageLabel } from '../data/derive';
import { fmtDateTime, fmtDuration, hoursSince } from '../data/time';
import { MESSAGE_KIND_LABEL } from '../data/messages';
import { Card, KV, SlaBar, Stepper, Timeline, Callout, Badge, StageBadge, Modal, EmptyState } from '../components/ui';

/** A5 — confirmation and tracking. */
export function RequestTracking({ requestId }: { requestId: string }) {
  const { state, dispatch, toast } = useStore();
  const { query } = useRoute();
  const req = state.requests.find((r) => r.id === requestId);
  const [escOpen, setEscOpen] = useState(false);
  useEffect(() => {
    if (query.get('escalate') === '1' && req && req.stage !== 'closed') setEscOpen(true);
  }, [query, req]);

  if (!req) return <div className="page"><EmptyState title="Request not found" body={`${requestId} is not in this demo.`} action={<a className="btn" href="#/requests">Back to service requests</a>} /></div>;
  const issue = state.issues.find((i) => i.id === req.issueId)!;
  const cooler = state.coolers.find((c) => c.id === req.coolerId)!;
  const age = issueAgeHours(issue);
  const overdue = isRepairOverdue(req, issue);
  const due = nextUpdateDue(req);
  const isNew = query.get('new') === '1';
  const msgs = state.messages.filter((m) => m.requestId === req.id);
  const closed = req.stage === 'closed';
  const duePassed = due ? hoursSince(due.at) > 0 : false;
  const closeEsc = () => {
    setEscOpen(false);
    if (query.get('escalate')) setQuery({ escalate: null });
  };

  return (
    <div className="page">
      <button className="back-link" onClick={() => navigate(`issues/${issue.id}`)}><ArrowLeft size={14} aria-hidden /> {issue.id}</button>
      {isNew && (
        <div className="confirm-banner" role="status">
          <CheckCircle2 size={20} aria-hidden />
          <div>
            <strong>Request created · <span className="mono">{req.id}</span></strong>
            <div>
              Sent to {req.assignee}. {req.scheduleConfirmed ? 'Visit confirmed.' : 'The visit is not confirmed yet — it shows as “awaiting schedule” until the team books a slot.'}
              {req.shopkeeperPref === 'whatsapp' || req.shopkeeperPref === 'sms' ? ' The shopkeeper has been sent an acknowledgement with this reference (simulated).' : ''}
            </div>
          </div>
          <button className="icon-btn" aria-label="Dismiss" onClick={() => setQuery({ new: null })}>×</button>
        </div>
      )}
      <div className="page-head">
        <div>
          <div className="eyebrow">{ACTION_LABEL[req.actionType]} · <span className="mono">{issue.id}</span></div>
          <h1><span className="mono">{req.id}</span> · {cooler.shop}</h1>
          <p className="page-head__sub"><CoolerTag c={cooler} /> · {cooler.id} · {cooler.area}, {cooler.city}</p>
        </div>
        <div className="page-head__actions">
          {!closed && req.actionType === 'technician' && (
            <button className={`btn ${overdue ? 'btn--danger' : ''}`} onClick={() => setEscOpen(true)}>Escalate</button>
          )}
          {req.stage === 'awaiting_verification' && <a className="btn btn--primary" href={`#/flows/w4?issue=${issue.id}`}>Verify and close</a>}
        </div>
      </div>

      {overdue && (
        <Callout tone="critical" icon={<Clock size={16} />} title={`Overdue — ${fmtDuration(age)} since first report (target ${TARGET_HOURS}h, ${fmtDuration(age - TARGET_HOURS)} over)`}>
          {req.scheduleConfirmed
            ? `The confirmed visit (${windowText(req)}) has not resulted in a completed repair.`
            : `${req.team} has not confirmed a slot. The requested window (${windowText(req)}) passed without a booking.`}
          {req.escalations.length > 0 ? ` Escalated ${req.escalations.length}× — last to ${req.escalations[req.escalations.length - 1].to} ${fmtDateTime(req.escalations[req.escalations.length - 1].at)}.` : ' Not escalated yet.'}
        </Callout>
      )}

      <Card>
        <Stepper stage={req.stage} />
        <div className="track-grid">
          <div>
            <div className="label-sm">Current stage</div>
            <div className="track-val"><StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} /></div>
          </div>
          <div>
            <div className="label-sm">Responsible team</div>
            <div className="track-val">{req.team}</div>
            <div className="small muted">{req.assignee}</div>
          </div>
          <div>
            <div className="label-sm">Visit</div>
            <div className="track-val">
              {req.scheduleConfirmed ? visitPlanText(req) : <><Badge tone="warning">Awaiting schedule</Badge></>}
            </div>
            {!req.scheduleConfirmed && <div className="small muted">Requested {windowText(req)} — not booked</div>}
          </div>
          <div>
            <div className="label-sm">Next update due</div>
            <div className={`track-val ${duePassed && !closed ? 'text-critical' : ''}`}>{due ? fmtDateTime(due.at) : closed ? 'None — closed' : '—'}</div>
            {due && <div className="small muted">{due.label}{duePassed ? ' · late' : ''}</div>}
          </div>
        </div>
        <div className="track-sla">
          <div className="label-sm">48-hour target (from first report {fmtDateTime(issue.reportedAt)})</div>
          <SlaBar hours={age} closed={closed} />
        </div>
      </Card>

      <div className="grid-main">
        <Card title="Timeline" subtitle="Every status change with who made it and when.">
          <Timeline events={req.events} />
        </Card>
        <div className="stack">
          <Card title="Request details">
            <KV
              items={[
                ['Priority', req.priority + (req.escalations.length ? ' · escalated' : '')],
                ['Reason', req.reason || '—'],
                ['Notes', req.notes || '—'],
                ['Created', `${fmtDateTime(req.createdAt)} · ${req.createdBy}`],
                ...(req.outcome ? [['Reported outcome', req.outcome] as [string, string]] : []),
              ]}
            />
          </Card>

          <Card title="Shopkeeper updates" subtitle={req.shopkeeperPref === 'none' ? 'Shopkeeper opted out of updates.' : `Via ${req.shopkeeperPref === 'whatsapp' ? 'WhatsApp' : req.shopkeeperPref === 'sms' ? 'SMS' : 'phone call by rep'} (simulated)`}>
            {msgs.length === 0 ? (
              <p className="small muted">No messages sent.{req.shopkeeperPref === 'call' ? ' Rep calls the shopkeeper instead.' : ''}</p>
            ) : (
              <ul className="msg-list">
                {msgs.map((m) => (
                  <li key={m.id}><MessageSquare size={14} aria-hidden /> {m.fromShop ? 'Shopkeeper replied' : MESSAGE_KIND_LABEL[m.kind]} <span className="muted small">· {fmtDateTime(m.at)}</span></li>
                ))}
              </ul>
            )}
            <a className="btn btn--sm" href={`#/flows/w3?request=${req.id}`}>Preview messages (W3)</a>
          </Card>

          {!closed && (
            <div className="proto-box">
              <span className="proto-box__tag">Prototype controls · simulate the assignee</span>
              <p className="small muted">These stand in for actions taken by the partner or rep in their own systems.</p>
              <div className="proto-box__actions">
                {req.actionType === 'technician' && req.stage === 'assigned' && (
                  <button className="btn btn--sm" onClick={() => { dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: req.team }); toast('Partner confirmed the visit slot', 'success'); }}>Partner confirms slot</button>
                )}
                {req.actionType !== 'technician' && req.stage === 'assigned' && (
                  <button className="btn btn--sm" onClick={() => { dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: req.assignee }); toast(`${req.assignee} added the visit to their route`, 'success'); }}>Rep adds to route</button>
                )}
                {req.stage === 'scheduled' && (
                  <button className="btn btn--sm" onClick={() => dispatch({ type: 'START_WORK', requestId: req.id })}>{req.actionType === 'technician' ? 'Technician arrives' : 'Rep arrives'}</button>
                )}
                {req.actionType === 'technician' && req.stage === 'in_progress' && (
                  <button className="btn btn--sm" onClick={() => dispatch({ type: 'TECH_DONE', requestId: req.id, outcome: 'Compressor relay replaced; cooling restored on site.' })}>Technician reports done</button>
                )}
                {req.actionType === 'inspection' && req.stage !== 'awaiting_verification' && (
                  <a className="btn btn--sm" href={`#/flows/w2?request=${req.id}`}><Smartphone size={14} aria-hidden /> Open field app (W2)</a>
                )}
                {req.stage === 'awaiting_verification' && <span className="small"><ShieldCheck size={14} aria-hidden /> Waiting for verification — not closed automatically.</span>}
              </div>
            </div>
          )}
        </div>
      </div>

      <EscalateModal open={escOpen} onClose={closeEsc} requestId={req.id} stage={stageLabel(req.stage)} overdue={overdue} onDone={(to) => { closeEsc(); toast(`${req.id} escalated to ${to}`, 'warning'); }} dispatch={dispatch} />
    </div>
  );
}

function EscalateModal({ open, onClose, requestId, stage, overdue, onDone, dispatch }: { open: boolean; onClose: () => void; requestId: string; stage: string; overdue: boolean; onDone: (to: string) => void; dispatch: ReturnType<typeof useStore>['dispatch'] }) {
  const [to, setTo] = useState('CoolServe zonal supervisor');
  const [reason, setReason] = useState(overdue ? 'Past 48-hour target with no confirmed visit' : '');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setReason(overdue ? 'Past 48-hour target with no confirmed visit' : '');
      setErr('');
    }
  }, [open, overdue]);
  const submit = () => {
    if (!reason) {
      setErr('Choose a reason.');
      return;
    }
    dispatch({ type: 'ESCALATE', requestId, to, reason, note });
    onDone(to);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Escalate ${requestId}`}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn--danger" onClick={submit}><AlertTriangle size={16} aria-hidden /> Escalate</button>
        </>
      }
    >
      <p className="small muted">Current stage: {stage}. Escalating raises priority to High and keeps the same request — no new request is created.</p>
      <div className="field">
        <label htmlFor="esc-to">Escalate to</label>
        <select id="esc-to" value={to} onChange={(e) => setTo(e.target.value)}>
          <option>CoolServe zonal supervisor</option>
          <option>Thanda regional service manager</option>
          <option>Zonal sales manager</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="esc-reason">Reason <span className="req">*</span></label>
        <select id="esc-reason" value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'esc-err' : undefined}>
          <option value="">Select a reason</option>
          <option>Past 48-hour target with no confirmed visit</option>
          <option>Missed confirmed visit</option>
          <option>Repeat fault after repair</option>
          <option>High-value outlet losing sales</option>
        </select>
        {err && <p className="field-error" id="esc-err">{err}</p>}
      </div>
      <div className="field">
        <label htmlFor="esc-note">Note <span className="muted">(optional)</span></label>
        <textarea id="esc-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Shop selling warm stock since 14 Dec; please confirm a slot today." />
      </div>
      <Callout tone="neutral">If the shopkeeper gets updates, they receive a delay message with the same reference (simulated).</Callout>
    </Modal>
  );
}
