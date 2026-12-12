import { useState } from 'react';
import type { ModelRecord } from '../types';
import { fmtPrice } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { tokenCost } from '../utils/releases';

export function CostComparison({ models }: { models: ModelRecord[] }) {
  const [volume, setVolume] = useState(10);
  const [output, setOutput] = useState(25);
  const costs = models.map((model) => ({ model, cost: tokenCost(model, volume, output) }));
  const max = Math.max(0, ...costs.map((m) => m.cost ?? 0));
  return (
    <div className="panel">
      <div className="panel-header">
        <div className="panel-title-group">
          <h3>Monthly token cost</h3>
          <span className="panel-subtitle">Estimated USD at standard uncached rates</span>
        </div>
      </div>
      <div className="panel-body cost-comparison">
        <label>
          Monthly tokens <strong>{volume}M</strong>
          <input
            type="range"
            min="1"
            max="100"
            value={volume}
            onChange={(e) => setVolume(+e.target.value)}
          />
        </label>
        <label>
          Output share <strong>{output}%</strong>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value={output}
            onChange={(e) => setOutput(+e.target.value)}
          />
        </label>
        <div className="cost-bars" aria-live="polite">
          {costs.map(({ model, cost }) => (
            <div key={model.id}>
              <BrandLogo id={model.lab} size={24} />
              <span>{model.name}</span>
              <strong>{fmtPrice(cost)}</strong>
              {cost != null && (
                <i>
                  <b style={{ width: (max ? (100 * cost) / max : 0) + '%' }} />
                </i>
              )}
            </div>
          ))}
        </div>
        <p className="coverage-note">
          The radar needs an Intelligence Index for each model. Prices and specs are available before
          benchmark results. A dash means no data.
        </p>
      </div>
    </div>
  );
}
