export function addKeeperSaveTotal(current, normalSaves, penaltySave) {
  const currentValue = Number(current);
  const normalValue = Number(normalSaves);
  const penaltyValue = Number(penaltySave);
  return (Number.isFinite(currentValue) ? currentValue : 0) +
    (Number.isFinite(normalValue) ? Math.max(0, normalValue) : 0) +
    (Number.isFinite(penaltyValue) ? Math.max(0, penaltyValue) : 0);
}

export function buildKeeperSaveRows({ gameweek, benchmarkVersion, seed, draws, players = [], sumSaves = [] } = {}) {
  if (!Number.isInteger(Number(gameweek)) || !String(benchmarkVersion || "").trim() ||
      !Number.isInteger(Number(seed)) || !Number.isInteger(Number(draws)) || Number(draws) <= 0) {
    throw new TypeError("Invalid keeper-save chunk metadata");
  }
  return players.flatMap((player, index) => {
    if (player?.pos !== "GK") return [];
    const value = Number(sumSaves[index] ?? 0);
    return [{
      gameweek: Number(gameweek),
      benchmark_version: String(benchmarkVersion),
      seed: Number(seed),
      player_id: Number(player.id),
      draws: Number(draws),
      sum_saves: Number.isFinite(value) ? Math.max(0, value) : 0
    }];
  });
}
