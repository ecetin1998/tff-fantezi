import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('GK shadow replay stores raw keeper saves before merging simulation accumulators', () => {
  const mh12 = read('../supabase/functions/paired-gksot-sim-mh12/index.ts');
  const mh1314 = read('../supabase/functions/paired-gksot-sim-mh13-14/index.ts');

  for (const source of [mh12, mh1314]) {
    assert.match(source, /keeperSaveSums|sum_saves/);
    assert.match(source, /scout_replay_keeper_saves_chunks/);
    assert.match(source, /sum_saves:(?:keeperSaveSums\[i\]|r\.sum_saves)/);
    assert.ok(
      source.indexOf('.upsert(keeperRows') <
        source.indexOf('merge_replay_sim_chunk'),
      'keeper-save chunks must be persisted before the additive simulation merge'
    );
  }
});

test('active FOR feedback replay consumes the frozen per-player rate[14] factor', () => {
  const mh12 = read('../supabase/functions/paired-striker-sim-mh12/index.ts');
  const mh1314 = read('../supabase/functions/paired-striker-sim-mh13-14/index.ts');

  for (const source of [mh12, mh1314]) {
    assert.match(source, /const feedback=Number\(rates\[14\]\)/);
    assert.match(source, /feedback>=\.50&&feedback<=1\?feedback:1/);
  }
});

test('active FOR paired setup restricts 0.65 factor to frozen-baseline eligible forwards', () => {
  const sql = read('../scripts/paired-striker-holdout-setup.sql');
  assert.match(sql, /a\.sum_fp\/a\.draws>=2/);
  assert.match(sql, /a\.sum_fp\/a\.draws<3\.5/);
  assert.match(sql, /a\.sum_minutes\/a\.draws>=30/);
  assert.match(sql, /jsonb_set\(s\.rates,'\{14\}','0\.65'::jsonb,true\)/);
  assert.match(sql, /paired-ablation-mh12-baseline-20261212/);
  assert.match(sql, /paired-ablation-mh14-baseline-20261212/);
});

test('extra holdout workflow is shadow-only and resumes with bounded chunks', () => {
  const workflow = read('../.github/workflows/paired-extra-holdout.yml');
  assert.match(workflow, /draws=\$\{chunk_size\}/);
  assert.match(workflow, /chunk_size=250/);
  const keeper = read('../.github/workflows/paired-gk-metrics-holdout.yml');
  assert.match(keeper, /paired-gksot-sim-mh13-14/);
  assert.match(keeper, /draws=\$\{chunk_size\}/);
  assert.doesNotMatch(keeper, /mode=finalize/);
  assert.doesNotMatch(workflow, /run_to_50k paired-gksot/);
  assert.match(workflow, /paired-striker-sim-mh12/);
  assert.match(workflow, /paired-striker-sim-mh13-14/);
  assert.doesNotMatch(workflow, /mode=finalize/);
});
