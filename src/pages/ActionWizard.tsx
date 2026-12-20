import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Wrench, ClipboardCheck, MessageCircle, UserCheck, Sparkles, AlertTriangle, RotateCw, Loader2, Info } from 'lucide-react';
import { useStore, actorFor } from '../state/store';
import { useRoute, navigate, setQuery } from '../state/router';
import { activeRequestsFor, activeRequestForCooler, faultConfirmed, urgencyOf, viewCooler, ACTION_LABEL, issueAgeHours, isRepairOverdue, windowText, visitPlanText, TARGET_HOURS } from '../data/derive';
import { TECH_PARTNER, MANAGERS } from '../data/seed';
import { fmtDuration, nowIso, isoDateOnly, addHours, fmtDateTime, fmtDate, fmtDaysAgo, todayIso } from '../data/time';
import { Card, Callout, KV, Badge, StageBadge, EmptyState } from '../components/ui';
import type { ActionType, Cooler, Draft, Issue, ServiceRequest, ContactPref } from '../data/types';
import { DeskOnly } from '../components/Role';

const STEPS = [
  { key: 'select', label: 'What to do' },
  { key: 'assign', label: 'Who and when' },
  { key: 'review', label: 'Check and send' },
] as const;

const SLOTS = ['09:00–12:00', '10:00–13:00', '12:00–15:00', '14:00–17:00', '16:00–19:00'];

/** Routing rules: who owns each type of work. */
export function routeFor(t: ActionType, c: Cooler) {
  switch (t) {
    case 'technician':
      return { team: TECH_PARTNER, assignee: `${TECH_PARTNER} dispatch`, why: 'Repairs go to the external technician partner.' };
    case 'inspection':
      return { team: `Field sales · ${c.area}`, assignee: c.rep, why: `Inspections go to the rep who owns the route (${c.route}).` };
    case 'conversation':
      return { team: `Field sales · ${c.area}`, assignee: c.rep, why: 'Shopkeeper conversations are held by the route rep on the next visit.' };
    case 'manager_review':
      return { team: `Zonal sales · ${c.zone}`, assignee: MANAGERS[c.zone], why: 'Relocation and placement decisions belong to the zonal manager.' };
  }
}

interface Option {
  type: ActionType;
  icon: typeof Wrench;
  title: string;
  what: string;
  when: string;
}
const OPTIONS: Option[] = [
  { type: 'technician', icon: Wrench, title: 'Assign technician', what: 'Book a repair visit with the CoolServe technician team.', when: 'When the cooler is not cooling. The technician finds out why at the shop.' },
  { type: 'inspection', icon: ClipboardCheck, title: 'Request inspection', what: 'The rep for this shop goes and checks the cooler.', when: 'When we can’t see the cooler, or don’t know why it is not cooling.' },
  { type: 'conversation', icon: MessageCircle, title: 'Contact shopkeeper', what: 'The rep talks to the owner about stock or how the cooler is used, on the next visit.', when: 'For sales or stock problems, when the cooler is working.' },
  { type: 'manager_review', icon: UserCheck, title: 'Manager to decide', what: 'The zonal manager decides if the cooler should move to another shop.', when: 'When sales stay low again and again.' },
];

export function recommend(issue: Issue, c: Cooler): { type: ActionType; because: string } {
  // A technician only for a fault seen on site or diagnosed. A warm sensor alone gets a rep check first.
  if (faultConfirmed(issue))
    return { type: 'technician', because: (c.type === 'Smart' && c.condition === 'too_warm' ? `Sensor shows ${c.tempC ?? '—'}°C, ${c.hoursAbove8}h above 8°C — a cooling issue is detected.` : 'A rep inspection found the cooler not cooling.') + (issue.diagnosis?.status === 'confirmed' ? ' We already know why.' : ' We don’t know why yet — the technician will find out.') };
  if (issue.category === 'cooling_fault')
    return { type: 'inspection', because: c.type === 'Smart' && c.condition === 'too_warm' ? `Sensor shows ${c.tempC ?? '—'}°C, ${c.hoursAbove8}h above 8°C. The cause is not known: a rep checks why before a repair is booked.` : 'The shop says it is not cooling. Nobody has checked yet: a rep checks on site first.' };
  if (issue.category === 'power')
    return { type: 'inspection', because: `No power for ${c.hoursNoPower}h. This could be a local power cut or the cooler being switched off — a rep should check before anything else. It is not treated as misuse.` };
  if (issue.category === 'stocking')
    return { type: 'conversation', because: `Shelf share was ${c.share}% at the last visit with other products in the cooler. Cooling is not in question.` };
  if (issue.category === 'low_sales')
    return { type: 'manager_review', because: `${c.casesMonthly} cases a month and ${c.share}% share${issue.reopenCount ? `; this concern has come up ${issue.reopenCount + 1} times` : ''}. Relocation needs a manager decision.` };
  if (c.type === 'Basic')
    return { type: 'inspection', because: `Basic cooler with no sensor; last visit was ${fmtDate(c.lastVisit)} (${fmtDaysAgo(c.lastVisit)}). The complaint is unverified, so the condition must be checked first.` };
  return { type: 'inspection', because: "Sensor has not sent anything lately. Someone must check at the shop." };
}

/** Where the desk goes when it leaves the wizard: back to the list, with this problem open beside it. */
export const backToList = (issueId: string) => navigate(`issues?problem=${issueId}`);

/** Opened straight from a drawer action: skip "What to do" and return to that drawer when done. */
function useLeave(issueId: string) {
  const { query } = useRoute();
  const back = query.get('back');
  return { direct: query.get('direct') === '1', leave: () => (back ? navigate(back) : backToList(issueId)) };
}

export function ActionWizard({ issueId }: { issueId: string }) {
  const { state } = useStore();
  const { query } = useRoute();
  const step = (query.get('step') ?? 'select') as (typeof STEPS)[number]['key'];
  const { direct, leave } = useLeave(issueId);
  const shown = direct ? STEPS.filter((s) => s.key !== 'select') : STEPS;
  const issue = state.issues.find((i) => i.id === issueId);
  if (!issue) return <div className="page"><EmptyState title="Problem not found" body={`${issueId} is not in this demo.`} action={<a className="btn" href="#/issues">Back to issues</a>} /></div>;
  const cooler = state.coolers.find((c) => c.id === issue.coolerId)!;
  const idx = shown.findIndex((s) => s.key === step);
  const atStart = idx <= 0;
  if (state.role === 'manager')
    return (
      <div className="page page--narrow">
        <button className="back-link" onClick={() => navigate(`issues/${issue.id}`)}><ArrowLeft size={14} aria-hidden /> {issue.id}</button>
        <EmptyState title="Service desk gives the work" body={`Giving ${issue.id} to a technician or rep is the Service desk's job. You can see how it is going on the problem page.`} action={<DeskOnly what="give this to a technician or rep">{null}</DeskOnly>} />
      </div>
    );

  return (
    <div className="page page--narrow">
      <button className="back-link" onClick={() => (atStart ? (query.get('from') === 'cooler' ? navigate(`coolers?cooler=${cooler.id}`) : leave()) : setQuery({ step: shown[idx - 1].key }, false))}>
        <ArrowLeft size={14} aria-hidden /> {atStart ? (direct ? 'Back' : 'Back to problems') : 'Back'}
      </button>
      <div className="page-head">
        <div>
          <div className="eyebrow"><span className="mono">{issue.id}</span> · {cooler.shop} · <span className="mono">{cooler.id}</span></div>
          <h1>{step === 'select' ? 'What to do next' : step === 'assign' ? 'Who does it and when' : 'Check and send'}</h1>
        </div>
      </div>
      <ol className="wizard-steps" aria-label="Progress">
        {shown.map((s, i) => (
          <li key={s.key} className={i < idx ? 'is-done' : i === idx ? 'is-current' : ''} aria-current={i === idx ? 'step' : undefined}>
            <span className="wizard-steps__n">{i + 1}</span> {s.label}
          </li>
        ))}
      </ol>
      {issue.status === 'closed' ? (
        <Callout tone="success" title="This problem is done">To send new work, <a href="#/flows/w4">reopen it first</a> (Supporting flows · W4).</Callout>
      ) : step === 'select' ? (
        <SelectStep issue={issue} cooler={cooler} />
      ) : step === 'assign' ? (
        <AssignStep issue={issue} cooler={cooler} />
      ) : (
        <ReviewStep issue={issue} cooler={cooler} />
      )}
    </div>
  );
}

// ---------- A2 ----------
function SelectStep({ issue, cooler }: { issue: Issue; cooler: Cooler }) {
  const { state, dispatch } = useStore();
  const draft = state.drafts[issue.id] ?? {};
  const rec = recommend(issue, cooler);
  // Start on the suggestion so Continue just works; the desk can still pick another.
  const [choice, setChoice] = useState<ActionType | undefined>(draft.actionType ?? (activeRequestForCooler(cooler.id, state.requests, rec.type) ? undefined : rec.type));
  const [err, setErr] = useState('');
  const active = activeRequestsFor(issue.id, state.requests);
  const existingRepair = active.find((r) => r.actionType === 'technician');

  const next = () => {
    if (!choice) {
      setErr('Choose one action to continue.');
      return;
    }
    const blocked = activeRequestForCooler(cooler.id, state.requests, choice);
    if (blocked) {
      setErr(`${blocked.id} is already open for this action. Track or escalate it instead of creating another.`);
      return;
    }
    const r = routeFor(choice, cooler);
    const keepRoute = draft.actionType === choice;
    dispatch({ type: 'SAVE_DRAFT', issueId: issue.id, draft: { actionType: choice, ...(keepRoute ? {} : { team: r.team, assignee: r.assignee, requestKey: undefined }) } });
    setQuery({ step: 'assign' }, false);
  };

  return (
    <>
      {existingRepair && (
        <ExistingRepair req={existingRepair} issue={issue} />
      )}
      {issue.category === 'power' && (
        <Callout tone="warning" icon={<AlertTriangle size={16} />} title="No power is not misuse">
          Loss of power has several causes, including area power cuts. Do not record misuse unless a rep has verified the cooler was deliberately switched off or used for other products.
        </Callout>
      )}
      <fieldset className="options">
        <legend className="sr-only">Next action</legend>
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          const isRec = o.type === rec.type;
          const blocking = activeRequestForCooler(cooler.id, state.requests, o.type);
          const disabled = !!blocking;
          return (
            <label key={o.type} className={`option ${choice === o.type ? 'is-on' : ''} ${disabled ? 'is-disabled' : ''}`}>
              <input type="radio" name="action" value={o.type} checked={choice === o.type} disabled={disabled} onChange={() => { setChoice(o.type); setErr(''); }} />
              <span className="option__icon" aria-hidden><Icon size={18} /></span>
              <span className="option__body">
                <span className="option__title">
                  {o.title}
                  {isRec && !disabled && <Badge tone="primary" icon={<Sparkles size={12} />}>Recommended</Badge>}
                  {disabled && <Badge tone="neutral">{blocking!.id} already open</Badge>}
                </span>
                <span className="option__what">{o.what}</span>
                <span className="option__when">{o.when}</span>
                {isRec && !disabled && <span className="option__why"><strong>Why:</strong> {rec.because}</span>}
                {disabled && <span className="option__why">A second {o.title.toLowerCase()} request can’t be created while {blocking!.id} is active.</span>}
                <span className="option__route">Goes to: {routeFor(o.type, cooler).assignee}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {err && <p className="field-error" role="alert">{err}</p>}
      <div className="form-actions">
        <button className="btn" onClick={() => backToList(issue.id)}>Cancel</button>
        <button className="btn btn--primary" onClick={next}>Continue <ArrowRight size={16} aria-hidden /></button>
      </div>
    </>
  );
}

function ExistingRepair({ req, issue }: { req: ServiceRequest; issue: Issue }) {
  const overdue = isRepairOverdue(req, issue);
  return (
    <div className={`existing ${overdue ? 'existing--critical' : ''}`}>
      <div className="existing__head">
        <Wrench size={16} aria-hidden />
        <strong>A repair is already open: <span className="mono">{req.id}</span></strong>
        <StageBadge stage={req.stage} awaitingSchedule={!req.scheduleConfirmed} />
        {overdue && <Badge tone="critical">Late</Badge>}
      </div>
      <p>
        {req.team} · {req.scheduleConfirmed ? visitPlanText(req).replace(/^./, (ch) => ch.toLowerCase()) : `requested ${windowText(req)}, no slot confirmed`} · issue open {fmtDuration(issueAgeHours(issue))} against a {TARGET_HOURS}h target.
        {' '}Creating a second repair would split ownership — track or escalate this one instead.
      </p>
      <div className="existing__actions">
        <a className="btn" href={`#/requests/${req.id}`}>Follow repair</a>
        <a className={`btn ${overdue ? 'btn--danger' : ''}`} href={`#/requests/${req.id}?escalate=1`}>Repair late · follow up</a>
      </div>
    </div>
  );
}

// ---------- A3 ----------
type Errors = Partial<Record<'windowDate' | 'windowSlot' | 'priority' | 'reason' | 'consent' | 'actionType', string>>;

function AssignStep({ issue, cooler }: { issue: Issue; cooler: Cooler }) {
  const { state, dispatch } = useStore();
  const draft = state.drafts[issue.id] ?? {};
  const rec = recommend(issue, cooler);
  const { direct, leave } = useLeave(issue.id);
  const actionType = draft.actionType ?? rec.type;
  const route = routeFor(actionType, cooler);
  const today = todayIso();
  const [f, setF] = useState<Draft>(() => ({
    windowDate: draft.windowDate ?? isoDateOnly(addHours(nowIso(), 24)),
    windowSlot: draft.windowSlot ?? '',
    // Default urgency follows the shared priority, the same as a one-click send from the drawer.
    priority: draft.priority ?? urgencyOf(viewCooler(cooler, state.issues, state.requests).priority.level),
    reason: draft.reason ?? rec.because,
    notes: draft.notes ?? '',
    shopkeeperPref: draft.shopkeeperPref ?? cooler.contactPref,
    consent: draft.consent ?? cooler.consent,
    actionType,
  }));
  const [errors, setErrors] = useState<Errors>({});
  const summaryRef = useRef<HTMLDivElement>(null);
  const set = (patch: Draft) => {
    setF((x) => ({ ...x, ...patch }));
    const keys = Object.keys(patch) as (keyof Errors)[];
    setErrors((e) => {
      const n = { ...e };
      keys.forEach((k) => delete n[k]);
      return n;
    });
  };
  const dup = activeRequestForCooler(cooler.id, state.requests, f.actionType);
  const suggestedPriority = issue.confirmation === 'confirmed' || issueAgeHours(issue) > TARGET_HOURS ? 'High' : 'Medium';

  // Persist the draft as the user types so a reload keeps their inputs.
  useEffect(() => {
    const t = setTimeout(() => {
      const r = routeFor(f.actionType!, cooler);
      dispatch({ type: 'SAVE_DRAFT', issueId: issue.id, draft: { ...f, team: r.team, assignee: r.assignee, ...(f.actionType !== draft.actionType ? { requestKey: undefined } : {}) } });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const validate = (): Errors => {
    const e: Errors = {};
    if (!f.windowDate) e.windowDate = 'Choose a visit date.';
    else if (f.windowDate < today) e.windowDate = 'Visit date can’t be in the past.';
    if (!f.windowSlot) e.windowSlot = 'Choose a time window.';
    if (!f.priority) e.priority = 'Choose a priority.';
    if (!f.reason || f.reason.trim().length < 10) e.reason = 'Write a short reason (at least 10 letters) so they know what to check.';
    if ((f.shopkeeperPref === 'whatsapp' || f.shopkeeperPref === 'sms') && !f.consent) e.consent = 'Confirm the shopkeeper agreed to receive updates, or choose “No updates”.';
    if (dup) e.actionType = `${dup.id} is already open for this action.`;
    return e;
  };

  const next = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setTimeout(() => summaryRef.current?.focus(), 0);
      return;
    }
    const r = routeFor(f.actionType!, cooler);
    dispatch({ type: 'SAVE_DRAFT', issueId: issue.id, draft: { ...f, team: r.team, assignee: r.assignee } });
    setQuery({ step: 'review' }, false);
  };

  const errList = Object.entries(errors).filter(([, v]) => v) as [keyof Errors, string][];
  const errProps = (k: keyof Errors) => (errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `err-${k}` } : {});

  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); next(); }}>
      {errList.length > 0 && (
        <div className="error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          <strong>Fix {errList.length} {errList.length === 1 ? 'field' : 'fields'} to continue</strong>
          <ul>{errList.map(([k, v]) => <li key={k}><a href={`#f-${k}`} onClick={(ev) => { ev.preventDefault(); document.getElementById(`f-${k}`)?.focus(); }}>{v}</a></li>)}</ul>
        </div>
      )}
      {issue.category === 'power' && (
        <Callout tone="warning" icon={<AlertTriangle size={16} />} title="No power is not misuse">
          Power can fail for many reasons, including area power cuts. Misuse is only recorded once a rep has verified it on site.
        </Callout>
      )}
      <Card title="Job details">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="f-cooler">Cooler</label>
            <input id="f-cooler" value={`${cooler.id} · ${cooler.shop}`} readOnly />
          </div>
          <div className="field">
            <label htmlFor="f-issue">Problem ID</label>
            <input id="f-issue" value={`${issue.id} · ${issue.title}`} readOnly />
          </div>
          <div className="field">
            <label htmlFor="f-actionType">Work</label>
            <select id="f-actionType" value={f.actionType} onChange={(e) => set({ actionType: e.target.value as ActionType })} {...errProps('actionType')}>
              {OPTIONS.map((o) => <option key={o.type} value={o.type}>{o.title}</option>)}
            </select>
            {errors.actionType && <p className="field-error" id="err-actionType">{errors.actionType} <a href={`#/requests/${dup?.id}`}>Open {dup?.id}</a></p>}
          </div>
          <div className="field">
            <label htmlFor="f-team">Team</label>
            <input id="f-team" value={`${routeFor(f.actionType!, cooler).team} → ${routeFor(f.actionType!, cooler).assignee}`} readOnly aria-describedby="hint-team" />
            <p className="field-hint" id="hint-team"><Info size={12} aria-hidden /> Routed automatically. {routeFor(f.actionType!, cooler).why}</p>
          </div>
        </div>
      </Card>

      <Card title="When to visit" subtitle={f.actionType === 'technician' ? 'You ask for a day and time. The technician team tells us the real time.' : 'The rep tells us the real time when they plan their day.'}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="f-windowDate">Day <span className="req">*</span></label>
            <input id="f-windowDate" type="date" min={today} value={f.windowDate} onChange={(e) => set({ windowDate: e.target.value })} {...errProps('windowDate')} />
            {errors.windowDate && <p className="field-error" id="err-windowDate">{errors.windowDate}</p>}
          </div>
          <div className="field">
            <label htmlFor="f-windowSlot">Time <span className="req">*</span></label>
            <select id="f-windowSlot" value={f.windowSlot} onChange={(e) => set({ windowSlot: e.target.value })} {...errProps('windowSlot')}>
              <option value="">Pick a time</option>
              {SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {errors.windowSlot && <p className="field-error" id="err-windowSlot">{errors.windowSlot}</p>}
          </div>
        </div>
        <div className="schedule-state">
          <Badge tone="warning">Requested · not confirmed</Badge>
          <span className="small muted">Shown as “awaiting schedule” until {route.assignee} confirms. The shopkeeper is only told a visit time once it is confirmed.</span>
        </div>
      </Card>

      <Card title="How urgent, and notes">
        <div className="form-grid">
          <fieldset className="field" id="f-priority" tabIndex={-1} {...errProps('priority')}>
            <legend>How urgent? <span className="req">*</span></legend>
            <div className="radio-row">
              {(['High', 'Medium', 'Low'] as const).map((p) => (
                <label key={p} className={`pill-radio ${f.priority === p ? 'is-on' : ''}`}>
                  <input type="radio" name="priority" value={p} checked={f.priority === p} onChange={() => set({ priority: p })} />
                  {p === 'High' ? 'Urgent' : p === 'Low' ? 'Not urgent' : 'Normal'}{p === suggestedPriority ? ' · we suggest' : ''}
                </label>
              ))}
            </div>
            {errors.priority && <p className="field-error" id="err-priority">{errors.priority}</p>}
          </fieldset>
          <div className="field">
            <label htmlFor="f-shopkeeperPref">Shopkeeper updates</label>
            <select id="f-shopkeeperPref" value={f.shopkeeperPref} onChange={(e) => set({ shopkeeperPref: e.target.value as ContactPref })}>
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
              <option value="call">Phone call by rep</option>
              <option value="none">No updates</option>
            </select>
            <p className="field-hint">Preference on file: {cooler.contactPref === 'whatsapp' ? 'WhatsApp' : cooler.contactPref === 'sms' ? 'SMS' : cooler.contactPref === 'call' ? 'Phone call' : 'None'}{cooler.consent ? ' · consent recorded' : ' · no consent on file'}</p>
          </div>
          {(f.shopkeeperPref === 'whatsapp' || f.shopkeeperPref === 'sms') && (
            <div className="field field--full">
              <label className="check">
                <input id="f-consent" type="checkbox" checked={!!f.consent} onChange={(e) => set({ consent: e.target.checked })} {...errProps('consent')} />
                Shopkeeper has agreed to receive {f.shopkeeperPref === 'sms' ? 'SMS' : 'WhatsApp'} updates about this cooler
              </label>
              {errors.consent && <p className="field-error" id="err-consent">{errors.consent}</p>}
            </div>
          )}
          <div className="field field--full">
            <label htmlFor="f-reason">Why are you asking? <span className="req">*</span></label>
            <textarea id="f-reason" rows={3} value={f.reason} onChange={(e) => set({ reason: e.target.value })} {...errProps('reason')} />
            {errors.reason && <p className="field-error" id="err-reason">{errors.reason}</p>}
          </div>
          <div className="field field--full">
            <label htmlFor="f-notes">Notes for the person <span className="muted">(optional)</span></label>
            <textarea id="f-notes" rows={2} value={f.notes} placeholder="e.g. Shop closes 13:00–16:00. Ask for Raju at the counter." onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>
      </Card>

      <div className="form-actions">
        <button type="button" className="btn" onClick={() => (direct ? leave() : setQuery({ step: 'select' }, false))}><ArrowLeft size={16} aria-hidden /> {direct ? 'Cancel' : 'Back'}</button>
        <button type="submit" className="btn btn--primary">Review <ArrowRight size={16} aria-hidden /></button>
      </div>
    </form>
  );
}

// ---------- A4 ----------
function ReviewStep({ issue, cooler }: { issue: Issue; cooler: Cooler }) {
  const { state, dispatch, toast } = useStore();
  const draft = state.drafts[issue.id];
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [attempts, setAttempts] = useState(0);
  const [simulateFail, setSimulateFail] = useState(true);
  const { leave } = useLeave(issue.id);

  // Generate the idempotency key once, when the review is first shown, and keep it in the draft.
  useEffect(() => {
    if (draft && !draft.requestKey) {
      const base = `TH-${cooler.id.slice(3)}`;
      let id = base;
      let n = 2;
      while (state.requests.some((r) => r.id === id)) id = `${base}-${n++}`;
      dispatch({ type: 'SAVE_DRAFT', issueId: issue.id, draft: { requestKey: id } });
    }
  }, [draft, cooler.id, issue.id, state.requests, dispatch]);

  if (!draft || !draft.actionType || !draft.windowSlot || !draft.priority) {
    return (
      <Callout tone="warning" title="Some details are missing">
        Go back and complete the assignment form. <button className="link-btn" onClick={() => setQuery({ step: 'assign' }, false)}>Back to edit</button>
      </Callout>
    );
  }
  const key = draft.requestKey;
  const existing = key ? state.requests.find((r) => r.id === key) : undefined;
  const dup = activeRequestForCooler(cooler.id, state.requests, draft.actionType);
  const r = routeFor(draft.actionType, cooler);

  const submit = () => {
    if (!key || status === 'sending') return;
    if (existing) {
      leave();
      return;
    }
    setStatus('sending');
    const n = attempts + 1;
    setAttempts(n);
    window.setTimeout(() => {
      if (simulateFail && n === 1) {
        setStatus('failed');
        return;
      }
      const req: ServiceRequest = {
        id: key,
        issueId: issue.id,
        coolerId: cooler.id,
        actionType: draft.actionType!,
        team: r.team,
        assignee: r.assignee,
        windowDate: draft.windowDate!,
        windowSlot: draft.windowSlot!,
        scheduleConfirmed: false,
        priority: draft.priority as ServiceRequest['priority'],
        reason: draft.reason ?? '',
        notes: draft.notes ?? '',
        shopkeeperPref: draft.consent || draft.shopkeeperPref === 'call' || draft.shopkeeperPref === 'none' ? draft.shopkeeperPref ?? 'none' : 'none',
        stage: 'assigned',
        createdAt: nowIso(),
        createdBy: actorFor(state.role, state.zone),
        escalations: [],
        events: [],
      };
      dispatch({ type: 'CREATE_REQUEST', request: req });
      dispatch({ type: 'CLEAR_DRAFT', issueId: issue.id });
      toast(`Sent to ${r.assignee}`, 'success');
      leave();
    }, 1100);
  };

  return (
    <>
      {dup && !existing && (
        <Callout tone="critical" title="Already given — not sent twice">
          {dup.id} is already active for this cooler and action. <a href={`#/requests/${dup.id}`}>Open {dup.id}</a>
        </Callout>
      )}
      {status === 'failed' && (
        <Callout tone="critical" icon={<AlertTriangle size={16} />} title="Not sent — internet problem">
          Nothing was created. Your details are kept below. Retrying uses the same reference <span className="mono">{key}</span>, so a second request can’t be created by accident.
        </Callout>
      )}
      <Card title="Check before sending" subtitle="You can go back and change anything.">
        <KV
          items={[
            ['Request reference', <span className="mono">{key ?? 'Generating…'}</span>],
            ['Cooler', `${cooler.id} · ${cooler.shop} · ${cooler.area}`],
            ['Issue', `${issue.id} · ${issue.title}`],
            ['Work', ACTION_LABEL[draft.actionType]],
            ['Assigned to', `${r.assignee} (${r.team})`],
            ['When', <span>{new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', weekday: 'short' }).format(new Date(`${draft.windowDate}T12:00:00`))}, {draft.windowSlot} <Badge tone="warning">Requested · not confirmed</Badge></span>],
            ['How urgent', draft.priority === 'High' ? 'Urgent' : draft.priority === 'Low' ? 'Not urgent' : draft.priority === 'Medium' ? 'Normal' : draft.priority],
            ['Reason', draft.reason],
            ['Notes', draft.notes || <span className="muted">None</span>],
            ['Shopkeeper updates', draft.shopkeeperPref === 'whatsapp' || draft.shopkeeperPref === 'sms' ? `${draft.shopkeeperPref === 'sms' ? 'SMS' : 'WhatsApp'} — acknowledgement now, visit time once confirmed` : draft.shopkeeperPref === 'call' ? 'Rep calls the shopkeeper' : 'No messages'],
          ]}
        />
        <p className="small muted">48-hour target runs from first report ({fmtDateTime(issue.reportedAt)}). Issue is {fmtDuration(issueAgeHours(issue))} old.</p>
      </Card>

      <div className="proto-box">
        <span className="proto-box__tag">Prototype control</span>
        <label className="check">
          <input type="checkbox" checked={simulateFail} disabled={attempts > 0} onChange={(e) => setSimulateFail(e.target.checked)} />
          Simulate a network failure on the first attempt
        </label>
      </div>

      <div className="form-actions">
        {status === 'failed' && <p className="form-error" role="alert"><AlertTriangle size={14} aria-hidden /> Not sent. Check internet and press Retry. Nothing was created.</p>}
        <button className="btn" onClick={() => setQuery({ step: 'assign' }, false)} disabled={status === 'sending'}><ArrowLeft size={16} aria-hidden /> Back to edit</button>
        <button className="btn btn--primary" onClick={submit} disabled={status === 'sending' || !key || (!!dup && !existing)} aria-busy={status === 'sending'}>
          {status === 'sending' ? <><Loader2 size={16} className="spin" aria-hidden /> Sending…</> : status === 'failed' ? <><RotateCw size={16} aria-hidden /> Retry</> : <>Confirm and send</>}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{status === 'sending' ? 'Sending request' : ''}</p>
    </>
  );
}
