import { useMemo, useState } from 'react';
import { BusinessReviewDialog } from '../components/DecisionDialog';
import { ArrowRight, ChevronRight, MapPin, Wrench, Eye, X, Map as MapIcon, AlertTriangle, CircleHelp, ClipboardList, CheckCircle2 } from 'lucide-react';
import { useStore } from '../state/store';
import { useViews } from '../state/selectors';
import { NETWORK, ZONES, AREAS } from '../data/seed';
import { VERY_STALE_VISIT_DAYS, isRepairOverdue, isActive, needsDecision, byPriority, PRIORITY_LABEL, PRIORITY_HINT, resolvedThisWeek, type PriorityLevel } from '../data/derive';
import { navigate, setQuery, useRoute } from '../state/router';
import { Card, SimTag, InfoTip } from '../components/ui';
import { CoolerGlyph, coolerSignal } from '../components/CoolerGlyph';
import { CoolerTable } from './Coolers';
import { ZoneMapPreview, type AreaTone } from '../components/ZoneMapPreview';
import type { Zone } from '../data/types';

const nf = new Intl.NumberFormat('en-IN');

/** Overview cards: one short line each; the full rule stays in the queue's info tip and the card's tooltip. */
const PRIO_SHORT: Record<'high' | 'medium' | 'low', string> = {
  high: 'Not cooling, warm 2h+ or repair overdue',
  medium: 'Condition unknown or complaint not checked',
  low: 'Routine inspection or follow-up',
};
const PRIO_ICON = { high: AlertTriangle, medium: CircleHelp, low: ClipboardList } as const;

export function Overview() {
  const { state } = useStore();
  const [moving, setMoving] = useState<string | null>(null);
  const views = useViews();
  const zones: Zone[] = state.zone === 'All' ? ZONES : [state.zone];

  const network = zones.reduce((a, z) => ({ total: a.total + NETWORK[z].total, smart: a.smart + NETWORK[z].smart, basic: a.basic + NETWORK[z].basic }), { total: 0, smart: 0, basic: 0 });

  const m = { total: views.length };

  // One shared priority rule set (derive.ts). Healthy coolers stay out of the queue.
  const { query } = useRoute();
  const prio = (['high', 'medium', 'low'] as const).find((l) => l === query.get('prio')) ?? null;
  const prioritized = useMemo(() => views.filter((v) => v.priority.level).sort(byPriority), [views]);
  const counts = useMemo(() => {
    const n = { high: 0, medium: 0, low: 0 };
    for (const v of prioritized) n[v.priority.level!]++;
    return n;
  }, [prioritized]);
  const inQueue = prio ? prioritized.filter((v) => v.priority.level === prio) : prioritized;
  const QUEUE_ROWS = 5;
  const queue = inQueue.slice(0, QUEUE_ROWS);
  const allCoolersHref = `coolers?priority=${prio ?? 'any'}`;
  // Clicking the selected card again clears the filter. Only the query changes: no scroll jump.
  const pickPrio = (l: PriorityLevel) => setQuery({ prio: prio === l ? null : l }, false);

  // Closed and verified in the last 7 days, in this zone: opens the filtered Problems list.
  const resolvedWeek = useMemo(() => {
    const ids = new Set(views.map((v) => v.cooler.id));
    return state.issues.filter((i) => ids.has(i.coolerId) && resolvedThisWeek(i)).length;
  }, [views, state.issues]);
  const awaitingVer = useMemo(() => {
    const ids = new Set(views.map((v) => v.cooler.id));
    return state.requests.filter((r) => ids.has(r.coolerId) && r.stage === 'awaiting_verification').length;
  }, [views, state.requests]);

  // Problems only the manager can settle: move the cooler or keep it.
  const decisions = useMemo(() => {
    const byId = new Map(views.map((v) => [v.cooler.id, v.cooler]));
    return state.issues.filter((i) => byId.has(i.coolerId) && needsDecision(i, state.requests)).map((i) => ({ i, c: byId.get(i.coolerId)! }));
  }, [views, state.issues, state.requests]);

  // How the repair partner is doing on this zone's open jobs.
  const partners = useMemo(() => {
    const ids = new Set(views.map((v) => v.cooler.id));
    const by = new Map<string, { open: number; late: number; noTime: number }>();
    for (const r of state.requests) {
      if (!isActive(r) || r.actionType !== 'technician' || !ids.has(r.coolerId)) continue;
      const name = r.team.replace(/\s*\(.*\)$/, '');
      const p = by.get(name) ?? { open: 0, late: 0, noTime: 0 };
      p.open++;
      if (isRepairOverdue(r, state.issues.find((i) => i.id === r.issueId))) p.late++;
      if (!r.scheduleConfirmed) p.noTime++;
      by.set(name, p);
    }
    return [...by].map(([name, p]) => ({ name, ...p }));
  }, [views, state.requests, state.issues]);

  const areas = useMemo(() => {
    const list = zones.flatMap((z) => AREAS[z].map((a) => ({ ...a, zone: z })));
    return list.map((a) => {
      const vs = views.filter((v) => v.cooler.area === a.area);
      const avgShare = vs.length ? Math.round(vs.reduce((s, v) => s + v.cooler.share, 0) / vs.length) : 0;
      return {
        ...a,
        count: vs.length,
        smart: vs.filter((v) => v.cooler.type === 'Smart').length,
        high: vs.filter((v) => v.priority.level === 'high').length,
        overdue: vs.filter((v) => v.overdue).length,
        medium: vs.filter((v) => v.priority.level === 'medium').length,
        avgShare,
        avgCases: vs.length ? Math.round(vs.reduce((s, v) => s + v.cooler.casesMonthly, 0) / vs.length) : 0,
        stale: vs.filter((v) => v.cooler.type === 'Basic' && v.visitDays > VERY_STALE_VISIT_DAYS).length,
        low: vs.filter((v) => v.priority.level === 'low').length,
        // Rep visit evidence: the most recent and the oldest visit across the area's coolers.
        lastVisit: vs.length ? Math.min(...vs.map((v) => v.visitDays)) : null,
        oldestVisit: vs.length ? Math.max(...vs.map((v) => v.visitDays)) : null,
      };
    });
  }, [views, zones]);

  // Plain ranking for "where to go first": not cooling and late repairs weigh most, then coolers to check, then old visits.
  const ranked = useMemo(
    () =>
      areas
        .map((a) => ({ ...a, score: a.high * 10 + a.overdue * 5 + a.medium * 3 + a.stale }))
        .filter((a) => a.score > 0)
        .sort((x, y) => y.score - x.score)
        .slice(0, 3),
    [areas],
  );

  // The picked area lives in the URL so Back from the full map keeps it.
  const pickedArea = query.get('zarea');
  const setPickedArea = (a: string) => setQuery({ zarea: a }, false);
  const selArea = ranked.find((a) => a.area === pickedArea)?.area ?? ranked[0]?.area ?? null;
  const mapAreas = useMemo(
    () =>
      areas
        .filter((a) => a.count > 0)
        .map((a) => ({
          area: a.area,
          count: a.count,
          tone: (a.high || a.overdue ? 'high' : a.medium ? 'medium' : a.low ? 'low' : 'none') as AreaTone,
          rank: ranked.findIndex((r) => r.area === a.area) + 1 || undefined,
        })),
    [areas, ranked],
  );
  const days = (n: number) => (n === 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`);

  const netSmartPct = network.total ? Math.round((network.smart / network.total) * 100) : 0;

  const zoneLabel = state.zone === 'All' ? 'All zones' : `${state.zone} zone`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Today in {state.zone === 'All' ? 'all zones' : `${state.zone} zone`}</h1>
          <p className="page-head__sub">
            <span className="nowrap">
              <SimTag>Prototype data</SimTag>
              <InfoTip label="About the prototype dataset">
                {zoneLabel} has {nf.format(network.total)} coolers in the network (simulated aggregate). Counts and queues are calculated from {m.total} demo records: 8 sample records from the brief plus simulated records.
              </InfoTip>
            </span>
          </p>
        </div>
        <div className="page-head__actions">
          <button className="btn btn--primary" onClick={() => navigate('coolers')}>
            See all coolers <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>


      <div className="prio-cards" role="group" aria-label="Filter the priority queue by priority">
        {(['high', 'medium', 'low'] as const).map((l) => {
          const Icon = PRIO_ICON[l];
          return (
            <button key={l} className={`prio-card prio-card--${l} ${prio === l ? 'is-on' : ''}`} aria-pressed={prio === l} onClick={() => pickPrio(l)}
              title={`${PRIORITY_HINT[l]}. ${prio === l ? 'Click to show all priorities.' : 'Click to filter the priority queue.'}`}>
              <span className="prio-card__top">
                <span className="prio-card__icon" aria-hidden><Icon size={16} strokeWidth={2} /></span>
                {PRIORITY_LABEL[l]} priority
                <span className="prio-card__go" aria-hidden>{prio === l ? 'Showing' : 'View'}<ChevronRight size={14} /></span>
              </span>
              <span className="prio-card__row">
                <span className="prio-card__n">{counts[l]}</span>
                <span className="prio-card__unit">{counts[l] === 1 ? 'cooler' : 'coolers'}</span>
              </span>
              <span className="prio-card__hint">{PRIO_SHORT[l]}</span>
            </button>
          );
        })}
        {(
            <button className="prio-card prio-card--resolved" onClick={() => navigate('issues?tab=closed&resolved=week')} aria-label={`Resolved this week: ${resolvedWeek}. Open the list`} data-resolved-week>
              <span className="prio-card__top">
                <span className="prio-card__icon" aria-hidden><CheckCircle2 size={16} strokeWidth={2} /></span>
                Resolved this week
                <span className="prio-card__go" aria-hidden>Open<ChevronRight size={14} /></span>
              </span>
              <span className="prio-card__row">
                <span className="prio-card__n">{resolvedWeek}</span>
                <span className="prio-card__unit">{resolvedWeek === 1 ? 'problem' : 'problems'}</span>
              </span>
              <span className="prio-card__hint">Verified fixed in the last 7 days{awaitingVer > 0 ? ` · ${awaitingVer} awaiting verification` : ''}</span>
            </button>
        )}
      </div>

      {decisions.length > 0 && (
        <Card title="Waiting for your decision" info="Only you can decide these. The service desk does the work after you decide." className="card--flush">
          <ul className="fix-list">
            {decisions.map(({ i, c }) => (
              <li key={i.id} className="decide-row">
                <button className="fix-row" onClick={() => navigate(`issues/${i.id}`)}>
                  <CoolerGlyph kind={coolerSignal(c).kind} state={coolerSignal(c).state} size={24} title={coolerSignal(c).detail} />
                  <span className="fix-row__main">
                    <b>{c.shop}</b>
                    <small>{c.area} · sells only {c.casesMonthly} cases a month · Thanda {c.share}% of the cooler</small>
                  </span>
                  <span className="fix-row__how fix-row__how--verify">{i.category === 'low_sales' ? 'Sales low again' : 'Move this cooler?'}</span>
                </button>
                <span className="decide-row__btns">
                  <button className="btn btn--sm btn--primary" onClick={() => setMoving(i.id)}>Business review…</button>
                </span>
              </li>
            ))}
          </ul>
          {(() => { const d = decisions.find((x) => x.i.id === moving); return d ? <BusinessReviewDialog issue={d.i} cooler={d.c} onClose={() => setMoving(null)} /> : null; })()}
        </Card>
      )}

      <Card
        title="Priority queue"
        info="Proposed prototype rules. High: confirmed not cooling, repair overdue, or repeated failure at a high-selling shop. Medium: no power or silent sensor (cause unknown), basic cooler with an overdue inspection, unchecked complaint. Low: routine inspection or non-urgent follow-up. Sorted by priority, then how long it has waited. Healthy coolers with fresh evidence are not listed."
        actions={
          <span className="pq-actions">
            {prio && <span className="chip">{PRIORITY_LABEL[prio]} only<button onClick={() => pickPrio(prio)} aria-label="Clear priority filter"><X size={12} /></button></span>}
            <span className="pq-count">{inQueue.length} need attention</span>
          </span>
        }
        className="card--flush"
      >
        {queue.length === 0 ? (
          <p className="pq-empty">{prio ? `No ${PRIORITY_LABEL[prio].toLowerCase()} priority coolers in ${zoneLabel.toLowerCase()}.` : 'Nothing needs attention. Every cooler has fresh evidence.'}</p>
        ) : (
          <CoolerTable rows={queue} label="Priority queue" />
        )}
        <div className="pq__foot">
          <span className="muted">{inQueue.length > QUEUE_ROWS ? `Top ${QUEUE_ROWS} of ${inQueue.length}` : `${inQueue.length} in the queue`}</span>
          <button className="link-btn" onClick={() => navigate(allCoolersHref)} data-view-all-coolers>View all coolers <ArrowRight size={14} aria-hidden /></button>
        </div>
      </Card>

      <Card
        title="Zone map"
        info="Where to go first. Areas with the most high-priority coolers come first, then late repairs, then medium priority, then no-sensor coolers not visited in 30 days. Markers are approximate area centres, not shop addresses."
        actions={
          <button className="btn btn--ghost btn--sm" onClick={() => navigate(`coolers?view=map${selArea ? `&area=${encodeURIComponent(selArea)}` : ''}`)} data-view-full-map>
            <MapIcon size={14} aria-hidden /> View full map
          </button>
        }
        className="card--flush zone-card"
      >
        <div className="zone">
          <div className="zone__map">
            <ZoneMapPreview areas={mapAreas} selected={selArea} onSelect={(a) => ranked.some((r) => r.area === a) ? setPickedArea(a) : navigate(`coolers?view=map&area=${encodeURIComponent(a)}`)} />
            <div className="zone__legend" aria-label="Map legend">
              <span><i className="zmap-dot zmap-dot--high" />High</span>
              <span><i className="zmap-dot zmap-dot--medium" />Medium</span>
              <span><i className="zmap-dot zmap-dot--low" />Low</span>
              <span><i className="zmap-dot zmap-dot--none" />No action</span>
              <span className="zone__approx">Approximate area locations</span>
            </div>
          </div>
          <div className="zone__side">
            <p className="zone__kicker">Top priority areas</p>
            {ranked.length === 0 ? (
              <p className="pq-empty">No area needs a visit right now.</p>
            ) : (
              <ol className="zone__list" role="listbox" aria-label="Top priority areas">
                {ranked.map((a, i) => {
                  const on = a.area === selArea;
                  return (
                    <li key={a.area}>
                      <button className={`zone__row ${on ? 'is-on' : ''}`} role="option" aria-selected={on} onClick={() => setPickedArea(a.area)} data-zone-area={a.area}>
                        <span className={`goto__n ${i === 0 ? 'is-first' : ''}`} aria-hidden>{i + 1}</span>
                        <span className="zone__main">
                          <b><MapPin size={14} aria-hidden /> {a.area}</b>
                          <small>{a.city} · Rep {a.rep} · {a.count} coolers</small>
                          <span className="goto__facts">
                            {a.high > 0 && <span className="goto__fact goto__fact--red">{a.high} high priority</span>}
                            {a.overdue > 0 && <span className="goto__fact goto__fact--red">{a.overdue} repair late</span>}
                            {a.medium > 0 && <span className="goto__fact goto__fact--amber">{a.medium} medium</span>}
                            {a.stale > 0 && <span className="goto__fact">{a.stale} not visited 30+ days</span>}
                          </span>
                          {a.lastVisit !== null && (
                            <small className="zone__evidence">Last rep visit {days(a.lastVisit)} · oldest {days(a.oldestVisit!)}</small>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {selArea && (
              <button className="btn btn--sm zone__open" onClick={() => navigate(`coolers?view=map&area=${encodeURIComponent(selArea)}`)} data-open-area>
                Open {selArea} on the map <ChevronRight size={14} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </Card>

      {partners.length > 0 && (
        <Card title="Repair partner" info="Technician jobs open in this zone. Late means the cooler has waited more than 2 days." className="card--flush partner-card">
          <ul className="partner-list">
            {partners.map((p) => (
              <li key={p.name}>
                <button className="partner-row" onClick={() => navigate('coolers?cond=warm')}>
                  <Wrench size={16} aria-hidden className="muted" />
                  <b>{p.name}</b>
                  <span>{p.open} open</span>
                  <span className={p.late ? 'text-critical' : 'muted'}>{p.late} late</span>
                  <span className={p.noTime ? 'text-warning' : 'muted'}>{p.noTime} no visit time</span>
                  <ChevronRight size={16} aria-hidden className="muted" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="see-line">
        <Eye size={14} aria-hidden /> We see {netSmartPct}% of your {nf.format(network.total)} coolers live (they have a sensor). The rest we only know when a rep visits.{' '}
        <button className="link-btn" onClick={() => navigate('coolers?cond=unknown')}>See the ones we can't see</button>
      </p>
    </div>
  );
}
