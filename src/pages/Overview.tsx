import { useMemo, useState } from 'react';
import { DecisionDialog } from '../components/DecisionDialog';
import { ArrowRight, ChevronRight, MapPin, Wrench, Eye, X } from 'lucide-react';
import { useStore } from '../state/store';
import { NextChip, nextStep } from '../components/NextChip';
import { useViews } from '../state/selectors';
import { NETWORK, ZONES, AREAS } from '../data/seed';
import { VERY_STALE_VISIT_DAYS, isRepairOverdue, isActive, needsDecision, byPriority, coolerNow, PRIORITY_LABEL, PRIORITY_HINT, type PriorityLevel } from '../data/derive';
import { navigate, setQuery, useRoute } from '../state/router';
import { Card, SimTag, InfoTip, PriorityBadge } from '../components/ui';
import { CoolerGlyph, coolerSignal } from '../components/CoolerGlyph';
import type { Zone } from '../data/types';

const nf = new Intl.NumberFormat('en-IN');

export function Overview() {
  const { state, dispatch, toast } = useStore();
  const [moving, setMoving] = useState<string | null>(null);
  const views = useViews();
  const zones: Zone[] = state.zone === 'All' ? ZONES : [state.zone];

  const network = zones.reduce((a, z) => ({ total: a.total + NETWORK[z].total, smart: a.smart + NETWORK[z].smart, basic: a.basic + NETWORK[z].basic }), { total: 0, smart: 0, basic: 0 });

  const m = { total: views.length };

  // One shared priority rule set (derive.ts). Healthy coolers stay out of the queue.
  const { query } = useRoute();
  const prio = (['high', 'medium', 'low'] as const).find((l) => l === query.get('prio')) ?? null;
  const [showAll, setShowAll] = useState(false);
  const prioritized = useMemo(() => views.filter((v) => v.priority.level).sort(byPriority), [views]);
  const counts = useMemo(() => {
    const n = { high: 0, medium: 0, low: 0 };
    for (const v of prioritized) n[v.priority.level!]++;
    return n;
  }, [prioritized]);
  const inQueue = prio ? prioritized.filter((v) => v.priority.level === prio) : prioritized;
  const QUEUE_ROWS = 8;
  const queue = showAll ? inQueue : inQueue.slice(0, QUEUE_ROWS);
  // Clicking the selected card again clears the filter. Only the query changes: no scroll jump.
  const pickPrio = (l: PriorityLevel) => { setShowAll(false); setQuery({ prio: prio === l ? null : l }, false); };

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
        {(['high', 'medium', 'low'] as const).map((l) => (
          <button key={l} className={`prio-card prio-card--${l} ${prio === l ? 'is-on' : ''}`} aria-pressed={prio === l} onClick={() => pickPrio(l)}>
            <span className="prio-card__top"><i aria-hidden />{PRIORITY_LABEL[l]} priority</span>
            <span className="prio-card__n">{counts[l]}</span>
            <span className="prio-card__hint">{PRIORITY_HINT[l]}</span>
          </button>
        ))}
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
                  <button className="btn btn--sm btn--primary" onClick={() => setMoving(i.id)}>Move it…</button>
                  <button className="btn btn--sm" onClick={() => { dispatch({ type: 'MANAGER_ASK', issueId: i.id, kind: 'keep' }); toast('Cooler stays at this shop', 'success'); }}>Keep it</button>
                </span>
              </li>
            ))}
          </ul>
          {(() => { const d = decisions.find((x) => x.i.id === moving); return d ? <DecisionDialog kind="move" issue={d.i} cooler={d.c} onClose={() => setMoving(null)} /> : null; })()}
        </Card>
      )}

      <Card
        title="Priority queue"
        info="Proposed prototype rules. High: confirmed not cooling, repair overdue, or repeated failure at a high-selling shop. Medium: no power or silent sensor (cause unknown), basic cooler with an overdue inspection, unchecked complaint. Low: routine inspection or non-urgent follow-up. Sorted by priority, then how long it has waited. Healthy coolers with fresh evidence are not listed."
        actions={
          <span className="pq-actions">
            {prio && <span className="chip">{PRIORITY_LABEL[prio]} only<button onClick={() => pickPrio(prio)} aria-label="Clear priority filter"><X size={12} /></button></span>}
            <button className="btn btn--ghost btn--sm" onClick={() => navigate(`coolers${prio ? `?priority=${prio}` : '?priority=any'}`)}>Open in Coolers <ChevronRight size={14} aria-hidden /></button>
          </span>
        }
        className="card--flush"
      >
        {queue.length === 0 ? (
          <p className="pq-empty">{prio ? `No ${PRIORITY_LABEL[prio].toLowerCase()} priority coolers in ${zoneLabel.toLowerCase()}.` : 'Nothing needs attention. Every cooler has fresh evidence.'}</p>
        ) : (
          <div className="pq" role="table" aria-label="Priority queue">
            <div className="pq__head" role="row">
              <span role="columnheader">Cooler</span>
              <span role="columnheader">Priority</span>
              <span role="columnheader">Why</span>
              <span role="columnheader">Condition now</span>
              <span role="columnheader">Next action</span>
            </div>
            {queue.map((v) => {
              const now = coolerNow(v.cooler);
              const sig = coolerSignal(v.cooler);
              const open = query.get('cooler') === v.cooler.id;
              return (
                <button key={v.cooler.id} role="row" className={`pq__row ${open ? 'is-selected' : ''}`} onClick={() => setQuery({ cooler: v.cooler.id, panel: null }, false)} aria-label={`${v.cooler.shop}, ${v.cooler.id}. ${v.priority.level} priority: ${v.priority.reason}`}>
                  <span role="cell" className="pq__cooler"><CoolerGlyph kind={sig.kind} state={sig.state} size={26} title={sig.detail} /><span className="pq__who"><b>{v.cooler.shop}</b><small className="mono">{v.cooler.id}</small></span></span>
                  <span role="cell"><PriorityBadge level={v.priority.level} /></span>
                  <span role="cell" className="pq__why">{v.priority.reason}</span>
                  <span role="cell" className={`pq__cond pq__cond--${now.tone}`}>{now.text.replace(/\.$/, '')}</span>
                  <span role="cell" className="pq__next"><NextChip step={nextStep(v.issue, v.cooler, state.requests, state.role, true)} /></span>
                </button>
              );
            })}
          </div>
        )}
        {inQueue.length > QUEUE_ROWS && (
          <div className="pq__more">
            <button className="link-btn" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Show fewer' : `Show all ${inQueue.length}`}</button>
          </div>
        )}
      </Card>

      {ranked.length > 0 && (
        <Card title="Where to go first" info="Areas with the most high-priority coolers come first, then late repairs, then medium priority, then no-sensor coolers not visited in 30 days." className="card--flush">
          <ol className="goto">
            {ranked.map((a, i) => (
              <li key={a.area}>
                <button className="goto__row" onClick={() => navigate(`coolers?area=${encodeURIComponent(a.area)}`)}>
                  <span className={`goto__n ${i === 0 ? 'is-first' : ''}`} aria-hidden>{i + 1}</span>
                  <span className="goto__main">
                    <b><MapPin size={14} aria-hidden /> {a.area}</b>
                    <small>{a.city} · Rep {a.rep}</small>
                  </span>
                  <span className="goto__facts">
                    {a.high > 0 && <span className="goto__fact goto__fact--red">{a.high} high priority</span>}
                    {a.overdue > 0 && <span className="goto__fact goto__fact--red">{a.overdue} repair late</span>}
                    {a.medium > 0 && <span className="goto__fact goto__fact--amber">{a.medium} medium</span>}
                    {a.stale > 0 && <span className="goto__fact">{a.stale} not visited 30+ days</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden className="muted" />
                </button>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {partners.length > 0 && (
        <Card title="Repair partner" info="Technician jobs open in this zone. Late means the cooler has waited more than 2 days." className="card--flush">
          <ul className="partner-list">
            {partners.map((p) => (
              <li key={p.name}>
                <button className="partner-row" onClick={() => navigate('coolers?attention=confirmed')}>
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
        <button className="link-btn" onClick={() => navigate('coolers?attention=unknown')}>See the ones we can't see</button>
      </p>
    </div>
  );
}
