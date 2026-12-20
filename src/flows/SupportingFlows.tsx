import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, ArrowRight, PanelRight, Zap, Store, Monitor, Smartphone, ShieldCheck } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, diagnosisOf } from '../data/derive';
import { fmtDateTime, nowIso } from '../data/time';
import type { Issue } from '../data/types';
import { MobileApp } from './MobileApp';
import { Callout } from '../components/ui';

/**
 * Supporting flows: the roles and moments around the two high-fidelity experiences (Manager, Service Desk).
 * Nothing here repeats a hi-fi screen: where one exists, the flow links to it (and drawers open in place).
 */
const TABS = [
  { k: 'w1', role: 'Service desk', title: 'Assess the problem' },
  { k: 'w2', role: 'Field rep', title: 'Inspect on the phone' },
  { k: 'w4', role: 'Desk · Manager', title: 'Failed check and reopen' },
] as const;

export function SupportingFlows({ tab }: { tab: string }) {
  // W3 (shopkeeper messages) moved into the Service Desk flow: Problems → Log complaint, and the problem drawer's updates.
  useEffect(() => { if (tab === 'w3') navigate('issues?log=1'); }, [tab]);
  const on = TABS.find((t) => t.k === tab) ?? TABS[0];
  return (
    <div className="page wf-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Supporting flows · lower fidelity</div>
          <h1>Supporting flows</h1>
          <p className="page-head__sub">Manager and Service Desk are the main high-fidelity screens. These flows cover the other roles and the edge cases around them. They run on the same live demo data. Shopkeeper complaints and updates are part of the Service Desk flow: <a href="#/issues?log=1">Problems → Log complaint</a>, with every message in the problem drawer.</p>
        </div>
      </div>
      <div className="tabs sf-tabs" role="tablist" aria-label="Supporting flow">
        {TABS.map((t) => (
          <a key={t.k} role="tab" aria-selected={on.k === t.k} className={`tab ${on.k === t.k ? 'is-on' : ''}`} href={`#/flows/${t.k}`}>
            <span className="sf-tab__k">{t.k.toUpperCase()}</span> {t.title} <span className="sf-role">{t.role}</span>
          </a>
        ))}
      </div>
      {on.k === 'w2' ? <W2 /> : on.k === 'w4' ? <W4 /> : <W1 />}
    </div>
  );
}

const ROLE_ICON: Record<string, React.ReactNode> = {
  'Service desk': <Monitor size={14} aria-hidden />,
  'Field rep': <Smartphone size={14} aria-hidden />,
  Shopkeeper: <Store size={14} aria-hidden />,
  'Desk · Manager': <Monitor size={14} aria-hidden />,
};

/** The strip above every flow: who it is for, which stage, and where the hi-fi part lives. */
function FlowHead({ role, stage, children, links = [] }: { role: string; stage: string; children: React.ReactNode; links?: { label: string; href: string }[] }) {
  return (
    <div className="sf-head">
      <div className="sf-head__who">
        <span className="sf-chip">{ROLE_ICON[role]} {role}</span>
        <span className="sf-stage">{stage}</span>
      </div>
      <p className="sf-head__text">{children}</p>
      {links.length > 0 && (
        <div className="sf-head__links">
          <span className="sf-head__lbl">In the main screens</span>
          {links.map((l) => <a key={l.href} href={l.href}>{l.label} <ArrowRight size={12} aria-hidden /></a>)}
        </div>
      )}
    </div>
  );
}

function Note({ n, children }: { n: number; children: React.ReactNode }) {
  return <div className="wf-note"><span className="wf-note__n">{n}</span><span>{children}</span></div>;
}

function IssuePicker({ issues, value, onChange, label = 'Problem' }: { issues: Issue[]; value: string; onChange: (id: string) => void; label?: string }) {
  const { state } = useStore();
  return (
    <label className="field field--inline wf-picker">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {issues.map((i) => <option key={i.id} value={i.id}>{i.id} · {state.coolers.find((c) => c.id === i.coolerId)?.shop} · {i.title}</option>)}
      </select>
    </label>
  );
}

// ---------- W1 Assess: the hi-fi problem drawer does this; here only the rules and a way in ----------
function W1() {
  const { state } = useStore();
  const { query } = useRoute();
  const open = state.issues.filter((i) => i.status !== 'closed');
  const id = query.get('issue') ?? open.find((i) => i.category === 'cooling_fault')?.id ?? open[0]?.id;
  const issue = state.issues.find((i) => i.id === id);
  if (!issue) return <p className="muted">No open problems.</p>;
  const c = state.coolers.find((x) => x.id === issue.coolerId)!;
  const diag = diagnosisOf(issue);
  const assessed = diag ? (diag.status === 'confirmed' ? 'Fault confirmed' : diag.status === 'suspected' ? 'Suspected · not confirmed' : 'Unknown · needs a check') : issue.category === 'stocking' ? 'Suspected misuse · not confirmed' : 'Unknown · needs a check';

  return (
    <div className="wf">
      <FlowHead role="Service desk" stage="Stage 2 · Understand" links={[{ label: 'Problems list', href: '#/issues' }, { label: 'Cooler drawer', href: `#/coolers?cooler=${c.id}` }]}>
        The desk reads the evidence and records what is wrong in the problem drawer. That drawer is already high fidelity, so it is not redrawn here.
      </FlowHead>
      <div className="sf-split">
        <div className="wf-box sf-card">
          <div className="wf-box__h">Open the assessment</div>
          <IssuePicker issues={open} value={issue.id} onChange={(v) => setQuery({ issue: v })} />
          <ul className="wf-list wf-list--plain">
            <li><strong>Cooler:</strong> {c.shop} · {c.id} · {c.type}</li>
            <li><strong>Evidence:</strong> {issue.evidence.length} item{issue.evidence.length === 1 ? '' : 's'}, each with its source and time</li>
            <li><strong>Assessment now:</strong> {assessed}</li>
          </ul>
          <div className="form-actions form-actions--start">
            <button className="btn btn--primary" onClick={() => setQuery({ problem: issue.id })} data-open-assessment><PanelRight size={14} aria-hidden /> Open assessment drawer</button>
            <a className="btn" href={`#/issues/${issue.id}/act`}>Choose next action</a>
          </div>
        </div>
        <div className="wf-box sf-card">
          <div className="wf-box__h">Rules the drawer follows</div>
          <Note n={1}>Evidence comes first, then the judgement.</Note>
          <Note n={2}>Fault is confirmed only by a rep on site or a technician. A high reading alone is not enough.</Note>
          <Note n={3}>Misuse stays “suspected” until a rep confirms it. No power is never treated as misuse.</Note>
          <Note n={4}>Basic and no-signal coolers default to “Unknown — needs a check”.</Note>
        </div>
      </div>
    </div>
  );
}

// ---------- W2 Mobile ----------
function W2() {
  return (
    <div className="wf">
      <FlowHead role="Field rep" stage="Stage 4 · On the ground">
        A 360×800 Android phone on a weak network. Inspections save on the phone first, then sync.
      </FlowHead>
      <div className="wf-annot">
        <Note n={1}>Turn the connection off and save an inspection: it shows “Saved on this device · Waiting to sync”.</Note>
        <Note n={2}>Turn it back on and it syncs by itself.</Note>
        <Note n={3}>“Make the next sync fail” shows Retry. Nothing is lost.</Note>
      </div>
      <MobileApp />
    </div>
  );
}

// ---------- W4 Failed check and reopen: verify and close are hi-fi; only the missing paths live here ----------
type Fail = 'sensor' | 'rep' | 'power' | 'shop';
const FAILS: { k: Fail; label: string; sub: string }[] = [
  { k: 'sensor', label: 'Sensor still warm', sub: 'Smart cooler reads above 8°C after the repair' },
  { k: 'rep', label: 'Rep finds it not cold', sub: 'Probe on site shows it is still warm' },
  { k: 'power', label: 'Power cut in the area', sub: 'Rep finds no power at the shop, cause outside the cooler' },
  { k: 'shop', label: 'Shopkeeper says not fixed', sub: 'WhatsApp reply “2 — Still need help”' },
];
const NEXT: Record<Fail, string> = {
  sensor: 'Close is blocked. Reopen: the old job ends unresolved and a technician goes back.',
  rep: 'Close is blocked. Reopen: the old job ends unresolved and a technician goes back.',
  power: 'Close is blocked, but no technician. Reopen and ask the rep to check again once power is back.',
  shop: 'Supporting only, not proof. Close stays blocked until a sensor reading or rep check says cold.',
};
const REOPEN_WHY = ['Shop reports it warm again', 'Follow-up visit found it not cold', 'Same fault again within 30 days'];

function W4() {
  const { state, dispatch, toast } = useStore();
  const awaiting = state.issues.filter((i) => i.status !== 'closed' && activeRequestsFor(i.id, state.requests).some((r) => r.stage === 'awaiting_verification'));
  const closedList = state.issues.filter((i) => i.status === 'closed');
  const [failId, setFailId] = useState(awaiting[0]?.id ?? '');
  const [fail, setFail] = useState<Fail>('rep');
  const [failDone, setFailDone] = useState<{ id: string; kind: Fail; reopened?: boolean } | null>(null);
  const [rId, setRId] = useState(closedList[0]?.id ?? '');
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [reopened, setReopened] = useState<string | null>(null);

  const fIssue = state.issues.find((i) => i.id === (failDone?.id ?? failId)) ?? awaiting[0];
  const fCooler = fIssue && state.coolers.find((c) => c.id === fIssue.coolerId);
  const fReq = fIssue && activeRequestsFor(fIssue.id, state.requests)[0];
  const smart = fCooler?.type === 'Smart' && fCooler.condition !== 'no_signal';
  const failOpts = FAILS.filter((f) => (f.k === 'sensor' ? smart : f.k === 'shop' ? fCooler && (fCooler.contactPref === 'whatsapp' || fCooler.contactPref === 'sms') : true));

  const record = () => {
    if (!fIssue || !fCooler) return;
    if (fail === 'sensor') dispatch({ type: 'SENSOR_CHECK', issueId: fIssue.id, ok: false });
    else if (fail === 'shop' && fReq) dispatch({ type: 'SHOP_CONFIRM', requestId: fReq.id, working: false });
    else dispatch({ type: 'REP_VERIFY', issueId: fIssue.id, by: fCooler.rep, ok: false });
    setFailDone({ id: fIssue.id, kind: fail });
    toast(fail === 'shop' ? 'Shop says not fixed · close stays blocked' : 'Check failed · close is blocked', 'warning');
  };
  const reopenFailed = () => {
    if (!failDone) return;
    const f = FAILS.find((x) => x.k === failDone.kind)!;
    dispatch({ type: 'REOPEN_ISSUE', issueId: failDone.id, reason: `Verification failed: ${f.label.toLowerCase()}${failDone.kind === 'power' ? ' — re-check once power is back' : ''}` });
    setFailDone({ ...failDone, reopened: true });
    toast(`${failDone.id} reopened · choose the next action`, 'warning');
  };

  const rIssue = state.issues.find((i) => i.id === (reopened ?? rId));
  const doReopen = () => {
    if (!rIssue || !why) return;
    dispatch({ type: 'REOPEN_ISSUE', issueId: rIssue.id, reason: `${why}${note.trim() ? ` · ${note.trim()}` : ''}` });
    setReopened(rIssue.id);
    toast(`${rIssue.id} reopened · same problem, no duplicate`, 'warning');
  };

  return (
    <div className="wf">
      <FlowHead role="Desk · Manager" stage="Stage 6 · Close and check" links={[{ label: 'Verify and close', href: '#/issues?tab=open&work=verify' }, { label: 'Resolved this week', href: '#/issues?tab=closed&resolved=week' }]}>
        Verifying a repair and closing with proof are already in Problems. This page covers the two paths that aren’t: a check that fails, and reopening a problem that was closed.
      </FlowHead>
      <div className="sf-split">
        <div className="wf-box sf-card" data-failed-verification>
          <div className="wf-box__h">A · Verification fails <span className="wf-tag">repair reported done</span></div>
          {!fIssue ? (
            <p className="small muted">No repairs are waiting for a check. Mark one done in Problems first.</p>
          ) : failDone ? (
            <>
              <ul className="wf-list wf-list--plain">
                <li><strong>{fIssue.id}</strong> · {fCooler?.shop}</li>
                <li><strong>Check:</strong> {FAILS.find((x) => x.k === failDone.kind)!.label} · {fmtDateTime(nowIso())}</li>
              </ul>
              <Callout tone={failDone.kind === 'shop' ? 'warning' : 'critical'} icon={failDone.kind === 'power' ? <Zap size={16} /> : <AlertTriangle size={16} />} title={failDone.kind === 'shop' ? 'Not proof on its own' : 'Not fixed'}>
                {NEXT[failDone.kind]}
              </Callout>
              <div className="form-actions form-actions--start">
                {failDone.kind === 'shop' ? (
                  <button className="btn btn--primary" onClick={() => setQuery({ problem: fIssue.id })}><PanelRight size={14} aria-hidden /> Get proof in the drawer</button>
                ) : failDone.reopened ? (
                  <>
                    <a className="btn btn--primary" href={`#/issues/${fIssue.id}/act`}>Choose next action</a>
                    <button className="btn" onClick={() => setQuery({ problem: fIssue.id })}>Open drawer</button>
                  </>
                ) : (
                  <button className="btn btn--danger" onClick={reopenFailed} data-reopen-failed><RotateCcw size={14} aria-hidden /> Reopen problem</button>
                )}
                <button className="btn btn--ghost" onClick={() => { setFailDone(null); setFailId(awaiting.find((i) => i.id !== fIssue.id)?.id ?? awaiting[0]?.id ?? ''); }}>Try another</button>
              </div>
            </>
          ) : (
            <>
              <IssuePicker issues={awaiting} value={fIssue.id} onChange={setFailId} />
              <fieldset className="wf-radios">
                <legend className="small muted">What the check found</legend>
                {failOpts.map((f) => (
                  <label key={f.k} className={`wf-radio ${fail === f.k ? 'is-on' : ''}`}>
                    <input type="radio" name="w4-fail" checked={fail === f.k} onChange={() => setFail(f.k)} />
                    <span><strong>{f.label}</strong><span className="wf-meta">{f.sub}</span></span>
                  </label>
                ))}
              </fieldset>
              <div className="form-actions form-actions--start">
                <button className="btn btn--primary" onClick={record} disabled={!failOpts.some((f) => f.k === fail)} data-record-fail>Record failed check</button>
              </div>
            </>
          )}
          <Note n={1}>“Done” from a technician is never proof. Only a cold sensor reading or a rep check closes it.</Note>
        </div>

        <div className="wf-box sf-card" data-reopen-closed>
          <div className="wf-box__h">B · Reopen a closed problem</div>
          {!rIssue ? (
            <p className="small muted">No closed problems yet.</p>
          ) : reopened ? (
            <>
              <p className="verif"><ShieldCheck size={16} aria-hidden /> {rIssue.id} is open again · raised {rIssue.reopenCount + 1} times</p>
              <p className="small muted">Reason: {why}{note.trim() ? ` · ${note.trim()}` : ''}. History is kept on the same problem.</p>
              <div className="form-actions form-actions--start">
                <a className="btn btn--primary" href={`#/issues/${rIssue.id}/act`}>Choose next action</a>
                <button className="btn" onClick={() => setQuery({ problem: rIssue.id })}>Open drawer</button>
                <button className="btn btn--ghost" onClick={() => { setReopened(null); setWhy(''); setNote(''); setRId(closedList[0]?.id ?? ''); }}>Reopen another</button>
              </div>
            </>
          ) : (
            <>
              <IssuePicker issues={closedList} value={rIssue.id} onChange={setRId} label="Closed" />
              <p className="small muted">Closed {rIssue.closedAt ? fmtDateTime(rIssue.closedAt) : ''}{rIssue.verification ? ` · proof: ${rIssue.verification.source.toLowerCase()}` : ''}</p>
              <fieldset className="wf-radios">
                <legend className="small muted">Why reopen? <span className="req">*</span></legend>
                {REOPEN_WHY.map((w) => (
                  <label key={w} className={`wf-radio ${why === w ? 'is-on' : ''}`}>
                    <input type="radio" name="w4-why" checked={why === w} onChange={() => setWhy(w)} />
                    <span><strong>{w}</strong></span>
                  </label>
                ))}
              </fieldset>
              <div className="field">
                <label htmlFor="w4-note">Note <span className="muted">(optional)</span></label>
                <textarea id="w4-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Owner called the helpline at 10:20" />
              </div>
              <div className="form-actions form-actions--start">
                <button className="btn btn--danger" disabled={!why} onClick={doReopen} data-reopen-closed-btn><RotateCcw size={14} aria-hidden /> Reopen problem</button>
              </div>
            </>
          )}
          <Note n={2}>Reopening reuses the same problem and its history. No duplicate is created.</Note>
        </div>
      </div>
    </div>
  );
}
