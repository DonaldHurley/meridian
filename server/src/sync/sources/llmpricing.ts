import { fetchJsonWithTimeout } from '../normalize.js';

export interface LlmPricingModel {
  id: string;
  name: string;
  lab: string;
  kind: string;
  status?: string;
  openWeights?: boolean;
  context?: number | null;
  outputLimit?: number | null;
  capabilities?: {
    reasoning?: boolean;
    toolCall?: boolean;
    structured?: boolean;
    attachment?: boolean;
  };
  inputModalities?: string[];
  outputModalities?: string[];
  official?: {
    provider: string;
    modelId?: string;
    input?: number | null;
    output?: number | null;
    cacheRead?: number | null;
    cacheWrite?: number | null;
  } | null;
  reference?: {
    provider: string;
    input?: number | null;
    output?: number | null;
    cacheRead?: number | null;
    cacheWrite?: number | null;
    official?: boolean;
  } | null;
  cheapest?: {
    provider: string;
    input?: number | null;
    output?: number | null;
    cacheRead?: number | null;
  } | null;
  blendedOfficial?: number | null;
  blendedRef?: number | null;
  blendedMin?: number | null;
  blendedTrusted?: number | null;
  spread?: number | null;
  hostCount?: number;
  pricedHostCount?: number;
  aa?: {
    idx?: number | null;
    coding?: number | null;
    agentic?: number | null;
    indices?: {
      economics?: number | null;
      engineering?: number | null;
      finance_and_accounting?: number | null;
      healthcare_and_medical?: number | null;
      legal?: number | null;
      strategy_and_ops?: number | null;
    };
    speed?: number | null;
    ttft?: number | null;
    taskCost?: number | null;
    evals?: Record<string, number> | null;
  } | null;
  usage?: {
    rank?: number | null;
    tokens?: number | null;
    share?: number | null;
  } | null;
  releaseDate?: string | null;
  lastUpdated?: string | null;
  url?: string;
}

export interface LlmPricingProvider {
  id: string;
  name: string;
  tier?: string;
  models?: number;
  api?: string;
  doc?: string;
}

export interface LlmPricingResult {
  meta: {
    syncedAt?: string;
    aaVersion?: string;
    aaEvals?: Record<string, { name: string; unit: string }>;
  };
  models: LlmPricingModel[];
  providers: LlmPricingProvider[];
}

export async function fetchLlmPricingSource(): Promise<LlmPricingResult> {
  const [modelsResp, providersResp] = await Promise.all([
    fetchJsonWithTimeout<{ meta?: LlmPricingResult['meta']; models: LlmPricingModel[] }>(
      'https://llmpricing.dev/api/models.json',
      {},
      20000
    ),
    fetchJsonWithTimeout<{ providers: LlmPricingProvider[] }>(
      'https://llmpricing.dev/api/providers.json',
      {},
      15000
    ),
  ]);

  return {
    meta: modelsResp.meta || {},
    models: Array.isArray(modelsResp.models) ? modelsResp.models : [],
    providers: Array.isArray(providersResp.providers) ? providersResp.providers : [],
  };
}
