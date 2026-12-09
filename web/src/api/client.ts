import type {
  ChangelogEntry,
  HealthResponse,
  ModelRecord,
  ProviderEndpointRecord,
  ProviderRecord,
  SettingsResponse,
  SnapshotPoint,
  SyncRunRecord,
} from '../types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(body || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/v1/health'),

  getModels: (params?: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') {
          sp.set(k, String(v));
        }
      }
    }
    const qs = sp.toString();
    return request<{
      count: number;
      labs: Array<{ lab: string; count: number; max_intel: number | null }>;
      data: ModelRecord[];
    }>(`/api/v1/models${qs ? `?${qs}` : ''}`);
  },

  getModelDetail: (slugOrId: string) =>
    request<{
      data: ModelRecord;
      endpoints: ProviderEndpointRecord[];
      history: SnapshotPoint[];
    }>(`/api/v1/models/${encodeURIComponent(slugOrId)}`),

  getProviders: (params?: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') {
          sp.set(k, String(v));
        }
      }
    }
    const qs = sp.toString();
    return request<{ count: number; data: ProviderRecord[] }>(
      `/api/v1/providers${qs ? `?${qs}` : ''}`
    );
  },

  getProviderEndpoints: (providerId: string) =>
    request<{
      provider: ProviderRecord;
      count: number;
      endpoints: ProviderEndpointRecord[];
    }>(`/api/v1/providers/${encodeURIComponent(providerId)}/endpoints`),

  getModelEndpoints: (modelId: string) =>
    request<{ count: number; data: ProviderEndpointRecord[] }>(
      `/api/v1/endpoints?model_id=${encodeURIComponent(modelId)}&limit=300`
    ),

  getChangelog: (limit = 40, eventType?: string) => {
    const sp = new URLSearchParams({ limit: String(limit) });
    if (eventType && eventType !== 'all') sp.set('event_type', eventType);
    return request<{ count: number; data: ChangelogEntry[] }>(`/api/v1/changelog?${sp}`);
  },

  getHistory: () =>
    request<{
      data: Array<{
        captured_at: string;
        tracked_models: number;
        top_intelligence: number | null;
        frontier_avg_intelligence: number | null;
        frontier_avg_price: number | null;
        avg_speed_tps: number | null;
      }>;
    }>('/api/v1/history'),

  recommend: (payload: {
    domain: string;
    max_blended_price?: number | null;
    min_intelligence?: number;
    min_context?: number;
    min_speed?: number;
    open_weights_only?: boolean;
    require_reasoning?: boolean;
    require_multimodal?: boolean;
    require_tools?: boolean;
  }) =>
    request<{
      matched_count: number;
      picks: {
        frontier: { model: ModelRecord; domain_score: number; value_score: number } | null;
        best_value: { model: ModelRecord; domain_score: number; value_score: number } | null;
        fastest: { model: ModelRecord; domain_score: number; value_score: number } | null;
        open_weights: { model: ModelRecord; domain_score: number; value_score: number } | null;
      };
      ranked: Array<{ model: ModelRecord; domain_score: number; value_score: number }>;
    }>('/api/v1/recommend', { method: 'POST', body: JSON.stringify(payload) }),

  getSyncRuns: () => request<{ syncing: boolean; data: SyncRunRecord[] }>('/api/v1/sync/runs'),

  triggerSync: () => request<{ ok: boolean; run: SyncRunRecord }>('/api/v1/sync', { method: 'POST' }),

  getSettings: () => request<SettingsResponse>('/api/v1/settings'),

  updateSettings: (payload: {
    auto_sync_enabled?: boolean;
    sync_interval_minutes?: number;
    enrich_openrouter_endpoints?: boolean;
    aa_api_key?: string;
    openrouter_api_key?: string;
  }) => request<{ ok: boolean }>('/api/v1/settings', { method: 'PUT', body: JSON.stringify(payload) }),
};
