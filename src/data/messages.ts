import type { ServiceRequest, ShopMessage, Cooler, ShopLang } from './types';
import { windowText } from './derive';

/**
 * Shopkeeper message templates. English is the primary language.
 * Hindi is an illustrative example only — not reviewed translation coverage.
 */
export function messageText(m: ShopMessage, r: ServiceRequest | undefined, c: Cooler, lang: ShopLang = m.lang ?? 'en') {
  const first = c.owner.split(' ')[0];
  const ref = r?.id ?? m.issueId ?? '';
  // Sent before any job exists: the complaint number is the reference.
  if (m.kind === 'received') {
    return lang === 'hi'
      ? `नमस्ते ${first} जी,\nआपकी कूलर शिकायत मिल गई है।\nशिकायत ID: ${ref}\n\nकिसी के आने का समय तय होते ही हम बताएँगे।`
      : `Hello ${first} ji,\nWe have received your cooler complaint.\nComplaint ID: ${ref}\n\nWe will tell you when someone is booked to visit.`;
  }
  if (m.kind === 'resolved') {
    return lang === 'hi'
      ? `आपका कूलर ठीक हो गया है और जाँच हो चुकी है।\nID: ${ref}\n\nअगर फिर से ठंडा न करे तो 2 लिखें।`
      : `Your cooler is fixed and we have checked it is cooling.\nID: ${ref}\n\nReply 2 if it stops cooling again.`;
  }
  if (!r) return '';
  const win = windowText(r);
  const visitWho = r.actionType === 'technician' ? 'technician' : 'Thanda representative';
  const visitWhoHi = r.actionType === 'technician' ? 'तकनीशियन' : 'थंडा प्रतिनिधि';
  if (lang === 'hi') {
    switch (m.kind) {
      case 'ack':
        return `नमस्ते ${first} जी,\nआपकी कूलर शिकायत दर्ज हो गई है।\nअनुरोध ID: ${r.id}\n\nविज़िट तय होते ही हम आपको सूचना देंगे।`;
      case 'visit':
        return `आपकी विज़िट तय हो गई है।\n${visitWhoHi}: ${win}\nअनुरोध ID: ${r.id}\n\nसमय बदलना हो तो "बदलें" लिखें।`;
      case 'delay':
        return `देरी के लिए क्षमा करें।\nअनुरोध ${r.id} को प्राथमिकता दी गई है।\nनई विज़िट तय होते ही हम सूचित करेंगे।`;
      case 'done':
        return `${visitWhoHi} ने काम पूरा होने की जानकारी दी है।\nहम पुष्टि करने के बाद ही शिकायत बंद करेंगे।`;
      case 'confirm':
        return `क्या आपका कूलर अब ठीक से ठंडा कर रहा है?\nजवाब दें: 1 = हाँ, ठीक है · 2 = अभी भी मदद चाहिए`;
      case 'reply':
        return '1';
    }
  }
  switch (m.kind) {
    case 'ack':
      return `Hello ${first} ji,\nYour cooler complaint has been registered.\nRequest ID: ${r.id}\n\nWe will share a visit update when it is confirmed.`;
    case 'visit':
      return `Your visit is confirmed.\n${cap(visitWho)}: ${win}\nRequest ID: ${r.id}\n\nReply CHANGE if this time does not work.`;
    case 'delay':
      return `Sorry for the delay on request ${r.id}.\nWe have escalated it and will confirm a visit window as soon as it is booked.`;
    case 'done':
      return `The ${visitWho} has reported the work as complete.\nWe will close your request only after checking the cooler is working.`;
    case 'confirm':
      return `Is your cooler cooling properly now?\nReply 1 = Yes, working · 2 = Still need help`;
    case 'reply':
      return '1';
  }
}

export const MESSAGE_KIND_LABEL: Record<ShopMessage['kind'], string> = {
  received: 'Complaint acknowledgement',
  ack: 'Repair request opened',
  visit: 'Confirmed visit window',
  delay: 'Delay update',
  done: 'Work reported complete',
  confirm: 'Confirm working / still need help',
  reply: 'Shopkeeper reply',
  resolved: 'Resolution verified',
};

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
