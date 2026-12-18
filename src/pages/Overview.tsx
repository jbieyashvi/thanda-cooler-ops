import { useMemo } from 'react';
import { ArrowRight, AlertTriangle, Clock, HelpCircle, WifiOff, ChevronRight } from 'lucide-react';
import { CoolerGlyph, CoolerTag, lastVerified } from '../components/CoolerGlyph';
import { useStore } from '../state/store';
import { useViews } from '../state/selectors';
import { NETWORK, ZONES, AREAS } from '../data/seed';
import { DATA_AS_OF, fmtDateYear, fmtTime, fmtDate as fmtDateShort, daysSince } from '../data/time';
import { VERY_STALE_VISIT_DAYS } from '../data/derive';
import { navigate } from '../state/router';
import { Card, ConditionBadge, SimTag, InfoTip } from '../components/ui';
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
      faults: views.filter((v) => v.tier === 'confirmed' && v.issue?.diagnosis?.status === 'confirmed').length,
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
        avgCases: vs.length ? Math.round(vs.reduce((s, v) => s + v.cooler.casesMonthly, 0) / vs.length) : 0,
        stale: vs.filter((v) => v.cooler.type === 'Basic' && v.visitDays > VERY_STALE_VISIT_DAYS).length,
      };
    });
  }, [views, zones]);

  const netSmartPct = network.total ? Math.round((network.smart / network.total) * 100) : 0;

  const cov = useMemo(() => {
    const smart = views.filter((v) => v.cooler.type === 'Smart');
    const basic = views.filter((v) => v.cooler.type === 'Basic');
    const live = smart.filter((v) => v.cooler.condition === 'cooling' || v.cooler.condition === 'too_warm');
    const noSig = smart.filter((v) => v.cooler.condition === 'no_signal').length;
    const noPow = smart.filter((v) => v.cooler.condition === 'switched_off').length;
    const stale = basic.filter((v) => v.visitDays > VERY_STALE_VISIT_DAYS).length;
    const ages = basic.map((v) => daysSince(lastVerified(v.cooler))).sort((x, y) => x - y);
    const latest = live.map((v) => v.cooler.lastSignal).filter(Boolean).sort().pop() as string | undefined;
    return {
      latest,
      offline: noSig + noPow,
      basicMedian: ages.length ? ages[Math.floor(ages.length / 2)] : 0,
      segs: [
        { key: 'live', label: 'Smart · reporting', n: live.length, href: 'coolers?attention=all&type=Smart&signal=live' },
        { key: 'offline', label: 'Smart · no signal', n: noSig, href: 'coolers?attention=all&cond=no_signal', warn: true },
        { key: 'nopower', label: 'Smart · no power', n: noPow, href: 'coolers?attention=all&cond=switched_off', warn: true },
        { key: 'checked', label: 'Basic · checked in 30 days', n: basic.length - stale, href: 'coolers?attention=all&type=Basic&visit=within30' },
        { key: 'stale', label: 'Basic · not checked 30+ days', n: stale, href: 'coolers?attention=all&type=Basic&visit=30', warn: true },
      ],
    };
  }, [views]);
  const zoneLabel = state.zone === 'All' ? 'All zones' : `${state.zone} zone`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Zone overview</h1>
          <p className="page-head__sub">
            {zoneLabel} · Data as of {fmtDateYear(DATA_AS_OF)}, {fmtTime(DATA_AS_OF)} IST ·{' '}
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
            View attention queue <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>

      <div className="metrics">
        <Metric
          tone="critical"
          icon={<AlertTriangle size={16} />}
          label="Cooling issues"
          value={m.confirmed}
          hint={`Detected · cause confirmed for ${m.faults}`}
          onClick={() => navigate('coolers?attention=confirmed')}
        />
        <Metric
          tone="critical"
          icon={<Clock size={16} />}
          label="Repairs overdue"
          value={m.overdue}
          hint="Past the 48-hour target"
          onClick={() => navigate('coolers?attention=overdue')}
        />
        <Metric
          tone="warning"
          icon={<HelpCircle size={16} />}
          label="Needs verification"
          value={m.verify}
          hint="Unknown, suspected or commercial"
          onClick={() => navigate('coolers?attention=verify')}
        />
        <Metric
          icon={<WifiOff size={16} />}
          label="No live data now"
          value={m.basic + m.noSignal}
          hint={`Condition unknown · of ${m.total} coolers`}
          onClick={() => navigate('coolers?attention=unknown')}
        />
      </div>

      <Card
        title="Monitoring coverage"
        info={<>Working status is only known for smart coolers that are reporting. Basic cooler condition is unknown between rep visits, so this page does not show a “% working” figure. Segments are calculated from the {m.total} demo records; network totals are simulated aggregates.</>}
        className="coverage coverage--v2"
        actions={<span className="coverage__scope">{nf.format(network.total)} coolers · {zoneLabel}</span>}
      >
        <div className="cov-sum">
          <div className="cov-sum__col">
            <CoolerGlyph kind="smart" state="live" size={30} />
            <div className="cov-sum__body">
              <div className="cov-sum__title">Smart <span className="cov-sum__how">sensor every 15 min</span></div>
              <div className="cov-sum__value">{nf.format(network.smart)}<span className="cov-sum__pct">{netSmartPct}%</span></div>
              <div className="cov-sum__fresh">Latest reading {cov.latest ? `${fmtDateShort(cov.latest)}, ${fmtTime(cov.latest)}` : '—'} · <span className={cov.offline ? 'text-warning' : ''}>{cov.offline} of {m.smart} not reporting</span></div>
            </div>
          </div>
          <div className="cov-sum__col cov-sum__col--basic">
            <CoolerGlyph kind="basic" state="checked" size={30} />
            <div className="cov-sum__body">
              <div className="cov-sum__title">Basic <span className="cov-sum__how">field inspection only</span></div>
              <div className="cov-sum__value">{nf.format(network.basic)}<span className="cov-sum__pct">{100 - netSmartPct}%</span></div>
              <div className="cov-sum__fresh">Last check median {cov.basicMedian} days old · condition unknown between visits</div>
            </div>
          </div>
        </div>

        <div className="cov-bar" role="group" aria-label="Coverage by evidence source. Each segment opens the matching coolers.">
          {cov.segs.map((sg) => (
            <button key={sg.key} className={`cov-bar__seg cov-bar__seg--${sg.key}`} style={{ flexGrow: sg.n }} hidden={!sg.n} onClick={() => navigate(sg.href)} title={`${sg.label}: ${sg.n} of ${m.total} demo coolers`} aria-label={`${sg.label}: ${sg.n} of ${m.total} demo coolers. Show these coolers`} />
          ))}
        </div>
        <ul className="cov-legend">
          {cov.segs.map((sg, i) => (
            <li key={sg.key} className={i === 3 ? 'cov-legend__split' : ''}>
              <button className="cov-legend__item" onClick={() => navigate(sg.href)}>
                <span className={`cov-legend__sw cov-bar__seg--${sg.key}`} aria-hidden />
                <span className="cov-legend__label">{sg.label}</span>
                <span className={`cov-legend__n ${sg.warn && sg.n ? 'text-warning' : ''}`}>{sg.n}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid-2 grid-2--overview">
        <Card
          title="Attention queue"
          info="Highest priority first. Detected cooling issues rank above coolers that need a check. A cooling issue shows a problem, not its cause."
          actions={<button className="btn btn--ghost btn--sm" onClick={() => navigate('coolers')}>View all <ChevronRight size={14} aria-hidden /></button>}
          className="card--flush"
        >
          <ul className="mini-queue">
            {queue.map((v) => (
              <li key={v.cooler.id}>
                <button className="mini-queue__row" onClick={() => navigate(`coolers?cooler=${v.cooler.id}`)}>
                  <span className={`prio-dot prio-dot--${v.tier}`} aria-hidden />
                  <span className="mini-queue__main">
                    <span className="mini-queue__shop">{v.cooler.shop}</span>
                    <span className="mini-queue__meta"><CoolerTag c={v.cooler} /> · {v.cooler.id} · {v.cooler.area}{v.cooler.simulated ? ' · simulated' : ''}</span>
                  </span>
                  <span className="mini-queue__tier">
                    <ConditionBadge c={v.cooler} />
                    <span className={`tier-text tier-text--${v.tier}`}>{v.tier === 'confirmed' ? (v.overdue ? 'Cooling issue · overdue' : 'Cooling issue') : 'Needs verification'}</span>
                  </span>
                  <span className="mini-queue__next"><span className="mini-queue__next-label">Next</span>{v.nextAction}</span>
                  <ChevronRight size={16} aria-hidden className="muted" />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Areas and reps" info="Demo records by area. Each area is one rep's beat. “Not visited” counts basic coolers with no rep visit in 30+ days — the only way their condition becomes known. Sales and Thanda share are commercial figures from the last rep visit, not a measure of cooling." className="card--flush">
          <div className="table-wrap">
            <table className="table table--compact table--areas table--soft">
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  <th scope="col" className="num">Coolers</th>
                  <th scope="col" className="num">Cooling</th>
                  <th scope="col" className="num">Overdue</th>
                  <th scope="col" className="num">Verify</th>
                  <th scope="col" className="num" title="Basic coolers with no rep visit in 30+ days">Not visited 30d</th>
                  <th scope="col" className="num" title="Average cases per cooler per month">Cases/mo</th>
                  <th scope="col" className="num">Avg share</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => (
                  <tr key={a.area} className="row-link" onClick={() => navigate(`coolers?area=${encodeURIComponent(a.area)}`)}>
                    <td>
                      <a href={`#/coolers?area=${encodeURIComponent(a.area)}`} onClick={(e) => e.stopPropagation()} className="cell-link">{a.area}</a>
                      <div className="cell-sub">{a.city}{state.zone === 'All' ? ` · ${a.zone}` : ''} · Rep {a.rep}</div>
                    </td>
                    <td className="num">{a.count}</td>
                    <td className="num">{a.confirmed ? <span className="num-tone num-tone--critical">{a.confirmed}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.overdue ? <span className="num-tone num-tone--critical">{a.overdue}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.verify ? <span className="num-tone num-tone--warning">{a.verify}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.stale ? <span className="num-tone num-tone--warning">{a.stale}</span> : <span className="muted">0</span>}</td>
                    <td className="num">{a.avgCases}</td>
                    <td className="num">{a.avgShare}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="card__foot-note">Last verified dates vary by cooler — share figures can be up to {Math.max(...views.map((v) => v.visitDays))} days old.</p>
        </Card>
      </div>
    </div>
  );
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
