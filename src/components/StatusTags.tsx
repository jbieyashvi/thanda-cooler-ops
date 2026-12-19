import { escalationState } from '../data/derive';
import { fmtAgo, fmtDateTime } from '../data/time';
import type { ServiceRequest } from '../data/types';

/**
 * "Escalated by Manager", then "Awaiting follow-up" or "Followed up", in a subtle amber tag.
 * The Problems table, the board, the Coolers table and the drawer all show this one.
 */
export function EscalationTag({ req }: { req: ServiceRequest | undefined }) {
  const es = escalationState(req);
  if (!es) return null;
  const { esc } = es;
  const title = `Escalated by ${esc.by ?? 'the zonal manager'} to ${esc.to} · ${fmtDateTime(esc.at)}${esc.note ? ` · “${esc.note}”` : ''}${esc.followUp ? ` · followed up ${fmtAgo(esc.followUp.at)}` : ''}`;
  return (
    <div className={`esc-tag ${es.awaiting ? 'is-waiting' : 'is-done'}`} title={title} data-escalation>
      <span className="esc-tag__badge">{es.label}</span>
      <span className="esc-tag__status">{es.status}</span>
    </div>
  );
}
