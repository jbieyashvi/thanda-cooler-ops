import { useState } from 'react';
import { ArrowLeft, Wifi, WifiOff, Camera, CheckCircle2, CloudOff, RefreshCw, AlertTriangle, MapPin, ChevronRight, Smartphone, Route as RouteIcon } from 'lucide-react';
import { useStore, type Lang } from '../state/store';
import { useRoute, setQuery } from '../state/router';
import { visitPlanText } from '../data/derive';
import { fmtDate, fmtTime, nowIso, todayIso, daysSince } from '../data/time';
import type { Inspection, ServiceRequest } from '../data/types';

/** W2 — rep field app (360×800). Offline-first: saves to the device, syncs when a connection returns. */

const T = {
  en: {
    today: "Today's tasks", tasks: 'Inspections and visits', noTasks: 'No inspection tasks assigned.', back: 'Back',
    addRoute: "Add to today's route", onRoute: 'On today’s route', awaiting: 'Awaiting schedule — not on a route yet',
    start: 'Start inspection', cooling: 'Is the cooler cooling?', cold: 'Cold (feels below 8°C)', notCold: 'Running but not cold', notRunning: 'Not running',
    temp: 'Thermometer reading °C (optional)', share: 'Thanda share of shelf %', shareHint: 'Estimate how much of the cooler holds Thanda products.',
    other: 'Other products in cooler', finding: 'What did you find?', notes: 'Notes (optional)', photo: 'Add photo', photoAdded: 'Photo attached',
    save: 'Save inspection', required: 'Required', savedDevice: 'Saved on this device', waiting: 'Waiting to sync — will send when connected',
    syncing: 'Syncing…', synced: 'Synced', syncedBody: 'Received by the service desk. Manager will verify before closing.', failed: 'Sync failed', failedBody: 'Not sent. Your inspection is still on this phone.',
    retry: 'Retry sync', offline: 'Offline', online: 'Online', lastVisit: 'Last visit', reason: 'Why you are visiting',
    offlineBody: 'you can keep working; changes are saved on this phone', brand: 'Thanda Field', visit: 'Visit',
    errCooling: 'Choose the cooling condition.', errShare: 'Enter a number from 0 to 100.', errTemp: 'Enter a realistic temperature (−10 to 40).',
    ago: (d: number) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : d === -1 ? 'tomorrow' : d > 0 ? `${d} days ago` : `in ${-d} days`),
  },
  hi: {
    today: 'आज के काम', tasks: 'निरीक्षण और विज़िट', noTasks: 'कोई निरीक्षण काम नहीं है।', back: 'वापस',
    addRoute: 'आज के रूट में जोड़ें', onRoute: 'आज के रूट पर', awaiting: 'शेड्यूल बाकी — अभी रूट पर नहीं',
    start: 'निरीक्षण शुरू करें', cooling: 'क्या कूलर ठंडा कर रहा है?', cold: 'ठंडा (8°C से कम लगता है)', notCold: 'चल रहा है पर ठंडा नहीं', notRunning: 'बंद है',
    temp: 'थर्मामीटर रीडिंग °C (वैकल्पिक)', share: 'शेल्फ में थंडा का हिस्सा %', shareHint: 'कूलर में थंडा उत्पाद कितने हैं, अनुमान लगाएँ।',
    other: 'कूलर में अन्य उत्पाद', finding: 'आपको क्या मिला?', notes: 'नोट (वैकल्पिक)', photo: 'फ़ोटो जोड़ें', photoAdded: 'फ़ोटो जुड़ी',
    save: 'निरीक्षण सेव करें', required: 'ज़रूरी', savedDevice: 'इस फ़ोन पर सेव हुआ', waiting: 'सिंक बाकी — कनेक्शन मिलते ही भेजा जाएगा',
    syncing: 'सिंक हो रहा है…', synced: 'सिंक हो गया', syncedBody: 'सर्विस डेस्क को मिल गया। बंद करने से पहले मैनेजर पुष्टि करेंगे।', failed: 'सिंक नहीं हुआ', failedBody: 'भेजा नहीं गया। निरीक्षण इस फ़ोन पर सुरक्षित है।',
    retry: 'फिर से सिंक करें', offline: 'ऑफ़लाइन', online: 'ऑनलाइन', lastVisit: 'पिछली विज़िट', reason: 'विज़िट का कारण',
    offlineBody: 'काम सेव होता रहेगा', brand: 'थंडा फ़ील्ड', visit: 'विज़िट',
    errCooling: 'कूलिंग की स्थिति चुनें।', errShare: '0 से 100 के बीच संख्या डालें।', errTemp: 'सही तापमान डालें।',
    ago: (d: number) => (d === 0 ? 'आज' : d === 1 ? 'कल' : d === -1 ? 'आने वाला कल' : d > 0 ? `${d} दिन पहले` : `${-d} दिन में`),
  },
  kn: {
    today: 'ಇಂದಿನ ಕೆಲಸಗಳು', tasks: 'ತಪಾಸಣೆ ಮತ್ತು ಭೇಟಿಗಳು', noTasks: 'ಯಾವುದೇ ತಪಾಸಣೆ ಕೆಲಸ ನಿಯೋಜಿಸಿಲ್ಲ.', back: 'ಹಿಂದೆ',
    addRoute: 'ಇಂದಿನ ಮಾರ್ಗಕ್ಕೆ ಸೇರಿಸಿ', onRoute: 'ಇಂದಿನ ಮಾರ್ಗದಲ್ಲಿ', awaiting: 'ವೇಳಾಪಟ್ಟಿ ಬಾಕಿ — ಇನ್ನೂ ಮಾರ್ಗದಲ್ಲಿಲ್ಲ',
    start: 'ತಪಾಸಣೆ ಪ್ರಾರಂಭಿಸಿ', cooling: 'ಕೂಲರ್ ತಂಪಾಗಿಸುತ್ತಿದೆಯೇ?', cold: 'ತಂಪಾಗಿದೆ (8°C ಗಿಂತ ಕಡಿಮೆ ಅನಿಸುತ್ತದೆ)', notCold: 'ಚಾಲನೆಯಲ್ಲಿದೆ ಆದರೆ ತಂಪಿಲ್ಲ', notRunning: 'ಚಾಲನೆಯಲ್ಲಿಲ್ಲ',
    temp: 'ಥರ್ಮಾಮೀಟರ್ ರೀಡಿಂಗ್ °C (ಐಚ್ಛಿಕ)', share: 'ಶೆಲ್ಫ್‌ನಲ್ಲಿ ಥಂಡಾ ಪಾಲು %', shareHint: 'ಕೂಲರ್‌ನಲ್ಲಿ ಥಂಡಾ ಉತ್ಪನ್ನಗಳು ಎಷ್ಟಿವೆ ಎಂದು ಅಂದಾಜಿಸಿ.',
    other: 'ಕೂಲರ್‌ನಲ್ಲಿರುವ ಇತರ ಉತ್ಪನ್ನಗಳು', finding: 'ನಿಮಗೆ ಏನು ಕಂಡುಬಂತು?', notes: 'ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)', photo: 'ಫೋಟೋ ಸೇರಿಸಿ', photoAdded: 'ಫೋಟೋ ಸೇರಿಸಲಾಗಿದೆ',
    save: 'ತಪಾಸಣೆ ಉಳಿಸಿ', required: 'ಅಗತ್ಯ', savedDevice: 'ಈ ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ', waiting: 'ಸಿಂಕ್ ಬಾಕಿ — ಸಂಪರ್ಕ ಸಿಕ್ಕಾಗ ಕಳುಹಿಸಲಾಗುತ್ತದೆ',
    syncing: 'ಸಿಂಕ್ ಆಗುತ್ತಿದೆ…', synced: 'ಸಿಂಕ್ ಆಗಿದೆ', syncedBody: 'ಸೇವಾ ಡೆಸ್ಕ್‌ಗೆ ತಲುಪಿದೆ. ಮುಚ್ಚುವ ಮೊದಲು ಮ್ಯಾನೇಜರ್ ಪರಿಶೀಲಿಸುತ್ತಾರೆ.', failed: 'ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ', failedBody: 'ಕಳುಹಿಸಲಾಗಿಲ್ಲ. ನಿಮ್ಮ ತಪಾಸಣೆ ಈ ಫೋನ್‌ನಲ್ಲೇ ಇದೆ.',
    retry: 'ಮತ್ತೆ ಸಿಂಕ್ ಮಾಡಿ', offline: 'ಆಫ್‌ಲೈನ್', online: 'ಆನ್‌ಲೈನ್', lastVisit: 'ಕೊನೆಯ ಭೇಟಿ', reason: 'ಭೇಟಿಯ ಕಾರಣ',
    offlineBody: 'ಕೆಲಸ ಮುಂದುವರಿಸಿ; ಬದಲಾವಣೆಗಳು ಈ ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತವೆ', brand: 'ಥಂಡಾ ಫೀಲ್ಡ್', visit: 'ಭೇಟಿ',
    errCooling: 'ತಂಪಾಗಿಸುವ ಸ್ಥಿತಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.', errShare: '0 ರಿಂದ 100 ರ ನಡುವಿನ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.', errTemp: 'ಸರಿಯಾದ ತಾಪಮಾನ ನಮೂದಿಸಿ.',
    ago: (d: number) => (d === 0 ? 'ಇಂದು' : d === 1 ? 'ನಿನ್ನೆ' : d === -1 ? 'ನಾಳೆ' : d > 0 ? `${d} ದಿನಗಳ ಹಿಂದೆ` : `${-d} ದಿನಗಳಲ್ಲಿ`),
  },
};

const FINDINGS = {
  en: ['Cooling working normally', 'Compressor fault suspected', 'Power cut in area', 'Cooler switched off by shop', 'Door seal damaged', 'Cooler overloaded / blocked vents', 'Other products stocked'],
  kn: ['ಕೂಲರ್ ಸಾಮಾನ್ಯವಾಗಿ ತಂಪಾಗಿಸುತ್ತಿದೆ', 'ಕಂಪ್ರೆಸರ್ ದೋಷದ ಶಂಕೆ', 'ಪ್ರದೇಶದಲ್ಲಿ ವಿದ್ಯುತ್ ಕಡಿತ', 'ಅಂಗಡಿಯವರು ಕೂಲರ್ ಆಫ್ ಮಾಡಿದ್ದಾರೆ', 'ಬಾಗಿಲಿನ ಸೀಲ್ ಹಾನಿಯಾಗಿದೆ', 'ಕೂಲರ್ ಓವರ್‌ಲೋಡ್ / ವೆಂಟ್ ಮುಚ್ಚಿದೆ', 'ಇತರ ಉತ್ಪನ್ನಗಳನ್ನು ಇಡಲಾಗಿದೆ'],
  hi: ['कूलर सामान्य रूप से ठंडा', 'कंप्रेसर खराबी की आशंका', 'इलाके में बिजली कटौती', 'दुकान ने कूलर बंद किया', 'दरवाज़े की सील खराब', 'कूलर ओवरलोड / वेंट बंद', 'अन्य उत्पाद रखे हैं'],
};
const OTHER = ['Competitor soft drinks', 'Dairy', 'Water', 'Snacks'];

export function MobileApp({ embedded = true }: { embedded?: boolean }) {
  const { state, dispatch } = useStore();
  const { query } = useRoute();
  const lang: Lang = state.mobile.lang;
  const L = lang;
  const t = T[L];
  const tasks = state.requests.filter((r) => r.actionType === 'inspection' && (r.stage !== 'closed' || state.pending.some((p) => p.requestId === r.id && p.state !== 'synced')));
  const selected = query.get('request');
  const [openId, setOpenId] = useState<string | null>(selected && tasks.some((r) => r.id === selected) ? selected : null);
  const req = tasks.find((r) => r.id === openId);
  const online = state.mobile.online;

  return (
    <div className={`mobile-wrap ${embedded ? '' : 'mobile-wrap--standalone'}`}>
      <div className="proto-box mobile-controls">
        <span className="proto-box__tag">Prototype controls (outside the phone)</span>
        <label className="switch">
          <input type="checkbox" checked={online} onChange={(e) => dispatch({ type: 'SET_MOBILE', patch: { online: e.target.checked } })} />
          <span className="switch__track" aria-hidden><span className="switch__thumb" /></span>
          Phone has connection {online ? '(online)' : '(offline)'}
        </label>
        <label className="check">
          <input type="checkbox" checked={state.mobile.failNextSync} onChange={(e) => dispatch({ type: 'SET_MOBILE', patch: { failNextSync: e.target.checked } })} />
          Make the next sync fail
        </label>
        <label className="field field--inline">
          <span>App language</span>
          <select value={lang} onChange={(e) => dispatch({ type: 'SET_MOBILE', patch: { lang: e.target.value as Lang } })}>
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
          </select>
        </label>
        {lang !== 'en' && <p className="small muted">{lang === 'hi' ? 'Hindi' : 'Kannada'} is an illustrative example, not reviewed translation. A real release needs reviewed translations per region.</p>}
        {embedded && <a className="small" href="#/mobile" target="_blank" rel="noreferrer">Open full-screen at 360×800 ↗</a>}
      </div>

      <div className="phone" role="region" aria-label="Field sales app, Android 360 by 800">
        <div className="phone__status">
          <span>{fmtTime(nowIso())}</span>
          <span className={`phone__net ${online ? '' : 'is-off'}`}>{online ? <Wifi size={13} aria-hidden /> : <WifiOff size={13} aria-hidden />} {online ? t.online : t.offline}</span>
        </div>
        {!online && <div className="phone__offline" role="status"><CloudOff size={14} aria-hidden /> {t.offline} — {t.offlineBody}</div>}
        <div className="phone__screen">
          {req ? <TaskScreen req={req} onBack={() => { setOpenId(null); if (selected) setQuery({ request: null }); }} lang={L} /> : (
            <>
              <div className="m-head">
                <div className="m-head__eyebrow">{t.brand}</div>
                <h2 className="m-head__title">{t.today}</h2>
              </div>
              <div className="m-section-label">{t.tasks}</div>
              {tasks.length === 0 && <p className="m-empty">{t.noTasks}</p>}
              <ul className="m-list">
                {tasks.map((r) => {
                  const c = state.coolers.find((x) => x.id === r.coolerId)!;
                  const p = state.pending.filter((x) => x.requestId === r.id).slice(-1)[0];
                  return (
                    <li key={r.id}>
                      <button className="m-task" onClick={() => setOpenId(r.id)}>
                        <span className="m-task__main">
                          <span className="m-task__shop">{c.shop}</span>
                          <span className="m-task__meta"><MapPin size={12} aria-hidden /> {c.area} · {r.id}</span>
                          <span className="m-task__meta">{p ? <SyncPill state={p.state} lang={L} /> : r.scheduleConfirmed ? visitPlanText(r, L) : t.awaiting}</span>
                        </span>
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SyncPill({ state, lang }: { state: 'saved' | 'syncing' | 'failed' | 'synced'; lang: Lang }) {
  const t = T[lang];
  if (state === 'synced') return <span className="m-pill m-pill--ok"><CheckCircle2 size={12} aria-hidden /> {t.synced}</span>;
  if (state === 'syncing') return <span className="m-pill m-pill--info"><RefreshCw size={12} className="spin" aria-hidden /> {t.syncing}</span>;
  if (state === 'failed') return <span className="m-pill m-pill--bad"><AlertTriangle size={12} aria-hidden /> {t.failed}</span>;
  return <span className="m-pill m-pill--warn"><CloudOff size={12} aria-hidden /> {t.savedDevice}</span>;
}

function TaskScreen({ req, onBack, lang }: { req: ServiceRequest; onBack: () => void; lang: Lang }) {
  const { state, dispatch } = useStore();
  const t = T[lang];
  const c = state.coolers.find((x) => x.id === req.coolerId)!;
  const pending = state.pending.filter((p) => p.requestId === req.id).slice(-1)[0];
  const [cooling, setCooling] = useState<Inspection['cooling'] | ''>('');
  const [temp, setTemp] = useState('');
  const [share, setShare] = useState('');
  const [other, setOther] = useState<string[]>([]);
  const [finding, setFinding] = useState(0);
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const e: Record<string, string> = {};
    if (!cooling) e.cooling = t.errCooling;
    const s = Number(share);
    if (share === '' || Number.isNaN(s) || s < 0 || s > 100) e.share = t.errShare;
    if (temp !== '' && (Number.isNaN(Number(temp)) || Number(temp) < -10 || Number(temp) > 40)) e.temp = t.errTemp;
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`m-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    const data: Inspection = {
      at: nowIso(),
      by: req.assignee,
      cooling: cooling as Inspection['cooling'],
      tempC: temp === '' ? null : Number(temp),
      share: s,
      otherProducts: other,
      finding: FINDINGS.en[finding],
      notes,
      photo: photo ? 'photo-simulated.jpg' : null,
    };
    dispatch({ type: 'QUEUE_INSPECTION', item: { id: `INSP-${Date.now()}`, requestId: req.id, data, state: 'saved', attempts: 0 } });
  };

  return (
    <div className="m-task-screen">
      <button className="m-back" onClick={onBack}><ArrowLeft size={16} aria-hidden /> {t.back}</button>
      <div className="m-head">
        <div className="m-head__eyebrow">{req.id} · {c.id}</div>
        <h2 className="m-head__title">{c.shop}</h2>
        <div className="m-head__sub"><MapPin size={12} aria-hidden /> {c.area}, {c.city} · {c.owner}</div>
      </div>
      <div className="m-card">
        <div className="m-kv"><span>{t.reason}</span><strong>{req.reason || '—'}</strong></div>
        <div className="m-kv"><span>{t.lastVisit}</span><strong>{fmtDate(c.lastVisit)} ({t.ago(daysSince(c.lastVisit))}) · {c.share}%</strong></div>
        <div className="m-kv"><span>{t.visit}</span><strong>{req.scheduleConfirmed ? visitPlanText(req, lang) : t.awaiting}</strong></div>
      </div>

      {pending ? (
        <div className={`m-status m-status--${pending.state}`} role="status" aria-live="polite">
          {pending.state === 'saved' && (<><CloudOff size={22} aria-hidden /><div><strong>{t.savedDevice}</strong><p>{t.waiting}</p></div></>)}
          {pending.state === 'syncing' && (<><RefreshCw size={22} className="spin" aria-hidden /><div><strong>{t.syncing}</strong><p>{t.savedDevice}</p></div></>)}
          {pending.state === 'synced' && (<><CheckCircle2 size={22} aria-hidden /><div><strong>{t.synced}</strong><p>{t.syncedBody}</p></div></>)}
          {pending.state === 'failed' && (
            <>
              <AlertTriangle size={22} aria-hidden />
              <div>
                <strong>{t.failed}</strong>
                <p>{t.failedBody}</p>
                <button className="m-btn m-btn--sm" onClick={() => dispatch({ type: 'SYNC_STATE', id: pending.id, state: 'saved' })}>{t.retry}</button>
              </div>
            </>
          )}
        </div>
      ) : !req.scheduleConfirmed ? (
        <button className="m-btn m-btn--block" onClick={() => dispatch({ type: 'CONFIRM_SCHEDULE', requestId: req.id, by: req.assignee, date: todayIso() })}><RouteIcon size={16} aria-hidden /> {t.addRoute}</button>
      ) : req.stage === 'awaiting_verification' || req.stage === 'closed' ? (
        <p className="m-empty">{t.syncedBody}</p>
      ) : (
        <form className="m-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          <fieldset className="m-field" id="m-cooling" tabIndex={-1} aria-invalid={!!errors.cooling} aria-describedby={errors.cooling ? 'm-err-cooling' : undefined}>
            <legend>{t.cooling} <span className="req">*</span></legend>
            {([['cold', t.cold], ['not_cold', t.notCold], ['not_running', t.notRunning]] as const).map(([v, l]) => (
              <label key={v} className={`m-radio ${cooling === v ? 'is-on' : ''}`}>
                <input type="radio" name="cooling" checked={cooling === v} onChange={() => { setCooling(v); setErrors((x) => ({ ...x, cooling: '' })); }} /> {l}
              </label>
            ))}
            {errors.cooling && <p className="m-error" id="m-err-cooling">{errors.cooling}</p>}
          </fieldset>
          <div className="m-field">
            <label htmlFor="m-temp">{t.temp}</label>
            <input id="m-temp" inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} aria-invalid={!!errors.temp} aria-describedby={errors.temp ? 'm-err-temp' : undefined} />
            {errors.temp && <p className="m-error" id="m-err-temp">{errors.temp}</p>}
          </div>
          <div className="m-field">
            <label htmlFor="m-share">{t.share} <span className="req">*</span></label>
            <input id="m-share" inputMode="numeric" value={share} onChange={(e) => { setShare(e.target.value); setErrors((x) => ({ ...x, share: '' })); }} aria-invalid={!!errors.share} aria-describedby={`m-hint-share${errors.share ? ' m-err-share' : ''}`} />
            <p className="m-hint" id="m-hint-share">{t.shareHint}</p>
            {errors.share && <p className="m-error" id="m-err-share">{errors.share}</p>}
          </div>
          <fieldset className="m-field">
            <legend>{t.other}</legend>
            <div className="m-chips">
              {OTHER.map((o) => (
                <label key={o} className={`m-chip ${other.includes(o) ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={other.includes(o)} onChange={(e) => setOther((x) => (e.target.checked ? [...x, o] : x.filter((y) => y !== o)))} /> {o}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="m-field">
            <label htmlFor="m-finding">{t.finding}</label>
            <select id="m-finding" value={finding} onChange={(e) => setFinding(Number(e.target.value))}>
              {FINDINGS[lang].map((f, i) => <option key={f} value={i}>{f}</option>)}
            </select>
          </div>
          <div className="m-field">
            <label htmlFor="m-notes">{t.notes}</label>
            <textarea id="m-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <button type="button" className={`m-photo ${photo ? 'is-on' : ''}`} onClick={() => setPhoto((p) => !p)} aria-pressed={photo}>
            <Camera size={16} aria-hidden /> {photo ? t.photoAdded : t.photo} <span className="m-sim">(simulated)</span>
          </button>
          <button type="submit" className="m-btn m-btn--block">{t.save}</button>
        </form>
      )}
    </div>
  );
}

export function MobileStandalone() {
  return (
    <div className="standalone">
      <a className="standalone__back" href="#/field"><Smartphone size={14} aria-hidden /> Back to desktop prototype</a>
      <MobileApp embedded={false} />
    </div>
  );
}
