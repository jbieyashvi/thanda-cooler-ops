# Thanda Cooler Operations — prototype

An interactive, clickable prototype for managing Thanda's network of shop coolers. It shows how a Zonal Sales Manager and the Service Desk find coolers that need attention, decide what to do and track the work. It also shows how a field rep on Android and a shopkeeper on WhatsApp take part.

It runs entirely in the browser: React 18, TypeScript, Vite and Lucide icons. There is no backend. Nothing is sent to anyone.

## Live prototype

Every push to `main` is built and published to GitHub Pages by `.github/workflows/pages.yml` (a relative `base` in `vite.config.ts` plus hash routing make it work from any sub-path). `ci.yml` type-checks and builds every pull request.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173 (use --port 5174 if 5173 is taken)
npm run build && npm run preview   # production build
npm run typecheck
```

Demo state is saved in `localStorage` (key `thanda-cooler-ops-demo`). **Reset demo** at the bottom of the sidebar restores the seed data, and starting a walkthrough resets it too.

## What's in it

| Area | Route | Notes |
|---|---|---|
| Zone overview | `#/overview` | Monitoring coverage (smart vs basic). Metric cards act as queue filters, followed by a mini attention queue and a breakdown by area. |
| Attention queue | `#/coolers` | Saved views, filters and sort; all filter state lives in the URL. Row → cooler drawer. |
| Cooler drawer | `?cooler=TC-…` | Separates what is known from what needs verification. Shows the temperature chart for smart coolers only and shelf share "at last visit". The next action is never a duplicate. |
| Issues / issue review | `#/issues`, `#/issues/:id` | Evidence with its source and time, a timeline, and the 48-hour target bar. |
| Choose → assign → review | `#/issues/:id/act` | A recommended action with the reason for it. Routing, validation (error summary plus inline errors), "Awaiting schedule", and a simulated failure where Retry reuses the same reference. |
| Service request tracking | `#/requests/:id` | Stage stepper, overdue banner, next update due, escalation (same request, priority raised) and partner/rep simulation controls. |
| Field tasks | `#/field` | Inspections and visits by rep. |
| Supporting flows (wireframes) | `#/flows/w1`–`w4` | Labelled lower-fidelity flows. W1: understand the issue. W2: field app at 360×800, offline save/sync, Hindi. W3: WhatsApp with consent and SMS/call fallback. W4: verify, close, reopen or escalate. |
| Field app full-screen | `#/mobile` | The W2 phone app on its own. |

The top bar switches zone (North / South) and role (Manager / Service desk).

## Walkthroughs

Open **Guide** (bottom-right) and start one. A dark tracker panel moves forward as you complete each step. It offers Restart, Previous hint and Skip step.

**WT1 — Overdue repair, Gupta Kirana (North, Manager)**
1. Overview → *View attention queue*.
2. Open **TC-10232 Gupta Kirana**: smart cooler at 14°C, 11 h above 8°C, confirmed fault, overdue.
3. The drawer offers **Review existing repair** because TH-10232 is already open, so it does not offer a new request.
4. *Choose next action*: "Send technician" is disabled while TH-10232 is active.
5. *Track repair* → the request is past its 48-hour target and the partner never confirmed a slot.
6. **Escalate**. A reason is required, and you'll see validation if you clear it. The same request becomes High priority and the escalation is added to its timeline. No new request is created.

**WT2 — Unknown basic cooler, Raju Provisions (South, Manager → Service desk)**
1. Saved view **Basic · last visit 14+ days**.
2. Open **TC-20418 Raju Provisions**. It shows no temperature and its condition is *unknown*. It has an unverified complaint, and shelf share is shown from the 30 Nov visit.
3. **Request inspection**. The app switches to the Service desk and routes the task to Kiran Rao.
4. Submit empty to see validation, then choose a window, priority and reason → **Review**.
5. **Confirm and send**. The first attempt fails on purpose; **Retry** creates exactly one TH-20418.
6. **Open field app (W2)** → *Add to today's route*, turn the connection off, save the inspection ("Saved on this device"), then turn it back on to sync.
7. **W4 · Close and check**. The issue can close only because the rep found it cold. The closed issue records its verification source and time, plus a follow-up visit date.

## Key decisions

- **Condition and commercial data are separate.** Cooling condition comes from the sensor or the rep. Thanda shelf share is a commercial signal, always labelled "at last visit" with its date, and never used as evidence that the cooler is cooling.
- **Unknown stays unknown.** Basic coolers (70%) never show a temperature or a "working" state. The overview reports coverage instead of a "% working" figure, because that figure can't be measured for most of the fleet.
- **Confirmed vs needs verification.** Queue tiers separate faults confirmed by a sensor or report from suspected or commercial concerns. Loss of power is never treated as misuse, and the recommendation engine and W1 both warn about this.
- **One request per problem.** An active request blocks a duplicate of the same type. Escalation changes the existing request. Retrying a failed submit reuses an idempotency key.
- **Honest scheduling.** A visit is "Awaiting schedule" until the partner or rep confirms it. The shopkeeper is told a time only once it is confirmed.
- **Nothing closes without verification.** That can be a rep inspection that found the cooler cold, or a smart-sensor reading. A shopkeeper's "it's fine" counts as supporting evidence only.
- **Offline-first field app.** Inspections save locally first, show a clear "Waiting to sync" state, sync when the connection returns, and can be retried if the sync fails.

## Assumptions

- The reference time is fixed at **16 Dec 2026, 14:00 IST**, so ages and SLA figures are stable. Actions move a simulated clock forward by a few minutes.
- The 48-hour target runs from the *first report*, not from when the request was created.
- "Too warm" means above 8°C for more than 2 hours, based on 15-minute smart readings.
- The network is 40,000 coolers split 30% smart and 70% basic. Zone totals are simulated aggregates. The lists show 60 demo records per zone: 8 sample records from the brief, with the rest labelled **Simulated**.
- Routing: technician work goes to the zone's service partner, and inspections go to the rep who owns the route.

## Limitations

- No backend, auth or real messaging. WhatsApp/SMS, partner confirmations, sensor checks and sync are simulated with on-screen prototype controls.
- Hindi strings are illustrative and have not been reviewed. Kannada falls back to English.
- Supporting flows W1–W4 are deliberately lower fidelity, and W1's assessment is not saved.
- Charts are simple SVG with no zoom or export. There is no pagination or virtualisation for very large lists.
- Keyboard and focus handling were built in (skip link, focus-trapped dialogs, visible focus, labelled controls) but haven't been audited with a screen reader.

## AI use

This prototype was built with an AI coding assistant (Claude) from a written brief. It generated the code, seed data, copy and these docs. The assistant then checked the build with `tsc` and drove both walkthroughs in headless Chromium at 1440×900 and 360×800, checking for console errors, horizontal overflow, validation, retry without duplicates, offline sync and verified close. Product judgement, the research references and the final review belong to the author. All data is synthetic.
