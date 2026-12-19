import { useStore, actorFor } from './store';
import { activeRequestForCooler } from '../data/derive';
import { nowIso, addHours, isoDateOnly, fmtDateTime, daysSince } from '../data/time';
import type { Cooler, Issue, ServiceRequest } from '../data/types';

/** The zonal manager sends the route rep to look at a cooler. Reps report to the manager, so no hand-off to the desk. */
export function useSendRep() {
  const { state, dispatch, toast } = useStore();
  return (c: Cooler, issue?: Issue) => {
    if (activeRequestForCooler(c.id, state.requests, 'inspection')) {
      toast(`${c.rep} is already going to ${c.shop}`, 'info');
      return;
    }
    let issueId = issue?.id;
    if (!issueId) {
      issueId = `ISS-${c.id.slice(3)}`;
      if (state.issues.some((i) => i.id === issueId)) issueId = `${issueId}-${state.issues.filter((i) => i.coolerId === c.id).length + 1}`;
      dispatch({
        type: 'CREATE_ISSUE',
        issue: {
          id: issueId,
          coolerId: c.id,
          title: c.condition === 'no_signal' ? 'Sensor not sending. Someone needs to check.' : "Can't see this cooler. Someone needs to check.",
          category: c.condition === 'no_signal' ? 'no_signal' : 'condition_unknown',
          confirmation: 'unverified',
          source: 'Manager request',
          detail: c.type === 'Basic' ? `Basic cooler not visited for ${daysSince(c.lastVisit)} days.` : `No sensor data since ${c.lastSignal ? fmtDateTime(c.lastSignal) : 'unknown'}.`,
        },
      });
    }
    const base = `TH-${c.id.slice(3)}`;
    let id = base;
    let n = 2;
    while (state.requests.some((r) => r.id === id)) id = `${base}-${n++}`;
    const req: ServiceRequest = {
      id,
      issueId,
      coolerId: c.id,
      actionType: 'inspection',
      team: `Field sales · ${c.area}`,
      assignee: c.rep,
      windowDate: isoDateOnly(addHours(nowIso(), 24)),
      windowSlot: '10:00–13:00',
      scheduleConfirmed: false,
      priority: 'Medium',
      reason: 'Manager asked for a visit',
      notes: '',
      shopkeeperPref: 'none',
      stage: 'assigned',
      createdAt: nowIso(),
      createdBy: actorFor(state.role, state.zone),
      escalations: [],
      events: [],
    };
    dispatch({ type: 'CREATE_REQUEST', request: req });
    toast(`${c.rep} will visit ${c.shop} tomorrow`, 'success');
  };
}
