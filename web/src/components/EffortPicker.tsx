import { ArrowUpRight, Check, Plus } from 'lucide-react';
import type { ModelRecord } from '../types';
import { fmtScore, fmtTaskCost, fmtSpeed } from '../utils/format';
import { selectionId, withEffort } from '../utils/efforts';

interface Props {
  model: ModelRecord;
  onSelect: (model: ModelRecord) => void;
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
}

export function EffortPicker({ model, onSelect, compareIds, onToggleCompare }: Props) {
  const variants = model.aa_variants;
  if (!variants?.length) return null;
  return (
    <section className="effort-picker" aria-label="Artificial Analysis configurations">
      <header>
        <h3>Benchmark settings</h3>
        <a
          target="_blank"
          rel="noreferrer"
          href={'https://artificialanalysis.ai/models/' + variants[0].release_slug}
        >
          Artificial Analysis <ArrowUpRight size={14} />
        </a>
      </header>
      <div className="effort-scroller">
        <div className="effort-grid effort-key">
          <span>Setting</span>
          <span>Index</span>
          <span>Cost / task</span>
          <span>Speed</span>
          <span>Compare</span>
        </div>
        {variants.map((v) => {
          const item = withEffort(model, v);
          const selected = compareIds.includes(item.id);
          return (
            <div key={v.id} className="effort-row">
              <button
                className="effort-grid"
                aria-pressed={selectionId(model) === item.id}
                onClick={() => onSelect(item)}
              >
                <strong>{v.effort}</strong>
                <span>{fmtScore(v.intelligence_index)}</span>
                <span>{fmtTaskCost(v.task_cost_usd)}</span>
                <span>{fmtSpeed(v.speed_tps)}</span>
              </button>
              <button
                className="effort-add"
                aria-pressed={selected}
                aria-label={'Compare ' + v.name}
                disabled={!selected && compareIds.length >= 4}
                onClick={() => onToggleCompare(item)}
              >
                {selected ? <Check size={15} /> : <Plus size={15} />}
              </button>
            </div>
          );
        })}
      </div>
      <p>
        Select a setting to see its results. The overview uses the highest measured Intelligence Index.
      </p>
    </section>
  );
}
