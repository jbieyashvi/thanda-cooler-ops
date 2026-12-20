import { CoolerTag } from '../components/CoolerGlyph';
import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertTriangle, MessageSquare, Smartphone, ShieldCheck, Clock } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { ACTION_LABEL, issueAgeHours, isRepairOverdue, nextUpdateDue, windowText, visitPlanText, TARGET_HOURS, stageLabel } from '../data/derive';
import { fmtDateTime, fmtDuration, hoursSince } from '../data/time';
import { MESSAGE_KIND_LABEL } from '../data/messages';
import { Card, KV, SlaBar, Stepper, Timeline, Callout, Badge, StageBadge, Modal, EmptyState } from '../components/ui';
import { DeskOnly } from '../components/Role';

/** A5 — confirmation and tracking. */
export function RequestTracking({ requestId }: { requestId: string }) {
  const { state, dispatch, toast } = useStore();
  const { query } = useRoute();
  const req = state.requests.find((r) => r.id === requestId);
  const [escOpen, setEscOpen] = useState(false);
  useEffect(() => {
    if (query.get('escalate') === '1' && req && req.stage !== 'closed') setEscOpen(true);
  }, [query, req]);

  if (!req) return <div className="page"><EmptyState title="Job not found" body={`${requestId} is not in this demo.`} action={<a className="btn" href="#/requests">Back to service requests</a>} /></div>;
  const issue = state.issues.find((i) => i.id === req.issueId)!;
  const cooler = state.coolers.find((c) => c.id === req.coolerId)!;
  const age = issueAgeHours(issue);
  const overdue = isRepairOverdue(req, issue);
  const due = nextUpdateDue(req);
  const isNew = query.get('new') === '1';
  const msgs = state.messages.filter((m) => m.requestId === req.id || (m.issueId === req.issueId && !m.requestId));
  const closed = req.stage === 'closed';
  const duePassed = due ? hoursSince(due.at) > 0 : false;
  const closeEsc = () => {
    setEscOpen(false);
    if (query.get('escalate')) setQuery({ escalate: null });
  };

  return (
    <div className="page">
      <button className="back-link" onClick={() => navigate(state.role === 'desk' ? `issues?problem=${issue.id}` : `issues/${issue.id}`)}><ArrowLeft size={14} aria-hidden /> {state.role === 'desk' ? 'Back to problems' : issue.id}</button>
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
            <button className={`btn ${overdue ? 'btn--danger' : ''}`} onClick={() => setEscOpen(true)}>Tell a senior</button>
          )}
          {req.stage === 'awaiting_verification' && <DeskOnly what="check it is cold and close it"><a className="btn btn--primary" href={`#/issues?problem=${issue.id}`}>Verify resolution</a></DeskOnly>}
        </div>
      </div>

      {overdue && (
        <Callout tone="critical" icon={<Clock size={16} />} title={`Late — ${fmtDuration(age)} since the shop first told us (should be 2 days, now ${fmtDuration(age - TARGET_HOURS)} over)`}>
          {req.scheduleConfirmed
            ? `The visit (${windowText(req)}) happened but the cooler is still not fixed.`
            : `${req.team} never gave a visit time. The day we asked for (${windowText(req)}) has passed.`}
          {req.escalations.length > 0 ? ` Told a senior ${req.escalations.length}× — last to ${req.escalations[req.escalations.length - 1].to} ${fmtDateTime(req.escalations[req.escalations.length - 1].at)}.` : ' No senior told yet.'}
        </Callout>
      )}

      <Card>
        <Stepper stage={req.stage} />
        <div className="track-grid">
          <div>
            <div className="label-sm">Where it is now</div>
            <div className="track-val"><StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} /></div>
          </div>
          <div>
            <div className="label-sm">Team</div>
            <div className="track-val">{req.team}</div>
            <div className="small muted">{req.assignee}</div>
          </div>
          <div>
            <div className="label-sm">Visit</div>
            <div className="track-val">
              {req.scheduleConfirmed ? visitPlanText(req) : <><Badge tone="warning">No visit time yet</Badge></>}
            </div>
            {!req.scheduleConfirmed && <div className="small muted">Requested {windowText(req)} — not booked</div>}
          </div>
          <div>
            <div className="label-sm">Waiting for</div>
            <div className={`track-val ${duePassed && !closed ? 'text-critical' : ''}`}>{due ? due.label : closed ? 'Nothing — closed' : '—'}</div>
            {due && <div className={`small ${duePassed ? 'text-critical' : 'muted'}`}>{duePassed ? `${fmtDuration(hoursSince(due.at))} late` : `by ${fmtDateTime(due.at)}`}</div>}
          </div>
        </div>
        <div className="track-sla">
          <div className="label-sm">48-hour target (from first report {fmtDateTime(issue.reportedAt)})</div>
          <SlaBar hours={age} closed={closed} />
        </div>
      </Card>

      <div className="grid-main">
        <Card title="What happened so far" subtitle="Every change, who did it and when.">
          <Timeline events={req.events} />
        </Card>
        <div className="stack">
          <Card title="Job details">
            <KV
              items={[
                ['How urgent', (req.priority === 'High' ? 'Urgent' : req.priority === 'Low' ? 'Not urgent' : 'Normal') + (req.escalations.length ? ' · senior told' : '')],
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
            <a className="btn btn--sm" href={`#/issues?problem=${req.issueId}`}>View messages</a>
          </Card>

          {!closed && state.role === 'desk' && (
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
                {req.stage === 'awaiting_verification' && <span className="small"><ShieldCheck size={14} aria-hidden /> Waiting for someone to check it is cold — not closed on its own.</span>}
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
  const [reason, setReason] = useState(overdue ? 'Over 2 days and no visit time fixed' : '');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setReason(overdue ? 'Over 2 days and no visit time fixed' : '');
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
      title={`Tell a senior about ${requestId}`}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn--danger" onClick={submit}><AlertTriangle size={16} aria-hidden /> Tell a senior</button>
        </>
      }
    >
      <p className="small muted">Current stage: {stage}. This makes the job urgent. It is the same job — no new job is made.</p>
      <div className="field">
        <label htmlFor="esc-to">Tell who?</label>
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
          <option>Over 2 days and no visit time fixed</option>
          <option>Did not come at the fixed time</option>
          <option>Broke again after repair</option>
          <option>Big shop losing sales</option>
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
