import {
  baseModelName,
  classifyEffort,
  compactDisplayName,
  EFFORT_BUCKETS,
  effortLabel,
  filterByEfforts,
  selectionId,
  shortEffortLabel,
  type EffortBucket,
} from '../utils/efforts';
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
import { fmtContext, fmtPrice, fmtRelativeTime, fmtSpeed, fmtTaskCost } from '../utils/format';
import { computeParetoFrontier } from '../utils/pareto';
import { getLabMeta } from '../utils/labs';
import { BrandLogo } from './BrandLogo';

interface Props {
  models: ModelRecord[];
  allConfigs: ModelRecord[];
  viewMode: 'all' | 'best';
  onChangeViewMode: (mode: 'all' | 'best') => void;
  selectedEfforts: EffortBucket[];
  onToggleEffort: (effort: EffortBucket) => void;
  onClearEfforts: () => void;
  health: HealthResponse | null;
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
  onSelectModel: (model: ModelRecord) => void;
  onNavigate: (page: PageId, query?: string) => void;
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

type FrontierXAxis = 'task_cost_usd' | 'price_blended';

function Frontier({
  models,
  metric,
  viewMode,
  hoverId,
  onHover,
  onSelectModel,
}: Pick<Props, 'models' | 'viewMode' | 'onSelectModel'> & {
  metric: Metric;
  hoverId: string;
  onHover: (id: string) => void;
}) {
  const [highlight, setHighlight] = useState('');
  const [xAxisOverride, setXAxisOverride] = useState<FrontierXAxis | null>(null);
  const xAxis: FrontierXAxis =
    xAxisOverride ?? (viewMode === 'all' && metric === 'intelligence_index' ? 'task_cost_usd' : 'price_blended');

  const points = models.flatMap((m) => {
    const xv = m[xAxis];
    const yv = m[metric];
    return xv != null && xv > 0 && yv != null
      ? [{ id: m.id, label: compactDisplayName(m), x: xv, y: yv, data: m }]
      : [];
  });
  const frontier = computeParetoFrontier(points, true);
  const low = points.length
    ? Math.floor(Math.log10(Math.min(0.1, ...points.map((p) => p.x))) * 2) / 2
    : -1;
  const high = points.length
    ? Math.ceil(Math.log10(Math.max(10, ...points.map((p) => p.x))) * 2) / 2
    : 1.5;
  const top = points.length ? Math.ceil(Math.max(1, ...points.map((p) => p.y)) / 10) * 10 : 70;
  const x = (v: number) => (100 * (Math.log10(v) - low)) / Math.max(0.5, high - low);
  const y = (v: number) => 100 * (1 - v / top);

  const span = high - low;
  const mults = span > 3.2 ? [1, 3] : [1, 2, 5];
  const rawTicks = Array.from(
    { length: Math.ceil(high) - Math.floor(low) + 1 },
    (_, i) => mults.map((t) => t * 10 ** (Math.floor(low) + i)),
  )
    .flat()
    .filter((t) => x(t) >= -0.01 && x(t) <= 100.01);
  const ticks: number[] = [];
  for (const t of rawTicks) {
    if (!ticks.length || x(t) - x(ticks.at(-1)!) >= 8.5) ticks.push(t);
  }

  const line = frontier.map((p) => [x(p.x), y(p.y)].join(',')).join(' ');
  const active = points.find((p) => p.id === hoverId);
  const siblings = active
    ? points
        .filter((p) => p.data.slug === active.data.slug)
        .sort((a, b) => a.x - b.x || a.y - b.y)
    : [];
  const siblingLine =
    siblings.length >= 2 ? siblings.map((p) => [x(p.x), y(p.y)].join(',')).join(' ') : '';
  const stacked = active
    ? points.filter(
        (p) =>
          p.id !== active.id &&
          Math.abs(x(p.x) - x(active.x)) < 1.2 &&
          Math.abs(y(p.y) - y(active.y)) < 2.5,
      )
    : [];
  const activeEffort = active ? effortLabel(active.data) : null;
  const labels: { x: number; y: number }[] = [];
  return (
    <section className="sheet frontier">
      <div className="sheet-head">
        <h2>
          <ChartScatter size={19} />
          {metrics[metric]} vs. {xAxis === 'task_cost_usd' ? 'task cost' : 'price'}
        </h2>
        <div className="sheet-actions">
          <div className="axis-toggle" role="group" aria-label="X-axis metric">
            <button
              type="button"
              aria-pressed={xAxis === 'task_cost_usd'}
              onClick={() => setXAxisOverride('task_cost_usd')}
            >
              Task cost
            </button>
            <button
              type="button"
              aria-pressed={xAxis === 'price_blended'}
              onClick={() => setXAxisOverride('price_blended')}
            >
              Price / 1M
            </button>
          </div>
          <button
            className="text-action"
            onClick={() => document.getElementById('advanced')?.scrollIntoView({ behavior: 'smooth' })}
          >
            Advanced <ArrowUpRight size={15} />
          </button>
        </div>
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
            ? xAxis === 'task_cost_usd'
              ? 'No task cost measurements for this selection. Switch to Price / 1M to view priced entries.'
              : 'No positive prices for this selection.'
            : 'No matching scores. See Model explorer for available specs.'}
        </p>
      ) : (
        <div className={'plot' + (points.length > 100 ? ' dense' : '')}>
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
            {siblingLine && (
              <polyline
                points={siblingLine}
                fill="none"
                stroke={colors[series(active!.data)]}
                strokeWidth="2"
                opacity="0.85"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {points.map((p) => {
            const left = x(p.x),
              topPos = y(p.y);
            const best = frontier.includes(p);
            const isSibling = siblings.length >= 2 && p.data.slug === active?.data.slug;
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
            const dim =
              (highlight && series(p.data) !== highlight) || (siblings.length >= 2 && !isSibling);
            return (
              <button
                key={p.id}
                className={'point' + (best ? ' best' : '') + (isSibling ? ' sibling' : '')}
                style={{
                  left: left + '%',
                  top: topPos + '%',
                  color: colors[series(p.data)],
                  opacity: dim ? 0.18 : 1,
                  zIndex: dim ? 0 : isSibling ? 3 : best ? 2 : 1,
                }}
                onMouseEnter={() => onHover(p.id)}
                onMouseLeave={() => onHover('')}
                onFocus={() => onHover(p.id)}
                onBlur={() => onHover('')}
                aria-label={`${p.label}, ${p.y}, ${
                  xAxis === 'task_cost_usd' ? fmtTaskCost(p.x) + ' per task' : fmtPrice(p.x) + ' per million tokens'
                }`}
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
              className={'point-info' + (y(active.y) < 22 ? ' below' : '')}
              style={{ left: Math.max(25, Math.min(75, x(active.x))) + '%', top: y(active.y) + '%' }}
            >
              <strong>{baseModelName(active.data)}</strong>
              {activeEffort && (
                <span className="effort-tag">{shortEffortLabel(activeEffort)}</span>
              )}
              <br />
              {metrics[metric]} {Number(active.y.toFixed(1))}
              {active.data.task_cost_usd != null && <> · {fmtTaskCost(active.data.task_cost_usd)}/task</>}
              {active.data.price_blended != null && <> · {fmtPrice(active.data.price_blended)}/1M</>}
              {stacked.length > 0 && (
                <div className="point-info-extra">
                  {stacked.slice(0, 3).map((s) => (
                    <div key={s.id}>
                      {s.label}: {Number(s.y.toFixed(1))}
                    </div>
                  ))}
                  {stacked.length > 3 && <div>+{stacked.length - 3} more at this position</div>}
                </div>
              )}
            </div>
          )}
          <span className="axis">
            {xAxis === 'task_cost_usd'
              ? 'Cost per Intelligence Index task (USD, log scale)'
              : 'Blended price per 1M tokens (USD, log scale)'}
          </span>
        </div>
      )}
      <div className="plot-note">
        <i /> Efficiency frontier <span>·</span> {points.length}{' '}
        {xAxis === 'task_cost_usd'
          ? viewMode === 'all'
            ? 'settings with task cost'
            : 'models with task cost'
          : viewMode === 'all'
            ? 'priced settings'
            : 'priced models'}
      </div>
    </section>
  );
}

export function Observatory({
  models,
  allConfigs,
  viewMode,
  onChangeViewMode,
  selectedEfforts,
  onToggleEffort,
  onClearEfforts,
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
  const [sort, setSort] = useState<'score' | 'task_cost_usd' | 'speed_tps' | 'price_blended' | 'context_window'>('score');
  const [query, setQuery] = useState('');
  const [hoverId, setHoverId] = useState('');

  const sourcePool = viewMode === 'all' ? allConfigs : models;
  const preEffortCatalog = sourcePool
    .filter(
      (m) =>
        (!query.trim() || matchesModel(m, query)) &&
        (!open || m.open_weights) &&
        (!budget || (m.price_blended != null && m.price_blended <= Number(budget))),
    );
  const catalog = (
    viewMode === 'all' ? filterByEfforts(preEffortCatalog, selectedEfforts) : preEffortCatalog
  ).sort(
    (a, b) =>
      (b[metric] ?? -1) - (a[metric] ?? -1) ||
      (b.release_date ?? '').localeCompare(a.release_date ?? ''),
  );
  const ranked = catalog.filter((m) => m[metric] != null);
  const rows =
    sort === 'score'
      ? catalog
      : [...catalog].sort((a, b) =>
          sort === 'price_blended' || sort === 'task_cost_usd'
            ? (a[sort] ?? Infinity) - (b[sort] ?? Infinity)
            : (b[sort] ?? -1) - (a[sort] ?? -1),
        );

  const effortCounts = new Map<EffortBucket, number>();
  for (const m of preEffortCatalog) {
    if (m[metric] == null) continue;
    const bucket = classifyEffort(m);
    effortCounts.set(bucket, (effortCounts.get(bucket) ?? 0) + 1);
  }
  const allScoredCount = allConfigs.filter((m) => m[metric] != null).length;
  const bestScoredCount = models.filter((m) => m[metric] != null).length;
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
      <section className="effort-bar" aria-label="Reasoning settings controls">
        <div className="effort-mode" role="group" aria-label="Display mode">
          <button
            type="button"
            aria-pressed={viewMode === 'all'}
            onClick={() => onChangeViewMode('all')}
          >
            All settings <span>{allScoredCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'best'}
            onClick={() => onChangeViewMode('best')}
          >
            Best per model <span>{bestScoredCount}</span>
          </button>
        </div>
        {viewMode === 'all' && (
          <div className="effort-filters" role="group" aria-label="Filter by reasoning effort">
            <button
              type="button"
              aria-pressed={selectedEfforts.length === 0}
              onClick={onClearEfforts}
            >
              All
            </button>
            {EFFORT_BUCKETS.map((b) => {
              const count = effortCounts.get(b.id) ?? 0;
              const active = selectedEfforts.includes(b.id);
              if (count === 0 && !active) return null;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleEffort(b.id)}
                >
                  {b.label} <span>{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
      <div className="instruments">
        <Frontier
          models={ranked}
          metric={metric}
          viewMode={viewMode}
          hoverId={hoverId}
          onHover={setHoverId}
          onSelectModel={onSelectModel}
        />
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
          <div className={'bars' + (viewMode === 'all' ? ' bars-scroll' : '')}>
            {ranked.slice(0, viewMode === 'all' ? 20 : 7).map((m, i) => {
              const effort = effortLabel(m);
              return (
                <button
                  className="rank"
                  key={m.id}
                  title={m.name}
                  onMouseEnter={() => setHoverId(m.id)}
                  onMouseLeave={() => setHoverId('')}
                  onFocus={() => setHoverId(m.id)}
                  onBlur={() => setHoverId('')}
                  onClick={() => onSelectModel(m)}
                >
                  <span>{i + 1}</span>
                  <BrandLogo id={m.lab} size={28} />
                  <span className="rank-name">
                    <strong>{baseModelName(m)}</strong>
                    {viewMode === 'all' && effort && (
                      <span className="effort-tag">{shortEffortLabel(effort)}</span>
                    )}
                  </span>
                  <i>
                    <b
                      style={{
                        background: colors[series(m)],
                        width: (100 * m[metric]!) / Math.max(1, ranked[0][metric]!) + '%',
                      }}
                    />
                  </i>
                  <em>
                    {viewMode === 'all' || metric !== 'intelligence_index'
                      ? m[metric]!.toFixed(1)
                      : Math.round(m[metric]!)}
                  </em>
                </button>
              );
            })}
            {!ranked.length && <p className="empty">No scores match these filters.</p>}
          </div>
          <button
            className="rank-foot text-action"
            onClick={() => onNavigate('models', viewMode === 'all' ? 'settings=aa' : undefined)}
          >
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
                {(['score', 'task_cost_usd', 'speed_tps', 'price_blended', 'context_window'] as const).map((key, i) => {
                  const asc = key === 'price_blended' || key === 'task_cost_usd';
                  return (
                    <th
                      key={key}
                      aria-sort={
                        sort === key ? (asc ? 'ascending' : 'descending') : 'none'
                      }
                    >
                      <button onClick={() => setSort(key)}>
                        {[metrics[metric], 'Cost / task', 'Speed', 'Price / 1M', 'Context'][i]}{' '}
                        {sort === key ? (asc ? '↑' : '↓') : '↕'}
                      </button>
                    </th>
                  );
                })}
                <th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((m) => {
                const selected = compareIds.includes(selectionId(m));
                const effort = effortLabel(m);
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
                        <span>{baseModelName(m)}</span>
                        {viewMode === 'all' && effort && (
                          <span className="effort-tag">{shortEffortLabel(effort)}</span>
                        )}
                        {viewMode === 'best' && (m.aa_variants?.length ?? 0) > 1 && (
                          <span className="effort-tag muted">
                            {m.aa_variants!.length} settings
                          </span>
                        )}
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
                    <td>{fmtTaskCost(m.task_cost_usd)}</td>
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
              onClearEfforts();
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
