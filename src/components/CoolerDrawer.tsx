import { Phone, ArrowRight } from 'lucide-react';
import { useStore } from '../state/store';
import { useCooler } from '../state/selectors';
import { useRoute, setQuery, navigate } from '../state/router';
import { fmtDate, fmtDateTime, daysSince, fmtDaysAgo } from '../data/time';
import { visitPlanText } from '../data/derive';
import { Drawer, SimTag } from './ui';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';

/** S4 (smart) / S5 (unknown condition) cooler detail drawer. Opened from any page via ?cooler=ID. */
export function CoolerDrawer() {
  const { query } = useRoute();
  const id = query.get('cooler');
  const v = useCooler(id);
  const { state, dispatch, toast } = useStore();
  const close = () => setQuery({ cooler: null });
  if (!v) return null;
  const c = v.cooler;
  const issue = v.issue;
  const req = v.request;
  const smart = c.type === 'Smart';
  const sig = coolerSignal(c);
  const unknown = !smart || c.condition === 'no_signal' || c.condition === 'switched_off';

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
    if (state.role !== 'desk') {
      dispatch({ type: 'SET_ROLE', role: 'desk' });
      toast('Switched to Service desk view to assign the inspection', 'info');
    }
    navigate(`issues/${issueId}/act?step=assign&from=cooler`);
  };

  // One plain sentence about the cooler, then one line of detail. Nothing else.
  const lastVisit = `Last rep visit ${fmtDate(c.lastVisit)} (${fmtDaysAgo(c.lastVisit)})`;
  const happening: { tone: 'critical' | 'warning' | 'success' | 'neutral'; text: string; sub: string } = !smart
    ? { tone: 'neutral', text: "No sensor. We can't see it right now.", sub: `${lastVisit}: ${c.lastInspection ? c.lastInspection.finding : 'cooling OK'}.` }
    : c.condition === 'no_signal'
      ? { tone: 'warning', text: 'Sensor not sending.', sub: `Last report ${c.lastSignal ? fmtDateTime(c.lastSignal) : '—'}. The cooler may still be fine.` }
      : c.condition === 'switched_off'
        ? { tone: 'warning', text: `No power for ${c.hoursNoPower} hours.`, sub: 'Power cut or switched off at the shop. We do not know yet.' }
        : c.condition === 'too_warm'
          ? { tone: 'critical', text: `Not cooling. ${c.tempC}°C now.`, sub: `Warm (above 8°C) for ${c.hoursAbove8} hours.` }
          : { tone: 'success', text: `Cooling fine. ${c.tempC}°C now.`, sub: 'Cold enough (below 8°C).' };
  const late = !!req && v.overdue && !/late/i.test(v.nextAction);
  const whoOn = req
    ? `${req.assignee} · ${req.scheduleConfirmed ? visitPlanText(req) : 'no visit time yet'}`
    : issue
      ? 'Nobody yet'
      : null;

  const primary =
    req
      ? { label: req.actionType === 'technician' ? 'See the repair' : 'See the job', onClick: () => navigate(`issues/${issue!.id}`) }
      : unknown
        ? { label: 'Ask rep to visit', onClick: requestInspection }
        : issue
          ? { label: 'See the problem', onClick: () => navigate(`issues/${issue.id}`) }
          : null;
  // The button already says it — don't repeat the same words above it.
  const showNext = v.nextAction !== primary?.label;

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
      footer={<DrawerActions primary={primary} secondary={issue && !req && unknown ? { label: 'See the problem', onClick: () => navigate(`issues/${issue.id}`) } : null} />}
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

      <p className="dsimple__contact">
        <Phone size={13} aria-hidden /> Shop owner {c.owner} ({c.contactPref === 'whatsapp' ? 'WhatsApp' : c.contactPref === 'sms' ? 'SMS' : c.contactPref === 'call' ? 'phone' : 'no updates'}) · Rep {c.rep}
      </p>
    </Drawer>
  );
}


function DrawerActions({ primary, secondary }: { primary: { label: string; onClick: () => void } | null; secondary: { label: string; onClick: () => void } | null }) {
  return (
    <>
      {secondary && <button className="btn" onClick={secondary.onClick}>{secondary.label}</button>}
      {primary && (
        <button className="btn btn--primary" onClick={primary.onClick} data-autofocus>
          {primary.label} <ArrowRight size={16} aria-hidden />
        </button>
      )}
      {!primary && !secondary && <span className="muted small">Nothing to do. The cooler is fine.</span>}
    </>
  );
}
