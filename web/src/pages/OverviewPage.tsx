import { useMemo, useState } from 'react';
import { Observatory } from '../components/Observatory';
import type { ChangelogEntry, HealthResponse, ModelRecord, NewsItemRecord, PageId } from '../types';
import {
  fmtScore,
  fmtShortDate,
  fmtSpeed,
  fmtTaskCost,
} from '../utils/format';
import { DailyNewsBriefing } from '../components/DailyNewsBriefing';
import { HorizontalBarChart, type BarItem } from '../components/charts/HorizontalBarChart';
import {
  ParetoScatterChart,
  type ScatterXMetric,
  type ScatterYMetric,
} from '../components/charts/ParetoScatterChart';
import { LabBadge } from '../components/LabBadge';
import { configurations, filterByEfforts, type EffortBucket } from '../utils/efforts';

interface OverviewPageProps {
  models: ModelRecord[];
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
  changelog: ChangelogEntry[];
  news: NewsItemRecord[];
  health: HealthResponse | null;
  onSelectModel: (model: ModelRecord) => void;
  onNavigate: (page: PageId, query?: string) => void;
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
  models, compareIds, onToggleCompare,
  changelog,
  news,
  health,
  onSelectModel,
  onNavigate,
  onTriggerSync,
  syncing,
}: OverviewPageProps) {
  // Reasoning settings mode & filter (shared across Observatory, Advanced scatter & Capability rankings)
  const [viewMode, setViewMode] = useState<'all' | 'best'>('all');
  const [selectedEfforts, setSelectedEfforts] = useState<EffortBucket[]>([]);

  const toggleEffort = (bucket: EffortBucket) => {
    setSelectedEfforts((prev) =>
      prev.includes(bucket) ? prev.filter((e) => e !== bucket) : [...prev, bucket]
    );
  };
  const clearEfforts = () => setSelectedEfforts([]);

  const allConfigs = useMemo(() => configurations(models), [models]);
  const effectiveModels = useMemo(
    () => (viewMode === 'all' ? filterByEfforts(allConfigs, selectedEfforts) : models),
    [viewMode, allConfigs, selectedEfforts, models]
  );

  // Scatter controls
  const [xMetric, setXMetric] = useState<ScatterXMetric>('task_cost');
  const [yMetric, setYMetric] = useState<ScatterYMetric>('intelligence_index');
  const [logScale, setLogScale] = useState(true);
  const [colorBy, setColorBy] = useState<'lab' | 'license'>('lab');
  const [scatterScope, setScatterScope] = useState<'top45' | 'all' | 'open'>('all');

  // Bar explorer controls
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('intelligence');
  const [barColorBy, setBarColorBy] = useState<'lab' | 'license'>('lab');
  const [barLimit, setBarLimit] = useState<number>(20);

  const benchmarked = useMemo(
    () =>
      effectiveModels
        .filter((m) => m.intelligence_index != null)
        .sort((a, b) => (b.intelligence_index ?? 0) - (a.intelligence_index ?? 0)),
    [effectiveModels]
  );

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
          formatted: fmtScore(m.intelligence_index, viewMode === 'all' ? 1 : 0),
        }));
        break;
      case 'open_weights':
        list = benchmarked
          .filter((m) => m.open_weights)
          .map((m) => ({
            model: m,
            value: m.intelligence_index!,
            formatted: fmtScore(m.intelligence_index, viewMode === 'all' ? 1 : 0),
          }));
        break;
      case 'coding':
        list = effectiveModels
          .filter((m) => m.coding_index != null)
          .sort((a, b) => (b.coding_index ?? 0) - (a.coding_index ?? 0))
          .map((m) => ({
            model: m,
            value: m.coding_index!,
            formatted: fmtScore(m.coding_index, 1),
          }));
        break;
      case 'agentic':
        list = effectiveModels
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
  }, [benchmarked, effectiveModels, explorerTab, barLimit, viewMode]);

  const activeExplorerMeta = EXPLORER_TABS.find((t) => t.id === explorerTab)!;

  const modelLookup = useMemo(() => {
    const map = new Map<string, ModelRecord>();
    for (const m of models) map.set(m.id, m);
    return map;
  }, [models]);

  return (
    <>
      <Observatory
        models={models}
        allConfigs={allConfigs}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        selectedEfforts={selectedEfforts}
        onToggleEffort={toggleEffort}
        onClearEfforts={clearEfforts}
        health={health}
        onSelectModel={onSelectModel}
        compareIds={compareIds}
        onToggleCompare={onToggleCompare}
        onNavigate={onNavigate}
      />
      <DailyNewsBriefing items={news} onRefresh={onTriggerSync} syncing={syncing} />

      {/* Interactive Pareto Efficiency Frontier Scatter Plot */}
      <section id="advanced" className="panel animate-rise stagger-3" aria-label="Pareto efficiency scatter chart">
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

            <div className="segmented" role="group" aria-label="Reasoning settings mode">
              <button
                className={`seg-btn${viewMode === 'all' ? ' active' : ''}`}
                onClick={() => setViewMode('all')}
              >
                All settings
              </button>
              <button
                className={`seg-btn${viewMode === 'best' ? ' active' : ''}`}
                onClick={() => setViewMode('best')}
              >
                Best per model
              </button>
            </div>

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
                <option value={50}>Top 50</option>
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
