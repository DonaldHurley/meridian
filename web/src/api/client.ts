import type {
  ChangelogEntry,
  HealthResponse,
  ModelRecord,
  NewsResponse,
  ProviderEndpointRecord,
  ProviderRecord,
  SettingsResponse,
  SnapshotPoint,
  SyncRunRecord,
} from '../types';
import { runBrowserLiveSync, type BrowserLiveSyncResult } from './liveSync';

interface StaticEndpointsBundle {
  by_model: Record<string, ProviderEndpointRecord[]>;
}

let staticMode: boolean | null = null;
let staticModePromise: Promise<boolean> | null = null;
const staticCache = new Map<string, Promise<unknown>>();
let cacheBustNonce = 0;

let liveOverlay: {
  health: HealthResponse;
  modelsRes: {
    count: number;
    labs: Array<{ lab: string; count: number; max_intel: number | null }>;
    data: ModelRecord[];
  };
  news: NewsResponse;
  runs: SyncRunRecord[];
} | null = null;

function fetchStaticJson<T>(filename: string, forceFresh = false): Promise<T> {
  if (forceFresh || !staticCache.has(filename)) {
    const qs = cacheBustNonce > 0 ? `?t=${cacheBustNonce}` : '';
    staticCache.set(
      filename,
      fetch(`./data/${filename}${qs}`, {
        cache: forceFresh || cacheBustNonce > 0 ? 'no-store' : 'no-cache',
      }).then((r) => {
        if (!r.ok) throw new Error(`Static data missing: ${filename}`);
        return r.json();
      })
    );
  }
  return staticCache.get(filename) as Promise<T>;
}

async function detectStaticMode(): Promise<boolean> {
  if (staticMode !== null) return staticMode;
  if (!staticModePromise) {
    staticModePromise = (async () => {
      try {
        const res = await fetch('/api/v1/health', { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          staticMode = false;
          return false;
        }
      } catch {
        // No backend API server present — use static GitHub Pages snapshot bundle
      }
      staticMode = true;
      return true;
    })();
  }
  return staticModePromise;
}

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

function computeClientRecommendation(
  models: ModelRecord[],
  payload: {
    domain: string;
    max_blended_price?: number | null;
    min_intelligence?: number;
    min_context?: number;
    min_speed?: number;
    open_weights_only?: boolean;
    require_reasoning?: boolean;
    require_multimodal?: boolean;
    require_tools?: boolean;
  }
) {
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
  } = payload;

  const filtered = models.filter((m) => {
    if (m.intelligence_index == null) return false;
    if (open_weights_only && !m.open_weights) return false;
    if (require_reasoning && !m.reasoning) return false;
    if (require_tools && !m.tool_call) return false;
    if (require_multimodal && !m.input_modalities.some((x) => x !== 'text')) return false;
    if (min_intelligence > 0 && m.intelligence_index < min_intelligence) return false;
    if (min_context > 0 && (m.context_window ?? 0) < min_context) return false;
    if (min_speed > 0 && (m.speed_tps ?? 0) < min_speed) return false;
    if (max_blended_price != null && max_blended_price > 0) {
      const eff = m.price_blended_min ?? m.price_blended;
      if (eff == null || eff > max_blended_price) return false;
    }
    return true;
  });

  const domainScore = (m: ModelRecord) => {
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
  };

  const scored = filtered.map((m) => {
    const dScore = domainScore(m);
    const effPrice = Math.max(0.05, m.price_blended_min ?? m.price_blended ?? 5);
    const valueScore = dScore / Math.log10(effPrice * 10 + 2);
    return {
      model: m,
      domain_score: Number(dScore.toFixed(1)),
      value_score: Number(valueScore.toFixed(2)),
    };
  });

  const frontier = [...scored].sort((a, b) => b.domain_score - a.domain_score)[0] || null;
  const best_value =
    [...scored]
      .filter((s) => s.domain_score >= (frontier ? frontier.domain_score * 0.62 : 25))
      .sort((a, b) => b.value_score - a.value_score)[0] || frontier;
  const fastest =
    [...scored]
      .filter((s) => s.model.speed_tps != null && s.domain_score >= 25)
      .sort((a, b) => (b.model.speed_tps ?? 0) - (a.model.speed_tps ?? 0))[0] || null;
  const open_weights =
    [...scored]
      .filter((s) => s.model.open_weights)
      .sort((a, b) => b.domain_score - a.domain_score)[0] || null;

  return {
    matched_count: filtered.length,
    picks: { frontier, best_value, fastest, open_weights },
    ranked: [...scored].sort((a, b) => b.domain_score - a.domain_score).slice(0, 15),
  };
}

export const api = {
  isStatic: () => staticMode === true,

  getHealth: async (): Promise<HealthResponse> => {
    if (await detectStaticMode()) {
      if (liveOverlay) return liveOverlay.health;
      return fetchStaticJson<HealthResponse>('health.json');
    }
    return request<HealthResponse>('/api/v1/health');
  },

  getModels: async (params?: Record<string, string | number | boolean | undefined>) => {
    if (await detectStaticMode()) {
      if (liveOverlay) return liveOverlay.modelsRes;
      return fetchStaticJson<{
        count: number;
        labs: Array<{ lab: string; count: number; max_intel: number | null }>;
        data: ModelRecord[];
      }>('models.json');
    }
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

  getModelDetail: async (slugOrId: string) => {
    if (await detectStaticMode()) {
      const [modelsRes, epBundle] = await Promise.all([
        liveOverlay
          ? Promise.resolve(liveOverlay.modelsRes)
          : fetchStaticJson<{ data: ModelRecord[] }>('models.json'),
        fetchStaticJson<StaticEndpointsBundle>('endpoints.json'),
      ]);
      const model = modelsRes.data.find((m) => m.slug === slugOrId || m.id === slugOrId);
      if (!model) throw new Error('Model not found');
      const endpoints = epBundle.by_model[model.id] || [];
      return { data: model, endpoints, history: [] as SnapshotPoint[] };
    }
    return request<{
      data: ModelRecord;
      endpoints: ProviderEndpointRecord[];
      history: SnapshotPoint[];
    }>(`/api/v1/models/${encodeURIComponent(slugOrId)}`);
  },

  getProviders: async (params?: Record<string, string | number | undefined>) => {
    if (await detectStaticMode()) {
      return fetchStaticJson<{ count: number; data: ProviderRecord[] }>('providers.json');
    }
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

  getProviderEndpoints: async (providerId: string) => {
    if (await detectStaticMode()) {
      const [provsRes, modelsRes, epBundle] = await Promise.all([
        fetchStaticJson<{ data: ProviderRecord[] }>('providers.json'),
        liveOverlay
          ? Promise.resolve(liveOverlay.modelsRes)
          : fetchStaticJson<{ data: ModelRecord[] }>('models.json'),
        fetchStaticJson<StaticEndpointsBundle>('endpoints.json'),
      ]);
      const provider = provsRes.data.find((p) => p.id === providerId);
      if (!provider) throw new Error('Provider not found');
      const modelMap = new Map(modelsRes.data.map((m) => [m.id, m]));
      const list: ProviderEndpointRecord[] = [];
      for (const eps of Object.values(epBundle.by_model)) {
        for (const ep of eps) {
          if (ep.provider_id === providerId) {
            const m = modelMap.get(ep.model_id);
            list.push({
              ...ep,
              model_name: m?.name || ep.model_id,
              model_lab: m?.lab,
              model_slug: m?.slug,
              intelligence_index: m?.intelligence_index ?? null,
              speed_tps: m?.speed_tps ?? null,
              ttft_sec: m?.ttft_sec ?? null,
              open_weights: m?.open_weights,
            });
          }
        }
      }
      list.sort((a, b) => (b.intelligence_index ?? -1) - (a.intelligence_index ?? -1));
      return { provider, count: list.length, endpoints: list };
    }
    return request<{
      provider: ProviderRecord;
      count: number;
      endpoints: ProviderEndpointRecord[];
    }>(`/api/v1/providers/${encodeURIComponent(providerId)}/endpoints`);
  },

  getModelEndpoints: async (modelId: string) => {
    if (await detectStaticMode()) {
      const epBundle = await fetchStaticJson<StaticEndpointsBundle>('endpoints.json');
      const list = epBundle.by_model[modelId] || [];
      return { count: list.length, data: list };
    }
    return request<{ count: number; data: ProviderEndpointRecord[] }>(
      `/api/v1/endpoints?model_id=${encodeURIComponent(modelId)}&limit=300`
    );
  },

  getChangelog: async (limit = 40, eventType?: string) => {
    if (await detectStaticMode()) {
      const all = await fetchStaticJson<{ count: number; data: ChangelogEntry[] }>('changelog.json');
      const data =
        eventType && eventType !== 'all'
          ? all.data.filter((c) => c.event_type === eventType).slice(0, limit)
          : all.data.slice(0, limit);
      return { count: data.length, data };
    }
    const sp = new URLSearchParams({ limit: String(limit) });
    if (eventType && eventType !== 'all') sp.set('event_type', eventType);
    return request<{ count: number; data: ChangelogEntry[] }>(`/api/v1/changelog?${sp}`);
  },

  getNews: async (category?: string, limit = 65): Promise<NewsResponse> => {
    if (await detectStaticMode()) {
      const all = liveOverlay ? liveOverlay.news : await fetchStaticJson<NewsResponse>('news.json');
      const data =
        category && category !== 'all'
          ? all.data.filter((n) => n.category === category).slice(0, limit)
          : all.data.slice(0, limit);
      return {
        count: data.length,
        counts_by_category: all.counts_by_category,
        data,
      };
    }
    const sp = new URLSearchParams({ limit: String(limit) });
    if (category && category !== 'all') sp.set('category', category);
    return request<NewsResponse>(`/api/v1/news?${sp}`);
  },

  getHistory: async () => {
    if (await detectStaticMode()) {
      return fetchStaticJson<{
        data: Array<{
          captured_at: string;
          tracked_models: number;
          top_intelligence: number | null;
          frontier_avg_intelligence: number | null;
          frontier_avg_price: number | null;
          avg_speed_tps: number | null;
        }>;
      }>('history.json');
    }
    return request<{
      data: Array<{
        captured_at: string;
        tracked_models: number;
        top_intelligence: number | null;
        frontier_avg_intelligence: number | null;
        frontier_avg_price: number | null;
        avg_speed_tps: number | null;
      }>;
    }>('/api/v1/history');
  },

  recommend: async (payload: {
    domain: string;
    max_blended_price?: number | null;
    min_intelligence?: number;
    min_context?: number;
    min_speed?: number;
    open_weights_only?: boolean;
    require_reasoning?: boolean;
    require_multimodal?: boolean;
    require_tools?: boolean;
  }) => {
    if (await detectStaticMode()) {
      const modelsRes = liveOverlay
        ? liveOverlay.modelsRes
        : await fetchStaticJson<{ data: ModelRecord[] }>('models.json');
      return computeClientRecommendation(modelsRes.data, payload);
    }
    return request<{
      matched_count: number;
      picks: {
        frontier: { model: ModelRecord; domain_score: number; value_score: number } | null;
        best_value: { model: ModelRecord; domain_score: number; value_score: number } | null;
        fastest: { model: ModelRecord; domain_score: number; value_score: number } | null;
        open_weights: { model: ModelRecord; domain_score: number; value_score: number } | null;
      };
      ranked: Array<{ model: ModelRecord; domain_score: number; value_score: number }>;
    }>('/api/v1/recommend', { method: 'POST', body: JSON.stringify(payload) });
  },

  getSyncRuns: async () => {
    if (await detectStaticMode()) {
      if (liveOverlay) return { syncing: false, data: liveOverlay.runs };
      return fetchStaticJson<{ syncing: boolean; data: SyncRunRecord[] }>('sync-runs.json');
    }
    return request<{ syncing: boolean; data: SyncRunRecord[] }>('/api/v1/sync/runs');
  },

  triggerSync: async (): Promise<{
    ok: boolean;
    run: SyncRunRecord;
    summary?: string;
  }> => {
    if (await detectStaticMode()) {
      // 1. Cache-bust the static baseline bundle in case a new GitHub Actions build deployed
      cacheBustNonce = Date.now();
      staticCache.clear();
      const [baseHealth, baseModels, baseNews, baseRuns] = await Promise.all([
        fetchStaticJson<HealthResponse>('health.json', true),
        fetchStaticJson<{
          count: number;
          labs: Array<{ lab: string; count: number; max_intel: number | null }>;
          data: ModelRecord[];
        }>('models.json', true),
        fetchStaticJson<NewsResponse>('news.json', true).catch(() => ({
          count: 0,
          counts_by_category: { all: 0, official: 0, news: 0, rumour: 0 },
          data: [],
        })),
        fetchStaticJson<{ data: SyncRunRecord[] }>('sync-runs.json', true).catch(() => ({
          data: [] as SyncRunRecord[],
        })),
      ]);

      // 2. Run real-time browser live sync directly against CORS-enabled upstream APIs
      const live: BrowserLiveSyncResult = await runBrowserLiveSync({
        health: baseHealth,
        models: baseModels.data,
        news: baseNews,
      });

      const prevRuns = liveOverlay?.runs || baseRuns.data || [];
      liveOverlay = {
        health: live.health,
        modelsRes: {
          count: live.models.length,
          labs: live.labs,
          data: live.models,
        },
        news: live.news,
        runs: [live.run, ...prevRuns].slice(0, 25),
      };

      const sec = ((live.run.duration_ms || 0) / 1000).toFixed(1);
      const deltaParts: string[] = [];
      if (live.newModelsAdded > 0) deltaParts.push(`+${live.newModelsAdded} new models`);
      if (live.modelsUpdated > 0) deltaParts.push(`${live.modelsUpdated} updated`);
      if (live.newStoriesAdded > 0) deltaParts.push(`+${live.newStoriesAdded} fresh stories`);

      const summary =
        live.liveSourcesOk > 0
          ? `Synced live in ${sec}s · ${live.models.length.toLocaleString()} models · ${live.news.count} briefing stories${deltaParts.length ? ` (${deltaParts.join(', ')})` : ''}`
          : `Reloaded latest snapshot (${live.models.length.toLocaleString()} models · ${live.news.count} stories)`;

      return { ok: true, run: live.run, summary };
    }

    const res = await request<{ ok: boolean; run: SyncRunRecord }>('/api/v1/sync', {
      method: 'POST',
    });
    const sec = ((res.run.duration_ms || 0) / 1000).toFixed(1);
    return {
      ...res,
      summary: `Synced live in ${sec}s · ${res.run.models_synced.toLocaleString()} models · ${res.run.endpoints_synced.toLocaleString()} quotes`,
    };
  },

  getSettings: async (): Promise<SettingsResponse> => {
    if (await detectStaticMode()) {
      return {
        auto_sync_enabled: true,
        sync_interval_minutes: 120,
        enrich_openrouter_endpoints: true,
        has_aa_api_key: false,
        aa_api_key_masked: '',
        has_openrouter_api_key: false,
        openrouter_api_key_masked: '',
      };
    }
    return request<SettingsResponse>('/api/v1/settings');
  },

  updateSettings: async (payload: {
    auto_sync_enabled?: boolean;
    sync_interval_minutes?: number;
    enrich_openrouter_endpoints?: boolean;
    aa_api_key?: string;
    openrouter_api_key?: string;
  }) => {
    if (await detectStaticMode()) {
      return { ok: true };
    }
    return request<{ ok: boolean }>('/api/v1/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
