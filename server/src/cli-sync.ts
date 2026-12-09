import { runSync } from './sync/engine.js';

async function main() {
  console.log('[Meridian CLI Sync] Starting full data refresh...');
  const result = await runSync('cli');
  console.log(
    `[Meridian CLI Sync] Completed (${result.status}) in ${result.duration_ms}ms — ${result.models_synced} models, ${result.providers_synced} providers, ${result.endpoints_synced} endpoints, ${result.changes_detected} changelog entries.`
  );
  for (const s of result.source_statuses) {
    console.log(`  - ${s.name}: ${s.status} (${s.records} records, ${s.duration_ms}ms) ${s.note || s.error || ''}`);
  }
}

main().catch((err) => {
  console.error('[Meridian CLI Sync] Fatal error:', err);
  process.exit(1);
});
