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
          <h1>Rep visits</h1>
          <p className="page-head__sub">Shop visits given to sales reps. Reps do them on their phone app, which works without internet.</p>
        </div>
        <div className="page-head__actions">
          <a className="btn" href="#/flows/w2"><Smartphone size={16} aria-hidden /> Open field app (W2)</a>
        </div>
      </div>
      <Callout tone="neutral">“Sent” means the rep’s report has reached us. A report still on the rep’s phone is not counted yet.</Callout>
      <div className="table-card">
        {tasks.length === 0 ? (
          <EmptyState icon={<ClipboardList size={20} />} title="No rep visits" body="No visits given to reps in this zone. Ask for one from a cooler we can't see." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Visit for</th>
                  <th scope="col">Shop</th>
                  <th scope="col">Rep</th>
                  <th scope="col">When</th>
                  <th scope="col">Where it is</th>
                  <th scope="col">Report sent?</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map(({ r, cooler, pending }) => (
                  <tr key={r.id} className="row-link" onClick={() => navigate(`requests/${r.id}`)}>
                    <td><a className="cell-link mono" href={`#/requests/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.id}</a><div className="cell-sub">{ACTION_LABEL[r.actionType]}</div></td>
                    <td><div className="cell-strong">{cooler.shop}</div><div className="cell-sub"><CoolerTag c={cooler} /> · {cooler.area}</div></td>
                    <td data-label="Rep" className="small">{r.assignee}</td>
                    <td data-label="Visit" className="small">{r.scheduleConfirmed ? visitPlanText(r) : <>No visit time yet<div className="cell-sub">asked for {windowText(r)}</div></>}</td>
                    <td data-label="Where it is"><StageBadge stage={r.stage} awaitingSchedule={!r.scheduleConfirmed} /></td>
                    <td data-label="Report sent?">
                      {!pending ? (
                        r.stage === 'closed' || r.stage === 'awaiting_verification' ? <span className="muted small">—</span> : <span className="muted small">Not started</span>
                      ) : pending.state === 'synced' ? (
                        <Badge tone="success" icon={<CheckCircle2 size={12} />}>Sent ✓</Badge>
                      ) : pending.state === 'failed' ? (
                        <Badge tone="critical" icon={<AlertTriangle size={12} />}>Not sent · will retry</Badge>
                      ) : pending.state === 'syncing' ? (
                        <Badge tone="info" icon={<RefreshCw size={12} />}>Sending…</Badge>
                      ) : (
                        <Badge tone="warning" icon={<CloudOff size={12} />}>On phone · not sent yet</Badge>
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
