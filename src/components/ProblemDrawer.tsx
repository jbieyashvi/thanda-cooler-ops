import { useEffect } from 'react';
import { useRoute, setQuery, navigate } from '../state/router';
import { useStore } from '../state/store';
import { Drawer } from './ui';
import { useCoolerPanel, PanelHeader, DrawerFoot } from './ProblemView';

/**
 * Desk and manager work a problem from the list without leaving it: opened with ?problem=ID.
 * Same content, order and footer as the cooler drawer's repair details.
 */
export function ProblemDrawer() {
  const { query } = useRoute();
  const { state } = useStore();
  const id = query.get('problem');
  const issue = id ? state.issues.find((i) => i.id === id) : undefined;
  const panel = useCoolerPanel(issue?.coolerId, { issueId: issue?.id, expanded: true, openFull: () => navigate(`issues/${id}`) });
  // Opened from a just-logged complaint with a job picked: open the assign dialog for it straight away.
  const send = query.get('send');
  const ready = !!panel && !!issue && state.role === 'desk' && issue.status !== 'closed';
  useEffect(() => {
    if (!send || !ready) return;
    setQuery({ send: null }, false);
    if (send === 'inspection' || send === 'technician') panel!.open.assign(send);
  }, [send, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!issue || !panel) return null;
  return (
    <Drawer
      open
      wide
      onClose={() => setQuery({ problem: null })}
      label={`Problem ${issue.id}`}
      title={<PanelHeader c={panel.cooler} issueId={issue.id} />}
      footer={<DrawerFoot primary={panel.primary} more={panel.more} idle="Nothing to do now." />}
    >
      {panel.body}
    </Drawer>
  );
}
