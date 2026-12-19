import { useEffect, useRef, useState } from 'react';
import { MapPin, Phone, Radio, HelpCircle, ClipboardCheck, Wrench, ArrowRight, CheckCircle2, User, Users } from 'lucide-react';
import { useStore } from '../state/store';
import { useCooler } from '../state/selectors';
import { useRoute, setQuery, navigate } from '../state/router';
import { fmtDate, fmtDateTime, fmtAgo, fmtDuration, daysSince, fmtDaysAgo } from '../data/time';
import { ACTION_LABEL, issueAgeHours, windowText, visitPlanText, stageLabel, symptomState } from '../data/derive';
import { Drawer, ConditionBadge, TierBadge, ShareBar, KV, Callout, SlaBar, StageBadge, SimTag, Badge, DiagnosisBadge } from './ui';
import { TempChart } from './TempChart';
import { CoolerGlyph, coolerSignal } from './CoolerGlyph';

/** S4 (smart) / S5 (unknown condition) cooler detail drawer. Opened from any page via ?cooler=ID. */
export function CoolerDrawer() {
  const { query } = useRoute();
  const id = query.get('cooler');
  const v = useCooler(id);
  const { state, dispatch, toast } = useStore();
  const close = () => setQuery({ cooler: null });
  const [tab, setTab] = useState<DTab>('condition');
  useEffect(() => setTab('condition'), [id]);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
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

  const tabs: [DTab, string, number?][] = [
    ['condition', 'Is it cooling?'],
    ['work', 'Problem & repair', issue ? 1 : 0],
    ['visits', 'Visits & sales'],
    ['shop', 'Shop'],
  ];

  const known: string[] = [];
  const toVerify: string[] = [];
  if (!smart) {
    known.push(`Last rep visit ${fmtDate(c.lastVisit)} (${fmtDaysAgo(c.lastVisit)})`);
    known.push(`Thanda shelf share ${c.share}% at that visit`);
    if (c.lastInspection) known.push(`Rep found: ${c.lastInspection.finding}`);
    if (issue?.complaint) known.push(`Complaint ${fmtDate(issue.reportedAt)}: “${issue.complaint}”`);
    toVerify.push('Is it cold now (below 8°C)?');
    toVerify.push('Current Thanda shelf share and other products in the cooler');
    if (issue) toVerify.push('Why: broken, no power, or how the shop uses it?');
  } else if (c.condition === 'no_signal') {
    known.push(`Last sensor report ${c.lastSignal ? fmtDateTime(c.lastSignal) : '—'}`);
    known.push(`Last rep visit ${fmtDate(c.lastVisit)} · share ${c.share}%`);
    toVerify.push('Is the cooler on and cold?');
    toVerify.push('Is the sensor unplugged or broken?');
  } else if (c.condition === 'switched_off') {
    known.push(`No power for ${c.hoursNoPower}h (since ${c.lastSignal ? fmtDateTime(c.lastSignal) : '—'})`);
    known.push('The sensor still sends us a signal on battery');
    toVerify.push('Power cut in the area, or cooler switched off at the shop?');
    toVerify.push('Do not blame the shop until we know why');
  }

  return (
    <Drawer
      open
      onClose={close}
      label={`Cooler ${c.id} details`}
      title={
        <div>
          <div className="drawer__ident">
            <CoolerGlyph kind={sig.kind} state={sig.state} size={40} title={sig.detail} />
            <div>
              <div className="drawer__eyebrow">
                <span className="mono">{c.id}</span> · <span className={`ctag-text ctag-text--${sig.state}`}>{sig.label}</span> {c.simulated && <SimTag />}
              </div>
              <h2 className="drawer__h">{c.shop}</h2>
            </div>
          </div>
          <div className="drawer__badges">
            <ConditionBadge c={c} />
            <TierBadge tier={v.tier} overdue={v.overdue} />
          </div>
        </div>
      }
      footer={
        <DrawerActions
          primary={
            req
              ? { label: req.actionType === 'technician' ? 'See the repair' : 'See the job', onClick: () => navigate(`issues/${issue!.id}`) }
              : unknown
                ? { label: 'Ask rep to visit', onClick: requestInspection }
                : issue
                  ? { label: 'See the problem', onClick: () => navigate(`issues/${issue.id}`) }
                  : null
          }
          secondary={
            issue && !req && unknown
              ? { label: 'See the problem', onClick: () => navigate(`issues/${issue.id}`) }
              : req
                ? { label: 'See the job', onClick: () => navigate(`requests/${req.id}`) }
                : null
          }
        />
      }
    >
      <section className="dsec dsec--next" aria-label="Summary and next action">
        {issue && (
          <div className="next-sum">
            <Badge tone={symptomState(issue).tone}>{symptomState(issue).label}</Badge>
            <DiagnosisBadge issue={issue} />
            <span className="small muted">{issue.source} · <time dateTime={issue.reportedAt}>{fmtDateTime(issue.reportedAt)}</time></span>
          </div>
        )}
        <div className="label-sm">What to do next</div>
        <div className="next-action">
          <ArrowRight size={16} aria-hidden /> <strong>{v.nextAction}</strong>
        </div>
        <div className="small muted"><Phone size={12} aria-hidden /> Who is on it: {req ? `${req.assignee} · ${req.team} · ${stageLabel(req.stage)}` : issue ? 'Not given to anyone yet' : `${c.rep} (rep for this shop)`}</div>
      </section>

      <div className="dtabs" role="tablist" aria-label="Cooler details">
        {tabs.map(([k, label, n], i) => (
          <button
            key={k}
            ref={(el) => { tabRefs.current[k] = el; }}
            id={`dtab-${k}`}
            role="tab"
            aria-selected={tab === k}
            aria-controls={`dpanel-${k}`}
            tabIndex={tab === k ? 0 : -1}
            className={`dtab ${tab === k ? 'is-on' : ''}`}
            onClick={() => setTab(k)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              const nk = tabs[(i + d + tabs.length) % tabs.length][0];
              setTab(nk);
              tabRefs.current[nk]?.focus();
            }}
          >
            {label}
            {n ? <span className="dtab__n">{n}</span> : null}
          </button>
        ))}
      </div>
      <div className="dpanel" role="tabpanel" id={`dpanel-${tab}`} aria-labelledby={`dtab-${tab}`}>
        {tab === 'condition' && (
          <>
      {smart && c.condition !== 'no_signal' && (
        <section className="dsec">
          <h3 className="dsec__title"><Radio size={15} aria-hidden /> Sensor reading now</h3>
          <div className={`reading reading--${c.condition}`}>
            <div className="reading__value">{c.tempC != null ? `${c.tempC}°C` : 'No reading'}</div>
            <div className="reading__meta">
              {c.condition === 'too_warm' && <strong className="text-critical">{c.hoursAbove8}h above 8°C · marked Too warm</strong>}
              {c.condition === 'cooling' && <strong className="text-success">Cold enough (below 8°C)</strong>}
              {c.condition === 'switched_off' && <strong className="text-warning">No power {c.hoursNoPower}h — power cut or switched off (unknown)</strong>}
              <span>Source: smart sensor · {c.lastSignal ? `${fmtDateTime(c.lastSignal)} (${fmtAgo(c.lastSignal)})` : '—'}</span>
            </div>
          </div>
          <TempChart cooler={c} />
        </section>
      )}

      {unknown && (
        <section className="dsec">
          <h3 className="dsec__title"><HelpCircle size={15} aria-hidden /> {smart ? 'No reading right now' : 'No sensor'}</h3>
          <Callout tone="neutral" title={smart ? "We can't see it right now" : "No sensor — we can't see it right now"}>
            {smart
              ? c.condition === 'no_signal'
                ? `This smart cooler has not reported since ${c.lastSignal ? fmtDateTime(c.lastSignal) : '—'}. This does not mean the cooler is broken.`
                : 'Maybe a power cut, or the shop switched it off. We do not know yet.'
              : 'This cooler has no sensor. We only know what the rep saw last time.'}
          </Callout>
          <div className="known-grid">
            <div>
              <div className="known-grid__h">What we know</div>
              <ul className="ticks">{known.map((k) => <li key={k}><CheckCircle2 size={14} aria-hidden /> {k}</li>)}</ul>
            </div>
            <div>
              <div className="known-grid__h">What someone must check</div>
              <ul className="ticks ticks--q">{toVerify.map((k) => <li key={k}><HelpCircle size={14} aria-hidden /> {k}</li>)}</ul>
            </div>
          </div>
        </section>
      )}

          </>
        )}
        {tab === 'work' && (
          <>
      <section className="dsec">
        <h3 className="dsec__title"><Wrench size={15} aria-hidden /> Problem and repair</h3>
        {!issue ? (
          <p className="muted">No problem with this cooler.</p>
        ) : (
          <div className="issue-mini">
            <div className="issue-mini__head">
              <a href={`#/issues/${issue.id}`} className="cell-link mono">{issue.id}</a>
              <span>{issue.title}</span>
              <Badge tone={symptomState(issue).tone}>{symptomState(issue).label}</Badge>
            </div>
            <div className="muted small">{issue.source} · reported {fmtDateTime(issue.reportedAt)} · open {fmtDuration(issueAgeHours(issue))}</div>
            <DiagnosisBadge issue={issue} withDetail />
            <SlaBar hours={issueAgeHours(issue)} />
            {req ? (
              <KV
                items={[
                  ['Job', <a href={`#/requests/${req.id}`} className="cell-link mono">{req.id}</a>],
                  ['Work', ACTION_LABEL[req.actionType]],
                  ['Where it is', <StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} />],
                  ['Visit', req.scheduleConfirmed ? visitPlanText(req) : `Asked for ${windowText(req)} · no visit time yet`],
                  ['Team', req.team],
                ]}
              />
            ) : (
              <Callout tone="warning">Not given to anyone yet. The service desk must give it to a technician or rep.</Callout>
            )}
            {req && req.actionType === 'technician' && (
              <p className="small muted dup-note">
                A technician request is already open — a second one cannot be created. Track or escalate {req.id} instead.
              </p>
            )}
          </div>
        )}
      </section>

          </>
        )}
        {tab === 'visits' && (
          <>
      <section className="dsec">
        <h3 className="dsec__title"><ClipboardCheck size={15} aria-hidden /> Last rep visit</h3>
        <div className="split">
          <KV
            items={[
              ['Visited', `${fmtDate(c.lastVisit)} · ${fmtDaysAgo(c.lastVisit)}`],
              ['By', c.lastInspection?.by ?? c.rep],
              ['Found', c.lastInspection ? c.lastInspection.finding : 'Cooling OK at visit'],
              ['Sales', `${c.casesMonthly} cases / month`],
            ]}
          />
          <div className="split__aside">
            <div className="label-sm">Thanda shelf share</div>
            <ShareBar value={c.share} caption={`Estimated at visit ${fmtDate(c.lastVisit)} — sales, not about cooling`} />
          </div>
        </div>
      </section>

          </>
        )}
        {tab === 'shop' && (
          <>
      <section className="dsec">
        <KV
          items={[
            [<><MapPin size={14} aria-hidden /> Location</>, `${c.area}, ${c.city} · ${c.zone} zone`],
            [<><User size={14} aria-hidden /> Shop owner</>, <>{c.owner} <span className="muted">· prefers {c.contactPref === 'whatsapp' ? 'WhatsApp' : c.contactPref === 'sms' ? 'SMS' : c.contactPref === 'call' ? 'phone call' : 'no updates'}{c.consent ? '' : ' (no consent on file)'}</span></>],
            [<><Users size={14} aria-hidden /> Field rep</>, `${c.rep} · ${c.route}`],
          ]}
        />
      </section>
          </>
        )}
      </div>
    </Drawer>
  );
}

type DTab = 'condition' | 'work' | 'visits' | 'shop';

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
