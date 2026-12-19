import { useEffect, useRef, useState } from 'react';
import { Phone, ArrowRight, MessageSquare } from 'lucide-react';
import { useStore } from '../state/store';
import { useCooler } from '../state/selectors';
import { useRoute, setQuery, navigate } from '../state/router';
import { fmtDateTime, daysSince } from '../data/time';
import { visitPlanText, coolerNow, basicCheckDue, lastVerified, stageLabel } from '../data/derive';
import { Drawer, SimTag, PriorityBadge } from './ui';
import { NextChip, nextStep } from './NextChip';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';
import { useProblemView, DrawerFoot } from './ProblemView';
import { ConfirmDialog, type ConfirmSpec } from './ConfirmDialog';

/**
 * S4 (smart) / S5 (unknown condition) cooler detail drawer. Opened from any page via ?cooler=ID.
 * ?panel=repair swaps the same panel to the repair (problem) view: one drawer, a back button, no page change.
 */
export function CoolerDrawer() {
  const { query } = useRoute();
  const id = query.get('cooler');
  const v = useCooler(id);
  const { state, dispatch, toast } = useStore();
  const [complaint, setComplaint] = useState<string | null>(null);
  const [complaintErr, setComplaintErr] = useState('');
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);
  const close = () => setQuery({ cooler: null, panel: null });
  const pv = useProblemView(v?.issue?.id);
  const repair = query.get('panel') === 'repair' && !!pv;
  const view = repair ? 'repair' : 'cooler';
  // Slide forward into the repair, back to the cooler; then put focus where the eye goes.
  const lastView = useRef(view);
  const dir = view === 'repair' || lastView.current !== 'repair' ? 'fwd' : 'back';
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    const t = setTimeout(() => {
      const panel = document.querySelector<HTMLElement>('.drawer');
      (panel?.querySelector<HTMLElement>(view === 'repair' ? '[data-view-focus]' : '[data-repair-open]') ?? panel?.querySelector<HTMLElement>('[data-autofocus]'))?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [view]);
  if (!v) return null;
  const c = v.cooler;
  const issue = v.issue;
  const req = v.request;
  const smart = c.type === 'Smart';
  const sig = coolerSignal(c);
  // We can't see it: smart with no signal or no power, or basic and not checked for a long time.
  const unknown = basicCheckDue(c) || c.condition === 'no_signal' || c.condition === 'switched_off';

  // The manager reviews the ask first; the service desk goes on to the assign step, which is its own review.
  const requestInspection = () => {
    if (state.role === 'desk') { doRequestInspection(''); return; }
    const why = c.condition === 'no_signal' ? 'Sensor is not sending' : c.condition === 'switched_off' ? 'No power reported' : `No sensor · last visit ${daysSince(c.lastVisit)} days ago`;
    setConfirm({
      title: 'Request an inspection?',
      intro: 'The service desk sends the rep to check this cooler on site. You will see it in the queue as asked.',
      facts: [['Shop', `${c.shop} · ${c.area}`], ['Cooler', `${c.id} · ${c.type}`], ['Why', why], ['Rep', c.rep]],
      note: { label: 'Note for the service desk', placeholder: 'e.g. Shop owner said it smells of burning' },
      ok: 'Request inspection',
      run: doRequestInspection,
    });
  };
  const doRequestInspection = (note: string) => {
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
    dispatch({ type: 'SAVE_DRAFT', issueId, draft: { actionType: 'inspection', ...(note ? { notes: note } : {}) } });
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
    // Stay in this panel: the new problem opens as the repair view, ready to send.
    setQuery({ panel: 'repair' });
  };
  const desk = state.role === 'desk';
  // Both roles see the repair inside this same panel.
  const openProblem = () => setQuery({ panel: 'repair' });

  const happening = coolerNow(c);
  const late = !!req && v.overdue && !/late/i.test(v.nextAction);
  const whoOn = req
    ? `${req.assignee} · ${req.scheduleConfirmed ? visitPlanText(req) : 'no visit time yet'}`
    : issue
      ? state.role === 'manager' ? 'Nobody yet · Service desk will assign' : 'Nobody yet'
      : null;

  const primary =
    req
      ? { label: req.actionType === 'technician' ? 'See repair details' : 'See job details', onClick: openProblem, repair: true }
      : unknown && state.role === 'manager'
        ? (issue ? { label: 'See problem details', onClick: openProblem, repair: true } : { label: 'Request inspection', onClick: requestInspection })
      : unknown
        ? { label: 'Request inspection', onClick: requestInspection }
        : issue
          ? { label: 'See problem details', onClick: openProblem, repair: true }
          : v.priority.level
            ? { label: 'Request inspection', onClick: requestInspection }
            : null;
  // The button already says it — don't repeat the same words above it.
  // Unassigned work is the desk's next step, not the manager's.
  // Next action: the same role-aware rule the queue and lists use.
  const step = v.priority.level ? nextStep(issue, c, state.requests, state.role, true) : null;
  const status = req ? stageLabel(req.stage) + (req.stage === 'assigned' && !req.scheduleConfirmed ? ' · visit time not confirmed' : '') : issue ? 'Open · not assigned yet' : 'No open problem';

  if (repair && pv) {
    return (
      <Drawer
        open
        onClose={close}
        view="repair"
        wide
        dir={dir}
        label={`Repair for cooler ${c.id}`}
        back={{ label: 'Back to cooler', onClick: () => setQuery({ panel: null }) }}
        title={
          <div>
            <h2 className="drawer__h">{c.shop}</h2>
            <div className="drawer__eyebrow"><span className="mono">{pv.issue.id}</span> · {pv.issue.source} · <span className="mono">{c.id}</span> {c.simulated && <SimTag />}</div>
            <p className="drawer-prio drawer-prio--head"><PriorityBadge level={v.priority.level} /> {v.priority.level && <b>{v.priority.reason}</b>}</p>
          </div>
        }
        footer={<DrawerFoot actions={pv.actions} idle="Nothing to do now." link={{ label: 'Open full page', onClick: () => navigate(`issues/${pv.issue.id}`) }} />}
      >
        {pv.body}
      </Drawer>
    );
  }

  return (
    <Drawer
      open
      onClose={close}
      view="cooler"
      dir={dir}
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
      footer={<DrawerActions idle={smart ? 'Nothing to do. Sensor says it is cold.' : `Nothing to do. Rep checked it ${daysSince(lastVerified(c))} days ago.`} primary={primary} secondary={issue && !req && unknown && state.role !== 'manager' ? { label: 'See problem details', onClick: openProblem, repair: true } : null} />}
    >
      <section className="dsimple" aria-label="Priority">
        <div className="label-sm">Priority</div>
        <p className="drawer-prio"><PriorityBadge level={v.priority.level} /> {v.priority.level && <b>{v.priority.reason}</b>}</p>
      </section>

      <section className={`dsimple dsimple--${happening.tone}`} aria-label="Condition">
        <div className="label-sm">Condition</div>
        <p className="dsimple__main">{happening.text}</p>
        <p className="dsimple__sub">{happening.sub}</p>
        <p className={`dsimple__sub ${v.freshness.stale ? 'text-warning' : ''}`}>Evidence: {v.freshness.text}</p>
        {issue?.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
      </section>

      {(whoOn || issue) && (
        <section className="dsimple" aria-label="Owner and status">
          <div className="label-sm">Owner · status</div>
          {whoOn && <p className={`dsimple__line ${req ? '' : 'text-warning'}`}>{whoOn}</p>}
          <p className="dsimple__sub">{status}</p>
          {late && <p className="dsimple__sub text-critical">Late · over 2 days</p>}
        </section>
      )}

      {step && <section className="dsimple" aria-label="Next action">
        <div className="label-sm">Next action</div>
        <p className="dsimple__line"><NextChip step={step} /></p>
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
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(null)} />
    </Drawer>
  );
}


type Act = { label: string; onClick: () => void; repair?: boolean };
function DrawerActions({ idle, primary, secondary }: { idle: string; primary: Act | null; secondary: Act | null }) {
  return (
    <>
      {secondary && <button className="btn" onClick={secondary.onClick} data-repair-open={secondary.repair || undefined}>{secondary.label}</button>}
      {primary && (
        <button className="btn btn--primary" onClick={primary.onClick} data-autofocus data-repair-open={primary.repair || undefined}>
          {primary.label} <ArrowRight size={16} aria-hidden />
        </button>
      )}
      {!primary && !secondary && <span className="muted small">{idle}</span>}
    </>
  );
}
