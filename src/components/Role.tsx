import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../state/store';
import type { Role } from '../data/types';

/** Where each role lands, and which pages it has in the sidebar. */
export const ROLE_HOME: Record<Role, string> = { manager: 'overview', desk: 'issues' };
export const ROLE_NAV: Record<Role, string[]> = {
  manager: ['overview', 'coolers', 'issues', 'requests'],
  desk: ['issues', 'requests', 'field', 'coolers'],
};

/** Actions that only the Service desk does. A manager sees who does it, and can switch to try it. */
export function DeskOnly({ children, what }: { children: ReactNode; what: string }) {
  const { state, dispatch, toast } = useStore();
  if (state.role === 'desk') return <>{children}</>;
  return (
    <span className="desk-only">
      <span className="desk-only__note">Service desk will {what}</span>
      <button
        className="btn btn--sm"
        onClick={() => {
          dispatch({ type: 'SET_ROLE', role: 'desk' });
          toast('Now you are the Service desk', 'info');
        }}
      >
        Switch to Service desk <ArrowRight size={14} aria-hidden />
      </button>
    </span>
  );
}
