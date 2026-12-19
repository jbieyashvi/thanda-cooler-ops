import { useRoute, setQuery, navigate } from '../state/router';
import { useStore } from '../state/store';
import { Drawer } from './ui';
import { useCoolerPanel, PanelHeader, DrawerFoot } from './ProblemView';

/**
 * Service desk works a problem from the list without leaving it: opened with ?problem=ID.
 * Same content, order and footer as the cooler drawer's repair details.
 */
export function ProblemDrawer() {
  const { query } = useRoute();
  const { state } = useStore();
  const id = query.get('problem');
  const issue = state.role === 'desk' && id ? state.issues.find((i) => i.id === id) : undefined;
  const panel = useCoolerPanel(issue?.coolerId, { issueId: issue?.id, expanded: true, openFull: () => navigate(`issues/${id}`) });
  if (!issue || !panel) return null;
  return (
    <Drawer
      open
      wide
      onClose={() => setQuery({ problem: null })}
      label={`Problem ${issue.id}`}
      title={<PanelHeader c={panel.cooler} />}
      footer={<DrawerFoot primary={panel.primary} more={panel.more} idle="Nothing to do now." />}
    >
      {panel.body}
    </Drawer>
  );
}
