import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CapabilityIndices,
  ChangelogEntry,
  ModelRecord,
  NewsItemRecord,
  ProviderEndpointRecord,
  ProviderRecord,
  SnapshotPoint,
  SourceStatus,
  SyncRunRecord,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.MERIDIAN_DATA_DIR || path.resolve(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'meridian.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
`);

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS models (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      lab TEXT NOT NULL,
      family TEXT,
      description TEXT,
      kind TEXT DEFAULT 'text',
      status TEXT DEFAULT 'active',
      open_weights INTEGER DEFAULT 0,
      reasoning INTEGER DEFAULT 0,
      reasoning_efforts TEXT DEFAULT '[]',
      tool_call INTEGER DEFAULT 0,
      structured_output INTEGER DEFAULT 0,
      context_window INTEGER,
      max_output INTEGER,
      knowledge_cutoff TEXT,
      input_modalities TEXT DEFAULT '["text"]',
      output_modalities TEXT DEFAULT '["text"]',
      release_date TEXT,
      last_updated TEXT,
      openrouter_id TEXT,
      huggingface_id TEXT,
      intelligence_index REAL,
      coding_index REAL,
      agentic_index REAL,
      capability_indices TEXT DEFAULT '{}',
      evals TEXT DEFAULT '{}',
      speed_tps REAL,
      ttft_sec REAL,
      task_cost_usd REAL,
      price_input REAL,
      price_output REAL,
      price_cache_read REAL,
      price_cache_write REAL,
      price_blended REAL,
      price_blended_min REAL,
      cheapest_provider TEXT,
      official_provider TEXT,
      price_spread REAL,
      host_count INTEGER DEFAULT 0,
      usage_rank INTEGER,
      usage_share REAL,
      usage_tokens REAL,
      sources TEXT DEFAULT '[]',
      first_seen_at TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_models_lab ON models(lab);
    CREATE INDEX IF NOT EXISTS idx_models_intel ON models(intelligence_index DESC);
    CREATE INDEX IF NOT EXISTS idx_models_price ON models(price_blended ASC);
    CREATE INDEX IF NOT EXISTS idx_models_speed ON models(speed_tps DESC);
    CREATE INDEX IF NOT EXISTS idx_models_release ON models(release_date DESC);

    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tier TEXT DEFAULT 'inference',
      api_url TEXT,
      doc_url TEXT,
      model_count INTEGER DEFAULT 0,
      frontier_count INTEGER DEFAULT 0,
      avg_blended_price REAL,
      median_blended_price REAL,
      avg_discount_pct REAL,
      avg_uptime_1d REAL,
      supports_caching_count INTEGER DEFAULT 0,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_endpoints (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      provider_tier TEXT DEFAULT 'inference',
      model_id TEXT NOT NULL,
      provider_model_id TEXT,
      is_official INTEGER DEFAULT 0,
      price_input REAL,
      price_output REAL,
      price_cache_read REAL,
      price_cache_write REAL,
      price_blended REAL,
      discount_vs_official_pct REAL,
      context_window INTEGER,
      max_output INTEGER,
      quantization TEXT,
      uptime_30m REAL,
      uptime_1d REAL,
      latency_ms REAL,
      throughput_tps REAL,
      supports_tools INTEGER DEFAULT 0,
      supports_structured INTEGER DEFAULT 0,
      supports_reasoning INTEGER DEFAULT 0,
      source TEXT DEFAULT 'models.dev',
      synced_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ep_model ON provider_endpoints(model_id);
    CREATE INDEX IF NOT EXISTS idx_ep_provider ON provider_endpoints(provider_id);
    CREATE INDEX IF NOT EXISTS idx_ep_price ON provider_endpoints(price_blended ASC);

    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      captured_at TEXT NOT NULL,
      model_id TEXT NOT NULL,
      intelligence_index REAL,
      price_blended REAL,
      price_blended_min REAL,
      speed_tps REAL,
      ttft_sec REAL,
      task_cost_usd REAL,
      host_count INTEGER DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_snap_model_time ON snapshots(model_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_snap_time ON snapshots(captured_at DESC);

    CREATE TABLE IF NOT EXISTS changelog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      occurred_at TEXT NOT NULL,
      event_type TEXT NOT NULL,
      model_id TEXT NOT NULL,
      model_name TEXT NOT NULL,
      lab TEXT NOT NULL,
      summary TEXT NOT NULL,
      details TEXT DEFAULT '{}'
    );

    CREATE INDEX IF NOT EXISTS idx_changelog_time ON changelog(occurred_at DESC);

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      trigger TEXT NOT NULL,
      status TEXT NOT NULL,
      models_synced INTEGER DEFAULT 0,
      providers_synced INTEGER DEFAULT 0,
      endpoints_synced INTEGER DEFAULT 0,
      changes_detected INTEGER DEFAULT 0,
      duration_ms INTEGER,
      source_statuses TEXT DEFAULT '[]',
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_items (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      discussion_url TEXT,
      source_id TEXT NOT NULL,
      source_name TEXT NOT NULL,
      category TEXT NOT NULL,
      summary TEXT,
      published_at TEXT NOT NULL,
      points INTEGER,
      comments INTEGER,
      mentioned_labs TEXT DEFAULT '[]',
      synced_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_news_pub ON news_items(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_news_cat ON news_items(category, published_at DESC);
  `);

  if (!db.prepare("SELECT 1 FROM pragma_table_info('models') WHERE name = 'aa_variants'").get()) {
    db.exec("ALTER TABLE models ADD COLUMN aa_variants TEXT NOT NULL DEFAULT '[]'");
  }

  // Seed default settings if absent
  const now = new Date().toISOString();
  const defaults: Array<[string, string]> = [
    ['sync_interval_minutes', '360'],
    ['auto_sync_enabled', 'true'],
    ['enrich_openrouter_endpoints', 'true'],
    ['aa_api_key', ''],
    ['openrouter_api_key', ''],
  ];
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [key, value] of defaults) {
    insertSetting.run(key, value, now);
  }
}

initSchema();

function safeJsonParse<T>(str: unknown, fallback: T): T {
  if (typeof str !== 'string' || !str) return fallback;
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
}

export function rowToModel(row: Record<string, unknown>): ModelRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    lab: String(row.lab),
    family: row.family ? String(row.family) : null,
    description: row.description ? String(row.description) : null,
    kind: String(row.kind || 'text'),
    status: String(row.status || 'active'),
    open_weights: Boolean(row.open_weights),
    reasoning: Boolean(row.reasoning),
    reasoning_efforts: safeJsonParse<string[]>(row.reasoning_efforts, []),
    tool_call: Boolean(row.tool_call),
    structured_output: Boolean(row.structured_output),
    context_window: row.context_window != null ? Number(row.context_window) : null,
    max_output: row.max_output != null ? Number(row.max_output) : null,
    knowledge_cutoff: row.knowledge_cutoff ? String(row.knowledge_cutoff) : null,
    input_modalities: safeJsonParse<string[]>(row.input_modalities, ['text']),
    output_modalities: safeJsonParse<string[]>(row.output_modalities, ['text']),
    release_date: row.release_date ? String(row.release_date) : null,
    last_updated: row.last_updated ? String(row.last_updated) : null,
    openrouter_id: row.openrouter_id ? String(row.openrouter_id) : null,
    huggingface_id: row.huggingface_id ? String(row.huggingface_id) : null,
    intelligence_index: row.intelligence_index != null ? Number(row.intelligence_index) : null,
    coding_index: row.coding_index != null ? Number(row.coding_index) : null,
    agentic_index: row.agentic_index != null ? Number(row.agentic_index) : null,
    capability_indices: safeJsonParse<CapabilityIndices>(row.capability_indices, {}),
    aa_variants: safeJsonParse(row.aa_variants, []),
    evals: safeJsonParse<Record<string, number>>(row.evals, {}),
    speed_tps: row.speed_tps != null ? Number(row.speed_tps) : null,
    ttft_sec: row.ttft_sec != null ? Number(row.ttft_sec) : null,
    task_cost_usd: row.task_cost_usd != null ? Number(row.task_cost_usd) : null,
    price_input: row.price_input != null ? Number(row.price_input) : null,
    price_output: row.price_output != null ? Number(row.price_output) : null,
    price_cache_read: row.price_cache_read != null ? Number(row.price_cache_read) : null,
    price_cache_write: row.price_cache_write != null ? Number(row.price_cache_write) : null,
    price_blended: row.price_blended != null ? Number(row.price_blended) : null,
    price_blended_min: row.price_blended_min != null ? Number(row.price_blended_min) : null,
    cheapest_provider: row.cheapest_provider ? String(row.cheapest_provider) : null,
    official_provider: row.official_provider ? String(row.official_provider) : null,
    price_spread: row.price_spread != null ? Number(row.price_spread) : null,
    host_count: Number(row.host_count || 0),
    usage_rank: row.usage_rank != null ? Number(row.usage_rank) : null,
    usage_share: row.usage_share != null ? Number(row.usage_share) : null,
    usage_tokens: row.usage_tokens != null ? Number(row.usage_tokens) : null,
    sources: safeJsonParse<string[]>(row.sources, []),
    first_seen_at: String(row.first_seen_at),
    synced_at: String(row.synced_at),
  };
}

export function rowToProvider(row: Record<string, unknown>): ProviderRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    tier: String(row.tier || 'inference'),
    api_url: row.api_url ? String(row.api_url) : null,
    doc_url: row.doc_url ? String(row.doc_url) : null,
    model_count: Number(row.model_count || 0),
    frontier_count: Number(row.frontier_count || 0),
    avg_blended_price: row.avg_blended_price != null ? Number(row.avg_blended_price) : null,
    median_blended_price: row.median_blended_price != null ? Number(row.median_blended_price) : null,
    avg_discount_pct: row.avg_discount_pct != null ? Number(row.avg_discount_pct) : null,
    avg_uptime_1d: row.avg_uptime_1d != null ? Number(row.avg_uptime_1d) : null,
    supports_caching_count: Number(row.supports_caching_count || 0),
    synced_at: String(row.synced_at),
  };
}

export function rowToEndpoint(row: Record<string, unknown>): ProviderEndpointRecord {
  return {
    id: String(row.id),
    provider_id: String(row.provider_id),
    provider_name: String(row.provider_name),
    provider_tier: String(row.provider_tier || 'inference'),
    model_id: String(row.model_id),
    provider_model_id: row.provider_model_id ? String(row.provider_model_id) : null,
    is_official: Boolean(row.is_official),
    price_input: row.price_input != null ? Number(row.price_input) : null,
    price_output: row.price_output != null ? Number(row.price_output) : null,
    price_cache_read: row.price_cache_read != null ? Number(row.price_cache_read) : null,
    price_cache_write: row.price_cache_write != null ? Number(row.price_cache_write) : null,
    price_blended: row.price_blended != null ? Number(row.price_blended) : null,
    discount_vs_official_pct:
      row.discount_vs_official_pct != null ? Number(row.discount_vs_official_pct) : null,
    context_window: row.context_window != null ? Number(row.context_window) : null,
    max_output: row.max_output != null ? Number(row.max_output) : null,
    quantization: row.quantization ? String(row.quantization) : null,
    uptime_30m: row.uptime_30m != null ? Number(row.uptime_30m) : null,
    uptime_1d: row.uptime_1d != null ? Number(row.uptime_1d) : null,
    latency_ms: row.latency_ms != null ? Number(row.latency_ms) : null,
    throughput_tps: row.throughput_tps != null ? Number(row.throughput_tps) : null,
    supports_tools: Boolean(row.supports_tools),
    supports_structured: Boolean(row.supports_structured),
    supports_reasoning: Boolean(row.supports_reasoning),
    source: String(row.source || 'models.dev'),
    synced_at: String(row.synced_at),
  };
}

export function rowToSyncRun(row: Record<string, unknown>): SyncRunRecord {
  return {
    id: Number(row.id),
    started_at: String(row.started_at),
    completed_at: row.completed_at ? String(row.completed_at) : null,
    trigger: String(row.trigger),
    status: String(row.status),
    models_synced: Number(row.models_synced || 0),
    providers_synced: Number(row.providers_synced || 0),
    endpoints_synced: Number(row.endpoints_synced || 0),
    changes_detected: Number(row.changes_detected || 0),
    duration_ms: row.duration_ms != null ? Number(row.duration_ms) : null,
    source_statuses: safeJsonParse<SourceStatus[]>(row.source_statuses, []),
    error_message: row.error_message ? String(row.error_message) : null,
  };
}

export function rowToChangelog(row: Record<string, unknown>): ChangelogEntry {
  return {
    id: Number(row.id),
    occurred_at: String(row.occurred_at),
    event_type: String(row.event_type) as ChangelogEntry['event_type'],
    model_id: String(row.model_id),
    model_name: String(row.model_name),
    lab: String(row.lab),
    summary: String(row.summary),
    details: safeJsonParse<Record<string, unknown>>(row.details, {}),
  };
}

export function rowToNewsItem(row: Record<string, unknown>): NewsItemRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    url: String(row.url),
    discussion_url: row.discussion_url ? String(row.discussion_url) : null,
    source_id: String(row.source_id),
    source_name: String(row.source_name),
    category: (String(row.category || 'news') as NewsItemRecord['category']),
    summary: row.summary ? String(row.summary) : null,
    published_at: String(row.published_at),
    points: row.points != null ? Number(row.points) : null,
    comments: row.comments != null ? Number(row.comments) : null,
    mentioned_labs: safeJsonParse<string[]>(row.mentioned_labs, []),
    synced_at: String(row.synced_at),
  };
}

export function getSetting(key: string): string {
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : '';
}

export function setSetting(key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, now);
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function getModelCount(): number {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM models`).get() as { cnt: number };
  return row.cnt;
}

export function getSnapshotsForModel(modelId: string, limit = 90): SnapshotPoint[] {
  const rows = db
    .prepare(
      `SELECT captured_at, model_id, intelligence_index, price_blended, price_blended_min, speed_tps, ttft_sec, task_cost_usd, host_count
       FROM snapshots WHERE model_id = ? ORDER BY captured_at ASC LIMIT ?`
    )
    .all(modelId, limit) as unknown as SnapshotPoint[];
  return rows;
}

export function getDataDir(): string {
  return DATA_DIR;
}
