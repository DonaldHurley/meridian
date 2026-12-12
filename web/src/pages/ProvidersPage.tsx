import { matchesModel } from '../utils/releases';
import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { api } from '../api/client';
import type { ModelRecord, ProviderEndpointRecord, ProviderRecord } from '../types';
import { fmtContext, fmtPercent, fmtPrice, fmtScore, fmtSpeed } from '../utils/format';
import { BrandLogo } from '../components/BrandLogo';
import { LabBadge } from '../components/LabBadge';

interface ProvidersPageProps {
  models: ModelRecord[];
  providers: ProviderRecord[];
  initialProviderId?: string | null;
  onSelectModel: (model: ModelRecord) => void;
}

export function ProvidersPage({
  models,
  providers,
  initialProviderId,
  onSelectModel,
}: ProvidersPageProps) {
  const [subView, setSubView] = useState<'matrix' | 'directory'>(
    initialProviderId ? 'directory' : 'matrix'
  );

  // Per-Model Matrix state
  const popularModels = useMemo(
    () =>
      models
        .filter((m) => m.host_count >= 3 && (m.intelligence_index != null || m.usage_rank != null))
        .sort((a, b) => (b.intelligence_index ?? 0) - (a.intelligence_index ?? 0) || b.host_count - a.host_count),
    [models]
  );

  const [selectedModelId, setSelectedModelId] = useState<string>(
    popularModels[0]?.id || models[0]?.id || ''
  );
  const [modelSearch, setModelSearch] = useState('');
  const [tierFilterMatrix, setTierFilterMatrix] = useState('all');
  const [modelEndpoints, setModelEndpoints] = useState<ProviderEndpointRecord[]>([]);
  const [loadingMatrix, setLoadingMatrix] = useState(false);

  // Provider Directory state
  const [provSearch, setProvSearch] = useState('');
  const [provTier, setProvTier] = useState('all');
  const [provSort, setProvSort] = useState<'frontier' | 'models' | 'price' | 'discount' | 'uptime'>('frontier');
  const [inspectProviderId, setInspectProviderId] = useState<string | null>(
    initialProviderId || null
  );
  const [inspectedEndpoints, setInspectedEndpoints] = useState<ProviderEndpointRecord[]>([]);
  const [loadingProviderDetail, setLoadingProviderDetail] = useState(false);
  const [providerDetailError, setProviderDetailError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedModelId && popularModels[0]) {
      setSelectedModelId(popularModels[0].id);
    }
  }, [popularModels, selectedModelId]);

  useEffect(() => {
    if (!selectedModelId) return;
    let cancelled = false;
    setLoadingMatrix(true);
    api
      .getModelEndpoints(selectedModelId)
      .then((res) => {
        if (!cancelled) setModelEndpoints(res.data);
      })
      .catch(() => {
        if (!cancelled) setModelEndpoints([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMatrix(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedModelId]);

  useEffect(() => {
    if (!inspectProviderId) {
      setInspectedEndpoints([]);
      setProviderDetailError(null);
      return;
    }
    let cancelled = false;
    setLoadingProviderDetail(true);
    setProviderDetailError(null);
    api
      .getProviderEndpoints(inspectProviderId)
      .then((res) => {
        if (!cancelled) setInspectedEndpoints(res.endpoints);
      })
      .catch((err) => {
        if (!cancelled) {
          setInspectedEndpoints([]);
          setProviderDetailError(err instanceof Error ? err.message : 'Failed to load catalog');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProviderDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inspectProviderId]);

  useEffect(() => {
    if (!inspectProviderId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectProviderId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectProviderId]);

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || popularModels[0] || null,
    [models, popularModels, selectedModelId]
  );

  const filteredModelPicker = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    const base = popularModels.length > 0 ? popularModels : models;
    if (!q) {
      const options = base.slice(0, 60);
      return selectedModel && !options.includes(selectedModel) ? [selectedModel, ...options] : options;
    }
    return models
      .filter(
        (m) =>
          matchesModel(m,q)
      )
      .slice(0, 60);
  }, [models, popularModels, modelSearch, selectedModel]);

  const filteredMatrixEndpoints = useMemo(() => {
    return modelEndpoints.filter((ep) => {
      if (tierFilterMatrix !== 'all' && ep.provider_tier !== tierFilterMatrix) return false;
      return true;
    });
  }, [modelEndpoints, tierFilterMatrix]);

  const matrixSummary = useMemo(() => {
    const priced = filteredMatrixEndpoints
      .map((e) => e.price_blended)
      .filter((p): p is number => p != null && p > 0);
    const minP = priced.length > 0 ? Math.min(...priced) : null;
    const maxP = priced.length > 0 ? Math.max(...priced) : null;
    const cacheSupported = filteredMatrixEndpoints.filter((e) => e.price_cache_read != null).length;
    return { minP, maxP, cacheSupported };
  }, [filteredMatrixEndpoints]);

  const filteredProviders = useMemo(() => {
    const q = provSearch.trim().toLowerCase();
    const list = providers.filter((p) => {
      if (provTier !== 'all' && p.tier !== provTier) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
      return true;
    });

    list.sort((a, b) => {
      switch (provSort) {
        case 'models':
          return b.model_count - a.model_count;
        case 'price':
          return (a.median_blended_price ?? Infinity) - (b.median_blended_price ?? Infinity);
        case 'discount':
          return (b.avg_discount_pct ?? -999) - (a.avg_discount_pct ?? -999);
        case 'uptime':
          return (b.avg_uptime_1d ?? -1) - (a.avg_uptime_1d ?? -1);
        default:
          return b.frontier_count - a.frontier_count || b.model_count - a.model_count;
      }
    });
    return list;
  }, [providers, provSearch, provTier, provSort]);

  const inspectedProvider = useMemo(
    () => providers.find((p) => p.id === inspectProviderId) || null,
    [providers, inspectProviderId]
  );

  const modelLookup = useMemo(() => {
    const map = new Map<string, ModelRecord>();
    for (const m of models) map.set(m.id, m);
    return map;
  }, [models]);

  return (
    <>
      <section className="masthead">
        <div className="masthead-copy">
          <h1>API Providers Analysis</h1>
          <p className="masthead-subtitle">
            Compare exact token pricing, prompt caching discounts, context limits, quantization,
            and live 24-hour uptime across {providers.length.toLocaleString()} API hosting providers.
          </p>
        </div>

        <div className="segmented">
          <button
            id="providers-tab-matrix"
            className={`seg-btn${subView === 'matrix' ? ' active' : ''}`}
            onClick={() => setSubView('matrix')}
          >
            Per-Model Provider Matrix
          </button>
          <button
            id="providers-tab-directory"
            className={`seg-btn${subView === 'directory' ? ' active' : ''}`}
            onClick={() => setSubView('directory')}
          >
            All API Providers ({providers.length})
          </button>
        </div>
      </section>

      {subView === 'matrix' ? (
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2>Compare API Providers for a Model</h2>
              <span className="panel-subtitle">
                Select any model to compare first-party, cloud, inference host, and gateway quotes
              </span>
            </div>

            <div className="toolbar-group">
              <div className="input-search-wrap">
                <Search size={14} />
                <input
                  id="matrix-model-search"
                  className="input"
                  style={{ width: 200 }}
                  value={modelSearch}
                  onChange={(e) => {
                    const query = e.target.value;
                    setModelSearch(query);
                    if (query.trim()) {
                      const match = models.find(m => matchesModel(m, query));
                      if (match) setSelectedModelId(match.id);
                    }
                  }}
                  placeholder="Search models…"
                />
              </div>

              <select
                id="matrix-model-select"
                className="select"
                style={{ minWidth: 230 }}
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                aria-label="Choose model to compare providers"
              >
                {filteredModelPicker.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.intelligence_index != null ? `(Idx ${fmtScore(m.intelligence_index)})` : ''} — {m.host_count} hosts
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick-Pick Frontier Model Chips */}
          <div className="toolbar" style={{ background: 'var(--bg-subtle)' }}>
            <div className="pill-row">
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginRight: 4 }}>
                Popular:
              </span>
              {popularModels.slice(0, 8).map((m) => (
                <button
                  key={m.id}
                  className={`pill${selectedModelId === m.id ? ' active' : ''}`}
                  onClick={() => setSelectedModelId(m.id)}
                >
                  <BrandLogo id={m.lab} size={15} />
                  <span>{m.name}</span>
                </button>
              ))}
            </div>

            <div className="segmented">
              {[
                ['all', 'All Tiers'],
                ['lab', 'Labs'],
                ['cloud', 'Cloud'],
                ['inference', 'Inference'],
                ['gateway', 'Gateways'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  className={`seg-btn${tierFilterMatrix === id ? ' active' : ''}`}
                  onClick={() => setTierFilterMatrix(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Selected Model Summary Strip */}
          {selectedModel && (
            <div
              style={{
                padding: '14px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <LabBadge lab={selectedModel.lab} showName={false} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontWeight: 700,
                        fontSize: '1.05rem',
                        color: 'var(--text-primary)',
                      }}
                      onClick={() => onSelectModel(selectedModel)}
                    >
                      {selectedModel.name}
                    </button>
                    {selectedModel.intelligence_index != null && (
                      <span className="badge badge-blue mono">
                        Intelligence {fmtScore(selectedModel.intelligence_index)}
                      </span>
                    )}
                    {selectedModel.open_weights && (
                      <span className="badge badge-emerald">Open Weights</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Official blended: <strong className="mono">{fmtPrice(selectedModel.price_blended)}/1M</strong> ·
                    Speed: <strong className="mono">{fmtSpeed(selectedModel.speed_tps)}</strong> ·
                    Context: <strong className="mono">{fmtContext(selectedModel.context_window)}</strong>
                  </div>
                </div>
              </div>

              <div className="masthead-meta">
                <span className="meta-stat">
                  <strong>{filteredMatrixEndpoints.length}</strong> quotes
                </span>
                <span className="meta-stat">
                  Lowest <strong style={{ color: 'var(--emerald)' }}>{fmtPrice(matrixSummary.minP)}</strong>/1M
                </span>
                <span className="meta-stat">
                  Spread{' '}
                  <strong>
                    {matrixSummary.minP && matrixSummary.maxP && matrixSummary.minP > 0
                      ? `${(matrixSummary.maxP / matrixSummary.minP).toFixed(1)}×`
                      : '—'}
                  </strong>
                </span>
                <span className="meta-stat">
                  <strong>{matrixSummary.cacheSupported}</strong> with prompt caching
                </span>
              </div>
            </div>
          )}

          {/* Matrix Table */}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>API Provider</th>
                  <th>Tier</th>
                  <th className="num-col">Input $/1M</th>
                  <th className="num-col">Output $/1M</th>
                  <th className="num-col">Cache Read</th>
                  <th className="num-col">Cache Write</th>
                  <th className="num-col">Blended 3:1</th>
                  <th className="num-col">vs Official</th>
                  <th className="num-col">Context</th>
                  <th className="num-col">24h Uptime</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {loadingMatrix ? (
                  <tr>
                    <td colSpan={11} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                      Loading live provider quotes…
                    </td>
                  </tr>
                ) : (
                  filteredMatrixEndpoints.map((ep) => {
                    const maxP = matrixSummary.maxP || 1;
                    const pct = ep.price_blended != null ? Math.min(100, (ep.price_blended / maxP) * 100) : 0;
                    return (
                      <tr key={ep.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                            <BrandLogo id={ep.provider_id} size={22} variant="provider" />
                            <span style={{ fontWeight: 600 }}>{ep.provider_name}</span>
                            {ep.is_official && <span className="badge badge-blue">Official</span>}
                            {ep.quantization && (
                              <span className="badge badge-neutral mono">{ep.quantization}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{ep.provider_tier}</span>
                        </td>
                        <td className="num-col mono">{fmtPrice(ep.price_input)}</td>
                        <td className="num-col mono">{fmtPrice(ep.price_output)}</td>
                        <td className="num-col mono">{fmtPrice(ep.price_cache_read)}</td>
                        <td className="num-col mono">{fmtPrice(ep.price_cache_write)}</td>
                        <td className="num-col">
                          <span className="score-cell">
                            {ep.price_blended != null && (
                              <span className="micro-bar">
                                <span
                                  className="micro-bar-fill"
                                  style={{
                                    width: `${Math.max(4, pct)}%`,
                                    backgroundColor:
                                      ep.discount_vs_official_pct && ep.discount_vs_official_pct > 5
                                        ? 'var(--emerald)'
                                        : 'var(--accent)',
                                  }}
                                />
                              </span>
                            )}
                            <span className="mono" style={{ fontWeight: 650 }}>
                              {fmtPrice(ep.price_blended)}
                            </span>
                          </span>
                        </td>
                        <td className="num-col mono">
                          {ep.discount_vs_official_pct == null || Math.abs(ep.discount_vs_official_pct) < 0.5 ? (
                            <span style={{ color: 'var(--text-muted)' }}>At official</span>
                          ) : ep.discount_vs_official_pct > 0 ? (
                            <span className="badge badge-emerald">
                              -{ep.discount_vs_official_pct.toFixed(0)}% cheaper
                            </span>
                          ) : (
                            <span className="badge badge-rose">
                              +{Math.abs(ep.discount_vs_official_pct).toFixed(0)}%
                            </span>
                          )}
                        </td>
                        <td className="num-col mono">{fmtContext(ep.context_window)}</td>
                        <td className="num-col mono">
                          {ep.uptime_1d != null ? (
                            <span
                              className={`badge ${ep.uptime_1d >= 99 ? 'badge-emerald' : ep.uptime_1d >= 95 ? 'badge-amber' : 'badge-rose'}`}
                            >
                              {fmtPercent(ep.uptime_1d, 2)}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-faint)' }}>—</span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ep.source}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loadingMatrix && filteredMatrixEndpoints.length === 0 && (
            <div className="empty-state">No endpoints found for this tier filter.</div>
          )}
        </section>
      ) : (
        <>
          <section className="panel">
            <div className="toolbar">
              <div className="toolbar-group">
                <div className="input-search-wrap">
                  <Search size={14} />
                  <input
                    id="providers-search-input"
                    className="input"
                    style={{ width: 220 }}
                    value={provSearch}
                    onChange={(e) => setProvSearch(e.target.value)}
                    placeholder="Search API providers…"
                  />
                </div>

                <div className="segmented">
                  {[
                    ['all', 'All'],
                    ['lab', 'Labs'],
                    ['cloud', 'Cloud'],
                    ['inference', 'Inference'],
                    ['gateway', 'Gateways'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      className={`seg-btn${provTier === id ? ' active' : ''}`}
                      onClick={() => setProvTier(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <select
                className="select"
                value={provSort}
                onChange={(e) => setProvSort(e.target.value as typeof provSort)}
                aria-label="Sort providers"
              >
                <option value="frontier">Sort: Frontier Models</option>
                <option value="models">Sort: Total Models</option>
                <option value="price">Sort: Lowest Median Price</option>
                <option value="discount">Sort: Avg Discount vs Official</option>
                <option value="uptime">Sort: Highest Live Uptime</option>
              </select>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Tier</th>
                    <th className="num-col">Frontier (≥40)</th>
                    <th className="num-col">Total Models</th>
                    <th className="num-col">Median $/1M</th>
                    <th className="num-col">Avg Savings</th>
                    <th className="num-col">Prompt Cache</th>
                    <th className="num-col">24h Uptime</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProviders.slice(0, 150).map((p) => (
                    <tr
                      key={p.id}
                      className={`clickable${inspectProviderId === p.id ? ' selected-row' : ''}`}
                      onClick={() => setInspectProviderId(p.id)}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <BrandLogo id={p.id} size={24} variant="provider" />
                          <div>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                              {p.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{p.tier}</span>
                      </td>
                      <td className="num-col mono" style={{ fontWeight: 650 }}>
                        {p.frontier_count}
                      </td>
                      <td className="num-col mono">{p.model_count}</td>
                      <td className="num-col mono">{fmtPrice(p.median_blended_price)}</td>
                      <td className="num-col mono">
                        {p.avg_discount_pct != null && Math.abs(p.avg_discount_pct) >= 0.5 ? (
                          <span
                            style={{
                              color: p.avg_discount_pct > 0 ? 'var(--emerald)' : 'var(--rose)',
                              fontWeight: 600,
                            }}
                          >
                            {p.avg_discount_pct > 0 ? '-' : '+'}
                            {Math.abs(p.avg_discount_pct).toFixed(1)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num-col mono">{p.supports_caching_count}</td>
                      <td className="num-col mono">
                        {p.avg_uptime_1d != null ? (
                          <span className="badge badge-emerald">{fmtPercent(p.avg_uptime_1d, 2)}</span>
                        ) : (
                          <span style={{ color: 'var(--text-faint)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {inspectProviderId && inspectedProvider && (
            <div
              className="drawer-backdrop"
              onClick={() => setInspectProviderId(null)}
              role="dialog"
              aria-modal="true"
              aria-label={`${inspectedProvider.name} hosted models`}
            >
              <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
                <div className="drawer-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <BrandLogo id={inspectedProvider.id} size={34} variant="provider" />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h2 style={{ fontSize: '1.35rem' }}>{inspectedProvider.name}</h2>
                        <span className="badge badge-neutral">{inspectedProvider.tier}</span>
                      </div>
                      <span className="panel-subtitle">
                        {inspectedProvider.model_count} hosted models · {inspectedProvider.frontier_count} frontier (Index ≥ 40)
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {inspectedProvider.doc_url && (
                      <a
                        href={inspectedProvider.doc_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm"
                      >
                        API Docs <ExternalLink size={12} />
                      </a>
                    )}
                    <button
                      id="close-provider-drawer"
                      type="button"
                      className="icon-btn"
                      onClick={() => setInspectProviderId(null)}
                      aria-label="Close provider detail"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                <div className="drawer-body" style={{ padding: 0 }}>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Model</th>
                          <th className="num-col">Intel</th>
                          <th className="num-col">Input</th>
                          <th className="num-col">Output</th>
                          <th className="num-col">Cache Read</th>
                          <th className="num-col">Blended</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loadingProviderDetail ? (
                          <tr>
                            <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                              Loading hosted catalog…
                            </td>
                          </tr>
                        ) : inspectedEndpoints.length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                              {providerDetailError || 'No hosted model quotes found.'}
                            </td>
                          </tr>
                        ) : (
                          inspectedEndpoints.slice(0, 120).map((ep) => {
                            const m = modelLookup.get(ep.model_id);
                            return (
                              <tr
                                key={ep.id}
                                className="clickable"
                                onClick={() => {
                                  if (m) {
                                    setInspectProviderId(null);
                                    onSelectModel(m);
                                  }
                                }}
                              >
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                                    {ep.model_lab && <LabBadge lab={ep.model_lab} showName={false} small />}
                                    <span style={{ fontWeight: 550, fontSize: '0.84rem' }}>
                                      {ep.model_name || ep.model_id}
                                    </span>
                                  </div>
                                </td>
                                <td className="num-col mono">{fmtScore(ep.intelligence_index)}</td>
                                <td className="num-col mono">{fmtPrice(ep.price_input)}</td>
                                <td className="num-col mono">{fmtPrice(ep.price_output)}</td>
                                <td className="num-col mono">{fmtPrice(ep.price_cache_read)}</td>
                                <td className="num-col mono" style={{ fontWeight: 600 }}>
                                  {fmtPrice(ep.price_blended)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </>
      )}
    </>
  );
}
