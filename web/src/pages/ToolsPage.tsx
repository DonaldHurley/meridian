import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import type { ModelRecord } from '../types';
import {
  fmtContext,
  fmtLatency,
  fmtPrice,
  fmtScore,
  fmtSpeed,
  fmtTaskCost,
} from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { LabBadge } from '../components/LabBadge';

interface ToolsPageProps {
  models: ModelRecord[];
  onSelectModel: (model: ModelRecord) => void;
}

type ToolTab = 'index' | 'calculator' | 'recommender';

interface Weights {
  intelligence: number;
  coding: number;
  agentic: number;
  speed: number;
  latency: number;
  value: number;
  context: number;
}

const PRESETS: Array<{ id: string; label: string; weights: Weights }> = [
  {
    id: 'balanced',
    label: 'Balanced Frontier',
    weights: { intelligence: 35, coding: 15, agentic: 15, speed: 10, latency: 5, value: 15, context: 5 },
  },
  {
    id: 'coding',
    label: 'Coding Agent',
    weights: { intelligence: 20, coding: 35, agentic: 25, speed: 5, latency: 0, value: 10, context: 5 },
  },
  {
    id: 'high_volume',
    label: 'High-Volume API',
    weights: { intelligence: 20, coding: 5, agentic: 5, speed: 20, latency: 10, value: 35, context: 5 },
  },
  {
    id: 'realtime',
    label: 'Real-Time UX / Voice',
    weights: { intelligence: 20, coding: 0, agentic: 5, speed: 35, latency: 30, value: 10, context: 0 },
  },
  {
    id: 'long_context',
    label: 'Long-Context Research',
    weights: { intelligence: 35, coding: 5, agentic: 10, speed: 5, latency: 5, value: 10, context: 30 },
  },
];

export function ToolsPage({ models, onSelectModel }: ToolsPageProps) {
  const [activeTool, setActiveTool] = useState<ToolTab>('index');

  // --- Tool 1: Custom Weighted Index Builder ---
  const [weights, setWeights] = useState<Weights>(PRESETS[0].weights);
  const [indexOpenOnly, setIndexOpenOnly] = useState(false);

  const benchmarked = useMemo(
    () => models.filter((m) => m.intelligence_index != null),
    [models]
  );

  const customRanked = useMemo(() => {
    const pool = indexOpenOnly ? benchmarked.filter((m) => m.open_weights) : benchmarked;
    const totalW = Object.values(weights).reduce((a, b) => a + b, 0) || 1;

    return pool
      .map((m) => {
        const sIntel = Math.min(100, ((m.intelligence_index ?? 0) / 68) * 100);
        const sCode = Math.min(
          100,
          ((m.coding_index ?? m.capability_indices?.engineering ?? m.intelligence_index ?? 0) / 70) *
            100
        );
        const sAgent = Math.min(
          100,
          ((m.agentic_index ?? m.capability_indices?.strategy_and_ops ?? m.intelligence_index ?? 0) /
            70) *
            100
        );
        const sSpeed = m.speed_tps
          ? Math.min(100, (Math.log10(Math.max(1, m.speed_tps)) / Math.log10(350)) * 100)
          : 25;
        const sLatency =
          m.ttft_sec != null && m.ttft_sec > 0
            ? Math.max(5, Math.min(100, (1 - Math.log10(Math.max(0.2, m.ttft_sec) / 0.2) / Math.log10(2500)) * 100))
            : 40;
        const effPrice = m.price_blended_min ?? m.price_blended;
        const sValue =
          effPrice != null && effPrice > 0
            ? Math.max(5, Math.min(100, (1 - Math.log10(Math.max(0.03, effPrice) / 0.03) / Math.log10(1000)) * 100))
            : 50;
        const sContext = m.context_window
          ? Math.min(100, (Math.log10(Math.max(8000, m.context_window) / 8000) / Math.log10(1250)) * 100)
          : 30;

        const score =
          (sIntel * weights.intelligence +
            sCode * weights.coding +
            sAgent * weights.agentic +
            sSpeed * weights.speed +
            sLatency * weights.latency +
            sValue * weights.value +
            sContext * weights.context) /
          totalW;

        return { model: m, score: Number(score.toFixed(1)) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);
  }, [benchmarked, weights, indexOpenOnly]);

  // --- Tool 2: Workload Cost Calculator ---
  const [reqPerDay, setReqPerDay] = useState(5000);
  const [avgInputTok, setAvgInputTok] = useState(4000);
  const [avgOutputTok, setAvgOutputTok] = useState(800);
  const [cacheHitPct, setCacheHitPct] = useState(40);
  const [calcMinIntel, setCalcMinIntel] = useState(35);
  const [pricingBasis, setPricingBasis] = useState<'official' | 'cheapest'>('official');

  const calcResults = useMemo(() => {
    const monthlyReqs = reqPerDay * 30;
    const totalInputM = (monthlyReqs * avgInputTok) / 1_000_000;
    const totalOutputM = (monthlyReqs * avgOutputTok) / 1_000_000;
    const cachedFrac = cacheHitPct / 100;

    return benchmarked
      .filter((m) => (m.intelligence_index ?? 0) >= calcMinIntel && m.price_input != null && m.price_output != null)
      .map((m) => {
        const scale =
          pricingBasis === 'cheapest' &&
          m.price_blended_min != null &&
          m.price_blended != null &&
          m.price_blended > 0
            ? Math.min(1, m.price_blended_min / m.price_blended)
            : 1;

        const pIn = m.price_input! * scale;
        const pOut = m.price_output! * scale;
        const pCache = (m.price_cache_read ?? pIn) * scale;

        const uncachedCost = totalInputM * pIn + totalOutputM * pOut;
        const cachedCost =
          totalInputM * (1 - cachedFrac) * pIn +
          totalInputM * cachedFrac * pCache +
          totalOutputM * pOut;
        const monthlySavings = Math.max(0, uncachedCost - cachedCost);

        return {
          model: m,
          monthlyCost: cachedCost,
          annualCost: cachedCost * 12,
          monthlySavings,
          hasCacheDiscount: m.price_cache_read != null && m.price_cache_read < m.price_input!,
        };
      })
      .sort((a, b) => a.monthlyCost - b.monthlyCost)
      .slice(0, 25);
  }, [benchmarked, reqPerDay, avgInputTok, avgOutputTok, cacheHitPct, calcMinIntel, pricingBasis]);

  // --- Tool 3: Meridian Advisor (Model Recommender) ---
  const [recDomain, setRecDomain] = useState('general');
  const [recMaxPrice, setRecMaxPrice] = useState<string>('10');
  const [recMinIntel, setRecMinIntel] = useState<number>(30);
  const [recMinContext, setRecMinContext] = useState<number>(128000);
  const [recMinSpeed, setRecMinSpeed] = useState<number>(0);
  const [recOpenOnly, setRecOpenOnly] = useState(false);
  const [recReasoning, setRecReasoning] = useState(false);
  const [recMultimodal, setRecMultimodal] = useState(false);
  const [recTools, setRecTools] = useState(false);
  const [recResult, setRecResult] = useState<Awaited<ReturnType<typeof api.recommend>> | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  useEffect(() => {
    if (activeTool !== 'recommender') return;
    setRecLoading(true);
    const timer = setTimeout(() => {
      api
        .recommend({
          domain: recDomain,
          max_blended_price: recMaxPrice.trim() ? Number(recMaxPrice) : null,
          min_intelligence: recMinIntel,
          min_context: recMinContext,
          min_speed: recMinSpeed,
          open_weights_only: recOpenOnly,
          require_reasoning: recReasoning,
          require_multimodal: recMultimodal,
          require_tools: recTools,
        })
        .then(setRecResult)
        .catch(() => {})
        .finally(() => setRecLoading(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [
    activeTool,
    recDomain,
    recMaxPrice,
    recMinIntel,
    recMinContext,
    recMinSpeed,
    recOpenOnly,
    recReasoning,
    recMultimodal,
    recTools,
  ]);

  return (
    <>
      <section className="masthead">
        <div className="masthead-copy">
          <h1>Interactive Decision Tools</h1>
          <p className="masthead-subtitle">
            Build custom weighted rankings, forecast production API spend with prompt caching, or
            filter optimal frontier and value picks for your exact constraints.
          </p>
        </div>

        <div className="segmented" role="tablist">
          <button
            id="tool-tab-index"
            className={`seg-btn${activeTool === 'index' ? ' active' : ''}`}
            onClick={() => setActiveTool('index')}
          >
            Custom Index Builder
          </button>
          <button
            id="tool-tab-calculator"
            className={`seg-btn${activeTool === 'calculator' ? ' active' : ''}`}
            onClick={() => setActiveTool('calculator')}
          >
            Cost Calculator
          </button>
          <button
            id="tool-tab-recommender"
            className={`seg-btn${activeTool === 'recommender' ? ' active' : ''}`}
            onClick={() => setActiveTool('recommender')}
          >
            Model Recommender
          </button>
        </div>
      </section>

      {/* ========== TOOL 1: CUSTOM WEIGHTED INDEX BUILDER ========== */}
      {activeTool === 'index' && (
        <section className="grid-sidebar">
          <div className="panel" style={{ position: 'sticky', top: 76 }}>
            <div className="panel-header">
              <div className="panel-title-group">
                <h3>Index Weighting</h3>
                <span className="panel-subtitle">Tune relative priorities (0–100)</span>
              </div>
              <button
                className={`pill${indexOpenOnly ? ' active' : ''}`}
                onClick={() => setIndexOpenOnly((v) => !v)}
              >
                Open Weights Only
              </button>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Presets
                </div>
                <div className="pill-row">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      id={`preset-${p.id}`}
                      className="pill"
                      onClick={() => setWeights(p.weights)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  ['intelligence', 'Intelligence Index'],
                  ['coding', 'Coding & Engineering'],
                  ['agentic', 'Agentic & Ops'],
                  ['speed', 'Output Speed (tok/s)'],
                  ['latency', 'Low Latency (TTFT)'],
                  ['value', 'Price Efficiency'],
                  ['context', 'Context Window'],
                ] as Array<[keyof Weights, string]>
              ).map(([key, label]) => (
                <div key={key} className="slider-row">
                  <div className="slider-header">
                    <span style={{ fontWeight: 500 }}>{label}</span>
                    <span className="mono" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {weights[key]}%
                    </span>
                  </div>
                  <input
                    id={`weight-slider-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={weights[key]}
                    onChange={(e) =>
                      setWeights((w) => ({ ...w, [key]: Number(e.target.value) }))
                    }
                    className="slider-input"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h2>Your Custom Weighted Leaderboard</h2>
                <span className="panel-subtitle">
                  Live composite score (0–100) normalized across {benchmarked.length} benchmarked models
                </span>
              </div>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num-col" style={{ width: 42 }}>#</th>
                    <th>Model</th>
                    <th className="num-col">Custom Score</th>
                    <th className="num-col">Intel</th>
                    <th className="num-col">Coding</th>
                    <th className="num-col">Speed</th>
                    <th className="num-col">TTFT</th>
                    <th className="num-col">Blended $/1M</th>
                    <th className="num-col">Context</th>
                  </tr>
                </thead>
                <tbody>
                  {customRanked.map(({ model: m, score }, i) => (
                    <tr
                      key={m.id}
                      className="clickable"
                      onClick={() => onSelectModel(m)}
                    >
                      <td className="num-col mono" style={{ color: 'var(--text-muted)' }}>{i + 1}</td>
                      <td>
                        <div className="model-cell">
                          <LabBadge lab={m.lab} showName={false} />
                          <div className="model-cell-text">
                            <span className="model-cell-name">{m.name}</span>
                            <span className="model-cell-sub">
                              {getLabMeta(m.lab).name}
                              {m.open_weights ? ' · Open Weights' : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="num-col">
                        <span className="score-cell">
                          <span className="micro-bar" style={{ width: 64 }}>
                            <span
                              className="micro-bar-fill"
                              style={{
                                width: `${score}%`,
                                backgroundColor: i < 3 ? 'var(--emerald)' : 'var(--accent)',
                              }}
                            />
                          </span>
                          <span className="mono" style={{ fontWeight: 700, minWidth: 34 }}>
                            {score.toFixed(1)}
                          </span>
                        </span>
                      </td>
                      <td className="num-col mono">{fmtScore(m.intelligence_index)}</td>
                      <td className="num-col mono">{fmtScore(m.coding_index, 1)}</td>
                      <td className="num-col mono">{fmtSpeed(m.speed_tps)}</td>
                      <td className="num-col mono">{fmtLatency(m.ttft_sec)}</td>
                      <td className="num-col mono">{fmtPrice(m.price_blended)}</td>
                      <td className="num-col mono">{fmtContext(m.context_window)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ========== TOOL 2: WORKLOAD COST CALCULATOR ========== */}
      {activeTool === 'calculator' && (
        <section className="grid-sidebar">
          <div className="panel" style={{ position: 'sticky', top: 76 }}>
            <div className="panel-header">
              <div className="panel-title-group">
                <h3>Production Workload</h3>
                <span className="panel-subtitle">Estimate monthly &amp; annual API spend</span>
              </div>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.83rem' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Requests per Day</span>
                  <strong className="mono">{reqPerDay.toLocaleString()}/day</strong>
                </span>
                <input
                  id="calc-requests"
                  type="number"
                  min={10}
                  step={500}
                  className="input mono"
                  value={reqPerDay}
                  onChange={(e) => setReqPerDay(Math.max(1, Number(e.target.value) || 0))}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.83rem' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Avg Input Tokens / Request</span>
                  <strong className="mono">{avgInputTok.toLocaleString()}</strong>
                </span>
                <input
                  id="calc-input-tokens"
                  type="range"
                  min={250}
                  max={100000}
                  step={250}
                  value={avgInputTok}
                  onChange={(e) => setAvgInputTok(Number(e.target.value))}
                  className="slider-input"
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.83rem' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Avg Output Tokens / Request</span>
                  <strong className="mono">{avgOutputTok.toLocaleString()}</strong>
                </span>
                <input
                  id="calc-output-tokens"
                  type="range"
                  min={100}
                  max={16000}
                  step={100}
                  value={avgOutputTok}
                  onChange={(e) => setAvgOutputTok(Number(e.target.value))}
                  className="slider-input"
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.83rem' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Prompt Cache Hit Rate</span>
                  <strong className="mono" style={{ color: 'var(--emerald)' }}>{cacheHitPct}%</strong>
                </span>
                <input
                  id="calc-cache-pct"
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={cacheHitPct}
                  onChange={(e) => setCacheHitPct(Number(e.target.value))}
                  className="slider-input"
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.83rem' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Minimum Intelligence Index</span>
                  <strong className="mono">≥ {calcMinIntel}</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={calcMinIntel}
                  onChange={(e) => setCalcMinIntel(Number(e.target.value))}
                  className="slider-input"
                />
              </label>

              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Pricing Basis
                </div>
                <div className="segmented" style={{ width: '100%' }}>
                  <button
                    className={`seg-btn${pricingBasis === 'official' ? ' active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setPricingBasis('official')}
                  >
                    Official Lab
                  </button>
                  <button
                    className={`seg-btn${pricingBasis === 'cheapest' ? ' active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setPricingBasis('cheapest')}
                  >
                    Cheapest Verified Host
                  </button>
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                }}
              >
                Monthly volume:{' '}
                <strong className="mono">
                  {((reqPerDay * 30 * avgInputTok) / 1e6).toFixed(1)}M
                </strong>{' '}
                input ·{' '}
                <strong className="mono">
                  {((reqPerDay * 30 * avgOutputTok) / 1e6).toFixed(1)}M
                </strong>{' '}
                output tokens
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h2>Projected Monthly API Spend</h2>
                <span className="panel-subtitle">
                  Ranked lowest to highest monthly USD cost for models with Intelligence ≥ {calcMinIntel}
                </span>
              </div>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th className="num-col">Intel</th>
                    <th className="num-col">Speed</th>
                    <th className="num-col">Monthly Cost</th>
                    <th className="num-col">Annual Cost</th>
                    <th className="num-col">Cache Savings/mo</th>
                  </tr>
                </thead>
                <tbody>
                  {calcResults.map((row) => (
                    <tr
                      key={row.model.id}
                      className="clickable"
                      onClick={() => onSelectModel(row.model)}
                    >
                      <td>
                        <div className="model-cell">
                          <LabBadge lab={row.model.lab} showName={false} />
                          <div className="model-cell-text">
                            <span className="model-cell-name">{row.model.name}</span>
                            <span className="model-cell-sub">
                              {fmtPrice(row.model.price_input)} in / {fmtPrice(row.model.price_output)} out
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="num-col mono" style={{ fontWeight: 600 }}>
                        {fmtScore(row.model.intelligence_index)}
                      </td>
                      <td className="num-col mono">{fmtSpeed(row.model.speed_tps)}</td>
                      <td className="num-col mono" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                        ${row.monthlyCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="num-col mono" style={{ color: 'var(--text-secondary)' }}>
                        ${row.annualCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="num-col mono">
                        {row.monthlySavings > 0.5 ? (
                          <span className="badge badge-emerald">
                            Save ${row.monthlySavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-faint)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ========== TOOL 3: MODEL RECOMMENDER ========== */}
      {activeTool === 'recommender' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="panel">
            <div className="panel-body">
              <div className="grid-4">
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.8rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 550 }}>Primary Use Case</span>
                  <select
                    id="rec-domain-select"
                    className="select"
                    value={recDomain}
                    onChange={(e) => setRecDomain(e.target.value)}
                  >
                    <option value="general">General Intelligence</option>
                    <option value="coding">Software Engineering / Coding</option>
                    <option value="agentic">Agentic Automation &amp; Ops</option>
                    <option value="finance">Finance &amp; Accounting</option>
                    <option value="engineering">Engineering &amp; Technical</option>
                    <option value="legal">Legal Analysis</option>
                    <option value="healthcare">Healthcare &amp; Medical</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.8rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 550 }}>Max Blended $/1M</span>
                  <input
                    id="rec-max-price"
                    type="number"
                    min="0"
                    step="0.5"
                    className="input mono"
                    value={recMaxPrice}
                    onChange={(e) => setRecMaxPrice(e.target.value)}
                    placeholder="No limit"
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.8rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 550 }}>Min Intelligence ({recMinIntel})</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={recMinIntel}
                    onChange={(e) => setRecMinIntel(Number(e.target.value))}
                    className="slider-input"
                    style={{ marginTop: 8 }}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.8rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 550 }}>Minimum Context</span>
                  <select
                    className="select"
                    value={recMinContext}
                    onChange={(e) => setRecMinContext(Number(e.target.value))}
                  >
                    <option value={0}>Any</option>
                    <option value={64000}>≥ 64K</option>
                    <option value={128000}>≥ 128K</option>
                    <option value={256000}>≥ 256K</option>
                    <option value={1000000}>≥ 1M</option>
                  </select>
                </label>
              </div>

              <div className="pill-row" style={{ marginTop: 14, justifyContent: 'space-between' }}>
                <div className="pill-row">
                  <button
                    className={`pill${recOpenOnly ? ' active' : ''}`}
                    onClick={() => setRecOpenOnly((v) => !v)}
                  >
                    Open Weights Only
                  </button>
                  <button
                    className={`pill${recReasoning ? ' active' : ''}`}
                    onClick={() => setRecReasoning((v) => !v)}
                  >
                    Reasoning Capable
                  </button>
                  <button
                    className={`pill${recMultimodal ? ' active' : ''}`}
                    onClick={() => setRecMultimodal((v) => !v)}
                  >
                    Multimodal Input
                  </button>
                  <button
                    className={`pill${recTools ? ' active' : ''}`}
                    onClick={() => setRecTools((v) => !v)}
                  >
                    Tool Calling
                  </button>
                  <select
                    className="select"
                    style={{ height: 30, fontSize: '0.78rem' }}
                    value={recMinSpeed}
                    onChange={(e) => setRecMinSpeed(Number(e.target.value))}
                  >
                    <option value={0}>Any Speed</option>
                    <option value={50}>≥ 50 tok/s</option>
                    <option value={100}>≥ 100 tok/s</option>
                    <option value={150}>≥ 150 tok/s</option>
                  </select>
                </div>

                <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {recLoading ? 'Scoring…' : `${recResult?.matched_count ?? 0} qualifying models`}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Recommendation Pick Cards */}
          {recResult && (
            <div className="grid-4">
              {(
                [
                  ['Top Frontier Pick', recResult.picks.frontier, 'Highest domain score'],
                  ['Best Value Pick', recResult.picks.best_value, 'Best intelligence-per-dollar'],
                  ['Fastest Pick', recResult.picks.fastest, 'Highest output tok/s'],
                  ['Best Open Weights', recResult.picks.open_weights, 'Top self-hostable model'],
                ] as const
              ).map(([title, pick, reason]) => (
                <div
                  key={title}
                  className="pick-card"
                  style={{ cursor: pick ? 'pointer' : 'default' }}
                  onClick={() => pick && onSelectModel(pick.model)}
                >
                  <span className="pick-eyebrow">{title}</span>
                  {pick ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <LabBadge lab={pick.model.lab} showName={false} />
                        <strong style={{ fontSize: '1rem' }}>{pick.model.name}</strong>
                      </div>
                      <span style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>{reason}</span>
                      <div className="pick-metrics">
                        <div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Domain Score</div>
                          <strong className="mono">{pick.domain_score}</strong>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Blended $/1M</div>
                          <strong className="mono">{fmtPrice(pick.model.price_blended)}</strong>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Speed</div>
                          <strong className="mono">{fmtSpeed(pick.model.speed_tps)}</strong>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Cost / Task</div>
                          <strong className="mono">{fmtTaskCost(pick.model.task_cost_usd)}</strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '14px 0' }}>
                      No qualifying model—relax a constraint above.
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {recResult && recResult.ranked.length > 0 && (
            <div className="panel">
              <div className="panel-header">
                <h3>Top Ranked Matching Models</h3>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="num-col">#</th>
                      <th>Model</th>
                      <th className="num-col">Domain Score</th>
                      <th className="num-col">Intelligence</th>
                      <th className="num-col">Blended $/1M</th>
                      <th className="num-col">Cheapest $/1M</th>
                      <th className="num-col">Speed</th>
                      <th className="num-col">Context</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recResult.ranked.map((r, i) => (
                      <tr key={r.model.id} className="clickable" onClick={() => onSelectModel(r.model)}>
                        <td className="num-col mono" style={{ color: 'var(--text-muted)' }}>{i + 1}</td>
                        <td>
                          <div className="model-cell">
                            <LabBadge lab={r.model.lab} showName={false} />
                            <span style={{ fontWeight: 600 }}>{r.model.name}</span>
                            {r.model.open_weights && <span className="badge badge-emerald">Open</span>}
                          </div>
                        </td>
                        <td className="num-col mono" style={{ fontWeight: 700 }}>{r.domain_score}</td>
                        <td className="num-col mono">{fmtScore(r.model.intelligence_index)}</td>
                        <td className="num-col mono">{fmtPrice(r.model.price_blended)}</td>
                        <td className="num-col mono" style={{ color: 'var(--emerald)' }}>
                          {fmtPrice(r.model.price_blended_min)}
                        </td>
                        <td className="num-col mono">{fmtSpeed(r.model.speed_tps)}</td>
                        <td className="num-col mono">{fmtContext(r.model.context_window)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
