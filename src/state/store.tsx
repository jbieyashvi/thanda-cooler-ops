import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type {
  ActionType, Cooler, Evidence, ManagerAskKind, DeskOwner, Draft, Inspection, Issue, PendingInspection, Role, ServiceRequest, ShopMessage, TimelineEvent, IntakeVia, ContactPref, ShopLang, ZoneFilter, Confirmation, IssueCategory, IssueSource, VisitFindings,
} from '../data/types';
import { FINDING_LABEL, FINDING_NEXT } from '../data/findings';
import { sampleCoolers, simulatedCoolers, seedState, MANAGERS } from '../data/seed';
import { nowIso, setClockOffset, hoursSince } from '../data/time';
import { activeRequestForCooler, activeRequestsFor, diagnosisFromInspection, proofOf, POWER_FINDINGS } from '../data/derive';


export type Lang = 'en' | 'hi' | 'kn';

export interface AppState {
  v: number;
  role: Role;
  zone: ZoneFilter;
  clockMin: number;
  coolers: Cooler[];
  issues: Issue[];
  requests: ServiceRequest[];
  messages: ShopMessage[];
  drafts: Record<string, Draft>;
  pending: PendingInspection[];
  mobile: { online: boolean; failNextSync: boolean; lang: Lang };
  walkthrough: { id: 1 | 2; step: number } | null;
}

const VERSION = 8;
const KEY = 'thanda-cooler-ops-demo-v3';

export function freshState(): AppState {
  setClockOffset(0);
  const coolers = [...sampleCoolers(), ...simulatedCoolers()];
  const { issues, requests, messages, pending } = seedState(coolers);
  return {
    v: VERSION,
    role: 'manager',
    zone: 'North',
    clockMin: 0,
    coolers,
    issues,
    requests,
    messages,
    drafts: {},
    pending,
    // The rep's phone starts with no signal, so the report saved at the shop waits on the device until the connection returns.
    mobile: { online: false, failNextSync: false, lang: 'en' },
    walkthrough: null,
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as AppState;
      if (s.v === VERSION) {
        setClockOffset(s.clockMin);
        // A sync that was in flight when the page closed goes back to "saved" (still on the device).
        s.pending = s.pending.map((p) => (p.state === 'syncing' ? { ...p, state: 'saved' } : p));
        return s;
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
  return freshState();
}

let evSeq = 0;
const ev = (title: string, actor: string, detail?: string, tone?: TimelineEvent['tone']): TimelineEvent => ({
  id: `ev-${Date.now().toString(36)}-${++evSeq}`,
  at: nowIso(),
  title,
  actor,
  detail,
  tone,
});

export const actorFor = (role: Role, zone: ZoneFilter) =>
  role === 'manager' ? `Zonal Manager · ${MANAGERS[zone === 'All' ? 'North' : zone]}` : 'Service Desk · Rahul Menon';

export type Action =
  | { type: 'SET_ROLE'; role: Role }
  | { type: 'SET_ZONE'; zone: ZoneFilter }
  | { type: 'RESET'; state?: AppState }
  | { type: 'SAVE_DRAFT'; issueId: string; draft: Draft }
  | { type: 'CLEAR_DRAFT'; issueId: string }
  | { type: 'CREATE_ISSUE'; issue: { id: string; coolerId: string; title: string; category: IssueCategory; confirmation: Confirmation; source: IssueSource; detail: string } }
  | { type: 'CREATE_REQUEST'; request: ServiceRequest }
  | { type: 'ESCALATE'; requestId: string; to: string; reason: string; note: string }
  | { type: 'FOLLOW_UP'; requestId: string; to: string; reason: string; note: string }
  | { type: 'CONFIRM_SCHEDULE'; requestId: string; by: string; date?: string }
  | { type: 'REASSIGN'; requestId: string; assignee: string; reason: string }
  | { type: 'START_WORK'; requestId: string }
  | { type: 'TECH_DONE'; requestId: string; outcome: string }
  | { type: 'QUEUE_INSPECTION'; item: PendingInspection }
  | { type: 'SYNC_STATE'; id: string; state: PendingInspection['state'] }
  | { type: 'APPLY_INSPECTION'; id: string }
  /** The desk records what a rep visit found. One of five findings routes the same problem. */
  | { type: 'RECORD_FINDINGS'; requestId: string; findings: Omit<VisitFindings, 'requestId' | 'recordedBy' | 'at' | 'restored'> }
  /** After a power cut: power is back and the cooler cools (closes next), or still off. */
  | { type: 'POWER_CHECK'; requestId: string; restored: boolean; note: string }
  | { type: 'SENSOR_CHECK'; issueId: string; ok?: boolean }
  /** Demo stand-in: the beat rep looks at a basic cooler after a repair and finds it cold. */
  | { type: 'REP_VERIFY'; issueId: string; by: string; ok?: boolean }
  | { type: 'ARRANGE_DECISION'; issueId: string; request: ServiceRequest }
  | { type: 'SHOP_CONFIRM'; requestId: string; working: boolean }
  | { type: 'CLOSE_ISSUE'; issueId: string; followUp: string | null; note: string; tellShop?: boolean }
  | { type: 'REOPEN_ISSUE'; issueId: string; reason: string }
  | { type: 'MANAGER_ASK'; issueId: string; kind: ManagerAskKind; reason?: string }
  | { type: 'SET_DESK_OWNER'; issueId: string; owner: DeskOwner }
  | { type: 'LOG_COMPLAINT'; coolerId: string; issueId: string; text: string; via?: IntakeVia; contact?: { pref: ContactPref; consent: boolean; lang: ShopLang } }
  | { type: 'SET_MOBILE'; patch: Partial<AppState['mobile']> }
  | { type: 'WALKTHROUGH'; value: AppState['walkthrough'] };

function tick(s: AppState, min = 2): AppState {
  const clockMin = s.clockMin + min;
  setClockOffset(clockMin);
  return { ...s, clockMin };
}

const mapReq = (s: AppState, id: string, fn: (r: ServiceRequest) => ServiceRequest) => ({
  ...s,
  requests: s.requests.map((r) => (r.id === id ? fn(r) : r)),
});
const mapIssue = (s: AppState, id: string, fn: (i: Issue) => Issue) => ({
  ...s,
  issues: s.issues.map((i) => (i.id === id ? fn(i) : i)),
});
let msgSeq = 0;
/** A simulated update to the shop owner, in the language and on the channel the owner chose. Nothing is sent. */
const msg = (s: AppState, r: ServiceRequest, kind: ShopMessage['kind'], fromShop = false): ShopMessage => ({
  id: `m-${Date.now().toString(36)}-${++msgSeq}`,
  requestId: r.id,
  issueId: r.issueId,
  coolerId: r.coolerId,
  kind,
  at: nowIso(),
  channel: r.shopkeeperPref,
  lang: s.coolers.find((c) => c.id === r.coolerId)?.lang ?? 'en',
  fromShop,
});
const notifies = (r: ServiceRequest) => r.shopkeeperPref === 'whatsapp' || r.shopkeeperPref === 'sms';
/** Messages go out only on WhatsApp or SMS, and only with the owner's consent on record. */
export const canMessage = (c: Pick<Cooler, 'contactPref' | 'consent'>) => c.consent && (c.contactPref === 'whatsapp' || c.contactPref === 'sms');
const VIA_LABEL: Record<IntakeVia, string> = { phone: 'Helpline call', rep: 'Rep passed it on', whatsapp: 'WhatsApp message' };

function reducer(state: AppState, a: Action): AppState {
  switch (a.type) {
    case 'SET_ROLE':
      return { ...state, role: a.role, zone: a.role === 'manager' && state.zone === 'All' ? 'North' : state.zone };
    case 'SET_ZONE':
      return { ...state, zone: a.zone };
    case 'RESET':
      return a.state ?? freshState();
    case 'SAVE_DRAFT':
      return { ...state, drafts: { ...state.drafts, [a.issueId]: { ...state.drafts[a.issueId], ...a.draft } } };
    case 'CLEAR_DRAFT': {
      const drafts = { ...state.drafts };
      delete drafts[a.issueId];
      return { ...state, drafts };
    }
    case 'LOG_COMPLAINT': {
      // A shop phoned the helpline. Add it to the open problem, or start a new one.
      const s = tick(state);
      const by = actorFor(s.role, s.zone);
      const c0 = s.coolers.find((x) => x.id === a.coolerId);
      if (!c0) return state;
      const via = a.via ?? 'phone';
      // What the owner said about updates is recorded on the cooler, so every later message follows it.
      const c: Cooler = a.contact ? { ...c0, contactPref: a.contact.pref, consent: a.contact.consent, lang: a.contact.lang } : c0;
      const sx = a.contact ? { ...s, coolers: s.coolers.map((x) => (x.id === c.id ? c : x)) } : s;
      const e: Evidence = { id: `e-c${s.issues.length}-${Date.now() % 100000}`, kind: 'complaint', label: 'Shop complaint', value: `“${a.text}”`, source: `${VIA_LABEL[via]} · logged by ${by}`, at: nowIso() };
      const receipt = (issueId: string): ShopMessage[] => canMessage(c)
        ? [{ id: `m-${Date.now().toString(36)}-${++msgSeq}`, issueId, coolerId: c.id, kind: 'received', at: nowIso(), channel: c.contactPref, lang: c.lang ?? 'en' }]
        : [];
      const open = s.issues.find((i) => i.coolerId === a.coolerId && i.status !== 'closed');
      if (open) return { ...sx, messages: [...sx.messages, ...receipt(open.id)], issues: sx.issues.map((i) => (i.id === open.id ? { ...i, complaint: a.text, evidence: [...i.evidence, e], events: [...i.events, ev('Shop complained again', by, `${VIA_LABEL[via]} · ${a.text}`)] } : i)) };
      if (s.issues.some((i) => i.id === a.issueId)) return state;
      const seeIt = c.type === 'Smart' && c.condition !== 'no_signal' && c.condition !== 'switched_off';
      const issue: Issue = {
        id: a.issueId,
        coolerId: c.id,
        title: `Shop says: ${a.text}`,
        category: seeIt ? 'cooling_fault' : 'condition_unknown',
        confirmation: 'unverified',
        source: 'Helpline complaint',
        reportedAt: nowIso(),
        reportedBy: `${c.owner} (shop owner) · ${VIA_LABEL[via].toLowerCase()}`,
        complaint: a.text,
        intake: { via, at: nowIso(), by },
        status: 'reported',
        reopenCount: 0,
        evidence: [e],
        events: [ev('Complaint logged', by, `${VIA_LABEL[via]} · ${a.text}`)],
      };
      const sent = receipt(issue.id);
      if (sent.length) issue.events.push(ev('Shopkeeper notified', `${c.contactPref === 'sms' ? 'SMS' : 'WhatsApp'} (simulated)`, `Complaint received · ${issue.id}`));
      return { ...sx, issues: [...sx.issues, issue], messages: [...sx.messages, ...sent] };
    }
    case 'CREATE_ISSUE': {
      if (state.issues.some((i) => i.id === a.issue.id)) return state;
      const s = tick(state);
      const issue: Issue = {
        id: a.issue.id,
        coolerId: a.issue.coolerId,
        title: a.issue.title,
        category: a.issue.category,
        confirmation: a.issue.confirmation,
        source: a.issue.source,
        reportedAt: nowIso(),
        reportedBy: actorFor(s.role, s.zone),
        status: 'under_review',
        reopenCount: 0,
        evidence: [{ id: 'e1', kind: 'system', label: 'Reason raised', value: a.issue.detail, source: actorFor(s.role, s.zone), at: nowIso() }],
        events: [ev('Issue raised for verification', actorFor(s.role, s.zone), a.issue.detail)],
      };
      return { ...s, issues: [...s.issues, issue] };
    }
    case 'CREATE_REQUEST': {
      const r = a.request;
      // Idempotent: a retried submit with the same reference never creates a second request.
      if (state.requests.some((x) => x.id === r.id)) return state;
      // Duplicate guard: one active request of the same type per cooler.
      if (activeRequestForCooler(r.coolerId, state.requests, r.actionType)) return state;
      let s = tick(state);
      const created: ServiceRequest = { ...r, createdAt: nowIso(), events: [ev('Request created', actorFor(s.role, s.zone), `${r.team} · ${r.scheduleConfirmed ? 'scheduled' : 'awaiting schedule'}`, 'info')] };
      const extra: ShopMessage[] = [];
      // The owner already has a receipt for this complaint: the job's first message is the visit time.
      if (notifies(created) && !state.messages.some((m) => m.issueId === r.issueId && m.kind === 'received')) {
        created.events.push(ev('Shopkeeper notified', `${created.shopkeeperPref === 'sms' ? 'SMS' : 'WhatsApp'} (simulated)`, 'Complaint acknowledgement with request ID.'));
        extra.push(msg(s, created, 'ack'));
      }
      s = { ...s, requests: [...s.requests, created], messages: [...s.messages, ...extra] };
      s = mapIssue(s, r.issueId, (i) => ({
        ...i,
        status: 'actioned',
        events: [...i.events, ev(`${labelFor(r.actionType)} — ${r.id} created`, actorFor(s.role, s.zone), `Owner: ${r.assignee}`, 'info')],
      }));
      return s;
    }
    case 'MANAGER_ASK': {
      const s = tick(state);
      const by = actorFor(s.role, s.zone);
      const title = { remind: 'Manager asked the service desk to follow up', replace: 'Manager approved a replacement cooler', move: 'Manager approved planning a move to another shop', keep: 'Manager decided: keep the cooler here' }[a.kind];
      // Approving is not doing: replace and move become a task on the service desk's list.
      const task = a.kind === 'replace' ? 'Service desk task: arrange the replacement. The cooler has not been replaced yet.' : a.kind === 'move' ? 'Service desk task: plan the move. The cooler has not been moved yet.' : undefined;
      return mapIssue(s, a.issueId, (i) => ({
        ...i,
        managerAsks: [...(i.managerAsks ?? []), { at: nowIso(), kind: a.kind, by, ...(a.reason ? { reason: a.reason } : {}) }],
        events: [...i.events, ev(title, by, [a.reason && `Reason: ${a.reason}`, task].filter(Boolean).join(' · ') || undefined, a.kind === 'remind' ? 'warning' : 'info')],
      }));
    }
    case 'SET_DESK_OWNER': {
      if (state.role !== 'desk') return state; // the manager requests; only the desk assigns its own agents
      const s = tick(state);
      return mapIssue(s, a.issueId, (i) => ({
        ...i,
        deskOwner: a.owner,
        events: [...i.events, ev(`Desk owner: ${a.owner.agent}`, actorFor(s.role, s.zone), a.owner.team, 'info')],
      }));
    }
    case 'ESCALATE': {
      const open = state.requests.find((r) => r.id === a.requestId);
      // One manager escalation per job, and one per recipient: a second click, tab or view changes nothing.
      if (!open || open.escalations.some((e) => e.to === a.to && (state.role !== 'manager' || e.role === 'manager')) || (state.role === 'manager' && open.escalations.some((e) => e.role === 'manager'))) return state;
      let s = tick(state);
      const req = s.requests.find((r) => r.id === a.requestId)!;
      const zone = s.coolers.find((c) => c.id === req.coolerId)?.zone;
      const role = s.role === 'manager' ? 'manager' : 'desk';
      const by = role === 'manager' ? MANAGERS[zone ?? (s.zone === 'All' ? 'North' : s.zone)] : 'Rahul Menon';
      // Priority, repair status and ownership stay as they were: escalating only tells someone senior.
      s = mapReq(s, a.requestId, (r) => ({ ...r, escalations: [...r.escalations, { at: nowIso(), to: a.to, reason: a.reason, by, role, ...(a.note ? { note: a.note } : {}) }] }));
      if (notifies(req) && !s.messages.some((m) => m.requestId === req.id && m.kind === 'delay')) {
        s = { ...s, messages: [...s.messages, msg(s, req, 'delay')] };
      }
      // One activity entry: the drawer shows problem and job events together, so it is logged once.
      s = mapIssue(s, req.issueId, (i) => ({ ...i, events: [...i.events, ev(role === 'manager' ? `Escalated by manager to ${a.to}` : `Escalated to ${a.to}`, actorFor(s.role, s.zone), [a.reason, a.note].filter(Boolean).join(' — '), 'warning')] }));
      return s;
    }
    case 'FOLLOW_UP': {
      const r0 = state.requests.find((r) => r.id === a.requestId);
      if (!r0) return state;
      const waiting = r0.escalations.findIndex((e) => e.role === 'manager' && !e.followUp);
      const lastAt = r0.escalations.map((e) => e.followUp?.at ?? '').sort().pop();
      // Nothing waiting and followed up within the last 4 hours: a repeat click changes nothing.
      if (waiting < 0 && lastAt && hoursSince(lastAt) < 4) return state;
      let s = tick(state);
      const at = nowIso();
      const by = 'Rahul Menon';
      const fu = { at, by, ...(a.note ? { note: a.note } : {}) };
      const esc = waiting >= 0 ? r0.escalations[waiting] : undefined;
      s = mapReq(s, a.requestId, (r) => ({
        ...r,
        escalations: esc
          ? r.escalations.map((e, k) => (k === waiting ? { ...e, followUp: fu } : e))
          : [...r.escalations, { at, to: a.to, reason: a.reason, by, role: 'desk', ...(a.note ? { note: a.note } : {}), followUp: fu }],
      }));
      if (notifies(r0) && !s.messages.some((m) => m.requestId === r0.id && m.kind === 'delay')) s = { ...s, messages: [...s.messages, msg(s, r0, 'delay')] };
      s = mapIssue(s, r0.issueId, (i) => ({
        ...i,
        events: [...i.events, ev(esc ? `Followed up on ${esc.by ?? 'manager'}’s escalation` : `Followed up on repair · ${a.to} told`, actorFor(s.role, s.zone), [`${r0.id} chased with ${r0.actionType === 'technician' ? r0.team.replace(/\s*\(.*\)$/, '') : r0.assignee}`, a.note].filter(Boolean).join(' — '), 'info')],
      }));
      return s;
    }
    case 'CONFIRM_SCHEDULE': {
      let s = tick(state);
      const req = s.requests.find((r) => r.id === a.requestId)!;
      // A rep adding the task to today's route moves the visit to today; otherwise the requested date stands.
      const date = a.date ?? req.windowDate;
      s = mapReq(s, a.requestId, (r) => ({
        ...r,
        windowDate: date,
        scheduleConfirmed: true,
        stage: 'scheduled',
        events: [...r.events, ev('Visit scheduled', a.by, `${a.date ? 'Added to today’s route' : 'Confirmed'} ${date.slice(8)} ${monthOf(date)}, ${r.windowSlot}.`, 'success')],
      }));
      if (notifies(req)) s = { ...s, messages: [...s.messages, msg(s, req, 'visit')] };
      return s;
    }
    case 'REASSIGN': {
      let s = tick(state);
      const req = s.requests.find((r) => r.id === a.requestId);
      if (!req || req.assignee === a.assignee) return state;
      const by = actorFor(s.role, s.zone);
      // A new person means the old visit time no longer holds: it is requested again, not confirmed.
      s = mapReq(s, a.requestId, (r) => ({ ...r, assignee: a.assignee, scheduleConfirmed: false, stage: 'assigned', events: [...r.events, ev(`Reassigned to ${a.assignee}`, by, `From ${r.assignee}. Reason: ${a.reason}`, 'warning')] }));
      s = mapIssue(s, req.issueId, (i) => ({ ...i, events: [...i.events, ev(`${req.id} reassigned to ${a.assignee}`, by, `Reason: ${a.reason}. Visit time to be confirmed again.`, 'warning')] }));
      return s;
    }
    case 'START_WORK': {
      const s = tick(state, 45);
      return mapReq(s, a.requestId, (r) => ({ ...r, stage: 'in_progress', events: [...r.events, ev(r.actionType === 'technician' ? 'Technician on site' : 'Visit started', r.assignee)] }));
    }
    case 'TECH_DONE': {
      let s = tick(state, 60);
      const req = s.requests.find((r) => r.id === a.requestId)!;
      s = mapReq(s, a.requestId, (r) => ({
        ...r,
        stage: 'awaiting_verification',
        outcome: a.outcome,
        events: [...r.events, ev('Technician reports repair done', r.assignee, `${a.outcome} Not closed until verified.`, 'info')],
      }));
      if (notifies(req)) s = { ...s, messages: [...s.messages, msg(s, req, 'done')] };
      s = mapIssue(s, req.issueId, (i) => ({ ...i, diagnosis: { status: 'confirmed', detail: `Diagnosed by technician: ${a.outcome}`, source: `Technician report · ${req.assignee}`, at: nowIso() } }));
      return s;
    }
    case 'QUEUE_INSPECTION': {
      if (state.pending.some((p) => p.requestId === a.item.requestId && p.state !== 'synced')) return state;
      return { ...state, pending: [...state.pending, a.item] };
    }
    case 'SYNC_STATE':
      return { ...state, pending: state.pending.map((p) => (p.id === a.id ? { ...p, state: a.state, attempts: a.state === 'syncing' ? p.attempts + 1 : p.attempts } : p)) };
    case 'APPLY_INSPECTION': {
      const p = state.pending.find((x) => x.id === a.id);
      if (!p || p.state === 'synced') return state;
      let s = tick(state, 3);
      const syncedAt = nowIso();
      const data: Inspection = { ...p.data, syncedAt };
      const req = s.requests.find((r) => r.id === p.requestId)!;
      s = { ...s, pending: s.pending.map((x) => (x.id === a.id ? { ...x, state: 'synced', data } : x)) };
      s = mapReq(s, req.id, (r) => ({
        ...r,
        stage: 'awaiting_verification',
        inspection: data,
        outcome: inspectionSummary(data),
        events: [
          ...r.events,
          ev('Inspection captured on device', data.by, `Captured ${fmtT(data.at)} — ${inspectionSummary(data)}`),
          ev('Inspection synced', 'Field app', `Reached server ${fmtT(syncedAt)}. Awaiting manager verification.`, 'success'),
        ],
      }));
      s = { ...s, coolers: s.coolers.map((c) => (c.id === req.coolerId ? { ...c, lastVisit: data.at, share: data.share, lastInspection: data } : c)) };
      s = mapIssue(s, req.issueId, (i) => ({
        ...i,
        // Power cut / switched off at the shop is a power issue, not a cooling fault — keep it distinct.
        confirmation: data.cooling === 'not_cold' || data.cooling === 'not_running' ? (POWER_FINDINGS.includes(data.finding) ? 'suspected' : 'confirmed') : i.confirmation,
        category: (data.cooling === 'not_cold' || data.cooling === 'not_running') && i.category === 'condition_unknown' ? (POWER_FINDINGS.includes(data.finding) ? 'power' : 'cooling_fault') : i.category,
        diagnosis: diagnosisFromInspection(data.finding, data.cooling, data.by, data.at) ?? i.diagnosis,
        evidence: [
          ...i.evidence,
          { id: `ins-${a.id}`, kind: 'inspection', label: 'Rep inspection', value: `${inspectionSummary(data)} · Thanda share ${data.share}%`, source: `${data.by} · field app (synced ${fmtT(syncedAt)})`, at: data.at },
        ],
        events: [...i.events, ev('Rep inspection received', data.by, inspectionSummary(data), 'info')],
      }));
      return s;
    }
    case 'RECORD_FINDINGS': {
      const req = state.requests.find((r) => r.id === a.requestId);
      // Once per visit: a second save, a double click or a closed visit records nothing.
      if (!req || req.actionType !== 'inspection' || req.findings || req.stage === 'closed') return state;
      let s = tick(state, 3);
      const at = nowIso();
      const f: VisitFindings = { ...a.findings, requestId: req.id, recordedBy: actorFor(s.role, s.zone), at };
      const label = FINDING_LABEL[f.kind];
      // Working or power cut: the visit stays open as the proof (or until power is back). Otherwise it ends here.
      const keep = f.kind === 'working' || f.kind === 'power';
      const tone = f.kind === 'working' ? 'success' : f.kind === 'fault' ? 'warning' : 'info';
      const proof = [f.fault, f.evidence, f.tempC != null ? `${f.tempC}°C on site` : '', f.photo ? 'photo attached' : ''].filter(Boolean).join(' · ');
      const detail = `${f.detail}${proof ? ` — ${proof}` : ''}`;
      s = mapReq(s, req.id, (r) => ({
        ...r,
        findings: f,
        stage: keep ? 'awaiting_verification' : 'closed',
        outcome: `${label}: ${f.detail}`,
        events: [
          ...r.events,
          ev(`Visit findings: ${label}`, f.recordedBy, `${f.by} · ${detail}`, tone),
          ...(keep ? [] : [ev('Visit closed', f.recordedBy, `Next: ${FINDING_NEXT[f.kind].toLowerCase()} on ${r.issueId}.`, 'info')]),
        ],
      }));
      s = { ...s, coolers: s.coolers.map((c) => (c.id === req.coolerId && c.lastVisit < at ? { ...c, lastVisit: at } : c)) };
      s = mapIssue(s, req.issueId, (i) => {
        const src = `Rep visit · ${f.by}`;
        const next: Issue = {
          ...i,
          findings: f,
          evidence: [...i.evidence, { id: `fnd-${req.id}`, kind: 'inspection', label: `Rep visit: ${label.toLowerCase()}`, value: detail, source: `${f.by} · recorded by ${f.recordedBy}`, at }],
          events: [...i.events, ev(`Visit findings: ${label}`, f.recordedBy, `${f.by} · ${detail}. Next: ${FINDING_NEXT[f.kind].toLowerCase()}.`, tone)],
        };
        if (f.kind === 'fault') return { ...next, category: 'cooling_fault', confirmation: 'confirmed', status: 'under_review', diagnosis: { status: 'confirmed', detail: `${f.fault ?? 'Technical fault'}: ${f.detail}`, source: src, at } };
        if (f.kind === 'unclear') return { ...next, status: 'under_review', diagnosis: { status: 'not_diagnosed', detail: `Cause unclear after the rep visit: ${f.detail}`, source: src, at } };
        if (f.kind === 'power') return { ...next, category: 'power', confirmation: 'suspected', diagnosis: { status: 'suspected', detail: `Power cut at the shop: ${f.detail}`, source: src, at } };
        if (f.kind === 'misuse') return { ...next, status: 'under_review', diagnosis: { status: 'suspected', detail: `Incorrect usage seen on the visit: ${f.detail}`, source: src, at } };
        return next;
      });
      return s;
    }
    case 'POWER_CHECK': {
      const req = state.requests.find((r) => r.id === a.requestId);
      if (!req || req.findings?.kind !== 'power' || req.findings.restored || req.stage === 'closed') return state;
      let s = tick(state);
      const by = actorFor(s.role, s.zone);
      const note = a.note.trim();
      if (!a.restored) {
        const e = () => ev('Power still off', by, note || 'Checked with the shop: no power yet.', 'warning');
        s = mapReq(s, req.id, (r) => ({ ...r, events: [...r.events, e()] }));
        return mapIssue(s, req.issueId, (i) => ({ ...i, events: [...i.events, e()] }));
      }
      const restored = { at: nowIso(), by, detail: note || 'Shop confirms power is back and the cooler is cold.' };
      const e = () => ev('Power restored — cooling confirmed', by, restored.detail, 'success');
      s = mapReq(s, req.id, (r) => ({ ...r, findings: { ...r.findings!, restored }, events: [...r.events, e()] }));
      return mapIssue(s, req.issueId, (i) => ({ ...i, findings: i.findings?.requestId === req.id ? { ...i.findings, restored } : i.findings, events: [...i.events, e()] }));
    }
    case 'SENSOR_CHECK': {
      let s = tick(state);
      const issue = s.issues.find((i) => i.id === a.issueId)!;
      if (a.ok === false) {
        // Still warm after the repair: verification failed. The cooler reading is the proof.
        s = { ...s, coolers: s.coolers.map((c) => (c.id === issue.coolerId ? { ...c, condition: 'too_warm', tempC: 11.4, hoursAbove8: Math.max(1, c.hoursAbove8), lastSignal: nowIso() } : c)) };
        return mapIssue(s, a.issueId, (i) => ({
          ...i,
          verifyFailed: { source: 'Sensor reading', at: nowIso(), detail: '11.4°C — still above 8°C after the repair' },
          evidence: [...i.evidence, { id: `sen-${Date.now()}`, kind: 'sensor', label: 'Verification reading', value: '11.4°C · still above 8°C', source: 'Smart sensor · 15-min interval', at: nowIso() }],
          events: [...i.events, ev('Sensor check failed: still warm', 'Smart sensor', '11.4°C after the repair.', 'critical')],
        }));
      }
      s = { ...s, coolers: s.coolers.map((c) => (c.id === issue.coolerId ? { ...c, condition: 'cooling', tempC: 5.1, hoursAbove8: 0, hoursNoPower: 0, lastSignal: nowIso() } : c)) };
      return mapIssue(s, a.issueId, (i) => ({
        ...i,
        verification: { source: 'Sensor reading', at: nowIso(), detail: '5.1°C — below 8°C for the last 3 readings' },
        evidence: [...i.evidence, { id: `sen-${Date.now()}`, kind: 'sensor', label: 'Verification reading', value: '5.1°C · below 8°C for 45 min', source: 'Smart sensor · 15-min interval', at: nowIso() }],
        events: [...i.events, ev('Sensor confirms cooling', 'Smart sensor', '5.1°C, below 8°C for the last 3 readings.', 'success')],
      }));
    }
    case 'REP_VERIFY': {
      const s = tick(state, 30);
      if (a.ok === false)
        return mapIssue(s, a.issueId, (i) => ({
          ...i,
          verifyFailed: { source: 'Rep inspection', at: nowIso(), detail: `${a.by}: still not cold, 12°C on the probe` },
          evidence: [...i.evidence, { id: `rv-${Date.now()}`, kind: 'inspection', label: 'Rep check after repair', value: 'Not cold · 12°C on the probe', source: `${a.by} · on site`, at: nowIso() }],
          events: [...i.events, ev('Rep check failed: still not cold', a.by, '12°C on the probe.', 'critical')],
        }));
      return mapIssue(s, a.issueId, (i) => ({
        ...i,
        verification: { source: 'Rep inspection', at: nowIso(), detail: `${a.by}: cold to touch, 6°C on the probe` },
        evidence: [...i.evidence, { id: `rv-${Date.now()}`, kind: 'inspection', label: 'Rep check after repair', value: 'Cold · 6°C on the probe', source: `${a.by} · on site`, at: nowIso() }],
        events: [...i.events, ev('Rep confirms cooling after repair', a.by, '6°C on the probe.', 'success')],
      }));
    }
    case 'ARRANGE_DECISION': {
      // The desk acts on the manager's decision: any job still open ends and the decision's own job starts.
      let s = tick(state);
      const by = actorFor(s.role, s.zone);
      if (s.requests.some((x) => x.id === a.request.id)) return state;
      s = { ...s, requests: s.requests.map((r) => (r.issueId === a.issueId && r.stage !== 'closed' ? { ...r, stage: 'closed', events: [...r.events, ev('Ended — replaced by the manager’s decision', by, a.request.reason, 'warning')] } : r)) };
      const created: ServiceRequest = { ...a.request, createdAt: nowIso(), events: [ev('Request created', by, `${a.request.team} · awaiting schedule`, 'info')] };
      s = { ...s, requests: [...s.requests, created] };
      return mapIssue(s, a.issueId, (i) => ({ ...i, status: 'actioned', events: [...i.events, ev(`${labelFor(a.request.actionType)} — ${a.request.id} created`, by, `Owner: ${a.request.assignee} · ${a.request.reason}`, 'info')] }));
    }
    case 'SHOP_CONFIRM': {
      let s = tick(state, 20);
      const req = s.requests.find((r) => r.id === a.requestId)!;
      s = { ...s, messages: [...s.messages, msg(s, req, 'confirm'), { ...msg(s, req, 'reply', true), kind: 'reply' }] };
      return mapIssue(s, req.issueId, (i) => ({
        ...i,
        shopkeeper: { working: a.working, at: nowIso() },
        events: [...i.events, ev(a.working ? 'Shopkeeper confirms working' : 'Shopkeeper says still needs help', 'WhatsApp reply (simulated)', undefined, a.working ? 'success' : 'warning')],
      }));
    }
    case 'CLOSE_ISSUE': {
      const issue0 = state.issues.find((i) => i.id === a.issueId);
      // Close only with fresh proof that it is cold, taken after the work was reported done.
      const proof0 = issue0 ? proofOf(issue0, activeRequestsFor(issue0.id, state.requests)[0]) : null;
      if (!issue0 || !proof0?.ok) return state;
      let s = tick(state);
      const issue = issue0;
      const insp = s.requests.filter((r) => r.issueId === issue.id && r.inspection?.cooling === 'cold').map((r) => r.inspection!).pop();
      s = mapIssue(s, a.issueId, (i) => ({
        ...i,
        verification: i.verification ?? (insp ? { source: 'Rep inspection', at: insp.at, detail: `${insp.by}: ${inspectionSummary(insp)}` } : proof0.source === 'Rep visit' || proof0.source === 'Power check' ? { source: proof0.source, at: proof0.at, detail: proof0.detail } : undefined),
        status: 'closed',
        closedAt: nowIso(),
        followUpVisit: a.followUp,
        events: [
          ...i.events,
          ev('Closed — verified', actorFor(s.role, s.zone), [a.note, a.followUp ? `Follow-up visit ${a.followUp}` : ''].filter(Boolean).join(' · '), 'success'),
          ...(a.tellShop ? [ev('Shop told it is fixed', 'WhatsApp (simulated)', 'Your cooler is fixed. Reply 2 if it is not cold.')] : []),
        ],
      }));
      // Resolution verified: the owner hears it is fixed, if they agreed to updates.
      const told = a.tellShop ? activeRequestsFor(issue.id, s.requests).find(notifies) ?? s.requests.filter((r) => r.issueId === issue.id && notifies(r)).pop() : undefined;
      if (told) s = { ...s, messages: [...s.messages, msg(s, told, 'resolved')] };
      s = { ...s, requests: s.requests.map((r) => (r.issueId === issue.id && r.stage !== 'closed' ? { ...r, stage: 'closed', events: [...r.events, ev('Closed', actorFor(s.role, s.zone), 'Issue verified and closed.', 'success')] } : r)) };
      return s;
    }
    case 'REOPEN_ISSUE': {
      let s = tick(state);
      const issue = s.issues.find((i) => i.id === a.issueId)!;
      s = { ...s, requests: s.requests.map((r) => (r.issueId === issue.id && r.stage !== 'closed' ? { ...r, stage: 'closed', events: [...r.events, ev('Closed without resolution — issue reopened', actorFor(s.role, s.zone), a.reason, 'warning')] } : r)) };
      return mapIssue(s, a.issueId, (i) => ({
        ...i,
        status: 'under_review',
        closedAt: undefined,
        verification: undefined,
        verifyFailed: undefined,
        shopkeeper: undefined,
        findings: undefined,
        reopenCount: i.reopenCount + 1,
        events: [...i.events, ev('Issue reopened', actorFor(s.role, s.zone), a.reason, 'warning')],
      }));
    }
    case 'SET_MOBILE':
      return { ...state, mobile: { ...state.mobile, ...a.patch } };
    case 'WALKTHROUGH':
      return { ...state, walkthrough: a.value };
  }
}

const monthOf = (d: string) => new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(`${d}T12:00:00`));
const fmtT = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const labelFor = (t: ActionType) => ({ technician: 'Technician request', inspection: 'Rep inspection', conversation: 'Talk to shopkeeper', manager_review: 'Manager to decide' })[t];

export function inspectionSummary(d: Inspection) {
  const c = { cold: 'Cooling OK', not_cold: 'Not cooling', not_running: 'Not running', not_checked: 'Cooling not checked' }[d.cooling];
  return `${c}${d.tempC != null ? ` (${d.tempC}°C)` : ''} · ${d.finding}`;
}

// ---------- Context ----------

interface Toast { id: number; text: string; tone?: 'success' | 'info' | 'warning'; action?: { label: string; run: () => void } }

interface Ctx {
  state: AppState;
  dispatch: (a: Action) => void;
  toast: (text: string, tone?: Toast['tone'], action?: Toast['action']) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
}
const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked — demo still works in memory */
    }
  }, [state]);

  const toast = useCallback((text: string, tone?: Toast['tone'], action?: Toast['action']) => {
    const id = ++toastId.current;
    // Only the latest action can be undone: an older Undo would also wipe out what came after it.
    setToasts((t) => [...(action ? t.filter((x) => !x.action) : t), { id, text, tone, action }]);
    // A toast with Undo stays a little longer so there is time to press it.
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6500 : 4200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // Background sync of inspections saved on the device.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (!state.mobile.online) return;
    if (state.pending.some((p) => p.state === 'syncing')) return;
    const next = state.pending.find((p) => p.state === 'saved');
    if (next) dispatch({ type: 'SYNC_STATE', id: next.id, state: 'syncing' });
  }, [state.mobile.online, state.pending]);

  const timers = useRef(new Set<string>());
  useEffect(() => {
    for (const p of state.pending.filter((x) => x.state === 'syncing')) {
      if (timers.current.has(p.id)) continue;
      timers.current.add(p.id);
      window.setTimeout(() => {
        timers.current.delete(p.id);
        const s = stateRef.current;
        if (!s.mobile.online) {
          dispatch({ type: 'SYNC_STATE', id: p.id, state: 'saved' });
          return;
        }
        if (s.mobile.failNextSync) {
          dispatch({ type: 'SET_MOBILE', patch: { failNextSync: false } });
          dispatch({ type: 'SYNC_STATE', id: p.id, state: 'failed' });
          return;
        }
        dispatch({ type: 'APPLY_INSPECTION', id: p.id });
        toast('Inspection synced — awaiting manager verification', 'success');
      }, 1600);
    }
  }, [state.pending, toast]);

  const value = useMemo(() => ({ state, dispatch, toast, toasts, dismissToast }), [state, toast, toasts, dismissToast]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider missing');
  return c;
}

export function resetDemo() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
