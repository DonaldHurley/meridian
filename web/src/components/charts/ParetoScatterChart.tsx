import { useMemo, useState } from 'react';
import type { ModelRecord } from '../../types';
import { fmtLatency, fmtPrice, fmtScore, fmtSpeed, fmtTaskCost } from '../../utils/format';
import { getLabMeta } from '../../utils/labs';
import { computeParetoFrontier, type ScatterPoint } from '../../utils/pareto';
import { baseModelName, compactDisplayName, effortLabel, shortEffortLabel } from '../../utils/efforts';
import { BrandLogo } from '../BrandLogo';

export type ScatterXMetric = 'task_cost' | 'price_blended' | 'speed_tps' | 'ttft_sec';
export type ScatterYMetric =
  | 'intelligence_index'
  | 'coding_index'
  | 'agentic_index'
  | 'finance_and_accounting'
  | 'engineering';

interface ParetoScatterChartProps {
  models: ModelRecord[];
  xMetric: ScatterXMetric;
  yMetric: ScatterYMetric;
  logScale: boolean;
  colorBy: 'lab' | 'license';
  onSelectModel: (model: ModelRecord) => void;
}

const X_CONFIG: Record<
  ScatterXMetric,
  {
    label: string;
    lowerIsBetter: boolean;
    get: (m: ModelRecord) => number | null;
    fmt: (v: number) => string;
  }
> = {
  task_cost: {
    label: 'Cost per Intelligence Index Task (USD)',
    lowerIsBetter: true,
    get: (m) => (m.task_cost_usd != null && m.task_cost_usd > 0 ? m.task_cost_usd : null),
    fmt: (v) => (v < 1 ? `$${v.toFixed(2)}` : `$${v < 10 ? v.toFixed(1) : Math.round(v)}`),
  },
  price_blended: {
    label: 'Blended Price ($ per 1M Tokens, 3:1 Input:Output)',
    lowerIsBetter: true,
    get: (m) => (m.price_blended != null && m.price_blended > 0 ? m.price_blended : null),
    fmt: (v) => (v < 1 ? `$${v.toFixed(2)}` : `$${v < 10 ? v.toFixed(1) : Math.round(v)}`),
  },
  speed_tps: {
    label: 'Median Output Throughput (Tokens / Second)',
    lowerIsBetter: false,
    get: (m) => (m.speed_tps != null && m.speed_tps > 0 ? m.speed_tps : null),
    fmt: (v) => `${Math.round(v)} t/s`,
  },
  ttft_sec: {
    label: 'Time to First Answer Token (Seconds)',
    lowerIsBetter: true,
    get: (m) => (m.ttft_sec != null && m.ttft_sec > 0 ? m.ttft_sec : null),
    fmt: (v) => (v < 1 ? `${Math.round(v * 1000)}ms` : `${v < 10 ? v.toFixed(1) : Math.round(v)}s`),
  },
};

const Y_CONFIG: Record<
  ScatterYMetric,
  { label: string; get: (m: ModelRecord) => number | null }
> = {
  intelligence_index: { label: 'Intelligence Index', get: (m) => m.intelligence_index },
  coding_index: { label: 'Coding Index', get: (m) => m.coding_index },
  agentic_index: { label: 'Agentic Index', get: (m) => m.agentic_index },
  finance_and_accounting: {
    label: 'Finance & Accounting Index',
    get: (m) => m.capability_indices?.finance_and_accounting ?? null,
  },
  engineering: {
    label: 'Engineering Index',
    get: (m) => m.capability_indices?.engineering ?? null,
  },
};

const SVG_W = 940;
const SVG_H = 440;
const PAD = { top: 28, right: 34, bottom: 52, left: 60 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function buildLogTicks(minVal: number, maxVal: number): number[] {
  const candidates = [
    0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 40, 80, 150, 300, 600, 1000,
  ];
  const inside = candidates.filter((v) => v >= minVal * 0.9 && v <= maxVal * 1.1);
  return inside.length >= 3 ? inside : [minVal, Math.sqrt(minVal * maxVal), maxVal];
}

function buildLinearTicks(minVal: number, maxVal: number, count = 6): number[] {
  if (maxVal <= minVal) return [minVal];
  const step = (maxVal - minVal) / (count - 1);
  return Array.from({ length: count }, (_, i) => minVal + step * i);
}

export function ParetoScatterChart({
  models,
  xMetric,
  yMetric,
  logScale,
  colorBy,
  onSelectModel,
}: ParetoScatterChartProps) {
  const [hovered, setHovered] = useState<{
    pt: ScatterPoint<ModelRecord>;
    px: number;
    py: number;
  } | null>(null);
  const [spotlightLab, setSpotlightLab] = useState<string | null>(null);

  const xCfg = X_CONFIG[xMetric];
  const yCfg = Y_CONFIG[yMetric];

  const { points, frontier, frontierIds, xMin, xMax, yMin, yMax, xTicks, yTicks, activeLabs } =
    useMemo(() => {
      const pts: ScatterPoint<ModelRecord>[] = [];
      for (const m of models) {
        const xv = xCfg.get(m);
        const yv = yCfg.get(m);
        if (xv != null && yv != null && xv > 0 && yv >= 0) {
          pts.push({ id: m.id, label: compactDisplayName(m), x: xv, y: yv, data: m });
        }
      }

      if (pts.length === 0) {
        return {
          points: [],
          frontier: [],
          frontierIds: new Set<string>(),
          xMin: 0.1,
          xMax: 10,
          yMin: 0,
          yMax: 70,
          xTicks: [0.1, 1, 10],
          yTicks: [0, 20, 40, 60],
          activeLabs: [] as string[],
        };
      }

      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const rawXMin = Math.min(...xs);
      const rawXMax = Math.max(...xs);
      const rawYMin = Math.min(...ys);
      const rawYMax = Math.max(...ys);

      const xMinPad = logScale ? rawXMin * 0.78 : Math.max(0, rawXMin - (rawXMax - rawXMin) * 0.06);
      const xMaxPad = logScale ? rawXMax * 1.28 : rawXMax * 1.08;
      const yMinPad = Math.max(0, Math.floor((rawYMin - 4) / 10) * 10);
      const yMaxPad = Math.ceil((rawYMax + 5) / 10) * 10;

      const front = computeParetoFrontier(pts, xCfg.lowerIsBetter);
      const fIds = new Set(front.map((p) => p.id));

      const labCounts = new Map<string, number>();
      for (const p of pts) {
        labCounts.set(p.data.lab, (labCounts.get(p.data.lab) || 0) + 1);
      }
      const topLabs = Array.from(labCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([lab]) => lab);

      return {
        points: pts,
        frontier: front,
        frontierIds: fIds,
        xMin: xMinPad,
        xMax: xMaxPad,
        yMin: yMinPad,
        yMax: yMaxPad,
        xTicks: logScale ? buildLogTicks(xMinPad, xMaxPad) : buildLinearTicks(xMinPad, xMaxPad, 6),
        yTicks: buildLinearTicks(yMinPad, yMaxPad, 6).map((v) => Math.round(v)),
        activeLabs: topLabs,
      };
    }, [models, xCfg, yCfg, logScale]);

  const toX = (val: number) => {
    if (logScale) {
      const lMin = Math.log10(Math.max(1e-4, xMin));
      const lMax = Math.log10(Math.max(1e-3, xMax));
      const t = (Math.log10(Math.max(1e-4, val)) - lMin) / Math.max(1e-6, lMax - lMin);
      return PAD.left + Math.max(0, Math.min(1, t)) * PLOT_W;
    }
    const t = (val - xMin) / Math.max(1e-6, xMax - xMin);
    return PAD.left + Math.max(0, Math.min(1, t)) * PLOT_W;
  };

  const toY = (val: number) => {
    const t = (val - yMin) / Math.max(1e-6, yMax - yMin);
    return PAD.top + (1 - Math.max(0, Math.min(1, t))) * PLOT_H;
  };

  const pointColor = (m: ModelRecord) => {
    if (colorBy === 'license') {
      return m.open_weights ? '#059669' : '#1D4ED8';
    }
    return getLabMeta(m.lab).color;
  };

  const placedLabels = useMemo(() => {
    const dotCoords = points.map((p) => ({ id: p.id, x: toX(p.x), y: toY(p.y) }));
    const candidates = [...points].sort((a, b) => {
      if (spotlightLab) {
        const as = a.data.lab === spotlightLab ? 1 : 0;
        const bs = b.data.lab === spotlightLab ? 1 : 0;
        if (as !== bs) return bs - as;
      }
      const af = frontierIds.has(a.id) ? 1 : 0;
      const bf = frontierIds.has(b.id) ? 1 : 0;
      if (af !== bf) return bf - af;
      return b.y - a.y;
    });

    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const result: Array<{ pt: ScatterPoint<ModelRecord>; lx: number; ly: number; anchor: 'start' | 'end' }> = [];

    for (const pt of candidates) {
      if (result.length >= 16) break;
      const cx = toX(pt.x);
      const cy = toY(pt.y);
      const approxW = Math.min(140, pt.label.length * 6.3 + 10);
      const approxH = 14;
      const isFront = frontierIds.has(pt.id);

      const tryOffsets: Array<{ dx: number; dy: number; anchor: 'start' | 'end' }> = isFront
        ? [
            { dx: -11, dy: -10, anchor: 'end' },
            { dx: 11, dy: -10, anchor: 'start' },
            { dx: 12, dy: 4, anchor: 'start' },
            { dx: -12, dy: 4, anchor: 'end' },
            { dx: 11, dy: 16, anchor: 'start' },
            { dx: -11, dy: 16, anchor: 'end' },
          ]
        : [
            { dx: 10, dy: -8, anchor: 'start' },
            { dx: -10, dy: -8, anchor: 'end' },
            { dx: 10, dy: 14, anchor: 'start' },
            { dx: -10, dy: 14, anchor: 'end' },
          ];

      for (const off of tryOffsets) {
        const lx = cx + off.dx;
        const ly = cy + off.dy;
        const x1 = off.anchor === 'start' ? lx : lx - approxW;
        const x2 = x1 + approxW;
        const y1 = ly - approxH;
        const y2 = ly + 3;

        if (x1 < PAD.left + 4 || x2 > SVG_W - PAD.right - 4 || y1 < PAD.top + 2 || y2 > PAD.top + PLOT_H - 2) {
          continue;
        }
        if (boxes.some((b) => !(x2 + 6 < b.x1 || x1 - 6 > b.x2 || y2 + 4 < b.y1 || y1 - 4 > b.y2))) {
          continue;
        }
        if (dotCoords.some((d) => d.x >= x1 - 8 && d.x <= x2 + 8 && d.y >= y1 - 8 && d.y <= y2 + 8)) {
          continue;
        }
        boxes.push({ x1, y1, x2, y2 });
        result.push({ pt, lx, ly, anchor: off.anchor });
        break;
      }
    }
    return result;
  }, [points, frontierIds, xMin, xMax, yMin, yMax, logScale, spotlightLab]);

  if (points.length === 0) {
    return (
      <div className="empty-state">
        No models match the current filters with both {yCfg.label} and {xCfg.label} metrics.
      </div>
    );
  }

  const frontierPath = frontier
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(pt.x).toFixed(1)} ${toY(pt.y).toFixed(1)}`)
    .join(' ');

  const hoveredSiblings = hovered
    ? points
        .filter((p) => p.data.slug === hovered.pt.data.slug)
        .sort((a, b) => a.x - b.x || a.y - b.y)
    : [];
  const siblingPath =
    hoveredSiblings.length >= 2
      ? hoveredSiblings
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(pt.x).toFixed(1)} ${toY(pt.y).toFixed(1)}`)
          .join(' ')
      : '';
  const hoveredEffort = hovered ? effortLabel(hovered.pt.data) : null;

  const quadW = PLOT_W * 0.36;
  const quadH = PLOT_H * 0.34;
  const quadX = xCfg.lowerIsBetter ? PAD.left : PAD.left + PLOT_W - quadW;
  const quadY = PAD.top;

  return (
    <div className="scatter-wrap">
      <div className="scatter-scroll-frame">
        <svg
          className="scatter-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label={`${yCfg.label} vs ${xCfg.label} scatter plot with Pareto efficiency frontier`}
        >
        <rect
          x={quadX}
          y={quadY}
          width={quadW}
          height={quadH}
          fill="var(--quadrant-fill)"
          rx="6"
        />
        <text
          x={xCfg.lowerIsBetter ? quadX + 10 : quadX + quadW - 10}
          y={quadY + 18}
          textAnchor={xCfg.lowerIsBetter ? 'start' : 'end'}
          fill="var(--emerald)"
          fontSize="11"
          fontWeight="600"
          opacity="0.9"
        >
          Most attractive quadrant ↗
        </text>

        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={`y-${tick}`}>
              <line x1={PAD.left} x2={SVG_W - PAD.right} y1={y} y2={y} stroke="var(--grid-line)" strokeWidth="1" />
              <text x={PAD.left - 12} y={y + 4} textAnchor="end" fill="var(--text-muted)" fontSize="11" fontFamily="var(--font-mono)">
                {tick}
              </text>
            </g>
          );
        })}

        {xTicks.map((tick, i) => {
          const x = toX(tick);
          return (
            <g key={`x-${i}-${tick}`}>
              <line x1={x} x2={x} y1={PAD.top} y2={PAD.top + PLOT_H} stroke="var(--grid-line)" strokeWidth="1" />
              {x >= PAD.left + 22 && (
                <text x={x} y={PAD.top + PLOT_H + 20} textAnchor="middle" fill="var(--text-muted)" fontSize="11" fontFamily="var(--font-mono)">
                  {xCfg.fmt(tick)}
                </text>
              )}
            </g>
          );
        })}

        <line x1={PAD.left} x2={SVG_W - PAD.right} y1={PAD.top + PLOT_H} y2={PAD.top + PLOT_H} stroke="var(--axis-line)" strokeWidth="1" />
        <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + PLOT_H} stroke="var(--axis-line)" strokeWidth="1" />

        <text x={PAD.left + PLOT_W / 2} y={SVG_H - 8} textAnchor="middle" fill="var(--text-secondary)" fontSize="12" fontWeight="500">
          {xCfg.label} {logScale ? '(Log Scale)' : '(Linear Scale)'}
        </text>
        <text
          x={16}
          y={PAD.top + PLOT_H / 2}
          textAnchor="middle"
          fill="var(--text-secondary)"
          fontSize="12"
          fontWeight="500"
          transform={`rotate(-90 16 ${PAD.top + PLOT_H / 2})`}
        >
          {yCfg.label}
        </text>

        {/* Animated Pareto Frontier Trace */}
        {frontier.length >= 2 && (
          <path
            key={`${xMetric}-${yMetric}-${logScale}-${frontier.length}`}
            className="pareto-path-draw"
            d={frontierPath}
            fill="none"
            stroke="var(--pareto-stroke)"
            strokeWidth="2.2"
            opacity={spotlightLab ? 0.4 : 0.88}
          />
        )}

        {/* Reasoning-effort trajectory for hovered model */}
        {siblingPath && hovered && (
          <path
            d={siblingPath}
            fill="none"
            stroke={pointColor(hovered.pt.data)}
            strokeWidth="2"
            opacity="0.82"
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* Direct Labels with surface halo */}
        {placedLabels.map(({ pt, lx, ly, anchor }) => {
          const isFront = frontierIds.has(pt.id);
          const dimmed = spotlightLab != null && pt.data.lab !== spotlightLab;
          return (
            <text
              key={`lbl-${pt.id}`}
              x={lx}
              y={ly}
              textAnchor={anchor}
              fill={isFront ? 'var(--text-primary)' : 'var(--text-secondary)'}
              stroke="var(--bg-surface)"
              strokeWidth="3.5"
              strokeLinejoin="round"
              paintOrder="stroke"
              fontSize="10.5"
              fontWeight={isFront || pt.data.lab === spotlightLab ? '600' : '450'}
              opacity={dimmed ? 0.2 : 1}
              style={{ pointerEvents: 'none', transition: 'opacity 160ms ease' }}
            >
              {pt.label}
            </text>
          );
        })}

        {/* Scatter Points */}
        {points.map((pt) => {
          const cx = toX(pt.x);
          const cy = toY(pt.y);
          const isFront = frontierIds.has(pt.id);
          const isHovered = hovered?.pt.id === pt.id;
          const isSibling = hovered != null && pt.data.slug === hovered.pt.data.slug;
          const isSpotlight = spotlightLab === pt.data.lab;
          const isDimmed =
            (spotlightLab != null && !isSpotlight) || (hovered != null && !isHovered && !isSibling);
          const color = pointColor(pt.data);

          return (
            <g
              key={pt.id}
              className="scatter-node"
              style={{ cursor: 'pointer', opacity: isDimmed ? 0.24 : 1 }}
              onMouseEnter={() => setHovered({ pt, px: (cx / SVG_W) * 100, py: (cy / SVG_H) * 100 })}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectModel(pt.data)}
            >
              {(isFront || isSpotlight || (isSibling && hoveredSiblings.length >= 2)) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 12 : 9}
                  fill="none"
                  stroke={isSpotlight || isSibling ? color : 'var(--pareto-stroke)'}
                  strokeWidth="1.6"
                  opacity="0.72"
                />
              )}
              <circle
                className="scatter-dot-circle"
                cx={cx}
                cy={cy}
                r={isHovered ? 7.8 : isFront || isSpotlight ? 6 : 4.8}
                fill={color}
                stroke="var(--bg-surface)"
                strokeWidth="1.6"
              />
            </g>
          );
        })}
        </svg>
      </div>

      {/* Rich Floating Hover Tooltip with Brand Logo */}
      {hovered && (
        <div
          className="scatter-tooltip"
          style={{
            left: hovered.px > 64 ? undefined : `calc(${hovered.px}% + 14px)`,
            right: hovered.px > 64 ? `calc(${100 - hovered.px}% + 14px)` : undefined,
            top: `clamp(8px, calc(${hovered.py}% - 24px), calc(100% - 185px))`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <BrandLogo id={hovered.pt.data.lab} size={26} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <div className="scatter-tooltip-title" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span>{baseModelName(hovered.pt.data)}</span>
                  {hoveredEffort && (
                    <span className="effort-tag">{shortEffortLabel(hoveredEffort)}</span>
                  )}
                </div>
                {frontierIds.has(hovered.pt.id) && <span className="badge badge-emerald">Pareto</span>}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                {getLabMeta(hovered.pt.data.lab).name} ·{' '}
                {hovered.pt.data.open_weights ? 'Open Weights' : 'Proprietary'}
              </div>
            </div>
          </div>
          <div className="scatter-tooltip-grid">
            <span className="scatter-tooltip-label">Intelligence Index</span>
            <span className="scatter-tooltip-val">{fmtScore(hovered.pt.data.intelligence_index)}</span>
            <span className="scatter-tooltip-label">Cost per Task</span>
            <span className="scatter-tooltip-val">{fmtTaskCost(hovered.pt.data.task_cost_usd)}</span>
            <span className="scatter-tooltip-label">Blended Price / 1M</span>
            <span className="scatter-tooltip-val">{fmtPrice(hovered.pt.data.price_blended)}</span>
            <span className="scatter-tooltip-label">Output Speed</span>
            <span className="scatter-tooltip-val">{fmtSpeed(hovered.pt.data.speed_tps)}</span>
            <span className="scatter-tooltip-label">Time to First Token</span>
            <span className="scatter-tooltip-val">{fmtLatency(hovered.pt.data.ttft_sec)}</span>
          </div>
          <div style={{ marginTop: 7, fontSize: '0.71rem', color: 'var(--accent)', fontWeight: 550 }}>
            Click to inspect full benchmarks &amp; providers →
          </div>
        </div>
      )}

      {/* Interactive Brand Legend (Click or Hover a Lab to Spotlight) */}
      <div className="scatter-legend">
        <span className="legend-item" style={{ paddingRight: 4 }}>
          <span
            style={{
              width: 18,
              height: 0,
              borderTop: '2px dashed var(--pareto-stroke)',
              display: 'inline-block',
            }}
          />
          Pareto frontier ({frontier.length})
        </span>
        {colorBy === 'license' ? (
          <>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#1D4ED8' }} />
              Proprietary
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#059669' }} />
              Open Weights
            </span>
          </>
        ) : (
          activeLabs.map((lab) => {
            const meta = getLabMeta(lab);
            const isActive = spotlightLab === lab;
            const isDim = spotlightLab != null && !isActive;
            return (
              <button
                key={lab}
                className={`legend-chip-btn${isActive ? ' active' : ''}${isDim ? ' dimmed' : ''}`}
                onClick={() => setSpotlightLab((cur) => (cur === lab ? null : lab))}
                title={`Click to spotlight ${meta.name} models`}
              >
                <BrandLogo id={lab} size={15} />
                <span>{meta.name}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
