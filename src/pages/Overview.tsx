import { useMemo, useState } from 'react';
import { DecisionDialog } from '../components/DecisionDialog';
import { ArrowRight, AlertTriangle, Clock, HelpCircle, ChevronRight, MapPin, Wrench, Eye } from 'lucide-react';
import { useStore } from '../state/store';
import { NextChip, nextStep } from '../components/NextChip';
import { useViews } from '../state/selectors';
import { NETWORK, ZONES, AREAS } from '../data/seed';
import { fmtDaysAgo } from '../data/time';
import { VERY_STALE_VISIT_DAYS, issueAgeHours, isRepairOverdue, isActive, needsDecision } from '../data/derive';
import type { CoolerView } from '../data/derive';
import { navigate } from '../state/router';
import { Card, SimTag, InfoTip } from '../components/ui';
import type { Zone } from '../data/types';

const nf = new Intl.NumberFormat('en-IN');

export function Overview() {
  const { state, dispatch, toast } = useStore();
  const [moving, setMoving] = useState<string | null>(null);
  const views = useViews();
  const zones: Zone[] = state.zone === 'All' ? ZONES : [state.zone];

  const network = zones.reduce((a, z) => ({ total: a.total + NETWORK[z].total, smart: a.smart + NETWORK[z].smart, basic: a.basic + NETWORK[z].basic }), { total: 0, smart: 0, basic: 0 });

  const m = useMemo(() => {
    const smart = views.filter((v) => v.cooler.type === 'Smart');
    const basic = views.filter((v) => v.cooler.type === 'Basic');
    const noSignal = smart.filter((v) => v.cooler.condition === 'no_signal' || v.cooler.condition === 'switched_off').length;
    const staleBasic = basic.filter((v) => v.visitDays > VERY_STALE_VISIT_DAYS).length;
    const visits = [...views].map((v) => v.visitDays).sort((a, b) => a - b);
    const median = visits.length ? visits[Math.floor(visits.length / 2)] : 0;
    const oldest = views.reduce((a, v) => (v.visitDays > a.visitDays ? v : a), views[0]);
    return {
      total: views.length,
      smart: smart.length,
      basic: basic.length,
      noSignal,
      staleBasic,
      median,
      oldest,
      confirmed: views.filter((v) => v.tier === 'confirmed').length,
      faults: views.filter((v) => v.tier === 'confirmed' && v.issue?.diagnosis?.status === 'confirmed').length,
      overdue: views.filter((v) => v.overdue).length,
      verify: views.filter((v) => v.tier === 'verify').length,
      cooling: smart.filter((v) => v.cooler.condition === 'cooling').length,
    };
  }, [views]);

  // Not cooling first, late repairs first, then the shops that sell the most.
  const queue = [...views]
    .filter((v) => v.tier !== 'none')
    .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'confirmed' ? -1 : 1) || Number(b.overdue) - Number(a.overdue) || b.cooler.casesMonthly - a.cooler.casesMonthly)
    .slice(0, 6);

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
        confirmed: vs.filter((v) => v.tier === 'confirmed').length,
        overdue: vs.filter((v) => v.overdue).length,
        verify: vs.filter((v) => v.tier === 'verify').length,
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
        .map((a) => ({ ...a, score: a.confirmed * 10 + a.overdue * 10 + a.verify * 3 + a.stale }))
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


      <div className="metrics metrics--3">
        <Metric
          tone="critical"
          icon={<AlertTriangle size={16} />}
          label="Not cooling"
          value={m.confirmed}
          hint="Fix these today"
          onClick={() => navigate('coolers?attention=confirmed')}
        />
        <Metric
          tone="critical"
          icon={<Clock size={16} />}
          label="Repair late"
          value={m.overdue}
          hint="Waiting more than 2 days"
          onClick={() => navigate('coolers?attention=overdue')}
        />
        <Metric
          tone="warning"
          icon={<HelpCircle size={16} />}
          label="Need a check"
          value={m.verify}
          hint="We are not sure. Send the rep"
          onClick={() => navigate('coolers?attention=verify')}
        />
      </div>

      {decisions.length > 0 && (
        <Card title="Waiting for your decision" info="Only you can decide these. The service desk does the work after you decide." className="card--flush">
          <ul className="fix-list">
            {decisions.map(({ i, c }) => (
              <li key={i.id} className="decide-row">
                <button className="fix-row" onClick={() => navigate(`issues/${i.id}`)}>
                  <span className="prio-dot prio-dot--verify" aria-hidden />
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
        title="Fix these first"
        info="Not cooling first, then late repairs, then the shops that sell the most."
        actions={<button className="btn btn--ghost btn--sm" onClick={() => navigate('coolers')}>View all <ChevronRight size={14} aria-hidden /></button>}
        className="card--flush"
      >
        <ul className="fix-list">
          {queue.map((v) => (
            <li key={v.cooler.id}>
              <button className="fix-row" onClick={() => navigate(`coolers?cooler=${v.cooler.id}`)}>
                <span className={`prio-dot prio-dot--${v.tier}`} aria-hidden />
                <span className="fix-row__main">
                  <b>{v.cooler.shop}</b>
                  <small>{v.cooler.area} · sells {v.cooler.casesMonthly} cases a month</small>
                </span>
                <span className={`fix-row__how fix-row__how--${v.tier}`}>{howLong(v)}</span>
                <span className="fix-row__next"><NextChip step={nextStep(v.issue, v.cooler, state.requests, state.role, v.tier !== 'none')} /></span>
                <ChevronRight size={16} aria-hidden className="muted" />
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {ranked.length > 0 && (
        <Card title="Where to go first" info="Areas with the most problems come first: coolers not cooling and late repairs, then coolers that need a check, then no-sensor coolers not visited in 30 days." className="card--flush">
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
                    {a.confirmed > 0 && <span className="goto__fact goto__fact--red">{a.confirmed} not cooling</span>}
                    {a.overdue > 0 && <span className="goto__fact goto__fact--red">{a.overdue} repair late</span>}
                    {a.verify > 0 && <span className="goto__fact goto__fact--amber">{a.verify} need a check</span>}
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

function dur(h: number) {
  return h < 48 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`;
}

/** How long the cooler has been like this, in one short phrase. */
function howLong(v: CoolerView) {
  const c = v.cooler;
  if (c.condition === 'too_warm') return `Warm for ${dur(c.hoursAbove8)}`;
  if (v.tier === 'confirmed' && v.issue) return `Not cooling for ${dur(issueAgeHours(v.issue))}`;
  if (c.condition === 'switched_off') return `No power for ${dur(c.hoursNoPower)}`;
  if (c.condition === 'no_signal') return 'Sensor not sending';
  if (v.issue) return `Shop told us ${dur(issueAgeHours(v.issue))} ago`;
  return `Rep visit ${fmtDaysAgo(c.lastVisit)}`;
}

function Metric({ icon, label, value, hint, onClick, tone }: { icon: React.ReactNode; label: string; value: number; hint: string; onClick: () => void; tone?: 'critical' | 'warning' }) {
  return (
    <button className={`metric ${tone ? `metric--${tone}` : ''}`} onClick={onClick} aria-label={`${label}: ${value}. ${hint}. Filter queue`}>
      <span className="metric__label">
        <span className="metric__icon" aria-hidden>{icon}</span>
        {label}
        <ArrowRight size={14} aria-hidden className="metric__arrow" />
      </span>
      <span className="metric__value">{value}</span>
      <span className="metric__hint">{hint}</span>
    </button>
  );
}
