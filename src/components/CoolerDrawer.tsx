import { useEffect, useRef, useState } from 'react';
import { Phone, MessageSquare } from 'lucide-react';
import { useStore } from '../state/store';
import { useCooler } from '../state/selectors';
import { useRoute, setQuery, navigate } from '../state/router';
import { daysSince } from '../data/time';
import { visitPlanText, coolerNow, lastVerified, stageLabel } from '../data/derive';
import { Drawer, SimTag, PriorityBadge } from './ui';
import { NextChip } from './NextChip';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';
import { useProblemView, DrawerFoot } from './ProblemView';
import { useWorkActions } from './WorkActions';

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
  const close = () => setQuery({ cooler: null, panel: null });
  const pv = useProblemView(v?.issue?.id);
  const wa = useWorkActions(v?.cooler.id);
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
  // Owner, status and next action: the same shared workflow the tables and the repair view read.
  const w = wa?.work;
  const ownerLine = !w || w.stage === 'healthy' ? null
    : req && w.stage !== 'decided' ? `${req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee} · ${req.scheduleConfirmed ? visitPlanText(req) : 'visit time not confirmed'}`
    : w.owner === 'desk' ? `Service desk · ${issue ? 'nobody assigned yet' : 'no request yet'}`
    : w.ownerName;
  const status = req ? stageLabel(req.stage) + (req.stage === 'assigned' && !req.scheduleConfirmed ? ' · visit time not confirmed' : '') : issue ? (w?.stage === 'business' ? 'Open · waiting for the manager' : 'Open · not assigned yet') : 'No open problem';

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
        footer={<DrawerFoot primary={pv.primary} more={pv.more} idle="Nothing for you now." link={{ label: 'Open full page', onClick: () => navigate(`issues/${pv.issue.id}`) }} />}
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
      footer={<DrawerFoot
        primary={wa?.primary ?? null}
        more={wa?.more}
        idle={w?.stage !== 'healthy' ? 'Nothing for you now.' : smart ? 'Nothing to do. Sensor says it is cold.' : `Nothing to do. Rep checked it ${daysSince(lastVerified(c))} days ago.`}
        link={issue ? { label: req ? 'Repair details' : 'Problem details', onClick: openProblem, repair: true } : undefined}
      />}
    >
      <section className={`dsimple dsimple--${happening.tone}`} aria-label="Priority and condition">
        <div className="label-sm">Priority · condition</div>
        <p className="drawer-prio"><PriorityBadge level={v.priority.level} /> {v.priority.level && <b>{v.priority.reason}</b>}</p>
        <p className="dsimple__main">{happening.text}</p>
        <p className="dsimple__sub">{happening.sub}</p>
        <p className={`dsimple__sub ${v.freshness.stale ? 'text-warning' : ''}`}>Evidence: {v.freshness.text}</p>
        {issue?.complaint && <p className="dsimple__sub">Shop said: “{issue.complaint}”</p>}
      </section>

      <section className="dsimple" aria-label="Owner and status">
        <div className="label-sm">Owner · status</div>
        {ownerLine ? <p className={`dsimple__line ${req ? '' : 'text-warning'}`}>{ownerLine}</p> : <p className="dsimple__line">Nobody needed now</p>}
        <p className="dsimple__sub">{status}</p>
        {w?.pending && <p className="dsimple__sub pv-pending">{w.pending}</p>}
        {v.overdue && <p className="dsimple__sub text-critical">Late · over 2 days</p>}
        <p className="dsimple__contact">
          <Phone size={13} aria-hidden /> Shop owner {c.owner} ({c.contactPref === 'whatsapp' ? 'WhatsApp' : c.contactPref === 'sms' ? 'SMS' : c.contactPref === 'call' ? 'phone' : 'no updates'}) · Rep {c.rep}
        </p>
      </section>

      <section className="dsimple" aria-label="Next action">
        <div className="label-sm">Next action</div>
        {wa?.step ? <p className="dsimple__line"><NextChip step={wa.step} /></p> : <p className="dsimple__sub">{w && w.stage !== 'healthy' ? 'Nothing for you now.' : 'Nothing to do now.'}</p>}
        {w && w.stage !== 'healthy' && <p className="dsimple__sub">{w.why}</p>}
      </section>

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

      {!repair && wa?.node}
    </Drawer>
  );
}


