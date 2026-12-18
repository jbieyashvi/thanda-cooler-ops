import type { Cooler } from '../data/types';
import { tempHistory } from '../data/derive';
import { fmtTime } from '../data/time';

/** 24h temperature history with the 8°C target line. Gaps are drawn as gaps — never interpolated. */
export function TempChart({ cooler }: { cooler: Cooler }) {
  const pts = tempHistory(cooler);
  if (!pts.length) return null;
  const W = 460, H = 150, padL = 30, padR = 8, padT = 10, padB = 22;
  const vals = pts.map((p) => p.v).filter((v): v is number => v != null);
  const max = Math.max(16, ...vals) + 1;
  const min = 0;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = (t: number) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);

  const segments: string[] = [];
  let cur = '';
  for (const p of pts) {
    if (p.v == null) {
      if (cur) segments.push(cur);
      cur = '';
      continue;
    }
    cur += `${cur ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`;
  }
  if (cur) segments.push(cur);
  const firstGap = pts.findIndex((p) => p.v == null);
  const ticks = [0, 6, 12, 18, 24].map((h) => t0 + h * 3600_000);
  const iso = (t: number) => new Date(t).toISOString();
  const summary =
    cooler.condition === 'too_warm'
      ? `Temperature rose above 8°C about ${cooler.hoursAbove8} hours ago and is now ${cooler.tempC}°C.`
      : cooler.condition === 'cooling'
        ? 'Temperature stayed below 8°C for the last 24 hours.'
        : 'No readings after the device stopped reporting.';

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`24-hour temperature history. ${summary}`}>
        <rect x={padL} y={padT} width={W - padL - padR} height={y(8) - padT} className="chart__warm" />
        {[0, 4, 8, 12, 16].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} className="chart__grid" />
            <text x={padL - 6} y={y(v) + 3} textAnchor="end" className="chart__axis">{v}°</text>
          </g>
        ))}
        <line x1={padL} x2={W - padR} y1={y(8)} y2={y(8)} className="chart__target" />
        <text x={W - padR - 2} y={y(8) - 4} textAnchor="end" className="chart__target-label">8°C target</text>
        {firstGap > 0 && (
          <g>
            <rect x={x(pts[firstGap].t)} y={padT} width={W - padR - x(pts[firstGap].t)} height={H - padT - padB} className="chart__gap" />
            <text x={(x(pts[firstGap].t) + W - padR) / 2} y={(H - padB) / 2 + 6} textAnchor="middle" className="chart__gap-label">
              No readings
            </text>
          </g>
        )}
        {segments.map((d, i) => (
          <path key={i} d={d} className="chart__line" />
        ))}
        {ticks.map((t, i) => (
          <text key={i} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} className="chart__axis">
            {i === 4 ? 'Now' : fmtTime(iso(t))}
          </text>
        ))}
      </svg>
      <figcaption className="chart__cap">Last 24 hours · 15-minute sensor readings · {summary}</figcaption>
    </figure>
  );
}
