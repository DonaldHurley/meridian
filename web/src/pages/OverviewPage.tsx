import { useMemo, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type { ChangelogEntry, HealthResponse, ModelRecord, NewsItemRecord, PageId } from '../types';
import {
  fmtRelativeTime,
  fmtScore,
  fmtShortDate,
  fmtSpeed,
  fmtTaskCost,
} from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { BrandLogo } from '../components/BrandLogo';
import { DailyNewsBriefing } from '../components/DailyNewsBriefing';
import { HorizontalBarChart, type BarItem } from '../components/charts/HorizontalBarChart';
import {
  ParetoScatterChart,
  type ScatterXMetric,
  type ScatterYMetric,
} from '../components/charts/ParetoScatterChart';
import { LabBadge } from '../components/LabBadge';

interface OverviewPageProps {
  models: ModelRecord[];
  changelog: ChangelogEntry[];
  news: NewsItemRecord[];
  health: HealthResponse | null;
  onSelectModel: (model: ModelRecord) => void;
  onNavigate: (page: PageId) => void;
  onTriggerSync: () => void;
  syncing: boolean;
}

type ExplorerTab =
  | 'intelligence'
  | 'open_weights'
  | 'coding'
  | 'agentic'
  | 'finance'
  | 'engineering'
  | 'strategy'
  | 'healthcare'
  | 'legal'
  | 'speed'
  | 'cost_per_task';

const EXPLORER_TABS: Array<{ id: ExplorerTab; label: string; subtitle: string }> = [
  { id: 'intelligence', label: 'Intelligence', subtitle: 'Artificial Analysis Intelligence Index v5 · Higher is better' },
  { id: 'open_weights', label: 'Open Weights', subtitle: 'Highest-scoring open-weights models on Intelligence Index v5' },
  { id: 'coding', label: 'Coding', subtitle: 'Composite coding benchmark score (FrontierCode, TerminalBench, SciCode)' },
  { id: 'agentic', label: 'Agentic', subtitle: 'Composite agentic evaluation score (AutomationBench, TerminalBench, EnterpriseOps)' },
  { id: 'engineering', label: 'Engineering', subtitle: 'Engineering Capability Index · Higher is better' },
  { id: 'finance', label: 'Finance', subtitle: 'Finance & Accounting Capability Index · Higher is better' },
  { id: 'strategy', label: 'Strategy & Ops', subtitle: 'Strategy & Operations Capability Index · Higher is better' },
  { id: 'healthcare', label: 'Healthcare', subtitle: 'Healthcare & Medical Capability Index · Higher is better' },
  { id: 'legal', label: 'Legal', subtitle: 'Legal Capability Index · Higher is better' },
  { id: 'speed', label: 'Throughput (tok/s)', subtitle: 'Output tokens per second among benchmarked models · Higher is better' },
  { id: 'cost_per_task', label: 'Cost / Task', subtitle: 'Weighted USD per Intelligence Index task (among score ≥ 35) · Lower is better' },
];

export function OverviewPage({
  models,
  changelog,
  news,
  health,
  onSelectModel,
  onNavigate,
  onTriggerSync,
  syncing,
}: OverviewPageProps) {
  // Scatter controls
  const [xMetric, setXMetric] = useState<ScatterXMetric>('task_cost');
  const [yMetric, setYMetric] = useState<ScatterYMetric>('intelligence_index');
  const [logScale, setLogScale] = useState(true);
  const [colorBy, setColorBy] = useState<'lab' | 'license'>('lab');
  const [scatterScope, setScatterScope] = useState<'top45' | 'all' | 'open'>('top45');

  // Bar explorer controls
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('intelligence');
  const [barColorBy, setBarColorBy] = useState<'lab' | 'license'>('lab');
  const [barLimit, setBarLimit] = useState<number>(20);

  const benchmarked = useMemo(
    () =>
      models
        .filter((m) => m.intelligence_index != null)
        .sort((a, b) => (b.intelligence_index ?? 0) - (a.intelligence_index ?? 0)),
    [models]
  );

  // 3 Flagship Mini Strips
  const topIntelligence: BarItem[] = useMemo(
    () =>
      benchmarked.slice(0, 8).map((m) => ({
        model: m,
        value: m.intelligence_index!,
        formatted: fmtScore(m.intelligence_index),
      })),
    [benchmarked]
  );

  const topSpeed: BarItem[] = useMemo(
    () =>
      benchmarked
        .filter((m) => m.speed_tps != null && (m.intelligence_index ?? 0) >= 30)
        .sort((a, b) => (b.speed_tps ?? 0) - (a.speed_tps ?? 0))
        .slice(0, 8)
        .map((m) => ({
          model: m,
          value: m.speed_tps!,
          formatted: fmtSpeed(m.speed_tps),
        })),
    [benchmarked]
  );

  const lowestTaskCost: BarItem[] = useMemo(() => {
    const eligible = benchmarked
      .filter((m) => m.task_cost_usd != null && m.task_cost_usd > 0 && (m.intelligence_index ?? 0) >= 35)
      .sort((a, b) => (a.task_cost_usd ?? Infinity) - (b.task_cost_usd ?? Infinity))
      .slice(0, 8);
    return eligible.map((m) => ({
      model: m,
      value: m.task_cost_usd!,
      formatted: fmtTaskCost(m.task_cost_usd),
    }));
  }, [benchmarked]);

  // Scatter dataset
  const scatterModels = useMemo(() => {
    if (scatterScope === 'open') {
      return benchmarked.filter((m) => m.open_weights);
    }
    if (scatterScope === 'top45') {
      return benchmarked.slice(0, 50);
    }
    return benchmarked;
  }, [benchmarked, scatterScope]);

  // Explorer bar chart items
  const explorerItems: BarItem[] = useMemo(() => {
    let list: Array<{ model: ModelRecord; value: number; formatted: string }> = [];
    switch (explorerTab) {
      case 'intelligence':
        list = benchmarked.map((m) => ({
          model: m,
          value: m.intelligence_index!,
          formatted: fmtScore(m.intelligence_index),
        }));
        break;
      case 'open_weights':
        list = benchmarked
          .filter((m) => m.open_weights)
          .map((m) => ({
            model: m,
            value: m.intelligence_index!,
            formatted: fmtScore(m.intelligence_index),
          }));
        break;
      case 'coding':
        list = models
          .filter((m) => m.coding_index != null)
          .sort((a, b) => (b.coding_index ?? 0) - (a.coding_index ?? 0))
          .map((m) => ({
            model: m,
            value: m.coding_index!,
            formatted: fmtScore(m.coding_index, 1),
          }));
        break;
      case 'agentic':
        list = models
          .filter((m) => m.agentic_index != null)
          .sort((a, b) => (b.agentic_index ?? 0) - (a.agentic_index ?? 0))
          .map((m) => ({
            model: m,
            value: m.agentic_index!,
            formatted: fmtScore(m.agentic_index, 1),
          }));
        break;
      case 'engineering':
        list = benchmarked
          .filter((m) => m.capability_indices?.engineering != null)
          .sort((a, b) => (b.capability_indices.engineering ?? 0) - (a.capability_indices.engineering ?? 0))
          .map((m) => ({
            model: m,
            value: m.capability_indices.engineering!,
            formatted: fmtScore(m.capability_indices.engineering),
          }));
        break;
      case 'finance':
        list = benchmarked
          .filter((m) => m.capability_indices?.finance_and_accounting != null)
          .sort(
            (a, b) =>
              (b.capability_indices.finance_and_accounting ?? 0) -
              (a.capability_indices.finance_and_accounting ?? 0)
          )
          .map((m) => ({
            model: m,
            value: m.capability_indices.finance_and_accounting!,
            formatted: fmtScore(m.capability_indices.finance_and_accounting),
          }));
        break;
      case 'strategy':
        list = benchmarked
          .filter((m) => m.capability_indices?.strategy_and_ops != null)
          .sort(
            (a, b) =>
              (b.capability_indices.strategy_and_ops ?? 0) -
              (a.capability_indices.strategy_and_ops ?? 0)
          )
          .map((m) => ({
            model: m,
            value: m.capability_indices.strategy_and_ops!,
            formatted: fmtScore(m.capability_indices.strategy_and_ops),
          }));
        break;
      case 'healthcare':
        list = benchmarked
          .filter((m) => m.capability_indices?.healthcare_and_medical != null)
          .sort(
            (a, b) =>
              (b.capability_indices.healthcare_and_medical ?? 0) -
              (a.capability_indices.healthcare_and_medical ?? 0)
          )
          .map((m) => ({
            model: m,
            value: m.capability_indices.healthcare_and_medical!,
            formatted: fmtScore(m.capability_indices.healthcare_and_medical),
          }));
        break;
      case 'legal':
        list = benchmarked
          .filter((m) => m.capability_indices?.legal != null)
          .sort((a, b) => (b.capability_indices.legal ?? 0) - (a.capability_indices.legal ?? 0))
          .map((m) => ({
            model: m,
            value: m.capability_indices.legal!,
            formatted: fmtScore(m.capability_indices.legal),
          }));
        break;
      case 'speed':
        list = benchmarked
          .filter((m) => m.speed_tps != null)
          .sort((a, b) => (b.speed_tps ?? 0) - (a.speed_tps ?? 0))
          .map((m) => ({
            model: m,
            value: m.speed_tps!,
            formatted: fmtSpeed(m.speed_tps),
          }));
        break;
      case 'cost_per_task':
        list = benchmarked
          .filter((m) => m.task_cost_usd != null && m.task_cost_usd > 0 && (m.intelligence_index ?? 0) >= 35)
          .sort((a, b) => (a.task_cost_usd ?? Infinity) - (b.task_cost_usd ?? Infinity))
          .map((m) => ({
            model: m,
            value: m.task_cost_usd!,
            formatted: fmtTaskCost(m.task_cost_usd),
          }));
        break;
    }
    return list.slice(0, barLimit);
  }, [benchmarked, models, explorerTab, barLimit]);

  const activeExplorerMeta = EXPLORER_TABS.find((t) => t.id === explorerTab)!;

  const modelLookup = useMemo(() => {
    const map = new Map<string, ModelRecord>();
    for (const m of models) map.set(m.id, m);
    return map;
  }, [models]);

  const leaderIntelligence = benchmarked[0] || null;
  const leaderFastest = topSpeed[0]?.model || null;
  const leaderValue = useMemo(
    () =>
      benchmarked
        .filter((m) => (m.intelligence_index ?? 0) >= 50 && m.task_cost_usd != null && m.task_cost_usd > 0)
        .sort((a, b) => (a.task_cost_usd ?? Infinity) - (b.task_cost_usd ?? Infinity))[0] ||
      lowestTaskCost[0]?.model ||
      null,
    [benchmarked, lowestTaskCost]
  );
  const leaderOpen = useMemo(
    () => benchmarked.find((m) => m.open_weights) || null,
    [benchmarked]
  );

  return (
    <>
      {/* Editorial Masthead */}
      <section className="masthead animate-rise">
        <div className="masthead-copy">
          <h1>Independent analysis of AI models &amp; API providers</h1>
          <p className="masthead-subtitle">
            Self-updating benchmarks across intelligence, throughput, latency, and multi-provider
            pricing—automatically synchronized from open catalogs and live endpoint telemetry.
          </p>
          <div className="masthead-meta">
            <span className="meta-stat">
              <strong>
                <AnimatedNumber value={health?.counts.total_models ?? models.length} />
              </strong>{' '}
              models indexed
            </span>
            <span className="meta-stat">
              <strong>
                <AnimatedNumber value={health?.counts.benchmarked_models ?? benchmarked.length} />
              </strong>{' '}
              AA-benchmarked
            </span>
            <span className="meta-stat">
              <strong>
                <AnimatedNumber value={health?.counts.total_providers ?? 355} />
              </strong>{' '}
              API providers
            </span>
            <span className="meta-stat">
              <strong>
                <AnimatedNumber value={health?.counts.total_endpoints ?? 9047} />
              </strong>{' '}
              live quotes
            </span>
            {health?.last_sync?.completed_at && (
              <span className="meta-stat">
                Updated <strong>{fmtRelativeTime(health.last_sync.completed_at)}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="masthead-actions">
          <button
            id="hero-explore-models"
            className="btn btn-primary"
            onClick={() => onNavigate('models')}
          >
            Full Leaderboard <ArrowRight size={15} />
          </button>
          <button
            id="hero-compare-providers"
            className="btn"
            onClick={() => onNavigate('providers')}
          >
            API Providers
          </button>
          <button
            id="hero-sync-now"
            className="btn"
            onClick={onTriggerSync}
            disabled={syncing}
            title="Fetch fresh data from all upstream feeds now"
          >
            <RefreshCw size={14} className={syncing ? 'spin' : ''} />
            {syncing ? 'Syncing…' : 'Sync Live'}
          </button>
        </div>
      </section>

      {/* Category Leaders Spotlight Strip with Brand Logos */}
      <section className="leaders-grid animate-rise stagger-1" aria-label="Category leaders">
        {(
          [
            {
              tag: '#1 Intelligence',
              badge: 'Frontier',
              model: leaderIntelligence,
              metric: leaderIntelligence ? `${fmtScore(leaderIntelligence.intelligence_index)} / 100` : '—',
              sub: leaderIntelligence ? `${fmtSpeed(leaderIntelligence.speed_tps)} · ${fmtTaskCost(leaderIntelligence.task_cost_usd)}/task` : '',
            },
            {
              tag: 'Fastest Frontier',
              badge: 'Throughput',
              model: leaderFastest,
              metric: leaderFastest ? fmtSpeed(leaderFastest.speed_tps) : '—',
              sub: leaderFastest ? `Index ${fmtScore(leaderFastest.intelligence_index)} · ${fmtTaskCost(leaderFastest.task_cost_usd)}/task` : '',
            },
            {
              tag: 'Best Value Frontier',
              badge: 'Index ≥ 50',
              model: leaderValue,
              metric: leaderValue ? fmtTaskCost(leaderValue.task_cost_usd) : '—',
              sub: leaderValue ? `Index ${fmtScore(leaderValue.intelligence_index)} · ${fmtSpeed(leaderValue.speed_tps)}` : '',
            },
            {
              tag: '#1 Open Weights',
              badge: 'Self-Hostable',
              model: leaderOpen,
              metric: leaderOpen ? `${fmtScore(leaderOpen.intelligence_index)} / 100` : '—',
              sub: leaderOpen ? `${leaderOpen.host_count} hosts · ${fmtTaskCost(leaderOpen.task_cost_usd)}/task` : '',
            },
          ] as const
        ).map((card) => {
          if (!card.model) return null;
          const m = card.model;
          const meta = getLabMeta(m.lab);
          return (
            <button
              key={card.tag}
              className="leader-card"
              style={{ ['--leader-accent' as string]: meta.color }}
              onClick={() => onSelectModel(m)}
            >
              <div className="leader-eyebrow">
                <span>{card.tag}</span>
                <span className="badge badge-neutral">{card.badge}</span>
              </div>
              <div className="leader-main">
                <BrandLogo id={m.lab} size={34} />
                <div style={{ minWidth: 0 }}>
                  <div className="leader-name">{m.name}</div>
                  <div className="leader-lab">{meta.name}</div>
                </div>
              </div>
              <div className="leader-foot">
                <span className="leader-metric">{card.metric}</span>
                <span className="leader-sub">{card.sub}</span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Live Daily AI News, Official Lab Updates & Frontier Rumours */}
      <DailyNewsBriefing items={news} onRefresh={onTriggerSync} syncing={syncing} />

      {/* 3 Flagship Snapshot Strips */}
      <section className="grid-3 animate-rise stagger-2" aria-label="Headline model rankings">
        <div className="panel">
          <div className="panel-header panel-header-nowrap">
            <div className="panel-title-group">
              <h3>Intelligence</h3>
              <span className="panel-subtitle">AA Intelligence Index v5 · Higher is better</span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('models')}>
              All →
            </button>
          </div>
          <div className="panel-body">
            <HorizontalBarChart
              items={topIntelligence}
              maxValue={70}
              compact
              animKey="mini-intel"
              onSelectModel={onSelectModel}
            />
          </div>
        </div>

        <div className="panel">
          <div className="panel-header panel-header-nowrap">
            <div className="panel-title-group">
              <h3>Output Speed</h3>
              <span className="panel-subtitle">Tokens/sec (Index ≥ 30) · Higher is better</span>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setExplorerTab('speed');
                document.getElementById('capability-explorer')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              More →
            </button>
          </div>
          <div className="panel-body">
            <HorizontalBarChart
              items={topSpeed}
              compact
              animKey="mini-speed"
              onSelectModel={onSelectModel}
            />
          </div>
        </div>

        <div className="panel">
          <div className="panel-header panel-header-nowrap">
            <div className="panel-title-group">
              <h3>Cost per Task</h3>
              <span className="panel-subtitle">Frontier models (Index ≥ 35) · Lower is better</span>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setExplorerTab('cost_per_task');
                document.getElementById('capability-explorer')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              More →
            </button>
          </div>
          <div className="panel-body">
            <HorizontalBarChart
              items={lowestTaskCost}
              compact
              animKey="mini-cost"
              onSelectModel={onSelectModel}
            />
          </div>
        </div>
      </section>

      {/* Interactive Pareto Efficiency Frontier Scatter Plot */}
      <section className="panel animate-rise stagger-3" aria-label="Pareto efficiency scatter chart">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2>Pareto Efficiency Frontier</h2>
            <span className="panel-subtitle">
              Inspect intelligence-vs-cost and speed tradeoffs · Dashed line marks Pareto-optimal models
            </span>
          </div>

          <div className="toolbar-group">
            <div className="segmented" role="group" aria-label="X-axis metric">
              {(
                [
                  ['task_cost', 'Cost / Task'],
                  ['price_blended', 'Price / 1M'],
                  ['speed_tps', 'Speed (t/s)'],
                  ['ttft_sec', 'TTFT'],
                ] as Array<[ScatterXMetric, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  id={`scatter-x-${id}`}
                  className={`seg-btn${xMetric === id ? ' active' : ''}`}
                  onClick={() => setXMetric(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              id="scatter-y-select"
              className="select"
              style={{ height: 32, fontSize: '0.8rem' }}
              value={yMetric}
              onChange={(e) => setYMetric(e.target.value as ScatterYMetric)}
              aria-label="Y-axis metric"
            >
              <option value="intelligence_index">Y: Intelligence Index</option>
              <option value="coding_index">Y: Coding Index</option>
              <option value="agentic_index">Y: Agentic Index</option>
              <option value="engineering">Y: Engineering Index</option>
              <option value="finance_and_accounting">Y: Finance Index</option>
            </select>

            <button
              id="scatter-scale-toggle"
              className="btn btn-sm"
              onClick={() => setLogScale((s) => !s)}
            >
              {logScale ? 'Log Scale' : 'Linear Scale'}
            </button>

            <button
              id="scatter-color-toggle"
              className="btn btn-sm"
              onClick={() => setColorBy((c) => (c === 'lab' ? 'license' : 'lab'))}
            >
              Color: {colorBy === 'lab' ? 'Lab' : 'Open vs Prop'}
            </button>

            <div className="segmented">
              <button
                className={`seg-btn${scatterScope === 'top45' ? ' active' : ''}`}
                onClick={() => setScatterScope('top45')}
              >
                Top 50
              </button>
              <button
                className={`seg-btn${scatterScope === 'open' ? ' active' : ''}`}
                onClick={() => setScatterScope('open')}
              >
                Open Weights
              </button>
              <button
                className={`seg-btn${scatterScope === 'all' ? ' active' : ''}`}
                onClick={() => setScatterScope('all')}
              >
                All ({benchmarked.length})
              </button>
            </div>
          </div>
        </div>

        <div className="panel-body">
          <ParetoScatterChart
            models={scatterModels}
            xMetric={xMetric}
            yMetric={yMetric}
            logScale={logScale}
            colorBy={colorBy}
            onSelectModel={onSelectModel}
          />
        </div>
      </section>

      {/* Capability Indexes & Benchmarks Bar Explorer + Recent Releases Changelog */}
      <section id="capability-explorer" className="grid-sidebar grid-explorer-split">
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2>{activeExplorerMeta.label} Rankings</h2>
              <span className="panel-subtitle">{activeExplorerMeta.subtitle}</span>
            </div>
            <div className="toolbar-group">
              <button
                className="btn btn-sm"
                onClick={() => setBarColorBy((c) => (c === 'lab' ? 'license' : 'lab'))}
              >
                {barColorBy === 'lab' ? 'By Lab' : 'Open vs Prop'}
              </button>
              <select
                className="select"
                style={{ height: 30, fontSize: '0.78rem' }}
                value={barLimit}
                onChange={(e) => setBarLimit(Number(e.target.value))}
                aria-label="Number of models shown"
              >
                <option value={15}>Top 15</option>
                <option value={20}>Top 20</option>
                <option value={35}>Top 35</option>
              </select>
            </div>
          </div>

          <div className="toolbar" style={{ padding: '10px 18px' }}>
            <div className="pill-row">
              {EXPLORER_TABS.map((t) => (
                <button
                  key={t.id}
                  id={`explorer-tab-${t.id}`}
                  className={`pill${explorerTab === t.id ? ' active' : ''}`}
                  onClick={() => setExplorerTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body">
            <HorizontalBarChart
              items={explorerItems}
              colorBy={barColorBy}
              showRank
              animKey={`exp-${explorerTab}-${barColorBy}-${barLimit}`}
              onSelectModel={onSelectModel}
            />
          </div>
        </div>

        {/* Changelog & Recent Frontier Releases */}
        <div className="panel">
          <div className="panel-header panel-header-nowrap">
            <div className="panel-title-group">
              <h2>Releases &amp; Live Changelog</h2>
              <span className="panel-subtitle">
                Auto-tracked launches, price shifts &amp; benchmark updates
              </span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('pipeline')}>
              Sync Log →
            </button>
          </div>
          <div className="changelog-list">
            {changelog.slice(0, 14).map((entry) => {
              const linkedModel = modelLookup.get(entry.model_id);
              const badgeClass =
                entry.event_type === 'price_drop'
                  ? 'badge-emerald'
                  : entry.event_type === 'price_increase'
                    ? 'badge-rose'
                    : entry.event_type === 'score_update'
                      ? 'badge-blue'
                      : 'badge-neutral';
              const badgeLabel =
                entry.event_type === 'release'
                  ? 'Release'
                  : entry.event_type === 'new_model'
                    ? 'New'
                    : entry.event_type === 'price_drop'
                      ? 'Price Drop'
                      : entry.event_type === 'price_increase'
                        ? 'Price Up'
                        : entry.event_type === 'score_update'
                          ? 'Score'
                          : 'Speed';

              return (
                <div
                  key={entry.id}
                  className="changelog-item"
                  onClick={() => linkedModel && onSelectModel(linkedModel)}
                >
                  <span className="changelog-date">{fmtShortDate(entry.occurred_at)}</span>
                  <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <LabBadge lab={entry.lab} showName={false} small />
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {entry.model_name}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: '0.76rem',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {entry.summary}
                    </div>
                  </div>
                </div>
              );
            })}
            {changelog.length === 0 && (
              <div className="empty-state">No changelog entries recorded yet.</div>
            )}
          </div>
        </div>
      </section>

      {/* Quick Spotlight Callout Row to Interactive Tools */}
      <section className="grid-3" aria-label="Interactive analysis tools">
        <div className="pick-card">
          <span className="pick-eyebrow">Custom Index Builder</span>
          <h3>Weight benchmarks to match your workload</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Dial sliders across Intelligence, Coding, Agentic, Throughput, Latency, Price, and
            Context Window to generate a live custom leaderboard.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: 6 }}>
            <button className="btn btn-sm" onClick={() => onNavigate('tools')}>
              Open Custom Index →
            </button>
          </div>
        </div>

        <div className="pick-card">
          <span className="pick-eyebrow">Multi-Provider Arbitrage</span>
          <h3>Compare hosting quotes across {health?.counts.total_providers ?? 350}+ providers</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Inspect official lab pricing alongside cloud &amp; inference hosts—including prompt
            caching rates, spread discounts, and live 24h uptime.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: 6 }}>
            <button className="btn btn-sm" onClick={() => onNavigate('providers')}>
              Explore Provider Matrix →
            </button>
          </div>
        </div>

        <div className="pick-card">
          <span className="pick-eyebrow">Workload Cost &amp; Recommender</span>
          <h3>Estimate monthly spend &amp; optimal picks</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Model daily volume, cache hit ratios, and budget constraints to uncover the highest
            intelligence model inside your target spend.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: 6 }}>
            <button className="btn btn-sm" onClick={() => onNavigate('tools')}>
              Launch Calculator →
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
