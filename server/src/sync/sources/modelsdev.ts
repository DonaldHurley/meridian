import { fetchJsonWithTimeout } from '../normalize.js';

export interface ModelsDevModel {
  id: string;
  name: string;
  description?: string;
  family?: string;
  attachment?: boolean;
  reasoning?: boolean;
  reasoning_options?: Array<{ type: string; values?: string[] }>;
  tool_call?: boolean;
  structured_output?: boolean;
  knowledge?: string;
  release_date?: string;
  last_updated?: string;
  modalities?: {
    input?: string[];
    output?: string[];
  };
  open_weights?: boolean;
  limit?: {
    context?: number;
    output?: number;
  };
  cost?: {
    input?: number;
    output?: number;
    cache_read?: number;
    cache_write?: number;
  };
  canonical_model_id?: string;
}

export interface ModelsDevProvider {
  id: string;
  name: string;
  api?: string;
  doc?: string;
  npm?: string;
  models: Record<string, ModelsDevModel>;
}

export type ModelsDevCatalog = Record<string, ModelsDevProvider>;

export async function fetchModelsDevSource(): Promise<ModelsDevCatalog> {
  return fetchJsonWithTimeout<ModelsDevCatalog>('https://models.dev/api.json', {}, 25000);
}
