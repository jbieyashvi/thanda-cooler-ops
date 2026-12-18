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
      return { kind: 'smart', state: 'offline', label: 'Smart · offline', detail: `Smart cooler, not reporting${c.lastSignal ? ` · last signal ${fmtAgo(c.lastSignal)}` : ''}` };
    if (c.condition === 'switched_off')
      return { kind: 'smart', state: 'unknown', label: 'Smart · no power', detail: `Smart cooler without power · cooling unknown${c.hoursNoPower ? ` for ${c.hoursNoPower}h` : ''}` };
    return { kind: 'smart', state: 'live', label: 'Smart · live', detail: `Smart cooler reporting every 15 min${c.lastSignal ? ` · last reading ${fmtAgo(c.lastSignal)}` : ''}` };
  }
  const verified = lastVerified(c);
  const stale = daysSince(verified) > VERY_STALE_VISIT_DAYS;
  return {
    kind: 'basic',
    state: stale ? 'stale' : 'checked',
    label: `Basic · checked ${fmtDate(verified)}`,
    detail: `Basic cooler, no sensor · last verified by a rep on ${fmtDate(verified)}${stale ? ' (over 30 days ago)' : ''}`,
  };
}

/** Last time a person verified a basic cooler: the later of the last inspection and the last rep visit. */
export function lastVerified(c: Cooler) {
  const insp = c.lastInspection?.syncedAt ?? c.lastInspection?.at;
  return insp && insp > c.lastVisit ? insp : c.lastVisit;
}

export function CoolerGlyph({ kind, state, size = 20, title }: { kind: 'smart' | 'basic'; state: GlyphState; size?: number; title?: string }) {
  const w = Math.round((size * 22) / 28);
  return (
    <svg
      className={`cglyph cglyph--${kind} cglyph--${state}`}
      width={w}
      height={size}
      viewBox="0 0 22 28"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {/* cabinet */}
      <rect className="cglyph__body" x="1.5" y="2.5" width="15" height="22.5" rx="2.4" />
      {/* brand canopy */}
      <path className="cglyph__canopy" d="M3.9 2.5h10.2a2.4 2.4 0 0 1 2.4 2.4v1.6h-15V4.9a2.4 2.4 0 0 1 2.4-2.4z" />
      {/* glass door + shelves */}
      <rect className="cglyph__glass" x="3.7" y="8.5" width="10.6" height="14.2" rx="0.9" />
      <path className="cglyph__shelf" d="M3.7 13.2h10.6M3.7 17.9h10.6" />
      <path className="cglyph__handle" d="M12.6 10.6v3.2" />
      {/* feet */}
      <path className="cglyph__feet" d="M4.4 25v1.6M13.6 25v1.6" />

      {kind === 'smart' ? (
        <g className="cglyph__sensor">
          <circle className="cglyph__halo" cx="17.4" cy="4.6" r="4.4" />
          <circle className="cglyph__dot" cx="17.4" cy="4.6" r="2.7" />
          {state === 'offline' && <path className="cglyph__slash" d="M15.5 6.5l3.8-3.8" />}
        </g>
      ) : (
        <g className="cglyph__inspect">
          <rect className="cglyph__tag" x="12.2" y="17.8" width="8.6" height="8.6" rx="2" />
          {state === 'checked' ? <path className="cglyph__tick" d="M14.4 22.2l1.6 1.6 2.8-3" /> : <path className="cglyph__tick" d="M14.6 22.1h4" />}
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
