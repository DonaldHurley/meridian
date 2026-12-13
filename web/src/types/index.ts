export interface CapabilityIndices {
  economics?: number | null;
  engineering?: number | null;
  finance_and_accounting?: number | null;
  healthcare_and_medical?: number | null;
  legal?: number | null;
  strategy_and_ops?: number | null;
}

export interface AaVariant {
  id: string;
  release_slug: string;
  name: string;
  effort: string;
  intelligence_index: number | null;
  coding_index: number | null;
  agentic_index: number | null;
  capability_indices: CapabilityIndices;
  evals: Record<string, number>;
  speed_tps: number | null;
  ttft_sec: number | null;
  task_cost_usd: number | null;
  task_time_sec: number | null;
}

export interface ModelRecord {
  aa_selected?: string;
  aa_variants?: AaVariant[];
  effort?: string;
  id: string;
  slug: string;
  name: string;
  lab: string;
  family: string | null;
  description: string | null;
  kind: string;
  status: string;
  open_weights: boolean;
  reasoning: boolean;
  reasoning_efforts: string[];
  tool_call: boolean;
  structured_output: boolean;
  context_window: number | null;
  max_output: number | null;
  knowledge_cutoff: string | null;
  input_modalities: string[];
  output_modalities: string[];
  release_date: string | null;
  last_updated: string | null;
  openrouter_id: string | null;
  huggingface_id: string | null;
  intelligence_index: number | null;
  coding_index: number | null;
  agentic_index: number | null;
  capability_indices: CapabilityIndices;
  evals: Record<string, number>;
  speed_tps: number | null;
  ttft_sec: number | null;
  task_cost_usd: number | null;
  price_input: number | null;
  price_output: number | null;
  price_cache_read: number | null;
  price_cache_write: number | null;
  price_blended: number | null;
  price_blended_min: number | null;
  cheapest_provider: string | null;
  official_provider: string | null;
  price_spread: number | null;
  host_count: number;
  usage_rank: number | null;
  usage_share: number | null;
  usage_tokens: number | null;
  sources: string[];
  first_seen_at: string;
  synced_at: string;
}

export interface ProviderRecord {
  id: string;
  name: string;
  tier: string;
  api_url: string | null;
  doc_url: string | null;
  model_count: number;
  frontier_count: number;
  avg_blended_price: number | null;
  median_blended_price: number | null;
  avg_discount_pct: number | null;
  avg_uptime_1d: number | null;
  supports_caching_count: number;
  synced_at: string;
}

export interface ProviderEndpointRecord {
  id: string;
  provider_id: string;
  provider_name: string;
  provider_tier: string;
  model_id: string;
  provider_model_id: string | null;
  is_official: boolean;
  price_input: number | null;
  price_output: number | null;
  price_cache_read: number | null;
  price_cache_write: number | null;
  price_blended: number | null;
  discount_vs_official_pct: number | null;
  context_window: number | null;
  max_output: number | null;
  quantization: string | null;
  uptime_30m: number | null;
  uptime_1d: number | null;
  latency_ms: number | null;
  throughput_tps: number | null;
  supports_tools: boolean;
  supports_structured: boolean;
  supports_reasoning: boolean;
  source: string;
  synced_at: string;
  model_name?: string;
  model_lab?: string;
  model_slug?: string;
  intelligence_index?: number | null;
  speed_tps?: number | null;
  ttft_sec?: number | null;
  open_weights?: boolean;
}

export interface SourceStatus {
  id: string;
  name: string;
  url: string;
  status: 'ok' | 'skipped' | 'error';
  records: number;
  duration_ms: number;
  note?: string;
  error?: string;
}

export interface SyncRunRecord {
  id: number;
  started_at: string;
  completed_at: string | null;
  trigger: string;
  status: string;
  models_synced: number;
  providers_synced: number;
  endpoints_synced: number;
  changes_detected: number;
  duration_ms: number | null;
  source_statuses: SourceStatus[];
  error_message: string | null;
}

export interface ChangelogEntry {
  id: number;
  occurred_at: string;
  event_type: 'new_model' | 'price_drop' | 'price_increase' | 'score_update' | 'speed_update' | 'release';
  model_id: string;
  model_name: string;
  lab: string;
  summary: string;
  details: Record<string, unknown>;
}

export interface NewsItemRecord {
  id: string;
  title: string;
  url: string;
  discussion_url: string | null;
  source_id: string;
  source_name: string;
  category: 'official' | 'news' | 'rumour';
  summary: string | null;
  published_at: string;
  points: number | null;
  comments: number | null;
  mentioned_labs: string[];
  synced_at: string;
}

export interface NewsResponse {
  count: number;
  counts_by_category: {
    all: number;
    official: number;
    news: number;
    rumour: number;
  };
  data: NewsItemRecord[];
}

export interface SnapshotPoint {
  captured_at: string;
  model_id: string;
  intelligence_index: number | null;
  price_blended: number | null;
  price_blended_min: number | null;
  speed_tps: number | null;
  ttft_sec: number | null;
  task_cost_usd: number | null;
  host_count: number;
}

export interface HealthResponse {
  status: string;
  syncing: boolean;
  counts: {
    total_models: number;
    benchmarked_models: number;
    open_weights_models: number;
    total_providers: number;
    total_endpoints: number;
    snapshot_count: number;
    news_count?: number;
  };
  last_sync: SyncRunRecord | null;
  scheduler: {
    enabled: boolean;
    interval_minutes: number;
  };
}

export interface SettingsResponse {
  auto_sync_enabled: boolean;
  sync_interval_minutes: number;
  enrich_openrouter_endpoints: boolean;
  has_aa_api_key: boolean;
  aa_api_key_masked: string;
  has_openrouter_api_key: boolean;
  openrouter_api_key_masked: string;
}

export type PageId = 'overview' | 'models' | 'providers' | 'tools' | 'compare' | 'pipeline';
