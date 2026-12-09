interface TrendPoint {
  label: string;
  value: number;
}

interface TrendChartProps {
  points: TrendPoint[];
  color?: string;
  unit?: string;
  height?: number;
}

export function TrendChart({
  points,
  color = 'var(--accent)',
  unit = '',
  height = 140,
}: TrendChartProps) {
  if (points.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px 12px', fontSize: '0.82rem' }}>
        Historical data points will accumulate automatically across scheduled sync runs.
      </div>
    );
  }

  const w = 520;
  const h = height;
  const pad = { top: 14, right: 18, bottom: 26, left: 46 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const vals = points.map((p) => p.value);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || Math.max(1, maxV * 0.2);
  const yLow = Math.max(0, minV - span * 0.15);
  const yHigh = maxV + span * 0.15;

  const toX = (i: number) =>
    points.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (points.length - 1)) * plotW;
  const toY = (v: number) => pad.top + (1 - (v - yLow) / Math.max(1e-6, yHigh - yLow)) * plotH;

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' ');

  const areaD =
    points.length > 1
      ? `${pathD} L ${toX(points.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [yLow, (yLow + yHigh) / 2, yHigh];

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      {yTicks.map((tv, idx) => {
        const y = toY(tv);
        return (
          <g key={idx}>
            <line
              x1={pad.left}
              x2={w - pad.right}
              y1={y}
              y2={y}
              stroke="var(--grid-line)"
              strokeWidth="1"
            />
            <text
              x={pad.left - 8}
              y={y + 4}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {tv < 10 ? tv.toFixed(1) : Math.round(tv)}
              {unit}
            </text>
          </g>
        );
      })}

      {areaD && <path d={areaD} fill={color} fillOpacity="0.1" />}
      {points.length > 1 && (
        <path d={pathD} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      )}

      {points.map((p, i) => (
        <g key={i}>
          <circle
            cx={toX(i)}
            cy={toY(p.value)}
            r="3.5"
            fill={color}
            stroke="var(--bg-surface)"
            strokeWidth="1.5"
          />
          {(i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) && (
            <text
              x={toX(i)}
              y={h - 6}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
