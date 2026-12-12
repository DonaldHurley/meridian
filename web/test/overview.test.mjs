import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonHash, readShortlist } from '../src/utils/shortlist.ts';
import { computeParetoFrontier } from '../src/utils/pareto.ts';

test('comparison links preserve order and encoded model IDs', () => {
  const ids = ['lab/a+b?size=4&mode=fast', 'org/model#1', '测试'];
  assert.deepEqual(readShortlist(comparisonHash(ids)), ids);
  assert.deepEqual(readShortlist('#models?model=other'), []);
});

test('comparison links ignore blanks, duplicates and excess models', () => {
  assert.deepEqual(readShortlist(comparisonHash(['a', '', 'a', 'b', 'c', 'd', 'e'])), [
    'a',
    'b',
    'c',
    'd',
  ]);
  assert.equal(comparisonHash([]), '#compare');
});

test('price frontier drops lower scores at the same price and more expensive ties', () => {
  const points = [
    { x: 2, y: 7 },
    { x: 1, y: 4 },
    { x: 2, y: 8 },
    { x: 3, y: 8 },
    { x: 4, y: 9 },
  ];
  assert.deepEqual(computeParetoFrontier(points, true), [points[1], points[2], points[4]]);
  assert.deepEqual(computeParetoFrontier([], true), []);
});

import { recentReleases, matchesModel, tokenCost } from '../src/utils/releases.ts';

const release = {
  name: 'GPT-6.3 Astra',
  id: 'openai/gpt-6.3-astra',
  lab: 'openai',
  kind: 'text',
  status: 'active',
  release_date: '2026-12-11',
  intelligence_index: null,
  price_input: 8,
  price_output: 40,
  host_count: 3,
};

test('a new release can lead the spotlight before its first benchmark', () => {
  const older = { ...release, release_date: '2026-11-17', intelligence_index: 62 };
  assert.deepEqual(recentReleases([older, release, { ...release, release_date: null }]), [
    release,
    older,
  ]);
  for (const query of ['GPT 6.3 Astra', 'GPT‑6.3 Astra', '6.3 astra', 'gpt-6.3-astra']) {
    assert.ok(matchesModel(release, query));
  }
  assert.equal(matchesModel(release, '6.2 Astra'), false);
});

test('cost estimates use both rates and preserve missing prices', () => {
  assert.equal(tokenCost(release, 10, 25), 160);
  assert.equal(tokenCost(release, 10, 50), 240);
  assert.equal(tokenCost({ ...release, price_output: null }, 10, 50), null);
});

import { configurations, resolveSelections } from '../src/utils/efforts.ts';

test('comparison links preserve separate effort IDs, including legacy base links', () => {
  const base = {
    id: 'lab/model',
    slug: 'lab-model',
    aa_variants: [
      { id: 'high', name: 'Model (High)', task_cost_usd: 5 },
      { id: 'low', name: 'Model (Low)', task_cost_usd: 1 },
    ],
  };
  const models = configurations([base]);
  assert.deepEqual(
    models.map((m) => [m.id, m.slug, m.task_cost_usd]),
    [
      ['effort:high', 'lab-model', 5],
      ['effort:low', 'lab-model', 1],
    ],
  );
  const link = comparisonHash(['lab/model', 'effort:low', 'effort:high']);
  assert.deepEqual(resolveSelections(readShortlist(link), [base]), ['effort:high', 'effort:low']);
});
