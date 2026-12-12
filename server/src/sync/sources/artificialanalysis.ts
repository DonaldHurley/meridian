import { fetchJsonWithTimeout } from '../normalize.js';

export interface AaDirectModel {
  id: string;
  name: string;
  slug: string;
  release_date?: string | null;
  model_creator?: {
    id: string;
    name: string;
    color?: string;
  };
  evaluations?: {
    artificial_analysis_intelligence_index?: number | null;
    artificial_analysis_coding_index?: number | null;
    artificial_analysis_agentic_index?: number | null;
    artificial_analysis_finance_and_accounting_index?: number | null;
    artificial_analysis_strategy_and_ops_index?: number | null;
    artificial_analysis_legal_index?: number | null;
    artificial_analysis_healthcare_and_medical_index?: number | null;
    artificial_analysis_engineering_index?: number | null;
    artificial_analysis_economics_index?: number | null;
    [key: string]: number | null | undefined;
  };
  artificial_analysis_intelligence_index_cost?: {
    total_cost?: number | null;
    cost_per_task?: {
      total_cost?: number | null;
    };
  };
  pricing?: {
    price_1m_input_tokens?: number | null;
    price_1m_output_tokens?: number | null;
    price_1m_cache_hit_tokens?: number | null;
    price_1m_cache_write_tokens?: number | null;
    price_1m_blended_3_to_1?: number | null;
  };
  performance?: {
    median_output_tokens_per_second?: number | null;
    median_time_to_first_token_seconds?: number | null;
    median_time_to_first_answer_token_seconds?: number | null;
  };
  performance_v3?: {
    mean_output_tokens_per_second?: number | null;
    mean_time_to_first_token_seconds?: number | null;
    mean_time_to_first_answer_token_seconds?: number | null;
  };
}

/**
 * Optional direct connector to Artificial Analysis official Free/Pro Data API v2.
 * Enabled automatically when the user configures an x-api-key in Settings or env.
 */
export async function fetchArtificialAnalysisDirect(apiKey: string): Promise<AaDirectModel[]> {
  const all: AaDirectModel[] = [];
  let page = 1;
  let hasMore = true;

  const seen = new Set<string>();
  while (hasMore) {
    const resp = await fetchJsonWithTimeout<{
      data?: AaDirectModel[];
      pagination?: { has_more?: boolean };
    }>(
      `https://artificialanalysis.ai/api/v2/language/models/free?page=${page}`,
      {
        headers: {
          'x-api-key': apiKey,
        },
      },
      15000
    );
    if (!Array.isArray(resp.data)) throw new Error('Unexpected AA API response');
    const fresh = resp.data.filter(row=>!seen.has(row.id));
    if (resp.pagination?.has_more && !fresh.length) throw new Error('AA API pagination stalled');
    for (const row of fresh) seen.add(row.id);
    all.push(...fresh);
    hasMore = Boolean(resp.pagination?.has_more);
    page += 1;
  }

  return all;
}
