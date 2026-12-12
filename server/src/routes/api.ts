import { Router } from 'express';
import {
  db,
  getAllSettings,
  getSnapshotsForModel,
  rowToChangelog,
  rowToEndpoint,
  rowToModel,
  rowToNewsItem,
  rowToProvider,
  rowToSyncRun,
  setSetting,
} from '../db.js';
import { isSyncRunning, runSync, startAutoSyncScheduler } from '../sync/engine.js';

export const apiRouter = Router();

/**
 * GET /api/v1/health
 * Platform summary, counts, last sync status, and scheduler config
 */
apiRouter.get('/health', (_req, res) => {
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM models) as total_models,
        (SELECT COUNT(*) FROM models WHERE intelligence_index IS NOT NULL) as benchmarked_models,
        (SELECT COUNT(*) FROM models WHERE open_weights = 1) as open_weights_models,
        (SELECT COUNT(*) FROM providers) as total_providers,
        (SELECT COUNT(*) FROM provider_endpoints) as total_endpoints,
        (SELECT COUNT(DISTINCT captured_at) FROM snapshots) as snapshot_count,
        (SELECT COUNT(*) FROM news_items) as news_count`
    )
    .get() as Record<string, number>;

  const lastRunRow = db
    .prepare(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1`)
    .get() as Record<string, unknown> | undefined;

  const settings = getAllSettings();

  res.json({
    status: 'ok',
    syncing: isSyncRunning(),
    counts,
    last_sync: lastRunRow ? rowToSyncRun(lastRunRow) : null,
    scheduler: {
      enabled: settings.auto_sync_enabled !== 'false',
      interval_minutes: Number(settings.sync_interval_minutes || 360),
    },
  });
});

/**
 * GET /api/v1/models
 * Query parameters:
 *   q, lab, open_weights (true|false), reasoning (true|false), multimodal (true|false),
 *   benchmarked (true|false), min_intelligence, max_price, min_context,
 *   sort (intelligence|price|price_min|speed|ttft|task_cost|context|release|usage|coding|agentic),
 *   order (asc|desc), limit, offset
 */
apiRouter.get('/models', (req, res) => {
  const {
    q,
    lab,
    open_weights,
    reasoning,
    multimodal,
    benchmarked,
    min_intelligence,
    max_price,
    min_context,
    sort = 'intelligence',
    order,
    limit, offset,
  } = req.query as Record<string, string | undefined>;

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (q && q.trim()) {
    clauses.push(`(LOWER(name) LIKE ? OR LOWER(id) LIKE ? OR LOWER(lab) LIKE ?)`);
    const like = `%${q.trim().toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (lab && lab !== 'all') {
    const labs = lab.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (labs.length > 0) {
      clauses.push(`lab IN (${labs.map(() => '?').join(',')})`);
      params.push(...labs);
    }
  }
  if (open_weights === 'true') clauses.push(`open_weights = 1`);
  if (open_weights === 'false') clauses.push(`open_weights = 0`);
  if (reasoning === 'true') clauses.push(`reasoning = 1`);
  if (reasoning === 'false') clauses.push(`reasoning = 0`);
  if (multimodal === 'true') {
    clauses.push(`(input_modalities LIKE '%image%' OR input_modalities LIKE '%audio%' OR input_modalities LIKE '%video%')`);
  }
  if (benchmarked === 'true') clauses.push(`intelligence_index IS NOT NULL`);
  if (min_intelligence && Number.isFinite(Number(min_intelligence))) {
    clauses.push(`intelligence_index >= ?`);
    params.push(Number(min_intelligence));
  }
  if (max_price && Number.isFinite(Number(max_price))) {
    clauses.push(`price_blended IS NOT NULL AND price_blended <= ?`);
    params.push(Number(max_price));
  }
  if (min_context && Number.isFinite(Number(min_context))) {
    clauses.push(`context_window >= ?`);
    params.push(Number(min_context));
  }

  const sortMap: Record<string, { col: string; defaultDir: 'ASC' | 'DESC' }> = {
    intelligence: { col: 'intelligence_index', defaultDir: 'DESC' },
    coding: { col: 'coding_index', defaultDir: 'DESC' },
    agentic: { col: 'agentic_index', defaultDir: 'DESC' },
    price: { col: 'price_blended', defaultDir: 'ASC' },
    price_min: { col: 'price_blended_min', defaultDir: 'ASC' },
    speed: { col: 'speed_tps', defaultDir: 'DESC' },
    ttft: { col: 'ttft_sec', defaultDir: 'ASC' },
    task_cost: { col: 'task_cost_usd', defaultDir: 'ASC' },
    context: { col: 'context_window', defaultDir: 'DESC' },
    release: { col: 'release_date', defaultDir: 'DESC' },
    usage: { col: 'usage_rank', defaultDir: 'ASC' },
    hosts: { col: 'host_count', defaultDir: 'DESC' },
    name: { col: 'name', defaultDir: 'ASC' },
  };

  const sortDef = sortMap[sort] || sortMap.intelligence;
  const dir = order === 'asc' ? 'ASC' : order === 'desc' ? 'DESC' : sortDef.defaultDir;

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limitNum = limit ? Math.max(1, Math.min(2000, Number(limit) || 500)) : 1500;

  const sql = `
    SELECT * FROM models
    ${whereSql}
    ORDER BY
      CASE WHEN ${sortDef.col} IS NULL THEN 1 ELSE 0 END ASC,
      ${sortDef.col} ${dir},
      CASE WHEN intelligence_index IS NULL THEN 1 ELSE 0 END ASC,
      intelligence_index DESC,
      host_count DESC, id ASC
    LIMIT ? OFFSET ?
  `;

  const rows = db.prepare(sql).all(...params, limitNum, Math.max(0, Math.trunc(Number(offset)) || 0)) as Array<Record<string, unknown>>;
  const models = rows.map(rowToModel);

  const labsRows = db
    .prepare(
      `SELECT lab, COUNT(*) as count, MAX(intelligence_index) as max_intel
       FROM models GROUP BY lab ORDER BY max_intel DESC NULLS LAST, count DESC`
    )
    .all() as Array<{ lab: string; count: number; max_intel: number | null }>;

  res.json({
    count: models.length,
    labs: labsRows,
    data: models,
  });
});

/**
 * GET /api/v1/models/:slugOrId
 * Full model profile including all provider endpoints & historical snapshots
 */
apiRouter.get('/models/:slugOrId', (req, res) => {
  const raw = decodeURIComponent(req.params.slugOrId);
  const row = db
    .prepare(`SELECT * FROM models WHERE slug = ? OR id = ? LIMIT 1`)
    .get(raw, raw) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Model not found' });
    return;
  }

  const model = rowToModel(row);
  const endpointRows = db
    .prepare(
      `SELECT * FROM provider_endpoints
       WHERE model_id = ?
       ORDER BY is_official DESC,
                CASE WHEN price_blended IS NULL THEN 1 ELSE 0 END ASC,
                price_blended ASC,
                uptime_1d DESC NULLS LAST`
    )
    .all(model.id) as Array<Record<string, unknown>>;

  const history = getSnapshotsForModel(model.id, 90);

  res.json({
    data: model,
    endpoints: endpointRows.map(rowToEndpoint),
    history,
  });
});

/**
 * GET /api/v1/providers
 * Full API Providers leaderboard
 */
apiRouter.get('/providers', (req, res) => {
  const { q, tier, sort = 'frontier', min_models } = req.query as Record<
    string,
    string | undefined
  >;

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (q && q.trim()) {
    clauses.push(`(LOWER(name) LIKE ? OR LOWER(id) LIKE ?)`);
    const like = `%${q.trim().toLowerCase()}%`;
    params.push(like, like);
  }
  if (tier && tier !== 'all') {
    clauses.push(`tier = ?`);
    params.push(tier);
  }
  if (min_models && Number.isFinite(Number(min_models))) {
    clauses.push(`model_count >= ?`);
    params.push(Number(min_models));
  }

  const sortSqlMap: Record<string, string> = {
    frontier: 'frontier_count DESC, model_count DESC',
    models: 'model_count DESC, frontier_count DESC',
    price: 'CASE WHEN median_blended_price IS NULL THEN 1 ELSE 0 END ASC, median_blended_price ASC',
    discount: 'CASE WHEN avg_discount_pct IS NULL THEN 1 ELSE 0 END ASC, avg_discount_pct DESC',
    uptime: 'CASE WHEN avg_uptime_1d IS NULL THEN 1 ELSE 0 END ASC, avg_uptime_1d DESC',
    caching: 'supports_caching_count DESC, model_count DESC',
  };

  const orderBy = sortSqlMap[sort] || sortSqlMap.frontier;
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const rows = db
    .prepare(`SELECT * FROM providers ${whereSql} ORDER BY ${orderBy} LIMIT 300`)
    .all(...params) as Array<Record<string, unknown>>;

  res.json({
    count: rows.length,
    data: rows.map(rowToProvider),
  });
});

/**
 * GET /api/v1/providers/:providerId/endpoints
 * All models hosted by a specific API provider
 */
apiRouter.get('/providers/:providerId/endpoints', (req, res) => {
  const providerId = decodeURIComponent(req.params.providerId);
  const provRow = db
    .prepare(`SELECT * FROM providers WHERE id = ? LIMIT 1`)
    .get(providerId) as Record<string, unknown> | undefined;

  if (!provRow) {
    res.status(404).json({ error: 'Provider not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT pe.*, m.name as model_name, m.lab as model_lab, m.slug as model_slug,
              m.intelligence_index, m.speed_tps, m.ttft_sec, m.open_weights
       FROM provider_endpoints pe
       JOIN models m ON m.id = pe.model_id
       WHERE pe.provider_id = ?
       ORDER BY m.intelligence_index DESC NULLS LAST, pe.price_blended ASC NULLS LAST
       LIMIT 300`
    )
    .all(providerId) as Array<Record<string, unknown>>;

  res.json({
    provider: rowToProvider(provRow),
    count: rows.length,
    endpoints: rows.map((r) => ({
      ...rowToEndpoint(r),
      model_name: String(r.model_name),
      model_lab: String(r.model_lab),
      model_slug: String(r.model_slug),
      intelligence_index: r.intelligence_index != null ? Number(r.intelligence_index) : null,
      speed_tps: r.speed_tps != null ? Number(r.speed_tps) : null,
      ttft_sec: r.ttft_sec != null ? Number(r.ttft_sec) : null,
      open_weights: Boolean(r.open_weights),
    })),
  });
});

/**
 * GET /api/v1/endpoints?model_id=...
 * Per-model provider matrix (for Providers comparison view)
 */
apiRouter.get('/endpoints', (req, res) => {
  const { model_id, provider_id, limit = '250' } = req.query as Record<string, string | undefined>;
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (model_id) {
    clauses.push(`pe.model_id = ?`);
    params.push(model_id);
  }
  if (provider_id) {
    clauses.push(`pe.provider_id = ?`);
    params.push(provider_id);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const lim = Math.max(1, Math.min(1000, Number(limit) || 250));

  const rows = db
    .prepare(
      `SELECT pe.*, m.name as model_name, m.lab as model_lab, m.slug as model_slug,
              m.intelligence_index, m.speed_tps, m.ttft_sec, m.price_blended as official_blended
       FROM provider_endpoints pe
       JOIN models m ON m.id = pe.model_id
       ${whereSql}
       ORDER BY
         CASE WHEN pe.price_blended IS NULL THEN 1 ELSE 0 END ASC,
         pe.price_blended ASC,
         pe.uptime_1d DESC NULLS LAST
       LIMIT ?`
    )
    .all(...params, lim) as Array<Record<string, unknown>>;

  res.json({
    count: rows.length,
    data: rows.map((r) => ({
      ...rowToEndpoint(r),
      model_name: String(r.model_name),
      model_lab: String(r.model_lab),
      model_slug: String(r.model_slug),
      intelligence_index: r.intelligence_index != null ? Number(r.intelligence_index) : null,
      speed_tps: r.speed_tps != null ? Number(r.speed_tps) : null,
      ttft_sec: r.ttft_sec != null ? Number(r.ttft_sec) : null,
      official_blended: r.official_blended != null ? Number(r.official_blended) : null,
    })),
  });
});

/**
 * GET /api/v1/changelog
 * Recent releases, price shifts, score updates, and newly discovered models
 */
apiRouter.get('/changelog', (req, res) => {
  const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 40));
  const eventType = req.query.event_type as string | undefined;

  const sql =
    eventType && eventType !== 'all'
      ? `SELECT * FROM changelog WHERE event_type = ? ORDER BY occurred_at DESC, id DESC LIMIT ?`
      : `SELECT * FROM changelog ORDER BY occurred_at DESC, id DESC LIMIT ?`;

  const rows = (
    eventType && eventType !== 'all'
      ? db.prepare(sql).all(eventType, limit)
      : db.prepare(sql).all(limit)
  ) as Array<Record<string, unknown>>;

  res.json({
    count: rows.length,
    data: rows.map(rowToChangelog),
  });
});

/**
 * GET /api/v1/news
 * Daily AI news, official lab announcements, and frontier rumours & community signals
 */
apiRouter.get('/news', (req, res) => {
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 60));
  const category = req.query.category as string | undefined;

  const allCountRows = db
    .prepare(`SELECT category, COUNT(*) as cnt FROM news_items GROUP BY category`)
    .all() as Array<{ category: string; cnt: number }>;

  const countsByCategory: Record<string, number> = {
    all: 0,
    official: 0,
    news: 0,
    rumour: 0,
  };
  for (const r of allCountRows) {
    countsByCategory[r.category] = r.cnt;
    countsByCategory.all += r.cnt;
  }

  const sql =
    category && category !== 'all'
      ? `SELECT * FROM news_items WHERE category = ? ORDER BY published_at DESC LIMIT ?`
      : `SELECT * FROM news_items ORDER BY published_at DESC LIMIT ?`;

  const rows = (
    category && category !== 'all'
      ? db.prepare(sql).all(category, limit)
      : db.prepare(sql).all(limit)
  ) as Array<Record<string, unknown>>;

  res.json({
    count: rows.length,
    counts_by_category: countsByCategory,
    data: rows.map(rowToNewsItem),
  });
});

/**
 * GET /api/v1/history
 * Aggregate market trend across snapshots (frontier intelligence, median price, median speed over time)
 */
apiRouter.get('/history', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT
         captured_at,
         COUNT(*) as tracked_models,
         MAX(intelligence_index) as top_intelligence,
         ROUND(AVG(CASE WHEN intelligence_index >= 40 THEN intelligence_index END), 2) as frontier_avg_intelligence,
         ROUND(AVG(CASE WHEN intelligence_index >= 40 AND price_blended > 0 THEN price_blended END), 3) as frontier_avg_price,
         ROUND(AVG(CASE WHEN speed_tps > 0 THEN speed_tps END), 1) as avg_speed_tps
       FROM snapshots
       GROUP BY captured_at
       ORDER BY captured_at ASC
       LIMIT 180`
    )
    .all();

  res.json({ data: rows });
});

/**
 * POST /api/v1/recommend
 * Interactive "Optima"-style Model Recommender given constraints & domain priority
 */
apiRouter.post('/recommend', (req, res) => {
  const {
    domain = 'general',
    max_blended_price = null,
    min_intelligence = 0,
    min_context = 0,
    min_speed = 0,
    open_weights_only = false,
    require_reasoning = false,
    require_multimodal = false,
    require_tools = false,
  } = req.body || {};

  const rows = db
    .prepare(`SELECT * FROM models WHERE intelligence_index IS NOT NULL`)
    .all() as Array<Record<string, unknown>>;
  const allBenchmarked = rows.map(rowToModel);

  const filtered = allBenchmarked.filter((m) => {
    if (open_weights_only && !m.open_weights) return false;
    if (require_reasoning && !m.reasoning) return false;
    if (require_tools && !m.tool_call) return false;
    if (require_multimodal && !m.input_modalities.some((x) => x !== 'text')) return false;
    if (min_intelligence > 0 && (m.intelligence_index ?? 0) < min_intelligence) return false;
    if (min_context > 0 && (m.context_window ?? 0) < min_context) return false;
    if (min_speed > 0 && (m.speed_tps ?? 0) < min_speed) return false;
    if (max_blended_price != null && max_blended_price > 0) {
      const effPrice = m.price_blended_min ?? m.price_blended;
      if (effPrice == null || effPrice > max_blended_price) return false;
    }
    return true;
  });

  function domainScore(m: ReturnType<typeof rowToModel>): number {
    const ci = m.capability_indices || {};
    const base = m.intelligence_index ?? 0;
    switch (domain) {
      case 'coding':
        return (m.coding_index ?? ci.engineering ?? base) * 0.65 + base * 0.35;
      case 'agentic':
        return (m.agentic_index ?? ci.strategy_and_ops ?? base) * 0.6 + base * 0.4;
      case 'finance':
        return (ci.finance_and_accounting ?? base) * 0.65 + base * 0.35;
      case 'legal':
        return (ci.legal ?? base) * 0.65 + base * 0.35;
      case 'healthcare':
        return (ci.healthcare_and_medical ?? base) * 0.65 + base * 0.35;
      case 'engineering':
        return (ci.engineering ?? base) * 0.65 + base * 0.35;
      default:
        return base;
    }
  }

  const scored = filtered.map((m) => {
    const dScore = domainScore(m);
    const effPrice = Math.max(0.05, m.price_blended_min ?? m.price_blended ?? 5);
    const valueScore = dScore / Math.log10(effPrice * 10 + 2);
    return { model: m, domain_score: Number(dScore.toFixed(1)), value_score: Number(valueScore.toFixed(2)) };
  });

  const frontierPick = [...scored].sort((a, b) => b.domain_score - a.domain_score)[0] || null;
  const bestValuePick =
    [...scored]
      .filter((s) => s.domain_score >= (frontierPick ? frontierPick.domain_score * 0.62 : 25))
      .sort((a, b) => b.value_score - a.value_score)[0] || frontierPick;
  const fastestPick =
    [...scored]
      .filter((s) => s.model.speed_tps != null && s.domain_score >= 25)
      .sort((a, b) => (b.model.speed_tps ?? 0) - (a.model.speed_tps ?? 0))[0] || null;
  const openWeightsPick =
    [...scored]
      .filter((s) => s.model.open_weights)
      .sort((a, b) => b.domain_score - a.domain_score)[0] || null;

  const ranked = [...scored]
    .sort((a, b) => b.domain_score - a.domain_score)
    .slice(0, 15);

  res.json({
    matched_count: filtered.length,
    picks: {
      frontier: frontierPick,
      best_value: bestValuePick,
      fastest: fastestPick,
      open_weights: openWeightsPick,
    },
    ranked,
  });
});

/**
 * GET /api/v1/sync/runs
 * Recent sync run audit log
 */
apiRouter.get('/sync/runs', (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 25`)
    .all() as Array<Record<string, unknown>>;
  res.json({
    syncing: isSyncRunning(),
    data: rows.map(rowToSyncRun),
  });
});

/**
 * POST /api/v1/sync
 * Trigger an immediate full live refresh
 */
apiRouter.post('/sync', async (_req, res) => {
  try {
    const run = await runSync('manual');
    res.json({ ok: true, run });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Sync failed',
    });
  }
});

/**
 * GET /api/v1/settings
 * Returns scheduler config & masked status of optional API keys (never exposes raw secrets)
 */
apiRouter.get('/settings', (_req, res) => {
  const all = getAllSettings();
  const aaKey = (all.aa_api_key || process.env.ARTIFICIAL_ANALYSIS_API_KEY || '').trim();
  const orKey = (all.openrouter_api_key || process.env.OPENROUTER_API_KEY || '').trim();

  res.json({
    auto_sync_enabled: all.auto_sync_enabled !== 'false',
    sync_interval_minutes: Number(all.sync_interval_minutes || 360),
    enrich_openrouter_endpoints: all.enrich_openrouter_endpoints !== 'false',
    has_aa_api_key: aaKey.length > 0,
    aa_api_key_masked: aaKey ? `${aaKey.slice(0, 4)}••••${aaKey.slice(-4)}` : '',
    has_openrouter_api_key: orKey.length > 0,
    openrouter_api_key_masked: orKey ? `${orKey.slice(0, 5)}••••${orKey.slice(-4)}` : '',
  });
});

/**
 * PUT /api/v1/settings
 * Update scheduler settings or optionally store/clear user API keys
 */
apiRouter.put('/settings', (req, res) => {
  const {
    auto_sync_enabled,
    sync_interval_minutes,
    enrich_openrouter_endpoints,
    aa_api_key,
    openrouter_api_key,
  } = req.body || {};

  if (typeof auto_sync_enabled === 'boolean') {
    setSetting('auto_sync_enabled', auto_sync_enabled ? 'true' : 'false');
  }
  if (sync_interval_minutes != null && Number.isFinite(Number(sync_interval_minutes))) {
    const clamped = Math.max(15, Math.min(1440, Math.round(Number(sync_interval_minutes))));
    setSetting('sync_interval_minutes', String(clamped));
  }
  if (typeof enrich_openrouter_endpoints === 'boolean') {
    setSetting('enrich_openrouter_endpoints', enrich_openrouter_endpoints ? 'true' : 'false');
  }
  if (typeof aa_api_key === 'string') {
    setSetting('aa_api_key', aa_api_key.trim());
  }
  if (typeof openrouter_api_key === 'string') {
    setSetting('openrouter_api_key', openrouter_api_key.trim());
  }

  startAutoSyncScheduler();
  res.json({ ok: true });
});
