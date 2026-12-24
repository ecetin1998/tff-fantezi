import test from "node:test";
import assert from "node:assert/strict";
import { addKeeperSaveTotal, buildKeeperSaveRows } from "../supabase/functions/paired-ablation-sim-mh13-14/keeperSaveMetrics.mjs";

test("keeper save totals include regular and penalty saves exactly once", () => {
  assert.equal(addKeeperSaveTotal(2, 4, 1), 7);
  assert.equal(addKeeperSaveTotal(0, 0, 0), 0);
  assert.equal(addKeeperSaveTotal(3, -2, 0), 3);
});

test("keeper save chunk rows include only goalkeepers and preserve zero-save keepers", () => {
  const rows = buildKeeperSaveRows({
    gameweek: 14, benchmarkVersion: "paired-gksot-mh14-candidate-20261212",
    seed: 2026014000, draws: 500,
    players: [{ id: 11, pos: "GK" }, { id: 12, pos: "DEF" }, { id: 13, pos: "GK" }],
    sumSaves: [9, 0, 0]
  });
  assert.deepEqual(rows, [
    { gameweek: 14, benchmark_version: "paired-gksot-mh14-candidate-20261212", seed: 2026014000, player_id: 11, draws: 500, sum_saves: 9 },
    { gameweek: 14, benchmark_version: "paired-gksot-mh14-candidate-20261212", seed: 2026014000, player_id: 13, draws: 500, sum_saves: 0 }
  ]);
});

test("keeper save rows are deterministic and reject invalid chunk metadata", () => {
  const input = { gameweek: 13, benchmarkVersion: "x", seed: 1, draws: 500, players: [{ id: 1, pos: "GK" }], sumSaves: [4] };
  assert.deepEqual(buildKeeperSaveRows(input), buildKeeperSaveRows(input));
  assert.throws(() => buildKeeperSaveRows({ ...input, draws: 0 }), /Invalid keeper-save chunk metadata/);
});
