import { useRoute, setQuery, navigate } from '../state/router';
import { useStore } from '../state/store';
import { Drawer, PriorityBadge } from './ui';
import { viewCooler } from '../data/derive';
import { useProblemView, DrawerFoot } from './ProblemView';

/**
 * Service desk works a problem from the list without leaving it: opened with ?problem=ID.
 * Same content and footer as the repair view inside the cooler drawer.
 */
export function ProblemDrawer() {
  const { query } = useRoute();
  const { state } = useStore();
  const id = query.get('problem');
  const pv = useProblemView(state.role === 'desk' ? id : null);
  if (!pv) return null;
  const { issue, cooler } = pv;
  // Same shared priority as the lists, the map and the cooler drawer.
  const prio = issue.status === 'closed' ? null : viewCooler(cooler, state.issues, state.requests).priority;
  return (
    <Drawer
      open
      wide
      onClose={() => setQuery({ problem: null })}
      label={`Problem ${issue.id}`}
      title={
        <div>
          <h2 className="drawer__h">{cooler.shop}</h2>
          <div className="drawer__eyebrow"><span className="mono">{issue.id}</span> · {issue.source} · {cooler.area}</div>
          {prio && <p className="drawer-prio drawer-prio--head"><PriorityBadge level={prio.level} /> {prio.level && <b>{prio.reason}</b>}</p>}
        </div>
      }
      footer={<DrawerFoot primary={pv.primary} more={pv.more} idle="Nothing for you now." link={{ label: 'Open full page', onClick: () => navigate(`issues/${issue.id}`) }} />}
    >
      {pv.body}
    </Drawer>
  );
}
