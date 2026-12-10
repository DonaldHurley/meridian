import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  getAllSettings,
  rowToChangelog,
  rowToEndpoint,
  rowToModel,
  rowToNewsItem,
  rowToProvider,
  rowToSyncRun,
} from './db.js';
import { runSync } from './sync/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function exportStaticSiteBundle(outDir: string) {
  fs.mkdirSync(outDir, { recursive: true });

  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM models) as total_models,
        (SELECT COUNT(*) FROM models WHERE intelligence_index IS NOT NULL) as benchmarked_models,
        (SELECT COUNT(*) FROM models WHERE open_weights = 1) as open_weights_models,
        (SELECT COUNT(*) FROM providers) as total_providers,
        (SELECT COUNT(*) FROM provider_endpoints) as total_endpoints,
        (SELECT COUNT(DISTINCT captured_at) FROM snapshots) as snapshot_count,
        (SELECT COUNT(*) FROM news_items) as news_count`
    )
    .get() as Record<string, number>;

  const syncRuns = (
    db.prepare(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 20`).all() as Array<
      Record<string, unknown>
    >
  ).map(rowToSyncRun);

  const settings = getAllSettings();
  const health = {
    status: 'ok',
    syncing: false,
    counts,
    last_sync: syncRuns[0] || null,
    scheduler: {
      enabled: settings.auto_sync_enabled !== 'false',
      interval_minutes: Number(settings.sync_interval_minutes || 360),
    },
  };

  const models = (
    db
      .prepare(
        `SELECT * FROM models
         ORDER BY
           CASE WHEN intelligence_index IS NULL THEN 1 ELSE 0 END ASC,
           intelligence_index DESC,
           host_count DESC`
      )
      .all() as Array<Record<string, unknown>>
  ).map(rowToModel);

  const labs = db
    .prepare(
      `SELECT lab, COUNT(*) as count, MAX(intelligence_index) as max_intel
       FROM models GROUP BY lab ORDER BY max_intel DESC NULLS LAST, count DESC`
    )
    .all();

  const providers = (
    db
      .prepare(`SELECT * FROM providers ORDER BY frontier_count DESC, model_count DESC LIMIT 300`)
      .all() as Array<Record<string, unknown>>
  ).map(rowToProvider);

  // Include all endpoints for benchmarked + top 120 popular models so GitHub Pages stays fast & rich
  const priorityModelIds = new Set(
    models
      .filter((m) => m.intelligence_index != null || m.host_count >= 15)
      .slice(0, 220)
      .map((m) => m.id)
  );

  const allEndpoints = (
    db
      .prepare(
        `SELECT * FROM provider_endpoints
         ORDER BY is_official DESC,
                  CASE WHEN price_blended IS NULL THEN 1 ELSE 0 END ASC,
                  price_blended ASC,
                  uptime_1d DESC NULLS LAST`
      )
      .all() as Array<Record<string, unknown>>
  ).map(rowToEndpoint);

  const byModel: Record<string, ReturnType<typeof rowToEndpoint>[]> = {};
  for (const ep of allEndpoints) {
    if (!priorityModelIds.has(ep.model_id)) continue;
    if (!byModel[ep.model_id]) byModel[ep.model_id] = [];
    if (byModel[ep.model_id].length < 40) {
      byModel[ep.model_id].push(ep);
    }
  }

  const changelog = (
    db.prepare(`SELECT * FROM changelog ORDER BY occurred_at DESC, id DESC LIMIT 60`).all() as Array<
      Record<string, unknown>
    >
  ).map(rowToChangelog);

  const newsItems = (
    db
      .prepare(`SELECT * FROM news_items ORDER BY published_at DESC LIMIT 65`)
      .all() as Array<Record<string, unknown>>
  ).map(rowToNewsItem);

  const countsByCategory = {
    all: newsItems.length,
    official: newsItems.filter((n) => n.category === 'official').length,
    news: newsItems.filter((n) => n.category === 'news').length,
    rumour: newsItems.filter((n) => n.category === 'rumour').length,
  };

  const history = db
    .prepare(
      `SELECT
         captured_at,
         COUNT(*) as tracked_models,
         MAX(intelligence_index) as top_intelligence,
         ROUND(AVG(CASE WHEN intelligence_index >= 40 THEN intelligence_index END), 2) as frontier_avg_intelligence,
         ROUND(AVG(CASE WHEN intelligence_index >= 40 AND price_blended > 0 THEN price_blended END), 3) as frontier_avg_price,
         ROUND(AVG(CASE WHEN speed_tps > 0 THEN speed_tps END), 1) as avg_speed_tps
       FROM snapshots
       GROUP BY captured_at
       ORDER BY captured_at ASC
       LIMIT 180`
    )
    .all();

  fs.writeFileSync(path.join(outDir, 'health.json'), JSON.stringify(health));
  fs.writeFileSync(
    path.join(outDir, 'models.json'),
    JSON.stringify({ count: models.length, labs, data: models })
  );
  fs.writeFileSync(
    path.join(outDir, 'providers.json'),
    JSON.stringify({ count: providers.length, data: providers })
  );
  fs.writeFileSync(path.join(outDir, 'endpoints.json'), JSON.stringify({ by_model: byModel }));
  fs.writeFileSync(
    path.join(outDir, 'changelog.json'),
    JSON.stringify({ count: changelog.length, data: changelog })
  );
  fs.writeFileSync(
    path.join(outDir, 'news.json'),
    JSON.stringify({ count: newsItems.length, counts_by_category: countsByCategory, data: newsItems })
  );
  fs.writeFileSync(path.join(outDir, 'history.json'), JSON.stringify({ data: history }));
  fs.writeFileSync(
    path.join(outDir, 'sync-runs.json'),
    JSON.stringify({ syncing: false, data: syncRuns })
  );
  console.log(`[Meridian Static Export] Exported static data bundle to ${outDir}`);
}

async function main() {
  console.log('[Meridian CLI Sync] Starting full data refresh...');
  const result = await runSync('cli');
  console.log(
    `[Meridian CLI Sync] Completed (${result.status}) in ${result.duration_ms}ms — ${result.models_synced} models, ${result.providers_synced} providers, ${result.endpoints_synced} endpoints, ${result.changes_detected} changelog entries.`
  );
  for (const s of result.source_statuses) {
    console.log(
      `  - ${s.name}: ${s.status} (${s.records} records, ${s.duration_ms}ms) ${s.note || s.error || ''}`
    );
  }

  const staticOut =
    process.env.MERIDIAN_STATIC_OUT || path.resolve(__dirname, '../../web/public/data');
  exportStaticSiteBundle(staticOut);
}

main().catch((err) => {
  console.error('[Meridian CLI Sync] Fatal error:', err);
  process.exit(1);
});
