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
  const { state } = useStore();
  const wantRepair = query.get('panel') === 'repair';
  useEffect(() => setPeek(null), [id]);
  const desk = state.role === 'desk';
  const panel = useCoolerPanel(id, {
    expanded: wantRepair,
    // One complaint flow for the whole app: the Problems dialog, with this cooler already picked.
    extraMore: desk ? [{ label: 'Log shop complaint…', onClick: () => setQuery({ log: id }) }] : [],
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
      {panel.body}
      {peek && <RepairModal kind={peek.kind} coolerId={c.id} issueId={peek.issueId} onClose={() => setPeek(null)} />}
    </Drawer>
  );
}
