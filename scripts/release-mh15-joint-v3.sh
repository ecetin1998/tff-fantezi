#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_REF:-}" == refs/heads/main ]]
readonly run=628301d2-1dc2-4063-902a-d2c0bd7083dc
readonly parent=c32aa862-699b-430c-9f4d-c43963dc6f0a
readonly bench=mh15-joint-scoreline-v3-0c217e2d
readonly f=https://nnoagjayvrwyjtizhnfz.supabase.co/functions/v1
readonly site=https://fanteziligrehberi.com
readonly report=docs/release-evidence/mh15-joint-v3.json
node --test test/joint*.test.mjs
jq -e '.schema==1 and .kind=="iterated_pre_kickoff_replay" and
       ([.weeks[].gw]==[13,14]) and (.target_health.gw==15 and .target_health.N==50000 and .target_health.effective>=0.75) and
       (all(.weeks[]; .N==50000 and .effective>=0.75 and .c.mae<.b.mae and .c.played<=.b.played and
         .c.minutes<.b.minutes and .c.crps<.b.crps and .c.dnp30<=.b.dnp30 and .c.surprise<=.b.surprise))' "$report" >/dev/null
token="$(curl --fail-with-body --silent --show-error --max-time 25   -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN"   "${ACTIONS_ID_TOKEN_REQUEST_URL}&audience=tff-fantezi-scout" | jq -er .value)"
echo "::add-mask::$token"
post(){
  curl --fail-with-body --silent --show-error --max-time 55     -H "Authorization: Bearer $token" -H 'Content-Type: application/json'     --data-binary "$2" "$f/$1"
}
lifecycle(){ post weekly-model-lifecycle "$1"; }
control(){ post model-refresh-control "$1"; }
public(){
  curl --fail --silent --show-error --max-time 20 -H 'Cache-Control: no-cache' "$site/api/scout-data?section=matches"
}
binding="$(lifecycle '{"action":"audit_joint_release"}')"
echo "$binding" | jq -e --arg run "$run" --arg parent "$parent"   '.pass==true and .no_writes==true and .run_id==$run and .before_deadline==true and .players==456 and (.current_run_id==$parent or .current_run_id==$run)'
if [[ "$(jq -r .current_run_id <<<"$binding")" != "$run" ]]; then
  public | jq -e --arg parent "$parent" '.current_run.id==$parent and .current_run.gameweek==15 and (.matches|length)==9' >/dev/null
  lifecycle "$(jq -n --arg r "$run" --arg b "$bench" '{action:"audit_run",run_id:$r,benchmark:$b}')" |
    jq -e --arg r "$run" --arg b "$bench" '.run_id==$r and .benchmark==$b and .pass==true and .allocation.pass==true and .distribution.pass==true and .no_writes==true'
  curl --fail-with-body --silent --show-error --max-time 45 -H "Authorization: Bearer $token"     "$f/run-live-sim-chunk?mode=audit_sample&gw=15&run=$run&benchmark=$bench&draws=500&seed=2027500001" |
    jq -e --arg r "$run" '.run_id==$r and .ok==true and .joint_trial==true and .no_writes==true and .draws==500 and .players==456 and .matches==9 and .joint_effective_fraction>=0.75'
  for stage in qa integrity bugfix; do
    control "$(jq -n --arg run "$run" --arg stage "$stage" '{run_id:$run,stage:$stage}')" |
      jq -e '.ok==true and .pass==true'
  done
  control "$(jq -n --arg run "$run" --slurpfile evidence "$report"     '{run_id:$run,stage:"replay",pass:true,details:($evidence[0]+{pass:true})}')" | jq -e '.ok==true and .pass==true'
  control "$(jq -n --arg run "$run" '{run_id:$run,stage:"promote"}')" | jq -e '.ok==true and .result.promoted==true'
fi
lifecycle '{"action":"verify","gameweek":15}' | jq -e --arg run "$run" '.pass==true and .current.id==$run'
curl --fail-with-body --silent --show-error --max-time 45 -X POST   -H "Authorization: Bearer $token" -H 'Cache-Control: no-store' "$site/api/revalidate" |
  jq -e '.ok==true and .tag=="scout-run" and .paths_revalidated>=10'
for _ in {1..8}; do
  if public | jq -e --arg run "$run" '.current_run.id==$run and .current_run.gameweek==15 and .current_run.is_current==true and (.matches|length)==9'; then
    exit 0
  fi
  sleep 5
done
exit 1
