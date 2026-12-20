import { useMemo, useState } from 'react';
import { Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useRoute, setQuery } from '../state/router';
import { useStore } from '../state/store';
import { messageText } from '../data/messages';
import { nowIso } from '../data/time';
import { Modal } from './ui';
import { CHANNEL_LABEL, LANG_LABEL } from './ShopUpdates';
import type { ContactPref, Cooler, IntakeVia, ShopLang } from '../data/types';

const VIA: { k: IntakeVia; label: string; hint: string }[] = [
  { k: 'phone', label: 'Helpline call', hint: 'The owner phoned the service desk.' },
  { k: 'rep', label: 'Rep passed it on', hint: 'The owner told the rep on a visit or call.' },
  { k: 'whatsapp', label: 'WhatsApp message', hint: 'Typed in by the desk from the shop’s message.' },
];
const QUICK = ['Not cooling', 'Not switching on', 'Making a loud noise', 'Door does not close', 'Leaking water'];

/** Opened with ?log=1 (pick a cooler) or ?log=COOLER_ID (cooler already picked, e.g. from the cooler drawer). */
export function LogComplaintDialog() {
  const { query } = useRoute();
  const log = query.get('log');
  const { state } = useStore();
  if (!log) return null;
  if (state.role !== 'desk') {
    return (
      <Modal open onClose={() => setQuery({ log: null }, false)} title="Log shop complaint" footer={<button className="btn" onClick={() => setQuery({ log: null }, false)}>Close</button>}>
        <p className="small">Shop complaints are logged by the service desk. Switch to the Service desk role to log one. You can still follow every problem from your Coolers list.</p>
      </Modal>
    );
  }
  return <ComplaintForm key={log} preset={log === '1' ? null : log} />;
}

function ComplaintForm({ preset }: { preset: string | null }) {
  const { state, dispatch, toast } = useStore();
  const presetCooler = preset ? state.coolers.find((x) => x.id === preset) : undefined;
  const [coolerId, setCoolerId] = useState<string | null>(presetCooler?.id ?? null);
  const [q, setQ] = useState('');
  const [via, setVia] = useState<IntakeVia>('phone');
  const [text, setText] = useState('');
  // The owner's recorded preferences fill the form; the desk confirms or corrects them on the call.
  const [pref, setPref] = useState<ContactPref>(presetCooler?.contactPref ?? 'whatsapp');
  const [consent, setConsent] = useState(presetCooler?.consent ?? false);
  const [lang, setLang] = useState<ShopLang>(presetCooler?.lang ?? 'en');
  const [errs, setErrs] = useState<{ cooler?: string; text?: string }>({});
  const [done, setDone] = useState<{ id: string; added: boolean } | null>(null);
  const c = coolerId ? state.coolers.find((x) => x.id === coolerId) : undefined;
  const pick = (x: Cooler) => {
    setCoolerId(x.id);
    setPref(x.contactPref);
    setConsent(x.consent);
    setLang(x.lang ?? 'en');
    setErrs((v) => ({ ...v, cooler: undefined }));
  };

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const inZone = (x: Cooler) => state.zone === 'All' || x.zone === state.zone;
    return state.coolers.filter((x) => inZone(x) && (x.id.toLowerCase().includes(s) || x.shop.toLowerCase().includes(s) || x.owner.toLowerCase().includes(s))).slice(0, 6);
  }, [q, state.coolers, state.zone]);

  const open = c ? state.issues.find((i) => i.coolerId === c.id && i.status !== 'closed') : undefined;
  const msgOk = consent && (pref === 'whatsapp' || pref === 'sms');
  const newId = useMemo(() => {
    if (!c) return '';
    const base = `ISS-${c.id.slice(3)}`;
    let id = base, n = 2;
    while (state.issues.some((i) => i.id === id)) id = `${base}-${n++}`;
    return id;
  }, [c, state.issues]);
  const ref = open?.id ?? newId;
  const preview = c && msgOk ? messageText({ id: 'preview', issueId: ref, coolerId: c.id, kind: 'received', at: nowIso(), channel: pref, lang }, undefined, { ...c, contactPref: pref, consent }, lang) : '';

  const close = () => setQuery({ log: null }, false);
  const submit = () => {
    const e: typeof errs = {};
    if (!c) e.cooler = 'Find the cooler by its ID or the shop name.';
    if (text.trim().length < 5) e.text = 'Write what the shop owner said, in a few words.';
    setErrs(e);
    if (e.cooler || e.text || !c) return;
    dispatch({ type: 'LOG_COMPLAINT', coolerId: c.id, issueId: newId, text: text.trim(), via, contact: { pref, consent, lang } });
    setDone({ id: ref, added: !!open });
    toast(open ? `Added to ${open.id} · no new problem created` : `${newId} registered`, 'success');
  };
  const go = (send?: 'inspection' | 'technician') => setQuery({ log: null, cooler: null, panel: null, problem: done!.id, ...(send ? { send } : {}) }, false);

  if (done && c) {
    const issue = state.issues.find((i) => i.id === done.id);
    const hasJob = state.requests.some((r) => r.issueId === done.id && r.stage !== 'closed');
    return (
      <Modal open onClose={close} title={done.added ? 'Complaint added' : 'Complaint registered'}
        footer={<>
          <button className="btn" onClick={() => go()}>View problem</button>
          {!hasJob && <button className="btn" onClick={() => go('technician')} data-send="technician">Assign technician</button>}
          {!hasJob && <button className="btn btn--primary" onClick={() => go('inspection')} data-send="inspection">Request inspection</button>}
        </>}>
        <div className="lc-done" data-complaint-done={done.id}>
          <CheckCircle2 size={20} aria-hidden className="text-success" />
          <div>
            <p className="lc-done__title"><span className="mono">{done.id}</span> · {c.shop}</p>
            <p className="small muted">{done.added
              ? 'This cooler already had an open problem, so the complaint was added to it as new evidence. Nothing was duplicated.'
              : 'Now in the Problems table as an unverified shop complaint, waiting for someone to look.'}</p>
            <p className="small">{msgOk ? <>Acknowledgement queued on {CHANNEL_LABEL[pref]} in {LANG_LABEL[lang]} <span className="simtag simtag--ns">Simulated · Not sent</span></> : 'No acknowledgement message: the owner has not agreed to WhatsApp or SMS updates.'}</p>
            {!hasJob && issue && <p className="small muted">Next: send a rep to check the cooler, or a technician if the fault is clear from the call.</p>}
            {hasJob && <p className="small muted">A job is already running on this problem. The owner hears the visit time once it is confirmed.</p>}
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open wide onClose={close} title="Log shop complaint"
      footer={<>
        <button className="btn" onClick={close}>Cancel</button>
        <button className="btn btn--primary" onClick={submit} data-submit-complaint>{open ? `Add to ${open.id}` : 'Register complaint'}</button>
      </>}>
      <div className="lc">
        {/* 1. Which cooler */}
        <div className="field field--full">
          <label htmlFor="lc-q">Cooler</label>
          {c ? (
            <div className="lc-cooler" data-picked={c.id}>
              <div>
                <strong>{c.shop}</strong> <span className="muted">· {c.owner}</span>
                <div className="small muted"><span className="mono">{c.id}</span> · {c.type} · {c.area}, {c.city} · Rep {c.rep}</div>
              </div>
              {!preset && <button type="button" className="link-btn" onClick={() => { setCoolerId(null); setQ(''); }}>Change</button>}
            </div>
          ) : (
            <>
              <div className="search lc-search">
                <Search size={16} aria-hidden />
                <input id="lc-q" type="search" autoFocus placeholder="Cooler ID or shop name, e.g. TC-10232 or Gupta" value={q}
                  onChange={(e) => { setQ(e.target.value); setErrs((x) => ({ ...x, cooler: undefined })); }}
                  aria-invalid={!!errs.cooler} aria-describedby={errs.cooler ? 'lc-q-err' : undefined} aria-controls="lc-results" />
              </div>
              {q.trim().length >= 2 && (
                <ul className="lc-results" id="lc-results" role="listbox" aria-label="Matching coolers">
                  {matches.length === 0 && <li className="lc-results__empty">No cooler matches “{q.trim()}”{state.zone !== 'All' ? ` in ${state.zone} zone` : ''}.</li>}
                  {matches.map((x) => {
                    const o = state.issues.find((i) => i.coolerId === x.id && i.status !== 'closed');
                    return (
                      <li key={x.id} role="option" aria-selected={false}>
                        <button type="button" onClick={() => pick(x)} data-pick={x.id}>
                          <span><strong>{x.shop}</strong> <span className="muted">· {x.area}</span></span>
                          <span className="small muted"><span className="mono">{x.id}</span> · {x.type}{o ? <> · <span className="text-warning">open problem {o.id}</span></> : ''}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {errs.cooler && <p id="lc-q-err" className="field-error">{errs.cooler}</p>}
            </>
          )}
        </div>

        {/* 2. Duplicate check, before anything is written */}
        {c && (open ? (
          <div className="lc-dup lc-dup--warn" role="status" data-existing={open.id}>
            <AlertTriangle size={16} aria-hidden />
            <div>
              <strong>Open problem already exists: <span className="mono">{open.id}</span></strong>
              <p className="small">{open.title}. This complaint is added to it as new evidence; no second problem is created.</p>
              <button type="button" className="link-btn" onClick={() => setQuery({ log: null, problem: open.id }, false)}>Open {open.id} instead</button>
            </div>
          </div>
        ) : (
          <div className="lc-dup" role="status" data-existing="none">
            <CheckCircle2 size={16} aria-hidden className="text-success" />
            <span className="small">No open problem on this cooler. A new one will be created as <span className="mono">{newId}</span>.</span>
          </div>
        ))}

        {/* 3. How it came in */}
        <fieldset className="field field--full">
          <legend>How did the complaint come in?</legend>
          <div className="lc-via" role="radiogroup" aria-label="Complaint source">
            {VIA.map((v) => (
              <label key={v.k} className={`lc-via__opt ${via === v.k ? 'is-on' : ''}`}>
                <input type="radio" name="lc-via" value={v.k} checked={via === v.k} onChange={() => setVia(v.k)} />
                <span><strong>{v.label}</strong><span className="small muted">{v.hint}</span></span>
              </label>
            ))}
          </div>
          <p className="field-hint lc-proposed"><span className="proposed-tag">Proposed integration</span> Automatic WhatsApp intake: a message to Thanda’s number would create this complaint already filled in, matched to the cooler by phone number.</p>
        </fieldset>

        {/* 4. What is wrong */}
        <div className="field field--full">
          <label htmlFor="lc-text">What did the owner say?</label>
          <div className="lc-quick" aria-label="Common complaints">
            {QUICK.map((k) => <button key={k} type="button" className="chip-btn" onClick={() => { setText((t) => (t.trim() ? t : k)); setErrs((x) => ({ ...x, text: undefined })); }}>{k}</button>)}
          </div>
          <textarea id="lc-text" rows={2} value={text} placeholder="e.g. Drinks not cold since yesterday, compressor noisy"
            onChange={(e) => { setText(e.target.value); setErrs((x) => ({ ...x, text: undefined })); }}
            aria-invalid={!!errs.text} aria-describedby={errs.text ? 'lc-text-err' : undefined} />
          {errs.text && <p id="lc-text-err" className="field-error">{errs.text}</p>}
        </div>

        {/* 5. Updates to the owner */}
        <div className="lc-contact">
          <div className="field">
            <label htmlFor="lc-pref">Send updates by</label>
            <select id="lc-pref" value={pref} onChange={(e) => setPref(e.target.value as ContactPref)}>
              {(Object.keys(CHANNEL_LABEL) as ContactPref[]).map((k) => <option key={k} value={k}>{CHANNEL_LABEL[k]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="lc-lang">Language</label>
            <select id="lc-lang" value={lang} onChange={(e) => setLang(e.target.value as ShopLang)}>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>
          <label className="lc-consent">
            <input type="checkbox" checked={consent} disabled={pref === 'call' || pref === 'none'} onChange={(e) => setConsent(e.target.checked)} />
            <span>Owner agreed to get updates on this number{pref === 'call' || pref === 'none' ? <span className="small muted"> · not needed for {pref === 'call' ? 'phone calls' : 'no updates'}</span> : ''}</span>
          </label>
        </div>

        {/* 6. What the owner will receive */}
        <div className="lc-preview" aria-label="Acknowledgement preview" data-ack-preview={msgOk ? 'on' : 'off'}>
          <div className="lc-preview__head">
            <span className="label-sm">Acknowledgement preview</span>
            <span className="simtag simtag--ns">Simulated · Not sent</span>
          </div>
          {msgOk && c ? (
            <pre className="lc-preview__text" lang={lang}>{preview}</pre>
          ) : (
            <p className="small muted">{!c ? 'Pick a cooler to see the message.'
              : pref === 'call' ? 'No message: the owner prefers a call. The rep calls on the next route day.'
              : pref === 'none' ? 'No message: the owner asked for no updates.'
              : 'No message: consent is not recorded. Tick the box only if the owner agreed on this call.'}</p>
          )}
          {msgOk && <p className="field-hint">{CHANNEL_LABEL[pref]} · {LANG_LABEL[lang]}{lang === 'hi' ? ' (illustrative copy, not reviewed)' : ''}. Later updates follow the same choice: visit time once confirmed, delays, and the verified fix.</p>}
        </div>
      </div>
    </Modal>
  );
}

