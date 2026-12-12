export function comparisonHash(ids: string[]) {
  const params = new URLSearchParams();
  for (const id of ids) params.append('model', id);
  return params.size ? '#compare?' + params.toString() : '#compare';
}

export function readShortlist(hash: string) {
  if (!hash.startsWith('#compare?')) return [];
  const ids = new URLSearchParams(hash.slice('#compare?'.length)).getAll('model');
  return [...new Set(ids.filter(Boolean))].slice(0, 4);
}
