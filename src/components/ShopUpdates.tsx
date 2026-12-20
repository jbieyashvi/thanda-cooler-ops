import { MessageSquare, Phone, BellOff } from 'lucide-react';
import { useStore, canMessage } from '../state/store';
import { messageText, MESSAGE_KIND_LABEL } from '../data/messages';
import { fmtDateTime } from '../data/time';
import type { Cooler, Issue, ServiceRequest, ShopMessage, ContactPref, ShopLang } from '../data/types';

export const CHANNEL_LABEL: Record<ContactPref, string> = { whatsapp: 'WhatsApp', sms: 'SMS', call: 'Phone call by rep', none: 'No updates' };
export const LANG_LABEL: Record<ShopLang, string> = { en: 'English', hi: 'Hindi' };

/** Every update the owner was (or would be) sent about one problem, oldest first. */
export function messagesFor(issue: Issue, requests: ServiceRequest[], messages: ShopMessage[]) {
  const reqIds = new Set(requests.filter((r) => r.issueId === issue.id).map((r) => r.id));
  return messages.filter((m) => m.issueId === issue.id || (m.requestId && reqIds.has(m.requestId))).sort((a, b) => a.at.localeCompare(b.at));
}

/** One line on who hears what: channel, language and consent, as recorded on the cooler. */
export function contactLine(c: Cooler) {
  const ok = canMessage(c);
  if (ok) return `${CHANNEL_LABEL[c.contactPref]} · ${LANG_LABEL[c.lang ?? 'en']} · consent recorded`;
  if (c.contactPref === 'call') return 'Prefers a phone call · rep calls on the next route day';
  if (c.contactPref === 'none') return 'Asked for no updates';
  return `${CHANNEL_LABEL[c.contactPref]} preferred · no consent on file, so nothing is sent`;
}

/**
 * The problem drawer's notification history. Messages are simulated: the label says so on every row,
 * and nothing leaves the prototype. A shop reply can be simulated once the "is it fixed?" question is out.
 */
export function ShopUpdates({ issue, cooler: c }: { issue: Issue; cooler: Cooler }) {
  const { state, dispatch } = useStore();
  const msgs = messagesFor(issue, state.requests, state.messages);
  const reqOf = (m: ShopMessage) => state.requests.find((r) => r.id === m.requestId);
  const ok = canMessage(c);
  // Work reported done and the owner was told: their reply is the shop's side of verification.
  const asked = [...msgs].reverse().find((m) => m.kind === 'done' && reqOf(m)?.stage === 'awaiting_verification');
  const waitingReply = !!asked && !issue.shopkeeper && issue.status !== 'closed';
  return (
    <section className="psec" aria-label="Shopkeeper updates" data-shop-updates>
      <div className="psec__head">
        <span className="label-sm">Shopkeeper updates</span>
        <span className="simtag simtag--ns">Simulated · Not sent</span>
      </div>
      <p className="psec__sub supd__pref">
        {ok ? <MessageSquare size={12} aria-hidden /> : c.contactPref === 'call' ? <Phone size={12} aria-hidden /> : <BellOff size={12} aria-hidden />} {c.owner} · {contactLine(c)}
      </p>
      {msgs.length === 0 ? (
        <p className="psec__sub">{ok ? 'No updates yet. The owner hears when a visit time is confirmed, if the repair is late, and when the fix is verified.' : 'No messages for this problem.'}</p>
      ) : (
        <ol className="supd" aria-label="Notification history">
          {msgs.map((m) => {
            const text = m.fromShop ? (issue.shopkeeper?.working === false ? '2 — Still need help' : '1 — Yes, working') : messageText(m, reqOf(m), c);
            return (
              <li key={m.id} className={`supd__item ${m.fromShop ? 'supd__item--in' : ''}`} data-msg-kind={m.kind}>
                <details>
                  <summary>
                    <span className="supd__kind">{m.fromShop ? 'Shopkeeper replied' : MESSAGE_KIND_LABEL[m.kind]}</span>
                    <span className="supd__meta">{fmtDateTime(m.at)} · {m.channel === 'sms' ? 'SMS' : 'WhatsApp'}{m.lang === 'hi' ? ' · Hindi' : ''}</span>
                    <span className="supd__status" data-delivery>{m.fromShop ? 'Simulated reply' : 'Simulated · Not sent'}</span>
                  </summary>
                  <pre className="supd__text" lang={m.lang === 'hi' && !m.fromShop ? 'hi' : 'en'}>{text}</pre>
                </details>
              </li>
            );
          })}
        </ol>
      )}
      {waitingReply && (
        <div className="demo-box" aria-label="Demo: simulate the shop owner's reply">
          <span className="demo-box__tag">Demo</span>
          <span className="small muted">Simulate the reply:</span>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: asked!.requestId!, working: true })}>1 · Yes, working</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'SHOP_CONFIRM', requestId: asked!.requestId!, working: false })}>2 · Still need help</button>
        </div>
      )}
    </section>
  );
}
