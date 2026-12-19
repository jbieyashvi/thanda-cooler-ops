import type { ReactNode } from 'react';
import { Eye, Headset, ArrowRight } from 'lucide-react';
import { useStore } from '../state/store';
import type { Role } from '../data/types';

/** Where each role lands, and which pages it has in the sidebar. */
export const ROLE_HOME: Record<Role, string> = { manager: 'overview', desk: 'issues' };
export const ROLE_NAV: Record<Role, string[]> = {
  manager: ['overview', 'coolers', 'issues', 'requests'],
  desk: ['issues', 'requests', 'field', 'coolers'],
};

const BANNER: Record<Role, { title: string; can: string; not: string }> = {
  manager: {
    title: 'You are the Zonal Manager',
    can: 'You see which coolers are not cooling, which repairs are late, and which area to look at first.',
    not: 'Service desk gives the work to a technician or rep, and closes it.',
  },
  desk: {
    title: 'You are the Service Desk',
    can: 'You give each problem to a technician or rep, chase them for a visit time, and close it when the cooler is cold.',
    not: 'The manager watches the zone; you do the work.',
  },
};

export function RoleBanner() {
  const { state } = useStore();
  const b = BANNER[state.role];
  const Icon = state.role === 'manager' ? Eye : Headset;
  return (
    <div className={`role-banner role-banner--${state.role}`} role="note" aria-label={b.title}>
      <Icon size={16} aria-hidden className="role-banner__icon" />
      <p>
        <b>{b.title}.</b> {b.can} <span className="role-banner__not">{b.not}</span>
      </p>
    </div>
  );
}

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
