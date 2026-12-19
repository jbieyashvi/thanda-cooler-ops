import { useState } from 'react';
import { Phone, ArrowRight, MessageSquare } from 'lucide-react';
import { useStore } from '../state/store';
import { useCooler } from '../state/selectors';
import { useRoute, setQuery, navigate } from '../state/router';
import { fmtDateTime, daysSince } from '../data/time';
import { visitPlanText, coolerNow, basicCheckDue, lastVerified } from '../data/derive';
import { Drawer, SimTag } from './ui';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';

/** S4 (smart) / S5 (unknown condition) cooler detail drawer. Opened from any page via ?cooler=ID. */
export function CoolerDrawer() {
  const { query } = useRoute();
  const id = query.get('cooler');
  const v = useCooler(id);
  const { state, dispatch, toast } = useStore();
  const [complaint, setComplaint] = useState<string | null>(null);
  const [complaintErr, setComplaintErr] = useState('');
  const close = () => setQuery({ cooler: null });
  if (!v) return null;
  const c = v.cooler;
  const issue = v.issue;
  const req = v.request;
  const smart = c.type === 'Smart';
  const sig = coolerSignal(c);
  // We can't see it: smart with no signal or no power, or basic and not checked for a long time.
  const unknown = basicCheckDue(c) || c.condition === 'no_signal' || c.condition === 'switched_off';

  const requestInspection = () => {
    let issueId = issue?.id;
    if (!issueId) {
      issueId = `ISS-${c.id.slice(3)}`;
      if (state.issues.some((i) => i.id === issueId)) issueId = `${issueId}-${state.issues.filter((i) => i.coolerId === c.id).length + 1}`;
      dispatch({
        type: 'CREATE_ISSUE',
        issue: {
          id: issueId,
          coolerId: c.id,
          title: c.condition === 'no_signal' ? 'Sensor not sending. Someone needs to check.' : "Can't see this cooler. Someone needs to check.",
          category: c.condition === 'no_signal' ? 'no_signal' : 'condition_unknown',
          confirmation: 'unverified',
          source: 'Manager request',
          detail: c.type === 'Basic' ? `Basic cooler not visited for ${daysSince(c.lastVisit)} days.` : `No sensor data since ${c.lastSignal ? fmtDateTime(c.lastSignal) : 'unknown'}.`,
        },
      });
    }
    dispatch({ type: 'SAVE_DRAFT', issueId, draft: { actionType: 'inspection' } });
    // The manager asks; assigning the rep is the service desk's job. Stay in the manager view.
    if (state.role !== 'desk') {
      toast('Inspection requested. Service desk will send the rep.', 'success');
      setQuery({ cooler: null });
      return;
    }
    navigate(`issues/${issueId}/act?step=assign&from=cooler`);
  };

  // The helpline is the service desk. A shop calls; the desk writes one line and it becomes a problem.
  const logComplaint = () => {
    const text = (complaint ?? '').trim();
    if (text.length < 3) { setComplaintErr('Write what the shop said.'); return; }
    let issueId = issue?.id ?? `ISS-${c.id.slice(3)}`;
    if (!issue && state.issues.some((i) => i.id === issueId)) issueId = `${issueId}-${state.issues.filter((i) => i.coolerId === c.id).length + 1}`;
    dispatch({ type: 'LOG_COMPLAINT', coolerId: c.id, issueId, text });
    toast(issue ? 'Added to the open problem' : 'Complaint saved as a new problem', 'success');
    setComplaint(null);
    setComplaintErr('');
    // Stay where you are: the new problem opens in its own panel, ready to send.
    setQuery({ cooler: null, problem: issueId });
  };
  const desk = state.role === 'desk';
  // Desk works the problem in its own panel; the manager gets the full page.
  const openProblem = (iid: string) => (desk ? setQuery({ cooler: null, problem: iid }) : navigate(`issues/${iid}`));

  const happening = coolerNow(c);
  const late = !!req && v.overdue && !/late/i.test(v.nextAction);
  const whoOn = req
    ? `${req.assignee} · ${req.scheduleConfirmed ? visitPlanText(req) : 'no visit time yet'}`
    : issue
      ? state.role === 'manager' ? 'Nobody yet · Service desk will assign' : 'Nobody yet'
      : null;

  const primary =
    req
      ? { label: req.actionType === 'technician' ? 'See the repair' : 'See the job', onClick: () => openProblem(issue!.id) }
      : unknown && state.role === 'manager'
        ? (issue ? { label: 'See the problem', onClick: () => navigate(`issues/${issue.id}`) } : { label: 'Request inspection', onClick: requestInspection })
      : unknown
        ? { label: 'Request inspection', onClick: requestInspection }
        : issue
          ? { label: 'See the problem', onClick: () => openProblem(issue.id) }
          : null;
  // The button already says it — don't repeat the same words above it.
  // Unassigned work is the desk's next step, not the manager's.
  const showNext = v.nextAction !== primary?.label && !(state.role === 'manager' && !req);

  return (
    <Drawer
      open
      onClose={close}
      label={`Cooler ${c.id} details`}
      title={
        <div className="drawer__ident">
          <CoolerGlyph kind={sig.kind} state={sig.state} size={36} title={sig.detail} />
          <div>
            <h2 className="drawer__h">{c.shop}</h2>
            <div className="drawer__eyebrow">
              <span className="mono">{c.id}</span> · {c.area} {c.simulated && <SimTag />}
            </div>
          </div>
        </div>
      }
      footer={<DrawerActions idle={smart ? 'Nothing to do. Sensor says it is cold.' : `Nothing to do. Rep checked it ${daysSince(lastVerified(c))} days ago.`} primary={primary} secondary={issue && !req && unknown && state.role !== 'manager' ? { label: 'See the problem', onClick: () => openProblem(issue.id) } : null} />}
    >
      <section className={`dsimple dsimple--${happening.tone}`} aria-label="What is happening">
        <div className="label-sm">What is happening</div>
        <p className="dsimple__main">{happening.text}</p>
        <p className="dsimple__sub">{happening.sub}</p>
        {issue?.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
      </section>

      {whoOn && (
        <section className="dsimple" aria-label="Who is on it">
          <div className="label-sm">Who is on it</div>
          <p className={`dsimple__line ${req ? '' : 'text-warning'}`}>{whoOn}</p>
          {late && <p className="dsimple__sub text-critical">Late · over 2 days</p>}
        </section>
      )}

      {showNext && <section className="dsimple" aria-label="What to do next">
        <div className="label-sm">What to do next</div>
        <p className="dsimple__line next-action"><ArrowRight size={16} aria-hidden /> <strong>{v.nextAction}</strong></p>
      </section>}

      {desk && (complaint === null ? (
        <button className="btn btn--sm complain-btn" onClick={() => setComplaint('')}><MessageSquare size={14} aria-hidden /> Shop complained</button>
      ) : (
        <section className="dsimple complain" aria-label="Log a shop complaint">
          <label className="label-sm" htmlFor="complaint-text">What did the shop say?</label>
          <textarea id="complaint-text" rows={2} autoFocus value={complaint} placeholder="e.g. Cooler not cold since morning" onChange={(e) => { setComplaint(e.target.value); setComplaintErr(''); }} aria-invalid={!!complaintErr} aria-describedby={complaintErr ? 'complaint-err' : undefined} />
          {complaintErr && <p id="complaint-err" className="field-error">{complaintErr}</p>}
          <div className="complain__row">
            <button className="btn btn--sm" onClick={() => { setComplaint(null); setComplaintErr(''); }}>Cancel</button>
            <button className="btn btn--sm btn--primary" onClick={logComplaint}>Save complaint</button>
          </div>
        </section>
      ))}

      <p className="dsimple__contact">
        <Phone size={13} aria-hidden /> Shop owner {c.owner} ({c.contactPref === 'whatsapp' ? 'WhatsApp' : c.contactPref === 'sms' ? 'SMS' : c.contactPref === 'call' ? 'phone' : 'no updates'}) · Rep {c.rep}
      </p>
    </Drawer>
  );
}


function DrawerActions({ idle, primary, secondary }: { idle: string; primary: { label: string; onClick: () => void } | null; secondary: { label: string; onClick: () => void } | null }) {
  return (
    <>
      {secondary && <button className="btn" onClick={secondary.onClick}>{secondary.label}</button>}
      {primary && (
        <button className="btn btn--primary" onClick={primary.onClick} data-autofocus>
          {primary.label} <ArrowRight size={16} aria-hidden />
        </button>
      )}
      {!primary && !secondary && <span className="muted small">{idle}</span>}
    </>
  );
}
