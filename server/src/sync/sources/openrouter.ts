import { fetchJsonWithTimeout } from '../normalize.js';

export interface OpenRouterModel {
  id: string;
  canonical_slug?: string;
  hugging_face_id?: string | null;
  is_open_weight?: boolean;
  name: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
    tokenizer?: string;
  };
  pricing?: {
    prompt?: string;
    completion?: string;
    input_cache_read?: string;
    input_cache_write?: string;
  };
  top_provider?: {
    context_length?: number;
    max_completion_tokens?: number;
    is_moderated?: boolean;
  };
  supported_parameters?: string[];
}

export interface OpenRouterEndpoint {
  name: string;
  model_id: string;
  model_name: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
    input_cache_read?: string;
    input_cache_write?: string;
  };
  provider_name: string;
  tag?: string;
  quantization?: string;
  max_completion_tokens?: number;
  supported_parameters?: string[];
  uptime_last_30m?: number | null;
  uptime_last_1d?: number | null;
  latency_last_30m?: number | null;
  throughput_last_30m?: number | null;
}

export async function fetchOpenRouterModels(apiKey?: string): Promise<OpenRouterModel[]> {
  const headers: Record<string, string> = {};
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
  const resp = await fetchJsonWithTimeout<{ data: OpenRouterModel[] }>(
    'https://openrouter.ai/api/v1/models',
    { headers },
    20000
  );
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function fetchOpenRouterEndpointsBatch(
  openRouterIds: string[],
  apiKey?: string,
  concurrency = 6
): Promise<Map<string, OpenRouterEndpoint[]>> {
  const results = new Map<string, OpenRouterEndpoint[]>();
  const headers: Record<string, string> = {};
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  let idx = 0;
  async function worker() {
    while (idx < openRouterIds.length) {
      const current = openRouterIds[idx++];
      try {
        const resp = await fetchJsonWithTimeout<{ data?: { endpoints?: OpenRouterEndpoint[] } }>(
          `https://openrouter.ai/api/v1/models/${current}/endpoints`,
          { headers },
          6000
        );
        if (resp?.data?.endpoints && resp.data.endpoints.length > 0) {
          results.set(current, resp.data.endpoints);
        }
      } catch {
        // Ignore individual endpoint lookup errors so sync stays fast & resilient
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, openRouterIds.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
