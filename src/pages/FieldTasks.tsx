import { ClipboardList, Smartphone, CloudOff, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { ACTION_LABEL, windowText, visitPlanText } from '../data/derive';
import { CoolerTag } from '../components/CoolerGlyph';
import { Badge, StageBadge, EmptyState, Callout } from '../components/ui';

export function FieldTasks() {
  const { state } = useStore();
  const tasks = state.requests
    .filter((r) => r.actionType === 'inspection' || r.actionType === 'conversation')
    .map((r) => ({ r, cooler: state.coolers.find((c) => c.id === r.coolerId)!, pending: state.pending.filter((p) => p.requestId === r.id).slice(-1)[0] }))
    .filter((x) => state.zone === 'All' || x.cooler.zone === state.zone);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Field tasks</h1>
          <p className="page-head__sub">Inspections and shopkeeper conversations assigned to sales reps. Reps complete them in the Android field app, which works offline.</p>
        </div>
        <div className="page-head__actions">
          <a className="btn" href="#/flows/w2"><Smartphone size={16} aria-hidden /> Open field app (W2)</a>
        </div>
      </div>
      <Callout tone="neutral">Sync status shows what has reached the server. An inspection saved on a rep’s phone but not synced is not yet evidence.</Callout>
      <div className="table-card">
        {tasks.length === 0 ? (
          <EmptyState icon={<ClipboardList size={20} />} title="No field tasks" body="No inspections or conversations are assigned in this zone. Request one from a cooler with unknown condition." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Task</th>
                  <th scope="col">Shop</th>
                  <th scope="col">Rep</th>
                  <th scope="col">Visit</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Device sync</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map(({ r, cooler, pending }) => (
                  <tr key={r.id} className="row-link" onClick={() => navigate(`requests/${r.id}`)}>
                    <td><a className="cell-link mono" href={`#/requests/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.id}</a><div className="cell-sub">{ACTION_LABEL[r.actionType]}</div></td>
                    <td><div className="cell-strong">{cooler.shop}</div><div className="cell-sub"><CoolerTag c={cooler} /> · {cooler.area}</div></td>
                    <td data-label="Rep" className="small">{r.assignee}</td>
                    <td data-label="Visit" className="small">{r.scheduleConfirmed ? visitPlanText(r) : <>Awaiting schedule<div className="cell-sub">requested {windowText(r)}</div></>}</td>
                    <td data-label="Stage"><StageBadge stage={r.stage} awaitingSchedule={!r.scheduleConfirmed} /></td>
                    <td data-label="Device sync">
                      {!pending ? (
                        r.stage === 'closed' || r.stage === 'awaiting_verification' ? <span className="muted small">—</span> : <span className="muted small">Not started</span>
                      ) : pending.state === 'synced' ? (
                        <Badge tone="success" icon={<CheckCircle2 size={12} />}>Synced</Badge>
                      ) : pending.state === 'failed' ? (
                        <Badge tone="critical" icon={<AlertTriangle size={12} />}>Sync failed</Badge>
                      ) : pending.state === 'syncing' ? (
                        <Badge tone="info" icon={<RefreshCw size={12} />}>Syncing</Badge>
                      ) : (
                        <Badge tone="warning" icon={<CloudOff size={12} />}>On device · waiting to sync</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
