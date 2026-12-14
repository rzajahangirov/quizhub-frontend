import type { ReactNode } from 'react';

// Small dependency-free SVG charts. Geometry helpers are pure so they can be unit tested.

export type Tone = 'good' | 'warn' | 'bad' | 'none';

/** Colour band for a 0–100 score: 80+ strong, 50–79 fair, below 50 needs work, null when not graded yet. */
export function scoreTone(percent: number | null | undefined): Tone {
  if (percent === null || percent === undefined || Number.isNaN(percent)) return 'none';
  return percent >= 80 ? 'good' : percent >= 50 ? 'warn' : 'bad';
}

export function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value));
}

/** Maps 0–100 values onto evenly spaced points inside a width × height box (y grows downwards). */
export function chartPoints(values: number[], width: number, height: number, pad = 8) {
  if (values.length === 0) return [];
  const step = values.length === 1 ? 0 : (width - pad * 2) / (values.length - 1);
  return values.map((value, index) => ({
    x: values.length === 1 ? width / 2 : pad + step * index,
    y: pad + (height - pad * 2) * (1 - clampPercent(value) / 100),
  }));
}

/** Start and sweep (in fractions of a full turn) for each non-negative donut segment. */
export function donutArcs(values: number[]) {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  let start = 0;
  return values.map(value => {
    const sweep = total === 0 ? 0 : Math.max(0, value) / total;
    const arc = { start, sweep };
    start += sweep;
    return arc;
  });
}

export function Meter({ value, tone, label }: { value: number | null; tone?: Tone; label: string }) {
  const width = value === null ? 0 : clampPercent(value);
  return <div className={'meter tone-' + (tone ?? scoreTone(value))} role="img" aria-label={label}>
    <span style={{ width: width + '%' }} />
  </div>;
}

export function ProgressRing({ value, max, size = 88, label, children, tone }: {
  value: number; max: number; size?: number; label: string; children?: ReactNode; tone?: Tone;
}) {
  const stroke = Math.max(8, size / 9);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  return <span className={'ring' + (tone ? ' tone-' + tone : '')} style={{ width: size, height: size, fontSize: size / 4.4 }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle className="track" cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} />
      <circle className="value" cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    {children && <span className="ring-label">{children}</span>}
  </span>;
}

/** Score progression: an area chart of 0–100 results in time order with a readable summary for screen readers. */
export function ScoreTrend({ points, label }: { points: { label: string; value: number }[]; label: string }) {
  const width = 560;
  const height = 180;
  const coords = chartPoints(points.map(point => point.value), width, height, 14);
  const line = coords.map((point, index) => (index ? 'L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1)).join(' ');
  const area = coords.length > 1
    ? `${line} L${coords.at(-1)!.x.toFixed(1)} ${height - 14} L${coords[0].x.toFixed(1)} ${height - 14} Z` : '';
  return <figure className="chart-card" style={{ margin: 0 }}>
    <svg className="chart" viewBox={`0 0 ${width} ${height + 22}`} role="img" aria-label={label}>
      {[0, 50, 100].map(mark => <line key={mark} className="grid-line" x1="0" x2={width} y1={14 + (height - 28) * (1 - mark / 100)} y2={14 + (height - 28) * (1 - mark / 100)} />)}
      {area && <path className="area" d={area} />}
      {coords.length > 1 && <path className="line" d={line} />}
      {coords.map((point, index) => <circle className="dot" key={index} cx={point.x} cy={point.y} r="5" />)}
      {[0, 50, 100].map(mark => <text key={mark} className="axis-label" x="2" y={14 + (height - 28) * (1 - mark / 100) - 4}>{mark}%</text>)}
      {points.length > 0 && <>
        <text className="axis-label" x={coords[0].x} y={height + 16} textAnchor={points.length === 1 ? 'middle' : 'start'}>{points[0].label}</text>
        {points.length > 1 && <text className="axis-label" x={coords.at(-1)!.x} y={height + 16} textAnchor="end">{points.at(-1)!.label}</text>}
      </>}
    </svg>
  </figure>;
}

export type Segment = { label: string; value: number; color: string };

export function Donut({ segments, center, caption, label }: { segments: Segment[]; center: string; caption: string; label: string }) {
  const size = 132;
  const stroke = 18;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcs = donutArcs(segments.map(segment => segment.value));
  return <div className="donut-wrap">
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" role="img" aria-label={label}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
      {segments.map((segment, index) => arcs[index].sweep > 0 && <circle key={segment.label} cx={size / 2} cy={size / 2} r={radius} fill="none"
        stroke={segment.color} strokeWidth={stroke} strokeDasharray={`${arcs[index].sweep * circumference} ${circumference}`}
        strokeDashoffset={-arcs[index].start * circumference} transform={`rotate(-90 ${size / 2} ${size / 2})`} />)}
      <text className="donut-center" x="50%" y="46%" textAnchor="middle" dominantBaseline="central" fontSize="24">{center}</text>
      <text className="donut-caption" x="50%" y="64%" textAnchor="middle" dominantBaseline="central">{caption}</text>
    </svg>
    <ul className="legend">
      {segments.map(segment => <li key={segment.label}><span className="swatch" style={{ background: segment.color }} />{segment.label}<strong>{segment.value}</strong></li>)}
    </ul>
  </div>;
}

export function BarList({ items }: { items: { label: string; value: number | null; detail: string }[] }) {
  return <ul className="bar-list">
    {items.map(item => <li key={item.label}>
      <div className="split"><span>{item.label}</span><span className="muted">{item.detail}</span></div>
      <Meter value={item.value} label={item.label + ': ' + item.detail} />
    </li>)}
  </ul>;
}
