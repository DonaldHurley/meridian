import { useEffect, useState } from 'react';
import { Check, Copy, Play, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import type { HealthResponse, SettingsResponse, SyncRunRecord } from '../types';
import { fmtRelativeTime } from '../utils/format';
import { TrendChart } from '../components/charts/TrendChart';

interface PipelinePageProps {
  health: HealthResponse | null;
  onTriggerSync: () => Promise<void>;
  syncing: boolean;
}

export function PipelinePage({ health, onTriggerSync, syncing }: PipelinePageProps) {
  const [runs, setRuns] = useState<SyncRunRecord[]>([]);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [history, setHistory] = useState<
    Array<{
      captured_at: string;
      tracked_models: number;
      top_intelligence: number | null;
      frontier_avg_price: number | null;
      avg_speed_tps: number | null;
    }>
  >([]);

  // Settings form state
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [intervalMin, setIntervalMin] = useState(360);
  const [enrichOR, setEnrichOR] = useState(true);
  const [aaKeyInput, setAaKeyInput] = useState('');
  const [orKeyInput, setOrKeyInput] = useState('');
  const [saveFeedback, setSaveFeedback] = useState('');

  // API Playground preview
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [apiPreview, setApiPreview] = useState<string>('');
  const [previewPath, setPreviewPath] = useState<string>('');

  const loadPipelineData = () => {
    api.getSyncRuns().then((r) => setRuns(r.data)).catch(() => {});
    api.getHistory().then((h) => setHistory(h.data)).catch(() => {});
    api
      .getSettings()
      .then((s) => {
        setSettings(s);
        setAutoEnabled(s.auto_sync_enabled);
        setIntervalMin(s.sync_interval_minutes);
        setEnrichOR(s.enrich_openrouter_endpoints);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPipelineData();
  }, [health?.last_sync?.id]);

  const handleSaveSettings = async () => {
    setSaveFeedback('Saving…');
    try {
      const payload: Parameters<typeof api.updateSettings>[0] = {
        auto_sync_enabled: autoEnabled,
        sync_interval_minutes: intervalMin,
        enrich_openrouter_endpoints: enrichOR,
      };
      if (aaKeyInput.trim()) payload.aa_api_key = aaKeyInput.trim();
      if (orKeyInput.trim()) payload.openrouter_api_key = orKeyInput.trim();
      await api.updateSettings(payload);
      setAaKeyInput('');
      setOrKeyInput('');
      setSaveFeedback('Saved & scheduler updated');
      loadPipelineData();
      setTimeout(() => setSaveFeedback(''), 3000);
    } catch {
      setSaveFeedback('Failed to save settings');
    }
  };

  const clearKey = async (field: 'aa_api_key' | 'openrouter_api_key') => {
    await api.updateSettings({ [field]: '' });
    loadPipelineData();
  };

  const latestRun = runs[0] || health?.last_sync || null;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';

  const curlExamples = [
    {
      id: 'models',
      title: 'List Top Benchmarked Language Models',
      path: '/api/v1/models?benchmarked=true&sort=intelligence&limit=10',
      staticFile: './data/models.json',
    },
    {
      id: 'providers',
      title: 'List API Providers by Frontier Coverage',
      path: '/api/v1/providers?sort=frontier',
      staticFile: './data/providers.json',
    },
    {
      id: 'news',
      title: 'Fetch Daily AI News, Lab Updates & Rumours',
      path: '/api/v1/news?limit=25',
      staticFile: './data/news.json',
    },
    {
      id: 'changelog',
      title: 'Fetch Auto-Detected Releases & Price Shifts',
      path: '/api/v1/changelog?limit=15',
      staticFile: './data/changelog.json',
    },
  ];

  const copyCurl = (id: string, endpointPath: string) => {
    const cmd = `curl -s "${origin}${endpointPath}" | jq`;
    navigator.clipboard?.writeText(cmd).catch(() => {});
    setCopiedCmd(id);
    setTimeout(() => setCopiedCmd(null), 1800);
  };

  const tryEndpoint = async (endpointPath: string, staticFile: string) => {
    setPreviewPath(api.isStatic() ? staticFile : endpointPath);
    setApiPreview('Fetching live response…');
    try {
      const res = await fetch(api.isStatic() ? staticFile : endpointPath);
      const json = await res.json();
      setApiPreview(JSON.stringify(json, null, 2).slice(0, 3200));
    } catch (err) {
      setApiPreview(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <>
      <section className="masthead">
        <div className="masthead-copy">
          <h1>Self-Updating Pipeline &amp; REST API</h1>
          <p className="masthead-subtitle">
            Monitor upstream feed health, trigger live synchronization, configure optional
            Artificial Analysis or OpenRouter API keys, and query Meridian via its built-in REST API.
          </p>
        </div>

        <div className="masthead-actions">
          <button
            id="pipeline-sync-now"
            className="btn btn-primary"
            onClick={async () => {
              await onTriggerSync();
              loadPipelineData();
            }}
            disabled={syncing}
          >
            <RefreshCw size={15} className={syncing ? 'spin' : ''} />
            {syncing ? 'Syncing Upstream Feeds…' : 'Run Live Sync Now'}
          </button>
        </div>
      </section>

      {/* Pipeline Summary KPIs */}
      <section className="kpi-strip">
        <div className="kpi-box">
          <span className="kpi-label">Last Sync Status</span>
          <span className="kpi-value" style={{ textTransform: 'capitalize' }}>
            {latestRun?.status || 'Ready'}
          </span>
          <span className="kpi-sub">
            {latestRun?.completed_at ? fmtRelativeTime(latestRun.completed_at) : '—'} ·{' '}
            {latestRun?.duration_ms ? `${(latestRun.duration_ms / 1000).toFixed(2)}s` : '—'}
          </span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Indexed Models</span>
          <span className="kpi-value">{health?.counts.total_models.toLocaleString() ?? '—'}</span>
          <span className="kpi-sub">
            {health?.counts.benchmarked_models ?? 0} with AA Intelligence v5
          </span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Providers &amp; Quotes</span>
          <span className="kpi-value">{health?.counts.total_providers.toLocaleString() ?? '—'}</span>
          <span className="kpi-sub">
            {health?.counts.total_endpoints.toLocaleString() ?? 0} endpoint price records
          </span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Historical Snapshots</span>
          <span className="kpi-value">{health?.counts.snapshot_count ?? history.length}</span>
          <span className="kpi-sub">
            Auto-sync {autoEnabled ? `every ${intervalMin}m` : 'paused'}
          </span>
        </div>
      </section>

      {/* Full-Width Upstream Data Sources Table */}
      <section className="panel">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2>Upstream Data Sources</h2>
            <span className="panel-subtitle">
              Zero-key public feeds run automatically; optional API keys unlock direct overlays
            </span>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th className="num-col">Records</th>
                <th className="num-col">Latency</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {(latestRun?.source_statuses || []).map((src) => (
                <tr key={src.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{src.name}</div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {src.url}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        src.status === 'ok'
                          ? 'badge-emerald'
                          : src.status === 'skipped'
                            ? 'badge-neutral'
                            : 'badge-rose'
                      }`}
                    >
                      {src.status}
                    </span>
                  </td>
                  <td className="num-col mono">{src.records.toLocaleString()}</td>
                  <td className="num-col mono">{src.duration_ms ? `${src.duration_ms}ms` : '—'}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {src.error || src.note || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Scheduler & Optional API Keys + Audit Log & Historical Trend */}
      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2>Scheduler &amp; Optional API Keys</h2>
              <span className="panel-subtitle">Stored locally in SQLite · Never exposed in responses</span>
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.86rem' }}>
              <span>Background Auto-Sync</span>
              <input
                type="checkbox"
                checked={autoEnabled}
                onChange={(e) => setAutoEnabled(e.target.checked)}
                style={{ accentColor: 'var(--accent)', width: 16, height: 16 }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>Sync Interval</span>
              <select
                className="select"
                value={intervalMin}
                onChange={(e) => setIntervalMin(Number(e.target.value))}
              >
                <option value={15}>Every 15 minutes</option>
                <option value={60}>Every 1 hour</option>
                <option value={180}>Every 3 hours</option>
                <option value={360}>Every 6 hours (Recommended)</option>
                <option value={720}>Every 12 hours</option>
                <option value={1440}>Every 24 hours</option>
              </select>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem' }}>
              <span>Enrich Top 35 Models with Live OpenRouter Uptime</span>
              <input
                type="checkbox"
                checked={enrichOR}
                onChange={(e) => setEnrichOR(e.target.checked)}
                style={{ accentColor: 'var(--accent)', width: 16, height: 16 }}
              />
            </label>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 600 }}>
                <ShieldCheck size={14} style={{ color: 'var(--emerald)' }} />
                Optional Direct API Keys
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Artificial Analysis Data API (x-api-key)</span>
                  {settings?.has_aa_api_key && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ height: 20, padding: '0 4px', color: 'var(--rose)' }}
                      onClick={() => clearKey('aa_api_key')}
                    >
                      Clear ({settings.aa_api_key_masked})
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  className="input mono"
                  value={aaKeyInput}
                  onChange={(e) => setAaKeyInput(e.target.value)}
                  placeholder={settings?.has_aa_api_key ? 'Configured — enter new key to replace' : 'Optional free key from artificialanalysis.ai'}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>OpenRouter API Key</span>
                  {settings?.has_openrouter_api_key && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ height: 20, padding: '0 4px', color: 'var(--rose)' }}
                      onClick={() => clearKey('openrouter_api_key')}
                    >
                      Clear ({settings.openrouter_api_key_masked})
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  className="input mono"
                  value={orKeyInput}
                  onChange={(e) => setOrKeyInput(e.target.value)}
                  placeholder={settings?.has_openrouter_api_key ? 'Configured — enter new key to replace' : 'Optional — public catalog works keyless'}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <button id="save-pipeline-settings" className="btn btn-primary btn-sm" onClick={handleSaveSettings}>
                <Save size={13} /> Save Configuration
              </button>
              {saveFeedback && (
                <span style={{ fontSize: '0.78rem', color: 'var(--emerald)', fontWeight: 550 }}>
                  {saveFeedback}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h3>Recent Sync Audit Log</h3>
                <span className="panel-subtitle">Every startup, scheduled, CLI, and manual refresh</span>
              </div>
            </div>
            <div className="table-scroll" style={{ maxHeight: 220 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Trigger</th>
                    <th>Status</th>
                    <th className="num-col">Models</th>
                    <th className="num-col">Diffs</th>
                    <th className="num-col">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {(runs.length > 0 ? runs : latestRun ? [latestRun] : []).map((r) => (
                    <tr key={r.id}>
                      <td className="mono" style={{ fontSize: '0.76rem' }}>
                        #{r.id} · {fmtRelativeTime(r.started_at)}
                      </td>
                      <td>
                        <span className="badge badge-neutral">{r.trigger}</span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            r.status === 'success'
                              ? 'badge-emerald'
                              : r.status === 'partial'
                                ? 'badge-amber'
                                : 'badge-rose'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="num-col mono">{r.models_synced}</td>
                      <td className="num-col mono">{r.changes_detected}</td>
                      <td className="num-col mono">
                        {r.duration_ms ? `${(r.duration_ms / 1000).toFixed(2)}s` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h3>Frontier Market Snapshot Trend</h3>
                <span className="panel-subtitle">Average blended $/1M among Intelligence ≥ 40 models across syncs</span>
              </div>
            </div>
            <div className="panel-body">
              <TrendChart
                points={history
                  .filter((h) => h.frontier_avg_price != null)
                  .map((h) => ({
                    label: h.captured_at.slice(5, 16).replace('T', ' '),
                    value: h.frontier_avg_price!,
                  }))}
                unit="$"
                color="var(--emerald)"
                height={150}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Built-in REST API Reference */}
      <section className="panel">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2>Self-Hosted REST API Reference</h2>
            <span className="panel-subtitle">
              Query your local Meridian database programmatically from scripts, routers, or AI agents
            </span>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="grid-2">
            {curlExamples.map((ex) => (
              <div
                key={ex.id}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontSize: '0.86rem' }}>{ex.title}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => tryEndpoint(ex.path, ex.staticFile)}
                    >
                      <Play size={11} /> Try
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => copyCurl(ex.id, ex.path)}
                    >
                      {copiedCmd === ex.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedCmd === ex.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <pre className="code-block">GET {ex.path}</pre>
              </div>
            ))}
          </div>

          {apiPreview && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                Live JSON response from <code className="mono">{previewPath}</code>
              </div>
              <pre className="code-block" style={{ maxHeight: 280 }}>
                {apiPreview}
              </pre>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
