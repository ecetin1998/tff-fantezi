export function scopeVerifiedBan({ availability, cases, gameweek, teamId, fixtureLabel }) {
  const applicable = cases.filter(c => Number(c.team_id) === Number(teamId));
  const ban = applicable.filter(c => (c.affected_gameweeks || []).some(w => Number(w) === Number(gameweek)))
    .sort((a,b) => Number(b.offense_gameweek)-Number(a.offense_gameweek))[0];
  if (ban) return {...availability, availability_type:"suspensions", availability_probability:0,
    reason:ban.reason,canonical_reason:ban.reason,source_reason:ban.reason,source_url:ban.source_url,
    detail_source_url:ban.source_url,detail_source_label:"verified_gameweek_disciplinary_case",
    injury_date:null,expected_return:null,expected_return_date:null,suspension_end:null,suspension_fixture:fixtureLabel};
  // Clear only a previously explicitly scoped verified ban, never a new unrelated report.
  if (availability.availability_type === "suspensions" &&
      ["verified_gameweek_disciplinary_case","tff_official_disciplinary_verdict"].includes(availability.detail_source_label) &&
      applicable.some(c => (c.affected_gameweeks || []).some(w => Number(w) === Number(gameweek)-1))) {
    return {...availability,availability_type:"baseline",availability_probability:1,
      reason:null,canonical_reason:null,source_reason:null,injury_date:null,expected_return:null,
      expected_return_date:null,suspension_end:null,suspension_fixture:null,detail_source_label:"verified_suspension_served"};
  }
  return availability;
}
