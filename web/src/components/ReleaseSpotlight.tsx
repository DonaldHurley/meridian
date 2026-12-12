import { selectionId, withEffort } from '../utils/efforts';
import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  Sparkles,
} from 'lucide-react';
import type { ModelRecord } from '../types';
import { fmtPrice, fmtTaskCost } from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { recentReleases } from '../utils/releases';

interface Props {
  models: ModelRecord[];
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
  onSelectModel: (model: ModelRecord) => void;
}

export function ReleaseSpotlight({ models, compareIds, onToggleCompare, onSelectModel }: Props) {
  const releases = useMemo(() => recentReleases(models), [models]);
  const [slide, setSlide] = useState(0);
  const index = slide < releases.length ? slide : 0;
  const [setting, setSetting] = useState('');
  const release = releases[index];
  if (!release) return null;
  const variants = release.aa_variants ?? [];
  const current = variants.find((v) => v.id === setting) ?? variants[0];
  const model = current ? withEffort(release, current) : release;
  const selected = compareIds.includes(selectionId(model));
  const full = !selected && compareIds.length >= 4;
  const date = new Date(model.release_date + 'T12:00:00Z').toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const context = model.context_window;
  const move = (offset: number) => setSlide((index + releases.length + offset) % releases.length);
  return (
    <section className="spotlight" aria-label="Recent model releases" aria-roledescription="carousel">
      <div className="silk" style={{ filter: 'hue-rotate(' + index * 48 + 'deg)' }} />
      <div className="release-copy" aria-live="polite" aria-atomic="true">
        <div className="release-meta">
          <span>
            <Sparkles size={14} /> {index === 0 ? 'Latest release' : 'Recent release'}
          </span>
          <b>{getLabMeta(model.lab).name}</b> · {date}
        </div>
        <h1 key={release.id}>{release.name}</h1>
        <div className="specs">
          <div>
            Input / 1M<strong>{fmtPrice(model.price_input)}</strong>
          </div>
          <div>
            Output / 1M<strong>{fmtPrice(model.price_output)}</strong>
          </div>
          <div>
            Context
            <strong>
              {context
                ? Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(
                    context,
                  )
                : '—'}
            </strong>
          </div>
          <div>
            Intelligence
            <strong>
              {model.intelligence_index != null ? (
                Math.round(model.intelligence_index)
              ) : (
                <span>Unscored</span>
              )}
            </strong>
          </div>
          {variants.length > 1 && (
            <div className="spot-task">
              Cost / task<strong>{fmtTaskCost(model.task_cost_usd)}</strong>
            </div>
          )}
        </div>
        <div className="release-actions">
          {variants.length > 1 && (
            <select
              aria-label="Benchmark setting"
              value={current.id}
              onChange={(e) => setSetting(e.target.value)}
            >
              {variants.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.effort}
                </option>
              ))}
            </select>
          )}
          <button className="explore" onClick={() => onSelectModel(model)}>
            Explore model <ArrowUpRight size={16} />
          </button>
          <button aria-pressed={selected} disabled={full} onClick={() => onToggleCompare(model)}>
            {selected ? <Check size={16} /> : <GitCompareArrows size={16} />}
            {selected ? 'Added' : full ? 'Compare full' : 'Compare'}
          </button>
        </div>
      </div>
      {releases.length > 1 && (
        <div className="slide-controls">
          <button aria-label="Previous release" onClick={() => move(-1)}>
            <ChevronLeft size={17} />
          </button>
          <span>
            {String(index + 1).padStart(2, '0')} <i>/</i> {String(releases.length).padStart(2, '0')}
          </span>
          <button aria-label="Next release" onClick={() => move(1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </section>
  );
}
