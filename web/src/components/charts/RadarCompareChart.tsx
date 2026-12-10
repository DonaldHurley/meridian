import { useState } from 'react';
import type { ModelRecord } from '../../types';
import { BrandLogo } from '../BrandLogo';

interface RadarCompareChartProps {
  models: ModelRecord[];
}

const SERIES_COLORS = ['#1D4ED8', '#059669', '#C25934', '#D97706'];

const AXES = [
  { key: 'intelligence', label: 'Intelligence' },
  { key: 'engineering', label: 'Engineering' },
  { key: 'ops', label: 'Finance & Ops' },
  { key: 'speed', label: 'Throughput' },
  { key: 'value', label: 'Cost Efficiency' },
  { key: 'context', label: 'Context Window' },
] as const;

function normalizeModelDimensions(m: ModelRecord): Record<(typeof AXES)[number]['key'], number> {
  const ci = m.capability_indices || {};
  const intel = Math.min(100, ((m.intelligence_index ?? 0) / 70) * 100);
  const engRaw = ci.engineering ?? m.coding_index ?? 0;
  const engineering = Math.min(100, (engRaw / 75) * 100);
  const opsVals = [ci.finance_and_accounting, ci.strategy_and_ops].filter(
    (v): v is number => v != null && Number.isFinite(v)
  );
  const opsRaw =
    opsVals.length > 0 ? opsVals.reduce((a, b) => a + b, 0) / opsVals.length : (m.agentic_index ?? 0);
  const ops = Math.min(100, (opsRaw / 75) * 100);
  const speed = m.speed_tps
    ? Math.min(100, (Math.log10(Math.max(1, m.speed_tps)) / Math.log10(400)) * 100)
    : 15;
  const effPrice = m.price_blended_min ?? m.price_blended;
  const value =
    effPrice != null && effPrice > 0
      ? Math.max(
          8,
          Math.min(100, (1 - Math.log10(Math.max(0.05, effPrice) / 0.05) / Math.log10(400)) * 100)
        )
      : 50;
  const context = m.context_window
    ? Math.min(100, (Math.log10(Math.max(4000, m.context_window) / 4000) / Math.log10(2500)) * 100)
    : 25;

  return { intelligence: intel, engineering, ops, speed, value, context };
}

export function RadarCompareChart({ models }: RadarCompareChartProps) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 104;
  const rings = [25, 50, 75, 100];

  const angleFor = (idx: number) => (Math.PI * 2 * idx) / AXES.length - Math.PI / 2;

  const pointAt = (idx: number, pct: number) => {
    const a = angleFor(idx);
    const r = (pct / 100) * radius;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%', minWidth: 0 }}>
      <svg
        width="100%"
        viewBox="-26 -6 392 352"
        style={{ maxWidth: 360, height: 'auto', display: 'block' }}
        role="img"
        aria-label="Multi-axis model capability radar chart"
      >
        {rings.map((ring) => {
          const pts = AXES.map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="var(--grid-line)"
              strokeWidth="1"
            />
          );
        })}

        {AXES.map((axis, i) => {
          const end = pointAt(i, 100);
          const lbl = pointAt(i, 122);
          return (
            <g key={axis.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={lbl.x}
                y={lbl.y + 3}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="550"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        {models.map((m, mIdx) => {
          const dims = normalizeModelDimensions(m);
          const color = SERIES_COLORS[mIdx % SERIES_COLORS.length];
          const isDimmed = focusId != null && focusId !== m.id;
          const isFocused = focusId === m.id;
          const polyPts = AXES.map((axis, i) => {
            const p = pointAt(i, dims[axis.key]);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');

          return (
            <g
              key={m.id}
              className="radar-series"
              style={{
                opacity: isDimmed ? 0.16 : 1,
                animationDelay: `${mIdx * 80}ms`,
              }}
            >
              <polygon
                points={polyPts}
                fill={color}
                fillOpacity={isFocused ? 0.22 : 0.12}
                stroke={color}
                strokeWidth={isFocused ? 2.8 : 2.1}
              />
              {AXES.map((axis, i) => {
                const p = pointAt(i, dims[axis.key]);
                return (
                  <circle
                    key={axis.key}
                    cx={p.x}
                    cy={p.y}
                    r={isFocused ? 4.2 : 3.4}
                    fill={color}
                    stroke="var(--bg-surface)"
                    strokeWidth="1.2"
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      <div className="pill-row" style={{ justifyContent: 'center' }}>
        {models.map((m, i) => (
          <button
            key={m.id}
            className={`legend-chip-btn${focusId === m.id ? ' active' : ''}${focusId && focusId !== m.id ? ' dimmed' : ''}`}
            onMouseEnter={() => setFocusId(m.id)}
            onMouseLeave={() => setFocusId(null)}
            onClick={() => setFocusId((cur) => (cur === m.id ? null : m.id))}
          >
            <span
              className="legend-swatch"
              style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }}
            />
            <BrandLogo id={m.lab} size={15} />
            <span>{m.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
