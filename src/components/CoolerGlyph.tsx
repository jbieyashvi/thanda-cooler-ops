import type { Cooler } from '../data/types';
import { daysSince, fmtAgo, fmtDate } from '../data/time';
import { VERY_STALE_VISIT_DAYS } from '../data/derive';

/**
 * Visual identity for Thanda's two monitoring models.
 * Smart: same cooler outline + a sensor dot (cobalt when live).
 * Basic: same outline, muted, + a field-inspection mark. Never shows a live reading.
 */
export type GlyphState = 'live' | 'offline' | 'unknown' | 'checked' | 'stale';

export interface CoolerSignal {
  kind: 'smart' | 'basic';
  state: GlyphState;
  /** Short label, e.g. "Smart · live" or "Basic · checked 12 Dec". */
  label: string;
  /** Longer description for titles / screen readers. */
  detail: string;
}

export function coolerSignal(c: Cooler): CoolerSignal {
  if (c.type === 'Smart') {
    if (c.condition === 'no_signal')
      return { kind: 'smart', state: 'offline', label: 'Sensor not sending', detail: `Has a sensor, but it is not sending${c.lastSignal ? ` · last signal ${fmtAgo(c.lastSignal)}` : ''}` };
    if (c.condition === 'switched_off')
      return { kind: 'smart', state: 'unknown', label: 'Sensor · no power', detail: `Has a sensor, but no power · can't tell if cooling${c.hoursNoPower ? ` for ${c.hoursNoPower}h` : ''}` };
    return { kind: 'smart', state: 'live', label: 'Sensor working', detail: `Sensor sends a reading every 15 min${c.lastSignal ? ` · last reading ${fmtAgo(c.lastSignal)}` : ''}` };
  }
  const verified = lastVerified(c);
  const stale = daysSince(verified) > VERY_STALE_VISIT_DAYS;
  return {
    kind: 'basic',
    state: stale ? 'stale' : 'checked',
    label: `No sensor · rep checked ${fmtDate(verified)}`,
    detail: `No sensor · rep last checked it on ${fmtDate(verified)}${stale ? ' (over 30 days ago)' : ''}`,
  };
}

/** Last time a person verified a basic cooler: the later of the last inspection and the last rep visit. */
export function lastVerified(c: Cooler) {
  const insp = c.lastInspection?.syncedAt ?? c.lastInspection?.at;
  return insp && insp > c.lastVisit ? insp : c.lastVisit;
}

export function CoolerGlyph({ kind, state, size = 20, title }: { kind: 'smart' | 'basic'; state: GlyphState; size?: number; title?: string }) {
  const w = Math.round((size * 24) / 28);
  const smart = kind === 'smart';
  return (
    <svg
      className={`cglyph cglyph--${kind} cglyph--${state}`}
      width={w}
      height={size}
      viewBox="0 0 24 28"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {/* cabinet: identical silhouette for both models */}
      <rect className="cglyph__body" x="1.5" y="3" width="15" height="22" rx="2.4" />
      {smart ? (
        <>
          {/* Smart: solid cobalt header with a digital readout, always (even offline) */}
          <path className="cglyph__canopy" d="M3.9 3h10.2a2.4 2.4 0 0 1 2.4 2.4V8.6h-15V5.4A2.4 2.4 0 0 1 3.9 3z" />
          <rect className="cglyph__display" x="3.8" y="4.9" width="5.4" height="1.9" rx="0.6" />
        </>
      ) : (
        /* Basic: plain outlined header, no electronics */
        <path className="cglyph__canopy" d="M1.5 8.6h15" />
      )}
      <rect className="cglyph__glass" x="3.7" y="10.3" width="10.6" height="12.6" rx="0.9" />
      <path className="cglyph__shelf" d="M3.7 14.5h10.6M3.7 18.7h10.6" />
      <path className="cglyph__feet" d="M4.4 25v1.6M13.6 25v1.6" />

      {smart ? (
        <g className="cglyph__sensor">
          <circle className="cglyph__halo" cx="18.2" cy="5.6" r="5.6" />
          <circle className="cglyph__dot" cx="18.2" cy="5.6" r="4.3" />
          {state === 'unknown' ? (
            <path className="cglyph__bolt" d="M18.9 2.9l-2.3 3.4h1.6l-.8 2.6 2.4-3.6h-1.6z" />
          ) : (
            <>
              <path className="cglyph__wave" d="M15.9 5.2q2.3-2 4.6 0M17.1 6.5q1.1-.9 2.2 0" />
              <circle className="cglyph__wave-dot" cx="18.2" cy="7.8" r="0.75" />
            </>
          )}
          {state === 'offline' && <path className="cglyph__slash" d="M15.3 8.5l5.8-5.8" />}
        </g>
      ) : (
        <g className="cglyph__inspect">
          {/* clipboard = verified by a person on a visit */}
          <rect className="cglyph__tag" x="13.2" y="16.4" width="9.3" height="10.6" rx="1.6" />
          <rect className="cglyph__clip" x="15.8" y="15.4" width="4.1" height="2.2" rx="0.7" />
          {state === 'checked' ? <path className="cglyph__tick" d="M15.4 22l1.6 1.6 2.9-3.1" /> : <path className="cglyph__tick" d="M15.6 21.9h4.5" />}
        </g>
      )}
    </svg>
  );
}

/** Glyph + short label, for table sub-lines and headers. */
export function CoolerTag({ c, size = 14, label }: { c: Cooler; size?: number; label?: string }) {
  const s = coolerSignal(c);
  return (
    <span className={`ctag ctag--${s.kind} ctag--${s.state}`} title={s.detail}>
      <CoolerGlyph kind={s.kind} state={s.state} size={size} />
      <span className="ctag__label">{label ?? s.label}</span>
    </span>
  );
}
