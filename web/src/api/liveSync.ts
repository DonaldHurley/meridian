import type {
  HealthResponse,
  ModelRecord,
  NewsItemRecord,
  NewsResponse,
  SourceStatus,
  SyncRunRecord,
} from '../types';

interface RawLlmPricingModel {
  id: string;
  name: string;
  lab?: string;
  kind?: string;
  status?: string;
  openWeights?: boolean;
  context?: number | null;
  outputLimit?: number | null;
  releaseDate?: string | null;
  lastUpdated?: string | null;
  inputModalities?: string[];
  outputModalities?: string[];
  capabilities?: {
    reasoning?: boolean;
    toolCall?: boolean;
    structured?: boolean;
  };
  aa?: {
    idx?: number | null;
    coding?: number | null;
    agentic?: number | null;
    speed?: number | null;
    ttft?: number | null;
    taskCost?: number | null;
    indices?: Record<string, number | null>;
    evals?: Record<string, number>;
  } | null;
  official?: {
    provider?: string;
    input?: number | null;
    output?: number | null;
    cacheRead?: number | null;
    cacheWrite?: number | null;
  } | null;
  reference?: {
    provider?: string;
    input?: number | null;
    output?: number | null;
    cacheRead?: number | null;
    cacheWrite?: number | null;
  } | null;
  cheapest?: { provider?: string } | null;
  blendedOfficial?: number | null;
  blendedRef?: number | null;
  blendedTrusted?: number | null;
  blendedMin?: number | null;
  spread?: number | null;
  hostCount?: number | null;
  usage?: {
    rank?: number | null;
    share?: number | null;
    tokens?: number | null;
  } | null;
}

interface RawLlmPricingPayload {
  meta?: { syncedAt?: string; aaVersion?: string };
  models?: RawLlmPricingModel[];
}

interface RawOpenRouterModel {
  id: string;
  canonical_slug?: string;
  name?: string;
  description?: string;
  context_length?: number | null;
  is_open_weight?: boolean;
  pricing?: {
    prompt?: string;
    completion?: string;
    input_cache_read?: string;
    input_cache_write?: string;
  };
  top_provider?: { max_completion_tokens?: number | null };
}

export interface BrowserLiveSyncResult {
  run: SyncRunRecord;
  models: ModelRecord[];
  labs: Array<{ lab: string; count: number; max_intel: number | null }>;
  news: NewsResponse;
  health: HealthResponse;
  liveSourcesOk: number;
  newModelsAdded: number;
  modelsUpdated: number;
  newStoriesAdded: number;
}

const AI_KEYWORD_RE =
  /\b(ai|artificial intelligence|llm|llms|gpt(?:-\d|\s)|claude|gemini|deepseek|qwen|llama|mistral|openai|anthropic|deepmind|nvidia|xai|grok|kimi|moonshot|glm|minimax|open weights|weights|reasoning model|inference|benchmark|coding agent|ai agent|transformer|diffusion|chatgpt|copilot|cursor|perplexity|hugging face|token|neural|foundation model|frontier model|vllm|ollama|gemma|muse)\b/i;

const RUMOUR_SIGNAL_RE =
  /\b(reportedly|rumor|rumour|leak|leaked|internal model|sources say|unreleased|stealth|spotted|testing|allegedly|speculation|mystery model|insider|secret|planning to|preparing to|preview|upcoming|next-gen|early access|benchmark leak|checkpoint)\b/i;

const LAB_DETECTORS: Array<[string, RegExp]> = [
  ['openai', /\b(openai|chatgpt|gpt-\d|sora|astra|codex)\b/i],
  ['anthropic', /\b(anthropic|claude|fable|opus|sonnet|haiku)\b/i],
  ['google', /\b(google|deepmind|gemini|gemma|nano banana|vertex)\b/i],
  ['meta', /\b(meta ai|llama(?!\.cpp|-server)|muse ember|muse wonder|muse spark)\b/i],
  ['nvidia', /\b(nvidia|cuda|blackwell|rubin|nemotron)\b/i],
  ['deepseek', /\b(deepseek)\b/i],
  ['xai', /\b(xai|grok)\b/i],
  ['alibaba', /\b(qwen|alibaba)\b/i],
  ['mistral', /\b(mistral|mixtral|codestral)\b/i],
  ['moonshotai', /\b(moonshot ai|kimi)\b/i],
  ['zhipuai', /\b(zhipu|glm-|z\.ai)\b/i],
  ['minimax', /\b(minimax)\b/i],
  ['amazon', /\b(amazon|aws|bedrock|nova)\b/i],
  ['microsoft', /\b(microsoft|azure|copilot|phi-\d)\b/i],
];

function detectLabs(text: string): string[] {
  const out: string[] = [];
  for (const [lab, re] of LAB_DETECTORS) {
    if (re.test(text)) out.push(lab);
  }
  return out.slice(0, 3);
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function cleanText(raw: string): string {
  if (!raw) return '';
  try {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    return (doc.body.textContent || '')
      .replace(/The post .*? appeared first on .*?\.?$/i, '')
      .replace(/Continue reading.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function hashId(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `live-${(h >>> 0).toString(16)}`;
}

async function fetchWithTimeout(url: string, timeoutMs = 9500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } finally {
    window.clearTimeout(timer);
  }
}

function parseXmlFeed(
  xml: string,
  opts: {
    source_id: string;
    source_name: string;
    defaultCategory: NewsItemRecord['category'];
    requireAiKeyword?: boolean;
    maxItems: number;
  },
  syncedAt: string
): NewsItemRecord[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const entries = Array.from(doc.querySelectorAll('item, entry'));
  const items: NewsItemRecord[] = [];

  for (const el of entries) {
    if (items.length >= opts.maxItems) break;
    const title = cleanText(el.querySelector('title')?.textContent || '');
    if (!title) continue;
    if (/^[a-z0-9][a-z0-9._-]+\s+v?\d+\.\d+(?:\.\d+)?[a-z0-9.-]*$/i.test(title)) continue;

    let url = '';
    const linkEl =
      el.querySelector('link[rel="alternate"][href]') ||
      el.querySelector('link[href]') ||
      el.querySelector('link');
    if (linkEl) {
      url = (linkEl.getAttribute('href') || linkEl.textContent || '').trim();
    }
    if (!url.startsWith('http')) continue;

    let rawDesc = cleanText(
      el.querySelector('description, summary, content')?.textContent || ''
    );
    if (rawDesc.toLowerCase().startsWith(title.toLowerCase())) {
      rawDesc = rawDesc.slice(title.length).replace(/^[\s:—–-]+/, '').trim();
    }
    const summary =
      rawDesc.length > 215 ? `${rawDesc.slice(0, 215).replace(/\s+\S*$/, '')}…` : rawDesc;

    const combined = `${title} ${summary}`;
    if (opts.requireAiKeyword && !AI_KEYWORD_RE.test(combined)) continue;

    const pubRaw =
      el.querySelector('pubDate, published, updated')?.textContent?.trim() || '';
    const ms = Date.parse(pubRaw);
    const published_at = Number.isNaN(ms) ? syncedAt : new Date(ms).toISOString();

    let category = opts.defaultCategory;
    if (category === 'news' && RUMOUR_SIGNAL_RE.test(combined)) {
      category = 'rumour';
    }

    items.push({
      id: hashId(url.split('?')[0]),
      title: title.slice(0, 180),
      url,
      discussion_url: null,
      source_id: opts.source_id,
      source_name: opts.source_name,
      category,
      summary: summary || null,
      published_at,
      points: null,
      comments: null,
      mentioned_labs: detectLabs(combined),
      synced_at: syncedAt,
    });
  }
  return items;
}

function parsePerMillion(val?: string | null): number | null {
  if (!val) return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Number((n * 1_000_000).toFixed(4));
}

function computeBlended(pin: number | null, pout: number | null): number | null {
  if (pin == null || pout == null) return null;
  return Number(((3 * pin + pout) / 4).toFixed(4));
}

/**
 * Executes a genuine real-time browser sync directly against CORS-enabled upstream APIs
 * (llmpricing.dev, OpenRouter, Google AI Blog RSS, Simon Willison Atom, Hacker News Algolia,
 * and Hugging Face Daily Papers) overlaid atop the freshly cache-busted static snapshot bundle.
 */
export async function runBrowserLiveSync(baseline: {
  health: HealthResponse;
  models: ModelRecord[];
  news: NewsResponse;
}): Promise<BrowserLiveSyncResult> {
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const sourceStatuses: SourceStatus[] = [];

  const [lpRes, orRes, googleNewsRes, simonNewsRes, hnLlmRes, hnLabsRes, hfPapersRes] =
    await Promise.all([
      // 1. llmpricing.dev (AA Intelligence Index v5 + speed + taskCost + pricing)
      (async (): Promise<RawLlmPricingPayload | null> => {
        const t0 = Date.now();
        try {
          const r = await fetchWithTimeout('https://llmpricing.dev/api/models.json');
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const data = (await r.json()) as RawLlmPricingPayload;
          const count = data.models?.length || 0;
          sourceStatuses.push({
            id: 'llmpricing',
            name: 'LLM Pricing & AA Index Feed (Live Browser)',
            url: 'https://llmpricing.dev/api/models.json',
            status: 'ok',
            records: count,
            duration_ms: Date.now() - t0,
            note: data.meta?.syncedAt
              ? `Live upstream ${data.meta.syncedAt.slice(0, 16).replace('T', ' ')} UTC`
              : 'Synced live in browser',
          });
          return data;
        } catch (err) {
          sourceStatuses.push({
            id: 'llmpricing',
            name: 'LLM Pricing & AA Index Feed (Live Browser)',
            url: 'https://llmpricing.dev/api/models.json',
            status: 'error',
            records: 0,
            duration_ms: Date.now() - t0,
            error: err instanceof Error ? err.message : 'Fetch failed',
          });
          return null;
        }
      })(),

      // 2. OpenRouter live models catalog
      (async (): Promise<RawOpenRouterModel[] | null> => {
        const t0 = Date.now();
        try {
          const r = await fetchWithTimeout('https://openrouter.ai/api/v1/models');
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const json = (await r.json()) as { data?: RawOpenRouterModel[] };
          const list = Array.isArray(json.data) ? json.data : [];
          sourceStatuses.push({
            id: 'openrouter',
            name: 'OpenRouter Live Catalog (Live Browser)',
            url: 'https://openrouter.ai/api/v1/models',
            status: 'ok',
            records: list.length,
            duration_ms: Date.now() - t0,
            note: `${list.length} live routed models`,
          });
          return list;
        } catch (err) {
          sourceStatuses.push({
            id: 'openrouter',
            name: 'OpenRouter Live Catalog (Live Browser)',
            url: 'https://openrouter.ai/api/v1/models',
            status: 'error',
            records: 0,
            duration_ms: Date.now() - t0,
            error: err instanceof Error ? err.message : 'Fetch failed',
          });
          return null;
        }
      })(),

      // 3. Google AI Blog live RSS
      (async (): Promise<NewsItemRecord[]> => {
        try {
          const r = await fetchWithTimeout('https://blog.google/technology/ai/rss/');
          if (!r.ok) return [];
          const xml = await r.text();
          return parseXmlFeed(
            xml,
            {
              source_id: 'google-ai',
              source_name: 'Google AI Blog',
              defaultCategory: 'official',
              maxItems: 6,
            },
            startedAt
          );
        } catch {
          return [];
        }
      })(),

      // 4. Simon Willison live Atom
      (async (): Promise<NewsItemRecord[]> => {
        try {
          const r = await fetchWithTimeout('https://simonwillison.net/atom/everything/');
          if (!r.ok) return [];
          const xml = await r.text();
          return parseXmlFeed(
            xml,
            {
              source_id: 'simon-willison',
              source_name: 'Simon Willison',
              defaultCategory: 'news',
              requireAiKeyword: true,
              maxItems: 6,
            },
            startedAt
          );
        } catch {
          return [];
        }
      })(),

      // 5. Hacker News live LLM discussions
      (async (): Promise<NewsItemRecord[]> => {
        try {
          const r = await fetchWithTimeout(
            'https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>45&hitsPerPage=30&query=LLM'
          );
          if (!r.ok) return [];
          const json = (await r.json()) as {
            hits?: Array<{
              objectID: string;
              title?: string;
              url?: string;
              points?: number;
              num_comments?: number;
              created_at?: string;
            }>;
          };
          const out: NewsItemRecord[] = [];
          for (const h of json.hits || []) {
            if (out.length >= 8) break;
            const title = (h.title || '').trim();
            if (!title || !AI_KEYWORD_RE.test(title)) continue;
            const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
            out.push({
              id: hashId(url.split('?')[0]),
              title: title.slice(0, 180),
              url,
              discussion_url: `https://news.ycombinator.com/item?id=${h.objectID}`,
              source_id: 'hacker-news',
              source_name: 'Hacker News',
              category: 'rumour',
              summary: null,
              published_at: h.created_at || startedAt,
              points: h.points ?? null,
              comments: h.num_comments ?? null,
              mentioned_labs: detectLabs(title),
              synced_at: startedAt,
            });
          }
          return out;
        } catch {
          return [];
        }
      })(),

      // 6. Hacker News live frontier AI lab discussions
      (async (): Promise<NewsItemRecord[]> => {
        try {
          const r = await fetchWithTimeout(
            'https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>55&hitsPerPage=30&query=OpenAI%20Anthropic%20Gemini%20Claude'
          );
          if (!r.ok) return [];
          const json = (await r.json()) as {
            hits?: Array<{
              objectID: string;
              title?: string;
              url?: string;
              points?: number;
              num_comments?: number;
              created_at?: string;
            }>;
          };
          const out: NewsItemRecord[] = [];
          for (const h of json.hits || []) {
            if (out.length >= 8) break;
            const title = (h.title || '').trim();
            if (!title || !AI_KEYWORD_RE.test(title)) continue;
            const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
            out.push({
              id: hashId(url.split('?')[0]),
              title: title.slice(0, 180),
              url,
              discussion_url: `https://news.ycombinator.com/item?id=${h.objectID}`,
              source_id: 'hacker-news',
              source_name: 'Hacker News',
              category: 'rumour',
              summary: null,
              published_at: h.created_at || startedAt,
              points: h.points ?? null,
              comments: h.num_comments ?? null,
              mentioned_labs: detectLabs(title),
              synced_at: startedAt,
            });
          }
          return out;
        } catch {
          return [];
        }
      })(),

      // 7. Hugging Face Daily Papers live JSON
      (async (): Promise<NewsItemRecord[]> => {
        try {
          const r = await fetchWithTimeout('https://huggingface.co/api/daily_papers?limit=10');
          if (!r.ok) return [];
          const arr = (await r.json()) as Array<{
            title?: string;
            publishedAt?: string;
            paper?: { id?: string; summary?: string; upvotes?: number };
          }>;
          const out: NewsItemRecord[] = [];
          for (const p of Array.isArray(arr) ? arr : []) {
            if (out.length >= 4) break;
            const title = (p.title || '').trim();
            const pid = p.paper?.id;
            if (!title || !pid) continue;
            const summaryRaw = (p.paper?.summary || '').replace(/\s+/g, ' ').trim();
            const summary =
              summaryRaw.length > 200
                ? `${summaryRaw.slice(0, 200).replace(/\s+\S*$/, '')}…`
                : summaryRaw;
            if (!AI_KEYWORD_RE.test(`${title} ${summary}`)) continue;
            out.push({
              id: hashId(`hf-paper-${pid}`),
              title: title.slice(0, 180),
              url: `https://huggingface.co/papers/${pid}`,
              discussion_url: null,
              source_id: 'huggingface',
              source_name: 'Hugging Face Papers',
              category: 'official',
              summary: summary || null,
              published_at: p.publishedAt || startedAt,
              points: p.paper?.upvotes ?? null,
              comments: null,
              mentioned_labs: detectLabs(`${title} ${summary}`),
              synced_at: startedAt,
            });
          }
          return out;
        } catch {
          return [];
        }
      })(),
    ]);

  const liveNewsBatch = [
    ...googleNewsRes,
    ...simonNewsRes,
    ...hnLlmRes,
    ...hnLabsRes,
    ...hfPapersRes,
  ];
  const liveNewsFeedsOk = [
    googleNewsRes.length > 0,
    simonNewsRes.length > 0,
    hnLlmRes.length > 0 || hnLabsRes.length > 0,
    hfPapersRes.length > 0,
  ].filter(Boolean).length;

  sourceStatuses.push({
    id: 'ai_news_live',
    name: 'Daily AI News & Frontier Signals (Live Browser)',
    url: 'https://hn.algolia.com/api/v1/search_by_date',
    status: liveNewsBatch.length > 0 ? 'ok' : 'skipped',
    records: liveNewsBatch.length,
    duration_ms: Date.now() - startMs,
    note:
      liveNewsBatch.length > 0
        ? `${liveNewsBatch.length} live stories merged from ${liveNewsFeedsOk} CORS feeds + scheduled snapshot`
        : 'Kept scheduled snapshot stories',
  });

  // Merge live models onto baseline
  const syncedAt = new Date().toISOString();
  const modelMap = new Map<string, ModelRecord>();
  const keyLookup = new Map<string, string>();
  for (const m of baseline.models) {
    modelMap.set(m.id, { ...m });
    keyLookup.set(normKey(m.id), m.id);
    keyLookup.set(normKey(m.name), m.id);
  }

  let newModelsAdded = 0;
  let modelsUpdated = 0;

  if (lpRes?.models) {
    for (const raw of lpRes.models) {
      if (raw.kind !== 'text' && !(raw.aa && raw.aa.idx != null)) continue;
      const existingId =
        (modelMap.has(raw.id) ? raw.id : null) ||
        keyLookup.get(normKey(raw.id)) ||
        keyLookup.get(normKey(raw.name));

      const ref = raw.official || raw.reference;
      const pIn = ref?.input ?? null;
      const pOut = ref?.output ?? null;
      const pBlended = raw.blendedOfficial ?? raw.blendedRef ?? computeBlended(pIn, pOut);

      if (existingId) {
        const cur = modelMap.get(existingId)!;
        const aa = cur.aa_variants?.length ? undefined : raw.aa;
        const nextIntel = aa?.idx ?? cur.intelligence_index;
        const nextSpeed = aa?.speed ?? cur.speed_tps;
        const nextPrice = pBlended ?? cur.price_blended;
        if (
          nextIntel !== cur.intelligence_index ||
          nextSpeed !== cur.speed_tps ||
          nextPrice !== cur.price_blended
        ) {
          modelsUpdated++;
        }
        cur.intelligence_index = nextIntel;
        cur.coding_index = aa?.coding ?? cur.coding_index;
        cur.agentic_index = aa?.agentic ?? cur.agentic_index;
        if (aa?.indices) cur.capability_indices = { ...cur.capability_indices, ...aa.indices };
        if (aa?.evals) cur.evals = { ...cur.evals, ...aa.evals };
        cur.speed_tps = nextSpeed;
        cur.ttft_sec = aa?.ttft ?? cur.ttft_sec;
        cur.task_cost_usd = aa?.taskCost ?? cur.task_cost_usd;
        cur.price_input = pIn ?? cur.price_input;
        cur.price_output = pOut ?? cur.price_output;
        cur.price_cache_read = ref?.cacheRead ?? cur.price_cache_read;
        cur.price_cache_write = ref?.cacheWrite ?? cur.price_cache_write;
        cur.price_blended = nextPrice;
        cur.price_blended_min = raw.blendedTrusted ?? raw.blendedMin ?? cur.price_blended_min;
        cur.host_count = Math.max(cur.host_count, raw.hostCount || 0);
        cur.synced_at = syncedAt;
      } else {
        const lab = (raw.lab || raw.id.split('/')[0] || 'unknown').toLowerCase();
        const fresh: ModelRecord = {
          id: raw.id,
          slug: raw.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          name: raw.name,
          lab,
          family: null,
          description: null,
          kind: raw.kind || 'text',
          status: raw.status || 'active',
          open_weights: Boolean(raw.openWeights),
          reasoning: Boolean(raw.capabilities?.reasoning),
          reasoning_efforts: [],
          tool_call: Boolean(raw.capabilities?.toolCall),
          structured_output: Boolean(raw.capabilities?.structured),
          context_window: raw.context ?? null,
          max_output: raw.outputLimit ?? null,
          knowledge_cutoff: null,
          input_modalities: raw.inputModalities?.length ? raw.inputModalities : ['text'],
          output_modalities: raw.outputModalities?.length ? raw.outputModalities : ['text'],
          release_date: raw.releaseDate || null,
          last_updated: raw.lastUpdated || null,
          openrouter_id: null,
          huggingface_id: null,
          intelligence_index: raw.aa?.idx ?? null,
          coding_index: raw.aa?.coding ?? null,
          agentic_index: raw.aa?.agentic ?? null,
          capability_indices: raw.aa?.indices || {},
          evals: raw.aa?.evals || {},
          speed_tps: raw.aa?.speed ?? null,
          ttft_sec: raw.aa?.ttft ?? null,
          task_cost_usd: raw.aa?.taskCost ?? null,
          price_input: pIn,
          price_output: pOut,
          price_cache_read: ref?.cacheRead ?? null,
          price_cache_write: ref?.cacheWrite ?? null,
          price_blended: pBlended,
          price_blended_min: raw.blendedTrusted ?? raw.blendedMin ?? pBlended,
          cheapest_provider: raw.cheapest?.provider || null,
          official_provider: ref?.provider || null,
          price_spread: raw.spread ?? null,
          host_count: raw.hostCount || 0,
          usage_rank: raw.usage?.rank ?? null,
          usage_share: raw.usage?.share ?? null,
          usage_tokens: raw.usage?.tokens ?? null,
          sources: ['llmpricing-live'],
          first_seen_at: syncedAt,
          synced_at: syncedAt,
        };
        modelMap.set(fresh.id, fresh);
        keyLookup.set(normKey(fresh.id), fresh.id);
        keyLookup.set(normKey(fresh.name), fresh.id);
        newModelsAdded++;
      }
    }
  }

  if (orRes) {
    for (const orm of orRes) {
      const existingId =
        keyLookup.get(normKey(orm.id)) ||
        (orm.canonical_slug ? keyLookup.get(normKey(orm.canonical_slug)) : undefined) ||
        (orm.name ? keyLookup.get(normKey(orm.name)) : undefined);
      if (!existingId) continue;
      const cur = modelMap.get(existingId)!;
      if (!cur.openrouter_id) cur.openrouter_id = orm.id;
      if (!cur.context_window && orm.context_length) cur.context_window = orm.context_length;
      const pIn = parsePerMillion(orm.pricing?.prompt);
      const pOut = parsePerMillion(orm.pricing?.completion);
      if (cur.price_input == null && pIn != null) cur.price_input = pIn;
      if (cur.price_output == null && pOut != null) cur.price_output = pOut;
      if (cur.price_blended == null && pIn != null && pOut != null) {
        cur.price_blended = computeBlended(pIn, pOut);
      }
    }
  }

  const mergedModels = Array.from(modelMap.values()).sort(
    (a, b) =>
      (b.intelligence_index ?? -1) - (a.intelligence_index ?? -1) || b.host_count - a.host_count
  );

  const labMap = new Map<string, { lab: string; count: number; max_intel: number | null }>();
  for (const m of mergedModels) {
    const cur = labMap.get(m.lab) || { lab: m.lab, count: 0, max_intel: null };
    cur.count++;
    if (m.intelligence_index != null && (cur.max_intel == null || m.intelligence_index > cur.max_intel)) {
      cur.max_intel = m.intelligence_index;
    }
    labMap.set(m.lab, cur);
  }
  const labs = Array.from(labMap.values()).sort(
    (a, b) => (b.max_intel ?? -1) - (a.max_intel ?? -1) || b.count - a.count
  );

  // Merge live news stories atop baseline snapshot (prefer live stories for updated HN points/recency)
  const newsByTitle = new Map<string, NewsItemRecord>();
  const baselineTitles = new Set<string>();
  for (const item of baseline.news.data) {
    const tk = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48);
    baselineTitles.add(tk);
    newsByTitle.set(tk, item);
  }
  let newStoriesAdded = 0;
  for (const item of liveNewsBatch) {
    const tk = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48);
    if (!baselineTitles.has(tk)) newStoriesAdded++;
    newsByTitle.set(tk, item);
  }
  const mergedNewsList = Array.from(newsByTitle.values())
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, 75);

  const mergedNews: NewsResponse = {
    count: mergedNewsList.length,
    counts_by_category: {
      all: mergedNewsList.length,
      official: mergedNewsList.filter((n) => n.category === 'official').length,
      news: mergedNewsList.filter((n) => n.category === 'news').length,
      rumour: mergedNewsList.filter((n) => n.category === 'rumour').length,
    },
    data: mergedNewsList,
  };

  // Combine live browser source statuses + scheduled snapshot note
  const prevStatuses = baseline.health.last_sync?.source_statuses || [];
  const combinedStatuses: SourceStatus[] = [
    ...sourceStatuses,
    ...prevStatuses
      .filter((s) => !sourceStatuses.some((ns) => ns.id === s.id))
      .map((s) => ({
        ...s,
        note: s.note ? `${s.note} (from scheduled bundle)` : 'From scheduled bundle',
      })),
  ];

  const liveSourcesOk = sourceStatuses.filter((s) => s.status === 'ok').length;
  const durationMs = Date.now() - startMs;

  const liveRun: SyncRunRecord = {
    id: (baseline.health.last_sync?.id || 0) + 1,
    started_at: startedAt,
    completed_at: syncedAt,
    trigger: 'browser-live',
    status: liveSourcesOk > 0 ? 'success' : 'partial',
    models_synced: mergedModels.length,
    providers_synced: baseline.health.counts.total_providers,
    endpoints_synced: baseline.health.counts.total_endpoints,
    changes_detected: newModelsAdded + modelsUpdated + newStoriesAdded,
    duration_ms: durationMs,
    source_statuses: combinedStatuses,
    error_message: liveSourcesOk === 0 ? 'Upstream live feeds were unreachable from this network; reloaded latest static bundle.' : null,
  };

  const mergedHealth: HealthResponse = {
    ...baseline.health,
    syncing: false,
    counts: {
      ...baseline.health.counts,
      total_models: mergedModels.length,
      benchmarked_models: mergedModels.filter((m) => m.intelligence_index != null).length,
      open_weights_models: mergedModels.filter((m) => m.open_weights).length,
      news_count: mergedNews.count,
    },
    last_sync: liveRun,
  };

  return {
    run: liveRun,
    models: mergedModels,
    labs,
    news: mergedNews,
    health: mergedHealth,
    liveSourcesOk,
    newModelsAdded,
    modelsUpdated,
    newStoriesAdded,
  };
}
