import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { useRoute, setQuery, navigate } from '../state/router';
import { Drawer } from './ui';
import { useCoolerPanel, PanelHeader, DrawerFoot, type FootAction } from './ProblemView';
import { RepairModal } from './RepairModal';
import { viewCooler } from '../data/derive';
import { inlineFor } from '../data/inline';

/**
 * Cooler drawer, opened from any page via ?cooler=ID. Compact (460px) shows the essentials.
 * ?panel=repair expands the same drawer to 640px for repair details: right edge fixed,
 * "Back to cooler" returns. One drawer, never stacked, no page change.
 */
export function CoolerDrawer() {
  const { query, path } = useRoute();
  const [peek, setPeek] = useState<{ kind: 'repair' | 'resolution' | 'request'; issueId: string } | null>(null);
  const id = query.get('cooler');
  const { state, dispatch, toast } = useStore();
  const [complaint, setComplaint] = useState<string | null>(null);
  const [complaintErr, setComplaintErr] = useState('');
  const wantRepair = query.get('panel') === 'repair';
  useEffect(() => setPeek(null), [id]);
  const desk = state.role === 'desk';
  const panel = useCoolerPanel(id, {
    expanded: wantRepair,
    extraMore: desk ? [{ label: 'Log shop complaint…', onClick: () => setComplaint('') }] : [],
    openFull: () => panel?.issue && navigate(`issues/${panel.issue.id}`),
  });
  const repair = wantRepair && !!panel?.issue;
  const view = repair ? 'repair' : 'cooler';
  // Slide forward into the repair, back to the cooler; then put focus where the eye goes.
  const lastView = useRef(view);
  const dir = view === 'repair' || lastView.current !== 'repair' ? 'fwd' : 'back';
  useEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.drawer');
      (el?.querySelector<HTMLElement>(view === 'repair' ? '[data-view-focus]' : '[data-repair-open]') ?? el?.querySelector<HTMLElement>('[data-autofocus]'))?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [view]);
  if (!panel) return null;
  const { cooler: c, issue } = panel;
  const close = () => setQuery({ cooler: null, panel: null });
  const openRepair = () => setQuery({ panel: 'repair' });
  // Manager footer: the same one action as the Coolers row, so the table and the drawer agree.
  // View repair / inspection request / resolution open a centred dialog over the drawer.
  const managerAction = (): FootAction | null => {
    const a = inlineFor(viewCooler(c, state.issues, state.requests), state.requests, state.issues);
    if (!a) return panel.primary;
    if ('done' in a) {
      if (!issue) return null;
      return a.tone === 'critical'
        ? { label: 'View repair', onClick: () => setPeek({ kind: 'repair', issueId: issue.id }) }
        : { label: 'View inspection request', onClick: () => setPeek({ kind: 'request', issueId: issue.id }) };
    }
    switch (a.kind) {
      case 'escalate': return { label: 'Escalate', onClick: panel.open.escalate, tone: 'danger' };
      case 'inspect': return { label: 'Ask desk for inspection', onClick: panel.open.askInspection };
      case 'repair': case 'resolution': return a.issueId ? { label: a.label, onClick: () => setPeek({ kind: a.kind as 'repair' | 'resolution', issueId: a.issueId! }) } : null;
      default: return panel.primary;
    }
  };
  const primary = desk ? panel.primary : managerAction();
  const modeless = path[0] === 'coolers' && query.get('view') === 'map';

  // The helpline is the service desk. A shop calls; the desk writes one line and it becomes a problem.
  const logComplaint = () => {
    const text = (complaint ?? '').trim();
    if (text.length < 3) { setComplaintErr('Write what the shop said.'); return; }
    let issueId = issue?.id ?? `ISS-${c.id.slice(3)}`;
    if (!issue && state.issues.some((i) => i.id === issueId)) issueId = `${issueId}-${state.issues.filter((i) => i.coolerId === c.id).length + 1}`;
    dispatch({ type: 'LOG_COMPLAINT', coolerId: c.id, issueId, text });
    toast(issue ? 'Added to the open problem' : 'Complaint saved as a new problem', 'success');
    setComplaint(null);
    setComplaintErr('');
    setQuery({ panel: 'repair' });
  };

  const complaintForm = complaint !== null && (
    <section className="psec complain" aria-label="Log a shop complaint">
      <label className="label-sm" htmlFor="complaint-text">What did the shop say?</label>
      <textarea id="complaint-text" rows={2} autoFocus value={complaint} placeholder="e.g. Cooler not cold since morning" onChange={(e) => { setComplaint(e.target.value); setComplaintErr(''); }} aria-invalid={!!complaintErr} aria-describedby={complaintErr ? 'complaint-err' : undefined} />
      {complaintErr && <p id="complaint-err" className="field-error">{complaintErr}</p>}
      <div className="complain__row">
        <button className="btn btn--sm" onClick={() => { setComplaint(null); setComplaintErr(''); }}>Cancel</button>
        <button className="btn btn--sm btn--primary" onClick={logComplaint}>Save complaint</button>
      </div>
    </section>
  );

  return (
    <Drawer
      open
      onClose={close}
      view={view}
      wide={repair}
      modeless={modeless}
      dir={dir}
      label={repair ? `Repair details for cooler ${c.id}` : `Cooler ${c.id} details`}
      back={repair ? { label: 'Back to cooler', onClick: () => setQuery({ panel: null }) } : undefined}
      title={<PanelHeader c={c} issueId={issue?.id} />}
      footer={<DrawerFoot
        primary={primary}
        more={panel.more}
        idle="Nothing to do now."
        link={desk && panel.req && !repair ? { label: 'Repair details', onClick: openRepair, repair: true } : undefined}
      />}
    >
      {complaintForm}
      {panel.body}
      {peek && <RepairModal kind={peek.kind} coolerId={c.id} issueId={peek.issueId} onClose={() => setPeek(null)} />}
    </Drawer>
  );
}
