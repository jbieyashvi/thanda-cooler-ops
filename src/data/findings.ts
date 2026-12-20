import type { FindingKind } from './types';

/** The five things a rep visit can find, and the one next step each leads to on the same problem. */
export const FINDINGS: { kind: FindingKind; label: string; next: string; help: string }[] = [
  { kind: 'working', label: 'Cooler working', next: 'Verify and close', help: 'Cold on site. The visit is the proof; close after a check.' },
  { kind: 'fault', label: 'Technical fault confirmed', next: 'Assign technician', help: 'A part has failed. Moves to Ready for repair.' },
  { kind: 'unclear', label: 'Cause unclear', next: 'Further inspection', help: 'Not cold, but the rep could not see why.' },
  { kind: 'power', label: 'Power cut', next: 'Check power restoration', help: 'No power at the shop. Not a cooler fault.' },
  { kind: 'misuse', label: 'Incorrect usage', next: 'Contact shopkeeper', help: 'Overloaded, vents blocked, switched off at night…' },
];
export const FINDING_LABEL = Object.fromEntries(FINDINGS.map((f) => [f.kind, f.label])) as Record<FindingKind, string>;
export const FINDING_NEXT = Object.fromEntries(FINDINGS.map((f) => [f.kind, f.next])) as Record<FindingKind, string>;

/** The faults a rep can name on site. */
export const FAULT_PARTS = ['Compressor not starting', 'Door seal damaged', 'Thermostat faulty', 'Condenser fan not running', 'Gas leak suspected', 'Wiring or plug damaged', 'Other part'];
/** What backs a technical fault: at least one is needed. */
export const FAULT_PROOF = ['Photo taken on site', 'Thermometer reading', 'Fault heard or seen by the rep', 'Shopkeeper statement'];
