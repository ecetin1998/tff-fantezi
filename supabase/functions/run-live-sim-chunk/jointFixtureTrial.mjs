import {calibrateFixtureScenarios} from './jointScorelineResample.mjs';
export const JOINT_TRIAL='joint-scoreline-resample-v3';

/** Optional, exact candidate metadata; legacy runs cannot accidentally opt in. */
export function createJointFixtureTrial({spec,gameweek,runId,benchmark,draws,players,matchups}){
 if(spec==null)return null;
 if(spec.version!==JOINT_TRIAL||Number(spec.gameweek)!==gameweek||
    spec.run_id!==runId||spec.benchmark_version!==benchmark||
    !Array.isArray(spec.targets)||spec.targets.length!==players.length||
    new Set(spec.targets.map(t=>Number(t.player_id))).size!==players.length||
    !Number.isInteger(draws)||draws<500||draws>5000||matchups.length!==9||
    new Set(matchups.flatMap(m=>[m.home_id,m.away_id])).size!==18)
   throw Error('JOINT_TRIAL_INVALID_BINDING');
 const targets=new Map(spec.targets.map(t=>[Number(t.player_id),t]));
 if(players.some(p=>!targets.has(p.id)||!Number.isFinite(targets.get(p.id).delta_points)||
   !Number.isFinite(targets.get(p.id).delta_minutes)||
   (p.avail===0&&(targets.get(p.id).delta_points!==0||targets.get(p.id).delta_minutes!==0))))
   throw Error('JOINT_TRIAL_UNVERIFIED_TARGETS');
 const fixtureRows=new Map();
 const singleDraws=new Set();
 function record({draw,matchId,indices,score,mins,start,base,bonus,goals,assists}){
   if(!Number.isInteger(draw)||draw<0||draw>=draws||!Number.isInteger(matchId)||
      !indices.length||indices.length>70||score.some(s=>!Number.isInteger(s)||s<0||s>=64))
     throw Error('JOINT_TRIAL_INVALID_SCENARIO');
   let f=fixtureRows.get(matchId);
   if(!f){
     const n=indices.length;
     for(const i of indices){if(singleDraws.has(i))throw Error('JOINT_TRIAL_DOUBLE_FIXTURE');singleDraws.add(i);}
     f={ids:indices.slice(),keys:new Uint16Array(draws),points:new Int16Array(draws*n),minutes:new Uint8Array(draws*n),
       xi:new Uint8Array(draws*n),bonus:new Int8Array(draws*n),goals:new Uint8Array(draws*n),assists:new Uint8Array(draws*n),rowCount:0};
     fixtureRows.set(matchId,f);
   }
   if(draw!==f.rowCount||indices.length!==f.ids.length||indices.some((a,i)=>a!==f.ids[i]))throw Error('JOINT_TRIAL_UNSTABLE_SCENARIO_ORDER');
   f.keys[draw]=score[0]*64+score[1];
   const n=f.ids.length;
   for(let j=0;j<n;j++){
     const idx=indices[j], off=draw*n+j, b=bonus[idx]||0;
     const m=mins[idx], x=start[idx], pts=base[idx]+b, g=goals[idx], a=assists[idx];
     if(!Number.isInteger(pts)||pts< -40||pts>215|| !Number.isInteger(m)||m<0||m>90 ||
        ![0,1].includes(x)|| !Number.isInteger(g)||g<0||g>255||!Number.isInteger(a)||a<0||a>255||
        !Number.isInteger(b)||b<0||b>3)throw Error('JOINT_TRIAL_INVALID_PLAYER_OUTCOME');
     f.minutes[off]=m;f.xi[off]=x;f.points[off]=pts;f.bonus[off]=b;f.goals[off]=g;f.assists[off]=a;
   }
   f.rowCount++;
 }
 function finalize(seed,makeHist){
   if(fixtureRows.size!==9||singleDraws.size!==players.length||[...fixtureRows.values()].some(f=>f.rowCount!==draws))
     throw Error('JOINT_TRIAL_INCOMPLETE');
   const result=players.map(p=>({player_id:p.id,sum_xi:0,sum_play:0,sum_p60:0,sum_minutes:0,sum_core:0,sum_bonus:0,sum_fp:0,sum_p6:0,sum_xgoal:0,sum_xassist:0,hist:makeHist()}));
   let minEffective=1;
   for(const [mid,f] of fixtureRows){
     const n=f.ids.length,t=f.ids.map(i=>targets.get(players[i].id));
     const res=calibrateFixtureScenarios({players:n,seed:seed+mid,keys:f.keys,points:f.points,minutes:f.minutes,
       pointDelta:t.map(x=>x.delta_points),minuteDelta:t.map(x=>x.delta_minutes)});
     minEffective=Math.min(minEffective,res.effectiveFraction);
     for(let draw=0;draw<draws;draw++){
       const c=res.repeats[draw],off=draw*n;
       if(!c)continue;
       for(let j=0;j<n;j++){
         const r=result[f.ids[j]], x=off+j, m=f.minutes[x], pts=f.points[x], b=f.bonus[x];
         r.sum_xi+=c*f.xi[x];r.sum_play+=c*(m>0?1:0);r.sum_p60+=c*(m>=60?1:0);r.sum_minutes+=c*m;
         r.sum_core+=c*(pts-b);r.sum_bonus+=c*b;r.sum_fp+=c*pts;r.sum_p6+=c*(pts>=6?1:0);
         r.sum_xgoal+=c*f.goals[x];r.sum_xassist+=c*f.assists[x];r.hist[pts+40]+=c;
       }
     }
   }
   if(result.some(r=>r.hist.reduce((s,x)=>s+x,0)!==draws||r.sum_core+r.sum_bonus!==r.sum_fp))throw Error('JOINT_TRIAL_INVALID_ACCUMULATION');
   return {rows:result,minEffective};
 }
 return {record,finalize};
}

