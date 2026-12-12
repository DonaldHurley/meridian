import type { AaVariant, ModelRecord } from '../types.js';
import type { AaDirectModel } from './sources/artificialanalysis.js';
import type { BoardRow, Release, fetchLeaderboard } from './sources/leaderboard.js';
import {
  buildSlug,
  computeBlendedPrice,
  deriveAgenticIndex,
  deriveCodingIndex,
  normalizeLab,
} from './normalize.js';

type Mutable = Omit<ModelRecord, 'sources' | 'first_seen_at' | 'synced_at'> & { sources: Set<string> };
type Board = Awaited<ReturnType<typeof fetchLeaderboard>>;
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
const metrics: Record<string, string> = {
  progressIndex: 'aa-progress',
  code2videoElo: 'code2video-aa',
  omniscience: 'omniscience',
  omniscienceAccuracy: 'omniscience-accuracy',
  harveyLab: 'harvey-lab-aa',
  gdpPdfAllPass: 'gdp-pdf',
  gdpval: 'gdpval-aa-normalized',
  itBenchSre: 'itbench-aa',
  tau2: 'tau2-bench',
  tauBanking: 'tau3-banking',
  terminalBench21: 'terminalbench-2-1',
  terminalBench40: 'terminalbench-4-0',
  terminalBench41: 'terminalbench-4-1',
  frontierCode: 'frontiercode',
  frontierCode20: 'frontiercode-2-0',
  terminalBenchScience: 'terminal-bench-science',
  healthbench: 'healthbench',
  healthbenchProfessional: 'healthbench-professional',
  hleDiamond: 'hle-diamond',
  critptAgenticHard: 'critpt-v2-hard',
  scicode: 'scicode',
  lcr: 'artificial-analysis-long-context-reasoning',
  ifbench: 'ifbench',
  hle: 'humanitys-last-exam',
  gpqa: 'gpqa-diamond',
  critpt: 'critpt',
  mmmuPro: 'mmmu-pro',
  livecodebench: 'livecodebench',
  aime25: 'aime-2025',
  analystAgent: 'aa-analyst-agent',
  automationBenchPartialScore: 'automationbench-aa',
  enterpriseOpsGym: 'enterprise-ops-gym-aa',
  mlcrOverall: 'mlcr-aa',
  aa3dElo: 'aa-3d',
  vials: 'vials',
  mkaClimbWsr: 'mka-climb-wsr',
  frontierphysics: 'frontierphysics',
  calendarbench: 'calendarbench',
  apexAgents: 'apex-agents',
  terminalbenchHard: 'terminalbench-hard',
};

export function variant(row: BoardRow, api?: AaDirectModel): AaVariant {
  const ev = api?.evaluations;
  const evals: Record<string, number> = {};
  for (const [field, value] of Object.entries(ev ?? {})) {
    if (!field.startsWith('artificial_analysis_') && number(value) != null)
      evals[field.replaceAll('_', '-')] = value!;
  }
  for (const [field, label] of Object.entries(metrics)) {
    const value = number(row[field]);
    if (value != null) evals[label] = value;
  }
  const briefcase = number((row.briefcaseBreakdown as { overall?: { elo?: number } })?.overall?.elo);
  if (briefcase != null) evals['aa-briefcase'] = briefcase;
  const hallucination = number(row.omniscienceHallucinationRate);
  if (hallucination != null) evals['omniscience-non-hallucination'] = 1 - hallucination;
  for (const [field, value] of Object.entries(row.scores ?? {}))
    if (number(value) != null) evals[field] = value;
  const caps: Record<string, number> = {};
  for (const field of [
    'economics',
    'engineering',
    'legal',
    'financeAndAccounting',
    'healthcareAndMedical',
    'strategyAndOps',
  ]) {
    const label = field.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
    const value =
      number(ev?.['artificial_analysis_' + label + '_index']) ?? number(row.capabilities?.[field]);
    if (value != null) caps[label] = value;
  }
  const cost = row.intelligenceIndexCostPerTask;
  return {
    id: row.id,
    release_slug: row.release.slug,
    name: row.name,
    effort: row.suffix || 'Default',
    intelligence_index:
      number(ev?.artificial_analysis_intelligence_index) ?? number(row.intelligenceIndex),
    coding_index: deriveCodingIndex(ev?.artificial_analysis_coding_index, evals),
    agentic_index: deriveAgenticIndex(ev?.artificial_analysis_agentic_index, evals),
    capability_indices: caps,
    evals,
    speed_tps: number(
      api?.performance_v3?.mean_output_tokens_per_second ??
        api?.performance?.median_output_tokens_per_second ??
        row.outputSpeed,
    ),
    ttft_sec: number(
      api?.performance_v3?.mean_time_to_first_token_seconds ??
        api?.performance?.median_time_to_first_token_seconds ??
        row.timeToFirstToken,
    ),
    task_cost_usd:
      number(api?.artificial_analysis_intelligence_index_cost?.cost_per_task?.total_cost) ??
      number(typeof cost === 'object' ? cost?.cost?.total : cost),
    task_time_sec: number(row.intelligenceIndexTimePerTask),
  };
}

function standalone(r: Release, row: BoardRow): Mutable {
  const id = 'aa/' + r.slug;
  const input = number(row.price1mInputTokens),
    output = number(row.price1mOutputTokens);
  return {
    id,
    slug: buildSlug(id),
    name: r.name,
    lab: normalizeLab(r.creator.slug),
    family: null,
    description: null,
    kind: 'text',
    status: r.deprecated ? 'deprecated' : 'active',
    open_weights: !!row.isOpenWeights,
    reasoning: !!row.isReasoning,
    reasoning_efforts: [],
    tool_call: false,
    structured_output: false,
    context_window: number(row.contextWindowTokens),
    max_output: null,
    knowledge_cutoff: null,
    input_modalities: ['text'],
    output_modalities: ['text'],
    release_date: r.releaseDate,
    last_updated: null,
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
    price_input: input,
    price_output: output,
    price_cache_read: number(row.cacheHitPrice),
    price_cache_write: number(row.cacheWritePrice),
    price_blended: computeBlendedPrice(input, output),
    price_blended_min: null,
    cheapest_provider: null,
    official_provider: null,
    price_spread: null,
    host_count: 0,
    usage_rank: null,
    usage_share: null,
    usage_tokens: null,
    sources: new Set(),
  };
}

export function applyVariants(model: Mutable, variants: AaVariant[]) {
  const top = variants[0];
  model.aa_variants = variants;
  model.sources.add('artificialanalysis-direct');
  model.intelligence_index = top.intelligence_index;
  model.task_cost_usd = top.task_cost_usd;
  model.speed_tps = top.speed_tps;
  model.ttft_sec = top.ttft_sec;
  model.evals = top.evals;
  model.coding_index = top.coding_index;
  model.agentic_index = top.agentic_index;
  model.capability_indices = top.capability_indices;
}

export function attachBenchmarks(
  models: Map<string, Mutable>,
  board: Board | null,
  api: AaDirectModel[],
) {
  const releases = new Map(board?.releases.map((r) => [r.slug, r]));
  const rows = new Map(board?.rows.map((r) => [r.id, r]));
  const byId = new Map(api.map((a) => [a.id, a]));
  const byName = new Map([...rows.values()].map((r) => [r.name.toLowerCase(), r]));
  for (const a of api) {
    if (rows.has(a.id)) continue;
    const exact = byName.get(a.name.toLowerCase());
    if (exact) {
      byId.set(exact.id, a);
      continue;
    }
    const base = a.name.replace(/ \([^()]+\)$/, '');
    const suffix = a.name
      .slice(base.length)
      .trim()
      .replace(/^\(|\)$/g, '');
    const slug =
      [...releases.values()].find((r) => r.modelNames.includes(a.name) || r.name === base)?.slug ??
      a.slug;
    if (!/^[a-z0-9][a-z0-9.-]*$/i.test(slug)) continue;
    if (!releases.has(slug))
      releases.set(slug, {
        slug,
        name: base,
        creator: { slug: key(a.model_creator?.name || 'unknown') },
        deprecated: false,
        releaseDate: a.release_date ?? null,
        modelNames: [],
      });
    rows.set(a.id, {
      id: a.id,
      release: { slug, name: base },
      name: a.name,
      suffix,
      isOpenWeights: false,
      isReasoning: !!suffix,
      intelligenceIndex: null,
      price1mInputTokens: a.pricing?.price_1m_input_tokens ?? undefined,
      price1mOutputTokens: a.pricing?.price_1m_output_tokens ?? undefined,
    });
  }
  const groups = new Map<string, BoardRow[]>();
  for (const row of rows.values()) {
    const group = groups.get(row.release.slug) ?? [];
    group.push(row);
    groups.set(row.release.slug, group);
  }
  const catalog = [...models.values()];
  const used = new Set<string>();
  // Prefer an exact provider slug before matching releases sharing a display name.
  const exactSlugs = new Set(catalog.map((m) => key(m.id.split('/').at(-1)!)));
  const ordered = [...groups].sort(
    ([a], [b]) => Number(exactSlugs.has(key(b))) - Number(exactSlugs.has(key(a))) || a.localeCompare(b),
  );
  for (const [slug, group] of ordered) {
    const release = releases.get(slug);
    if (!release) continue;
    const variants = group
      .map((r) => variant(r, byId.get(r.id)))
      .sort(
        (a, b) =>
          (b.intelligence_index ?? -1) - (a.intelligence_index ?? -1) ||
          Object.keys(b.evals).length - Object.keys(a.evals).length ||
          a.id.localeCompare(b.id),
      );
    const lab = normalizeLab(release.creator.slug);
    const candidates = catalog.filter(
      (m) =>
        !used.has(m.id) &&
        (key(m.name) === key(release.name) || key(m.id.split('/').at(-1)!) === key(slug)),
    );
    const sameLab = candidates.filter((m) => normalizeLab(m.lab) === lab);
    const match =
      sameLab.find((m) => key(m.id.split('/').at(-1)!) === key(slug)) ??
      (sameLab.length === 1
        ? sameLab[0]
        : candidates.length === 1 && key(candidates[0].name) === key(release.name)
          ? candidates[0]
          : null);
    const model = match ?? standalone(release, rows.get(variants[0].id)!);
    used.add(model.id);
    model.name = release.name;
    model.release_date ??= release.releaseDate;
    applyVariants(model, variants);
    models.set(model.id, model);
  }
}
