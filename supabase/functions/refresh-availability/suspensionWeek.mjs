// A card offence in a played fixture cannot suspend the player for that same fixture.
export function classifyPlayedFixtureBan({ played, primaryBan, secondary, fixtureDate, seasonYellow, matchYellow, matchRed, nextFixtureDate }) {
  if (!(Number(played) > 0) || !primaryBan) return { clearCurrent: false, nextWeekYellowBan: false };
  const total = Number(seasonYellow) + Number(matchYellow);
  const nextWeekYellowBan = Boolean(secondary?.availability_type === "suspensions" &&
    secondary.source_start && fixtureDate && secondary.source_start > fixtureDate &&
    nextFixtureDate && secondary.source_start <= nextFixtureDate &&
    secondary.source_return && secondary.source_return >= nextFixtureDate &&
    /sarı kart/i.test(String(secondary.reason || "")) &&
    seasonYellow != null && Number.isInteger(Number(seasonYellow)) &&
    Number(matchYellow) > 0 && Number(matchRed) === 0 &&
    total >= 4 && total % 4 === 0);
  return { clearCurrent: true, nextWeekYellowBan };
}
