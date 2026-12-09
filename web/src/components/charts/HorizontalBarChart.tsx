import type { ModelRecord } from '../../types';
import { getLabMeta } from '../../utils/labs';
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
  onSelectModel: (model: ModelRecord) => void;
}

export function HorizontalBarChart({
  items,
  maxValue,
  colorBy = 'lab',
  compact = false,
  onSelectModel,
}: HorizontalBarChartProps) {
  if (items.length === 0) {
    return <div className="empty-state">No ranked models available for this metric.</div>;
  }

  const ceiling = maxValue ?? Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="hbar-list">
      {items.map((item) => {
        const pct = Math.max(2, Math.min(100, (item.value / ceiling) * 100));
        const fill =
          colorBy === 'license'
            ? item.model.open_weights
              ? '#059669'
              : '#1D4ED8'
            : colorBy === 'accent'
              ? 'var(--accent)'
              : getLabMeta(item.model.lab).color;

        return (
          <button
            key={item.model.id}
            className={`hbar-row${compact ? ' compact' : ''}`}
            onClick={() => onSelectModel(item.model)}
            title={`${item.model.name} (${getLabMeta(item.model.lab).name}) — ${item.formatted}`}
          >
            <span className="hbar-label">
              <LabBadge lab={item.model.lab} showName={false} small />
              <span className="hbar-model-name">{item.model.name}</span>
            </span>
            <span className="hbar-track">
              <span
                className="hbar-fill"
                style={{ width: `${pct}%`, backgroundColor: fill }}
              />
            </span>
            <span className="hbar-value">{item.formatted}</span>
          </button>
        );
      })}
    </div>
  );
}
