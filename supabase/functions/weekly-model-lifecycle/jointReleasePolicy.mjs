export const jointWeek = 15;
export const jointAnchorId = '628301d2-1dc2-4063-902a-d2c0bd7083dc';
export const jointAnchorBenchmark = 'mh15-joint-scoreline-v3-0c217e2d';
export const standardMh15Id = 'c32aa862-699b-430c-9f4d-c43963dc6f0a';
export const jointMarker = 'joint-scoreline-v3';
export const jointMetaKey = 'joint_scoreline_calibration_v3';
const specVersion = 'joint-scoreline-resample-v3';
export const isJointModel = run => String(run?.model_version ?? '').split('•').some(x=>x.trim()===jointMarker);
export function checkedJointConfig(run,base) {
  const tagged = String(run?.config_version ?? '').endsWith('|'+jointMarker);
  if (tagged !== isJointModel(run) || (tagged && Number(run.gameweek)!==jointWeek))
    throw new Error('JOINT_RELEASE_MODEL_BINDING_MISMATCH');
  const joint = tagged;
  const configVersion = joint && base ? base+'|'+jointMarker : base;
  if (joint && (!base || configVersion!==run.config_version))
    throw new Error('JOINT_RELEASE_BASE_CONFIG_CHANGED');
  return {joint,configVersion};
}
export function nextWeeklyModel(run,target){
  if (isJointModel(run) && (Number(run.gameweek)!==jointWeek || target!==jointWeek+1))
    throw new Error('JOINT_RELEASE_NEXT_WEEK_INVALID');
  return String(run.model_version||'ScoutPlus 3.3').split('•')
    .map(x=>x.trim()===jointMarker?' enrichment-v1 ':x).join('•')
    .replace(/(GW|MH)\s*\d+/i,'GW'+target);
}
export function releaseFactors(factors,spec=null){
  const out={...(factors||{})};
  delete out[jointMetaKey];
  if(spec)out[jointMetaKey]=spec;
  return out;
}
export function rebindJointPlan(anchor,{gameweek,runId,benchmark,players}){
  if(gameweek!==jointWeek || !runId || !benchmark ||
     anchor?.version!==specVersion || anchor?.gameweek!==jointWeek ||
     anchor?.run_id!==jointAnchorId || anchor?.benchmark_version!==jointAnchorBenchmark ||
     !Array.isArray(anchor.targets) || anchor.targets.length!==456 || players.length!==456)
    throw new Error('JOINT_RELEASE_PLAN_BINDING_MISMATCH');
  const map=new Map(anchor.targets.map(t=>[Number(t.player_id),t]));
  if(map.size!==players.length || new Set(players.map(p=>Number(p.player_id))).size!==players.length)
    throw new Error('JOINT_RELEASE_PLAN_ROSTER_MISMATCH');
  const targets=players.map(p=>{
    const id=Number(p.player_id), t=map.get(id), a=Number(p.availability);
    if(!t || !Number.isFinite(t.delta_points) || !Number.isFinite(t.delta_minutes) ||
       p.availability==null || !Number.isFinite(a) || a<0 || a>1)
       throw new Error('JOINT_RELEASE_UNVERIFIED_PLAYER');
    return {player_id:id,delta_points:a===0?0:t.delta_points,delta_minutes:a===0?0:t.delta_minutes};
  });
  return {version:specVersion,gameweek,run_id:runId,benchmark_version:benchmark,targets};
}
