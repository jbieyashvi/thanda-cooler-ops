# Design notes

This note explains how six references shaped the prototype. Each section says **what the reference was used for** and **where it shows up**. It does not restate specific findings or figures from these sources: the prototype was not validated against them. Read the originals before quoting them.

## 1. MDPI *Sensors* 20(3):846 — IoT monitoring of refrigeration
**Used for:** treating remote temperature monitoring as a stream of time-stamped readings. A single reading is not a verdict. "Too warm" is a duration above a threshold, and missing data is a state in its own right.
**In the prototype:**
- Smart coolers report every 15 minutes, and "Too warm" means above 8°C for more than 2 hours.
- The temperature chart shows the threshold line and the time spent above it.
- "No signal" is shown separately from "No power" and from "Cooling".
- Closing on sensor evidence requires several consecutive readings below 8°C.

## 2. FieldAssist — field sales automation for Indian FMCG/retail
**Used for:** the shape of a distribution rep's day: a beat or route of outlets, visits logged against each outlet, and merchandising captured during the visit.
**In the prototype:**
- Inspections are routed to the rep who owns the route.
- The field app's "Add to today's route" step.
- Shelf share is captured at a visit and always labelled with that visit's date.

## 3. Anaxee — kirana store survey
**Used for:** context on the shopkeeper. The owner is busy at the counter, phone- and WhatsApp-first, and needs to see the benefit before engaging.
**In the prototype:**
- Shopkeeper updates go to WhatsApp, with recorded consent and an SMS → rep-call fallback (W3).
- Messages are short, carry a single reference number, are bilingual, and never promise a time that hasn't been confirmed.
- A shopkeeper's confirmation is treated as supporting evidence, not as verification.

## 4. Microsoft Dynamics 365 Field Service — work order system status
**Used for:** a work order model in which the *system status* (lifecycle) is separate from scheduling, and "unscheduled" is an explicit state.
**In the prototype:**
- The request stages are Reported → Assigned → Scheduled → In progress → Awaiting verification → Closed.
- "Assigned · awaiting schedule" stays visible until the partner confirms a slot.
- Escalation changes the existing request, and reopening closes the old request without resolution.

## 5. Android Developers — offline-first app architecture
**Used for:** the local-first data pattern. Writes go to the device first, a sync state is visible to the user, and syncing happens in the background and can be retried.
**In the prototype (W2 / `#/mobile`):**
- Saving offline shows "Saved on this device", then "Waiting to sync".
- Sync runs automatically when the connection returns.
- A "Make the next sync fail" control demonstrates the Retry sync path.
- The inspection records both device capture time and sync time.

## 6. Nielsen Norman Group — Visibility of system status (heuristic #1)
**Used for:** the principle that the interface should always tell people what is happening, through timely and appropriate feedback.
**In the prototype:**
- A "Data updated" stamp, with every piece of evidence showing its source and time.
- SLA bars with elapsed and remaining time, and a "Next update due" field on each request.
- Sending, failed and retry states on submit, with toasts after actions.
- Online and offline banners in the field app.
- The walkthrough tracker shows progress through each walkthrough.

## Cross-cutting principles applied
- **Don't overstate what we know.** Basic coolers show "No live data · condition unknown", and there is no network-wide "% working" figure.
- **Separate condition from commerce.** Shelf share never stands in for cooler health.
- **Symptom before cause.** "Too warm" (above 8°C) is a detected cooling issue, not a confirmed fault. The cause is shown separately as not diagnosed, suspected or confirmed, and only an on-site rep finding or a technician report confirms a technical fault. Power loss, no signal and unknown condition are kept apart, and power loss is never labelled misuse.
- **Prevent duplicates by design.** The UI blocks a duplicate request instead of only warning about it.
- **Accessible by default.** Semantic HTML, labelled controls, an error summary linked to its fields, focus-trapped dialogs, a visible focus ring, reduced-motion support, and layouts at 1440px and 360px.
