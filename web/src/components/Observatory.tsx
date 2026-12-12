import { selectionId } from '../utils/efforts';
import { ReleaseSpotlight } from './ReleaseSpotlight';
import { matchesModel } from '../utils/releases';
import { useState } from 'react';
import {
  ArrowRight,
  Search,
  ChartScatter,
  Trophy,
  ArrowUpRight,
  Boxes,
  ChartNoAxesColumn,
  Layers,
  Network,
  SlidersHorizontal,
  GitCompareArrows,
  ChevronRight,
  Check,
  Plus,
} from 'lucide-react';
import type { HealthResponse, ModelRecord, PageId } from '../types';
import { fmtContext, fmtPrice, fmtRelativeTime, fmtSpeed } from '../utils/format';
import { computeParetoFrontier } from '../utils/pareto';
import { getLabMeta } from '../utils/labs';
import { BrandLogo } from './BrandLogo';

interface Props {
  models: ModelRecord[];
  health: HealthResponse | null;
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
  onSelectModel: (model: ModelRecord) => void;
  onNavigate: (page: PageId) => void;
}

const colors: Record<string, string> = {
  anthropic: '#ff9167',
  openai: '#35c6a2',
  google: '#5798ff',
  alibaba: '#9060f6',
  moonshotai: '#e854a3',
  other: '#93a4ba',
};
const metrics = { intelligence_index: 'Intelligence', coding_index: 'Coding', agentic_index: 'Agentic' };
type Metric = keyof typeof metrics;
const series = (m: ModelRecord) => (Object.hasOwn(colors, m.lab) ? m.lab : 'other');

function Frontier({
  models,
  metric,
  onSelectModel,
}: Pick<Props, 'models' | 'onSelectModel'> & { metric: Metric }) {
  const [highlight, setHighlight] = useState('');
  const [hover, setHover] = useState('');
  const points = models.flatMap((m) =>
    m.price_blended != null && m.price_blended > 0 && m[metric] != null
      ? [{ id: m.id, label: m.name, x: m.price_blended, y: m[metric], data: m }]
      : [],
  );
  const frontier = computeParetoFrontier(points, true);
  const low = Math.floor(Math.log10(Math.min(0.1, ...points.map((p) => p.x))));
  const high = Math.ceil(Math.log10(Math.max(10, ...points.map((p) => p.x))) * 2) / 2;
  const top = Math.ceil(Math.max(1, ...points.map((p) => p.y)) / 10) * 10;
  const x = (v: number) => (100 * (Math.log10(v) - low)) / (high - low);
  const y = (v: number) => 100 * (1 - v / top);
  const ticks = Array.from({ length: Math.floor(high - low) + 1 }, (_, i) =>
    [1, 2, 5].map((t) => t * 10 ** (low + i)),
  )
    .flat()
    .filter((t) => x(t) <= 100);
  const line = frontier.map((p) => [x(p.x), y(p.y)].join(',')).join(' ');
  const active = points.find((p) => p.id === hover);
  const labels: { x: number; y: number }[] = [];
  return (
    <section className="sheet frontier">
      <div className="sheet-head">
        <h2>
          <ChartScatter size={19} />
          {metrics[metric]} vs. price
        </h2>
        <button
          className="text-action"
          onClick={() => document.getElementById('advanced')?.scrollIntoView({ behavior: 'smooth' })}
        >
          Advanced <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="legend">
        {Object.entries(colors).map(([key, color]) => (
          <button
            key={key}
            aria-pressed={highlight === key}
            style={{ opacity: highlight && highlight !== key ? 0.5 : 1 }}
            onClick={() => setHighlight(highlight === key ? '' : key)}
          >
            <i style={{ background: color }} />
            {key === 'other'
              ? 'Other'
              : key === 'alibaba'
                ? 'Qwen'
                : key === 'moonshotai'
                  ? 'Moonshot'
                  : getLabMeta(key).name}
          </button>
        ))}
      </div>
      {points.length === 0 ? (
        <p className="empty">
          {models.length
            ? 'No positive prices for this selection.'
            : 'No matching scores. See Model explorer for available specs.'}
        </p>
      ) : (
        <div className="plot">
          <span className="vertical">{metrics[metric]} index</span>
          {Array.from({ length: top / 10 + 1 }, (_, i) => (
            <div className="yline" key={i} style={{ top: y(i * 10) + '%' }}>
              <span>{i * 10}</span>
            </div>
          ))}
          {ticks.map((t) => (
            <div key={t} className="xline" style={{ left: x(t) + '%' }}>
              <span>${Number(t.toPrecision(2))}</span>
            </div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="wash" x2="0" y2="1">
                <stop stopColor="#9683ff" stopOpacity=".15" />
                <stop offset="1" stopColor="#9683ff" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <polygon
              points={`${line} ${x(frontier.at(-1)!.x)},100 ${x(frontier[0].x)},100`}
              fill="url(#wash)"
            />
            <polyline
              points={line}
              fill="none"
              stroke="#9683ff"
              strokeWidth="1.8"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points.map((p) => {
            const left = x(p.x),
              topPos = y(p.y);
            const best = frontier.includes(p);
            const crowded = points.some(
              (q) =>
                q !== p &&
                Math.abs(y(q.y) - topPos + 9) < 7 &&
                (left > 70
                  ? x(q.x) <= left + 2 && x(q.x) > left - 22
                  : x(q.x) >= left - 2 && x(q.x) < left + 22),
            );
            const label =
              best &&
              !crowded &&
              labels.length < 5 &&
              !labels.some((l) => Math.abs(l.x - left) < 25 && Math.abs(l.y - topPos) < 19);
            if (label) labels.push({ x: left, y: topPos });
            const dim = highlight && series(p.data) !== highlight;
            return (
              <button
                key={p.id}
                className={'point' + (best ? ' best' : '')}
                style={{
                  left: left + '%',
                  top: topPos + '%',
                  color: colors[series(p.data)],
                  opacity: dim ? 0.15 : 1,
                  zIndex: dim ? 0 : best ? 2 : 1,
                }}
                onMouseEnter={() => setHover(p.id)}
                onMouseLeave={() => setHover('')}
                onFocus={() => setHover(p.id)}
                onBlur={() => setHover('')}
                aria-label={`${p.label}, ${p.y}, ${fmtPrice(p.x)} per million tokens`}
                onClick={() => onSelectModel(p.data)}
              >
                {label && !active && !dim && (
                  <span style={left > 70 ? { right: 0 } : { left: 0 }}>{p.label}</span>
                )}
              </button>
            );
          })}
          {active && (
            <div
              className="point-info"
              style={{ left: Math.max(25, Math.min(75, x(active.x))) + '%', top: y(active.y) + '%' }}
            >
              <strong>{active.label}</strong>
              <br />
              {metrics[metric]} {Number(active.y.toFixed(1))} · {fmtPrice(active.x)}/1M
            </div>
          )}
          <span className="axis">Blended price per 1M tokens (USD, log scale)</span>
        </div>
      )}
      <div className="plot-note">
        <i /> Efficiency frontier <span>·</span> {points.length} priced models
      </div>
    </section>
  );
}

export function Observatory({
  models,
  health,
  onNavigate,
  onSelectModel,
  compareIds,
  onToggleCompare,
}: Props) {
  const [metric, setMetric] = useState<Metric>('intelligence_index');
  const [budget, setBudget] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(8);
  const [sort, setSort] = useState<'score' | 'speed_tps' | 'price_blended' | 'context_window'>('score');
  const [query, setQuery] = useState('');
  const catalog = models
    .filter(
      (m) =>
        (!query.trim() || matchesModel(m, query)) &&
        (!open || m.open_weights) &&
        (!budget || (m.price_blended != null && m.price_blended <= Number(budget))),
    )
    .sort(
      (a, b) =>
        (b[metric] ?? -1) - (a[metric] ?? -1) ||
        (b.release_date ?? '').localeCompare(a.release_date ?? ''),
    );
  const ranked = catalog.filter((m) => m[metric] != null);
  const rows =
    sort === 'score'
      ? catalog
      : [...catalog].sort((a, b) =>
          sort === 'price_blended'
            ? (a[sort] ?? Infinity) - (b[sort] ?? Infinity)
            : (b[sort] ?? -1) - (a[sort] ?? -1),
        );
  const counts = health?.counts;
  return (
    <>
      <div className="market">
        <div className="stamp">
          <i />
          {health?.last_sync?.status === 'error'
            ? 'Last sync failed'
            : health?.syncing
              ? 'Syncing'
              : health?.last_sync?.completed_at
                ? 'Updated ' + fmtRelativeTime(health.last_sync.completed_at)
                : 'Benchmark overview'}
        </div>

        <div className="figures">
          <span>
            <Boxes />
            {(counts?.total_models ?? models.length).toLocaleString('en-US')} models
          </span>
          <span>
            <ChartNoAxesColumn />
            {counts?.benchmarked_models ??
              models.filter((m) => m.intelligence_index != null).length}{' '}
            with index
          </span>
          <span>
            <Layers />
            {counts?.total_providers?.toLocaleString('en-US') ?? '—'} providers
          </span>
          <span>
            <Network />
            {counts?.total_endpoints?.toLocaleString('en-US') ?? '—'} endpoints
          </span>
        </div>
      </div>
      <ReleaseSpotlight
        models={models}
        compareIds={compareIds}
        onToggleCompare={onToggleCompare}
        onSelectModel={onSelectModel}
      />
      <div className="instruments">
        <Frontier models={ranked} metric={metric} onSelectModel={onSelectModel} />
        <section className="sheet rankings">
          <div className="sheet-head">
            <h2>
              <Trophy size={18} />
              Top models
            </h2>
            <select
              aria-label="Benchmark for charts and table"
              value={metric}
              onChange={(e) => setMetric(e.target.value as Metric)}
            >
              {Object.entries(metrics).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="bars">
            {ranked.slice(0, 7).map((m, i) => (
              <button className="rank" key={m.id} onClick={() => onSelectModel(m)}>
                <span>{i + 1}</span>
                <BrandLogo id={m.lab} size={28} />
                <strong>{m.name}</strong>
                <i>
                  <b
                    style={{
                      background: colors[series(m)],
                      width: (100 * m[metric]!) / Math.max(1, ranked[0][metric]!) + '%',
                    }}
                  />
                </i>
                <em>{Number(m[metric]!.toFixed(metric === 'intelligence_index' ? 0 : 1))}</em>
              </button>
            ))}
            {!ranked.length && <p className="empty">No scores match these filters.</p>}
          </div>
          <button className="rank-foot text-action" onClick={() => onNavigate('models')}>
            View full leaderboard <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <section className="sheet finder">
        <div className="sheet-head">
          <h2>
            Model explorer <small>{catalog.length.toLocaleString('en-US')}</small>
          </h2>
          <div className="controls">
            <label className="explorer-search">
              <Search size={15} />
              <input
                type="search"
                aria-label="Search all models"
                placeholder="Search all models"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(8);
                }}
              />
            </label>
            <button aria-pressed={open} onClick={() => setOpen(!open)}>
              {open ? <Check size={15} /> : <SlidersHorizontal size={15} />} Open weights
            </button>
            <select
              aria-label="Maximum blended price per million tokens"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            >
              <option value="">All prices</option>
              {[0.5, 1, 2, 5, 10, 20].map((v) => (
                <option key={v} value={v}>
                  ≤ ${v} / 1M
                </option>
              ))}
            </select>
            <button className="go" onClick={() => onNavigate('compare')}>
              <GitCompareArrows size={16} /> Compare{compareIds.length ? ` (${compareIds.length})` : ''}
            </button>
          </div>
        </div>
        <div className="scan">
          <table>
            <thead>
              <tr>
                <th aria-label="Compare selection" />
                <th>Model</th>
                <th>Developer</th>
                {(['score', 'speed_tps', 'price_blended', 'context_window'] as const).map((key, i) => (
                  <th
                    key={key}
                    aria-sort={
                      sort === key ? (key === 'price_blended' ? 'ascending' : 'descending') : 'none'
                    }
                  >
                    <button onClick={() => setSort(key)}>
                      {[metrics[metric], 'Speed', 'Price / 1M', 'Context'][i]}{' '}
                      {sort === key ? (key === 'price_blended' ? '↑' : '↓') : '↕'}
                    </button>
                  </th>
                ))}
                <th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((m) => {
                const selected = compareIds.includes(selectionId(m));
                return (
                  <tr key={m.id}>
                    <td>
                      <button
                        className="add"
                        aria-label={'Compare ' + m.name}
                        aria-pressed={selected}
                        disabled={!selected && compareIds.length >= 4}
                        onClick={() => onToggleCompare(m)}
                      >
                        {selected ? <Check size={14} /> : <Plus size={14} />}
                      </button>
                    </td>
                    <td>
                      <button onClick={() => onSelectModel(m)}>
                        <BrandLogo id={m.lab} size={27} />
                        {m.name}
                      </button>
                    </td>
                    <td>{getLabMeta(m.lab).name}</td>
                    <td>
                      <strong>
                        {m[metric] != null ? (
                          Number(m[metric]!.toFixed(1))
                        ) : (
                          <span className="unscored">Unscored</span>
                        )}
                      </strong>
                    </td>
                    <td>{fmtSpeed(m.speed_tps)}</td>
                    <td>{fmtPrice(m.price_blended)}</td>
                    <td>{fmtContext(m.context_window)}</td>
                    <td>
                      <button aria-label={'Details for ' + m.name} onClick={() => onSelectModel(m)}>
                        <ChevronRight size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <button
            className="text-action rank-foot"
            onClick={() => {
              setQuery('');
              setBudget('');
              setOpen(false);
            }}
          >
            No matches · Reset filters
          </button>
        )}
        {rows.length > limit && (
          <button className="text-action rank-foot" onClick={() => setLimit(limit + 12)}>
            Show more models
          </button>
        )}
      </section>
    </>
  );
}
