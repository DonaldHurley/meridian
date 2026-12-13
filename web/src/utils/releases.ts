import type { ModelRecord } from '../types';

export function recentReleases(models: ModelRecord[]) {
  return models
    .filter(
      (m) =>
        m.release_date &&
        m.status !== 'deprecated' &&
        m.kind === 'text' &&
        m.host_count >= 2 &&
        m.price_input != null &&
        m.price_output != null,
    )
    .sort((a, b) => b.release_date!.localeCompare(a.release_date!) || b.host_count - a.host_count)
    .slice(0, 5);
}

export function matchesModel(m: ModelRecord, query: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[-‐‑–_\s]+/g, '');
  return normalize(m.name + ' ' + m.id + ' ' + (m.slug ?? '') + ' ' + m.lab).includes(
    normalize(query),
  );
}

export function tokenCost(model: ModelRecord, millions: number, outputPercent: number) {
  const { price_input, price_output } = model;
  if (price_input == null || price_output == null) return null;
  return (millions * ((100 - outputPercent) * price_input + outputPercent * price_output)) / 100;
}
