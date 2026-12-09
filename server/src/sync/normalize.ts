export function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^models\//, '')
    .replace(/:free$|:beta$|:extended$|:nitro$|:floor$|:thinking$/, '')
    .replace(/[._\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const LAB_ALIASES: Record<string, string> = {
  'x-ai': 'xai',
  'x.ai': 'xai',
  'z-ai': 'zhipuai',
  'zai': 'zhipuai',
  'zhipu': 'zhipuai',
  'zhipuai': 'zhipuai',
  'meta-llama': 'meta',
  'meta': 'meta',
  'qwen': 'alibaba',
  'alibaba': 'alibaba',
  'alibaba-cn': 'alibaba',
  'alibabacloud': 'alibaba',
  'mistralai': 'mistral',
  'mistral': 'mistral',
  'moonshotai': 'moonshotai',
  'moonshot': 'moonshotai',
  'kimi': 'moonshotai',
  'google': 'google',
  'gemini': 'google',
  'anthropic': 'anthropic',
  'openai': 'openai',
  'deepseek': 'deepseek',
  'minimax': 'minimax',
  'cohere': 'cohere',
  'amazon': 'amazon',
  'nvidia': 'nvidia',
  'microsoft': 'microsoft',
  'stepfun': 'stepfun',
  'tencent': 'tencent',
  'baidu': 'baidu',
  'bytedance': 'bytedance',
  'bytedance-seed': 'bytedance',
  'perplexity': 'perplexity',
  'ai21': 'ai21',
  'inflection': 'inflection',
  'nousresearch': 'nousresearch',
  'allenai': 'allenai',
  'ibm-granite': 'ibm',
  'ibm': 'ibm',
  'xiaomi': 'xiaomi',
  'meituan': 'meituan',
  'inclusionai': 'inclusionai',
  'liquid': 'liquid',
  'arcee-ai': 'arcee',
  'rekaai': 'reka',
  'upstage': 'upstage',
  '01-ai': '01-ai',
  'inception': 'inception',
  'reflection': 'reflection',
};

export function normalizeLab(rawLab: string): string {
  const lower = rawLab.toLowerCase().trim();
  return LAB_ALIASES[lower] || lower;
}

export function buildSlug(id: string): string {
  return id
    .toLowerCase()
    .replace(/\//g, '--')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Standard 3:1 input:output blended price per 1M tokens (same convention as Artificial Analysis).
 */
export function computeBlendedPrice(input: number | null, output: number | null): number | null {
  if (input == null || output == null || !Number.isFinite(input) || !Number.isFinite(output)) {
    return null;
  }
  return Number(((3 * input + output) / 4).toFixed(4));
}

export function normalizeProviderId(rawId: string): string {
  const base = rawId
    .toLowerCase()
    .trim()
    .split('/')[0]
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const aliases: Record<string, string> = {
    'google-ai-studio': 'google',
    'google-vertex-anthropic': 'google-vertex',
    'claude-on-aws': 'amazon-bedrock',
    'claude-on-vertex': 'google-vertex',
    'aws-bedrock': 'amazon-bedrock',
    'bedrock': 'amazon-bedrock',
    'vertex': 'google-vertex',
    'together': 'togetherai',
    'fireworks': 'fireworks-ai',
    'x-ai': 'xai',
    'z-ai': 'zai',
    'alibaba-cloud': 'alibaba',
  };
  return aliases[base] || base;
}

export function classifyProviderTier(providerId: string, providedTier?: string): string {
  if (providedTier) {
    if (providedTier === 'first-party') return 'lab';
    return providedTier;
  }
  const id = normalizeProviderId(providerId);
  const labs = new Set([
    'openai',
    'anthropic',
    'google',
    'deepseek',
    'xai',
    'mistral',
    'cohere',
    'minimax',
    'zai',
    'zhipuai',
    'moonshotai',
    'alibaba',
    'alibaba-cn',
    'stepfun',
    'perplexity',
    'ai21',
    'upstage',
    'xiaomi',
    'inception',
  ]);
  const cloud = new Set([
    'amazon-bedrock',
    'google-vertex',
    'azure',
    'azure-cognitive-services',
    'cloudflare-workers-ai',
    'cloudflare-ai-gateway',
    'github-models',
    'databricks',
    'snowflake',
    'oracle',
    'ibm',
    'digitalocean',
    'ovhcloud',
    'scaleway',
  ]);
  const gateway = new Set([
    'openrouter',
    'vercel',
    'helicone',
    'portkey',
    'requesty',
    'aimlapi',
    'edenai',
    'nano-gpt',
    'poe',
    'zenmux',
    'opencode',
    'kilo',
    'fastrouter',
  ]);
  if (labs.has(id)) return 'lab';
  if (cloud.has(id)) return 'cloud';
  if (gateway.has(id)) return 'gateway';
  return 'inference';
}

export function deriveCodingIndex(
  directCoding: number | null | undefined,
  evals: Record<string, number>
): number | null {
  if (directCoding != null && Number.isFinite(directCoding)) {
    return Math.round(directCoding * 10) / 10;
  }
  const codingKeys = [
    'frontiercode-2-0',
    'frontiercode',
    'terminalbench-4-0',
    'terminalbench-2-1',
    'scicode',
    'livecodebench',
  ];
  const vals: number[] = [];
  for (const k of codingKeys) {
    const v = evals[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      vals.push(v <= 1 ? v * 100 : v);
    }
  }
  if (vals.length === 0) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.round(avg * 10) / 10;
}

export function deriveAgenticIndex(
  directAgentic: number | null | undefined,
  evals: Record<string, number>
): number | null {
  if (directAgentic != null && Number.isFinite(directAgentic)) {
    return Math.round(directAgentic * 10) / 10;
  }
  const agentKeys = [
    'automationbench-aa',
    'terminalbench-4-0',
    'aa-analyst-agent',
    'enterprise-ops-gym-aa',
    'itbench-aa',
    'tau3-banking',
    'tau2-bench',
  ];
  const vals: number[] = [];
  for (const k of agentKeys) {
    const v = evals[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      vals.push(v <= 1 ? v * 100 : v);
    }
  }
  if (vals.length === 0) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.round(avg * 10) / 10;
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Meridian-AI-Benchmarks/1.0 (+https://github.com/meridian)',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
