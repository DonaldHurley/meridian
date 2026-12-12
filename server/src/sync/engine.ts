import { fetchLeaderboard, leaderboardUrl } from './sources/leaderboard.js';
import { attachBenchmarks, applyVariants } from './variants.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  db,
  getDataDir,
  getSetting,
  rowToModel,
  rowToSyncRun,
} from '../db.js';
import type {
  CapabilityIndices,
  ModelRecord,
  ProviderEndpointRecord,
  ProviderRecord,
  SourceStatus,
  SyncRunRecord,
} from '../types.js';
import {
  buildSlug,
  classifyProviderTier,
  computeBlendedPrice,
  deriveAgenticIndex,
  deriveCodingIndex,
  normalizeKey,
  normalizeLab,
  normalizeProviderId,
} from './normalize.js';
import { fetchArtificialAnalysisDirect } from './sources/artificialanalysis.js';
import { fetchLiteLlmSource } from './sources/litellm.js';
import { fetchLlmPricingSource } from './sources/llmpricing.js';
import { fetchModelsDevSource } from './sources/modelsdev.js';
import { fetchDailyAiNews } from './sources/news.js';
import {
  fetchOpenRouterEndpointsBatch,
  fetchOpenRouterModels,
} from './sources/openrouter.js';

let activeSyncPromise: Promise<SyncRunRecord> | null = null;
let schedulerTimer: NodeJS.Timeout | null = null;

export function isSyncRunning(): boolean {
  return activeSyncPromise !== null;
}

interface MutableModel {
  aa_variants?: ModelRecord['aa_variants'];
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
  sources: Set<string>;
}

function parsePerMillionFromPerToken(val?: string | number | null): number | null {
  if (val == null || val === '') return null;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Number((num * 1_000_000).toFixed(4));
}

function sanitizeNumber(val: unknown): number | null {
  if (val == null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const m = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Number(m.toFixed(4));
}

export async function runSync(
  trigger: 'startup' | 'scheduled' | 'manual' | 'cli' = 'manual'
): Promise<SyncRunRecord> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = executeSync(trigger).finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

async function executeSync(
  trigger: 'startup' | 'scheduled' | 'manual' | 'cli'
): Promise<SyncRunRecord> {
  const startedAt = new Date().toISOString();
  const startMs = Date.now();

  const insertRun = db.prepare(
    `INSERT INTO sync_runs (started_at, trigger, status) VALUES (?, ?, 'running')`
  );
  const runInfo = insertRun.run(startedAt, trigger);
  const runId = Number(runInfo.lastInsertRowid);

  const sourceStatuses: SourceStatus[] = [];

  try {
    const aaApiKey = (getSetting('aa_api_key') || process.env.ARTIFICIAL_ANALYSIS_API_KEY || '').trim();
    const openRouterKey = (getSetting('openrouter_api_key') || process.env.OPENROUTER_API_KEY || '').trim();
    const enrichEndpoints = getSetting('enrich_openrouter_endpoints') !== 'false';

    // 1. Fetch primary sources in parallel with resilient error isolation
    const [llmPricingRes, modelsDevRes, openRouterRes, liteLlmRes, aaDirectRes, newsRes, board] =
      await Promise.all([
        (async () => {
          const t0 = Date.now();
          try {
            const data = await fetchLlmPricingSource();
            sourceStatuses.push({
              id: 'llmpricing',
              name: 'LLM Pricing & AA Index Feed',
              url: 'https://llmpricing.dev/api/models.json',
              status: 'ok',
              records: data.models.length,
              duration_ms: Date.now() - t0,
              note: data.meta.syncedAt
                ? `Upstream synced ${data.meta.syncedAt.slice(0, 16).replace('T', ' ')} UTC (AA v${data.meta.aaVersion || '5'})`
                : 'Synced',
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'llmpricing',
              name: 'LLM Pricing & AA Index Feed',
              url: 'https://llmpricing.dev/api/models.json',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          try {
            const data = await fetchModelsDevSource();
            const providerCount = Object.keys(data).length;
            sourceStatuses.push({
              id: 'modelsdev',
              name: 'Models.dev Open Catalog',
              url: 'https://models.dev/api.json',
              status: 'ok',
              records: providerCount,
              duration_ms: Date.now() - t0,
              note: `${providerCount} API providers cataloged`,
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'modelsdev',
              name: 'Models.dev Open Catalog',
              url: 'https://models.dev/api.json',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          try {
            const data = await fetchOpenRouterModels(openRouterKey || undefined);
            sourceStatuses.push({
              id: 'openrouter',
              name: 'OpenRouter Live Catalog',
              url: 'https://openrouter.ai/api/v1/models',
              status: 'ok',
              records: data.length,
              duration_ms: Date.now() - t0,
              note: `${data.length} live routed models`,
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'openrouter',
              name: 'OpenRouter Live Catalog',
              url: 'https://openrouter.ai/api/v1/models',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          try {
            const data = await fetchLiteLlmSource();
            const count = Object.keys(data).length;
            sourceStatuses.push({
              id: 'litellm',
              name: 'LiteLLM Pricing Registry',
              url: 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
              status: 'ok',
              records: count,
              duration_ms: Date.now() - t0,
              note: `${count} pricing entries`,
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'litellm',
              name: 'LiteLLM Pricing Registry',
              url: 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          if (!aaApiKey) {
            sourceStatuses.push({
              id: 'artificialanalysis',
              name: 'Artificial Analysis Direct API v2',
              url: 'https://artificialanalysis.ai/api/v2/language/models/free',
              status: 'skipped',
              records: 0,
              duration_ms: 0,
              note: 'Optional — add your free x-api-key in Settings to overlay direct AA v2 data',
            });
            return null;
          }
          try {
            const data = await fetchArtificialAnalysisDirect(aaApiKey);
            sourceStatuses.push({
              id: 'artificialanalysis',
              name: 'Artificial Analysis Direct API v2',
              url: 'https://artificialanalysis.ai/api/v2/language/models/free',
              status: 'ok',
              records: data.length,
              duration_ms: Date.now() - t0,
              note: `${data.length} direct AA language models`,
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'artificialanalysis',
              name: 'Artificial Analysis Direct API v2',
              url: 'https://artificialanalysis.ai/api/v2/language/models/free',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          try {
            const data = await fetchDailyAiNews(startedAt);
            sourceStatuses.push({
              id: 'ai_news',
              name: 'Daily AI News & Frontier Signals',
              url: 'https://openai.com/news/rss.xml',
              status: data.items.length > 0 ? 'ok' : 'error',
              records: data.items.length,
              duration_ms: Date.now() - t0,
              note: `${data.items.length} stories across ${data.sourcesOk} credible feeds`,
            });
            return data;
          } catch (err) {
            sourceStatuses.push({
              id: 'ai_news',
              name: 'Daily AI News & Frontier Signals',
              url: 'https://openai.com/news/rss.xml',
              status: 'error',
              records: 0,
              duration_ms: Date.now() - t0,
              error: err instanceof Error ? err.message : String(err),
            });
            return null;
          }
        })(),
        (async () => {
          const t0 = Date.now();
          const source = {id:'aa-leaderboard', name:'Artificial Analysis leaderboard', url:leaderboardUrl};
          try {
            const board = await fetchLeaderboard(path.join(getDataDir(), 'aa-cache'));
            const warning = board.cachedBoard || board.missing.length || board.stale;
            sourceStatuses.push({...source, status:warning?'error':'ok',
              error:warning ? `AA ${board.cachedBoard?'cached leaderboard':'profile refresh incomplete'} · ${board.missing.length} missing · ${board.stale} stale` : undefined, records:board.rows.length, duration_ms:Date.now()-t0,
              note: `${board.rows.length} configurations across ${new Set(board.rows.map(r=>r.release.slug)).size} releases · ${board.missing.length} missing · ${board.stale} stale`});
            return board;
          } catch (err) {
            sourceStatuses.push({...source, status:'error', records:0, duration_ms:Date.now()-t0,error:String(err)});
            return null;
          }
        })(),
      ]);

    const okSources = sourceStatuses.filter((s) => s.status === 'ok').length;
    if (okSources === 0) {
      throw new Error('All upstream data sources failed to respond.');
    }

    // 2. Canonical aggregation maps
    const modelsMap = new Map<string, MutableModel>();
    const normIndex = new Map<string, string>(); // normalized key -> canonical model id
    const shortIndex = new Map<string, string>(); // normalized model name suffix -> canonical id
    const providerMetaMap = new Map<
      string,
      { id: string; name: string; tier: string; api_url: string | null; doc_url: string | null }
    >();
    const endpointsMap = new Map<string, Omit<ProviderEndpointRecord, 'synced_at'>>();

    function registerIndexes(canonicalId: string, model: MutableModel) {
      normIndex.set(normalizeKey(canonicalId), canonicalId);
      normIndex.set(normalizeKey(model.name), canonicalId);
      const parts = canonicalId.split('/');
      if (parts.length === 2) {
        const suffix = normalizeKey(parts[1]);
        if (!shortIndex.has(suffix)) {
          shortIndex.set(suffix, canonicalId);
        }
      }
    }

    function resolveCanonicalId(candidateId: string, candidateName?: string): string | null {
      const k1 = normalizeKey(candidateId);
      if (normIndex.has(k1)) return normIndex.get(k1)!;
      if (candidateId.includes('/')) {
        const [rawLab, ...rest] = candidateId.split('/');
        const normWithLab = `${normalizeLab(rawLab)}/${normalizeKey(rest.join('/'))}`;
        if (normIndex.has(normWithLab)) return normIndex.get(normWithLab)!;
        const suffix = normalizeKey(rest.join('/'));
        if (shortIndex.has(suffix)) return shortIndex.get(suffix)!;
      } else {
        if (shortIndex.has(k1)) return shortIndex.get(k1)!;
      }
      if (candidateName) {
        const kn = normalizeKey(candidateName);
        if (normIndex.has(kn)) return normIndex.get(kn)!;
      }
      return null;
    }

    // 2A. Seed providers & models from llmpricing.dev
    if (llmPricingRes) {
      for (const p of llmPricingRes.providers) {
        providerMetaMap.set(p.id, {
          id: p.id,
          name: p.name || p.id,
          tier: classifyProviderTier(p.id, p.tier),
          api_url: p.api || null,
          doc_url: p.doc || null,
        });
      }

      for (const m of llmPricingRes.models) {
        // Keep text language models (plus any model that has AA intelligence scores)
        if (m.kind !== 'text' && !(m.aa && m.aa.idx != null)) continue;

        const lab = normalizeLab(m.lab || m.id.split('/')[0] || 'unknown');
        const evals: Record<string, number> = {};
        if (m.aa?.evals) {
          for (const [ek, ev] of Object.entries(m.aa.evals)) {
            if (typeof ev === 'number' && Number.isFinite(ev)) {
              evals[ek] = ev;
            }
          }
        }

        const ref = m.official || m.reference;
        const priceInput = sanitizeNumber(ref?.input);
        const priceOutput = sanitizeNumber(ref?.output);
        const priceCacheRead = sanitizeNumber(ref?.cacheRead);
        const priceCacheWrite = sanitizeNumber(ref?.cacheWrite);
        const priceBlended =
          sanitizeNumber(m.blendedOfficial) ??
          sanitizeNumber(m.blendedRef) ??
          computeBlendedPrice(priceInput, priceOutput);

        const rec: MutableModel = {
          id: m.id,
          slug: buildSlug(m.id),
          name: m.name,
          lab,
          family: null,
          description: null,
          kind: m.kind || 'text',
          status: m.status || 'active',
          open_weights: Boolean(m.openWeights),
          reasoning: Boolean(m.capabilities?.reasoning),
          reasoning_efforts: [],
          tool_call: Boolean(m.capabilities?.toolCall),
          structured_output: Boolean(m.capabilities?.structured),
          context_window: sanitizeNumber(m.context),
          max_output: sanitizeNumber(m.outputLimit),
          knowledge_cutoff: null,
          input_modalities: Array.isArray(m.inputModalities) && m.inputModalities.length > 0
            ? m.inputModalities
            : ['text'],
          output_modalities: Array.isArray(m.outputModalities) && m.outputModalities.length > 0
            ? m.outputModalities
            : ['text'],
          release_date: m.releaseDate || null,
          last_updated: m.lastUpdated || null,
          openrouter_id: null,
          huggingface_id: null,
          intelligence_index: sanitizeNumber(m.aa?.idx),
          coding_index: deriveCodingIndex(m.aa?.coding, evals),
          agentic_index: deriveAgenticIndex(m.aa?.agentic, evals),
          capability_indices: m.aa?.indices || {},
          evals,
          speed_tps: sanitizeNumber(m.aa?.speed),
          ttft_sec: sanitizeNumber(m.aa?.ttft),
          task_cost_usd: sanitizeNumber(m.aa?.taskCost),
          price_input: priceInput,
          price_output: priceOutput,
          price_cache_read: priceCacheRead,
          price_cache_write: priceCacheWrite,
          price_blended: priceBlended,
          price_blended_min: sanitizeNumber(m.blendedTrusted) ?? sanitizeNumber(m.blendedMin),
          cheapest_provider: m.cheapest?.provider || null,
          official_provider: m.official?.provider || m.reference?.provider || null,
          price_spread: sanitizeNumber(m.spread),
          host_count: Number(m.hostCount || 0),
          usage_rank: sanitizeNumber(m.usage?.rank),
          usage_share: sanitizeNumber(m.usage?.share),
          usage_tokens: sanitizeNumber(m.usage?.tokens),
          sources: new Set(['llmpricing']),
        };

        modelsMap.set(m.id, rec);
        registerIndexes(m.id, rec);
      }
    }

    // 2B. Merge Models.dev (all providers + exact per-provider pricing & specs)
    if (modelsDevRes) {
      for (const [providerId, prov] of Object.entries(modelsDevRes)) {
        const provTier = classifyProviderTier(providerId, providerMetaMap.get(providerId)?.tier);
        if (!providerMetaMap.has(providerId)) {
          providerMetaMap.set(providerId, {
            id: providerId,
            name: prov.name || providerId,
            tier: provTier,
            api_url: prov.api || null,
            doc_url: prov.doc || null,
          });
        } else {
          const existing = providerMetaMap.get(providerId)!;
          if (!existing.api_url && prov.api) existing.api_url = prov.api;
          if (!existing.doc_url && prov.doc) existing.doc_url = prov.doc;
          if (prov.name) existing.name = prov.name;
        }

        const provModels = prov.models || {};
        for (const [provModelKey, pm] of Object.entries(provModels)) {
          const canonicalCandidate = pm.canonical_model_id || `${providerId}/${pm.id || provModelKey}`;
          let matchedId = resolveCanonicalId(canonicalCandidate, pm.name);

          // Create model if missing and it belongs to a known text model with cost or context
          if (!matchedId && pm.modalities?.output?.includes('text') !== false) {
            const newId = pm.canonical_model_id || `${normalizeLab(providerId)}/${pm.id || provModelKey}`;
            const rawLab = newId.includes('/') ? newId.split('/')[0] : providerId;
            const pIn = sanitizeNumber(pm.cost?.input);
            const pOut = sanitizeNumber(pm.cost?.output);
            const rec: MutableModel = {
              id: newId,
              slug: buildSlug(newId),
              name: pm.name || provModelKey,
              lab: normalizeLab(rawLab),
              family: pm.family || null,
              description: pm.description || null,
              kind: 'text',
              status: 'active',
              open_weights: Boolean(pm.open_weights),
              reasoning: Boolean(pm.reasoning),
              reasoning_efforts:
                pm.reasoning_options?.find((r) => r.type === 'effort')?.values || [],
              tool_call: Boolean(pm.tool_call),
              structured_output: Boolean(pm.structured_output),
              context_window: sanitizeNumber(pm.limit?.context),
              max_output: sanitizeNumber(pm.limit?.output),
              knowledge_cutoff: pm.knowledge || null,
              input_modalities: pm.modalities?.input || ['text'],
              output_modalities: pm.modalities?.output || ['text'],
              release_date: pm.release_date || null,
              last_updated: pm.last_updated || null,
              openrouter_id: null,
              huggingface_id: null,
              intelligence_index: null,
              coding_index: null,
              agentic_index: null,
              capability_indices: {},
              evals: {},
              speed_tps: null,
              ttft_sec: null,
              task_cost_usd: null,
              price_input: pIn,
              price_output: pOut,
              price_cache_read: sanitizeNumber(pm.cost?.cache_read),
              price_cache_write: sanitizeNumber(pm.cost?.cache_write),
              price_blended: computeBlendedPrice(pIn, pOut),
              price_blended_min: computeBlendedPrice(pIn, pOut),
              cheapest_provider: providerId,
              official_provider: provTier === 'lab' ? providerId : null,
              price_spread: null,
              host_count: 1,
              usage_rank: null,
              usage_share: null,
              usage_tokens: null,
              sources: new Set(['models.dev']),
            };
            modelsMap.set(newId, rec);
            registerIndexes(newId, rec);
            matchedId = newId;
          }

          if (!matchedId) continue;
          const model = modelsMap.get(matchedId)!;
          model.sources.add('models.dev');

          if (!model.description && pm.description) model.description = pm.description;
          if (!model.family && pm.family) model.family = pm.family;
          if (!model.knowledge_cutoff && pm.knowledge) model.knowledge_cutoff = pm.knowledge;
          if (!model.release_date && pm.release_date) model.release_date = pm.release_date;
          if (!model.context_window && pm.limit?.context) model.context_window = pm.limit.context;
          if (!model.max_output && pm.limit?.output) model.max_output = pm.limit.output;
          if (model.reasoning_efforts.length === 0 && pm.reasoning_options) {
            const efforts = pm.reasoning_options.find((r) => r.type === 'effort')?.values;
            if (efforts && efforts.length > 0) model.reasoning_efforts = efforts;
          }
          if (pm.cost?.cache_write != null && model.price_cache_write == null) {
            model.price_cache_write = sanitizeNumber(pm.cost.cache_write);
          }

          const epInput = sanitizeNumber(pm.cost?.input);
          const epOutput = sanitizeNumber(pm.cost?.output);
          const epCacheRead = sanitizeNumber(pm.cost?.cache_read);
          const epCacheWrite = sanitizeNumber(pm.cost?.cache_write);
          const epBlended = computeBlendedPrice(epInput, epOutput);
          const isOfficial =
            model.official_provider === providerId ||
            normalizeLab(providerId) === model.lab;

          const epKey = `${providerId}::${matchedId}`;
          if (!endpointsMap.has(epKey)) {
            endpointsMap.set(epKey, {
              id: epKey,
              provider_id: providerId,
              provider_name: prov.name || providerId,
              provider_tier: provTier,
              model_id: matchedId,
              provider_model_id: pm.id || provModelKey,
              is_official: isOfficial,
              price_input: epInput,
              price_output: epOutput,
              price_cache_read: epCacheRead,
              price_cache_write: epCacheWrite,
              price_blended: epBlended,
              discount_vs_official_pct: null,
              context_window: sanitizeNumber(pm.limit?.context) ?? model.context_window,
              max_output: sanitizeNumber(pm.limit?.output) ?? model.max_output,
              quantization: null,
              uptime_30m: null,
              uptime_1d: null,
              latency_ms: null,
              throughput_tps: null,
              supports_tools: Boolean(pm.tool_call ?? model.tool_call),
              supports_structured: Boolean(pm.structured_output ?? model.structured_output),
              supports_reasoning: Boolean(pm.reasoning ?? model.reasoning),
              source: 'models.dev',
            });
          }
        }
      }
    }

    // 2C. Merge OpenRouter models
    if (openRouterRes) {
      if (!providerMetaMap.has('openrouter')) {
        providerMetaMap.set('openrouter', {
          id: 'openrouter',
          name: 'OpenRouter',
          tier: 'gateway',
          api_url: 'https://openrouter.ai/api/v1',
          doc_url: 'https://openrouter.ai/docs',
        });
      }

      for (const orm of openRouterRes) {
        const matchedId =
          resolveCanonicalId(orm.id, orm.name) ||
          (orm.canonical_slug ? resolveCanonicalId(orm.canonical_slug, orm.name) : null);

        const pIn = parsePerMillionFromPerToken(orm.pricing?.prompt);
        const pOut = parsePerMillionFromPerToken(orm.pricing?.completion);
        const pCacheR = parsePerMillionFromPerToken(orm.pricing?.input_cache_read);
        const pCacheW = parsePerMillionFromPerToken(orm.pricing?.input_cache_write);
        const blended = computeBlendedPrice(pIn, pOut);

        if (matchedId) {
          const model = modelsMap.get(matchedId)!;
          model.sources.add('openrouter');
          if (!model.openrouter_id) model.openrouter_id = orm.id;
          if (!model.huggingface_id && orm.hugging_face_id) {
            model.huggingface_id = orm.hugging_face_id;
          }
          if (!model.description && orm.description) {
            model.description = orm.description.slice(0, 600);
          }
          if (orm.is_open_weight) model.open_weights = true;
          if (!model.context_window && orm.context_length) {
            model.context_window = orm.context_length;
          }
          if (!model.max_output && orm.top_provider?.max_completion_tokens) {
            model.max_output = orm.top_provider.max_completion_tokens;
          }
          if (model.price_input == null && pIn != null) model.price_input = pIn;
          if (model.price_output == null && pOut != null) model.price_output = pOut;
          if (model.price_blended == null && blended != null) model.price_blended = blended;

          const epKey = `openrouter::${matchedId}`;
          endpointsMap.set(epKey, {
            id: epKey,
            provider_id: 'openrouter',
            provider_name: 'OpenRouter',
            provider_tier: 'gateway',
            model_id: matchedId,
            provider_model_id: orm.id,
            is_official: false,
            price_input: pIn,
            price_output: pOut,
            price_cache_read: pCacheR,
            price_cache_write: pCacheW,
            price_blended: blended,
            discount_vs_official_pct: null,
            context_window: orm.context_length ?? model.context_window,
            max_output: orm.top_provider?.max_completion_tokens ?? model.max_output,
            quantization: null,
            uptime_30m: null,
            uptime_1d: null,
            latency_ms: null,
            throughput_tps: null,
            supports_tools: Boolean(orm.supported_parameters?.includes('tools')),
            supports_structured: Boolean(orm.supported_parameters?.includes('structured_outputs')),
            supports_reasoning: Boolean(orm.supported_parameters?.includes('reasoning')),
            source: 'openrouter',
          });
        }
      }

      // 2D. Enrich top 35 frontier/high-usage models with LIVE OpenRouter endpoints (uptime, quantization, host quotes)
      if (enrichEndpoints) {
        const tEp = Date.now();
        const topModelsForEndpoints = Array.from(modelsMap.values())
          .filter((m) => m.openrouter_id)
          .sort((a, b) => {
            const scoreA = (a.intelligence_index ?? -1) * 1000 + (a.usage_rank ? 500 - a.usage_rank : 0);
            const scoreB = (b.intelligence_index ?? -1) * 1000 + (b.usage_rank ? 500 - b.usage_rank : 0);
            return scoreB - scoreA;
          })
          .slice(0, 35);

        const orIdToCanonical = new Map<string, string>();
        for (const m of topModelsForEndpoints) {
          if (m.openrouter_id) orIdToCanonical.set(m.openrouter_id, m.id);
        }

        try {
          const epBatch = await fetchOpenRouterEndpointsBatch(
            Array.from(orIdToCanonical.keys()),
            openRouterKey || undefined,
            7
          );
          let liveCount = 0;
          for (const [orId, eps] of epBatch.entries()) {
            const canonicalId = orIdToCanonical.get(orId);
            if (!canonicalId) continue;
            const model = modelsMap.get(canonicalId)!;
            for (const ep of eps) {
              liveCount++;
              const provId = normalizeProviderId(ep.tag || ep.provider_name);
              const existingMeta = providerMetaMap.get(provId);
              const provTier = classifyProviderTier(provId, existingMeta?.tier);

              if (!existingMeta) {
                providerMetaMap.set(provId, {
                  id: provId,
                  name: ep.provider_name,
                  tier: provTier,
                  api_url: null,
                  doc_url: null,
                });
              }

              const epIn = parsePerMillionFromPerToken(ep.pricing?.prompt);
              const epOut = parsePerMillionFromPerToken(ep.pricing?.completion);
              const epCacheR = parsePerMillionFromPerToken(ep.pricing?.input_cache_read);
              const epCacheW = parsePerMillionFromPerToken(ep.pricing?.input_cache_write);
              const epBlended = computeBlendedPrice(epIn, epOut);
              const epKey = `${provId}::${canonicalId}`;
              const existing = endpointsMap.get(epKey);

              endpointsMap.set(epKey, {
                id: epKey,
                provider_id: provId,
                provider_name: existingMeta?.name || ep.provider_name,
                provider_tier: existing?.provider_tier || provTier,
                model_id: canonicalId,
                provider_model_id: ep.model_id || existing?.provider_model_id || orId,
                is_official:
                  existing?.is_official ||
                  normalizeLab(provId) === model.lab ||
                  ep.provider_name.toLowerCase().includes(model.lab),
                price_input: epIn ?? existing?.price_input ?? null,
                price_output: epOut ?? existing?.price_output ?? null,
                price_cache_read: epCacheR ?? existing?.price_cache_read ?? null,
                price_cache_write: epCacheW ?? existing?.price_cache_write ?? null,
                price_blended: epBlended ?? existing?.price_blended ?? null,
                discount_vs_official_pct: null,
                context_window: ep.context_length ?? existing?.context_window ?? model.context_window,
                max_output: ep.max_completion_tokens ?? existing?.max_output ?? model.max_output,
                quantization:
                  ep.quantization && ep.quantization !== 'unknown'
                    ? ep.quantization
                    : existing?.quantization ?? null,
                uptime_30m: sanitizeNumber(ep.uptime_last_30m) ?? existing?.uptime_30m ?? null,
                uptime_1d: sanitizeNumber(ep.uptime_last_1d) ?? existing?.uptime_1d ?? null,
                latency_ms: sanitizeNumber(ep.latency_last_30m) ?? existing?.latency_ms ?? null,
                throughput_tps:
                  sanitizeNumber(ep.throughput_last_30m) ?? existing?.throughput_tps ?? null,
                supports_tools: Boolean(
                  ep.supported_parameters?.includes('tools') || existing?.supports_tools
                ),
                supports_structured: Boolean(
                  ep.supported_parameters?.includes('structured_outputs') ||
                    existing?.supports_structured
                ),
                supports_reasoning: Boolean(
                  ep.supported_parameters?.includes('reasoning') || existing?.supports_reasoning
                ),
                source: 'openrouter-endpoints',
              });
            }
          }
          sourceStatuses.push({
            id: 'openrouter_endpoints',
            name: 'OpenRouter Live Provider Telemetry',
            url: 'https://openrouter.ai/api/v1/models/{id}/endpoints',
            status: 'ok',
            records: liveCount,
            duration_ms: Date.now() - tEp,
            note: `Live uptime & quantization for top ${epBatch.size} frontier models`,
          });
        } catch (err) {
          sourceStatuses.push({
            id: 'openrouter_endpoints',
            name: 'OpenRouter Live Provider Telemetry',
            url: 'https://openrouter.ai/api/v1/models/{id}/endpoints',
            status: 'error',
            records: 0,
            duration_ms: Date.now() - tEp,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    // 2E. Cross-enrich from LiteLLM (cloud endpoints & missing cache prices)
    if (liteLlmRes) {
      const liteProviderMap: Record<string, { id: string; name: string }> = {
        bedrock: { id: 'amazon-bedrock', name: 'Amazon Bedrock' },
        bedrock_converse: { id: 'amazon-bedrock', name: 'Amazon Bedrock' },
        vertex_ai: { id: 'google-vertex', name: 'Google Vertex AI' },
        'vertex_ai-language-models': { id: 'google-vertex', name: 'Google Vertex AI' },
        azure: { id: 'azure', name: 'Microsoft Azure' },
        openai: { id: 'openai', name: 'OpenAI' },
        anthropic: { id: 'anthropic', name: 'Anthropic' },
        groq: { id: 'groq', name: 'Groq' },
        together_ai: { id: 'togetherai', name: 'Together AI' },
        fireworks_ai: { id: 'fireworks-ai', name: 'Fireworks AI' },
        deepinfra: { id: 'deepinfra', name: 'DeepInfra' },
        deepseek: { id: 'deepseek', name: 'DeepSeek' },
        mistral: { id: 'mistral', name: 'Mistral AI' },
        xai: { id: 'xai', name: 'xAI' },
      };

      for (const [key, entry] of Object.entries(liteLlmRes)) {
        if (key === 'sample_spec' || (entry.mode && entry.mode !== 'chat')) continue;
        const mappedProv = entry.litellm_provider ? liteProviderMap[entry.litellm_provider] : null;
        if (!mappedProv) continue;

        const cleanKey = key
          .replace(/^(bedrock|vertex_ai|azure|groq|together_ai|fireworks_ai|deepinfra|openai|anthropic|deepseek|mistral|xai)\//, '')
          .replace(/^us\.|^eu\.|^global\./, '')
          .replace(/-v\d+:\d+$/, '');

        const matchedId = resolveCanonicalId(cleanKey);
        if (!matchedId) continue;

        const model = modelsMap.get(matchedId)!;
        model.sources.add('litellm');

        const epIn = parsePerMillionFromPerToken(entry.input_cost_per_token);
        const epOut = parsePerMillionFromPerToken(entry.output_cost_per_token);
        const epCacheR = parsePerMillionFromPerToken(entry.cache_read_input_token_cost);
        const epCacheW = parsePerMillionFromPerToken(entry.cache_creation_input_token_cost);
        const epBlended = computeBlendedPrice(epIn, epOut);

        if (epCacheR != null && model.price_cache_read == null) model.price_cache_read = epCacheR;
        if (epCacheW != null && model.price_cache_write == null) model.price_cache_write = epCacheW;

        const epKey = `${mappedProv.id}::${matchedId}`;
        if (!endpointsMap.has(epKey) && epBlended != null) {
          if (!providerMetaMap.has(mappedProv.id)) {
            providerMetaMap.set(mappedProv.id, {
              id: mappedProv.id,
              name: mappedProv.name,
              tier: classifyProviderTier(mappedProv.id),
              api_url: null,
              doc_url: null,
            });
          }
          endpointsMap.set(epKey, {
            id: epKey,
            provider_id: mappedProv.id,
            provider_name: mappedProv.name,
            provider_tier: classifyProviderTier(mappedProv.id),
            model_id: matchedId,
            provider_model_id: key,
            is_official: normalizeLab(mappedProv.id) === model.lab,
            price_input: epIn,
            price_output: epOut,
            price_cache_read: epCacheR,
            price_cache_write: epCacheW,
            price_blended: epBlended,
            discount_vs_official_pct: null,
            context_window: entry.max_input_tokens ?? entry.max_tokens ?? model.context_window,
            max_output: entry.max_output_tokens ?? model.max_output,
            quantization: null,
            uptime_30m: null,
            uptime_1d: null,
            latency_ms: null,
            throughput_tps: null,
            supports_tools: Boolean(entry.supports_function_calling ?? model.tool_call),
            supports_structured: Boolean(entry.supports_response_schema ?? model.structured_output),
            supports_reasoning: Boolean(entry.supports_reasoning ?? model.reasoning),
            source: 'litellm',
          });
        }
      }
    }

    // Combine rows by AA configuration ID before applying a single coherent summary.
    attachBenchmarks(modelsMap,board,aaDirectRes??[]);
    // Keep the last known configurations if a page or upstream feed is unavailable.
    for(const row of db.prepare("SELECT id, aa_variants FROM models WHERE aa_variants != '[]'").all()){
      const model=modelsMap.get(String(row.id));
      if(model && !model.aa_variants?.length) {
        const previous=JSON.parse(String(row.aa_variants));
        if(previous.length) applyVariants(model,previous);
      }
    }

    // 3. Compute endpoint discounts vs official blended price & aggregate provider metrics
    const endpointsByModel = new Map<string, Array<Omit<ProviderEndpointRecord, 'synced_at'>>>();
    const endpointsByProvider = new Map<string, Array<Omit<ProviderEndpointRecord, 'synced_at'>>>();

    for (const ep of endpointsMap.values()) {
      const model = modelsMap.get(ep.model_id);
      if (!model) continue;

      if (
        ep.price_blended != null &&
        model.price_blended != null &&
        model.price_blended > 0 &&
        ep.price_blended > 0
      ) {
        const discount = ((model.price_blended - ep.price_blended) / model.price_blended) * 100;
        ep.discount_vs_official_pct = Number(discount.toFixed(1));
      }

      if (!endpointsByModel.has(ep.model_id)) endpointsByModel.set(ep.model_id, []);
      endpointsByModel.get(ep.model_id)!.push(ep);

      if (!endpointsByProvider.has(ep.provider_id)) endpointsByProvider.set(ep.provider_id, []);
      endpointsByProvider.get(ep.provider_id)!.push(ep);
    }

    for (const [modelId, eps] of endpointsByModel.entries()) {
      const model = modelsMap.get(modelId)!;
      if (eps.length > model.host_count) {
        model.host_count = eps.length;
      }
      const pricedEps = eps.filter((e) => e.price_blended != null && e.price_blended > 0);
      if (pricedEps.length > 0) {
        pricedEps.sort((a, b) => (a.price_blended ?? Infinity) - (b.price_blended ?? Infinity));
        if (model.price_blended_min == null) {
          model.price_blended_min = pricedEps[0].price_blended;
          model.cheapest_provider = pricedEps[0].provider_id;
        }
      }
    }

    const syncedAt = new Date().toISOString();
    const providerRecords: ProviderRecord[] = [];

    for (const [provId, eps] of endpointsByProvider.entries()) {
      const meta = providerMetaMap.get(provId) || {
        id: provId,
        name: eps[0]?.provider_name || provId,
        tier: classifyProviderTier(provId),
        api_url: null,
        doc_url: null,
      };
      const prices = eps
        .map((e) => e.price_blended)
        .filter((p): p is number => p != null && p > 0);
      const discounts = eps
        .map((e) => e.discount_vs_official_pct)
        .filter((d): d is number => d != null && Math.abs(d) < 95);
      const uptimes = eps
        .map((e) => e.uptime_1d ?? e.uptime_30m)
        .filter((u): u is number => u != null && u > 0);
      const frontierCount = eps.filter((e) => {
        const m = modelsMap.get(e.model_id);
        return (m?.intelligence_index ?? 0) >= 40;
      }).length;
      const cachingCount = eps.filter((e) => e.price_cache_read != null).length;

      providerRecords.push({
        id: meta.id,
        name: meta.name,
        tier: meta.tier,
        api_url: meta.api_url,
        doc_url: meta.doc_url,
        model_count: eps.length,
        frontier_count: frontierCount,
        avg_blended_price:
          prices.length > 0
            ? Number((prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(4))
            : null,
        median_blended_price: median(prices),
        avg_discount_pct:
          discounts.length > 0
            ? Number((discounts.reduce((a, b) => a + b, 0) / discounts.length).toFixed(1))
            : null,
        avg_uptime_1d:
          uptimes.length > 0
            ? Number((uptimes.reduce((a, b) => a + b, 0) / uptimes.length).toFixed(2))
            : null,
        supports_caching_count: cachingCount,
        synced_at: syncedAt,
      });
    }

    // 4. Load existing models for accurate diff / changelog detection
    const existingRows = db.prepare(`SELECT * FROM models`).all() as Array<Record<string, unknown>>;
    const existingMap = new Map<string, ModelRecord>();
    for (const r of existingRows) {
      const m = rowToModel(r);
      existingMap.set(m.id, m);
    }
    const isInitialSeed = existingMap.size === 0;

    const newChangelogEntries: Array<{
      occurred_at: string;
      event_type: string;
      model_id: string;
      model_name: string;
      lab: string;
      summary: string;
      details: Record<string, unknown>;
    }> = [];

    if (!isInitialSeed) {
      for (const m of modelsMap.values()) {
        const prev = existingMap.get(m.id);
        if (!prev) {
          if (m.intelligence_index != null || m.host_count >= 3) {
            newChangelogEntries.push({
              occurred_at: syncedAt,
              event_type: 'new_model',
              model_id: m.id,
              model_name: m.name,
              lab: m.lab,
              summary: `New model tracked: ${m.name}${m.intelligence_index != null ? ` (Intelligence Index ${m.intelligence_index})` : ''}`,
              details: { intelligence_index: m.intelligence_index, price_blended: m.price_blended },
            });
          }
          continue;
        }
        // Score update
        if (
          m.intelligence_index != null &&
          prev.intelligence_index != null &&
          Math.abs(m.intelligence_index - prev.intelligence_index) >= 0.5
        ) {
          const delta = Number((m.intelligence_index - prev.intelligence_index).toFixed(1));
          newChangelogEntries.push({
            occurred_at: syncedAt,
            event_type: 'score_update',
            model_id: m.id,
            model_name: m.name,
            lab: m.lab,
            summary: `${m.name} Intelligence Index updated ${prev.intelligence_index} → ${m.intelligence_index} (${delta > 0 ? '+' : ''}${delta})`,
            details: { old: prev.intelligence_index, new: m.intelligence_index },
          });
        }
        // Price change (>= 3%)
        if (
          m.price_blended != null &&
          prev.price_blended != null &&
          prev.price_blended > 0 &&
          Math.abs(m.price_blended - prev.price_blended) / prev.price_blended >= 0.03
        ) {
          const pct = Number(
            (((m.price_blended - prev.price_blended) / prev.price_blended) * 100).toFixed(1)
          );
          const isDrop = m.price_blended < prev.price_blended;
          newChangelogEntries.push({
            occurred_at: syncedAt,
            event_type: isDrop ? 'price_drop' : 'price_increase',
            model_id: m.id,
            model_name: m.name,
            lab: m.lab,
            summary: `${m.name} blended price ${isDrop ? 'dropped' : 'increased'} $${prev.price_blended.toFixed(2)} → $${m.price_blended.toFixed(2)}/1M (${pct > 0 ? '+' : ''}${pct}%)`,
            details: { old: prev.price_blended, new: m.price_blended, pct },
          });
        }
        // Speed change (>= 12%)
        if (
          m.speed_tps != null &&
          prev.speed_tps != null &&
          prev.speed_tps > 0 &&
          Math.abs(m.speed_tps - prev.speed_tps) / prev.speed_tps >= 0.12
        ) {
          newChangelogEntries.push({
            occurred_at: syncedAt,
            event_type: 'speed_update',
            model_id: m.id,
            model_name: m.name,
            lab: m.lab,
            summary: `${m.name} throughput shifted ${Math.round(prev.speed_tps)} → ${Math.round(m.speed_tps)} tok/s`,
            details: { old: prev.speed_tps, new: m.speed_tps },
          });
        }
      }
    } else {
      // Seed real recent frontier model releases into Changelog on first sync
      const recentReleases = Array.from(modelsMap.values())
        .filter((m) => m.release_date && (m.intelligence_index != null || m.host_count >= 10))
        .sort((a, b) => (b.release_date || '').localeCompare(a.release_date || ''))
        .slice(0, 35);

      for (const m of recentReleases) {
        const parts: string[] = [];
        if (m.intelligence_index != null) parts.push(`Intelligence ${m.intelligence_index}`);
        if (m.speed_tps != null) parts.push(`${Math.round(m.speed_tps)} tok/s`);
        if (m.price_blended != null) parts.push(`$${m.price_blended.toFixed(2)}/1M blended`);
        if (m.open_weights) parts.push('Open Weights');

        newChangelogEntries.push({
          occurred_at: `${m.release_date}T12:00:00.000Z`,
          event_type: 'release',
          model_id: m.id,
          model_name: m.name,
          lab: m.lab,
          summary: `${m.name} released — ${parts.join(' · ') || 'Added to index'}`,
          details: {
            intelligence_index: m.intelligence_index,
            speed_tps: m.speed_tps,
            price_blended: m.price_blended,
            open_weights: m.open_weights,
          },
        });
      }
    }

    // 5. Commit everything inside a single fast SQLite transaction
    db.exec('BEGIN');
    try {
      // A later catalogue can supply a provider ID for an AA-only release.
      // Retire only superseded synthetic records, never a provider model.
      const attached = new Set([...modelsMap.values()].map(m=>m.aa_variants?.[0]?.release_slug));
      for (const old of existingMap.values()) {
        const slug = old.aa_variants?.[0]?.release_slug;
        if (old.id.startsWith('aa/') && slug && attached.has(slug) && !modelsMap.has(old.id)) {
          db.prepare('DELETE FROM models WHERE id = ?').run(old.id);
        }
      }
      const upsertModel = db.prepare(`
        INSERT INTO models (
          id, slug, name, lab, family, description, kind, status,
          open_weights, reasoning, reasoning_efforts, tool_call, structured_output,
          context_window, max_output, knowledge_cutoff, input_modalities, output_modalities,
          release_date, last_updated, openrouter_id, huggingface_id,
          intelligence_index, coding_index, agentic_index, capability_indices, evals, aa_variants,
          speed_tps, ttft_sec, task_cost_usd,
          price_input, price_output, price_cache_read, price_cache_write,
          price_blended, price_blended_min, cheapest_provider, official_provider,
          price_spread, host_count, usage_rank, usage_share, usage_tokens,
          sources, first_seen_at, synced_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?
        )
        ON CONFLICT(id) DO UPDATE SET
          slug = excluded.slug,
          name = excluded.name,
          lab = excluded.lab,
          family = COALESCE(excluded.family, models.family),
          description = COALESCE(excluded.description, models.description),
          kind = excluded.kind,
          status = excluded.status,
          open_weights = excluded.open_weights,
          reasoning = excluded.reasoning,
          reasoning_efforts = excluded.reasoning_efforts,
          tool_call = excluded.tool_call,
          structured_output = excluded.structured_output,
          context_window = COALESCE(excluded.context_window, models.context_window),
          max_output = COALESCE(excluded.max_output, models.max_output),
          knowledge_cutoff = COALESCE(excluded.knowledge_cutoff, models.knowledge_cutoff),
          input_modalities = excluded.input_modalities,
          output_modalities = excluded.output_modalities,
          release_date = COALESCE(excluded.release_date, models.release_date),
          last_updated = COALESCE(excluded.last_updated, models.last_updated),
          openrouter_id = COALESCE(excluded.openrouter_id, models.openrouter_id),
          huggingface_id = COALESCE(excluded.huggingface_id, models.huggingface_id),
          intelligence_index = CASE WHEN excluded.aa_variants != '[]' THEN excluded.intelligence_index ELSE COALESCE(excluded.intelligence_index, models.intelligence_index) END,
          coding_index = CASE WHEN excluded.aa_variants != '[]' THEN excluded.coding_index ELSE COALESCE(excluded.coding_index, models.coding_index) END,
          agentic_index = CASE WHEN excluded.aa_variants != '[]' THEN excluded.agentic_index ELSE COALESCE(excluded.agentic_index, models.agentic_index) END,
          capability_indices = excluded.capability_indices,
          evals = excluded.evals,
          aa_variants = excluded.aa_variants,
          speed_tps = CASE WHEN excluded.aa_variants != '[]' THEN excluded.speed_tps ELSE COALESCE(excluded.speed_tps, models.speed_tps) END,
          ttft_sec = CASE WHEN excluded.aa_variants != '[]' THEN excluded.ttft_sec ELSE COALESCE(excluded.ttft_sec, models.ttft_sec) END,
          task_cost_usd = CASE WHEN excluded.aa_variants != '[]' THEN excluded.task_cost_usd ELSE COALESCE(excluded.task_cost_usd, models.task_cost_usd) END,
          price_input = COALESCE(excluded.price_input, models.price_input),
          price_output = COALESCE(excluded.price_output, models.price_output),
          price_cache_read = COALESCE(excluded.price_cache_read, models.price_cache_read),
          price_cache_write = COALESCE(excluded.price_cache_write, models.price_cache_write),
          price_blended = COALESCE(excluded.price_blended, models.price_blended),
          price_blended_min = COALESCE(excluded.price_blended_min, models.price_blended_min),
          cheapest_provider = COALESCE(excluded.cheapest_provider, models.cheapest_provider),
          official_provider = COALESCE(excluded.official_provider, models.official_provider),
          price_spread = COALESCE(excluded.price_spread, models.price_spread),
          host_count = excluded.host_count,
          usage_rank = COALESCE(excluded.usage_rank, models.usage_rank),
          usage_share = COALESCE(excluded.usage_share, models.usage_share),
          usage_tokens = COALESCE(excluded.usage_tokens, models.usage_tokens),
          sources = excluded.sources,
          synced_at = excluded.synced_at
      `);

      // Ensure unique slugs in case two model IDs normalize to the same slug
      const usedSlugs = new Set<string>();
      for (const m of modelsMap.values()) {
        let slug = m.slug;
        let counter = 2;
        while (usedSlugs.has(slug)) {
          slug = `${m.slug}-${counter++}`;
        }
        usedSlugs.add(slug);
        m.slug = slug;

        const firstSeen = existingMap.get(m.id)?.first_seen_at || syncedAt;
        upsertModel.run(
          m.id,
          m.slug,
          m.name,
          m.lab,
          m.family,
          m.description,
          m.kind,
          m.status,
          m.open_weights ? 1 : 0,
          m.reasoning ? 1 : 0,
          JSON.stringify(m.reasoning_efforts),
          m.tool_call ? 1 : 0,
          m.structured_output ? 1 : 0,
          m.context_window,
          m.max_output,
          m.knowledge_cutoff,
          JSON.stringify(m.input_modalities),
          JSON.stringify(m.output_modalities),
          m.release_date,
          m.last_updated,
          m.openrouter_id,
          m.huggingface_id,
          m.intelligence_index,
          m.coding_index,
          m.agentic_index,
          JSON.stringify(m.capability_indices),
          JSON.stringify(m.evals),
          JSON.stringify(m.aa_variants??[]),
          m.speed_tps,
          m.ttft_sec,
          m.task_cost_usd,
          m.price_input,
          m.price_output,
          m.price_cache_read,
          m.price_cache_write,
          m.price_blended,
          m.price_blended_min,
          m.cheapest_provider,
          m.official_provider,
          m.price_spread,
          m.host_count,
          m.usage_rank,
          m.usage_share,
          m.usage_tokens,
          JSON.stringify(Array.from(m.sources)),
          firstSeen,
          syncedAt
        );
      }

      // Refresh providers & endpoints cleanly
      db.exec('DELETE FROM providers');
      const insertProvider = db.prepare(`
        INSERT INTO providers (
          id, name, tier, api_url, doc_url, model_count, frontier_count,
          avg_blended_price, median_blended_price, avg_discount_pct,
          avg_uptime_1d, supports_caching_count, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of providerRecords) {
        insertProvider.run(
          p.id,
          p.name,
          p.tier,
          p.api_url,
          p.doc_url,
          p.model_count,
          p.frontier_count,
          p.avg_blended_price,
          p.median_blended_price,
          p.avg_discount_pct,
          p.avg_uptime_1d,
          p.supports_caching_count,
          p.synced_at
        );
      }

      db.exec('DELETE FROM provider_endpoints');
      const insertEndpoint = db.prepare(`
        INSERT INTO provider_endpoints (
          id, provider_id, provider_name, provider_tier, model_id, provider_model_id,
          is_official, price_input, price_output, price_cache_read, price_cache_write,
          price_blended, discount_vs_official_pct, context_window, max_output,
          quantization, uptime_30m, uptime_1d, latency_ms, throughput_tps,
          supports_tools, supports_structured, supports_reasoning, source, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ep of endpointsMap.values()) {
        insertEndpoint.run(
          ep.id,
          ep.provider_id,
          ep.provider_name,
          ep.provider_tier,
          ep.model_id,
          ep.provider_model_id,
          ep.is_official ? 1 : 0,
          ep.price_input,
          ep.price_output,
          ep.price_cache_read,
          ep.price_cache_write,
          ep.price_blended,
          ep.discount_vs_official_pct,
          ep.context_window,
          ep.max_output,
          ep.quantization,
          ep.uptime_30m,
          ep.uptime_1d,
          ep.latency_ms,
          ep.throughput_tps,
          ep.supports_tools ? 1 : 0,
          ep.supports_structured ? 1 : 0,
          ep.supports_reasoning ? 1 : 0,
          ep.source,
          syncedAt
        );
      }

      // Insert changelog entries
      const insertChange = db.prepare(`
        INSERT INTO changelog (occurred_at, event_type, model_id, model_name, lab, summary, details)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ch of newChangelogEntries) {
        insertChange.run(
          ch.occurred_at,
          ch.event_type,
          ch.model_id,
          ch.model_name,
          ch.lab,
          ch.summary,
          JSON.stringify(ch.details)
        );
      }

      // Insert historical snapshot for all benchmarked models
      const insertSnap = db.prepare(`
        INSERT INTO snapshots (
          captured_at, model_id, intelligence_index, price_blended,
          price_blended_min, speed_tps, ttft_sec, task_cost_usd, host_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of modelsMap.values()) {
        if (m.intelligence_index != null || m.usage_rank != null) {
          insertSnap.run(
            syncedAt,
            m.id,
            m.intelligence_index,
            m.price_blended,
            m.price_blended_min,
            m.speed_tps,
            m.ttft_sec,
            m.task_cost_usd,
            m.host_count
          );
        }
      }

      // Refresh daily AI news & rumours feed if fetched
      if (newsRes && newsRes.items.length > 0) {
        db.exec('DELETE FROM news_items');
        const insertNews = db.prepare(`
          INSERT INTO news_items (
            id, title, url, discussion_url, source_id, source_name,
            category, summary, published_at, points, comments, mentioned_labs, synced_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of newsRes.items) {
          insertNews.run(
            item.id,
            item.title,
            item.url,
            item.discussion_url,
            item.source_id,
            item.source_name,
            item.category,
            item.summary,
            item.published_at,
            item.points,
            item.comments,
            JSON.stringify(item.mentioned_labs),
            syncedAt
          );
        }
      }

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    // 6. Export portable snapshot JSON for GitHub Actions / archival
    try {
      const topModels = Array.from(modelsMap.values())
        .filter((m) => m.intelligence_index != null)
        .sort((a, b) => (b.intelligence_index ?? 0) - (a.intelligence_index ?? 0))
        .slice(0, 100)
        .map((m) => ({
          id: m.id,
          name: m.name,
          lab: m.lab,
          intelligence_index: m.intelligence_index,
          coding_index: m.coding_index,
          agentic_index: m.agentic_index,
          speed_tps: m.speed_tps,
          ttft_sec: m.ttft_sec,
          task_cost_usd: m.task_cost_usd,
          price_blended: m.price_blended,
          price_blended_min: m.price_blended_min,
          open_weights: m.open_weights,
          context_window: m.context_window,
          release_date: m.release_date,
        }));

      fs.writeFileSync(
        path.join(getDataDir(), 'latest-snapshot.json'),
        JSON.stringify(
          {
            synced_at: syncedAt,
            total_models: modelsMap.size,
            total_providers: providerRecords.length,
            total_endpoints: endpointsMap.size,
            top_models: topModels,
          },
          null,
          2
        )
      );
    } catch {
      // Non-fatal
    }

    const durationMs = Date.now() - startMs;
    const hasErrors = sourceStatuses.some((s) => s.status === 'error');
    const finalStatus = hasErrors ? 'partial' : 'success';

    db.prepare(
      `UPDATE sync_runs
       SET completed_at = ?, status = ?, models_synced = ?, providers_synced = ?,
           endpoints_synced = ?, changes_detected = ?, duration_ms = ?, source_statuses = ?
       WHERE id = ?`
    ).run(
      syncedAt,
      finalStatus,
      modelsMap.size,
      providerRecords.length,
      endpointsMap.size,
      newChangelogEntries.length,
      durationMs,
      JSON.stringify(sourceStatuses),
      runId
    );

    const completedRow = db.prepare(`SELECT * FROM sync_runs WHERE id = ?`).get(runId) as Record<
      string,
      unknown
    >;
    return rowToSyncRun(completedRow);
  } catch (err) {
    const durationMs = Date.now() - startMs;
    const errMsg = err instanceof Error ? err.message : String(err);
    db.prepare(
      `UPDATE sync_runs
       SET completed_at = ?, status = 'error', duration_ms = ?, source_statuses = ?, error_message = ?
       WHERE id = ?`
    ).run(
      new Date().toISOString(),
      durationMs,
      JSON.stringify(sourceStatuses),
      errMsg,
      runId
    );
    throw err;
  }
}

export function startAutoSyncScheduler(): void {
  stopAutoSyncScheduler();
  const enabled = getSetting('auto_sync_enabled') !== 'false';
  if (!enabled) return;

  const rawMin = Number(getSetting('sync_interval_minutes') || '360');
  const minutes = Math.max(15, Math.min(1440, Number.isFinite(rawMin) ? rawMin : 360));
  const intervalMs = minutes * 60 * 1000;

  schedulerTimer = setInterval(() => {
    console.log(`[Meridian Scheduler] Triggering periodic sync (every ${minutes}m)...`);
    runSync('scheduled').catch((err) => {
      console.error('[Meridian Scheduler] Sync failed:', err);
    });
  }, intervalMs);

  // Don't block graceful shutdown
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}

export function stopAutoSyncScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
