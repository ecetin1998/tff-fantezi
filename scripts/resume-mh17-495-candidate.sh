#!/usr/bin/env bash
# Exact audited same-week recovery. Never re-run or reset the simulation.
set -euo pipefail
[[ "${GITHUB_REF:-}" == refs/heads/main ]]
readonly run=02f85939-c0d4-4010-b398-231ba86f6f21
readonly parent=cbfcfc99-2070-4a50-b06b-08d5dd881df3
readonly bench=intraday-mh17-20261227151714-d2256d66-goal-dist-v1-cbfcfc99
readonly cutoff=2026-12-27T15:17:14.064Z
readonly f=https://nnoagjayvrwyjtizhnfz.supabase.co/functions/v1
readonly site=https://fanteziligrehberi.com
mint(){
  token="$(curl --fail-with-body --silent --show-error --max-time 30 -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "${ACTIONS_ID_TOKEN_REQUEST_URL}&audience=tff-fantezi-scout" | jq -er .value)"
  echo "::add-mask::$token"
}
post(){
  curl --fail-with-body --silent --show-error --max-time 180 -H "Authorization: Bearer $token" -H 'Content-Type: application/json' --data-binary "$2" "$f/$1"
}
lifecycle(){ post weekly-model-lifecycle "$1"; }
control(){ post model-refresh-control "$1"; }
assert_parent(){
  local status latest first
  status="$(lifecycle '{"action":"status"}')"
  echo "$status" | jq -e --arg parent "$parent" '.ok==true and .current_run_id==$parent and .current_gameweek==17 and .current_started==false and .ready_to_advance==false and .active_players==495 and .fixture_count==9'
  latest="$(jq -er '.latest_source_at' <<<"$status")"
  first="$(jq -er '.first_kickoff_at' <<<"$status")"
  [[ "$(date -d "$latest" +%s%N)" -le "$(date -d "$cutoff" +%s%N)" ]] || { echo 'Source timestamp advanced; normal new run needed'; exit 1; }
  [[ "$(date +%s)" -lt "$(( $(date -d "$first" +%s)-3600 ))" ]] || { echo 'Deadline passed'; exit 1; }
}
mint
current="$(lifecycle '{"action":"status"}' | jq -er .current_run_id)"
if [[ "$current" != "$run" ]]; then
  assert_parent
  control '{"stage":"candidate"}' | jq -e --arg r "$run" '.ok==true and .run_id==$r and .gameweek==17 and .candidate.is_current==false and .candidate.status=="ready"'
  lifecycle "$(jq -n --arg r "$run" --arg b "$bench" '{action:"audit_run",run_id:$r,benchmark:$b}')" |
    jq -e --arg r "$run" --arg b "$bench" '.pass==true and .no_writes==true and .run_id==$r and .benchmark==$b and .gameweek==17 and .allocation.pass==true and .allocation.players==495 and .distribution.pass==true and .distribution.xfp_players==495'
  for mode in recommended alternative; do
    mint
    curl --fail-with-body --silent --show-error --max-time 300 -H "Authorization: Bearer $token" "$f/run-staging-optimizer?mode=$mode&run=$run" |
      jq -e --arg r "$run" --arg mode "$mode" '.ok==true and .run==$r and .mode==$mode and .verified_projection_count==495 and (.xi|length)==11 and (.bench|length)==4 and ([.xi[],.bench[]]|unique|length)==15'
  done
  for stage in qa integrity bugfix model_gate; do
    mint
    control "$(jq -n --arg run "$run" --arg stage "$stage" --arg parent "$parent" '{run_id:$run,stage:$stage,parent_run_id:$parent}')" |
      jq -e '.ok==true and .pass==true'
  done
  # Preserve the original pre-kickoff frozen MH17 snapshot; never resnapshot.
  mint
  assert_parent
  control "$(jq -n --arg run "$run" '{run_id:$run,stage:"promote"}')" | jq -e '.ok==true and .result.promoted==true'
fi
mint
lifecycle '{"action":"verify","gameweek":17}' | jq -e --arg run "$run" '.pass==true and .current.id==$run'
curl --fail-with-body --silent --show-error --max-time 45 -X POST -H "Authorization: Bearer $token" -H 'Cache-Control: no-store' "$site/api/revalidate" |
  jq -e '.ok==true and .tag=="scout-run" and .paths_revalidated>=10'
for _ in {1..12}; do
  if curl --fail --silent --show-error --max-time 30 -H 'Cache-Control: no-cache' "$site/api/scout-data?section=matches" |
    jq -e --arg run "$run" '.current_run.id==$run and .current_run.gameweek==17 and .current_run.is_current==true and (.matches|length)==9' &&
    curl --fail --silent --show-error --max-time 30 -H 'Cache-Control: no-cache' "$site/api/scout-data?section=players" |
    jq -e --arg run "$run" '.current_run.id==$run and ([.players[]|select(.projection!=null)]|length)==495' &&
    curl --fail --silent --show-error --max-time 30 -H 'Cache-Control: no-cache' "$site/api/scout-data?section=squads" |
    jq -e --arg run "$run" '.current_run.id==$run and (.recommended.members|length)==15 and (.alternative.members|length)==15 and .recommended.recommendation!=null and .alternative.recommendation!=null'; then
    echo "Verified live exact MH17 candidate: 495 predictions; nine fixtures; two legal squads; original 50K reused."
    exit 0
  fi
  sleep 15
done
exit 1
