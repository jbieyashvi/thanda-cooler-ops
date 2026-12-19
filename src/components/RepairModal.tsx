import { useStore } from '../state/store';
import { setQuery } from '../state/router';
import { deskOwnerOf, issueAgeHours, problemCondition, typeLabel, windowText, isRepairOverdue, lastAsk, managerEscalation, resolutionOf } from '../data/derive';
import { MANAGERS } from '../data/seed';
import { fmtAgo, fmtDateTime, fmtDuration, hoursSince } from '../data/time';
import { Modal, Timeline } from './ui';

/**
 * Read-only repair facts in a centred dialog, opened straight from a table row.
 * "repair": the active job. "resolution": the most recently closed problem.
 * "request": an inspection the manager already asked for, still waiting on the service desk.
 * "Open cooler" hands over to the side drawer for anything more.
 */
export function RepairModal({ kind, coolerId, issueId, onClose }: { kind: 'repair' | 'resolution' | 'request'; coolerId: string; issueId: string; onClose: () => void }) {
  const { state } = useStore();
  const c = state.coolers.find((x) => x.id === coolerId);
  const issue = state.issues.find((i) => i.id === issueId);
  if (!c || !issue) return null;
  const reqs = state.requests.filter((r) => r.issueId === issue.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const req = reqs.find((r) => r.stage !== 'closed') ?? reqs[0];
  const who = req ? (req.actionType === 'technician' ? req.team.replace(/\s*\(.*\)$/, '') : req.assignee) : '—';
  const desk = deskOwnerOf(issue, c, state.requests);
  const pc = problemCondition(issue, c);
  const activity = [...issue.events, ...reqs.flatMap((r) => r.events)].sort((x, y) => y.at.localeCompare(x.at));
  const shown = kind === 'resolution' ? activity : activity.slice(0, 5);
  const ask = lastAsk(issue, ['remind']);
  const askedAt = issue.source === 'Manager request' ? issue.reportedAt : ask?.at ?? issue.reportedAt;
  const late = req && kind === 'repair' && isRepairOverdue(req, issue);
  const esc = managerEscalation(req);
  const res = resolutionOf(issue, c, state.requests);
  const status = !req ? 'Not given to anyone yet'
    : req.stage === 'awaiting_verification' ? 'Repair reported · awaiting verification'
    : req.stage === 'in_progress' ? 'Technician at the shop'
    : req.scheduleConfirmed ? 'Assigned · visit confirmed' : 'Assigned · visit not confirmed';
  const inDrawer = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('cooler') === c.id;
  const openDrawer = () => { onClose(); setQuery({ cooler: c.id, panel: req ? 'repair' : null }, false); };
  const took = issue.closedAt ? Math.max(0, hoursSince(issue.reportedAt) - hoursSince(issue.closedAt)) : 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={kind === 'repair' ? `Repair · ${issue.id}` : kind === 'request' ? `Inspection request · ${issue.id}` : `Resolution · ${issue.id}`}
      footer={<>{!inDrawer && <button className="btn" onClick={openDrawer}>Open cooler</button>}<button className="btn btn--primary" onClick={onClose} data-autofocus>Done</button></>}
    >
      <dl className="pv-facts confirm-facts">
        <dt>Cooler</dt><dd><span className="mono">{c.id}</span> · {typeLabel(c)} · {c.shop}, {c.area}</dd>
        <dt>Problem</dt><dd>{issue.title}</dd>
        {kind === 'request' ? (
          <>
            <dt>Now</dt><dd className={`text-${pc.tone === 'neutral' ? 'muted' : pc.tone}`}>{pc.text}</dd>
            <dt>Requested</dt><dd>{fmtDateTime(askedAt)} · {fmtAgo(askedAt)} · by {MANAGERS[c.zone]}</dd>
            {issue.complaint && <><dt>Note</dt><dd>“{issue.complaint}”</dd></>}
            <dt>Status</dt><dd className={hoursSince(askedAt) > 24 ? 'text-warning' : ''}>{req ? `Rep sent · ${who}` : `Waiting for the service desk to send a rep · ${fmtDuration(hoursSince(askedAt))}`}</dd>
            <dt>Desk owner</dt><dd>{desk.agent} · {desk.team}</dd>
          </>
        ) : kind === 'repair' ? (
          <>
            <dt>Now</dt><dd className={`text-${pc.tone === 'neutral' ? 'muted' : pc.tone}`}>{pc.text}</dd>
            <dt>Field owner</dt><dd>{who}{req && <> · job <span className="mono">{req.id}</span></>}</dd>
            <dt>Desk owner</dt><dd>{desk.agent} · {desk.team}</dd>
            <dt>Status</dt><dd className={late ? 'text-critical' : ''}>{status}{late && ` · late, open ${fmtDuration(issueAgeHours(issue))}`}</dd>
            {req && req.stage !== 'awaiting_verification' && <><dt>Visit</dt><dd>{windowText(req)}</dd></>}
            {esc && <><dt>Escalated</dt><dd className="text-warning">By {esc.by ?? MANAGERS[c.zone]} to {esc.to} · {fmtDateTime(esc.at)}{esc.note && <> · “{esc.note}”</>}<br />{esc.followUp ? `Followed up by ${esc.followUp.by} · ${fmtAgo(esc.followUp.at)}` : 'Awaiting follow-up from the desk'}</dd></>}
            {req?.stage === 'awaiting_verification' && <><dt>Proof needed</dt><dd className="text-warning">{res.needs}</dd></>}
          </>
        ) : (
          <>
            <dt>Completed</dt><dd>{res.completedAt ? fmtDateTime(res.completedAt) : '—'}</dd>
            <dt>Repair</dt><dd>{res.repair ?? '—'}{res.repairedBy && <span className="muted"> · {res.repairedBy}</span>}</dd>
            <dt>Evidence</dt><dd className={res.evidence ? 'text-success' : 'muted'}>{res.evidence ? `${res.evidence.kind} · ${res.evidence.detail} · ${fmtDateTime(res.evidence.at)}` : 'Closed without a recorded check'}</dd>
            <dt>Verified by</dt><dd>{res.verifiedBy ?? '—'}</dd>
            <dt>Closed</dt><dd>{issue.closedAt ? `${fmtDateTime(issue.closedAt)} · took ${fmtDuration(took)}` : '—'}{res.closedBy && <> · by {res.closedBy}</>}</dd>
            {esc && <><dt>Escalated</dt><dd>By {esc.by ?? MANAGERS[c.zone]} · {fmtDateTime(esc.at)}{esc.followUp && ` · followed up ${fmtAgo(esc.followUp.at)}`}</dd></>}
          </>
        )}
      </dl>
      {kind === 'resolution' ? (
        <details className="repair-modal__history psec--fold">
          <summary><span className="label-sm">Full history</span> <span className="psec__fold-hint">{activity.length} update{activity.length === 1 ? '' : 's'}</span></summary>
          {shown.length ? <Timeline events={shown} /> : <p className="small muted">Nothing logged yet.</p>}
        </details>
      ) : (
        <div className="repair-modal__history">
          <div className="label-sm">Latest activity</div>
          {shown.length ? <Timeline events={shown} /> : <p className="small muted">Nothing logged yet.</p>}
        </div>
      )}
    </Modal>
  );
}
