import type { Work } from './workflow';
import type { ActionType, Issue, ServiceRequest } from './types';

/** The desk board's columns, left to right. A card's column is read from the shared workflow, never stored. */
export const BOARD_STAGES = ['new', 'inspection', 'scheduled', 'in_progress', 'verification', 'resolved'] as const;
export type BoardStage = (typeof BOARD_STAGES)[number];
export const BOARD_LABEL: Record<BoardStage, string> = {
  new: 'New', inspection: 'Inspection', scheduled: 'Repair scheduled', in_progress: 'In progress', verification: 'Verification', resolved: 'Resolved',
};

export function boardStage(issue: Issue, w: Work, req: ServiceRequest | undefined): BoardStage {
  if (issue.status === 'closed') return 'resolved';
  if (w.stage === 'verify' || w.stage === 'close' || w.stage === 'reopen') return 'verification';
  if (req?.actionType === 'technician') return req.stage === 'in_progress' ? 'in_progress' : 'scheduled';
  if (req && (req.actionType === 'inspection' || req.actionType === 'conversation')) return 'inspection';
  return 'new';
}

/** What a drop asks for: the dialog that commits it. Nothing moves until that dialog is confirmed. */
export type MoveAct =
  | { kind: 'assign'; type: ActionType }
  | { kind: 'status'; want: 'onsite' | 'fixed' }
  | { kind: 'verify' }
  | { kind: 'close' }
  | { kind: 'reopen' };
export type MoveCheck = { ok: true; act: MoveAct; label: string } | { ok: false; why: string };

const TECH_OK: Issue['category'][] = ['cooling_fault', 'power', 'no_signal', 'condition_unknown'];

/** The only moves the board allows. Anything else says why, so a card never skips a step. */
export function checkMove(from: BoardStage, to: BoardStage, issue: Issue, w: Work, req: ServiceRequest | undefined): MoveCheck {
  if (from === to) return { ok: false, why: 'Already here.' };
  if (to === 'resolved' && from !== 'verification') return { ok: false, why: 'Close only after the fix is verified. Move it to Verification first.' };
  switch (from) {
    case 'new': {
      if (w.owner === 'manager') return { ok: false, why: 'Waiting for the zonal manager. Nothing for the desk to send yet.' };
      if (w.stage === 'decided') return { ok: false, why: 'Act on the manager’s decision from the drawer.' };
      if (to === 'inspection') {
        const type: ActionType = w.stage === 'shopkeeper' || w.stage === 'misuse' ? 'conversation' : 'inspection';
        return { ok: true, act: { kind: 'assign', type }, label: type === 'conversation' ? 'Contact shopkeeper' : 'Request inspection' };
      }
      if (to === 'scheduled') {
        if (!TECH_OK.includes(issue.category) || w.stage === 'misuse') return { ok: false, why: 'This problem is not a repair. Send a rep instead.' };
        return { ok: true, act: { kind: 'assign', type: 'technician' }, label: 'Assign technician' };
      }
      return { ok: false, why: 'Assign someone first: an inspection or a technician.' };
    }
    case 'inspection':
      if (to === 'new') return { ok: false, why: 'Reassign the rep from the drawer instead of moving back.' };
      return { ok: false, why: 'Wait for the rep’s visit result. A confirmed fault comes back to New for a technician.' };
    case 'scheduled':
      if (to === 'in_progress') return { ok: true, act: { kind: 'status', want: 'onsite' }, label: 'Technician at the shop' };
      if (to === 'verification') return { ok: true, act: { kind: 'status', want: 'fixed' }, label: 'Technician says fixed' };
      return { ok: false, why: 'A booked repair can only go forward. Reassign it from the drawer.' };
    case 'in_progress':
      if (to === 'verification') return { ok: true, act: { kind: 'status', want: 'fixed' }, label: 'Technician says fixed' };
      return { ok: false, why: 'The repair is under way. Next is Verification once the technician says fixed.' };
    case 'verification':
      if (to === 'resolved') {
        if (w.stage === 'reopen') return { ok: false, why: 'The check found it still not cold. Reopen it instead.' };
        if (w.stage === 'close') return { ok: true, act: { kind: 'close' }, label: 'Close issue' };
        if (req?.stage === 'awaiting_verification') return { ok: true, act: { kind: 'verify' }, label: 'Verify resolution' };
        return { ok: false, why: 'Needs fresh proof it is cold before closing.' };
      }
      if (to === 'new' && w.stage === 'reopen') return { ok: true, act: { kind: 'reopen' }, label: 'Reopen' };
      return { ok: false, why: w.stage === 'reopen' ? 'Reopen sends it back to New.' : 'Verify it first: it closes, or reopens if still not cold.' };
    case 'resolved':
      return { ok: false, why: 'Closed problems stay closed. A new fault opens a new problem.' };
  }
}
