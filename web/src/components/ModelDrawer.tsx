import { EffortPicker } from './EffortPicker';
import { selectionId, withEffort } from '../utils/efforts';
import { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Plus, X } from 'lucide-react';
import { api } from '../api/client';
import type { ModelRecord, ProviderEndpointRecord, SnapshotPoint } from '../types';
import {
  EVAL_LABELS,
  fmtContext,
  fmtEvalValue,
  fmtLatency,
  fmtPercent,
  fmtPrice,
  fmtScore,
  fmtShortDate,
  fmtSpeed,
  fmtTaskCost,
} from '../utils/format';
import { getLabMeta } from '../utils/labs';
import { BrandLogo } from './BrandLogo';
import { TrendChart } from './charts/TrendChart';

interface ModelDrawerProps {
  model: ModelRecord | null;
  onClose: () => void;
  compareIds: string[];
  onSelect: (model:ModelRecord)=>void;
  onToggleCompare: (model: ModelRecord) => void;
}

const CAPABILITY_LABELS: Array<{ key: keyof ModelRecord['capability_indices']; label: string }> = [
  { key: 'engineering', label: 'Engineering' },
  { key: 'finance_and_accounting', label: 'Finance & Accounting' },
  { key: 'strategy_and_ops', label: 'Strategy & Ops' },
  { key: 'healthcare_and_medical', label: 'Healthcare & Medical' },
  { key: 'economics', label: 'Economics' },
  { key: 'legal', label: 'Legal' },
];

export function ModelDrawer({
  model,
  onClose,
  compareIds, onSelect,
  onToggleCompare,
}: ModelDrawerProps) {
  const [record, setRecord] = useState<ModelRecord | null>(null);
  const slug=model?.slug;
  const detail = useMemo(()=>{
    if (!model || record?.slug !== model.slug) return model;
    const variant = record.aa_variants?.find(v=>v.id===model.aa_selected);
    return variant ? withEffort(record,variant) : record;
  },[record,model]);
  const [endpoints, setEndpoints] = useState<ProviderEndpointRecord[]>([]);
  const [history, setHistory] = useState<SnapshotPoint[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setRecord(null);
    setEndpoints([]);
    setHistory([]);
    setLoading(true);
    let cancelled = false;

    api
      .getModelDetail(slug)
      .then((res) => {
        if (!cancelled) {
          setRecord(res.data);
          setEndpoints(res.endpoints);
          setHistory(res.history);
        }
      })
      .catch(() => {
        // Keep passed model preview
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!model) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [model, onClose]);

  if (!model || !detail) return null;

  const isCompared = compareIds.includes(selectionId(detail));
  const labMeta = getLabMeta(detail.lab);
  const evalEntries = Object.entries(detail.evals || {}).sort((a, b) => b[1] - a[1]);
  const capEntries = CAPABILITY_LABELS.filter(
    (c) => detail.capability_indices?.[c.key] != null
  );

  const historyPricePts = history
    .filter((h) => h.price_blended != null)
    .map((h) => ({
      label: h.captured_at.slice(5, 16).replace('T', ' '),
      value: h.price_blended!,
    }));

  return (
    <div
      className="drawer-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${detail.name} details`}
    >
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, minWidth: 0 }}>
            <BrandLogo id={detail.lab} size={38} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {labMeta.name}
                </span>
                <span className={`badge ${detail.open_weights ? 'badge-emerald' : 'badge-neutral'}`}>
                  {detail.open_weights ? 'Open Weights' : 'Proprietary'}
                </span>
                {detail.reasoning && <span className="badge badge-blue">Reasoning</span>}
                {detail.release_date && (
                  <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Released {fmtShortDate(detail.release_date)}
                  </span>
                )}
              </div>
              <h2 style={{ fontSize: '1.42rem' }}>{detail.name}</h2>
              <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {record?.id ?? detail.id}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              id="drawer-toggle-compare"
              className={`btn btn-sm ${isCompared ? 'btn-primary' : ''}`}
              disabled={!isCompared && compareIds.length>=4}
              onClick={() => onToggleCompare(detail)}
            >
              {isCompared ? <Check size={14} /> : <Plus size={14} />}
              {isCompared ? 'In Compare' : 'Compare'}
            </button>
            <button
              id="drawer-close-btn"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close model detail"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <EffortPicker model={detail} onSelect={onSelect} compareIds={compareIds} onToggleCompare={onToggleCompare}/>
          {detail.description && (
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {detail.description}
            </p>
          )}

          {detail.intelligence_index == null && <p className="coverage-note">Unscored · No Intelligence Index is available for this setting. Missing metrics appear as dashes.</p>}
          {detail.intelligence_index == null ? (
            <div className="kpi-strip">
              {[
                ['Context', fmtContext(detail.context_window), 'tokens'],
                ['Max output', fmtContext(detail.max_output), 'tokens'],
                ['Cache read', fmtPrice(detail.price_cache_read), 'per 1M tokens'],
                ['Providers', String(detail.host_count), 'listed hosts'],
              ].map(([label, value, unit]) => (
                <div className="kpi-box" key={label}>
                  <span className="kpi-label">{label}</span>
                  <span className="kpi-value">{value}</span>
                  <span className="kpi-sub">{unit}</span>
                </div>
              ))}
            </div>
          ) : (
          <div className="kpi-strip">
            <div className="kpi-box">
              <span className="kpi-label">Intelligence Index</span>
              <span className="kpi-value">{fmtScore(detail.intelligence_index)}</span>
              <span className="kpi-sub">AA Index v5</span>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Output Speed</span>
              <span className="kpi-value">{fmtSpeed(detail.speed_tps)}</span>
              <span className="kpi-sub">TTFT {fmtLatency(detail.ttft_sec)}</span>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Blended $/1M</span>
              <span className="kpi-value">{fmtPrice(detail.price_blended)}</span>
              <span className="kpi-sub">
                {detail.price_blended_min != null && detail.price_blended_min < (detail.price_blended ?? Infinity)
                  ? `From ${fmtPrice(detail.price_blended_min)}`
                  : '3:1 Input:Output'}
              </span>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Cost per Task</span>
              <span className="kpi-value">{fmtTaskCost(detail.task_cost_usd)}</span>
              <span className="kpi-sub">Context {fmtContext(detail.context_window)}</span>
            </div>
          </div>

          )}
          {/* Model Specs & Pricing Breakdown */}
          <div className="grid-2" style={{ gap: 14 }}>
            <div className="panel" style={{ padding: 14 }}>
              <h3 style={{ fontSize: '0.86rem', marginBottom: 10 }}>Pricing Breakdown ($ / 1M tokens)</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px', fontSize: '0.83rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Input Tokens</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtPrice(detail.price_input)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Output Tokens</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtPrice(detail.price_output)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Cache Read</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtPrice(detail.price_cache_read)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Cache Write</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtPrice(detail.price_cache_write)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Cheapest Verified Host</span>
                <span className="mono" style={{ fontWeight: 600, color: 'var(--emerald)' }}>
                  {fmtPrice(detail.price_blended_min)} {detail.cheapest_provider ? `(${detail.cheapest_provider})` : ''}
                </span>
              </div>
            </div>

            <div className="panel" style={{ padding: 14 }}>
              <h3 style={{ fontSize: '0.86rem', marginBottom: 10 }}>Architecture &amp; Capabilities</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px', fontSize: '0.83rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Context Window</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtContext(detail.context_window)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Max Output</span>
                <span className="mono" style={{ fontWeight: 600 }}>{fmtContext(detail.max_output)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Knowledge Cutoff</span>
                <span className="mono" style={{ fontWeight: 600 }}>{detail.knowledge_cutoff || '—'}</span>
                <span style={{ color: 'var(--text-muted)' }}>Input Modalities</span>
                <span className="mono" style={{ fontSize: '0.77rem' }}>{detail.input_modalities.join(', ')}</span>
                <span style={{ color: 'var(--text-muted)' }}>Tools / Structured</span>
                <span className="mono" style={{ fontSize: '0.77rem' }}>
                  {detail.tool_call ? 'Tools ✓' : 'Tools —'} · {detail.structured_output ? 'JSON ✓' : 'JSON —'}
                </span>
              </div>
              {detail.reasoning_efforts.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Effort levels:</span>
                  {detail.reasoning_efforts.map((ef) => (
                    <span key={ef} className="badge badge-neutral mono">
                      {ef}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 6 Capability Indexes */}
          {capEntries.length > 0 && (
            <section>
              <h3 style={{ marginBottom: 10 }}>Domain Capability Indexes</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {capEntries.map(({ key, label }) => {
                  const val = detail.capability_indices[key]!;
                  return (
                    <div key={key} className="drawer-cap-row">
                      <span style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>{label}</span>
                      <div className="hbar-track" style={{ height: 14 }}>
                        <div
                          className="hbar-fill hbar-fill-anim"
                          style={{
                            width: `${Math.min(100, (val / 75) * 100)}%`,
                            backgroundColor: labMeta.color,
                          }}
                        />
                      </div>
                      <span className="mono" style={{ textAlign: 'right', fontWeight: 600, fontSize: '0.82rem' }}>
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Granular Benchmark Evaluations */}
          {evalEntries.length > 0 && (
            <section>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <h3>Granular Benchmark Evaluations ({evalEntries.length})</h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Higher is better</span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                  gap: 8,
                }}
              >
                {evalEntries.map(([k, v]) => (
                  <div
                    key={k}
                    style={{
                      padding: '8px 11px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {EVAL_LABELS[k] || k}
                    </span>
                    <span className="mono" style={{ fontWeight: 600, fontSize: '0.8rem' }}>
                      {fmtEvalValue(k, v)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* API Providers Matrix for this Model */}
          <section>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3>Hosting API Providers ({endpoints.length})</h3>
              {loading && <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Loading endpoints…</span>}
            </div>
            {endpoints.length > 0 ? (
              <div className="panel table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th className="num-col">Input</th>
                      <th className="num-col">Output</th>
                      <th className="num-col">Cache Read</th>
                      <th className="num-col">Blended</th>
                      <th className="num-col">vs Official</th>
                      <th className="num-col">24h Uptime</th>
                    </tr>
                  </thead>
                  <tbody>
                    {endpoints.slice(0, 25).map((ep) => (
                      <tr key={ep.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BrandLogo id={ep.provider_id} size={20} variant="provider" />
                            <span style={{ fontWeight: 550 }}>{ep.provider_name}</span>
                            {ep.is_official && <span className="badge badge-blue">Official</span>}
                            {!ep.is_official && <span className="badge badge-neutral">{ep.provider_tier}</span>}
                            {ep.quantization && <span className="badge badge-neutral mono">{ep.quantization}</span>}
                          </div>
                        </td>
                        <td className="num-col mono">{fmtPrice(ep.price_input)}</td>
                        <td className="num-col mono">{fmtPrice(ep.price_output)}</td>
                        <td className="num-col mono">{fmtPrice(ep.price_cache_read)}</td>
                        <td className="num-col mono" style={{ fontWeight: 600 }}>
                          {fmtPrice(ep.price_blended)}
                        </td>
                        <td className="num-col mono">
                          {ep.discount_vs_official_pct == null || Math.abs(ep.discount_vs_official_pct) < 0.5 ? (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          ) : ep.discount_vs_official_pct > 0 ? (
                            <span style={{ color: 'var(--emerald)', fontWeight: 600 }}>
                              -{ep.discount_vs_official_pct.toFixed(0)}%
                            </span>
                          ) : (
                            <span style={{ color: 'var(--rose)' }}>
                              +{Math.abs(ep.discount_vs_official_pct).toFixed(0)}%
                            </span>
                          )}
                        </td>
                        <td className="num-col mono">
                          {ep.uptime_1d != null ? (
                            <span
                              className={`badge ${ep.uptime_1d >= 99 ? 'badge-emerald' : ep.uptime_1d >= 95 ? 'badge-amber' : 'badge-rose'}`}
                            >
                              {fmtPercent(ep.uptime_1d, 2)}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="panel empty-state" style={{ padding: 20 }}>
                {loading ? 'Loading hosting providers…' : 'No individual provider quotes indexed yet.'}
              </div>
            )}
          </section>

          {/* Historical Price Snapshot Trend */}
          {historyPricePts.length > 0 && (
            <section>
              <h3 style={{ marginBottom: 8 }}>Tracked Snapshot History (Blended $/1M)</h3>
              <div className="panel" style={{ padding: '12px 14px' }}>
                <TrendChart points={historyPricePts} unit="$" />
              </div>
            </section>
          )}

          {/* External Links & Provenance */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border-subtle)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            <span>Sources: {detail.sources.join(', ')}</span>
            <div style={{ display: 'flex', gap: 12 }}>
              {detail.openrouter_id && (
                <a
                  href={`https://openrouter.ai/${detail.openrouter_id}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  OpenRouter <ExternalLink size={12} />
                </a>
              )}
              {detail.huggingface_id && (
                <a
                  href={`https://huggingface.co/${detail.huggingface_id}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  Hugging Face <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
