import { ArrowRight } from 'lucide-react';
import { workOf, stepFor, type Step } from '../data/workflow';
import type { Cooler, Issue, ServiceRequest, Role } from '../data/types';

export type NextStep = Step;

/**
 * The one next step on a cooler, and whose step it is: read from the shared workflow, worded for
 * whoever is looking ("You" when it is their job, the name of who acts otherwise).
 */
export function nextStep(issue: Issue | undefined, cooler: Cooler, requests: ServiceRequest[], role: Role): NextStep | null {
  return stepFor(workOf(cooler, issue, requests), issue, role === 'desk' ? 'desk' : 'manager');
}

/** One small line. A filled chip means it is your job; plain grey text means someone else is on it. */
export function NextChip({ step, shown }: { step: NextStep | null; shown?: string }) {
  if (!step) return null;
  // Don't repeat a name the row already shows next to it.
  const label = !step.mine && shown && shown.startsWith(step.who) ? step.text[0].toUpperCase() + step.text.slice(1) : `${step.who}: ${step.text}`;
  return step.mine
    ? <span className={`next-chip next-chip--${step.tone}`} title={`Next step is yours: ${step.text}`}><ArrowRight size={12} aria-hidden />{label}</span>
    : <span className="next-chip next-chip--other" title={`Next step: ${step.who}: ${step.text}`}>{label}</span>;
}
