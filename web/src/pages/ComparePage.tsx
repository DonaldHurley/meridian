import { CostComparison } from '../components/CostComparison';
import { useMemo, useState } from 'react';
import { comparisonHash } from '../utils/shortlist';
import { Link2, Plus, X } from 'lucide-react';
import type { ModelRecord } from '../types';
import {
  EVAL_LABELS,
  fmtContext,
  fmtEvalValue,
  fmtLatency,
  fmtPrice,
  fmtScore,
  fmtShortDate,
  fmtSpeed,
  fmtTaskCost,
} from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { LabBadge } from '../components/LabBadge';
import { RadarCompareChart } from '../components/charts/RadarCompareChart';

interface ComparePageProps {
  models: ModelRecord[];
  compareIds: string[];
  onSetCompareIds: (ids: string[]) => void;
  onSelectModel: (model: ModelRecord) => void;
}

export function ComparePage({
  models,
  compareIds,
  onSetCompareIds,
  onSelectModel,
}: ComparePageProps) {
  const [pickerVal, setPickerVal] = useState('');

  const benchmarked = useMemo(
    () =>
      models
        .filter((m) => m.intelligence_index != null)
        .sort((a, b) => (b.intelligence_index ?? 0) - (a.intelligence_index ?? 0)),
    [models]
  );

  // Default to top 3 distinct labs if user hasn't picked models yet
  const effectiveIds = useMemo(() => {
    if (compareIds.length > 0) return compareIds;
    const picked: string[] = [];
    const seenLabs = new Set<string>();
    for (const m of benchmarked) {
      if (!seenLabs.has(m.lab)) {
        picked.push(m.id);
        seenLabs.add(m.lab);
      }
      if (picked.length === 3) break;
    }
    return picked;
  }, [compareIds, benchmarked]);

  const selectedModels = useMemo(
    () =>
      effectiveIds
        .map((id) => models.find((m) => m.id === id))
        .filter((m): m is ModelRecord => Boolean(m)),
    [effectiveIds, models]
  );

  const [copied, setCopied] = useState('');
  const shareUrl = new URL(comparisonHash(effectiveIds), window.location.href).href;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(shareUrl);
    } catch {
      window.prompt('Copy comparison link', shareUrl);
    }
  };

  const addModel = (id: string) => {
    if (!id || effectiveIds.includes(id) || effectiveIds.length >= 4) return;
    onSetCompareIds([...effectiveIds, id]);
    setPickerVal('');
  };

  const removeModel = (id: string) => {
    onSetCompareIds(effectiveIds.filter((x) => x !== id));
  };

  // Shared granular eval keys present in at least 1 selected model
  const evalKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of selectedModels) {
      for (const k of Object.keys(m.evals || {})) {
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k]) => k);
  }, [selectedModels]);

  function winnerId(
    getter: (m: ModelRecord) => number | null | undefined,
    higherIsBetter: boolean
  ): string | null {
    const entries: Array<{ id: string; val: number }> = [];
    for (const m of selectedModels) {
      const v = getter(m);
      if (v != null && Number.isFinite(v)) entries.push({ id: m.id, val: v });
    }
    if (entries.length < 2) return null;
    const bestVal = higherIsBetter
      ? Math.max(...entries.map((e) => e.val))
      : Math.min(...entries.map((e) => e.val));
    const worstVal = higherIsBetter
      ? Math.min(...entries.map((e) => e.val))
      : Math.max(...entries.map((e) => e.val));
    if (bestVal === worstVal) return null;
    const winners = entries.filter((e) => e.val === bestVal);
    return winners.length === 1 ? winners[0].id : null;
  }

  const metricRows: Array<{
    label: string;
    higherIsBetter?: boolean;
    get: (m: ModelRecord) => number | null | undefined;
    fmt: (m: ModelRecord) => string;
  }> = [
    { label: 'Intelligence Index (v5)', higherIsBetter: true, get: (m) => m.intelligence_index, fmt: (m) => fmtScore(m.intelligence_index) },
    { label: 'Coding Index', higherIsBetter: true, get: (m) => m.coding_index, fmt: (m) => fmtScore(m.coding_index, 1) },
    { label: 'Agentic Index', higherIsBetter: true, get: (m) => m.agentic_index, fmt: (m) => fmtScore(m.agentic_index, 1) },
    { label: 'Output Speed (tok/s)', higherIsBetter: true, get: (m) => m.speed_tps, fmt: (m) => fmtSpeed(m.speed_tps) },
    { label: 'Time to First Token', higherIsBetter: false, get: (m) => m.ttft_sec, fmt: (m) => fmtLatency(m.ttft_sec) },
    { label: 'Time per Intelligence Task', higherIsBetter:false, get:m=>m.aa_variants?.find(v=>v.id===m.aa_selected)?.task_time_sec, fmt:m=>fmtLatency(m.aa_variants?.find(v=>v.id===m.aa_selected)?.task_time_sec) },
    { label: 'Cost per Intelligence Task', higherIsBetter: false, get: (m) => m.task_cost_usd, fmt: (m) => fmtTaskCost(m.task_cost_usd) },
    { label: 'Blended Price ($/1M, 3:1)', higherIsBetter: false, get: (m) => m.price_blended, fmt: (m) => fmtPrice(m.price_blended) },
    { label: 'Cheapest Host ($/1M)', higherIsBetter: false, get: (m) => m.price_blended_min, fmt: (m) => fmtPrice(m.price_blended_min) },
    { label: 'Input Price ($/1M)', higherIsBetter: false, get: (m) => m.price_input, fmt: (m) => fmtPrice(m.price_input) },
    { label: 'Output Price ($/1M)', higherIsBetter: false, get: (m) => m.price_output, fmt: (m) => fmtPrice(m.price_output) },
    { label: 'Cache Read ($/1M)', higherIsBetter: false, get: (m) => m.price_cache_read, fmt: (m) => fmtPrice(m.price_cache_read) },
    { label: 'Context Window', higherIsBetter: true, get: (m) => m.context_window, fmt: (m) => fmtContext(m.context_window) },
    { label: 'Max Output Tokens', higherIsBetter: true, get: (m) => m.max_output, fmt: (m) => fmtContext(m.max_output) },
    { label: 'Hosting API Providers', higherIsBetter: true, get: (m) => m.host_count, fmt: (m) => String(m.host_count || '—') },
    { label: 'Release Date', get: () => null, fmt: (m) => fmtShortDate(m.release_date) },
    { label: 'License', get: () => null, fmt: (m) => (m.open_weights ? 'Open Weights' : 'Proprietary') },
  ];

  return (
    <>
      <section className="masthead">
        <div className="masthead-copy">
          <h1>Compare models</h1>
          <p className="masthead-subtitle">
            Select up to four models. Green highlights the best reported value in each row.
          </p>
        </div>

        <div className="toolbar-group">
          <button className="btn" onClick={share} disabled={!selectedModels.length}>
            <Link2 size={15} /> {copied === shareUrl ? 'Link copied' : 'Copy link'}
          </button>
          <select
            id="compare-add-select"
            className="select"
            style={{ minWidth: 220, maxWidth: '100%' }}
            value={pickerVal}
            disabled={effectiveIds.length >= 4}
            onChange={(e) => addModel(e.target.value)}
            aria-label="Add model to comparison"
          >
            <option value="">
              {effectiveIds.length >= 4
                ? 'Maximum 4 models selected'
                : '+ Add model to compare…'}
            </option>
            {models
              .filter((m) => !effectiveIds.includes(m.id))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({getLabMeta(m.lab).name} · {m.intelligence_index == null ? 'Unscored' : 'Idx '+fmtScore(m.intelligence_index)})
                </option>
              ))}
          </select>
        </div>
      </section>

      {/* Selected Models Chip Bar */}
      <section className="pill-row">
        {selectedModels.map((m) => (
          <span
            key={m.id}
            className="pill active"
            style={{ padding: '6px 10px', gap: 8, fontSize: '0.84rem' }}
          >
            <LabBadge lab={m.lab} showName={false} small />
            <span style={{ cursor: 'pointer' }} onClick={() => onSelectModel(m)}>
              {m.name}
            </span>
            <button
              style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', color: 'inherit' }}
              onClick={() => removeModel(m.id)}
              aria-label={`Remove ${m.name}`}
            >
              <X size={13} />
            </button>
          </span>
        ))}
        {selectedModels.length < 4 && (
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Plus size={13} /> Add up to {4 - selectedModels.length} more
          </span>
        )}
      </section>

      {selectedModels.length === 0 ? (
        <div className="panel empty-state">Select at least one model above to start comparing.</div>
      ) : (
        <>
          {/* Radar + Core Metrics Split */}
          <section className="grid-sidebar grid-compare-split">
            {selectedModels.some(m => m.intelligence_index == null)
              ? <CostComparison models={selectedModels} />
              : (<div className="panel">
              <div className="panel-header">
                <div className="panel-title-group">
                  <h3>Capability Footprint</h3>
                  <span className="panel-subtitle">Normalized 6-axis comparison</span>
                </div>
              </div>
              <div className="panel-body">
                <RadarCompareChart models={selectedModels} />
              </div>
            </div>)}

            <div className="panel">
              <div className="panel-header">
                <h3>Head-to-Head Scorecard</h3>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      {selectedModels.map((m) => (
                        <th key={m.id} className="num-col">
                          <button
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                            }}
                            onClick={() => onSelectModel(m)}
                          >
                            {m.name}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {metricRows.map((row) => {
                      const win =
                        row.higherIsBetter != null
                          ? winnerId(row.get, row.higherIsBetter)
                          : null;
                      return (
                        <tr key={row.label}>
                          <td style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                            {row.label}
                          </td>
                          {selectedModels.map((m) => (
                            <td
                              key={m.id}
                              className={`num-col mono${win === m.id ? ' winner-cell' : ''}`}
                            >
                              {row.fmt(m)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Domain Capability Indexes & Granular Evals Comparison */}
          <section className="panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h2>Domain Capability Indexes &amp; Granular Benchmarks</h2>
                <span className="panel-subtitle">
                  Direct comparison across all evaluations shared by selected models
                </span>
              </div>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Benchmark / Capability Index</th>
                    {selectedModels.map((m) => (
                      <th key={m.id} className="num-col">{m.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['engineering', 'Engineering Capability Index'],
                      ['finance_and_accounting', 'Finance & Accounting Index'],
                      ['strategy_and_ops', 'Strategy & Ops Index'],
                      ['healthcare_and_medical', 'Healthcare & Medical Index'],
                      ['legal', 'Legal Capability Index'],
                      ['economics', 'Economics Capability Index'],
                    ] as const
                  ).map(([ck, label]) => {
                    const win = winnerId((m) => m.capability_indices?.[ck], true);
                    return (
                      <tr key={ck}>
                        <td style={{ fontWeight: 550 }}>{label}</td>
                        {selectedModels.map((m) => (
                          <td
                            key={m.id}
                            className={`num-col mono${win === m.id ? ' winner-cell' : ''}`}
                          >
                            {fmtScore(m.capability_indices?.[ck])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}

                  {evalKeys.map((ek) => {
                    const win = winnerId((m) => m.evals?.[ek], true);
                    return (
                      <tr key={ek}>
                        <td style={{ color: 'var(--text-secondary)' }}>
                          {EVAL_LABELS[ek] || ek}
                        </td>
                        {selectedModels.map((m) => (
                          <td
                            key={m.id}
                            className={`num-col mono${win === m.id ? ' winner-cell' : ''}`}
                          >
                            {fmtEvalValue(ek, m.evals?.[ek])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
