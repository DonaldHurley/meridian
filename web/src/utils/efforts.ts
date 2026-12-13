import type { AaVariant, ModelRecord } from '../types';

export function selectionId(model: ModelRecord) {
  const id = model.aa_selected ?? model.aa_variants?.[0]?.id;
  return id ? 'effort:' + id : model.id;
}

export function withEffort(model: ModelRecord, variant: AaVariant): ModelRecord {
  // The slug still resolves to the underlying catalogue entry and its provider quotes.
  return { ...model, ...variant, id: 'effort:' + variant.id, aa_selected: variant.id };
}

export function configurations(models: ModelRecord[]) {
  return models.flatMap((m) =>
    m.aa_variants?.length ? m.aa_variants.map((v) => withEffort(m, v)) : [m],
  );
}

export type EffortBucket =
  | 'max'
  | 'xhigh'
  | 'high'
  | 'medium'
  | 'low'
  | 'reasoning'
  | 'non-reasoning'
  | 'default';

export const EFFORT_BUCKETS: ReadonlyArray<{ id: EffortBucket; label: string }> = [
  { id: 'max', label: 'Max' },
  { id: 'xhigh', label: 'Xhigh' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'non-reasoning', label: 'Non-reasoning' },
  { id: 'default', label: 'Default' },
];

export function effortLabel(model: ModelRecord): string | null {
  const raw =
    model.effort ??
    (model.aa_selected
      ? model.aa_variants?.find((v) => v.id === model.aa_selected)?.effort
      : model.aa_variants?.[0]?.effort);
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /^default$/i.test(trimmed)) return null;
  return trimmed;
}

export function shortEffortLabel(effort: string): string {
  const trimmed = effort.trim().replace(/,\s*Default Fallback$/i, '').trim();
  if (trimmed === 'max') return 'Max';
  return trimmed;
}

export function baseModelName(model: ModelRecord): string {
  const effort = effortLabel(model);
  if (effort && model.name.endsWith(` (${effort})`)) {
    return model.name.slice(0, -(effort.length + 3));
  }
  return model.name;
}

export function compactDisplayName(model: ModelRecord): string {
  const effort = effortLabel(model);
  if (!effort) return model.name;
  return `${baseModelName(model)} (${shortEffortLabel(effort)})`;
}

export function classifyEffort(input: ModelRecord | string | null | undefined): EffortBucket {
  const raw =
    typeof input === 'string' || input == null ? (input ?? null) : effortLabel(input);
  if (!raw) return 'default';
  const trimmed = raw.trim();
  if (!trimmed || /^default$/i.test(trimmed)) return 'default';
  if (/\bnon[- ]?reasoning\b/i.test(trimmed)) return 'non-reasoning';
  if (/\bxhigh\b/i.test(trimmed)) return 'xhigh';
  if (/\b(max|persistent)\b/i.test(trimmed)) return 'max';
  if (/\bhigh\b/i.test(trimmed)) return 'high';
  if (/\bmedium\b/i.test(trimmed)) return 'medium';
  if (/\b(low|minimal)\b/i.test(trimmed)) return 'low';
  if (/\breasoning\b/i.test(trimmed)) return 'reasoning';
  return 'default';
}

export function filterByEfforts(
  models: ModelRecord[],
  efforts: EffortBucket[],
): ModelRecord[] {
  if (efforts.length === 0) return models;
  return models.filter((m) => efforts.includes(classifyEffort(m)));
}

export function resolveSelections(ids: string[], models: ModelRecord[]) {
  const index = new Map<string, string>();
  for (const model of models) {
    index.set(model.id, selectionId(model));
    for (const variant of model.aa_variants ?? [])
      index.set('effort:' + variant.id, 'effort:' + variant.id);
  }
  return [...new Set(ids.flatMap((id) => (index.has(id) ? [index.get(id)!] : [])))];
}
