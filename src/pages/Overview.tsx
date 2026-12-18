import { useMemo } from 'react';
import { ArrowRight, Refrigerator, AlertTriangle, Clock, HelpCircle, Radio, WifiOff, CalendarClock, ChevronRight } from 'lucide-react';
import { useStore } from '../state/store';
import { useViews } from '../state/selectors';
import { NETWORK, ZONES, AREAS } from '../data/seed';
import { DATA_AS_OF, fmtDateYear, fmtTime, fmtDate, daysSince } from '../data/time';
import { VERY_STALE_VISIT_DAYS } from '../data/derive';
import { navigate } from '../state/router';
import { Card, ConditionBadge, SimTag, TierBadge, Callout } from '../components/ui';
import type { Zone } from '../data/types';

const nf = new Intl.NumberFormat('en-IN');

export function Overview() {
  const { state } = useStore();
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
      overdue: views.filter((v) => v.overdue).length,
      verify: views.filter((v) => v.tier === 'verify').length,
      cooling: smart.filter((v) => v.cooler.condition === 'cooling').length,
    };
  }, [views]);

  const queue = [...views].filter((v) => v.tier !== 'none').sort((a, b) => b.score - a.score).slice(0, 6);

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
        stale: vs.filter((v) => v.cooler.type === 'Basic' && v.visitDays > VERY_STALE_VISIT_DAYS).length,
      };
    });
  }, [views, zones]);

  const smartPct = m.total ? Math.round((m.smart / m.total) * 100) : 0;
  const zoneLabel = state.zone === 'All' ? 'All zones' : `${state.zone} zone`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Zone overview</h1>
          <p className="page-head__sub">
            {zoneLabel} · Data as of {fmtDateYear(DATA_AS_OF)}, {fmtTime(DATA_AS_OF)} IST
          </p>
        </div>
        <div className="page-head__actions">
          <button className="btn btn--primary" onClick={() => navigate('coolers')}>
            View attention queue <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>

      <div className="dataset-note">
        <SimTag>Prototype dataset</SimTag>
        <span>
          {zoneLabel} has <strong>{nf.format(network.total)}</strong> coolers in the network (simulated aggregate). Counts and queues below are calculated from{' '}
          <strong>{m.total}</strong> demo records — 8 sample records from the brief plus simulated records.
        </span>
      </div>

      <Card
        title="Monitoring coverage"
        subtitle="What we can see live, and what we only know from the last rep visit."
        className="coverage"
      >
        <div className="coverage__bar" role="img" aria-label={`${smartPct}% smart coolers with live data, ${100 - smartPct}% basic coolers with no live data`}>
          <span className="coverage__seg coverage__seg--smart" style={{ width: `${smartPct}%` }} />
          <span className="coverage__seg coverage__seg--basic" style={{ width: `${100 - smartPct}%` }} />
        </div>
        <div className="coverage__grid">
          <div className="coverage__item">
            <span className="legend legend--smart" aria-hidden />
            <div>
              <div className="coverage__label"><Radio size={14} aria-hidden /> Smart coolers</div>
              <div className="coverage__value">{nf.format(network.smart)} <span className="muted">({smartPct}%)</span></div>
              <div className="coverage__hint">Report temperature, door and power every 15 min · {m.smart} in demo, {m.cooling} cooling</div>
            </div>
          </div>
          <div className="coverage__item">
            <span className="legend legend--basic" aria-hidden />
            <div>
              <div className="coverage__label"><HelpCircle size={14} aria-hidden /> Basic coolers</div>
              <div className="coverage__value">{nf.format(network.basic)} <span className="muted">({100 - smartPct}%)</span></div>
              <div className="coverage__hint">No sensor · condition known only at rep visits · {m.basic} in demo</div>
            </div>
          </div>
          <div className="coverage__item">
            <span className="legend legend--none" aria-hidden />
            <div>
              <div className="coverage__label"><WifiOff size={14} aria-hidden /> No live data right now</div>
              <div className="coverage__value">{m.basic + m.noSignal} <span className="muted">of {m.total} demo coolers</span></div>
              <div className="coverage__hint">{m.basic} basic + {m.noSignal} smart with no signal or no power</div>
            </div>
          </div>
          <div className="coverage__item">
            <span className="legend legend--visit" aria-hidden />
            <div>
              <div className="coverage__label"><CalendarClock size={14} aria-hidden /> Last verified</div>
              <div className="coverage__value">{m.median} days <span className="muted">median since rep visit</span></div>
              <div className="coverage__hint">
                Oldest: {m.oldest ? `${m.oldest.cooler.shop}, ${fmtDate(m.oldest.cooler.lastVisit)}` : '—'} · {m.staleBasic} basic not visited in 30+ days
              </div>
            </div>
          </div>
        </div>
        <Callout tone="neutral">
          Working status is only confirmed for smart coolers that are reporting. Basic cooler condition is <strong>unknown</strong> between visits, so this page does not report a “% working” figure.
        </Callout>
      </Card>

      <div className="metrics">
        <Metric
          icon={<Refrigerator size={16} />}
          label="Total coolers"
          value={m.total}
          hint={`In demo dataset · ${nf.format(network.total)} in network`}
          onClick={() => navigate('coolers?attention=all')}
          cta="View all coolers"
        />
        <Metric
          tone="critical"
          icon={<AlertTriangle size={16} />}
          label="Confirmed issues"
          value={m.confirmed}
          hint="Sensor or verified report of a cooling fault"
          onClick={() => navigate('coolers?attention=confirmed')}
          cta="Filter queue"
        />
        <Metric
          tone="critical"
          icon={<Clock size={16} />}
          label="Repairs overdue"
          value={m.overdue}
          hint="Open longer than the 48-hour target"
          onClick={() => navigate('coolers?attention=overdue')}
          cta="Filter queue"
        />
        <Metric
          tone="warning"
          icon={<HelpCircle size={16} />}
          label="Needs verification"
          value={m.verify}
          hint="Unknown, suspected or commercial concerns"
          onClick={() => navigate('coolers?attention=verify')}
          cta="Filter queue"
        />
      </div>

      <div className="grid-2">
        <Card
          title="Attention queue"
          subtitle="Highest priority first. Confirmed issues before verification needs."
          actions={<button className="btn btn--ghost btn--sm" onClick={() => navigate('coolers')}>View attention queue <ChevronRight size={14} aria-hidden /></button>}
          className="card--flush"
        >
          <ul className="mini-queue">
            {queue.map((v) => (
              <li key={v.cooler.id}>
                <button className="mini-queue__row" onClick={() => navigate(`coolers?cooler=${v.cooler.id}`)}>
                  <span className={`prio-dot prio-dot--${v.tier}`} aria-hidden />
                  <span className="mini-queue__main">
                    <span className="mini-queue__shop">{v.cooler.shop}</span>
                    <span className="mini-queue__meta">{v.cooler.id} · {v.cooler.area} · {v.cooler.type}{v.cooler.simulated ? ' · simulated' : ''}</span>
                  </span>
                  <span className="mini-queue__tier"><ConditionBadge c={v.cooler} /><TierBadge tier={v.tier} overdue={v.overdue} /></span>
                  <span className="mini-queue__next">{v.nextAction}</span>
                  <ChevronRight size={16} aria-hidden className="muted" />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Area breakdown" subtitle="Demo records by area. Thanda share is the average at last rep visit." className="card--flush">
          <div className="table-wrap">
            <table className="table table--compact">
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  <th scope="col" className="num">Coolers</th>
                  <th scope="col" className="num">Confirmed</th>
                  <th scope="col" className="num">Overdue</th>
                  <th scope="col" className="num">Verify</th>
                  <th scope="col" className="num">Avg share</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => (
                  <tr key={a.area} className="row-link" onClick={() => navigate(`coolers?area=${encodeURIComponent(a.area)}`)}>
                    <td>
                      <a href={`#/coolers?area=${encodeURIComponent(a.area)}`} onClick={(e) => e.stopPropagation()} className="cell-link">{a.area}</a>
                      <div className="cell-sub">{a.city}{state.zone === 'All' ? ` · ${a.zone}` : ''} · {a.smart} smart</div>
                    </td>
                    <td className="num">{a.count}</td>
                    <td className="num">{a.confirmed ? <span className="num-flag num-flag--critical">{a.confirmed}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.overdue ? <span className="num-flag num-flag--critical">{a.overdue}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.verify ? <span className="num-flag num-flag--warning">{a.verify}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.avgShare}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="card__foot-note">Last verified dates vary by cooler — share figures can be up to {Math.max(...views.map((v) => daysSince(v.cooler.lastVisit)))} days old.</p>
        </Card>
      </div>
    </div>
  );
}

function Metric({ icon, label, value, hint, onClick, tone, cta }: { icon: React.ReactNode; label: string; value: number; hint: string; onClick: () => void; tone?: 'critical' | 'warning'; cta: string }) {
  return (
    <button className={`metric ${tone ? `metric--${tone}` : ''}`} onClick={onClick}>
      <span className="metric__label">
        <span className="metric__icon" aria-hidden>{icon}</span>
        {label}
      </span>
      <span className="metric__value">{value}</span>
      <span className="metric__hint">{hint}</span>
      <span className="metric__cta">{cta} <ArrowRight size={13} aria-hidden /></span>
    </button>
  );
}
