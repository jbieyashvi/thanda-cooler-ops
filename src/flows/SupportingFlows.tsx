import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, RotateCcw, ArrowRight, ArrowLeft, PanelRight, Zap, Store, Monitor, Smartphone, ShieldCheck, Flag,
  ChevronLeft, ChevronRight, Check, CheckCheck, MoreVertical, Phone, Video, Paperclip, Mic, Smile,
} from 'lucide-react';
import { useStore, canMessage } from '../state/store';
import { useRoute, setQuery } from '../state/router';
import { activeRequestsFor, diagnosisOf, proofOf, isRepairOverdue, escalationState, issueAgeHours } from '../data/derive';
import { messageText, MESSAGE_KIND_LABEL } from '../data/messages';
import { messagesFor, contactLine } from '../components/ShopUpdates';
import { fmtDate, fmtDateTime, fmtTime, nowIso } from '../data/time';
import type { Issue, ShopMessage } from '../data/types';
import { MobileApp } from './MobileApp';
import { Callout } from '../components/ui';

/**
 * Supporting flows: the roles and moments around the two high-fidelity experiences (Manager, Service Desk).
 * Each flow states its goal and role, then walks through numbered steps one at a time.
 * Every example is read from the same live demo data, so IDs match the Problems list, the board and the phone app.
 */
const TABS = [
  { k: 'w1', role: 'Service desk', title: 'Assess the problem' },
  { k: 'w2', role: 'Field rep', title: 'Inspect on the phone' },
  { k: 'w3', role: 'Shopkeeper', title: 'Shopkeeper updates' },
  { k: 'w4', role: 'Desk · Manager', title: 'Verify, reopen, escalate' },
] as const;
export const FLOW_CRUMB: Record<string, string> = { w1: 'W1 · Service desk', w2: 'W2 · Field rep', w3: 'W3 · Shopkeeper', w4: 'W4 · Desk and manager' };

export function SupportingFlows({ tab }: { tab: string }) {
  const on = TABS.find((t) => t.k === tab) ?? TABS[0];
  return (
    <div className="page wf-page sfx-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Supporting flows · lower fidelity</div>
          <h1>Supporting flows</h1>
          <p className="page-head__sub">The roles and edge cases around the Manager and Service Desk screens. Same live demo data: a problem ID here is the same problem in Problems, on the board and on the rep’s phone.</p>
        </div>
      </div>
      <div className="tabs sf-tabs" role="tablist" aria-label="Supporting flow">
        {TABS.map((t) => (
          <a key={t.k} role="tab" aria-selected={on.k === t.k} className={`tab ${on.k === t.k ? 'is-on' : ''}`} href={`#/flows/${t.k}`}>
            <span className="sf-tab__k">{t.k.toUpperCase()}</span> {t.title}
          </a>
        ))}
      </div>
      {on.k === 'w2' ? <W2 /> : on.k === 'w3' ? <W3 /> : on.k === 'w4' ? <W4 /> : <W1 />}
    </div>
  );
}

// ---------- Shared layout: intro, numbered steps, one step at a time ----------
const ROLE_ICON: Record<string, React.ReactNode> = {
  'Service desk': <Monitor size={14} aria-hidden />,
  'Field rep': <Smartphone size={14} aria-hidden />,
  Shopkeeper: <Store size={14} aria-hidden />,
  'Desk · Manager': <Monitor size={14} aria-hidden />,
};

function FlowIntro({ role, stage, goal, links = [] }: { role: string; stage: string; goal: string; links?: { label: string; href: string }[] }) {
  return (
    <header className="sfx-intro">
      <div className="sfx-intro__meta">
        <span className="sf-chip">{ROLE_ICON[role]} {role}</span>
        <span className="sfx-intro__stage">{stage}</span>
      </div>
      <p className="sfx-intro__goal"><span className="sfx-intro__lbl">Goal</span>{goal}</p>
      {links.length > 0 && (
        <div className="sfx-intro__links">
          <span className="sfx-intro__lbl">In the main screens</span>
          {links.map((l) => <a key={l.href} href={l.href}>{l.label} <ArrowRight size={12} aria-hidden /></a>)}
        </div>
      )}
    </header>
  );
}

type Step = { title: string; lead?: React.ReactNode; body?: React.ReactNode };

function Steps({ steps, at, onGo, label, attr }: { steps: Step[]; at: number; onGo: (i: number) => void; label: string; attr?: Record<string, string> }) {
  const i = Math.min(at, steps.length - 1);
  const s = steps[i];
  const n = steps.length;
  return (
    <section className="sfx-steps" aria-label={label} {...attr}>
      <ol className="sfx-rail" aria-label="Steps">
        {steps.map((x, k) => (
          <li key={x.title}>
            <button className={`sfx-rail__b ${k === i ? 'is-on' : ''} ${k < i ? 'is-done' : ''}`} aria-current={k === i ? 'step' : undefined} onClick={() => onGo(k)}>
              <span className="sfx-rail__n" aria-hidden>{k < i ? <Check size={12} strokeWidth={3} /> : k + 1}</span>
              <span className="sfx-rail__t">{x.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="sfx-step" data-step={i + 1}>
        <div className="sfx-step__k">Step {i + 1} of {n}</div>
        <h2 className="sfx-step__t">{s.title}</h2>
        {s.lead && <p className="sfx-step__lead">{s.lead}</p>}
        {s.body && <div className="sfx-step__body">{s.body}</div>}
        <div className="sfx-step__nav">
          <button className="btn" disabled={i === 0} onClick={() => onGo(i - 1)} data-step-prev><ChevronLeft size={15} aria-hidden /> Previous</button>
          <button className="btn" disabled={i === n - 1} onClick={() => onGo(i + 1)} data-step-next>
            {i < n - 1 ? <>Next<span className="sfx-step__next"> · {steps[i + 1].title}</span></> : 'Next'} <ChevronRight size={15} aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}

function Rule({ children }: { children: React.ReactNode }) {
  return <p className="sfx-rule">{children}</p>;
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
    <li className="sfx-row">
      <div className="sfx-row__main">
        <div className="sfx-row__t"><strong>{issue.id}</strong> · {c?.shop} {chip}</div>
        <div className="sfx-row__m">{c?.id} · {c?.type} · {meta ?? issue.title}</div>
      </div>
      <button className="btn btn--sm" onClick={() => setQuery({ problem: issue.id })} {...attr}><PanelRight size={13} aria-hidden /> Open drawer</button>
    </li>
  );
}

// ---------- W1 Assess ----------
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
  const [at, setAt] = useState(0);
  const open = state.issues.filter((i) => i.status !== 'closed' && i.category !== 'low_sales');
  const groups = (Object.keys(VERDICT) as Verdict[]).map((v) => ({ v, items: open.filter((i) => verdictOf(i) === v) }));
  const steps: Step[] = [
    {
      title: 'Pick a problem',
      lead: 'Open problems, grouped by what is known so far. Opening one shows the same drawer the desk uses in Problems.',
      body: (
        <div className="sfx-groups" data-w1-examples>
          {groups.map(({ v, items }, gi) => (
            <div key={v} className="sfx-group">
              <div className="sfx-group__h">{VERDICT[v].label} <span className="muted">· {items.length} open</span></div>
              {items.length === 0 ? <p className="small muted">None open right now.</p> : (
                <ul className="sfx-rows">
                  {items.slice(0, 3).map((i, k) => (
                    <ExampleRow key={i.id} issue={i} meta={`${i.title} · ${i.evidence.length} evidence item${i.evidence.length === 1 ? '' : 's'}`} attr={gi === 0 && k === 0 ? { 'data-open-assessment': '' } : undefined} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      ),
    },
    {
      title: 'Read the evidence',
      lead: 'Evidence comes first, then the judgement. Every item in the drawer shows its source and the time it was recorded.',
      body: (
        <>
          <Rule>A high sensor reading alone is not proof of a fault. It is a reason to look.</Rule>
          <Rule>No power at the shop is never treated as misuse.</Rule>
        </>
      ),
    },
    {
      title: 'Record what is wrong',
      lead: 'The desk picks one of three judgements. It can change as more evidence arrives.',
      body: (
        <>
          <dl className="sfx-defs">
            {(Object.keys(VERDICT) as Verdict[]).map((v) => (
              <div key={v}><dt>{VERDICT[v].label}</dt><dd>{VERDICT[v].sub}</dd></div>
            ))}
          </dl>
          <Rule>A fault is confirmed only by a rep on site or a technician. Misuse stays “suspected” until a rep confirms it.</Rule>
        </>
      ),
    },
    {
      title: 'Choose the next action',
      lead: 'From the drawer the desk sends the problem on. Each choice becomes a row in the queue with an owner.',
      body: (
        <>
          <ul className="sfx-plain">
            <li><strong>Send a technician</strong> · fault confirmed or very likely</li>
            <li><strong>Request a rep inspection</strong> · cause unknown, someone needs to look</li>
            <li><strong>Talk to the shopkeeper</strong> · usage or stocking, not the cooler</li>
            <li><strong>Ask the manager</strong> · low sales, relocation or replacement</li>
          </ul>
          <div className="form-actions form-actions--start"><a className="btn btn--primary" href="#/issues">Go to Problems <ArrowRight size={14} aria-hidden /></a></div>
        </>
      ),
    },
  ];
  return (
    <div className="sfx">
      <FlowIntro role="Service desk" stage="Stage 2 · Understand" goal="Decide what is wrong with a cooler, from the evidence, before choosing a fix." links={[{ label: 'Problems list', href: '#/issues' }, { label: 'Coolers', href: '#/coolers' }]} />
      <div className="sfx-narrow"><Steps steps={steps} at={at} onGo={setAt} label="Assess the problem" /></div>
    </div>
  );
}

// ---------- W2 Mobile ----------
const PENDING_LABEL = { saved: 'Saved on this device', syncing: 'Syncing', synced: 'Synced', failed: 'Sync failed · Retry' } as const;
function W2() {
  const { state } = useStore();
  const [at, setAt] = useState(0);
  const rows = state.pending.map((p) => {
    const r = state.requests.find((x) => x.id === p.requestId);
    const i = r && state.issues.find((x) => x.id === r.issueId);
    return { p, r, i, c: r && state.coolers.find((x) => x.id === r.coolerId) };
  });
  const steps: Step[] = [
    { title: 'Start offline', lead: <>The phone starts with no signal. One report already failed to send twice: open it on the phone and press <strong>Retry</strong>. It waits for signal; nothing is lost.</> },
    { title: 'Sync saved reports', lead: <>Another report is saved on this device. Turn on <strong>Phone has connection</strong> in the controls and both reports sync to the desk by themselves.</> },
    { title: 'Inspect a task', lead: <>Open any task on the phone: cooling, temperature, Thanda share, a photo and notes. Tick <strong>Make the next sync fail</strong> to see Retry again.</> },
  ];
  return (
    <div className="sfx">
      <FlowIntro role="Field rep" stage="Stage 4 · On the ground" goal="Check a cooler on site and get the report to the desk, even on a weak network." links={[{ label: 'Rep visits', href: '#/field' }, { label: 'Phone 360×800', href: '#/mobile' }]} />
      <Steps steps={steps} at={at} onGo={setAt} label="Inspect on the phone" />
      <div className="sfx-stage">
        <MobileApp />
        <aside className="sfx-desk" aria-label="Where the reports land">
          <div className="sfx-desk__h">On the desk</div>
          {rows.length === 0 ? <p className="small muted">No reports waiting.</p> : (
            <ul className="sfx-desk__list">
              {rows.map(({ p, r, i, c }) => (
                <li key={p.id}>
                  <span className={`sf-sync sf-sync--${p.state}`}>{PENDING_LABEL[p.state]}</span>
                  <span className="sfx-desk__t">{c?.shop} · {r?.id}</span>
                  {i && <button className="btn btn--sm btn--ghost" onClick={() => setQuery({ problem: i.id })}>{i.id} <ArrowRight size={12} aria-hidden /></button>}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------- W3 Shopkeeper updates: a WhatsApp preview of the real messages for one problem ----------
type Moment = 'received' | 'ack' | 'visit' | 'delay' | 'resolved';
const MOMENTS: { k: Moment; label: string; sub: string; rule: string; kinds: ShopMessage['kind'][] }[] = [
  { k: 'received', label: 'Complaint received', sub: 'The owner reports on a call, WhatsApp or to the rep. The desk logs it and the owner gets a complaint ID.', rule: 'No consent, or “no updates”: nothing is sent. A rep call on the next route day is the fallback.', kinds: ['received'] },
  { k: 'ack', label: 'Job opened', sub: 'A repair or inspection job is open. The owner gets its request ID, the one reference for every later message.', rule: 'Messages go out in the owner’s recorded language.', kinds: ['ack'] },
  { k: 'visit', label: 'Visit confirmed', sub: 'Sent only when a time is actually booked with the technician or rep.', rule: '“Assigned · awaiting schedule” is never shown to the owner as a time.', kinds: ['visit'] },
  { k: 'delay', label: 'Delay', sub: 'The repair is past its target. The owner hears it has been escalated.', rule: 'One delay message per escalation, never a stream of reminders.', kinds: ['delay'] },
  { k: 'resolved', label: 'Fixed and verified', sub: 'Work reported done, “is it cooling?”, the owner’s reply, then the verified fix.', rule: 'The owner’s “1 — Yes, working” is supporting only. Closing still needs a sensor reading or a rep check.', kinds: ['done', 'confirm', 'reply', 'resolved'] },
];

/** Reply chips the owner would see under the latest message, by what that message asks. */
function quickReplies(kind: ShopMessage['kind'], hi: boolean): string[] {
  switch (kind) {
    case 'visit': return hi ? ['ठीक है', 'बदलें'] : ['OK', 'CHANGE'];
    case 'done':
    case 'confirm': return hi ? ['1 — हाँ, ठीक है', '2 — मदद चाहिए'] : ['1 — Yes, working', '2 — Still need help'];
    case 'resolved': return hi ? ['धन्यवाद', '2 — फिर से गरम'] : ['Thank you', '2 — Not cooling again'];
    case 'delay': return hi ? ['ठीक है', 'मुझे कॉल करें'] : ['OK', 'Please call me'];
    default: return hi ? ['धन्यवाद', 'मुझे कॉल करें'] : ['Thank you', 'Please call me'];
  }
}

function W3() {
  const { state } = useStore();
  const { query } = useRoute();
  const threads = state.issues
    .map((i) => ({ i, msgs: messagesFor(i, state.requests, state.messages) }))
    .filter((t) => t.msgs.length > 0);
  const isWa = (t: (typeof threads)[number]) => t.msgs.every((m) => m.channel !== 'sms');
  const exampleFor = (m: (typeof MOMENTS)[number]) => {
    const last = threads.filter((t) => m.kinds.includes(t.msgs[t.msgs.length - 1].kind) && (m.k !== 'resolved' || t.i.status === 'closed'));
    const pool = last.length ? last : threads.filter((t) => t.msgs.some((x) => m.kinds.includes(x.kind)));
    return [...pool].sort((a, b) => Number(isWa(b)) - Number(isWa(a)) || b.msgs.length - a.msgs.length || Number(b.msgs.some((x) => x.lang === 'hi')) - Number(a.msgs.some((x) => x.lang === 'hi')))[0];
  };
  const idx = Math.max(0, MOMENTS.findIndex((m) => m.k === query.get('msg')));
  const moment = MOMENTS[idx];
  const pinned = query.get('issue');
  const picked = threads.find((t) => t.i.id === pinned) ?? exampleFor(moment);
  const c = picked && state.coolers.find((x) => x.id === picked.i.coolerId);
  const reqOf = (m: ShopMessage) => state.requests.find((r) => r.id === m.requestId);
  const focusKinds = pinned ? [] : moment.kinds;
  // Show the thread up to the moment being explained, so the chat reads as it did at that point.
  // The last moment shows the full close-out; earlier ones stop at the first matching message.
  const hits = picked ? picked.msgs.flatMap((m, k) => (focusKinds.includes(m.kind) ? [k] : [])) : [];
  const cut = hits.length ? (moment.k === 'resolved' ? hits[hits.length - 1] : hits[0]) : -1;
  const shown = picked ? (cut >= 0 ? picked.msgs.slice(0, cut + 1) : picked.msgs) : [];
  const lastIn = [...shown].reverse().find((m) => !m.fromShop);
  const hi = (c?.lang ?? 'en') === 'hi';
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = body.current; if (el) el.scrollTop = el.scrollHeight; }, [picked?.i.id, idx, shown.length]);

  const steps: Step[] = MOMENTS.map((m) => {
    const ex = exampleFor(m);
    return {
      title: m.label,
      lead: m.sub,
      body: (
        <>
          <Rule>{m.rule}</Rule>
          <p className="sfx-meta">
            Example: {ex ? <>{ex.i.id} · {state.coolers.find((x) => x.id === ex.i.coolerId)?.shop}</> : 'none in the data yet'}
            {pinned && ex && pinned !== ex.i.id && <> · <button className="linkish" onClick={() => setQuery({ issue: null })}>show it</button></>}
          </p>
        </>
      ),
    };
  });

  return (
    <div className="sfx">
      <FlowIntro role="Shopkeeper" stage="Stage 5 · Keep informed · alongside 3–6" goal="Keep the shop owner informed at the five moments that matter, in their language, with one reference ID." links={[{ label: 'Log complaint', href: '#/issues?log=1' }, { label: 'Problems list', href: '#/issues' }]} />
      <div className="sfx-two">
        <Steps steps={steps} at={idx} onGo={(k) => setQuery({ msg: MOMENTS[k].k, issue: null })} label="Moments the owner hears about" attr={{ 'data-w3-moments': '' }} />

        <div className="sfx-preview" data-w3-thread>
          {!picked || !c ? <p className="small muted">No messages in the demo data yet. Log a complaint in Problems to start one.</p> : (
            <>
              <div className="sfx-preview__bar">
                <span className="simtag simtag--ns">Simulated · Not sent</span>
                <span className="sfx-preview__who">{c.owner} · {c.shop}</span>
              </div>
              <div className="wa" role="region" aria-label={`WhatsApp preview of updates to ${c.owner}`}>
                <div className="wa__head">
                  <ArrowLeft size={18} aria-hidden />
                  <span className="wa__avatar" aria-hidden>T</span>
                  <span className="wa__name">
                    <strong>Thanda Cooler Care <span className="wa__badge" aria-label="Business account"><Check size={9} strokeWidth={4} /></span></strong>
                    <span>Business account</span>
                  </span>
                  <span className="wa__icons" aria-hidden><Video size={18} /><Phone size={17} /><MoreVertical size={18} /></span>
                </div>
                <div className="wa__body" ref={body}>
                  <div className="wa__sys">Updates about complaint {picked.i.id}. Replies go to the Thanda service desk.</div>
                  {shown.map((m, k) => {
                    const day = fmtDate(m.at);
                    const newDay = k === 0 || fmtDate(shown[k - 1].at) !== day;
                    const text = m.fromShop ? (picked.i.shopkeeper?.working === false ? '2 — Still need help' : '1 — Yes, working') : messageText(m, reqOf(m), c);
                    return (
                      <div key={m.id} className="wa__item">
                        {newDay && <div className="wa__day">{day}</div>}
                        <div className={`wa__msg ${m.fromShop ? 'wa__msg--out' : 'wa__msg--in'} ${focusKinds.includes(m.kind) ? 'is-focus' : ''}`} data-msg-kind={m.kind} title={m.fromShop ? 'Shopkeeper reply' : MESSAGE_KIND_LABEL[m.kind]}>
                          <span className="wa__text" lang={m.lang === 'hi' && !m.fromShop ? 'hi' : 'en'}>{text}</span>
                          <span className="wa__time">{fmtTime(m.at)}{m.fromShop && <CheckCheck size={14} aria-label="Read" className="wa__read" />}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {lastIn && canMessage(c) && (
                  <div className="wa__quick" aria-label="Quick replies the owner sees (preview)">
                    {quickReplies(lastIn.kind, hi).map((q) => <span key={q} className="wa__qr">{q}</span>)}
                  </div>
                )}
                <div className="wa__compose" aria-hidden>
                  <span className="wa__input"><Smile size={18} /><span className="wa__ph">Message</span><Paperclip size={17} /></span>
                  <span className="wa__mic"><Mic size={17} /></span>
                </div>
              </div>
              <dl className="sfx-facts">
                <div><dt>Problem</dt><dd>{picked.i.id} · {c.id}</dd></div>
                <div><dt>Contact</dt><dd>{contactLine(c)}</dd></div>
                {picked.i.intake && <div><dt>Logged</dt><dd>{picked.i.intake.via === 'phone' ? 'Helpline call' : picked.i.intake.via === 'rep' ? 'Told the rep' : picked.i.intake.via} · {fmtDateTime(picked.i.intake.at)}</dd></div>}
                {!isWa(picked) && <div><dt>Channel</dt><dd>Sent by SMS; shown in the chat layout</dd></div>}
              </dl>
              <div className="sfx-preview__acts">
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

// ---------- W4 Verify, reopen, escalate ----------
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
const CASES = [
  { k: 'failed', label: 'Failed verification' },
  { k: 'reopen', label: 'Reopen problem' },
  { k: 'late', label: 'Repair late' },
] as const;

function W4() {
  const { query } = useRoute();
  const on = CASES.find((c) => c.k === query.get('case')) ?? CASES[0];
  return (
    <div className="sfx">
      <FlowIntro role="Desk · Manager" stage="Stage 6 · Close and check" goal="Handle a repair that does not go to plan: a failed check, a problem that comes back, or a repair that runs late." links={[{ label: 'Verify and close', href: '#/issues?tab=open&work=verify' }, { label: 'Repairs late', href: '#/issues?tab=open&work=overdue' }, { label: 'Resolved this week', href: '#/issues?tab=closed&resolved=week' }]} />
      <div className="sfx-narrow">
        <div className="seg sfx-cases" role="tablist" aria-label="Scenario">
          {CASES.map((c) => (
            <button key={c.k} role="tab" aria-selected={on.k === c.k} className={`seg__btn ${on.k === c.k ? 'is-on' : ''}`} onClick={() => setQuery({ case: c.k })} data-case={c.k}>{c.label}</button>
          ))}
        </div>
        {on.k === 'reopen' ? <W4Reopen /> : on.k === 'late' ? <W4Late /> : <W4Failed />}
      </div>
    </div>
  );
}

function W4Failed() {
  const { state, dispatch, toast } = useStore();
  const [at, setAt] = useState(0);
  const failedProof = (i: Issue) => { const p = proofOf(i, activeRequestsFor(i.id, state.requests)[0]); return p && !p.ok ? p : null; };
  const awaiting = state.issues
    .filter((i) => i.status !== 'closed' && activeRequestsFor(i.id, state.requests).some((r) => r.stage === 'awaiting_verification'))
    .sort((a, b) => Number(!!failedProof(b)) - Number(!!failedProof(a)));
  const [failId, setFailId] = useState(awaiting[0]?.id ?? '');
  const [fail, setFail] = useState<Fail>('rep');
  const [failDone, setFailDone] = useState<{ id: string; kind: Fail; reopened?: boolean } | null>(null);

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
    setAt(2);
  };
  const reopenFailed = () => {
    if (!shown) return;
    const f = FAILS.find((x) => x.k === shown.kind)!;
    dispatch({ type: 'REOPEN_ISSUE', issueId: shown.id, reason: `Verification failed: ${f.label.toLowerCase()}${shown.kind === 'power' ? ' — re-check once power is back' : ''}` });
    setFailDone({ ...shown, reopened: true });
    toast(`${shown.id} reopened · choose the next action`, 'warning');
  };

  const steps: Step[] = !fIssue ? [{ title: 'Pick a repair', lead: 'No repairs are waiting for a check. Mark one done in Problems first.' }] : [
    {
      title: 'Pick a repair',
      lead: 'A technician has reported the work done. It is not closed until a check proves the cooler is cold.',
      body: (
        <>
          <IssuePicker issues={awaiting} value={fIssue.id} onChange={(v) => { setFailDone(null); setFailId(v); }} />
          <p className="sfx-meta">{fCooler?.shop} · {fCooler?.id} · {fCooler?.type}{fReq ? ` · ${fReq.id}` : ''}{seeded ? ' · a check has already failed' : ''}</p>
        </>
      ),
    },
    {
      title: 'Record the check',
      lead: shown ? 'This check is recorded on the problem.' : 'What did the check find?',
      body: shown ? (
        <dl className="sfx-facts">
          <div><dt>Check</dt><dd>{FAILS.find((x) => x.k === shown.kind)!.label} · {fmtDateTime(seeded?.at ?? nowIso())}</dd></div>
          {seeded && <div><dt>Found</dt><dd>{seeded.detail}</dd></div>}
          {fIssue.shopkeeper?.working === false && <div><dt>Shop</dt><dd>Replied “2 — Still need help” · supporting only</dd></div>}
        </dl>
      ) : (
        <>
          <fieldset className="wf-radios">
            <legend className="sr-only">What the check found</legend>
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
      ),
    },
    {
      title: 'Decide what happens next',
      lead: shown ? undefined : 'Record a failed check in step 2 first.',
      body: shown ? (
        <>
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
            <button className="btn btn--ghost" onClick={() => { setFailDone(null); setFailId(awaiting.find((i) => i.id !== fIssue.id && !failedProof(i))?.id ?? awaiting.find((i) => i.id !== fIssue.id)?.id ?? fIssue.id); setAt(0); }}>Try another</button>
          </div>
          <Rule>“Done” from a technician is never proof. Only a cold sensor reading or a rep check closes it.</Rule>
        </>
      ) : null,
    },
  ];
  return <Steps steps={steps} at={at} onGo={setAt} label="Failed verification" attr={{ 'data-failed-verification': '' }} />;
}

function W4Reopen() {
  const { state, dispatch, toast } = useStore();
  const [at, setAt] = useState(0);
  const closedList = state.issues.filter((i) => i.status === 'closed');
  const reopenedOpen = state.issues.filter((i) => i.status !== 'closed' && i.reopenCount > 0 && i.category !== 'low_sales');
  const [rId, setRId] = useState(closedList[0]?.id ?? '');
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [reopened, setReopened] = useState<string | null>(null);
  const rIssue = state.issues.find((i) => i.id === (reopened ?? rId));
  const rc = rIssue && state.coolers.find((c) => c.id === rIssue.coolerId);
  const doReopen = () => {
    if (!rIssue || !why) return;
    dispatch({ type: 'REOPEN_ISSUE', issueId: rIssue.id, reason: `${why}${note.trim() ? ` · ${note.trim()}` : ''}` });
    setReopened(rIssue.id);
    toast(`${rIssue.id} reopened · same problem, no duplicate`, 'warning');
  };

  const steps: Step[] = !rIssue ? [{ title: 'Pick a closed problem', lead: 'No closed problems yet.' }] : [
    {
      title: 'Pick a closed problem',
      lead: 'A problem closed with proof can still come back. Reopening keeps its history; no duplicate is created.',
      body: (
        <>
          {reopened ? <p className="sfx-meta">{rIssue.id} is open again. Use “Reopen another” in step 3 to start over.</p> : (
            <>
              <IssuePicker issues={closedList} value={rIssue.id} onChange={setRId} label="Closed" />
              <p className="sfx-meta">{rc?.shop} · closed {rIssue.closedAt ? fmtDateTime(rIssue.closedAt) : ''}{rIssue.verification ? ` · proof: ${rIssue.verification.source.toLowerCase()}` : ''}</p>
            </>
          )}
          {reopenedOpen.length > 0 && !reopened && (
            <div className="sfx-group">
              <div className="sfx-group__h">Already reopened</div>
              <ul className="sfx-rows">
                {reopenedOpen.slice(0, 2).map((i) => (
                  <ExampleRow key={i.id} issue={i} chip={<span className="sf-flag sf-flag--warn">Raised {i.reopenCount + 1} times</span>} meta={[...i.events].reverse().find((e) => e.title === 'Issue reopened')?.detail ?? i.title} />
                ))}
              </ul>
            </div>
          )}
        </>
      ),
    },
    {
      title: 'Say why',
      lead: 'The reason goes on the problem’s history, so the next person sees why it came back.',
      body: reopened ? <p className="sfx-meta">Reason recorded: {why}{note.trim() ? ` · ${note.trim()}` : ''}</p> : (
        <>
          <fieldset className="wf-radios">
            <legend className="sr-only">Why reopen?</legend>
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
        </>
      ),
    },
    {
      title: 'Reopen',
      lead: reopened ? undefined : why ? <>Reopen <strong>{rIssue.id}</strong> · {why}{note.trim() ? ` · ${note.trim()}` : ''}</> : 'Choose a reason in step 2 first.',
      body: reopened ? (
        <>
          <p className="verif"><ShieldCheck size={16} aria-hidden /> {rIssue.id} is open again · raised {rIssue.reopenCount + 1} times</p>
          <div className="form-actions form-actions--start">
            <a className="btn btn--primary" href={`#/issues/${rIssue.id}/act`}>Choose next action</a>
            <button className="btn" onClick={() => setQuery({ problem: rIssue.id })}>Open drawer</button>
            <button className="btn btn--ghost" onClick={() => { setReopened(null); setWhy(''); setNote(''); setRId(state.issues.find((i) => i.status === 'closed')?.id ?? ''); setAt(0); }}>Reopen another</button>
          </div>
        </>
      ) : (
        <>
          <div className="form-actions form-actions--start">
            <button className="btn btn--danger" disabled={!why} onClick={doReopen} data-reopen-closed-btn><RotateCcw size={14} aria-hidden /> Reopen problem</button>
          </div>
          <Rule>Reopening reuses the same problem and its history. No duplicate is created.</Rule>
        </>
      ),
    },
  ];
  return <Steps steps={steps} at={at} onGo={setAt} label="Reopen a closed problem" attr={{ 'data-reopen-closed': '' }} />;
}

function W4Late() {
  const { state } = useStore();
  const [at, setAt] = useState(0);
  const late = state.issues
    .map((i) => ({ i, req: activeRequestsFor(i.id, state.requests).find((r) => r.actionType === 'technician') }))
    .filter(({ i, req }) => req && req.stage !== 'awaiting_verification' && (isRepairOverdue(req, i) || escalationState(req)))
    .sort((a, b) => Number(!!escalationState(b.req)) - Number(!!escalationState(a.req)) || issueAgeHours(b.i) - issueAgeHours(a.i));
  const steps: Step[] = [
    {
      title: 'Spot late repairs',
      lead: 'A technician repair has a 48-hour target. These are past it.',
      body: late.length === 0 ? <p className="small muted">No repairs past 48 hours. Nothing to escalate.</p> : (
        <ul className="sfx-rows">
          {late.slice(0, 4).map(({ i, req }) => {
            const esc = escalationState(req);
            return (
              <li key={i.id} className="sfx-row">
                <div className="sfx-row__main">
                  <div className="sfx-row__t"><strong>{i.id}</strong> · {state.coolers.find((c) => c.id === i.coolerId)?.shop} {esc ? <span className="sf-flag sf-flag--crit">{esc.label} · {esc.status}</span> : <span className="sf-flag">Not escalated</span>}</div>
                  <div className="sfx-row__m">{req!.id} · open {Math.round(issueAgeHours(i))}h{esc ? ` · to ${esc.esc.to}` : ''}</div>
                </div>
                <span className="sfx-row__acts">
                  <a className="btn btn--sm btn--ghost" href={`#/requests/${req!.id}`}>Repair job</a>
                  <button className="btn btn--sm" onClick={() => setQuery({ problem: i.id })}><PanelRight size={13} aria-hidden /> Open drawer</button>
                </span>
              </li>
            );
          })}
        </ul>
      ),
    },
    {
      title: 'Follow up or escalate',
      lead: 'The manager escalates from the problem drawer or the repair job; the desk records the follow-up there.',
      body: (
        <>
          <Rule>The same request is escalated, never duplicated, and the shop gets one delay update.</Rule>
          <div className="form-actions form-actions--start"><a className="btn btn--primary" href="#/issues?tab=open&work=overdue"><Flag size={14} aria-hidden /> Open repairs late</a></div>
        </>
      ),
    },
  ];
  return <Steps steps={steps} at={at} onGo={setAt} label="Repair late" attr={{ 'data-escalations': '' }} />;
}
