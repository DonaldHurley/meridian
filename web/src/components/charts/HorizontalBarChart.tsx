import type { CSSProperties } from 'react';
import type { ModelRecord } from '../../types';
import { getLabMeta } from '../../utils/labs';
import { baseModelName, effortLabel, shortEffortLabel } from '../../utils/efforts';
import { LabBadge } from '../LabBadge';

export interface BarItem {
  model: ModelRecord;
  value: number;
  formatted: string;
}

interface HorizontalBarChartProps {
  items: BarItem[];
  maxValue?: number;
  colorBy?: 'lab' | 'license' | 'accent';
  compact?: boolean;
  showRank?: boolean;
  animKey?: string;
  onSelectModel: (model: ModelRecord) => void;
}

export function HorizontalBarChart({
  items,
  maxValue,
  colorBy = 'lab',
  compact = false,
  showRank = false,
  animKey = 'default',
  onSelectModel,
}: HorizontalBarChartProps) {
  if (items.length === 0) {
    return <div className="empty-state">No ranked models available for this metric.</div>;
  }

  const ceiling = maxValue ?? Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="hbar-list" key={animKey}>
      {items.map((item, idx) => {
        const pct = Math.max(3, Math.min(100, (item.value / ceiling) * 100));
        const fill =
          colorBy === 'license'
            ? item.model.open_weights
              ? '#059669'
              : '#1D4ED8'
            : colorBy === 'accent'
              ? 'var(--accent)'
              : getLabMeta(item.model.lab).color;

        const barStyle: CSSProperties & { '--bar-delay': string } = {
          width: `${pct}%`,
          background:
            fill.startsWith('#')
              ? `linear-gradient(90deg, ${fill}d9 0%, ${fill} 100%)`
              : fill,
          '--bar-delay': `${Math.min(idx * 24, 340)}ms`,
        };

        const effort = effortLabel(item.model);

        return (
          <button
            key={item.model.id}
            className={`hbar-row${compact ? ' compact' : ''}`}
            onClick={() => onSelectModel(item.model)}
            title={`${item.model.name} (${getLabMeta(item.model.lab).name}) — ${item.formatted}`}
          >
            <span className="hbar-label">
              {showRank && (
                <span className={`hbar-rank-num${idx < 3 ? ' top-rank' : ''}`}>
                  {idx + 1}
                </span>
              )}
              <LabBadge lab={item.model.lab} showName={false} small />
              <span className="hbar-model-name">{baseModelName(item.model)}</span>
              {effort && <span className="effort-tag">{shortEffortLabel(effort)}</span>}
            </span>
            <span className="hbar-track">
              <span className="hbar-fill hbar-fill-anim" style={barStyle} />
            </span>
            <span className="hbar-value">{item.formatted}</span>
          </button>
        );
      })}
    </div>
  );
}
