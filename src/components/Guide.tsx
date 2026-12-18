import { useEffect, useState } from 'react';
import { Play, X, CheckCircle2, BookOpen, Minus, ChevronUp } from 'lucide-react';
import { useStore, freshState, resetDemo, type AppState } from '../state/store';
import { useRoute, navigate, type Route } from '../state/router';
import { Modal } from './ui';

interface Step {
  title: string;
  body: string;
  advance: (r: Route, s: AppState) => boolean;
}

const WT: Record<1 | 2, { title: string; who: string; start: string; zone: AppState['zone']; role: AppState['role']; steps: Step[] }> = {
  1: {
    title: 'Overdue repair — Gupta Kirana',
    who: 'Zonal Sales Manager · North',
    start: 'overview',
    zone: 'North',
    role: 'manager',
    steps: [
      { title: 'Open the attention queue', body: 'On the overview, choose “View attention queue” (or the Overdue card).', advance: (r) => r.path[0] === 'coolers' },
      { title: 'Open Gupta Kirana (TC-10232)', body: 'Select the Gupta Kirana row. It is at the top: cooling issue detected, repair overdue.', advance: (r) => r.query.get('cooler') === 'TC-10232' },
      { title: 'Review the existing repair', body: 'A repair already exists, so the drawer offers “Review existing repair” instead of creating a new one.', advance: (r) => r.path[0] === 'issues' && r.path[1] === 'ISS-10232' && !r.path[2] },
      { title: 'Choose next action', body: 'Check the evidence and the 48-hour bar, then choose “Choose next action”.', advance: (r) => r.path[0] === 'issues' && r.path[2] === 'act' },
      { title: 'Track the open repair', body: 'Technician is disabled because TH-10232 is open. Choose “Track repair” (or “Escalate repair”).', advance: (r) => r.path[0] === 'requests' && r.path[1] === 'TH-10232' },
      { title: 'Escalate', body: 'The slot was never confirmed. Choose “Escalate”, pick a reason and confirm.', advance: (_r, s) => (s.requests.find((x) => x.id === 'TH-10232')?.escalations.length ?? 0) > 0 },
      { title: 'Done', body: 'The same request is now High priority with an escalation in its timeline. No duplicate repair was created.', advance: () => false },
    ],
  },
  2: {
    title: 'Unknown basic cooler — Raju Provisions',
    who: 'Zonal Sales Manager → Service Desk · South',
    start: 'coolers',
    zone: 'South',
    role: 'manager',
    steps: [
      { title: 'Filter to stale basic coolers', body: 'Choose the saved view “Basic · last visit 14+ days”.', advance: (r) => r.query.get('type') === 'Basic' && !!r.query.get('visit') },
      { title: 'Open Raju Provisions (TC-20418)', body: 'Condition is unknown — no sensor, last visit weeks ago, and an unverified complaint.', advance: (r) => r.query.get('cooler') === 'TC-20418' },
      { title: 'Request inspection', body: 'Choose “Request inspection”. The prototype switches you to the Service desk with the cooler preselected.', advance: (r) => r.path[0] === 'issues' && r.path[1] === 'ISS-20418' && r.path[2] === 'act' },
      { title: 'Assign the rep and review', body: 'Routing sends it to Kiran Rao. Pick a time window and priority, then choose Review. Try submitting empty first to see validation.', advance: (r) => r.query.get('step') === 'review' },
      { title: 'Confirm (it will fail once)', body: 'Choose “Confirm and send”. The first attempt fails on purpose — choose Retry. Your inputs are kept and only one request is created.', advance: (r) => r.path[0] === 'requests' && r.path[1]?.startsWith('TH-20418') },
      { title: 'Open the field app', body: 'From prototype controls choose “Open field app (W2)”.', advance: (r) => (r.path[0] === 'flows' && r.path[1] === 'w2') || r.path[0] === 'mobile' },
      { title: 'Inspect offline, then sync', body: 'Add the task to today’s route, turn the connection off, save the inspection (“Saved on this device”), then turn it back on to sync.', advance: (_r, s) => s.pending.some((p) => p.requestId.startsWith('TH-20418') && p.state === 'synced') },
      { title: 'Verify and close', body: 'Go to W4 · Close and check. If the rep found it cold, close with a follow-up date. If not, it can’t be closed — reopen and send a technician.', advance: (_r, s) => s.issues.find((i) => i.id === 'ISS-20418')?.status === 'closed' },
      { title: 'Done', body: 'Closed with a verification source and timestamp, and a follow-up visit booked.', advance: () => false },
    ],
  },
};

function start(id: 1 | 2, dispatch: ReturnType<typeof useStore>['dispatch']) {
  const w = WT[id];
  resetDemo();
  dispatch({ type: 'RESET', state: { ...freshState(), zone: w.zone, role: w.role, walkthrough: { id, step: 0 } } });
  navigate(w.start);
}

export function GuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch } = useStore();
  return (
    <Modal open={open} onClose={onClose} title="Prototype guide" wide>
      <p>This prototype simulates Thanda’s cooler operations for one reference day: <strong>16 Dec 2026, 14:00 IST</strong>. Eight sample coolers come from the brief; the rest are labelled <em>Simulated</em>. Nothing is sent to anyone.</p>
      <div className="guide-grid">
        {([1, 2] as const).map((id) => (
          <div className="guide-card" key={id}>
            <div className="label-sm">Walkthrough {id}</div>
            <h3>{WT[id].title}</h3>
            <p className="small muted">{WT[id].who}</p>
            <ol className="guide-steps">{WT[id].steps.slice(0, -1).map((s) => <li key={s.title}>{s.title}</li>)}</ol>
            <button className="btn btn--primary" onClick={() => { start(id, dispatch); onClose(); }}><Play size={14} aria-hidden /> {`Start walkthrough ${id}`}</button>
            <p className="small muted">Starting resets the demo data.</p>
          </div>
        ))}
      </div>
      <h3 className="guide-h">What to look for</h3>
      <ul className="guide-list">
        <li>Basic coolers never show a temperature — condition is “Unknown” until a rep checks.</li>
        <li>Every piece of evidence shows its source and time. Shelf share is labelled “at last visit”.</li>
        <li>An existing repair blocks a duplicate; retrying a failed submit reuses the same reference.</li>
        <li>A visit is “Awaiting schedule” until the team confirms a slot.</li>
        <li>Nothing closes without verification. Reset demo is at the bottom of the sidebar.</li>
      </ul>
    </Modal>
  );
}

const MIN_KEY = 'thanda-wt-minimised';

export function WalkthroughTracker({ onOpenGuide }: { onOpenGuide: () => void }) {
  const { state, dispatch } = useStore();
  const route = useRoute();
  const wt = state.walkthrough;
  const def = wt ? WT[wt.id] : null;
  const step = def && wt ? def.steps[wt.step] : null;
  const [min, setMin] = useState(() => { try { return localStorage.getItem(MIN_KEY) === '1'; } catch { return false; } });
  const setMinPersist = (v: boolean) => { setMin(v); try { localStorage.setItem(MIN_KEY, v ? '1' : '0'); } catch { /* ignore */ } };

  useEffect(() => {
    if (!wt || !def || !step) return;
    if (wt.step < def.steps.length - 1 && step.advance(route, state)) dispatch({ type: 'WALKTHROUGH', value: { id: wt.id, step: wt.step + 1 } });
  }, [route, state, wt, def, step, dispatch]);

  if (!wt || !def || !step) {
    return (
      <button className="guide-fab" onClick={onOpenGuide} aria-label="Open prototype guide">
        <BookOpen size={16} aria-hidden /> <span>Guide</span>
      </button>
    );
  }
  const done = wt.step === def.steps.length - 1;
  const progress = done ? 'complete' : `step ${wt.step + 1} of ${def.steps.length - 1}`;
  if (min) {
    return (
      <aside className="wt wt--min" aria-label={`Walkthrough ${wt.id}`} aria-live="polite">
        <button className="wt__expand" onClick={() => setMinPersist(false)} aria-label={`Expand walkthrough ${wt.id} hint, ${progress}: ${step.title}`}>
          <span className="wt__tag">{wt.id} · {done ? 'done' : `${wt.step + 1}/${def.steps.length - 1}`}</span>
          <span className="wt__mini-title">{step.title}</span>
          <ChevronUp size={16} aria-hidden />
        </button>
      </aside>
    );
  }
  return (
    <aside className="wt" aria-label={`Walkthrough ${wt.id}`} aria-live="polite">
      <div className="wt__head">
        <span className="wt__tag">Walkthrough {wt.id} · {progress}</span>
        <span className="wt__head-btns">
          <button className="icon-btn icon-btn--sm" onClick={() => setMinPersist(true)} aria-label="Minimise walkthrough"><Minus size={14} /></button>
          <button className="icon-btn icon-btn--sm" onClick={() => dispatch({ type: 'WALKTHROUGH', value: null })} aria-label="Exit walkthrough"><X size={14} /></button>
        </span>
      </div>
      <div className="wt__progress" aria-hidden><span style={{ width: `${(wt.step / (def.steps.length - 1)) * 100}%` }} /></div>
      <div className="wt__title">{done && <CheckCircle2 size={16} aria-hidden />} {step.title}</div>
      <p className="wt__body">{step.body}</p>
      <div className="wt__actions">
        <button className="link-btn" onClick={() => start(wt.id, dispatch)}>Restart</button>
        {wt.step > 0 && !done && <button className="link-btn" onClick={() => dispatch({ type: 'WALKTHROUGH', value: { id: wt.id, step: wt.step - 1 } })}>Previous hint</button>}
        {!done && <button className="link-btn" onClick={() => dispatch({ type: 'WALKTHROUGH', value: { id: wt.id, step: wt.step + 1 } })}>Skip step</button>}
        {done && <button className="link-btn" onClick={() => dispatch({ type: 'WALKTHROUGH', value: null })}>Finish</button>}
      </div>
    </aside>
  );
}
