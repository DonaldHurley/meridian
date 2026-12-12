import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export const leaderboardUrl = 'https://artificialanalysis.ai/leaderboards/models';
export interface Release {
  slug: string;
  name: string;
  deprecated: boolean;
  creator: { slug: string };
  releaseDate: string | null;
  modelNames: string[];
}
export interface BoardRow {
  id: string;
  release: { slug: string; name: string };
  name: string;
  suffix: string | null;
  isOpenWeights: boolean;
  isReasoning: boolean;
  intelligenceIndex: number | null;
  scores?: Record<string, number>;
  capabilities?: Record<string, number>;
  price1mInputTokens?: number;
  price1mOutputTokens?: number;
  cacheHitPrice?: number;
  cacheWritePrice?: number;
  contextWindowTokens?: number;
  outputSpeed?: number;
  timeToFirstToken?: number;
  intelligenceIndexTimePerTask?: number;
  intelligenceIndexCostPerTask?: number | { cost?: { total?: number } };
  omniscience?: number;
  [key: string]: unknown;
}

// Read only serialized data shipped with the public page. Never execute page scripts.
export function pageData(html: string): string {
  const parts: string[] = [];
  for (const match of html.matchAll(
    /<script[^>]*>self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)<\/script>/g,
  )) {
    parts.push(JSON.parse(match[1]));
  }
  return parts.join('');
}

export function readArray<T>(data: string, field: string): T[] {
  const marker = '"' + field + '":[';
  const offset = data.indexOf(marker);
  if (offset < 0) throw new Error('Missing AA field ' + field);
  const start = offset + marker.length - 1;
  let depth = 0,
    quoted = false;
  for (let i = start; i < data.length; i++) {
    const c = data[i];
    if (quoted && c === '\\') {
      i++;
      continue;
    }
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '[') depth++;
    if (c === ']' && --depth === 0) return JSON.parse(data.slice(start, i + 1));
  }
  throw new Error('Incomplete AA field ' + field);
}

async function getPage(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('AA HTTP ' + response.status);
  return pageData(await response.text());
}

function validRow(row: BoardRow) {
  return (
    typeof row?.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.release?.slug === 'string' &&
    (row.intelligenceIndex === null || Number.isFinite(row.intelligenceIndex))
  );
}

export async function fetchLeaderboard(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const latest = path.join(dir, '_leaderboard.txt');
  let data: string;
  let cachedBoard = false;
  try {
    data = await getPage(leaderboardUrl);
    if (
      !readArray<BoardRow>(data, 'initialModels').some(
        (r) => validRow(r) && r.intelligenceIndex != null,
      ) ||
      !readArray<Release>(data, 'releases').length
    )
      throw new Error('Invalid AA leaderboard');
    fs.writeFileSync(latest, data);
  } catch (error) {
    if (!fs.existsSync(latest)) throw error;
    data = fs.readFileSync(latest, 'utf8');
    cachedBoard = true;
  }
  const releases = readArray<Release>(data, 'releases').filter(
    (r) => /^[a-z0-9][a-z0-9.-]*$/i.test(r.slug) && r.creator?.slug,
  );
  const rows = readArray<BoardRow>(data, 'initialModels').filter(validRow);
  if (!releases.length || !rows.some((r) => r.intelligenceIndex != null))
    throw new Error('Empty AA leaderboard');
  // Refresh active measurements each run. Profile pages supplement these
  // rows with capability indices and evaluations for retired releases.
  const profiles: BoardRow[] = [];
  const archive = [...releases];
  const missing: string[] = [];
  let stale = 0;
  let stopped = false;
  async function loadArchive() {
    while (archive.length) {
      const item = archive.shift()!;
      const file = path.join(dir, item.slug + '.json');
      let cached: BoardRow[] = [];
      try {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        cached = saved.rows.filter((r: BoardRow) => validRow(r) && r.release.slug === item.slug);
        if (
          cached.length &&
          Date.now() - saved.time < (item.deprecated ? 30 : 7) * 86400000 &&
          saved.names === JSON.stringify(item.modelNames)
        ) {
          profiles.push(...cached);
          continue;
        }
      } catch {
        /* First sync or unreadable cache. */
      }
      try {
        if (stopped) throw new Error('Paused');
        await delay(300);
        const page = await getPage('https://artificialanalysis.ai/models/' + item.slug);
        const variants = readArray<BoardRow>(page, 'initialModels').filter(
          (r) => validRow(r) && r.release.slug === item.slug,
        );
        if (!variants.length) throw new Error('Missing release');
        fs.writeFileSync(
          file,
          JSON.stringify({ time: Date.now(), names: JSON.stringify(item.modelNames), rows: variants }),
        );
        profiles.push(...variants);
      } catch (e) {
        if (/HTTP (429|403)/.test(String(e))) stopped = true;
        if (cached.length) {
          profiles.push(...cached);
          stale++;
        } else missing.push(item.slug);
      }
    }
  }
  await Promise.all([loadArchive(), loadArchive(), loadArchive()]);
  const combined = new Map(profiles.map((row) => [row.id, row]));
  for (const row of rows) combined.set(row.id, { ...combined.get(row.id), ...row });
  return {
    cachedBoard,
    releases,
    rows: [...combined.values()].sort((a, b) => a.id.localeCompare(b.id)),
    missing,
    stale,
  };
}
