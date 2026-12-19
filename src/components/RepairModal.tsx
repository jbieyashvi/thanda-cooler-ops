import { useStore } from '../state/store';
import { setQuery } from '../state/router';
import { deskOwnerOf, issueAgeHours, problemCondition, typeLabel, windowText, isRepairOverdue } from '../data/derive';
import { fmtAgo, fmtDateTime, fmtDuration, hoursSince } from '../data/time';
import { Modal, Timeline } from './ui';

/**
 * Read-only repair facts in a centred dialog, opened straight from a table row.
 * "repair": the active job. "resolution": the most recently closed problem.
 * "Open cooler" hands over to the side drawer for anything more.
 */
export function RepairModal({ kind, coolerId, issueId, onClose }: { kind: 'repair' | 'resolution'; coolerId: string; issueId: string; onClose: () => void }) {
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
  const shown = kind === 'repair' ? activity.slice(0, 5) : activity;
  const late = req && kind === 'repair' && isRepairOverdue(req, issue);
  const esc = req?.escalations[req.escalations.length - 1];
  const status = !req ? 'Not given to anyone yet'
    : req.stage === 'awaiting_verification' ? 'Done · waiting for verification'
    : req.stage === 'in_progress' ? 'Technician at the shop'
    : req.scheduleConfirmed ? 'Assigned · visit confirmed' : 'Assigned · visit not confirmed';
  const openDrawer = () => { onClose(); setQuery({ cooler: c.id, panel: 'repair' }, false); };
  const took = issue.closedAt ? Math.max(0, hoursSince(issue.reportedAt) - hoursSince(issue.closedAt)) : 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={kind === 'repair' ? `Repair · ${issue.id}` : `Resolution · ${issue.id}`}
      footer={<><button className="btn" onClick={openDrawer}>Open cooler</button><button className="btn btn--primary" onClick={onClose} data-autofocus>Done</button></>}
    >
      <dl className="pv-facts confirm-facts">
        <dt>Cooler</dt><dd><span className="mono">{c.id}</span> · {typeLabel(c)} · {c.shop}, {c.area}</dd>
        <dt>Problem</dt><dd>{issue.title}</dd>
        {kind === 'repair' ? (
          <>
            <dt>Now</dt><dd className={`text-${pc.tone === 'neutral' ? 'muted' : pc.tone}`}>{pc.text}</dd>
            <dt>Field owner</dt><dd>{who}{req && <> · job <span className="mono">{req.id}</span></>}</dd>
            <dt>Desk owner</dt><dd>{desk.agent} · {desk.team}</dd>
            <dt>Status</dt><dd className={late ? 'text-critical' : ''}>{status}{late && ` · late, open ${fmtDuration(issueAgeHours(issue))}`}</dd>
            {req && req.stage !== 'awaiting_verification' && <><dt>Visit</dt><dd>{windowText(req)}</dd></>}
            {esc && <><dt>Escalated</dt><dd className="text-critical">{esc.to} · {fmtAgo(esc.at)}</dd></>}
          </>
        ) : (
          <>
            <dt>Closed</dt><dd>{issue.closedAt ? `${fmtDateTime(issue.closedAt)} · took ${fmtDuration(took)}` : '—'}</dd>
            <dt>Fix</dt><dd>{req?.outcome ?? (req ? `${who} · ${req.actionType === 'technician' ? 'repair' : 'visit'} done` : '—')}</dd>
            <dt>Proof</dt><dd className="text-success">{issue.verification ? `${issue.verification.detail} · ${issue.verification.source.toLowerCase()}` : 'Closed without a recorded check'}</dd>
            <dt>Field owner</dt><dd>{who}</dd>
            <dt>Desk owner</dt><dd>{desk.agent} · {desk.team}</dd>
          </>
        )}
      </dl>
      <div className="repair-modal__history">
        <div className="label-sm">{kind === 'repair' ? 'Latest activity' : 'Full history'}</div>
        {shown.length ? <Timeline events={shown} /> : <p className="small muted">Nothing logged yet.</p>}
      </div>
    </Modal>
  );
}
