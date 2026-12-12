import test from 'node:test';
import assert from 'node:assert/strict';
import { pageData, readArray } from '../dist/sync/sources/leaderboard.js';
import { attachBenchmarks } from '../dist/sync/variants.js';

const release = { slug: 'test-1.5', name: 'Test 1.5', creator: { slug: 'lab' }, modelNames: [] };
const row = (suffix, score, cost) => ({
  id: suffix,
  name: 'Test 1.5 (' + suffix + ')',
  release,
  suffix,
  intelligenceIndex: score,
  intelligenceIndexCostPerTask: cost,
});
test('page data spans script chunks and handles escaped brackets', () => {
  const rows = [{ name: 'a ] " b', nested: [1, 2] }];
  const s = JSON.stringify({ initialModels: rows });
  const html = [s.slice(0, 23), s.slice(23)]
    .map((chunk) => '<script>self.__next_f.push([1,' + JSON.stringify(chunk) + '])</script>')
    .join('');
  assert.deepEqual(readArray(pageData(html), 'initialModels'), rows);
  assert.throws(() => readArray(pageData('invalid'), 'initialModels'));
});
test('direct rows stay distinct and keep matching metrics regardless of order', () => {
  const high = { ...row('High', 60, { cost: { total: 4 } }), scores: { foo: 0 }, outputSpeed: 0 };
  const low = { ...row('Low', 44, 1), scores: { foo: 0.72 }, outputSpeed: 100 };
  for (const rows of [
    [high, low],
    [low, high],
  ]) {
    const models = new Map([
      ['lab/test-1.5', { id: 'lab/test-1.5', name: release.name, lab: 'lab', sources: new Set() }],
    ]);
    attachBenchmarks(models, { rows, releases: [release] }, [
      { id: 'Low', evaluations: { artificial_analysis_intelligence_index: 45 } },
    ]);
    const m = models.get('lab/test-1.5');
    assert.equal(models.size, 1);
    assert.deepEqual([m.intelligence_index, m.task_cost_usd, m.speed_tps, m.evals.foo], [60, 4, 0, 0]);
    assert.deepEqual(
      m.aa_variants.map((v) => [v.effort, v.intelligence_index, v.task_cost_usd]),
      [
        ['High', 60, 4],
        ['Low', 45, 1],
      ],
    );
  }
});
test('missing catalogue entries and partial evaluations remain discoverable', () => {
  const models = new Map();
  attachBenchmarks(
    models,
    { rows: [{ ...row('Medium', null, null), scores: { science: 0.5 } }], releases: [release] },
    [],
  );
  const m = models.get('aa/test-1.5');
  assert.equal(m.intelligence_index, null);
  assert.equal(m.evals.science, 0.5);
  assert.equal(m.speed_tps, null);
});

import { fetchLeaderboard } from '../dist/sync/sources/leaderboard.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('cached public pages survive a failed refresh', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'meridian-aa-'));
  const model = row('High', 65, 2);
  const data = { initialModels: [model], releases: [release] };
  const html = '<script>self.__next_f.push([1,' + JSON.stringify(JSON.stringify(data)) + '])</script>';
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(html));
  const first = await fetchLeaderboard(dir);
  assert.equal(first.rows.length, 1);
  assert.equal(first.cachedBoard, false);
  mock.mock.mockImplementation(async () => {
    throw new Error('offline');
  });
  const cached = await fetchLeaderboard(dir);
  assert.equal(cached.cachedBoard, true);
  assert.deepEqual(cached.rows, first.rows);
  assert.equal(mock.mock.callCount(), 3);
});
