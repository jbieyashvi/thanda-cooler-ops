import type { Cooler, Issue, ServiceRequest, ShopMessage, Zone, CoolerType, Condition, ContactPref } from './types';
import { daysAgo, hoursAgo, addHours } from './time';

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
  South: { team: 'Service desk · South', agents: ['Lakshmi Iyer', 'Vivek Rao'] },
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
      e(guptaReported, 'Issue reported', 'Helpline', 'Shop owner reported drinks not cold and compressor noise.'),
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
      e(addHours(guptaReported, 1.2), 'Shopkeeper notified', 'WhatsApp (simulated)', 'Complaint acknowledgement sent.'),
      e(addHours(guptaReported, 26), 'Partner has not confirmed a slot', 'System', 'Requested window 15 Dec, 10:00–13:00 passed without confirmation.', 'warning'),
    ],
  });
  messages.push({ id: 'm-1', requestId: 'TH-10232', coolerId: 'TC-10232', kind: 'ack', at: addHours(guptaReported, 1.2), channel: 'whatsapp' });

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
    status: 'under_review',
    reopenCount: 0,
    evidence: [
      { id: 'ev1', kind: 'complaint', label: 'Helpline complaint', value: '“Cooler is not cooling well since last week.”', source: 'Helpline · call logged by Service Desk', at: rajuReported },
      { id: 'ev2', kind: 'inspection', label: 'Last rep inspection', value: 'Cooling OK · Thanda share 30%', source: 'Kiran Rao · field app', at: daysAgo(16, 15, 40) },
      { id: 'ev3', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: rajuReported },
    ],
    events: [
      e(rajuReported, 'Issue reported', 'Helpline', 'Shop owner said the cooler is not cooling well since last week.'),
      e(addHours(rajuReported, 2), 'Under review', 'Service Desk queue', 'Basic cooler — condition cannot be checked remotely.'),
    ],
  });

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
  messages.push(
    { id: 'm-2', requestId: 'TH-40557', coolerId: 'TC-40557', kind: 'ack', at: addHours(sgReported, 0.9), channel: 'whatsapp' },
    { id: 'm-3', requestId: 'TH-40557', coolerId: 'TC-40557', kind: 'visit', at: addHours(sgReported, 5), channel: 'whatsapp' },
  );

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
      createdBy: 'Rahul Menon',
      escalations: [],
      events: [e(reqCreated, 'Request created', 'Service Desk · Rahul Menon', undefined, 'info')],
    });

    // switched-off smart cooler — suspected, cause unknown
    issues.push(
      mkIssue(off.id, `No power for ${off.hoursNoPower} hours`, 'power', 'suspected', 'Sensor alert', hoursAgo(Math.max(0.5, off.hoursNoPower - 2)), 'reported', [
        { id: 'x1', kind: 'sensor', label: 'Power status', value: `No power for ${off.hoursNoPower}h. Cause unknown — power cut or switched off.`, source: 'Smart sensor', at: hoursAgo(off.hoursNoPower) },
      ]),
    );

    // basic cooler with an unverified helpline complaint
    const b1 = basics[3];
    issues.push(
      mkIssue(b1.id, 'Complaint: cooler not cold', 'condition_unknown', 'unverified', 'Helpline complaint', daysAgo(2 + zi, 10, 30), 'under_review', [
        { id: 'x1', kind: 'complaint', label: 'Helpline complaint', value: '“Cooler is not cold enough.”', source: 'Helpline', at: daysAgo(2 + zi, 10, 30) },
        { id: 'x2', kind: 'system', label: 'Live monitoring', value: 'No sensor. We only know what the rep saw last time.', source: 'Asset register', at: daysAgo(2 + zi, 10, 30) },
      ], 'Cooler is not cold enough.'),
    );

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
      messages.push(
        { id: 'm-v1', requestId: rid, coolerId: c.id, kind: 'ack', at: addHours(rep, 1.1), channel: 'whatsapp' },
        { id: 'm-v2', requestId: rid, coolerId: c.id, kind: 'visit', at: daysAgo(2, 10, 0), channel: 'whatsapp' },
        { id: 'm-v3', requestId: rid, coolerId: c.id, kind: 'done', at: daysAgo(1, 15, 45), channel: 'whatsapp' },
      );
    }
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
      shopkeeperPref: 'none', stage: 'closed', createdAt: addHours(reported, 1), createdBy: 'Rahul Menon', escalations: [], outcome: fix, events: [],
    });
  }

  return { issues, requests, messages };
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
