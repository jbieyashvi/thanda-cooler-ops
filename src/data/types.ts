export type Zone = 'North' | 'South' | 'East' | 'West';
export type ZoneFilter = Zone | 'All';
export type CoolerType = 'Smart' | 'Basic';

/** Technical condition. Basic coolers are always `no_live_data` — we never infer their state. */
export type Condition = 'cooling' | 'too_warm' | 'switched_off' | 'no_signal' | 'no_live_data';

export type Role = 'manager' | 'desk';

export interface Inspection {
  at: string; // when the rep captured it (device time)
  syncedAt?: string; // when it reached the server
  by: string;
  cooling: 'cold' | 'not_cold' | 'not_running' | 'not_checked';
  tempC?: number | null;
  share: number;
  otherProducts: string[];
  finding: string;
  notes?: string;
  photo?: string | null;
}

export interface Cooler {
  id: string;
  shop: string;
  owner: string;
  area: string;
  city: string;
  zone: Zone;
  type: CoolerType;
  condition: Condition;
  /** Smart only. null when no current reading. */
  tempC: number | null;
  hoursAbove8: number;
  hoursNoPower: number;
  /** Smart only: last time the device reported anything. */
  lastSignal: string | null;
  /** Thanda shelf share estimated at last rep visit (0–100). */
  share: number;
  casesMonthly: number;
  lastVisit: string;
  rep: string;
  route: string;
  contactPref: ContactPref;
  consent: boolean;
  /** Language the owner asked for updates in. English when not recorded. Hindi copy is illustrative. */
  lang?: ShopLang;
  lastInspection?: Inspection;
  simulated: boolean;
}

export type ContactPref = 'whatsapp' | 'sms' | 'call' | 'none';
export type ShopLang = 'en' | 'hi';
/** How a shop complaint reached the desk. WhatsApp intake is a proposed integration; today the desk logs it by hand. */
export type IntakeVia = 'phone' | 'rep' | 'whatsapp';

export type IssueSource = 'Sensor alert' | 'Helpline complaint' | 'Rep report' | 'Manager request' | 'Visit gap';
export type Confirmation = 'confirmed' | 'suspected' | 'unverified';
export type IssueCategory = 'cooling_fault' | 'power' | 'no_signal' | 'condition_unknown' | 'stocking' | 'low_sales';
export type IssueStatus = 'reported' | 'under_review' | 'actioned' | 'closed';

export interface TimelineEvent {
  id: string;
  at: string;
  title: string;
  detail?: string;
  actor: string;
  tone?: 'default' | 'success' | 'warning' | 'critical' | 'info';
}

export interface Evidence {
  id: string;
  kind: 'sensor' | 'complaint' | 'inspection' | 'system';
  label: string;
  value: string;
  source: string;
  at: string;
}

export interface Issue {
  id: string;
  coolerId: string;
  title: string;
  category: IssueCategory;
  confirmation: Confirmation;
  source: IssueSource;
  reportedAt: string;
  reportedBy: string;
  complaint?: string;
  /** How the complaint came in, when a shop reported it. */
  intake?: { via: IntakeVia; at: string; by: string };
  status: IssueStatus;
  evidence: Evidence[];
  events: TimelineEvent[];
  reopenCount: number;
  closedAt?: string;
  verification?: Verification;
  /** A post-repair check that found it still not cold. Cleared when the issue reopens. */
  verifyFailed?: Verification;
  shopkeeper?: { working: boolean; at: string };
  followUpVisit?: string | null;
  diagnosis?: Diagnosis;
  /** What the zonal manager asked for on this problem (newest last). */
  managerAsks?: ManagerAsk[];
  /** The service desk team and agent who own this problem. Set by the desk only. */
  deskOwner?: DeskOwner;
  /** The last rep visit's recorded findings. Cleared when the problem reopens. */
  findings?: VisitFindings;
}

export interface DeskOwner { team: string; agent: string }

/** What a rep visit found, as the desk recorded it. It decides the next step on the same problem. */
export type FindingKind = 'working' | 'fault' | 'unclear' | 'power' | 'misuse';
export interface VisitFindings {
  kind: FindingKind;
  /** The rep visit (inspection request) the findings came from. */
  requestId: string;
  /** Who visited, and who recorded it on the desk. */
  by: string;
  recordedBy: string;
  at: string;
  /** What was seen. For a fault: the fault itself. */
  detail: string;
  /** Technical fault only: the part at fault and the proof behind it. */
  fault?: string;
  evidence?: string;
  tempC?: number | null;
  photo?: boolean;
  /** Power cut only: when the desk confirmed power is back and the cooler cools. */
  restored?: { at: string; by: string; detail: string };
}

export type ManagerAskKind = 'remind' | 'replace' | 'move' | 'keep';
export interface ManagerAsk {
  at: string;
  kind: ManagerAskKind;
  by: string;
  /** Why the manager decided. Required for replace and move. */
  reason?: string;
}

/**
 * Diagnosis is kept apart from the symptom. A sensor reading above 8°C shows a cooling issue
 * but not its cause; a technical fault is only "confirmed" by a rep inspection that saw it
 * or a technician's diagnostic report.
 */
export type DiagnosisStatus = 'not_diagnosed' | 'suspected' | 'confirmed';
export interface Diagnosis {
  status: DiagnosisStatus;
  detail: string;
  source?: string;
  at?: string;
}

export interface Verification {
  source: 'Rep inspection' | 'Sensor reading' | 'Technician report' | 'Rep visit' | 'Power check';
  at: string;
  detail: string;
}

export type ActionType = 'technician' | 'inspection' | 'conversation' | 'manager_review';

export type Stage =
  | 'reported'
  | 'under_review'
  | 'assigned'
  | 'scheduled'
  | 'in_progress'
  | 'awaiting_verification'
  | 'closed';

/**
 * A late job raised to someone senior. A manager escalation waits for the desk to follow up;
 * the follow-up is recorded on the same entry, so the history stays after it.
 */
export interface Escalation {
  at: string;
  to: string;
  reason: string;
  /** Who escalated, by name ("Anita Desai"). */
  by?: string;
  role?: 'manager' | 'desk';
  note?: string;
  followUp?: { at: string; by: string; note?: string };
}

export interface ServiceRequest {
  id: string;
  issueId: string;
  coolerId: string;
  actionType: ActionType;
  team: string;
  assignee: string;
  windowDate: string; // yyyy-mm-dd requested
  windowSlot: string; // e.g. "10:00–13:00"
  scheduleConfirmed: boolean;
  priority: 'High' | 'Medium' | 'Low';
  reason: string;
  notes: string;
  shopkeeperPref: ContactPref;
  stage: Stage;
  createdAt: string;
  createdBy: string;
  escalations: Escalation[];
  outcome?: string;
  inspection?: Inspection;
  /** Set once the desk has recorded what this rep visit found: it is never recorded twice. */
  findings?: VisitFindings;
  events: TimelineEvent[];
}

export interface ShopMessage {
  id: string;
  /** The repair job the message is about. Absent for the complaint receipt, sent before any job exists. */
  requestId?: string;
  /** The problem the message belongs to. Older messages carry only the request. */
  issueId?: string;
  coolerId: string;
  kind: 'received' | 'ack' | 'visit' | 'delay' | 'done' | 'confirm' | 'reply' | 'resolved';
  at: string;
  channel: ContactPref;
  /** Language it was written in, from the owner's recorded preference. */
  lang?: ShopLang;
  fromShop?: boolean;
}

export interface PendingInspection {
  id: string;
  requestId: string;
  data: Inspection;
  state: 'saved' | 'syncing' | 'failed' | 'synced';
  attempts: number;
}

export interface Draft {
  actionType?: ActionType;
  team?: string;
  assignee?: string;
  windowDate?: string;
  windowSlot?: string;
  priority?: 'High' | 'Medium' | 'Low' | '';
  reason?: string;
  notes?: string;
  shopkeeperPref?: ContactPref;
  consent?: boolean;
  /** Idempotency key — the same key is reused on retry, so a retry can never create a second request. */
  requestKey?: string;
}
