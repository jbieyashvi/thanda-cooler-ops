import type { Cooler, Issue, ServiceRequest, ShopMessage, Zone, CoolerType, Condition, ContactPref, PendingInspection, Inspection } from './types';
import { daysAgo, hoursAgo, addHours, DATA_AS_OF } from './time';

/** Simulated network-level aggregate (not derived from records). 40,000 coolers, 30% smart. */
export const NETWORK: Record<Zone, { total: number; smart: number; basic: number }> = {
  North: { total: 10200, smart: 3060, basic: 7140 },
  South: { total: 9800, smart: 2940, basic: 6860 },
  East: { total: 9600, smart: 2880, basic: 6720 },
  West: { total: 10400, smart: 3120, basic: 7280 },
};

export const ZONES: Zone[] = ['North', 'South', 'East', 'West'];

export const AREAS: Record<Zone, { area: string; city: string; rep: string }[]> = {
  North: [
    { area: 'Lajpat Nagar', city: 'Delhi', rep: 'Vikram Singh' },
    { area: 'Karol Bagh', city: 'Delhi', rep: 'Pooja Arora' },
    { area: 'Rohini', city: 'Delhi', rep: 'Amit Yadav' },
    { area: 'Sector 18', city: 'Noida', rep: 'Neha Tyagi' },
  ],
  South: [
    { area: 'Jayanagar', city: 'Bengaluru', rep: 'Kiran Rao' },
    { area: 'Koramangala', city: 'Bengaluru', rep: 'Deepa Nair' },
    { area: 'Indiranagar', city: 'Bengaluru', rep: 'Suresh Gowda' },
    { area: 'T. Nagar', city: 'Chennai', rep: 'Lakshmi Iyer' },
  ],
  East: [
    { area: 'Salt Lake', city: 'Kolkata', rep: 'Sourav Ghosh' },
    { area: 'Park Street', city: 'Kolkata', rep: 'Rina Dutta' },
    { area: 'Howrah', city: 'Howrah', rep: 'Arijit Paul' },
    { area: 'Saheed Nagar', city: 'Bhubaneswar', rep: 'Pritam Sahoo' },
  ],
  West: [
    { area: 'Navrangpura', city: 'Ahmedabad', rep: 'Hetal Shah' },
    { area: 'Maninagar', city: 'Ahmedabad', rep: 'Jignesh Patel' },
    { area: 'Andheri', city: 'Mumbai', rep: 'Rohan Kulkarni' },
    { area: 'Dadar', city: 'Mumbai', rep: 'Sneha Pawar' },
  ],
};

export const MANAGERS: Record<Zone, string> = {
  North: 'Anita Verma',
  South: 'Prakash Menon',
  East: 'Debjani Roy',
  West: 'Kunal Mehta',
};

export const TECH_PARTNER = 'CoolServe Technicians';

/**
 * Service desk agents, one team per zone. A problem's desk owner is a team plus one agent;
 * the national lead can own any zone's problems. Only the service desk changes the owner.
 */
export const DESK_LEAD = 'Rahul Menon';
export const DESK_TEAMS: Record<Zone, { team: string; agents: string[] }> = {
  North: { team: 'Service desk · North', agents: ['Neha Kapoor', 'Arjun Mehta'] },
  South: { team: 'Service desk · South', agents: ['Meera Krishnan', 'Vivek Rao'] },
  East: { team: 'Service desk · East', agents: ['Sourav Das', 'Ananya Bose'] },
  West: { team: 'Service desk · West', agents: ['Priya Desai', 'Kunal Shah'] },
};

function areaInfo(zone: Zone, area: string) {
  return AREAS[zone].find((a) => a.area === area)!;
}

function sample(
  id: string,
  shop: string,
  owner: string,
  zone: Zone,
  area: string,
  type: CoolerType,
  condition: Condition,
  o: Partial<Cooler>,
): Cooler {
  const a = areaInfo(zone, area);
  return {
    id,
    shop,
    owner,
    area,
    city: a.city,
    zone,
    type,
    condition,
    tempC: null,
    hoursAbove8: 0,
    hoursNoPower: 0,
    lastSignal: type === 'Smart' ? hoursAgo(0.25) : null,
    share: 0,
    casesMonthly: 0,
    lastVisit: daysAgo(1),
    rep: a.rep,
    route: `${area} route`,
    contactPref: 'whatsapp',
    consent: true,
    simulated: false,
    ...o,
  };
}

/** The eight records supplied in the assignment brief. Reference date 16 Dec 2026. */
export function sampleCoolers(): Cooler[] {
  return [
    sample('TC-10231', 'Sharma General Store', 'Rakesh Sharma', 'North', 'Lajpat Nagar', 'Smart', 'cooling', {
      tempC: 4, share: 95, casesMonthly: 42, lastVisit: daysAgo(4, 11, 30),
    }),
    sample('TC-10232', 'Gupta Kirana', 'Mahesh Gupta', 'North', 'Lajpat Nagar', 'Smart', 'too_warm', {
      tempC: 14, hoursAbove8: 11, share: 100, casesMonthly: 18, lastVisit: daysAgo(7, 16, 10),
    }),
    sample('TC-20417', 'Sri Lakshmi Stores', 'Lakshmi Narayan', 'South', 'Jayanagar', 'Smart', 'switched_off', {
      tempC: null, hoursNoPower: 9, lastSignal: hoursAgo(9), share: 60, casesMonthly: 25, lastVisit: daysAgo(2, 12, 15), contactPref: 'sms',
    }),
    sample('TC-20418', 'Raju Provisions', 'Raju Shetty', 'South', 'Jayanagar', 'Basic', 'no_live_data', {
      share: 30, casesMonthly: 6, lastVisit: daysAgo(16, 15, 40), contactPref: 'whatsapp',
    }),
    sample('TC-30112', 'Das Bhandar', 'Subrata Das', 'East', 'Salt Lake', 'Smart', 'no_signal', {
      tempC: null, lastSignal: daysAgo(2, 9, 15), share: 85, casesMonthly: 30, lastVisit: daysAgo(15, 10, 20),
    }),
    sample('TC-30113', 'Maa Tara Stores', 'Tapas Mondal', 'East', 'Salt Lake', 'Basic', 'no_live_data', {
      share: 70, casesMonthly: 12, lastVisit: daysAgo(55, 13, 0), contactPref: 'call', consent: false,
    }),
    sample('TC-40556', 'Patel Kirana', 'Bhavesh Patel', 'West', 'Navrangpura', 'Smart', 'too_warm', {
      tempC: 11, hoursAbove8: 6, share: 100, casesMonthly: 35, lastVisit: daysAgo(1, 17, 5),
    }),
    sample('TC-40557', 'Shree Ganesh Stores', 'Ganesh Joshi', 'West', 'Navrangpura', 'Basic', 'no_live_data', {
      share: 45, casesMonthly: 9, lastVisit: daysAgo(5, 11, 45),
    }),
  ];
}

// ---------- Simulated records ----------

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SURNAMES: Record<Zone, string[]> = {
  North: ['Aggarwal', 'Bansal', 'Malhotra', 'Khanna', 'Chopra', 'Arora', 'Kapoor', 'Sethi', 'Bhatia', 'Mehra', 'Jain', 'Goel', 'Saxena', 'Tyagi'],
  South: ['Reddy', 'Naidu', 'Murthy', 'Hegde', 'Pillai', 'Iyengar', 'Shetty', 'Gowda', 'Nair', 'Rao', 'Krishna', 'Balaji', 'Venkatesh', 'Annapoorna'],
  East: ['Banerjee', 'Mukherjee', 'Saha', 'Bose', 'Pal', 'Sen', 'Kundu', 'Mondal', 'Mohanty', 'Behera', 'Dey', 'Chatterjee', 'Sarkar', 'Ghosh'],
  West: ['Shah', 'Desai', 'Mehta', 'Parekh', 'Joshi', 'Kulkarni', 'Patil', 'Deshmukh', 'Thakkar', 'Modi', 'Pandya', 'Trivedi', 'Gandhi', 'Sawant'],
};
const SUFFIX = ['General Store', 'Kirana', 'Provisions', 'Stores', 'Supermart', 'Daily Needs', 'Bhandar', 'Traders', 'Mini Mart', 'Departmental Store'];
const OWNERS = ['Ramesh', 'Suresh', 'Mukesh', 'Anil', 'Sunil', 'Vijay', 'Ajay', 'Prakash', 'Manoj', 'Dinesh', 'Rajesh', 'Santosh'];
const ZONE_DIGIT: Record<Zone, number> = { North: 1, South: 2, East: 3, West: 4 };

/** 52 simulated records per zone, so each zone has 60 coolers in the prototype dataset (18 smart / 42 basic = 30% / 70%). */
export function simulatedCoolers(): Cooler[] {
  const out: Cooler[] = [];
  const samples = sampleCoolers();
  for (const zone of ZONES) {
    const rand = mulberry32(ZONE_DIGIT[zone] * 7919);
    const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
    const sampleSmart = samples.filter((s) => s.zone === zone && s.type === 'Smart').length;
    const sampleBasic = samples.filter((s) => s.zone === zone && s.type === 'Basic').length;
    const smartN = 18 - sampleSmart;
    const basicN = 42 - sampleBasic;
    const n = smartN + basicN;
    const usedNames = new Set<string>();
    for (let i = 0; i < n; i++) {
      const type: CoolerType = i < smartN ? 'Smart' : 'Basic';
      const ai = i % 4;
      const a = AREAS[zone][ai];
      let shop = '';
      do shop = `${pick(SURNAMES[zone])} ${pick(SUFFIX)}`;
      while (usedNames.has(shop));
      usedNames.add(shop);
      const id = `TC-${ZONE_DIGIT[zone]}${String(1100 + i * 23).padStart(4, '0')}`;
      let condition: Condition = type === 'Basic' ? 'no_live_data' : 'cooling';
      let tempC: number | null = type === 'Smart' ? Math.round((3 + rand() * 3.5) * 10) / 10 : null;
      let hoursAbove8 = 0;
      let hoursNoPower = 0;
      let lastSignal: string | null = type === 'Smart' ? hoursAgo(0.25) : null;
      if (type === 'Smart') {
        if (i === 2) { condition = 'too_warm'; tempC = 9 + Math.round(rand() * 4); hoursAbove8 = 3 + Math.floor(rand() * 20); }
        if (i === 7) { condition = 'switched_off'; tempC = null; hoursNoPower = 2 + Math.floor(rand() * 10); lastSignal = hoursAgo(hoursNoPower); }
        if (i === 11) { condition = 'no_signal'; tempC = null; lastSignal = hoursAgo(20 + Math.floor(rand() * 70)); }
      }
      const visitDays = type === 'Basic'
        ? (i % 7 === 0 ? 31 + Math.floor(rand() * 40) : 1 + Math.floor(rand() * 26))
        : 1 + Math.floor(rand() * 20);
      const share = Math.min(100, Math.round((25 + rand() * 75) / 5) * 5);
      const prefs: ContactPref[] = ['whatsapp', 'whatsapp', 'whatsapp', 'sms', 'call'];
      out.push({
        id,
        shop,
        owner: `${pick(OWNERS)} ${shop.split(' ')[0]}`,
        area: a.area,
        city: a.city,
        zone,
        type,
        condition,
        tempC,
        hoursAbove8,
        hoursNoPower,
        lastSignal,
        share,
        casesMonthly: Math.max(3, Math.round(share / 3 + rand() * 12)),
        lastVisit: daysAgo(visitDays, 9 + Math.floor(rand() * 9), Math.floor(rand() * 4) * 15),
        rep: a.rep,
        route: `${a.area} route`,
        contactPref: pick(prefs),
        consent: rand() > 0.15,
        simulated: true,
      });
    }
  }
  return out;
}

// ---------- Seed issues, requests and messages ----------

let ev = 0;
const e = (at: string, title: string, actor: string, detail?: string, tone?: Issue['events'][number]['tone']) => ({
  id: `ev-seed-${++ev}`,
  at,
  title,
  actor,
  detail,
  tone,
});

export function seedState(coolers: Cooler[]) {
  ev = 0;
  const issues: Issue[] = [];
  const requests: ServiceRequest[] = [];
  const messages: ShopMessage[] = [];
  const pending: PendingInspection[] = [];
  const byId = (id: string) => coolers.find((c) => c.id === id)!;
  let mi = 0;
  /** A simulated shop update, in the owner's language and channel. Only for owners who agreed to updates. */
  const note = (c: Cooler, kind: ShopMessage['kind'], at: string, ref: { issueId: string; requestId?: string }, fromShop = false) => {
    if (!c.consent || (c.contactPref !== 'whatsapp' && c.contactPref !== 'sms')) return;
    messages.push({ id: `m-seed-${++mi}`, ...ref, coolerId: c.id, kind, at, channel: c.contactPref, lang: c.lang ?? 'en', ...(fromShop ? { fromShop } : {}) });
  };

  // --- Gupta Kirana: existing technician repair, unscheduled, now overdue vs 48h ---
  const guptaReported = daysAgo(2, 9, 5);
  issues.push({
    id: 'ISS-10232',
    coolerId: 'TC-10232',
    title: 'Cooler not cooling properly',
    category: 'cooling_fault',
    confirmation: 'confirmed',
    source: 'Helpline complaint',
    reportedAt: guptaReported,
    reportedBy: 'Mahesh Gupta (shop owner) via helpline',
    complaint: 'Drinks are not cold and the compressor is making a loud noise.',
    intake: { via: 'phone', at: guptaReported, by: 'Service Desk · Neha Kapoor' },
    deskOwner: { team: DESK_TEAMS.North.team, agent: 'Neha Kapoor' },
    status: 'actioned',
    reopenCount: 0,
    diagnosis: { status: 'suspected', detail: 'Owner reports compressor noise. Not inspected — a technician needs to diagnose the cause.', source: 'Helpline complaint · shop owner', at: guptaReported },
    evidence: [
      { id: 'ev1', kind: 'complaint', label: 'Helpline complaint', value: '“Drinks are not cold, compressor making noise.”', source: 'Helpline · call logged by Service Desk', at: guptaReported },
      { id: 'ev2', kind: 'sensor', label: 'Sensor alert', value: 'Above 8°C for more than 2 hours — marked Too warm', source: 'Smart sensor · automatic', at: hoursAgo(9) },
      { id: 'ev3', kind: 'sensor', label: 'Current reading', value: '14°C · 11h above 8°C', source: 'Smart sensor · 15-min interval', at: hoursAgo(0.25) },
      { id: 'ev4', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 100%', source: 'Vikram Singh · field app', at: daysAgo(7, 16, 10) },
    ],
    events: [
      e(guptaReported, 'Complaint logged', 'Service Desk · Neha Kapoor', 'Helpline call: drinks not cold and compressor noise.'),
      e(addHours(guptaReported, 0.1), 'Shopkeeper notified', 'WhatsApp (simulated)', 'Complaint received · ISS-10232 · Hindi.'),
      e(addHours(guptaReported, 0.6), 'Under review', 'Service Desk · Rahul Menon', 'Sensor showed readings above 8°C — cooling issue detected. Cause not diagnosed; technician to inspect.'),
      e(addHours(guptaReported, 1.1), 'Technician request TH-10232 created', 'Service Desk · Rahul Menon', `Assigned to ${TECH_PARTNER}. Requested window 15 Dec, 10:00–13:00.`, 'info'),
      e(hoursAgo(9), 'Sensor alert: Too warm', 'Smart sensor', 'Temperature above 8°C for more than 2 hours.', 'critical'),
    ],
  });
  requests.push({
    id: 'TH-10232',
    issueId: 'ISS-10232',
    coolerId: 'TC-10232',
    actionType: 'technician',
    team: `${TECH_PARTNER} (external partner)`,
    assignee: 'CoolServe · Delhi South dispatch',
    windowDate: '2026-12-15',
    windowSlot: '10:00–13:00',
    scheduleConfirmed: false,
    priority: 'High',
    reason: 'Cooling issue detected: helpline complaint plus sensor readings above 8°C. Cause not yet diagnosed.',
    notes: 'Owner reports compressor noise (unverified). Smart cooler — sensor will confirm recovery.',
    shopkeeperPref: 'whatsapp',
    stage: 'assigned',
    createdAt: addHours(guptaReported, 1.1),
    createdBy: 'Rahul Menon',
    escalations: [],
    events: [
      e(addHours(guptaReported, 1.1), 'Request created', 'Service Desk · Rahul Menon', `Sent to ${TECH_PARTNER}.`, 'info'),
      e(addHours(guptaReported, 1.2), 'Shopkeeper notified', 'WhatsApp (simulated)', 'Repair request opened · Hindi.'),
      e(addHours(guptaReported, 26), 'Partner has not confirmed a slot', 'System', 'Requested window 15 Dec, 10:00–13:00 passed without confirmation.', 'warning'),
      e(addHours(guptaReported, 26.2), 'Shopkeeper told of delay', 'WhatsApp (simulated)', 'Visit not confirmed yet · Hindi.'),
    ],
  });
  byId('TC-10232').lang = 'hi';
  note(byId('TC-10232'), 'received', addHours(guptaReported, 0.1), { issueId: 'ISS-10232' });
  note(byId('TC-10232'), 'ack', addHours(guptaReported, 1.2), { issueId: 'ISS-10232', requestId: 'TH-10232' });
  note(byId('TC-10232'), 'delay', addHours(guptaReported, 26.2), { issueId: 'ISS-10232', requestId: 'TH-10232' });

  // --- Raju Provisions: basic cooler, complaint unverified for 5 days, no work yet ---
  const rajuReported = daysAgo(5, 11, 20);
  issues.push({
    id: 'ISS-20418',
    coolerId: 'TC-20418',
    title: 'Complaint: cooler may not be cooling',
    category: 'condition_unknown',
    confirmation: 'unverified',
    source: 'Helpline complaint',
    reportedAt: rajuReported,
    reportedBy: 'Raju Shetty (shop owner) via helpline',
    complaint: 'Cooler is not cooling well since last week.',
    intake: { via: 'phone', at: rajuReported, by: 'Service Desk · Meera Krishnan' },
    status: 'under_review',
    reopenCount: 0,
    evidence: [
      { id: 'ev1', kind: 'complaint', label: 'Helpline complaint', value: '“Cooler is not cooling well since last week.”', source: 'Helpline · call logged by Service Desk', at: rajuReported },
      { id: 'ev2', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 30%', source: 'Kiran Rao · field app', at: daysAgo(16, 15, 40) },
      { id: 'ev3', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: rajuReported },
    ],
    events: [
      e(rajuReported, 'Complaint logged', 'Service Desk · Meera Krishnan', 'Helpline call: not cooling well since last week.'),
      e(addHours(rajuReported, 0.1), 'Shopkeeper notified', 'WhatsApp (simulated)', 'Complaint received · ISS-20418.'),
      e(addHours(rajuReported, 2), 'Under review', 'Service Desk queue', 'Basic cooler — condition cannot be checked remotely.'),
    ],
  });

  note(byId('TC-20418'), 'received', addHours(rajuReported, 0.1), { issueId: 'ISS-20418' });

  // --- Sri Lakshmi Stores: power lost 9h — could be power cut or switched off ---
  issues.push({
    id: 'ISS-20417',
    coolerId: 'TC-20417',
    title: 'No power for 9 hours',
    category: 'power',
    confirmation: 'suspected',
    source: 'Sensor alert',
    reportedAt: hoursAgo(7),
    reportedBy: 'Smart sensor',
    status: 'reported',
    reopenCount: 0,
    evidence: [
      { id: 'ev1', kind: 'sensor', label: 'Power status', value: 'No power since 05:00 (9h). Cause unknown — power cut or switched off.', source: 'Smart sensor · battery-backed heartbeat', at: hoursAgo(9) },
      { id: 'ev2', kind: 'sensor', label: 'Last temperature', value: '5.2°C before power loss', source: 'Smart sensor', at: hoursAgo(9) },
      { id: 'ev3', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 60%', source: 'Kiran Rao · field app', at: daysAgo(2, 12, 15) },
    ],
    events: [e(hoursAgo(7), 'Sensor alert: No power', 'Smart sensor', 'No power for 2 hours. Cause not known.', 'warning')],
  });

  // --- Patel Kirana: too warm 6h, no action yet ---
  issues.push({
    id: 'ISS-40556',
    coolerId: 'TC-40556',
    title: 'Too warm for 6 hours',
    category: 'cooling_fault',
    confirmation: 'confirmed',
    source: 'Sensor alert',
    reportedAt: hoursAgo(4),
    reportedBy: 'Smart sensor',
    status: 'reported',
    reopenCount: 0,
    evidence: [
      { id: 'ev1', kind: 'sensor', label: 'Current reading', value: '11°C · 6h above 8°C', source: 'Smart sensor · 15-min interval', at: hoursAgo(0.25) },
      { id: 'ev2', kind: 'sensor', label: 'Power status', value: 'Powered on', source: 'Smart sensor', at: hoursAgo(0.25) },
      { id: 'ev3', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 100%', source: 'Hetal Shah · field app', at: daysAgo(1, 17, 5) },
    ],
    events: [e(hoursAgo(4), 'Sensor alert: Too warm', 'Smart sensor', 'Above 8°C for more than 2 hours while powered on.', 'critical')],
  });

  // --- Shree Ganesh Stores: door seal, technician scheduled ---
  const sgReported = daysAgo(1, 12, 10);
  issues.push({
    id: 'ISS-40557',
    coolerId: 'TC-40557',
    title: 'Door seal torn — door does not close',
    category: 'cooling_fault',
    confirmation: 'confirmed',
    source: 'Helpline complaint',
    reportedAt: sgReported,
    reportedBy: 'Ganesh Joshi (shop owner) via helpline',
    complaint: 'Door does not close fully, rubber seal is torn.',
    intake: { via: 'phone', at: sgReported, by: 'Service Desk · Priya Desai' },
    deskOwner: { team: DESK_TEAMS.West.team, agent: 'Priya Desai' },
    status: 'actioned',
    reopenCount: 0,
    evidence: [
      { id: 'ev1', kind: 'complaint', label: 'Helpline complaint', value: '“Door does not close fully, rubber seal is torn.”', source: 'Helpline', at: sgReported },
      { id: 'ev2', kind: 'complaint', label: 'Photo from shopkeeper', value: 'Torn gasket visible on lower edge of door', source: 'WhatsApp reply', at: addHours(sgReported, 0.5) },
    ],
    diagnosis: { status: 'suspected', detail: 'Shopkeeper photo shows a torn door gasket. Not yet inspected on site — technician to confirm.', source: 'Photo from shopkeeper · WhatsApp', at: addHours(sgReported, 0.5) },
    events: [
      e(sgReported, 'Issue reported', 'Helpline'),
      e(addHours(sgReported, 0.5), 'Photo received — door seal damage likely', 'Service Desk · Rahul Menon'),
      e(addHours(sgReported, 0.8), 'Technician request TH-40557 created', 'Service Desk · Rahul Menon', undefined, 'info'),
      e(addHours(sgReported, 5), 'Visit scheduled', TECH_PARTNER, 'Confirmed 17 Dec, 10:00–13:00.', 'success'),
    ],
  });
  requests.push({
    id: 'TH-40557',
    issueId: 'ISS-40557',
    coolerId: 'TC-40557',
    actionType: 'technician',
    team: `${TECH_PARTNER} (external partner)`,
    assignee: 'CoolServe · Ahmedabad dispatch',
    windowDate: '2026-12-17',
    windowSlot: '10:00–13:00',
    scheduleConfirmed: true,
    priority: 'Medium',
    reason: 'Shopkeeper photo shows a torn door gasket. Technician to confirm and replace.',
    notes: 'Carry replacement gasket (model TB-350).',
    shopkeeperPref: 'whatsapp',
    stage: 'scheduled',
    createdAt: addHours(sgReported, 0.8),
    createdBy: 'Rahul Menon',
    escalations: [],
    events: [
      e(addHours(sgReported, 0.8), 'Request created', 'Service Desk · Rahul Menon', undefined, 'info'),
      e(addHours(sgReported, 5), 'Visit scheduled', TECH_PARTNER, 'Confirmed 17 Dec, 10:00–13:00.', 'success'),
    ],
  });
  note(byId('TC-40557'), 'received', addHours(sgReported, 0.1), { issueId: 'ISS-40557' });
  note(byId('TC-40557'), 'visit', addHours(sgReported, 5), { issueId: 'ISS-40557', requestId: 'TH-40557' });

  // --- Maa Tara Stores: basic cooler, not visited for 55 days → rep inspection on tomorrow's route ---
  const mt = coolers.find((c) => c.id === 'TC-30113')!;
  const mtReported = daysAgo(1, 9, 30);
  issues.push({
    ...mkIssue('TC-30113', 'Not visited for 55 days — condition unknown', 'condition_unknown', 'unverified', 'Visit gap', mtReported, 'actioned', [
      { id: 'ev1', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: mtReported },
      { id: 'ev2', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 70%', source: `${mt.rep} · field app`, at: daysAgo(55, 13, 0) },
    ]),
    id: 'ISS-30113',
    reportedBy: 'Visit-gap rule (basic cooler, 30+ days)',
  });
  requests.push({
    id: 'TH-30113',
    issueId: 'ISS-30113',
    coolerId: 'TC-30113',
    actionType: 'inspection',
    team: `Field sales · ${mt.area}`,
    assignee: mt.rep,
    windowDate: '2026-12-17',
    windowSlot: '10:00–13:00',
    scheduleConfirmed: true,
    priority: 'Medium',
    reason: 'Basic cooler not visited for 55 days. Check it is cooling and what is inside.',
    notes: 'Owner prefers a phone call; no WhatsApp consent on file.',
    shopkeeperPref: 'call',
    stage: 'scheduled',
    createdAt: addHours(mtReported, 0.5),
    createdBy: 'Rahul Menon',
    escalations: [],
    events: [
      e(addHours(mtReported, 0.5), 'Request created', 'Service Desk · Rahul Menon', undefined, 'info'),
      e(addHours(mtReported, 1), 'Added to route', mt.rep, 'On the 17 Dec Salt Lake beat.', 'success'),
    ],
  });

  // --- Simulated issues for density (clearly simulated records) ---
  const sim = coolers.filter((c) => c.simulated);
  for (const zone of ZONES) {
    const z = sim.filter((c) => c.zone === zone);
    const warm = z.find((c) => c.condition === 'too_warm')!;
    const off = z.find((c) => c.condition === 'switched_off')!;
    const basics = z.filter((c) => c.type === 'Basic');
    const zi = ZONES.indexOf(zone);

    // too-warm smart cooler with a technician request at different stages
    const wReported = hoursAgo(warm.hoursAbove8 - 2 > 0 ? warm.hoursAbove8 - 2 : 1);
    const stage = (['in_progress', 'assigned', 'assigned', 'scheduled'] as const)[zi];
    const reportedAt = zi === 2 ? hoursAgo(61) : wReported; // East: overdue example
    const iss = mkIssue(warm.id, 'Too warm', 'cooling_fault', 'confirmed', 'Sensor alert', reportedAt, 'actioned', [
      { id: 'x1', kind: 'sensor', label: 'Current reading', value: `${warm.tempC}°C · ${warm.hoursAbove8}h above 8°C`, source: 'Smart sensor · 15-min interval', at: hoursAgo(0.25) },
    ]);
    issues.push(iss);
    const reqCreated = addHours(reportedAt, 0.7);
    requests.push({
      id: `TH-${warm.id.slice(3)}`,
      issueId: iss.id,
      coolerId: warm.id,
      actionType: 'technician',
      team: `${TECH_PARTNER} (external partner)`,
      assignee: `CoolServe · ${warm.city} dispatch`,
      windowDate: '2026-12-17',
      windowSlot: '14:00–17:00',
      scheduleConfirmed: stage !== 'assigned',
      priority: 'High',
      reason: 'Cooling issue detected: sensor above 8°C for more than 2 hours. Cause not yet diagnosed.',
      notes: '',
      shopkeeperPref: warm.contactPref,
      stage,
      createdAt: reqCreated,
      createdBy: DESK_TEAMS[zone].agents[1],
      escalations: [],
      events: [
        e(reqCreated, 'Request created', `Service Desk · ${DESK_TEAMS[zone].agents[1]}`, undefined, 'info'),
        ...(stage !== 'assigned' ? [e(addHours(reqCreated, 3), 'Visit scheduled', TECH_PARTNER, 'Confirmed 17 Dec, 14:00–17:00.', 'success')] : []),
        ...(stage === 'in_progress' ? [e(hoursAgo(0.5), 'Technician on site', TECH_PARTNER)] : []),
      ],
    });
    iss.events.push(e(reqCreated, `Technician request TH-${warm.id.slice(3)} created`, `Service Desk · ${DESK_TEAMS[zone].agents[1]}`, `Assigned to ${TECH_PARTNER}.`, 'info'));
    note(warm, 'ack', addHours(reqCreated, 0.1), { issueId: iss.id, requestId: `TH-${warm.id.slice(3)}` });
    if (stage !== 'assigned') note(warm, 'visit', addHours(reqCreated, 3), { issueId: iss.id, requestId: `TH-${warm.id.slice(3)}` });

    // switched-off smart cooler — suspected, cause unknown
    issues.push(
      mkIssue(off.id, `No power for ${off.hoursNoPower} hours`, 'power', 'suspected', 'Sensor alert', hoursAgo(Math.max(0.5, off.hoursNoPower - 2)), 'reported', [
        { id: 'x1', kind: 'sensor', label: 'Power status', value: `No power for ${off.hoursNoPower}h. Cause unknown — power cut or switched off.`, source: 'Smart sensor', at: hoursAgo(off.hoursNoPower) },
      ]),
    );

    // basic cooler with an unverified helpline complaint
    const b1 = basics[3];
    const b1At = daysAgo(2 + zi, 10, 30);
    const via = (['phone', 'rep', 'whatsapp', 'phone'] as const)[zi];
    const b1Iss = mkIssue(b1.id, 'Complaint: cooler not cold', 'condition_unknown', 'unverified', 'Helpline complaint', b1At, 'under_review', [
      { id: 'x1', kind: 'complaint', label: 'Shop complaint', value: '“Cooler is not cold enough.”', source: `${via === 'phone' ? 'Helpline call' : via === 'rep' ? `Rep passed it on (${b1.rep})` : 'WhatsApp message'} · logged by Service Desk`, at: b1At },
      { id: 'x2', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: b1At },
    ], 'Cooler is not cold enough.');
    const agent = DESK_TEAMS[zone].agents[0];
    b1Iss.intake = { via, at: b1At, by: `Service Desk · ${agent}` };
    b1Iss.reportedBy = `${b1.owner} (shop owner) · ${via === 'phone' ? 'helpline call' : via === 'rep' ? 'rep passed it on' : 'whatsapp message'}`;
    b1Iss.events = [e(b1At, 'Complaint logged', `Service Desk · ${agent}`, '“Cooler is not cold enough.”'), e(addHours(b1At, 1.5), 'Under review', `Service Desk · ${agent}`, 'Basic cooler — condition cannot be checked remotely.')];
    issues.push(b1Iss);
    note(b1, 'received', addHours(b1At, 0.1), { issueId: b1Iss.id });

    // stocking concern confirmed by rep (cooler cold, but stocked with milk / competitor drinks)
    if (zone === 'North' || zone === 'South') {
      const b2 = basics[6];
      b2.share = 15;
      issues.push(
        mkIssue(b2.id, 'Cooler stocked with milk and competitor drinks', 'stocking', 'confirmed', 'Rep report', daysAgo(3, 12, 0), 'reported', [
          { id: 'x1', kind: 'inspection', label: 'Rep inspection', value: 'Cooling OK · Thanda share 15% · milk and competitor drinks on 4 of 5 shelves', source: `${b2.rep} · field app`, at: daysAgo(3, 12, 0) },
        ]),
      );
    }

    // South: suspected misuse from a photo. Only "suspected" until a rep checks on site.
    if (zone === 'South') {
      const b4 = basics[12] ?? basics[basics.length - 1];
      const at = daysAgo(1, 11, 0);
      const mi = mkIssue(b4.id, 'Cooler may be overloaded', 'cooling_fault', 'suspected', 'Helpline complaint', at, 'reported', [
        { id: 'x1', kind: 'complaint', label: 'Photo from shopkeeper', value: 'Cooler packed to the top; boxes block the back vents', source: 'WhatsApp photo · shop owner', at },
        { id: 'x2', kind: 'system', label: 'Live monitoring', value: 'No sensor. Not checked on site yet.', source: 'Asset register', at },
      ], 'Drinks are not cold enough.');
      mi.diagnosis = { status: 'suspected', detail: 'Photo suggests the cooler is overloaded and vents are blocked. Not confirmed — a rep must check on site.', source: 'Photo from shopkeeper · WhatsApp', at };
      issues.push(mi);
    }

    // repeated low sales — relocation consideration
    if (zone === 'West' || zone === 'East' || zone === 'North') {
      const b3 = basics[9];
      b3.share = 20;
      b3.casesMonthly = 3;
      const lowIss = mkIssue(b3.id, 'Repeated low sales — relocation review', 'low_sales', 'confirmed', 'Rep report', daysAgo(6, 15, 0), 'reported', [
        { id: 'x1', kind: 'inspection', label: 'Rep inspection', value: 'Cooling OK · Thanda share 20% · 3 cases/month for 3 months', source: `${b3.rep} · field app`, at: daysAgo(6, 15, 0) },
      ]);
      lowIss.reopenCount = 1;
      issues.push(lowIss);
    }

    // North: a repair awaiting verification (for verify and close, and W4's failed-check path)
    if (zone === 'North') {
      const c = z.find((x) => x.type === 'Smart' && x.condition === 'cooling' && x.area === 'Karol Bagh')!;
      const rep = daysAgo(3, 9, 0);
      const vi = mkIssue(c.id, 'Too warm — not cooling', 'cooling_fault', 'confirmed', 'Sensor alert', rep, 'actioned', [
        { id: 'x1', kind: 'sensor', label: 'Sensor alert', value: '13°C · above 8°C for 4h', source: 'Smart sensor', at: rep },
      ]);
      vi.diagnosis = { status: 'confirmed', detail: 'Compressor relay failed — found and replaced on site.', source: 'Technician report · CoolServe', at: daysAgo(1, 15, 40) };
      issues.push(vi);
      const rid = `TH-${c.id.slice(3)}`;
      requests.push({
        id: rid,
        issueId: vi.id,
        coolerId: c.id,
        actionType: 'technician',
        team: `${TECH_PARTNER} (external partner)`,
        assignee: 'CoolServe · Delhi Central dispatch',
        windowDate: '2026-12-15',
        windowSlot: '14:00–17:00',
        scheduleConfirmed: true,
        priority: 'High',
        reason: 'Cooling issue detected: sensor above 8°C for more than 2 hours. Cause not yet diagnosed.',
        notes: '',
        shopkeeperPref: 'whatsapp',
        stage: 'awaiting_verification',
        createdAt: addHours(rep, 1),
        createdBy: 'Rahul Menon',
        escalations: [],
        outcome: 'Technician replaced compressor relay. Reports cooler working at 15:40, 15 Dec.',
        events: [
          e(addHours(rep, 1), 'Request created', 'Service Desk · Rahul Menon', undefined, 'info'),
          e(daysAgo(2, 10, 0), 'Visit scheduled', TECH_PARTNER, 'Confirmed 15 Dec, 14:00–17:00.', 'success'),
          e(daysAgo(1, 14, 20), 'Technician on site', TECH_PARTNER),
          e(daysAgo(1, 15, 40), 'Technician reports repair done', TECH_PARTNER, 'Compressor relay replaced. Awaiting independent verification.', 'info'),
        ],
      });
      c.contactPref = 'whatsapp'; c.consent = true;
      note(c, 'ack', addHours(rep, 1.1), { issueId: vi.id, requestId: rid });
      note(c, 'visit', daysAgo(2, 10, 0), { issueId: vi.id, requestId: rid });
      note(c, 'done', daysAgo(1, 15, 45), { issueId: vi.id, requestId: rid });
    }
  }

  // --- Field work in every state: rep visits booked, under way, saved on a phone, failed to send and sent. ---
  // Same IDs everywhere: ISS-/TH- carry the cooler number, so a card, a drawer and the phone app all say the same job.
  const issOf = (c: Cooler) => issues.find((i) => i.coolerId === c.id && i.status !== 'closed');
  const zoneSim = (zone: Zone) => coolers.filter((c) => c.simulated && c.zone === zone);
  const visitJob = (c: Cooler, iss: Issue, o: {
    type?: 'inspection' | 'conversation'; stage: ServiceRequest['stage']; createdAt: string; confirmed: boolean; date: string; slot: string; reason: string; agent: string;
    events?: ServiceRequest['events']; inspection?: Inspection;
  }) => {
    const rid = `TH-${c.id.slice(3)}`;
    const type = o.type ?? 'inspection';
    const label = type === 'conversation' ? 'Shopkeeper visit' : 'Rep inspection';
    requests.push({
      id: rid, issueId: iss.id, coolerId: c.id, actionType: type, team: `Field sales · ${c.area}`, assignee: c.rep,
      windowDate: o.date, windowSlot: o.slot, scheduleConfirmed: o.confirmed, priority: c.type === 'Smart' ? 'High' : 'Medium', reason: o.reason, notes: '',
      shopkeeperPref: c.consent ? c.contactPref : 'none', stage: o.stage, createdAt: o.createdAt, createdBy: o.agent, escalations: [],
      ...(o.inspection ? { inspection: o.inspection, outcome: `${o.inspection.cooling === 'cold' ? 'Cooling OK' : 'Not cooling'}${o.inspection.tempC != null ? ` (${o.inspection.tempC}°C)` : ''} · ${o.inspection.finding}` } : {}),
      events: [
        e(o.createdAt, 'Request created', `Service Desk · ${o.agent}`, `${label} assigned to ${c.rep}.`, 'info'),
        ...(o.confirmed ? [e(addHours(o.createdAt, 1), 'Added to route', c.rep, `${o.date.slice(8)} Dec, ${o.slot}.`, 'success')] : []),
        ...(o.events ?? []),
      ],
    });
    iss.status = 'actioned';
    iss.deskOwner = { team: DESK_TEAMS[c.zone].team, agent: o.agent };
    iss.events.push(e(o.createdAt, `${label} ${rid} created`, `Service Desk · ${o.agent}`, `Assigned to ${c.rep}.`, 'info'));
    if (o.confirmed) note(c, 'visit', addHours(o.createdAt, 1), { issueId: iss.id, requestId: rid });
    return rid;
  };
  const daysTo = (iso: string) => Math.floor((Date.parse(DATA_AS_OF) - Date.parse(iso)) / 86_400_000);
  /** Power off longer than the loop gave it, so a job raised yesterday still fits the reading. */
  const offFor = (c: Cooler, iss: Issue, h: number) => {
    c.hoursNoPower = h; c.lastSignal = hoursAgo(h);
    iss.reportedAt = hoursAgo(h - 2); iss.title = `No power for ${h} hours`; iss.events[0].at = iss.reportedAt;
    iss.evidence[0] = { ...iss.evidence[0], value: `No power for ${h}h. Cause unknown — power cut or switched off.`, at: c.lastSignal };
  };
  const insp = (c: Cooler, at: string, cooling: Inspection['cooling'], tempC: number | null, share: number, finding: string, notes = ''): Inspection =>
    ({ at, by: c.rep, cooling, tempC, share, otherProducts: share < 50 ? ['Competitor soft drinks'] : [], finding, notes, photo: 'photo-simulated.jpg' });

  {
    // North: switched off. The rep checked it yesterday but the phone could not send the report: sync failed twice.
    const n = zoneSim('North');
    const off = n.find((c) => c.condition === 'switched_off')!;
    const iss = issOf(off)!;
    offFor(off, iss, 31);
    const created = daysAgo(1, 9, 15);
    const rid = visitJob(off, iss, { stage: 'in_progress', createdAt: created, confirmed: true, date: '2026-12-15', slot: '14:00–17:00', reason: 'No power reading. Check whether it is a power cut or switched off at the shop.', agent: DESK_TEAMS.North.agents[0],
      events: [e(daysAgo(1, 15, 5), 'Rep at the shop', off.rep, 'Checked in on the field app.')] });
    pending.push({ id: 'INSP-SEED-N1', requestId: rid, state: 'failed', attempts: 2, data: insp(off, daysAgo(1, 15, 20), 'not_running', null, 55, 'Cooler switched off by shop', 'Owner switches it off at night to save power. Switched back on while I was there.') });

    // North: stocking. Desk asked the rep to talk to the shopkeeper about the milk on the shelves.
    const stock = issues.find((i) => i.category === 'stocking' && coolers.find((c) => c.id === i.coolerId)?.zone === 'North')!;
    const sc = byId(stock.coolerId);
    visitJob(sc, stock, { type: 'conversation', stage: 'scheduled', createdAt: daysAgo(2, 11, 0), confirmed: true, date: '2026-12-17', slot: '10:00–13:00', reason: 'Milk and competitor drinks on 4 of 5 shelves. Agree Thanda planogram with the owner.', agent: DESK_TEAMS.North.agents[1] });

    // South: switched off, inspection asked for but the rep has not given a time. Manager asked the desk to chase it.
    const s = zoneSim('South');
    const sOff = s.find((c) => c.condition === 'switched_off')!;
    const sIss = issOf(sOff)!;
    offFor(sOff, sIss, 22);
    visitJob(sOff, sIss, { stage: 'assigned', createdAt: addHours(sIss.reportedAt, 1), confirmed: false, date: '2026-12-16', slot: '10:00–13:00', reason: 'No power for more than a day. Power cut or switched off?', agent: DESK_TEAMS.South.agents[0] });

    // South: the overloaded-cooler photo. Rep is at the shop now and saved the report with no signal (waits on the phone).
    const mis = issues.find((i) => i.title === 'Cooler may be overloaded')!;
    const mc = byId(mis.coolerId);
    const mRid = visitJob(mc, mis, { stage: 'in_progress', createdAt: daysAgo(1, 12, 0), confirmed: true, date: '2026-12-16', slot: '10:00–13:00', reason: 'Photo suggests blocked vents. Check on site before anyone calls it misuse.', agent: DESK_TEAMS.South.agents[1],
      events: [e(hoursAgo(2.5), 'Rep at the shop', mc.rep, 'Checked in on the field app.')] });
    pending.push({ id: 'INSP-SEED-S1', requestId: mRid, state: 'saved', attempts: 0, data: insp(mc, hoursAgo(2), 'not_cold', 11, 40, 'Cooler overloaded / blocked vents', 'Crates stacked against the back. Moved them; asked owner to keep 10 cm clear.') });

    // East: no signal. Rep found it cold; report synced. Waiting for the desk to verify and close (smart cooler).
    const ea = zoneSim('East');
    const ns = ea.find((c) => c.condition === 'no_signal')!;
    const nsAt = daysAgo(2, 9, 0);
    const nsIss = mkIssue(ns.id, `No signal for ${Math.round((Date.parse(DATA_AS_OF) - Date.parse(ns.lastSignal ?? DATA_AS_OF)) / 3600_000)} hours`, 'condition_unknown', 'unverified', 'Sensor alert', nsAt, 'actioned', [
      { id: 'x1', kind: 'sensor', label: 'Sensor signal', value: 'No reading received. Could be the SIM, the sensor or power.', source: 'Smart sensor', at: nsAt },
    ]);
    issues.push(nsIss);
    const nsData = { ...insp(ns, daysAgo(1, 12, 10), 'cold', 5, 72, 'Cooling working normally', 'Sensor SIM loose. Re-seated; light blinking again.'), syncedAt: daysAgo(1, 12, 12) };
    const nsRid = visitJob(ns, nsIss, { stage: 'awaiting_verification', createdAt: addHours(nsAt, 1), confirmed: true, date: '2026-12-15', slot: '10:00–13:00', reason: 'Sensor has gone quiet. Check the cooler is running and cold.', agent: DESK_TEAMS.East.agents[0], inspection: nsData,
      events: [e(nsData.at, 'Inspection captured on device', ns.rep, 'Cooling OK (5°C) · Cooling working normally'), e(nsData.syncedAt, 'Inspection synced', 'Field app', 'Reached server. Awaiting verification.', 'success')] });
    nsIss.evidence.push({ id: 'ins-seed-e1', kind: 'inspection', label: 'Rep inspection', value: 'Cooling OK (5°C) · Cooling working normally · Thanda share 72%', source: `${ns.rep} · field app (synced)`, at: nsData.at });
    nsIss.events.push(e(nsData.syncedAt, 'Rep inspection received', ns.rep, 'Cooling OK (5°C) · SIM re-seated.', 'info'));
    ns.lastVisit = nsData.at; ns.lastInspection = nsData;
    pending.push({ id: 'INSP-SEED-E1', requestId: nsRid, state: 'synced', attempts: 1, data: nsData });

    // East: overdue repair. Manager asked for a follow-up, then escalated. Desk has not followed up yet.
    const eWarm = ea.find((c) => c.condition === 'too_warm')!;
    const eIss = issOf(eWarm)!;
    const eReq = requests.find((r) => r.issueId === eIss.id)!;
    const remindAt = hoursAgo(14);
    const escAt = hoursAgo(3);
    eIss.managerAsks = [{ at: remindAt, kind: 'remind', by: MANAGERS.East }];
    eIss.events.push(e(remindAt, 'Manager asked the service desk to follow up', MANAGERS.East, undefined, 'warning'));
    eReq.escalations.push({ at: escAt, to: `${TECH_PARTNER} supervisor`, reason: 'Repair late — over 2 days', by: MANAGERS.East, role: 'manager' });
    eReq.events.push(e(escAt, `Escalated to ${TECH_PARTNER} supervisor`, MANAGERS.East, 'Repair late — over 2 days.', 'critical'));
    note(eWarm, 'delay', escAt, { issueId: eIss.id, requestId: eReq.id });

    // East: low sales. The manager decided to keep the cooler; the desk still has to send the rep to talk to the shop.
    const low = issues.find((i) => i.category === 'low_sales' && byId(i.coolerId).zone === 'East')!;
    const keepAt = daysAgo(1, 17, 30);
    low.managerAsks = [{ at: keepAt, kind: 'keep', by: MANAGERS.East, reason: 'New owner since October. Give it one more month with a planogram reset.' }];
    low.events.push(e(keepAt, 'Manager decided: keep the cooler here', MANAGERS.East, 'Reason: New owner since October. Give it one more month with a planogram reset.', 'info'));

    // West: basic cooler not visited for weeks. Rep went, found it cold, report synced: a basic cooler to verify and close.
    const w = zoneSim('West');
    const gap = w.find((c) => c.type === 'Basic' && daysTo(c.lastVisit) > 30 && !issOf(c))!;
    const gapDays = daysTo(gap.lastVisit);
    const gapAt = daysAgo(2, 9, 30);
    const gapIss = { ...mkIssue(gap.id, `Not visited for ${gapDays} days — condition unknown`, 'condition_unknown', 'unverified', 'Visit gap', gapAt, 'actioned', [
      { id: 'x1', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: gapAt },
    ]), reportedBy: 'Visit-gap rule (basic cooler, 30+ days)' };
    issues.push(gapIss);
    const gData = { ...insp(gap, daysAgo(0, 11, 40), 'cold', 6, 64, 'Cooling working normally'), syncedAt: daysAgo(0, 11, 41) };
    const gRid = visitJob(gap, gapIss, { stage: 'awaiting_verification', createdAt: addHours(gapAt, 0.5), confirmed: true, date: '2026-12-16', slot: '10:00–13:00', reason: `Basic cooler not visited for ${gapDays} days. Check it is cooling and what is inside.`, agent: DESK_TEAMS.West.agents[0], inspection: gData,
      events: [e(gData.at, 'Inspection captured on device', gap.rep, 'Cooling OK (6°C) · Cooling working normally'), e(gData.syncedAt, 'Inspection synced', 'Field app', 'Reached server. Awaiting verification.', 'success')] });
    gapIss.evidence.push({ id: 'ins-seed-w1', kind: 'inspection', label: 'Rep inspection', value: 'Cooling OK (6°C) · Cooling working normally · Thanda share 64%', source: `${gap.rep} · field app (synced)`, at: gData.at });
    gapIss.events.push(e(gData.syncedAt, 'Rep inspection received', gap.rep, 'Cooling OK (6°C).', 'info'));
    gap.lastVisit = gData.at; gap.lastInspection = gData; gap.share = 64;
    pending.push({ id: 'INSP-SEED-W1', requestId: gRid, state: 'synced', attempts: 1, data: gData });

    // West: technician is at the shop now (in progress).
    const wWarm = w.find((c) => c.condition === 'too_warm')!;
    const wReq = requests.find((r) => r.coolerId === wWarm.id)!;
    wReq.stage = 'in_progress';
    wReq.events.push(e(hoursAgo(0.75), 'Technician on site', TECH_PARTNER));
  }

  // --- Recently resolved: fixed, verified and closed. Smart coolers proven by the sensor, basic ones by a rep on site. ---
  const free = (c: Cooler) => !issues.some((i) => i.coolerId === c.id);
  const picks: { c: Cooler; days: number }[] = [];
  const closedDays = [1, 2, 4, 6, 11];
  for (const z of ZONES) {
    const smart = coolers.find((c) => c.zone === z && c.type === 'Smart' && c.condition === 'cooling' && free(c) && !picks.some((p) => p.c.id === c.id));
    const basic = coolers.find((c) => c.zone === z && c.type === 'Basic' && c.condition !== 'too_warm' && c.condition !== 'switched_off' && free(c) && !picks.some((p) => p.c.id === c.id));
    for (const c of [smart, basic]) if (c && picks.length < closedDays.length) picks.push({ c, days: closedDays[picks.length] });
  }
  for (const { c, days } of picks) {
    const smart = c.type === 'Smart';
    const reported = daysAgo(days + 2, 10, 15);
    const done = daysAgo(days, 13, 30);
    const verifiedAt = addHours(done, smart ? 1 : 3);
    const closedAt = addHours(verifiedAt, 0.5);
    const fix = smart ? 'Condenser fan motor replaced; cooler back to 4–5°C.' : 'Door gasket replaced and thermostat reset; cooler cold again.';
    const proof = smart
      ? { source: 'Sensor reading' as const, at: verifiedAt, detail: '4.8°C — below 8°C for the last 3 readings' }
      : { source: 'Rep inspection' as const, at: verifiedAt, detail: `${c.rep}: cold to touch, 5°C on the probe` };
    const iid = `ISS-${c.id.slice(3)}`;
    const rid = `TH-${c.id.slice(3)}`;
    issues.push({
      id: iid,
      coolerId: c.id,
      title: smart ? 'Sensor said too warm' : 'Shop said drinks not cold',
      category: 'cooling_fault',
      confirmation: 'confirmed',
      source: smart ? 'Sensor alert' : 'Helpline complaint',
      reportedAt: reported,
      reportedBy: smart ? 'Smart sensor' : 'Shop owner via helpline',
      status: 'closed',
      reopenCount: 0,
      closedAt,
      verification: proof,
      diagnosis: { status: 'confirmed', detail: `Diagnosed by technician: ${fix}`, source: `Technician report · ${TECH_PARTNER}`, at: done },
      evidence: [
        smart
          ? { id: `rs-${c.id}`, kind: 'sensor', label: 'Verification reading', value: '4.8°C · below 8°C for 45 min', source: 'Smart sensor · 15-min interval', at: verifiedAt }
          : { id: `rs-${c.id}`, kind: 'inspection', label: 'Rep check after repair', value: 'Cold · 5°C on the probe', source: `${c.rep} · on site`, at: verifiedAt },
      ],
      events: [
        e(reported, 'Issue reported', smart ? 'Smart sensor' : 'Helpline', smart ? 'Above 8°C for more than 2 hours.' : 'Shop owner said drinks are not cold.'),
        e(addHours(reported, 1), `Technician request ${rid} created`, 'Service Desk · Rahul Menon', `Assigned to ${TECH_PARTNER}.`, 'info'),
        e(done, 'Technician reports repair done', TECH_PARTNER, fix, 'info'),
        smart ? e(verifiedAt, 'Sensor confirms cooling', 'Smart sensor', '4.8°C, below 8°C for the last 3 readings.', 'success') : e(verifiedAt, 'Rep confirms cooling after repair', c.rep, '5°C on the probe.', 'success'),
        e(closedAt, 'Closed — verified', 'Service Desk · Rahul Menon', undefined, 'success'),
      ],
    });
    requests.push({
      id: rid, issueId: iid, coolerId: c.id, actionType: 'technician', team: `${TECH_PARTNER} (external partner)`, assignee: 'CoolServe dispatch',
      windowDate: done.slice(0, 10), windowSlot: '10:00–13:00', scheduleConfirmed: true, priority: 'Medium', reason: 'Cooling fault: technician to repair.', notes: '',
      shopkeeperPref: !smart && c.consent ? c.contactPref : 'none', stage: 'closed', createdAt: addHours(reported, 1), createdBy: 'Rahul Menon', escalations: [], outcome: fix,
      events: [
        e(addHours(reported, 1), 'Request created', 'Service Desk · Rahul Menon', undefined, 'info'),
        e(addHours(reported, 4), 'Visit scheduled', TECH_PARTNER, `Confirmed ${done.slice(8, 10)} Dec, 10:00–13:00.`, 'success'),
        e(done, 'Technician reports repair done', TECH_PARTNER, fix, 'info'),
        e(closedAt, 'Closed — verified', 'Service Desk · Rahul Menon', proof.detail, 'success'),
      ],
    });
    if (!smart) {
      const iss = issues[issues.length - 1];
      iss.intake = { via: 'phone', at: reported, by: 'Service Desk · Rahul Menon' };
      iss.reportedBy = `${c.owner} (shop owner) · helpline call`;
      iss.complaint = 'Drinks are not cold.';
      iss.shopkeeper = { working: true, at: addHours(verifiedAt, 0.25) };
      const ref = { issueId: iid, requestId: rid };
      note(c, 'received', addHours(reported, 0.1), { issueId: iid });
      note(c, 'ack', addHours(reported, 1.1), ref);
      note(c, 'visit', addHours(reported, 4), ref);
      note(c, 'done', addHours(done, 0.1), ref);
      note(c, 'confirm', addHours(verifiedAt, 0.1), ref);
      note(c, 'reply', addHours(verifiedAt, 0.25), ref, true);
      note(c, 'resolved', addHours(closedAt, 0.05), ref);
    }
  }

  // --- W4 examples: closing is not the end. One repair failed its check; one closed problem came back. ---
  {
    // South: technician says fixed, but the sensor still reads warm and the owner replied "still need help". Close is blocked.
    const c = coolers.find((x) => x.zone === 'South' && x.type === 'Smart' && x.condition === 'cooling' && free(x))!;
    const rep = daysAgo(3, 11, 0);
    const done = daysAgo(1, 16, 10);
    const failAt = daysAgo(1, 18, 30);
    const iid = `ISS-${c.id.slice(3)}`;
    const rid = `TH-${c.id.slice(3)}`;
    const agent = DESK_TEAMS.South.agents[1];
    c.contactPref = 'whatsapp'; c.consent = true;
    c.condition = 'too_warm'; c.tempC = 11.4; c.hoursAbove8 = Math.round((Date.parse(DATA_AS_OF) - Date.parse(failAt)) / 3600_000); c.lastSignal = hoursAgo(0.25);
    const fi = mkIssue(c.id, 'Too warm — not cooling', 'cooling_fault', 'confirmed', 'Sensor alert', rep, 'actioned', [
      { id: 'x1', kind: 'sensor', label: 'Sensor alert', value: '12°C · above 8°C for 3h', source: 'Smart sensor', at: rep },
      { id: 'x2', kind: 'sensor', label: 'Verification reading', value: '11.4°C · still above 8°C', source: 'Smart sensor · 15-min interval', at: failAt },
    ]);
    fi.diagnosis = { status: 'confirmed', detail: 'Thermostat replaced by technician; cooler still warm afterwards.', source: `Technician report · ${TECH_PARTNER}`, at: done };
    fi.deskOwner = { team: DESK_TEAMS.South.team, agent };
    fi.verifyFailed = { source: 'Sensor reading', at: failAt, detail: '11.4°C — still above 8°C after the repair' };
    fi.shopkeeper = { working: false, at: addHours(failAt, 1.5) };
    fi.events.push(
      e(addHours(rep, 1), `Technician request ${rid} created`, `Service Desk · ${agent}`, `Assigned to ${TECH_PARTNER}.`, 'info'),
      e(done, 'Technician reports repair done', TECH_PARTNER, 'Thermostat replaced.', 'info'),
      e(failAt, 'Sensor check failed: still warm', 'Smart sensor', '11.4°C after the repair.', 'critical'),
      e(addHours(failAt, 1.5), 'Shopkeeper replied: still need help', c.owner, 'WhatsApp reply “2”.', 'warning'),
    );
    issues.push(fi);
    requests.push({
      id: rid, issueId: iid, coolerId: c.id, actionType: 'technician', team: `${TECH_PARTNER} (external partner)`, assignee: 'CoolServe · Bengaluru dispatch',
      windowDate: done.slice(0, 10), windowSlot: '14:00–17:00', scheduleConfirmed: true, priority: 'High', reason: 'Sensor above 8°C for more than 2 hours. Cause not yet diagnosed.', notes: '',
      shopkeeperPref: 'whatsapp', stage: 'awaiting_verification', createdAt: addHours(rep, 1), createdBy: agent, escalations: [], outcome: 'Technician replaced the thermostat. Reports cooler working at 16:10.',
      events: [
        e(addHours(rep, 1), 'Request created', `Service Desk · ${agent}`, undefined, 'info'),
        e(addHours(rep, 5), 'Visit scheduled', TECH_PARTNER, `Confirmed ${done.slice(8, 10)} Dec, 14:00–17:00.`, 'success'),
        e(addHours(done, -1.5), 'Technician on site', TECH_PARTNER),
        e(done, 'Technician reports repair done', TECH_PARTNER, 'Thermostat replaced. Awaiting independent verification.', 'info'),
      ],
    });
    const ref = { issueId: iid, requestId: rid };
    note(c, 'ack', addHours(rep, 1.1), ref);
    note(c, 'visit', addHours(rep, 5), ref);
    note(c, 'done', addHours(done, 0.1), ref);
    note(c, 'confirm', addHours(done, 0.2), ref);
    note(c, 'reply', addHours(failAt, 1.5), ref, true);

    // West: closed 9 days ago after a verified repair; the owner called again yesterday. Same problem reopened, old job closed unresolved.
    const b = coolers.find((x) => x.zone === 'West' && x.type === 'Basic' && x.condition !== 'too_warm' && x.condition !== 'switched_off' && x.consent && (x.contactPref === 'whatsapp' || x.contactPref === 'sms') && free(x))
      ?? coolers.find((x) => x.zone === 'West' && x.type === 'Basic' && x.condition !== 'too_warm' && x.condition !== 'switched_off' && free(x))!;
    b.contactPref = b.contactPref === 'sms' ? 'sms' : 'whatsapp'; b.consent = true;
    const rRep = daysAgo(12, 10, 0);
    const rDone = daysAgo(10, 12, 30);
    const rVer = addHours(rDone, 3);
    const rClosed = addHours(rVer, 0.5);
    const back = daysAgo(1, 10, 20);
    const bi = `ISS-${b.id.slice(3)}`;
    const br = `TH-${b.id.slice(3)}`;
    const wAgent = DESK_TEAMS.West.agents[1];
    issues.push({
      id: bi, coolerId: b.id, title: 'Shop said drinks not cold — again', category: 'cooling_fault', confirmation: 'unverified', source: 'Helpline complaint',
      reportedAt: rRep, reportedBy: `${b.owner} (shop owner) · helpline call`, complaint: 'Cooler warm again since Sunday. Same as last time.',
      intake: { via: 'phone', at: back, by: `Service Desk · ${wAgent}` }, deskOwner: { team: DESK_TEAMS.West.team, agent: wAgent },
      status: 'under_review', reopenCount: 1,
      diagnosis: { status: 'suspected', detail: 'Gasket and thermostat were replaced 10 days ago. Same symptom again — could be the compressor. Not confirmed.', source: `Earlier technician report · ${TECH_PARTNER}`, at: back },
      evidence: [
        { id: 'x1', kind: 'complaint', label: 'Shopkeeper complaint', value: 'Drinks not cold, second time in two weeks', source: 'Helpline call · shop owner', at: back },
        { id: 'x2', kind: 'inspection', label: 'Rep check after last repair', value: 'Cold · 5°C on the probe', source: `${b.rep} · on site`, at: rVer },
      ],
      events: [
        e(rRep, 'Issue reported', 'Helpline', 'Shop owner said drinks are not cold.'),
        e(addHours(rRep, 1), `Technician request ${br} created`, `Service Desk · ${wAgent}`, `Assigned to ${TECH_PARTNER}.`, 'info'),
        e(rDone, 'Technician reports repair done', TECH_PARTNER, 'Door gasket replaced and thermostat reset.', 'info'),
        e(rVer, 'Rep confirms cooling after repair', b.rep, '5°C on the probe.', 'success'),
        e(rClosed, 'Closed — verified', `Service Desk · ${wAgent}`, undefined, 'success'),
        e(back, 'Issue reopened', `Service Desk · ${wAgent}`, 'Shop reports it warm again · owner called the helpline', 'warning'),
      ],
    });
    requests.push({
      id: br, issueId: bi, coolerId: b.id, actionType: 'technician', team: `${TECH_PARTNER} (external partner)`, assignee: 'CoolServe dispatch',
      windowDate: rDone.slice(0, 10), windowSlot: '10:00–13:00', scheduleConfirmed: true, priority: 'Medium', reason: 'Cooling fault: technician to repair.', notes: '',
      shopkeeperPref: b.contactPref, stage: 'closed', createdAt: addHours(rRep, 1), createdBy: wAgent, escalations: [], outcome: 'Door gasket replaced and thermostat reset; cooler cold again.',
      events: [
        e(addHours(rRep, 1), 'Request created', `Service Desk · ${wAgent}`, undefined, 'info'),
        e(addHours(rRep, 4), 'Visit scheduled', TECH_PARTNER, `Confirmed ${rDone.slice(8, 10)} Dec, 10:00–13:00.`, 'success'),
        e(rDone, 'Technician reports repair done', TECH_PARTNER, 'Door gasket replaced and thermostat reset.', 'info'),
        e(rClosed, 'Closed — verified', `Service Desk · ${wAgent}`, `${b.rep}: cold to touch, 5°C on the probe`, 'success'),
        e(back, 'Closed without resolution — issue reopened', `Service Desk · ${wAgent}`, 'Shop reports it warm again', 'warning'),
      ],
    });
    const bref = { issueId: bi, requestId: br };
    note(b, 'received', addHours(rRep, 0.1), { issueId: bi });
    note(b, 'ack', addHours(rRep, 1.1), bref);
    note(b, 'visit', addHours(rRep, 4), bref);
    note(b, 'done', addHours(rDone, 0.1), bref);
    note(b, 'resolved', addHours(rClosed, 0.05), bref);
    note(b, 'received', addHours(back, 0.1), { issueId: bi });
  }

  // --- Ready for repair: a rep visit confirmed a technical fault. The desk assigns a technician next (same problem ID). ---
  {
    const okRF = (x: Cooler) => x.zone === 'North' && x.type === 'Basic' && x.condition !== 'switched_off' && x.condition !== 'no_signal' && free(x);
    const c = coolers.find((x) => okRF(x) && !x.simulated) ?? coolers.find(okRF)!;
    const reported = daysAgo(1, 17, 10);
    const visitAt = daysAgo(0, 11, 20);
    const recorded = daysAgo(0, 12, 35);
    const iid = `ISS-${c.id.slice(3)}`;
    const rid = `TH-${c.id.slice(3)}`;
    const agent = DESK_TEAMS.North.agents[0];
    const by = `Service Desk · ${agent}`;
    const findings = {
      kind: 'fault' as const, requestId: rid, by: c.rep, recordedBy: by, at: recorded,
      detail: 'Compressor clicks on and cuts out within a minute; cabinet 13°C with the door shut for an hour.',
      fault: 'Compressor not starting', evidence: 'Photo taken on site, Thermometer reading, Fault heard or seen by the rep', tempC: 13, photo: true,
    };
    const insp: Inspection = { at: visitAt, syncedAt: addHours(visitAt, 0.2), by: c.rep, cooling: 'not_cold', tempC: 13, share: 80, otherProducts: [], finding: 'Compressor not working', notes: 'Clicks and stops. Photo of the compressor relay attached.', photo: 'compressor-relay.jpg' };
    c.lastVisit = visitAt; c.lastInspection = insp; c.contactPref = 'whatsapp'; c.consent = true;
    issues.push({
      id: iid, coolerId: c.id, title: 'Shop said drinks not cold', category: 'cooling_fault', confirmation: 'confirmed', source: 'Helpline complaint',
      reportedAt: reported, reportedBy: `${c.owner} (shop owner) · helpline call`, complaint: 'Drinks not cold since last evening. Cooler makes a clicking sound.',
      intake: { via: 'phone', at: reported, by }, deskOwner: { team: DESK_TEAMS.North.team, agent },
      status: 'under_review', reopenCount: 0, findings,
      diagnosis: { status: 'confirmed', detail: `${findings.fault}: ${findings.detail}`, source: `Rep visit · ${c.rep}`, at: recorded },
      evidence: [
        { id: 'x1', kind: 'complaint', label: 'Shopkeeper complaint', value: 'Drinks not cold since last evening, clicking sound', source: 'Helpline call · shop owner', at: reported },
        { id: 'x2', kind: 'inspection', label: 'Rep visit: technical fault confirmed', value: `${findings.detail} — ${findings.fault} · ${findings.evidence} · 13°C on site · photo attached`, source: `${c.rep} · recorded by ${by}`, at: recorded },
      ],
      events: [
        e(reported, 'Issue reported', 'Helpline', 'Shop owner said drinks are not cold.'),
        e(addHours(reported, 0.4), `Rep inspection — ${rid} created`, by, `Owner: ${c.rep}`, 'info'),
        e(addHours(reported, 1), 'Visit scheduled', c.rep, 'Confirmed for this morning, 10:00–13:00.', 'success'),
        e(recorded, 'Visit findings: Technical fault confirmed', by, `${c.rep} · ${findings.detail}. Next: assign technician.`, 'warning'),
      ],
    });
    requests.push({
      id: rid, issueId: iid, coolerId: c.id, actionType: 'inspection', team: `Field sales · ${c.area}`, assignee: c.rep,
      windowDate: visitAt.slice(0, 10), windowSlot: '10:00–13:00', scheduleConfirmed: true, priority: 'High', reason: 'Shop complaint, not checked yet. Find the cause on site.', notes: '',
      shopkeeperPref: 'whatsapp', stage: 'closed', createdAt: addHours(reported, 0.4), createdBy: agent, escalations: [], inspection: insp, findings,
      outcome: `Technical fault confirmed: ${findings.detail}`,
      events: [
        e(addHours(reported, 0.4), 'Request created', by, undefined, 'info'),
        e(addHours(reported, 1), 'Visit scheduled', c.rep, 'Confirmed for this morning, 10:00–13:00.', 'success'),
        e(insp.syncedAt!, 'Inspection synced', 'Field app', 'Not cooling (13°C) · Compressor not working', 'success'),
        e(recorded, 'Visit findings: Technical fault confirmed', by, `${c.rep} · ${findings.detail}`, 'warning'),
        e(recorded, 'Visit closed', by, `Next: assign technician on ${iid}.`, 'info'),
      ],
    });
    note(c, 'received', addHours(reported, 0.1), { issueId: iid });
  }

  return { issues, requests, messages, pending };
}

function mkIssue(
  coolerId: string,
  title: string,
  category: Issue['category'],
  confirmation: Issue['confirmation'],
  source: Issue['source'],
  reportedAt: string,
  status: Issue['status'],
  evidence: Issue['evidence'],
  complaint?: string,
): Issue {
  return {
    id: `ISS-${coolerId.slice(3)}`,
    coolerId,
    title,
    category,
    confirmation,
    source,
    reportedAt,
    reportedBy: source === 'Sensor alert' ? 'Smart sensor' : source === 'Rep report' ? 'Field rep' : 'Shop owner via helpline',
    complaint,
    status,
    reopenCount: 0,
    evidence,
    events: [e(reportedAt, source === 'Sensor alert' ? `Sensor alert: ${title}` : 'Issue reported', source, undefined, source === 'Sensor alert' ? 'warning' : 'default')],
  };
}
