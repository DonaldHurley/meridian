import { configurations, selectionId } from '../utils/efforts';
import { matchesModel } from '../utils/releases';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search, SlidersHorizontal } from 'lucide-react';
import type { ModelRecord } from '../types';
import {
  fmtCompactTokens,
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
import { BrandLogo } from '../components/BrandLogo';
import { LabBadge } from '../components/LabBadge';

interface ModelsPageProps {
  models: ModelRecord[];
  onSelectModel: (model: ModelRecord) => void;
  compareIds: string[];
  onToggleCompare: (model: ModelRecord) => void;
}

type ColumnGroup = 'overview' | 'capabilities' | 'benchmarks' | 'pricing' | 'performance' | 'usage';

type SortKey =
  | 'intelligence_index'
  | 'coding_index'
  | 'agentic_index'
  | 'price_blended'
  | 'price_blended_min'
  | 'price_input'
  | 'price_output'
  | 'price_cache_read'
  | 'task_cost_usd'
  | 'speed_tps'
  | 'ttft_sec'
  | 'context_window'
  | 'host_count'
  | 'release_date'
  | 'usage_rank'
  | 'name';

const COLUMN_GROUPS: Array<{ id: ColumnGroup; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'capabilities', label: 'Capability Indexes' },
  { id: 'benchmarks', label: 'Benchmarks' },
  { id: 'pricing', label: 'Pricing & Cache' },
  { id: 'performance', label: 'Speed & Latency' },
  { id: 'usage', label: 'Market Usage' },
];

export function ModelsPage({
  models: catalog,
  onSelectModel,
  compareIds,
  onToggleCompare,
}: ModelsPageProps) {
  const [expanded,setExpanded]=useState(()=>window.location.hash==='#models?settings=aa');
  const showSettings = (enabled:boolean) => {
    setExpanded(enabled);
    window.history.replaceState(null,'',enabled?'#models?settings=aa':'#models');
    setVisibleCount(100);
  };
  const models=useMemo(()=>expanded ? configurations(catalog).filter(m=>m.aa_selected) : catalog,[expanded,catalog]);
  const [search, setSearch] = useState('');
  const [labFilter, setLabFilter] = useState('all');
  const [licenseFilter, setLicenseFilter] = useState<'all' | 'open' | 'proprietary'>('all');
  const [reasoningOnly, setReasoningOnly] = useState(false);
  const [multimodalOnly, setMultimodalOnly] = useState(false);
  const [benchmarkedOnly, setBenchmarkedOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minContext, setMinContext] = useState<number>(0);
  const [columnGroup, setColumnGroup] = useState<ColumnGroup>('overview');
  const [sortKey, setSortKey] = useState<SortKey>('intelligence_index');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [visibleCount, setVisibleCount] = useState(100);

  const labs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of models) {
      counts.set(m.lab, (counts.get(m.lab) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lab, count]) => ({ lab, count, name: getLabMeta(lab).name }));
  }, [models]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxP = maxPrice.trim() ? Number(maxPrice) : null;

    const list = models.filter((m) => {
      if (benchmarkedOnly && m.intelligence_index == null) return false;
      if (labFilter !== 'all' && m.lab !== labFilter) return false;
      if (licenseFilter === 'open' && !m.open_weights) return false;
      if (licenseFilter === 'proprietary' && m.open_weights) return false;
      if (reasoningOnly && !m.reasoning) return false;
      if (multimodalOnly && !m.input_modalities.some((x) => x !== 'text')) return false;
      if (minContext > 0 && (m.context_window ?? 0) < minContext) return false;
      if (maxP != null && Number.isFinite(maxP)) {
        const eff = m.price_blended ?? m.price_blended_min;
        if (eff == null || eff > maxP) return false;
      }
      if (q) {
        const hay = `${m.name} ${m.id} ${m.lab} ${getLabMeta(m.lab).name}`.toLowerCase();
        if (!hay.includes(q) && !matchesModel(m,q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });

    return list;
  }, [
    models,
    search,
    labFilter,
    licenseFilter,
    reasoningOnly,
    multimodalOnly,
    benchmarkedOnly,
    maxPrice,
    minContext,
    sortKey,
    sortDir,
  ]);

  const handleSort = (key: SortKey, defaultDir: 'asc' | 'desc' = 'desc') => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(defaultDir);
    }
  };

  const renderSortHeader = (
    label: string,
    key: SortKey,
    defaultDir: 'asc' | 'desc' = 'desc',
    numeric = true
  ) => (
    <th className={numeric ? 'num-col' : undefined}>
      <button
        className={`th-sort-btn${sortKey === key ? ' active' : ''}`}
        onClick={() => handleSort(key, defaultDir)}
      >
        <span>{label}</span>
        {sortKey === key && (sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  );

  const exportData = (format: 'csv' | 'json') => {
    const content =
      format === 'json'
        ? JSON.stringify(filtered, null, 2)
        : [
            [
              'id',
              'name',
              'lab',
              'open_weights',
              'intelligence_index',
              'coding_index',
              'agentic_index',
              'speed_tps',
              'ttft_sec',
              'task_cost_usd',
              'price_input',
              'price_output',
              'price_blended',
              'price_blended_min',
              'context_window',
              'release_date',
            ].join(','),
            ...filtered.map((m) =>
              [
                m.id,
                `"${m.name.replace(/"/g, '""')}"`,
                m.lab,
                m.open_weights,
                m.intelligence_index ?? '',
                m.coding_index ?? '',
                m.agentic_index ?? '',
                m.speed_tps ?? '',
                m.ttft_sec ?? '',
                m.task_cost_usd ?? '',
                m.price_input ?? '',
                m.price_output ?? '',
                m.price_blended ?? '',
                m.price_blended_min ?? '',
                m.context_window ?? '',
                m.release_date ?? '',
              ].join(',')
            ),
          ].join('\n');

    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-models-${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch('');
    setLabFilter('all');
    setLicenseFilter('all');
    setReasoningOnly(false);
    setMultimodalOnly(false);
    setMaxPrice('');
    setMinContext(0);
  };

  return (
    <>
      <section className="masthead">
        <div className="masthead-copy">
          <h1>Language Models Leaderboard</h1>
          <p className="masthead-subtitle">
             {expanded ? `${models.length.toLocaleString()} Artificial Analysis configurations. Select up to four settings to compare. A dash indicates a missing metric.` :
             'The table shows one result per model. Choose AA settings to compare individual reasoning levels.'}
          </p>
        </div>

        <div className="masthead-actions">
          <button id="export-csv-btn" className="btn btn-sm" onClick={() => exportData('csv')}>
            <Download size={13} /> Export CSV
          </button>
          <button id="export-json-btn" className="btn btn-sm" onClick={() => exportData('json')}>
            <Download size={13} /> Export JSON
          </button>
        </div>
      </section>

      <section className="panel">
        {/* Column Group Bar */}
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="Leaderboard column groups">
            {COLUMN_GROUPS.map((g) => (
              <button
                key={g.id}
                id={`col-group-${g.id}`}
                className={`seg-btn${columnGroup === g.id ? ' active' : ''}`}
                onClick={() => setColumnGroup(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="toolbar-group">
            <div className="segmented">
              <button
                id="filter-efforts"
                className={`seg-btn${expanded ? ' active' : ''}`}
                onClick={()=>{showSettings(true);setBenchmarkedOnly(false)}}
              >
                AA settings ({catalog.reduce((n,m) => n + (m.aa_variants?.length ?? 0),0)})
              </button>
              <button
                id="filter-benchmarked-only"
                className={`seg-btn${benchmarkedOnly ? ' active' : ''}`}
                onClick={() => {showSettings(false);setBenchmarkedOnly(true)}}
              >
                Benchmarked ({catalog.filter((m) => m.intelligence_index != null).length})
              </button>
              <button
                id="filter-all-models"
                className={`seg-btn${!expanded && !benchmarkedOnly ? ' active' : ''}`}
                onClick={() => {showSettings(false);setBenchmarkedOnly(false)}}
              >
                All Models ({catalog.length})
              </button>
            </div>
          </div>
        </div>

        {/* Quick Brand Logo Filter Strip */}
        <div className="lab-chip-strip" role="group" aria-label="Quick filter by AI lab">
          <button
            className={`lab-filter-chip${labFilter === 'all' ? ' active' : ''}`}
            style={{ paddingLeft: 10 }}
            onClick={() => setLabFilter('all')}
          >
            All Labs
          </button>
          {[
            'anthropic',
            'openai',
            'google',
            'meta',
            'deepseek',
            'alibaba',
            'zhipuai',
            'moonshotai',
            'minimax',
            'xai',
            'mistral',
            'stepfun',
          ].map((labId) => (
            <button
              key={labId}
              className={`lab-filter-chip${labFilter === labId ? ' active' : ''}`}
              onClick={() => setLabFilter((cur) => (cur === labId ? 'all' : labId))}
            >
              <BrandLogo id={labId} size={17} />
              <span>{getLabMeta(labId).name}</span>
            </button>
          ))}
        </div>

        {/* Multi-Filter Controls */}
        <div className="toolbar" style={{ background: 'var(--bg-subtle)' }}>
          <div className="toolbar-group">
            <div className="input-search-wrap">
              <Search size={14} />
              <input
                id="models-search-input"
                className="input"
                style={{ width: 225 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter model or lab…"
              />
            </div>

            <select
              id="models-lab-select"
              className="select"
              value={labFilter}
              onChange={(e) => setLabFilter(e.target.value)}
              aria-label="Filter by lab"
            >
              <option value="all">All Labs ({labs.length})</option>
              {labs.slice(0, 35).map((l) => (
                <option key={l.lab} value={l.lab}>
                  {l.name} ({l.count})
                </option>
              ))}
            </select>

            <div className="segmented">
              <button
                className={`seg-btn${licenseFilter === 'all' ? ' active' : ''}`}
                onClick={() => setLicenseFilter('all')}
              >
                All Licenses
              </button>
              <button
                className={`seg-btn${licenseFilter === 'open' ? ' active' : ''}`}
                onClick={() => setLicenseFilter('open')}
              >
                Open Weights
              </button>
              <button
                className={`seg-btn${licenseFilter === 'proprietary' ? ' active' : ''}`}
                onClick={() => setLicenseFilter('proprietary')}
              >
                Proprietary
              </button>
            </div>

            <button
              className={`pill${reasoningOnly ? ' active' : ''}`}
              onClick={() => setReasoningOnly((v) => !v)}
            >
              Reasoning
            </button>
            <button
              className={`pill${multimodalOnly ? ' active' : ''}`}
              onClick={() => setMultimodalOnly((v) => !v)}
            >
              Multimodal
            </button>

            <select
              className="select"
              value={minContext}
              onChange={(e) => setMinContext(Number(e.target.value))}
              aria-label="Minimum context window"
            >
              <option value={0}>Any Context</option>
              <option value={128000}>≥ 128K Context</option>
              <option value={256000}>≥ 256K Context</option>
              <option value={1000000}>≥ 1M Context</option>
            </select>

            <input
              type="number"
              min="0"
              step="0.5"
              className="input mono"
              style={{ width: 122 }}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max $/1M"
              aria-label="Max blended price per million tokens"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {filtered.length.toLocaleString()} shown
            </span>
            {(search ||
              labFilter !== 'all' ||
              licenseFilter !== 'all' ||
              reasoningOnly ||
              multimodalOnly ||
              maxPrice ||
              minContext > 0) && (
              <button className="btn btn-ghost btn-sm" onClick={resetFilters}>
                <SlidersHorizontal size={12} /> Reset
              </button>
            )}
          </div>
        </div>

        {/* Data Table */}
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 38 }}>Cmp</th>
                <th style={{ width: 42 }} className="num-col">#</th>
                {renderSortHeader('Model', 'name', 'asc', false)}

                {columnGroup === 'overview' && (
                  <>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    {renderSortHeader('Coding', 'coding_index', 'desc')}
                    {renderSortHeader('Blended $/1M', 'price_blended', 'asc')}
                    {renderSortHeader('Cheapest $/1M', 'price_blended_min', 'asc')}
                    {renderSortHeader('Speed', 'speed_tps', 'desc')}
                    {renderSortHeader('TTFT', 'ttft_sec', 'asc')}
                    {renderSortHeader('Context', 'context_window', 'desc')}
                    {renderSortHeader('Hosts', 'host_count', 'desc')}
                    {renderSortHeader('Released', 'release_date', 'desc')}
                  </>
                )}

                {columnGroup === 'capabilities' && (
                  <>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    <th className="num-col">Engineering</th>
                    <th className="num-col">Finance</th>
                    <th className="num-col">Strategy &amp; Ops</th>
                    <th className="num-col">Healthcare</th>
                    <th className="num-col">Legal</th>
                    <th className="num-col">Economics</th>
                  </>
                )}

                {columnGroup === 'benchmarks' && (
                  <>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    <th className="num-col">GPQA Diamond</th>
                    <th className="num-col">HLE-Diamond</th>
                    <th className="num-col">FrontierCode 2.0</th>
                    <th className="num-col">TerminalBench 4</th>
                    <th className="num-col">SciCode</th>
                    <th className="num-col">Omniscience</th>
                    <th className="num-col">HealthBench</th>
                  </>
                )}

                {columnGroup === 'pricing' && (
                  <>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    {renderSortHeader('Input $/1M', 'price_input', 'asc')}
                    {renderSortHeader('Output $/1M', 'price_output', 'asc')}
                    {renderSortHeader('Cache Read', 'price_cache_read', 'asc')}
                    {renderSortHeader('Blended 3:1', 'price_blended', 'asc')}
                    {renderSortHeader('Cheapest Host', 'price_blended_min', 'asc')}
                    {renderSortHeader('Cost / Task', 'task_cost_usd', 'asc')}
                    {renderSortHeader('Hosts', 'host_count', 'desc')}
                  </>
                )}

                {columnGroup === 'performance' && (
                  <>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    {renderSortHeader('Output tok/s', 'speed_tps', 'desc')}
                    {renderSortHeader('TTFT', 'ttft_sec', 'asc')}
                    {renderSortHeader('Cost / Task', 'task_cost_usd', 'asc')}
                    {renderSortHeader('Context', 'context_window', 'desc')}
                    <th className="num-col">Max Output</th>
                    <th className="num-col">Reasoning</th>
                  </>
                )}

                {columnGroup === 'usage' && (
                  <>
                    {renderSortHeader('Usage Rank', 'usage_rank', 'asc')}
                    <th className="num-col">Token Share</th>
                    <th className="num-col">Tracked Tokens</th>
                    {renderSortHeader('Intelligence', 'intelligence_index', 'desc')}
                    {renderSortHeader('Blended $/1M', 'price_blended', 'asc')}
                    {renderSortHeader('Hosts', 'host_count', 'desc')}
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visibleCount).map((m, idx) => {
                const isSelected = compareIds.includes(selectionId(m));
                return (
                  <tr
                    key={m.id}
                    className={`clickable${isSelected ? ' selected-row' : ''}`}
                    onClick={() => onSelectModel(m)}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!isSelected && compareIds.length >= 4}
                        onChange={() => onToggleCompare(m)}
                        aria-label={`Select ${m.name} for comparison`}
                        style={{ cursor: 'pointer', accentColor: 'var(--accent)' }}
                      />
                    </td>
                    <td className="num-col mono" style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                      {idx + 1}
                    </td>
                    <td>
                      <div className="model-cell">
                        <LabBadge lab={m.lab} showName={false} />
                        <div className="model-cell-text">
                          <span className="model-cell-name">{m.name}</span>
                          <span className="model-cell-sub">
                            <span>{getLabMeta(m.lab).name}</span>
                            {!expanded && (m.aa_variants?.length??0)>1 && <span>{m.aa_variants?.length} settings</span>}
                            {m.open_weights && (
                              <span className="badge badge-emerald" style={{ padding: '0 5px', fontSize: '0.67rem' }}>
                                Open
                              </span>
                            )}
                            {m.reasoning && (
                              <span className="badge badge-neutral" style={{ padding: '0 5px', fontSize: '0.67rem' }}>
                                Reasoning
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </td>

                    {columnGroup === 'overview' && (
                      <>
                        <td className="num-col">
                          {m.intelligence_index != null ? (
                            <span className="score-cell">
                              <span className="micro-bar">
                                <span
                                  className="micro-bar-fill"
                                  style={{
                                    width: `${Math.min(100, (m.intelligence_index / 70) * 100)}%`,
                                    backgroundColor: getLabMeta(m.lab).color,
                                  }}
                                />
                              </span>
                              <span className="mono" style={{ fontWeight: 650, minWidth: 26 }}>
                                {fmtScore(m.intelligence_index)}
                              </span>
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-faint)' }}>—</span>
                          )}
                        </td>
                        <td className="num-col mono">{fmtScore(m.coding_index, 1)}</td>
                        <td className="num-col mono" style={{ fontWeight: 550 }}>
                          {fmtPrice(m.price_blended)}
                        </td>
                        <td className="num-col mono" style={{ color: 'var(--emerald)' }}>
                          {fmtPrice(m.price_blended_min)}
                        </td>
                        <td className="num-col mono">{fmtSpeed(m.speed_tps)}</td>
                        <td className="num-col mono">{fmtLatency(m.ttft_sec)}</td>
                        <td className="num-col mono">{fmtContext(m.context_window)}</td>
                        <td className="num-col mono">{m.host_count || '—'}</td>
                        <td className="num-col mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {fmtShortDate(m.release_date)}
                        </td>
                      </>
                    )}

                    {columnGroup === 'capabilities' && (
                      <>
                        <td className="num-col mono" style={{ fontWeight: 650 }}>
                          {fmtScore(m.intelligence_index)}
                        </td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.engineering)}</td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.finance_and_accounting)}</td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.strategy_and_ops)}</td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.healthcare_and_medical)}</td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.legal)}</td>
                        <td className="num-col mono">{fmtScore(m.capability_indices?.economics)}</td>
                      </>
                    )}

                    {columnGroup === 'benchmarks' && (
                      <>
                        <td className="num-col mono" style={{ fontWeight: 650 }}>
                          {fmtScore(m.intelligence_index)}
                        </td>
                        <td className="num-col mono">{fmtEvalValue('gpqa-diamond', m.evals['gpqa-diamond'])}</td>
                        <td className="num-col mono">{fmtEvalValue('hle-diamond', m.evals['hle-diamond'])}</td>
                        <td className="num-col mono">{fmtEvalValue('frontiercode-2-0', m.evals['frontiercode-2-0'])}</td>
                        <td className="num-col mono">{fmtEvalValue('terminalbench-4-0', m.evals['terminalbench-4-0'])}</td>
                        <td className="num-col mono">{fmtEvalValue('scicode', m.evals['scicode'])}</td>
                        <td className="num-col mono">{fmtEvalValue('omniscience', m.evals['omniscience'])}</td>
                        <td className="num-col mono">{fmtEvalValue('healthbench', m.evals['healthbench'])}</td>
                      </>
                    )}

                    {columnGroup === 'pricing' && (
                      <>
                        <td className="num-col mono" style={{ fontWeight: 650 }}>
                          {fmtScore(m.intelligence_index)}
                        </td>
                        <td className="num-col mono">{fmtPrice(m.price_input)}</td>
                        <td className="num-col mono">{fmtPrice(m.price_output)}</td>
                        <td className="num-col mono">{fmtPrice(m.price_cache_read)}</td>
                        <td className="num-col mono" style={{ fontWeight: 600 }}>
                          {fmtPrice(m.price_blended)}
                        </td>
                        <td className="num-col mono" style={{ color: 'var(--emerald)' }}>
                          {fmtPrice(m.price_blended_min)}
                        </td>
                        <td className="num-col mono">{fmtTaskCost(m.task_cost_usd)}</td>
                        <td className="num-col mono">{m.host_count || '—'}</td>
                      </>
                    )}

                    {columnGroup === 'performance' && (
                      <>
                        <td className="num-col mono" style={{ fontWeight: 650 }}>
                          {fmtScore(m.intelligence_index)}
                        </td>
                        <td className="num-col mono" style={{ fontWeight: 600 }}>
                          {fmtSpeed(m.speed_tps)}
                        </td>
                        <td className="num-col mono">{fmtLatency(m.ttft_sec)}</td>
                        <td className="num-col mono">{fmtTaskCost(m.task_cost_usd)}</td>
                        <td className="num-col mono">{fmtContext(m.context_window)}</td>
                        <td className="num-col mono">{fmtContext(m.max_output)}</td>
                        <td className="num-col">
                          {m.reasoning ? (
                            <span className="badge badge-blue">Yes</span>
                          ) : (
                            <span style={{ color: 'var(--text-faint)' }}>—</span>
                          )}
                        </td>
                      </>
                    )}

                    {columnGroup === 'usage' && (
                      <>
                        <td className="num-col mono" style={{ fontWeight: 650 }}>
                          {m.usage_rank != null ? `#${m.usage_rank}` : '—'}
                        </td>
                        <td className="num-col mono">
                          {m.usage_share != null ? fmtPercent(m.usage_share * 100, 2) : '—'}
                        </td>
                        <td className="num-col mono">{fmtCompactTokens(m.usage_tokens)}</td>
                        <td className="num-col mono">{fmtScore(m.intelligence_index)}</td>
                        <td className="num-col mono">{fmtPrice(m.price_blended)}</td>
                        <td className="num-col mono">{m.host_count || '—'}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div className="empty-state">
            No models match your current filter combination.
            <button className="btn btn-sm" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        )}

        {filtered.length > visibleCount && (
          <div style={{ padding: 16, display: 'flex', justifyContent: 'center' }}>
            <button
              className="btn"
              onClick={() => setVisibleCount((c) => c + 150)}
            >
              Show more ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </section>
    </>
  );
}
