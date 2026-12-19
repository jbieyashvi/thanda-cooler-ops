import { useState } from 'react';
import { ShieldCheck, AlertTriangle, MessageSquare, Phone, RotateCcw, CheckCircle2, Radio, ClipboardCheck } from 'lucide-react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { activeRequestsFor, ACTION_LABEL, issueAgeHours, TARGET_HOURS } from '../data/derive';
import { fmtDateTime, fmtDuration, fmtAgo, isoDateOnly, addHours, nowIso, todayIso } from '../data/time';
import { messageText, MESSAGE_KIND_LABEL } from '../data/messages';
import type { Issue, ShopMessage } from '../data/types';
import { MobileApp } from './MobileApp';
import { Callout, Badge } from '../components/ui';

const TABS = [
  ['w1', 'W1 · Understand the problem'],
  ['w2', 'W2 · Mobile inspection'],
  ['w3', 'W3 · Shopkeeper messages'],
  ['w4', 'W4 · Close and check'],
] as const;

export function SupportingFlows({ tab }: { tab: string }) {
  return (
    <div className="page wf-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Lower-fidelity · wireframes</div>
          <h1>Supporting flows</h1>
          <p className="page-head__sub">These flows support Spot and Act. They are intentionally greyscale and annotated — they show structure and rules, not final visual design. They still use live demo data.</p>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Supporting flow">
        {TABS.map(([k, l]) => (
          <a key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'is-on' : ''}`} href={`#/flows/${k}`}>{l}</a>
        ))}
      </div>
      {tab === 'w2' ? <W2 /> : tab === 'w3' ? <W3 /> : tab === 'w4' ? <W4 /> : <W1 />}
    </div>
  );
}

function Note({ n, children }: { n: number; children: React.ReactNode }) {
  return <div className="wf-note"><span className="wf-note__n">{n}</span><span>{children}</span></div>;
}

function IssuePicker({ issues, value, onChange }: { issues: Issue[]; value: string; onChange: (id: string) => void }) {
  const { state } = useStore();
  return (
    <label className="field field--inline wf-picker">
      <span>Issue</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {issues.map((i) => <option key={i.id} value={i.id}>{i.id} · {state.coolers.find((c) => c.id === i.coolerId)?.shop} · {i.title}</option>)}
      </select>
    </label>
  );
}

// ---------- W1 Understand ----------
function W1() {
  const { state } = useStore();
  const { query } = useRoute();
  const open = state.issues.filter((i) => i.status !== 'closed');
  const id = query.get('issue') ?? open.find((i) => i.category === 'power')?.id ?? open[0]?.id;
  const issue = state.issues.find((i) => i.id === id);
  const [assess, setAssess] = useState<Record<string, { v: string; reason: string; saved?: boolean }>>({});
  if (!issue) return <p className="muted">No open issues.</p>;
  const c = state.coolers.find((x) => x.id === issue.coolerId)!;
  const a = assess[issue.id] ?? { v: '', reason: '' };
  const set = (p: Partial<typeof a>) => setAssess((x) => ({ ...x, [issue.id]: { ...a, ...p, saved: false } }));
  const misuseOnPower = a.v === 'misuse' && issue.category === 'power';
  const needReason = a.v !== '' && a.reason.trim().length < 10;

  return (
    <div className="wf">
      <IssuePicker issues={open} value={issue.id} onChange={(v) => setQuery({ issue: v })} />
      <div className="wf-grid">
        <div className="wf-box">
          <div className="wf-box__h">Evidence <span className="wf-tag">source + time on every item</span></div>
          <ul className="wf-list">
            {issue.evidence.map((e) => (
              <li key={e.id}>
                <span className="wf-ico">{e.kind === 'sensor' ? <Radio size={14} /> : e.kind === 'inspection' ? <ClipboardCheck size={14} /> : <MessageSquare size={14} />}</span>
                <div><strong>{e.label}:</strong> {e.value}<div className="wf-meta">{e.source} · {fmtDateTime(e.at)}</div></div>
              </li>
            ))}
          </ul>
          <div className="wf-meta">{c.shop} · {c.type} · {c.type === 'Basic' ? 'no live data' : `sensor last seen ${c.lastSignal ? fmtAgo(c.lastSignal) : '—'}`}</div>
          <Note n={1}>Evidence is listed before any judgement so the agent reads facts first.</Note>
        </div>
        <div className="wf-box">
          <div className="wf-box__h">Assessment <span className="wf-tag">reason required</span></div>
          <fieldset className="wf-radios">
            <legend className="sr-only">Assessment</legend>
            {[
              ['fault', 'Technical fault', 'Equipment problem. Confirmed only by a rep who saw it on site or a technician report — a high temperature alone is not enough.'],
              ['misuse', 'Suspected misuse', 'Evidence suggests switched off, overloaded or used for other products. Stays “suspected” until a rep confirms.'],
              ['unknown', 'Unknown — needs a check', 'Not enough evidence. Default for basic coolers and no-signal smart coolers.'],
            ].map(([v, l, d]) => (
              <label key={v} className={`wf-radio ${a.v === v ? 'is-on' : ''}`}>
                <input type="radio" name="assess" checked={a.v === v} onChange={() => set({ v })} />
                <span><strong>{l}</strong><span className="wf-meta">{d}</span></span>
              </label>
            ))}
          </fieldset>
          {misuseOnPower && (
            <Callout tone="warning" icon={<AlertTriangle size={16} />} title="Power loss is not evidence of misuse">
              No power can be an area power cut. Record “Unknown” and request an inspection, unless a rep has verified the cooler was switched off at the shop.
            </Callout>
          )}
          <div className="field">
            <label htmlFor="w1-reason">Reason <span className="req">*</span></label>
            <textarea id="w1-reason" rows={3} value={a.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="What in the evidence supports this?" />
            {a.v && needReason && <p className="field-hint">Add at least 10 characters.</p>}
          </div>
          <div className="form-actions">
            <button className="btn" disabled={!a.v || needReason} onClick={() => setAssess((x) => ({ ...x, [issue.id]: { ...a, saved: true } }))}>Save assessment</button>
            <button className="btn btn--primary" onClick={() => navigate(`issues/${issue.id}/act`)}>What to do next</button>
          </div>
          {a.saved && <p className="small text-success" role="status">Assessment recorded as {a.v === 'misuse' ? '“suspected misuse” (not confirmed)' : a.v === 'fault' ? '“technical fault” (pending on-site confirmation unless a rep or technician has seen it)' : '“unknown”'} (prototype — local only).</p>}
          <Note n={2}>Misuse is always “suspected” until verified on site; it is never assigned automatically.</Note>
        </div>
      </div>
    </div>
  );
}

// ---------- W2 Mobile ----------
function W2() {
  return (
    <div className="wf">
      <div className="wf-annot">
        <Note n={1}>Designed for a 360×800 Android phone. Everything is saved on the device first (localStorage here), then synced.</Note>
        <Note n={2}>Turn the connection off, save an inspection, and see “Saved on this device · Waiting to sync”. Turn it back on to sync.</Note>
        <Note n={3}>“Make the next sync fail” shows the failure state with Retry. Nothing is lost on failure.</Note>
      </div>
      <MobileApp />
    </div>
  );
}

// ---------- W3 Messages ----------
function W3() {
  const { state, dispatch } = useStore();
  const { query } = useRoute();
  const reqs = state.requests.filter((r) => r.shopkeeperPref !== 'none' || state.messages.some((m) => m.requestId === r.id));
  const reqId = query.get('request') ?? reqs.find((r) => r.id === 'TH-10232')?.id ?? reqs[0]?.id;
  const req = state.requests.find((r) => r.id === reqId);
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  if (!req) return <p className="muted">No requests with shopkeeper updates.</p>;
  const c = state.coolers.find((x) => x.id === req.coolerId)!;
  const msgs = state.messages.filter((m) => m.requestId === req.id);
  const preview = (kind: ShopMessage['kind']): ShopMessage => ({ id: `p-${kind}`, requestId: req.id, coolerId: c.id, kind, at: nowIso(), channel: req.shopkeeperPref });
  const pref = req.shopkeeperPref;
  const issue = state.issues.find((i) => i.id === req.issueId)!;

  return (
    <div className="wf">
      <div className="wf-toolbar">
        <label className="field field--inline">
          <span>Request</span>
          <select value={req.id} onChange={(e) => setQuery({ request: e.target.value })}>
            {reqs.map((r) => <option key={r.id} value={r.id}>{r.id} · {state.coolers.find((x) => x.id === r.coolerId)?.shop}</option>)}
          </select>
        </label>
        <div className="segmented" role="radiogroup" aria-label="Message language">
          {(['en', 'hi'] as const).map((l) => <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? 'is-on' : ''} onClick={() => setLang(l)}>{l === 'en' ? 'English' : 'हिन्दी'}</button>)}
        </div>
      </div>
      <div className="wf-grid">
        <div className="wf-box">
          <div className="wf-box__h">Conversation <span className="wf-tag">simulated — not sent</span></div>
          <div className="chat" aria-label={`Messages with ${c.owner}`}>
            <div className="chat__head"><span className="avatar avatar--sm" aria-hidden>{c.owner[0]}</span> {c.owner} · {c.shop}</div>
            <div className="chat__body">
              {issue.complaint && (
                <div className="bubble bubble--in">
                  <div className="bubble__kind">{lang === 'hi' ? 'दुकानदार की शिकायत' : 'Shopkeeper reports a problem'}</div>
                  <div className="bubble__text">“{issue.complaint}”</div>
                  <div className="bubble__time">{fmtDateTime(issue.reportedAt)} · {issue.source === 'Helpline complaint' ? 'Helpline call, logged by service desk' : issue.source}</div>
                </div>
              )}
              {msgs.length === 0 && <p className="chat__empty">No messages sent yet.</p>}
              {msgs.map((m) => (
                <div key={m.id} className={`bubble ${m.fromShop ? 'bubble--in' : 'bubble--out'}`}>
                  <div className="bubble__kind">{m.fromShop ? 'Reply' : MESSAGE_KIND_LABEL[m.kind]}</div>
                  <div className="bubble__text">{m.fromShop ? (issue.shopkeeper?.working ? (lang === 'hi' ? '1 — हाँ, ठीक है' : '1 — Yes, working') : (lang === 'hi' ? '2 — अभी भी मदद चाहिए' : '2 — Still need help')) : messageText(m, req, c, lang)}</div>
                  <div className="bubble__time">{fmtDateTime(m.at)} · {m.channel === 'sms' ? 'SMS' : 'WhatsApp'}</div>
                </div>
              ))}
            </div>
          </div>
          {req.stage === 'awaiting_verification' && !issue.shopkeeper && pref !== 'none' && (
            <div className="form-actions">
              <span className="small muted">Simulate the reply:</span>
              <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: req.id, working: true })}>1 · Yes, working</button>
              <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: req.id, working: false })}>2 · Still need help</button>
            </div>
          )}
          <Note n={1}>A visit-time message is only sent after the slot is confirmed — never from the requested window.</Note>
        </div>
        <div className="wf-box">
          <div className="wf-box__h">Consent and fallback</div>
          <ul className="wf-list wf-list--plain">
            <li><strong>Preferred channel:</strong> {pref === 'whatsapp' ? 'WhatsApp' : pref === 'sms' ? 'SMS' : pref === 'call' ? 'Phone call by rep' : 'No updates'}</li>
            <li><strong>Consent:</strong> {c.consent || pref === 'whatsapp' || pref === 'sms' ? <Badge tone="success">Recorded</Badge> : <Badge tone="neutral">Not on file</Badge>}</li>
            <li><MessageSquare size={14} aria-hidden /> If WhatsApp delivery fails within 1 hour → resend as SMS.</li>
            <li><Phone size={14} aria-hidden /> If SMS fails or the owner prefers calls → rep calls on next route day.</li>
          </ul>
          <div className="wf-box__h">Reporting a problem</div>
          <div className="template">
            <div className="bubble__kind">Shopkeeper starts the chat on Thanda’s WhatsApp number</div>
            <pre className="template__text">{lang === 'hi'
              ? 'नमस्ते! कूलर में क्या दिक्कत है?\n1 = ठंडा नहीं कर रहा\n2 = चालू नहीं हो रहा\n3 = कुछ और\nफ़ोटो भेजने से मदद मिलेगी।'
              : 'Hello! What is wrong with your Thanda cooler?\n1 = Not cold\n2 = Not switching on\n3 = Something else\nA photo helps us send the right person.'}</pre>
            <div className="wf-meta">The cooler ID is matched from the shop’s phone number. The reply creates an issue in the Service Desk queue as “unverified”, the same as a helpline call. A rep can also log it from the field app.</div>
          </div>
          <div className="wf-box__h">All templates</div>
          <div className="templates">
            {(['ack', 'visit', 'delay', 'done', 'confirm'] as const).map((k) => (
              <div key={k} className="template">
                <div className="bubble__kind">{MESSAGE_KIND_LABEL[k]}</div>
                <pre className="template__text">{messageText(preview(k), req, c, lang)}</pre>
                {k === 'visit' && !req.scheduleConfirmed && <div className="wf-meta">Not sendable — {req.id} has no confirmed slot.</div>}
              </div>
            ))}
          </div>
          <Note n={2}>Hindi is an illustrative example. Messages are short, include the request ID, and avoid technical terms.</Note>
        </div>
      </div>
    </div>
  );
}

// ---------- W4 Close and check ----------
function W4() {
  const { state, dispatch, toast } = useStore();
  const { query } = useRoute();
  const candidates = state.issues.filter((i) => i.status === 'closed' || activeRequestsFor(i.id, state.requests).some((r) => r.stage === 'awaiting_verification') || i.id === query.get('issue'));
  const id = query.get('issue') ?? candidates.find((i) => i.status !== 'closed')?.id ?? candidates[0]?.id;
  const issue = state.issues.find((i) => i.id === id);
  const [follow, setFollow] = useState(() => isoDateOnly(addHours(nowIso(), 24 * 14)));
  const [note, setNote] = useState('');
  const [tellShop, setTellShop] = useState(true);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenErr, setReopenErr] = useState('');
  if (!issue) return <p className="muted">No issues awaiting verification. Complete a repair or inspection first.</p>;
  const c = state.coolers.find((x) => x.id === issue.coolerId)!;
  const allReqs = state.requests.filter((r) => r.issueId === issue.id);
  const req = allReqs.find((r) => r.stage !== 'closed') ?? allReqs[allReqs.length - 1];
  const closed = issue.status === 'closed';
  const inspection = req?.inspection;
  const verified = !!issue.verification || inspection?.cooling === 'cold';
  const inspectionBad = inspection && inspection.cooling !== 'cold';
  const verificationSource = issue.verification
    ? `${issue.verification.source} · ${fmtDateTime(issue.verification.at)}`
    : inspection?.cooling === 'cold'
      ? `Rep inspection · ${inspection.by} · captured ${fmtDateTime(inspection.at)}${inspection.syncedAt ? `, synced ${fmtDateTime(inspection.syncedAt)}` : ''}`
      : null;

  const canMsg = c.contactPref === 'whatsapp' || c.contactPref === 'sms';
  const close = () => {
    dispatch({ type: 'CLOSE_ISSUE', issueId: issue.id, followUp: follow || null, note, tellShop: canMsg && tellShop });
    toast(`${issue.id} closed after verification`, 'success');
  };
  const reopen = () => {
    if (reopenReason.trim().length < 5) {
      setReopenErr('Say why it is being reopened.');
      return;
    }
    dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: reopenReason });
    setReopenOpen(false);
    setReopenReason('');
    toast(`${issue.id} reopened — choose the next action`, 'warning');
  };

  return (
    <div className="wf">
      <IssuePicker issues={candidates.length ? candidates : [issue]} value={issue.id} onChange={(v) => setQuery({ issue: v })} />
      <div className="wf-grid">
        <div className="wf-box">
          <div className="wf-box__h">Outcome</div>
          <ul className="wf-list wf-list--plain">
            <li><strong>Cooler:</strong> {c.shop} · {c.id} · {c.type}</li>
            <li><strong>Work:</strong> {req ? `${req.id} · ${ACTION_LABEL[req.actionType]} · ${req.team}` : 'None'}</li>
            <li><strong>Reported outcome:</strong> {req?.outcome ?? <span className="muted">Not reported yet</span>}</li>
            <li><strong>Open for:</strong> {fmtDuration(issueAgeHours(issue))} (target {TARGET_HOURS}h)</li>
          </ul>
          <div className="wf-box__h">Verification <span className="wf-tag">required to close</span></div>
          {verificationSource ? (
            <div className="verif"><ShieldCheck size={16} aria-hidden /> {verificationSource}</div>
          ) : (
            <p className="small muted">Not verified. A technician or rep saying “done” is not enough — confirm with a sensor reading or a rep inspection.</p>
          )}
          {inspectionBad && (
            <Callout tone="critical" title="Inspection found the cooler is not cooling">
              {inspection!.finding}. This cannot be closed. {inspection!.finding === 'Power cut in area' ? 'Re-inspect after power returns.' : 'Send a technician.'}{' '}
              <button className="link-btn" onClick={() => { dispatch({ type: 'REOPEN_ISSUE', issueId: issue.id, reason: `Inspection: ${inspection!.finding}` }); navigate(`issues/${issue.id}/act`); }}>Reopen and choose next action</button>
            </Callout>
          )}
          {!closed && !verified && c.type === 'Smart' && (
            <button className="btn btn--sm" onClick={() => dispatch({ type: 'SENSOR_CHECK', issueId: issue.id })}><Radio size={14} aria-hidden /> Check sensor reading</button>
          )}
          {!closed && !verified && c.type === 'Basic' && !inspection && (
            <p className="small">Basic cooler — verification needs a rep inspection. <a href={`#/issues/${issue.id}/act`}>Request inspection</a></p>
          )}
          <div className="wf-box__h">Shopkeeper confirmation</div>
          {issue.shopkeeper ? (
            <p className="small">{issue.shopkeeper.working ? <><CheckCircle2 size={14} aria-hidden /> Says it is working</> : <><AlertTriangle size={14} aria-hidden /> Says they still need help</>} · {fmtDateTime(issue.shopkeeper.at)} (WhatsApp, simulated)</p>
          ) : (
            !closed && req && canMsg ? (
              <div className="shop-ask">
                <p className="small muted">Ask {c.owner} on {c.contactPref === 'sms' ? 'SMS' : 'WhatsApp'}: “Is your cooler cold now? Reply 1 for yes, 2 for no.”</p>
                <div className="form-actions form-actions--start">
                  <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: req.id, working: true })}>Shop replied 1 · Yes, cold</button>
                  <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: req.id, working: false })}>Shop replied 2 · Not cold</button>
                </div>
              </div>
            ) : (
              <p className="small muted">{closed ? 'No reply.' : `Shop gets no messages. Call ${c.owner} if you want to check.`}</p>
            )
          )}
          {issue.shopkeeper && !issue.shopkeeper.working && <Callout tone="warning">The shopkeeper says it still isn’t working. Check before closing.</Callout>}
        </div>
        <div className="wf-box">
          <div className="wf-box__h">{closed ? 'Closed' : 'Close, reopen or escalate'}</div>
          {closed ? (
            <>
              <p className="small"><CheckCircle2 size={14} aria-hidden /> Closed {issue.closedAt ? fmtDateTime(issue.closedAt) : ''}{issue.followUpVisit ? ` · follow-up visit ${issue.followUpVisit}` : ''}.</p>
              <button className="btn" onClick={() => setReopenOpen(true)}><RotateCcw size={14} aria-hidden /> Reopen</button>
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="w4-follow">Next follow-up visit</label>
                <input id="w4-follow" type="date" value={follow} min={todayIso()} onChange={(e) => setFollow(e.target.value)} />
                <p className="field-hint">Rep checks the cooler again on this route day.</p>
              </div>
              <div className="field">
                <label htmlFor="w4-note">Closing note <span className="muted">(optional)</span></label>
                <textarea id="w4-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              {canMsg && (
                <label className="check-row">
                  <input type="checkbox" checked={tellShop} onChange={(e) => setTellShop(e.target.checked)} /> Tell the shop it is fixed ({c.contactPref === 'sms' ? 'SMS' : 'WhatsApp'})
                </label>
              )}
              <div className="form-actions form-actions--start">
                <button className="btn btn--primary" disabled={!verified || !!inspectionBad} onClick={close} aria-describedby="w4-close-hint">Close issue</button>
                <button className="btn" onClick={() => setReopenOpen(true)}><RotateCcw size={14} aria-hidden /> Reopen</button>
                {req && req.stage !== 'closed' && <a className="btn" href={`#/requests/${req.id}?escalate=1`}>Escalate</a>}
              </div>
              <p className="field-hint" id="w4-close-hint">{verified ? 'Verified — can be closed.' : 'Close is disabled until the cooler is verified working.'}</p>
            </>
          )}
          {reopenOpen && (
            <div className="reopen">
              <label htmlFor="w4-reopen">Why reopen? <span className="req">*</span></label>
              <textarea id="w4-reopen" rows={2} value={reopenReason} onChange={(e) => { setReopenReason(e.target.value); setReopenErr(''); }} aria-invalid={!!reopenErr} aria-describedby={reopenErr ? 'w4-reopen-err' : undefined} />
              {reopenErr && <p className="field-error" id="w4-reopen-err">{reopenErr}</p>}
              <div className="form-actions form-actions--start">
                <button className="btn btn--sm" onClick={() => setReopenOpen(false)}>Cancel</button>
                <button className="btn btn--sm btn--danger" onClick={reopen}>Reopen issue</button>
              </div>
            </div>
          )}
          <Note n={1}>A repair is never closed silently: closure needs a verification source and timestamp, and records who closed it.</Note>
          <Note n={2}>Reopening closes the active request as “unresolved” and returns the issue to review — it does not create a duplicate.</Note>
        </div>
      </div>
    </div>
  );
}
