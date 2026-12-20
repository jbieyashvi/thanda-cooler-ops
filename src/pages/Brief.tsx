import { ArrowRight, ArrowDown, RotateCcw, ExternalLink } from 'lucide-react';
import { Card, Badge } from '../components/ui';

/**
 * Submission page: one-page summary, flow map, stage owners, metrics, research and AI use.
 * Everything a reviewer needs besides the prototype itself, so one link carries the whole submission.
 */

type Fid = 'hifi' | 'wire';
const STAGES: { n: number; name: string; fid: Fid; owner: string; goal: string; links: { label: string; href: string }[] }[] = [
  { n: 1, name: 'Spot', fid: 'hifi', owner: 'Zonal sales manager', goal: 'See which coolers, areas and reps need attention across ~10,000, including the 70% with no live data.', links: [{ label: 'Zone overview', href: '#/overview' }, { label: 'Attention queue', href: '#/coolers' }] },
  { n: 2, name: 'Understand', fid: 'wire', owner: 'Service desk', goal: 'Open one cooler and decide: faulty, misused or unknown. Symptom is kept apart from cause.', links: [{ label: 'Assessment drawer', href: '#/coolers?problem=ISS-10232' }, { label: 'W1 · Service desk', href: '#/flows/w1' }] },
  { n: 3, name: 'Act', fid: 'hifi', owner: 'Service desk · manager for misuse and moves', goal: 'Choose the right action (technician, rep visit, shopkeeper conversation, move or take back) and track it to the 48-hour target.', links: [{ label: 'Choose action', href: '#/issues/ISS-20418/act' }, { label: 'Track overdue repair', href: '#/requests/TH-10232' }] },
  { n: 4, name: 'On the ground', fid: 'wire', owner: 'Field sales rep (phone, weak network)', goal: 'Get the task on today’s beat, check the cooler, log what was found — offline first.', links: [{ label: 'W2 · Field rep', href: '#/flows/w2' }, { label: 'Rep visits', href: '#/field' }] },
  { n: 5, name: 'Keep informed', fid: 'wire', owner: 'Kirana owner', goal: 'Report a problem, know when someone is coming, confirm it is fixed — on WhatsApp, SMS or a rep call. The desk logs the complaint in Problems; every update is shown in the problem drawer.', links: [{ label: 'W3 · Shopkeeper', href: '#/flows/w3' }, { label: 'Log complaint', href: '#/issues?log=1' }] },
  { n: 6, name: 'Close and check', fid: 'wire', owner: 'Zonal sales manager', goal: 'Close only with independent verification; reopen or escalate if it is not fixed or the behaviour did not change.', links: [{ label: 'Verify and close', href: '#/issues?tab=open&work=verify' }, { label: 'W4 · Fail, reopen, escalate', href: '#/flows/w4' }] },
];

const ROLES: { role: string; note: string; cells: (string | null)[] }[] = [
  { role: 'Zonal sales manager', note: 'Laptop · weekly + daily', cells: ['Enters here', 'Reads', 'Decides misuse, move, take back · escalates', null, null, 'Verifies · closes · reopens'] },
  { role: 'Service desk agent', note: 'Desktop · all day', cells: ['Shared queue', 'Owns triage', 'Owns routing of faults and unknowns', 'Sees sync', 'Sends updates', 'Sees outcome'] },
  { role: 'Field sales rep', note: 'Android · 360×800 · offline', cells: [null, null, 'Receives task', 'Enters here', null, 'Inspection = evidence'] },
  { role: 'Kirana owner', note: 'WhatsApp / SMS · Hindi or regional', cells: [null, 'Enters here (reports)', null, 'Meets rep', 'Updates · confirms', 'Reply is supporting only'] },
  { role: 'Technician partner', note: 'Out of scope (own app)', cells: [null, null, 'Receives job · confirms slot', null, null, 'Reports done'] },
];

export function Brief() {
  return (
    <div className="page brief">
      <div className="page-head">
        <div>
          <p className="eyebrow">Submission · read this first</p>
          <h1>Brief and approach</h1>
          <p className="page-head__sub">One page on who this is for, what I assumed and learned, and why Spot and Act are high fidelity — then the flow map, stage owners, metrics and the note on AI use. The rest of this link is the prototype.</p>
        </div>
      </div>

      <div className="brief-grid">
        <Card title="Who I’m designing for">
          <ul className="brief-list">
            <li><strong>Zonal sales manager — primary.</strong> Owns ~10,000 coolers and 35 reps, judged on sales and coolers working, but only hears about problems that reached the service desk (illustrative quote, not from an interview: “warm for a week”). Needs to see the whole zone, including what nobody knows.</li>
            <li><strong>Service desk agent — primary.</strong> Turns complaints and sensor alerts into the right job and chases it. Assumed today: a spreadsheet and phone calls (illustrative quote, not from an interview: “half my day phoning technicians”).</li>
            <li><strong>Field sales rep — secondary.</strong> 50–60 shops a day, weak network in shops, hates forms. The rep is the only sensor for the 70% basic coolers, so the task must fit the beat and take under a minute.</li>
            <li><strong>Kirana owner — secondary.</strong> Busy at the counter, WhatsApp-first, prefers Hindi or a regional language. Needs one reference number and a time that is actually confirmed.</li>
            <li><strong>Added: technician partner</strong> as an external actor. Its app is out of scope, but its slot confirmation drives the “Awaiting schedule” state and the 48-hour clock.</li>
          </ul>
        </Card>

        <Card title="Why Spot and Act are high fidelity">
          <ul className="brief-list">
            <li><strong>Spot</strong> is where the brief’s hardest honesty problem lives: 70% of coolers have no live data. A dashboard that shows “% working” would lie. The overview shows coverage instead, ranks detected problems above unknowns, and surfaces basic coolers with long visit gaps.</li>
            <li><strong>Act</strong> is where the 48-hour target is won or lost: picking the right action for faulty vs misused vs unknown, routing it to the right person, never creating a duplicate, and handling overdue repairs by escalating the same request.</li>
            <li>Together they are one continuous desktop journey for the two primary users, with the riskiest non-happy states: no live data, overdue repair, validation and a failed submit with safe retry.</li>
            <li>The other stages are <a href="#/flows/w1">supporting flows</a> at lower fidelity, so the whole loop connects without redrawing the main screens: W1 (assessment) opens the hi-fi problem drawer; W2 is the 360×800 phone with tasks, photo, notes, offline save, sync and retry; W3 shows what the shopkeeper hears, from intake to the verified fix, read from the same problems; W4 links to verify-and-close and adds the failed check, reopening and escalation. All four use the same cooler and problem IDs as the main screens.</li>
          </ul>
        </Card>

        <Card title="Assumptions">
          <p className="brief-foot">Not verified with real users. I did not interview managers, desk agents, reps or shopkeepers. Persona details above are assumptions to test first.</p>
          <ul className="brief-list brief-list--tight">
            <li>Data is “as of” 16 Dec 2026, 14:00 IST. Ages and the 48-hour clock are measured from the <em>first report</em>, not from when a job was created.</li>
            <li>“Switched off” (no power) cannot tell a power cut from the shop switching off. It is never labelled misuse until a rep sees it on site.</li>
            <li>TC-20417’s “—/9 h”: no reading now, and about 9 hours without power, so assumed above 8°C for that time.</li>
            <li>TC-20418’s “Open, 5 days”: read as an open helpline complaint with no job dispatched yet — the gap the prototype is designed to expose and close (Walkthrough 2).</li>
            <li>Each area is one rep’s beat. Technician jobs go to the zone’s service partner; inspections and conversations go to the beat rep.</li>
            <li>The 8 brief rows are kept exactly. Extra rows (60 per zone) are labelled <em>Simulated</em>; zone totals are simulated aggregates of the 40,000.</li>
            <li>A shopkeeper’s “it’s fixed” is supporting evidence only. Closing needs a rep inspection or several sensor readings below 8°C.</li>
          </ul>
        </Card>

        <Card title="What desk research suggests">
          <ul className="brief-list brief-list--tight">
            <li><strong>A reading is not a verdict.</strong> IoT cold-chain monitoring treats temperature as a time series; “too warm” is a duration over a threshold, and missing data is its own state. → Separate Too warm, Switched off, No signal and No live data.</li>
            <li><strong>The beat is the unit of field work.</strong> FMCG field-sales apps organise the day as a route of outlets with merchandising captured during the visit. → Inspections land on the rep’s existing beat, not a separate trip.</li>
            <li><strong>Shopkeepers are WhatsApp-first and time-poor.</strong> → Short bilingual messages, one reference ID, consent recorded, SMS and rep-call fallback.</li>
            <li><strong>Work orders separate lifecycle from scheduling.</strong> → “Assigned · awaiting schedule” is explicit; the shopkeeper is told a time only once it is confirmed.</li>
            <li><strong>Offline-first means local write, visible sync.</strong> → “Saved on this device · Waiting to sync”, auto-sync and Retry.</li>
            <li><strong>Visibility of system status.</strong> → Every fact shows its source and time; every request shows its next update due.</li>
          </ul>
          <p className="brief-foot">Desk research only, no user interviews. Each point is a design hypothesis to validate. Sources: MDPI <em>Sensors</em> 20(3):846; FieldAssist; Anaxee kirana survey; Dynamics 365 Field Service; Android offline-first guide; NN/g heuristic #1.</p>
        </Card>
      </div>

      <Card title="Flow map — the journey of one problem cooler" className="flowmap-card">
        <div className="flowmap-legend">
          <span><span className="fid fid--hifi" /> High-fidelity, clickable</span>
          <span><span className="fid fid--wire" /> Supporting flow (lower fidelity)</span>
          <span className="muted">Entry point for the zonal manager: Zone overview (10,000 coolers)</span>
        </div>
        <ol className="flowmap">
          {STAGES.map((s, i) => (
            <li key={s.n} className={`flownode flownode--${s.fid}`}>
              <div className="flownode__top">
                <span className="flownode__n">{s.n}</span>
                <span className="flownode__name">{s.name}</span>
                <Badge tone={s.fid === 'hifi' ? 'info' : 'neutral'}>{s.fid === 'hifi' ? 'Hi-fi' : 'Supporting'}</Badge>
              </div>
              <div className="flownode__owner">{s.owner}</div>
              <p className="flownode__goal">{s.goal}</p>
              <div className="flownode__links">
                {s.links.map((l) => <a key={l.href} href={l.href}>{l.label} <ArrowRight size={12} aria-hidden /></a>)}
              </div>
              {i < STAGES.length - 1 && <span className="flownode__arrow" aria-hidden><ArrowRight size={16} className="h" /><ArrowDown size={16} className="v" /></span>}
            </li>
          ))}
        </ol>
        <div className="flowloops">
          <div><RotateCcw size={14} aria-hidden /> <strong>Rep finds the cause (4 → 2/3):</strong> an inspection turns “unknown” into faulty (send technician), misused (conversation) or fine (close).</div>
          <div><RotateCcw size={14} aria-hidden /> <strong>Not fixed (6 → 3):</strong> verification fails, or a closed problem comes back → reopen the same problem, the old request closes unresolved, and a new action is chosen (<a href="#/flows/w4">W4</a>). A repair past 48 hours is escalated on the same request.</div>
          <div><RotateCcw size={14} aria-hidden /> <strong>Keeps happening (6 → 3):</strong> repeated misuse or low sales → manager review to move the cooler or take it back.</div>
          <div><ArrowRight size={14} aria-hidden /> <strong>Keep informed runs alongside 3–6:</strong> acknowledgement when the desk logs the complaint, confirmed visit time, delay, work done, verified fix. Only with recorded consent, in the owner’s language; every message is simulated and listed in the problem drawer (<a href="#/flows/w3">W3</a>).</div>
        </div>
        <h3 className="brief-h3">Where each role enters</h3>
        <div className="table-wrap">
          <table className="table table--compact rolemap">
            <thead>
              <tr>
                <th scope="col">Role</th>
                {STAGES.map((s) => <th key={s.n} scope="col" className={s.fid === 'hifi' ? 'is-hifi' : ''}>{s.n}. {s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r.role}>
                  <th scope="row">{r.role}<div className="cell-sub">{r.note}</div></th>
                  {r.cells.map((c, i) => <td key={i} className={c?.startsWith('Enters') || c?.startsWith('Owns') ? 'is-entry' : ''}>{c ?? <span className="muted">—</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="brief-grid">
        <Card title="Who owns the two shared stages, and why">
          <ul className="brief-list">
            <li><strong>Understand → Service desk.</strong> The desk already receives every complaint and alert and works the queue all day; the manager reviews weekly. Making the manager diagnose would recreate the week-long delay. The manager can open the same view, but the desk owns the decision.</li>
            <li><strong>Act → split by kind of problem.</strong> The service desk routes faults and unknowns (technician, rep inspection) — fast, rule-based, SLA-driven. The manager owns misuse and placement (shopkeeper conversation with incentive, move, take back), because those are commercial calls that affect sales and the relationship with the shop. The app recommends one action with its reason and routes it to the right owner.</li>
          </ul>
        </Card>

        <Card title="Which metric each user sees, and how it stays honest">
          <ul className="brief-list brief-list--tight">
            <li><strong>Coolers working (%):</strong> not shown as one figure. Shown as coverage — smart and reporting, smart not reporting, basic unknown — because 70% can’t be measured live.</li>
            <li><strong>Repair time vs 48 h:</strong> manager and desk. “Repairs overdue” card, 48-hour bar on each issue, Overdue tab and next-update-due on each request.</li>
            <li><strong>Visited in last 30 days:</strong> manager. Median visit age, basic coolers not visited in 30+ days per area and rep, and a saved view for visit gaps.</li>
            <li><strong>Thanda share and sales per cooler:</strong> manager, per area and rep, always labelled as at the last visit. Never used as evidence of cooling.</li>
            <li><strong>Field rep</strong> sees only today’s tasks; <strong>shopkeeper</strong> sees only their request.</li>
          </ul>
        </Card>
      </div>

      <div className="brief-grid">
        <Card title="Languages">
          <p className="brief-p">Designed in English. Shopkeeper messages follow the language recorded when the complaint is logged (English or Hindi), and the field app (W2 · Field rep) switches to Hindi as an illustration; the field app falls back to English for Kannada strings not yet translated. Messages avoid technical terms and always include the request ID, so a mixed-language conversation still works. Hindi copy is illustrative, not reviewed.</p>
        </Card>
        <Card title="Note on AI use">
          <ul className="brief-list brief-list--tight">
            <li><strong>Claude (Claude Code)</strong> generated the coded prototype — React, TypeScript, seed data, UI copy — from my written spec, and ran automated browser checks at 1440×900 and 360×800.</li>
            <li>AI was also used to summarise desk-research sources and to draft these notes.</li>
            <li><strong>My decisions:</strong> which users to prioritise, Spot and Act as the high-fidelity stages, stage owners, no “% working” figure, symptom vs cause, one request per problem, close only on verification, and the review and editing of every screen and text.</li>
            <li>All data is fictional. Nothing is sent to anyone.</li>
          </ul>
        </Card>
      </div>

      <Card title="How to review in 10 minutes">
        <ol className="brief-list brief-list--steps">
          <li>Open <strong>Guide</strong> (bottom-right) → <strong>Walkthrough 1</strong>: an overdue repair at Gupta Kirana — Spot → Act → escalate.</li>
          <li><strong>Walkthrough 2</strong>: an unknown basic cooler at Raju Provisions — request inspection (with validation and a failed submit), field app offline sync, verified close.</li>
          <li>Browse the <a href="#/flows/w1">supporting flows W1–W4</a> and the <a href="#/mobile" target="_blank" rel="noreferrer">phone app <ExternalLink size={12} aria-hidden /></a>. <strong>Reset demo</strong> in the sidebar restores the data.</li>
        </ol>
      </Card>
    </div>
  );
}
