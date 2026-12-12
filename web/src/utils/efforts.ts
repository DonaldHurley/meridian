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

export function resolveSelections(ids: string[], models: ModelRecord[]) {
  const index = new Map<string, string>();
  for (const model of models) {
    index.set(model.id, selectionId(model));
    for (const variant of model.aa_variants ?? [])
      index.set('effort:' + variant.id, 'effort:' + variant.id);
  }
  return [...new Set(ids.flatMap((id) => (index.has(id) ? [index.get(id)!] : [])))];
}
