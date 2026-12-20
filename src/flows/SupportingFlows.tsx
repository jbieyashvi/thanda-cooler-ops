import { useState } from 'react';
import { AlertTriangle, RotateCcw, ArrowRight, PanelRight, Zap, Store, Monitor, Smartphone, ShieldCheck, MessageSquare, Flag } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery } from '../state/router';
import { activeRequestsFor, diagnosisOf, proofOf, isRepairOverdue, escalationState, issueAgeHours } from '../data/derive';
import { messageText, MESSAGE_KIND_LABEL } from '../data/messages';
import { messagesFor, contactLine } from '../components/ShopUpdates';
import { fmtDateTime, nowIso } from '../data/time';
import type { Issue, ShopMessage } from '../data/types';
import { MobileApp } from './MobileApp';
import { Callout } from '../components/ui';

/**
 * Supporting flows: the roles and moments around the two high-fidelity experiences (Manager, Service Desk).
 * Nothing here repeats a hi-fi screen: where one exists, the flow links to it (drawers open in place).
 * Every example is read from the same live demo data, so IDs match the Problems list, the board and the phone app.
 */
const TABS = [
  { k: 'w1', role: 'Service desk', title: 'Assess the problem' },
  { k: 'w2', role: 'Field rep', title: 'Inspect on the phone' },
  { k: 'w3', role: 'Shopkeeper', title: 'Updates to the shop' },
  { k: 'w4', role: 'Desk · Manager', title: 'Verify, reopen, escalate' },
] as const;
export const FLOW_CRUMB: Record<string, string> = { w1: 'W1 · Service desk', w2: 'W2 · Field rep', w3: 'W3 · Shopkeeper', w4: 'W4 · Desk and manager' };

export function SupportingFlows({ tab }: { tab: string }) {
  const on = TABS.find((t) => t.k === tab) ?? TABS[0];
  return (
    <div className="page wf-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Supporting flows · lower fidelity</div>
          <h1>Supporting flows</h1>
          <p className="page-head__sub">Manager and Service Desk are the main high-fidelity screens. These flows cover the other roles and the edge cases around them, on the same live demo data: a problem ID here is the same problem in Problems, on the board and on the rep’s phone.</p>
        </div>
      </div>
      <div className="tabs sf-tabs" role="tablist" aria-label="Supporting flow">
        {TABS.map((t) => (
          <a key={t.k} role="tab" aria-selected={on.k === t.k} className={`tab ${on.k === t.k ? 'is-on' : ''}`} href={`#/flows/${t.k}`}>
            <span className="sf-tab__k">{t.k.toUpperCase()}</span> {t.title} <span className="sf-role">{t.role}</span>
          </a>
        ))}
      </div>
      {on.k === 'w2' ? <W2 /> : on.k === 'w3' ? <W3 /> : on.k === 'w4' ? <W4 /> : <W1 />}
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

/** One example problem: ID, shop and a status line, opening the hi-fi problem drawer in place. */
function ExampleRow({ issue, meta, chip, attr }: { issue: Issue; meta?: React.ReactNode; chip?: React.ReactNode; attr?: Record<string, string> }) {
  const { state } = useStore();
  const c = state.coolers.find((x) => x.id === issue.coolerId);
  return (
    <li className="sf-ex">
      <div className="sf-ex__main">
        <div className="sf-ex__t"><strong>{issue.id}</strong> · {c?.shop} {chip}</div>
        <div className="sf-ex__m">{c?.id} · {c?.type} · {meta ?? issue.title}</div>
      </div>
      <button className="btn btn--sm" onClick={() => setQuery({ problem: issue.id })} {...attr}><PanelRight size={13} aria-hidden /> Open drawer</button>
    </li>
  );
}

// ---------- W1 Assess: the hi-fi problem drawer does this; here only the rules and a way in ----------
type Verdict = 'fault' | 'suspected' | 'unknown';
const VERDICT: Record<Verdict, { label: string; sub: string }> = {
  fault: { label: 'Fault confirmed', sub: 'A rep or technician saw it on site' },
  suspected: { label: 'Suspected · not confirmed', sub: 'A photo, complaint or reading points to a cause' },
  unknown: { label: 'Unknown · needs a check', sub: 'Basic, no-signal or no-power coolers until someone looks' },
};
function verdictOf(i: Issue): Verdict {
  const d = diagnosisOf(i);
  if (d?.status === 'confirmed') return 'fault';
  if (d?.status === 'suspected' || i.category === 'stocking') return 'suspected';
  return 'unknown';
}

function W1() {
  const { state } = useStore();
  const open = state.issues.filter((i) => i.status !== 'closed' && i.category !== 'low_sales');
  const groups = (Object.keys(VERDICT) as Verdict[]).map((v) => ({ v, items: open.filter((i) => verdictOf(i) === v) }));
  return (
    <div className="wf">
      <FlowHead role="Service desk" stage="Stage 2 · Understand" links={[{ label: 'Problems list', href: '#/issues' }, { label: 'Coolers', href: '#/coolers' }]}>
        The desk reads the evidence and records what is wrong in the problem drawer. That drawer is the assessment, so it is not redrawn here: pick an example and it opens in place.
      </FlowHead>
      <div className="sf-split">
        <div className="wf-box sf-card" data-w1-examples>
          <div className="wf-box__h">Open an assessment <span className="wf-tag">same drawer as Problems</span></div>
          {groups.map(({ v, items }, gi) => (
            <div key={v} className="sf-group">
              <div className="sf-group__h">{VERDICT[v].label} <span className="muted">· {items.length} open</span></div>
              <div className="sf-group__sub">{VERDICT[v].sub}</div>
              {items.length === 0 ? <p className="small muted">None open right now.</p> : (
                <ul className="sf-exlist">
                  {items.slice(0, 3).map((i, k) => (
                    <ExampleRow key={i.id} issue={i} meta={`${i.title} · ${i.evidence.length} evidence item${i.evidence.length === 1 ? '' : 's'}`} attr={gi === 0 && k === 0 ? { 'data-open-assessment': '' } : undefined} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
        <div className="wf-box sf-card">
          <div className="wf-box__h">Rules the drawer follows</div>
          <Note n={1}>Evidence comes first, then the judgement. Each item shows its source and time.</Note>
          <Note n={2}>Fault is confirmed only by a rep on site or a technician. A high reading alone is not enough.</Note>
          <Note n={3}>Misuse stays “suspected” until a rep confirms it. No power is never treated as misuse.</Note>
          <Note n={4}>Basic and no-signal coolers default to “Unknown — needs a check”.</Note>
          <p className="small muted">From the drawer the desk chooses the next action: technician, rep inspection, talk to the shopkeeper or a manager decision.</p>
        </div>
      </div>
    </div>
  );
}

// ---------- W2 Mobile ----------
const PENDING_LABEL = { saved: 'Saved on this device', syncing: 'Syncing', synced: 'Synced', failed: 'Sync failed · Retry' } as const;
function W2() {
  const { state } = useStore();
  const rows = state.pending.map((p) => {
    const r = state.requests.find((x) => x.id === p.requestId);
    const i = r && state.issues.find((x) => x.id === r.issueId);
    return { p, r, i, c: r && state.coolers.find((x) => x.id === r.coolerId) };
  });
  return (
    <div className="wf">
      <FlowHead role="Field rep" stage="Stage 4 · On the ground" links={[{ label: 'Rep visits', href: '#/field' }, { label: 'Phone 360×800', href: '#/mobile' }]}>
        A 360×800 Android phone on a weak network. Tasks come from the desk; the rep checks the cooler, adds a photo and notes, and the report saves on the phone first, then syncs.
      </FlowHead>
      <div className="wf-annot">
        <Note n={1}>The phone starts offline. One report failed to send twice: press Retry and it waits for signal. Nothing is lost.</Note>
        <Note n={2}>Another report is saved on this device. Turn the connection on and both sync to the desk by themselves.</Note>
        <Note n={3}>Open any task to inspect: cooling, temperature, Thanda share, photo and notes. “Make the next sync fail” shows Retry again.</Note>
      </div>
      {rows.length > 0 && (
        <div className="sf-landing" aria-label="Where the reports land">
          <span className="sf-head__lbl">On the desk</span>
          {rows.map(({ p, r, i, c }) => (
            <span key={p.id} className="sf-landing__item">
              <span className={`sf-sync sf-sync--${p.state}`}>{PENDING_LABEL[p.state]}</span>
              {c?.shop} · {r?.id}
              {i && <button className="btn btn--sm btn--ghost" onClick={() => setQuery({ problem: i.id })}>{i.id} <ArrowRight size={12} aria-hidden /></button>}
            </span>
          ))}
        </div>
      )}
      <MobileApp />
    </div>
  );
}

// ---------- W3 Shopkeeper: intake and every message, from the same problems the desk works ----------
type Moment = 'received' | 'ack' | 'visit' | 'delay' | 'resolved';
const MOMENTS: { k: Moment; label: string; sub: string; kinds: ShopMessage['kind'][] }[] = [
  { k: 'received', label: 'Complaint received', sub: 'Logged by the desk from a call, WhatsApp or the rep', kinds: ['received'] },
  { k: 'ack', label: 'Acknowledged', sub: 'A job is open; the owner gets its ID', kinds: ['ack'] },
  { k: 'visit', label: 'Visit confirmed', sub: 'Sent only once a time is actually booked', kinds: ['visit'] },
  { k: 'delay', label: 'Delay', sub: 'The repair is late; it has been escalated', kinds: ['delay'] },
  { k: 'resolved', label: 'Resolved', sub: 'Work done, “is it cold?”, the reply, verified fix', kinds: ['done', 'confirm', 'reply', 'resolved'] },
];

function W3() {
  const { state } = useStore();
  const { query } = useRoute();
  const threads = state.issues
    .map((i) => ({ i, msgs: messagesFor(i, state.requests, state.messages) }))
    .filter((t) => t.msgs.length > 0);
  const exampleFor = (m: (typeof MOMENTS)[number]) => {
    const last = threads.filter((t) => m.kinds.includes(t.msgs[t.msgs.length - 1].kind) && (m.k !== 'resolved' || t.i.status === 'closed'));
    const pool = last.length ? last : threads.filter((t) => t.msgs.some((x) => m.kinds.includes(x.kind)));
    return [...pool].sort((a, b) => b.msgs.length - a.msgs.length || Number(b.msgs.some((x) => x.lang === 'hi')) - Number(a.msgs.some((x) => x.lang === 'hi')))[0];
  };
  const moment = MOMENTS.find((m) => m.k === query.get('msg')) ?? MOMENTS[0];
  const picked = threads.find((t) => t.i.id === query.get('issue')) ?? exampleFor(moment);
  const c = picked && state.coolers.find((x) => x.id === picked.i.coolerId);
  const reqOf = (m: ShopMessage) => state.requests.find((r) => r.id === m.requestId);

  return (
    <div className="wf">
      <FlowHead role="Shopkeeper" stage="Stage 5 · Keep informed · alongside 3–6" links={[{ label: 'Log complaint', href: '#/issues?log=1' }, { label: 'Problems list', href: '#/issues' }]}>
        The owner reports on a call, WhatsApp or to the rep; the desk logs it in Problems → Log complaint. From then on every update goes out in the owner’s language, with one reference ID, and only with recorded consent. The full list sits in each problem drawer.
      </FlowHead>
      <div className="sf-split sf-split--w3">
        <div className="wf-box sf-card" data-w3-moments>
          <div className="wf-box__h">Five moments the owner hears about</div>
          <ul className="sf-moments">
            {MOMENTS.map((m) => {
              const ex = exampleFor(m);
              const isOn = moment.k === m.k && !query.get('issue');
              return (
                <li key={m.k}>
                  <button className={`sf-moment ${isOn ? 'is-on' : ''}`} aria-pressed={isOn} onClick={() => setQuery({ msg: m.k, issue: null })} data-moment={m.k}>
                    <span className="sf-moment__l">{m.label}</span>
                    <span className="sf-moment__s">{m.sub}</span>
                    <span className="sf-moment__ex">{ex ? `${ex.i.id} · ${state.coolers.find((x) => x.id === ex.i.coolerId)?.shop}` : 'No example in the data yet'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Note n={1}>A visit time is sent only when it is confirmed. “Assigned · awaiting schedule” is never shown to the owner as a time.</Note>
          <Note n={2}>The owner’s “1 — yes, working” is supporting only. Closing still needs a sensor reading or a rep check.</Note>
          <Note n={3}>No consent, or “no updates”: nothing is sent. A rep call on the next route day is the fallback.</Note>
        </div>

        <div className="wf-box sf-card" data-w3-thread>
          {!picked || !c ? <p className="small muted">No messages in the demo data yet. Log a complaint in Problems to start one.</p> : (
            <>
              <div className="wf-box__h"><MessageSquare size={14} aria-hidden /> {c.owner} · {c.shop} <span className="simtag simtag--ns">Simulated · Not sent</span></div>
              <p className="small muted">{picked.i.id} · {c.id} · {contactLine(c)}</p>
              {picked.i.intake && <p className="small"><strong>Logged:</strong> {picked.i.intake.via === 'phone' ? 'helpline call' : picked.i.intake.via === 'rep' ? 'told the rep' : picked.i.intake.via} · {fmtDateTime(picked.i.intake.at)} · {picked.i.intake.by}</p>}
              <ol className="sf-thread" aria-label="Messages to the shop, oldest first">
                {picked.msgs.map((m) => {
                  const text = m.fromShop ? (picked.i.shopkeeper?.working === false ? '2 — Still need help' : '1 — Yes, working') : messageText(m, reqOf(m), c);
                  return (
                    <li key={m.id} className={`sf-bubble ${m.fromShop ? 'sf-bubble--in' : ''} ${moment.kinds.includes(m.kind) && !query.get('issue') ? 'is-focus' : ''}`} data-msg-kind={m.kind}>
                      <span className="sf-bubble__k">{m.fromShop ? 'Shopkeeper replied' : MESSAGE_KIND_LABEL[m.kind]}</span>
                      <pre className="sf-bubble__t" lang={m.lang === 'hi' && !m.fromShop ? 'hi' : 'en'}>{text}</pre>
                      <span className="sf-bubble__m">{fmtDateTime(m.at)} · {m.channel === 'sms' ? 'SMS' : 'WhatsApp'}{m.lang === 'hi' ? ' · Hindi' : ''}</span>
                    </li>
                  );
                })}
              </ol>
              <div className="form-actions form-actions--start">
                <button className="btn btn--primary" onClick={() => setQuery({ problem: picked.i.id })}><PanelRight size={14} aria-hidden /> Open in problem drawer</button>
                <a className="btn" href="#/issues?log=1">Log a new complaint</a>
              </div>
              <IssuePicker issues={threads.map((t) => t.i)} value={picked.i.id} onChange={(v) => setQuery({ issue: v })} label="Other thread" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- W4 Verify, reopen, escalate: verify and close are hi-fi; the edge paths live here ----------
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
  const failedProof = (i: Issue) => { const p = proofOf(i, activeRequestsFor(i.id, state.requests)[0]); return p && !p.ok ? p : null; };
  const awaiting = state.issues
    .filter((i) => i.status !== 'closed' && activeRequestsFor(i.id, state.requests).some((r) => r.stage === 'awaiting_verification'))
    .sort((a, b) => Number(!!failedProof(b)) - Number(!!failedProof(a)));
  const closedList = state.issues.filter((i) => i.status === 'closed');
  const reopenedOpen = state.issues.filter((i) => i.status !== 'closed' && i.reopenCount > 0 && i.category !== 'low_sales');
  const late = state.issues
    .map((i) => ({ i, req: activeRequestsFor(i.id, state.requests).find((r) => r.actionType === 'technician') }))
    .filter(({ i, req }) => req && req.stage !== 'awaiting_verification' && (isRepairOverdue(req, i) || escalationState(req)))
    .sort((a, b) => Number(!!escalationState(b.req)) - Number(!!escalationState(a.req)) || issueAgeHours(b.i) - issueAgeHours(a.i));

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
  // A check that already failed in the demo data shows straight away, so the blocked state is visible without setup.
  const seeded = !failDone && fIssue && fIssue.status !== 'closed' ? failedProof(fIssue) : null;
  const shown = failDone ?? (seeded && fIssue ? { id: fIssue.id, kind: (seeded.source === 'Sensor reading' ? 'sensor' : seeded.source === 'Shopkeeper' ? 'shop' : 'rep') as Fail, reopened: false } : null);

  const record = () => {
    if (!fIssue || !fCooler) return;
    if (fail === 'sensor') dispatch({ type: 'SENSOR_CHECK', issueId: fIssue.id, ok: false });
    else if (fail === 'shop' && fReq) dispatch({ type: 'SHOP_CONFIRM', requestId: fReq.id, working: false });
    else dispatch({ type: 'REP_VERIFY', issueId: fIssue.id, by: fCooler.rep, ok: false });
    setFailDone({ id: fIssue.id, kind: fail });
    toast(fail === 'shop' ? 'Shop says not fixed · close stays blocked' : 'Check failed · close is blocked', 'warning');
  };
  const reopenFailed = () => {
    if (!shown) return;
    const f = FAILS.find((x) => x.k === shown.kind)!;
    dispatch({ type: 'REOPEN_ISSUE', issueId: shown.id, reason: `Verification failed: ${f.label.toLowerCase()}${shown.kind === 'power' ? ' — re-check once power is back' : ''}` });
    setFailDone({ ...shown, reopened: true });
    toast(`${shown.id} reopened · choose the next action`, 'warning');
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
      <FlowHead role="Desk · Manager" stage="Stage 6 · Close and check" links={[{ label: 'Verify and close', href: '#/issues?tab=open&work=verify' }, { label: 'Repairs late', href: '#/issues?tab=open&work=overdue' }, { label: 'Resolved this week', href: '#/issues?tab=closed&resolved=week' }]}>
        Verifying a repair and closing with proof happen in Problems, in the same drawer. This page covers what happens when it doesn’t go to plan: a check that fails, a closed problem that comes back, and a repair that is late enough to escalate.
      </FlowHead>
      <div className="sf-split">
        <div className="wf-box sf-card" data-failed-verification>
          <div className="wf-box__h">A · Verification fails <span className="wf-tag">repair reported done</span></div>
          {!fIssue ? (
            <p className="small muted">No repairs are waiting for a check. Mark one done in Problems first.</p>
          ) : shown ? (
            <>
              <ul className="wf-list wf-list--plain">
                <li><strong>{fIssue.id}</strong> · {fCooler?.shop} · {fCooler?.type}</li>
                <li><strong>Check:</strong> {FAILS.find((x) => x.k === shown.kind)!.label} · {fmtDateTime(seeded?.at ?? nowIso())}</li>
                {seeded && <li><strong>Found:</strong> {seeded.detail}</li>}
                {fIssue.shopkeeper?.working === false && <li><strong>Shop:</strong> replied “2 — Still need help” · supporting only</li>}
              </ul>
              <Callout tone={shown.kind === 'shop' ? 'warning' : 'critical'} icon={shown.kind === 'power' ? <Zap size={16} /> : <AlertTriangle size={16} />} title={shown.kind === 'shop' ? 'Not proof on its own' : 'Not fixed · close is blocked'}>
                {NEXT[shown.kind]}
              </Callout>
              <div className="form-actions form-actions--start">
                {shown.kind === 'shop' ? (
                  <button className="btn btn--primary" onClick={() => setQuery({ problem: fIssue.id })}><PanelRight size={14} aria-hidden /> Get proof in the drawer</button>
                ) : shown.reopened ? (
                  <>
                    <a className="btn btn--primary" href={`#/issues/${fIssue.id}/act`}>Choose next action</a>
                    <button className="btn" onClick={() => setQuery({ problem: fIssue.id })}>Open drawer</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn--danger" onClick={reopenFailed} data-reopen-failed><RotateCcw size={14} aria-hidden /> Reopen problem</button>
                    <button className="btn" onClick={() => setQuery({ problem: fIssue.id })}>Open drawer</button>
                  </>
                )}
                <button className="btn btn--ghost" onClick={() => { setFailDone(null); setFailId(awaiting.find((i) => i.id !== fIssue.id && !failedProof(i))?.id ?? awaiting.find((i) => i.id !== fIssue.id)?.id ?? fIssue.id); }}>Try another</button>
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
          {reopenedOpen.length > 0 && !reopened && (
            <ul className="sf-exlist" aria-label="Already reopened">
              {reopenedOpen.slice(0, 2).map((i) => (
                <ExampleRow key={i.id} issue={i} chip={<span className="sf-flag sf-flag--warn">Reopened · raised {i.reopenCount + 1} times</span>} meta={[...i.events].reverse().find((e) => e.title === 'Issue reopened')?.detail ?? i.title} />
              ))}
            </ul>
          )}
          {!rIssue ? (
            <p className="small muted">No closed problems yet.</p>
          ) : reopened ? (
            <>
              <p className="verif"><ShieldCheck size={16} aria-hidden /> {rIssue.id} is open again · raised {rIssue.reopenCount + 1} times</p>
              <p className="small muted">Reason: {why}{note.trim() ? ` · ${note.trim()}` : ''}. History is kept on the same problem.</p>
              <div className="form-actions form-actions--start">
                <a className="btn btn--primary" href={`#/issues/${rIssue.id}/act`}>Choose next action</a>
                <button className="btn" onClick={() => setQuery({ problem: rIssue.id })}>Open drawer</button>
                <button className="btn btn--ghost" onClick={() => { setReopened(null); setWhy(''); setNote(''); setRId(state.issues.find((i) => i.status === 'closed')?.id ?? ''); }}>Reopen another</button>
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

      <div className="wf-box sf-card" data-escalations>
        <div className="wf-box__h"><Flag size={14} aria-hidden /> C · Repair late: follow up or escalate <span className="wf-tag">48-hour target</span></div>
        {late.length === 0 ? <p className="small muted">No repairs past 48 hours. Nothing to escalate.</p> : (
          <ul className="sf-exlist">
            {late.slice(0, 4).map(({ i, req }) => {
              const esc = escalationState(req);
              return (
                <li key={i.id} className="sf-ex">
                  <div className="sf-ex__main">
                    <div className="sf-ex__t"><strong>{i.id}</strong> · {state.coolers.find((c) => c.id === i.coolerId)?.shop} {esc ? <span className="sf-flag sf-flag--crit">{esc.label} · {esc.status}</span> : <span className="sf-flag">Not escalated</span>}</div>
                    <div className="sf-ex__m">{req!.id} · open {Math.round(issueAgeHours(i))}h, past the 48h target{esc ? ` · to ${esc.esc.to}` : ''}</div>
                  </div>
                  <span className="sf-ex__acts">
                    <a className="btn btn--sm btn--ghost" href={`#/requests/${req!.id}`}>Repair job</a>
                    <button className="btn btn--sm" onClick={() => setQuery({ problem: i.id })}><PanelRight size={13} aria-hidden /> Open drawer</button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <Note n={3}>The manager escalates from the problem drawer or the repair job; the desk records the follow-up there. The same request is escalated, never duplicated, and the shop gets a delay update.</Note>
      </div>
    </div>
  );
}
