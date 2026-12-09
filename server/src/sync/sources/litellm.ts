import { fetchJsonWithTimeout } from '../normalize.js';

export interface LiteLlmEntry {
  litellm_provider?: string;
  mode?: string;
  max_tokens?: number;
  max_input_tokens?: number;
  max_output_tokens?: number;
  input_cost_per_token?: number;
  output_cost_per_token?: number;
  cache_read_input_token_cost?: number;
  cache_creation_input_token_cost?: number;
  supports_function_calling?: boolean;
  supports_vision?: boolean;
  supports_reasoning?: boolean;
  supports_response_schema?: boolean;
}

export type LiteLlmCatalog = Record<string, LiteLlmEntry>;

export async function fetchLiteLlmSource(): Promise<LiteLlmCatalog> {
  return fetchJsonWithTimeout<LiteLlmCatalog>(
    'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
    {},
    20000
  );
}
