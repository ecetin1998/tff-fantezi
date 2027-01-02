import { fixedBench } from "../_shared/fixedBench.mjs";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GITHUB_OIDC_AUDIENCE = "tff-fantezi-scout";
const GITHUB_OIDC_ISSUER = "https://token.actions.githubusercontent.com";
const GITHUB_REPOSITORY_ID = "1353738004";
const GITHUB_JWKS_URL = "https://token.actions.githubusercontent.com/.well-known/jwks";

function decodeJwtPart(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return JSON.parse(atob(padded));
}
function decodeJwtBytes(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function verifyGithubOidc(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) return false;
  const now = Math.floor(Date.now() / 1000);
  const audOk = Array.isArray(payload.aud)
    ? payload.aud.includes(GITHUB_OIDC_AUDIENCE)
    : payload.aud === GITHUB_OIDC_AUDIENCE;
  if (
    payload.iss !== GITHUB_OIDC_ISSUER ||
    !audOk ||
    Number(payload.exp || 0) < now - 30 ||
    Number(payload.nbf || 0) > now + 30 ||
    payload.repository_id !== GITHUB_REPOSITORY_ID ||
    payload.repository !== "ecetin1998/tff-fantezi" ||
    payload.ref !== "refs/heads/main" ||
    !["workflow_dispatch","schedule","push"].includes(String(payload.event_name||""))
  ) return false;
  const jwks = await fetch(GITHUB_JWKS_URL).then((r) => r.json());
  const jwk = (jwks.keys || []).find((k: any) => k.kid === header.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  return crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    decodeJwtBytes(parts[2]),
    signed,
  );
}
async function gateAuthorized(req: Request) {
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;
  try {
    return await verifyGithubOidc(authorization.slice(7));
  } catch {
    return false;
  }
}

import solver from "https://esm.sh/javascript-lp-solver@0.4.24";
import { bestBenchOrder } from "../_shared/autosub.ts";
import { optimizerCoverage } from "./coverage.mjs";


function n(v:any){const x=Number(v);return Number.isFinite(x)?x:0}
function xiBounds(formations:string[]){
  const rows=formations.map(f=>{
    const [DEF,MID,FWD]=String(f).split("-").map(Number);
    return {GK:1,DEF,MID,FWD};
  });
  const bounds:any={};
  for(const pos of ["GK","DEF","MID","FWD"]){
    bounds[pos]={
      min:Math.min(...rows.map(r=>r[pos])),
      max:Math.max(...rows.map(r=>r[pos]))
    };
  }
  return bounds;
}

function buildModel(rows:any[],variant:string,rules:any,reference:any=null){
  const budget=n(rules.budget);
  const squad=rules.squad||{};
  const formations=Array.isArray(rules.formations)?rules.formations:[];
  const maxPerClub=Number(rules.max_per_club||3);
  const bounds=xiBounds(formations);
  const constraints:any={
    budget:{max:budget},
    total:{equal:Object.values(squad).reduce((s:any,v:any)=>s+Number(v||0),0)},
    xiTotal:{equal:11},
    capTotal:{equal:1}
  };
  for(const pos of ["GK","DEF","MID","FWD"]){
    constraints["squad"+pos]={equal:Number(squad[pos]||0)};
    constraints["xi"+pos+"Min"]={min:bounds[pos].min};
    constraints["xi"+pos+"Max"]={max:bounds[pos].max};
  }
  for(const team of [...new Set(rows.map(r=>Number(r.team_id)).filter(Number.isFinite))]){
    constraints["team_"+team]={max:maxPerClub};
    constraints["defstack_"+team]={max:2};
  }

  const variables:any={},ints:any={};
  // Weighted mean conditional on each player's three most common simulated
  // scoring outcomes; xFP is only a deterministic fractional tie breaker.
  const typicalScore=(player:any)=>n(player.top3_weighted_avg)+0.00001*n(player.xfp);
  for(const r of rows){
    const id=Number(r.player_id),pos=String(r.position),team=Number(r.team_id);
    const price=n(r.price),xfp=n(r.xfp);
    constraints["one_"+id]={max:1};
    constraints["caplink_"+id]={max:0};
    const minutes=n(r.x_minutes);
    const xiProbability=n(r.xi_probability);
    // Preserve the published XI/captain objective. The final bench is selected separately.
    const seedCost=.0001*price;
    const base=variant==="recommended"?xfp:typicalScore(r);
    const xiEligible=xiProbability>=.5&&minutes>=40;
    if(xiEligible){
      const v:any={
        score:base,
        budget:price,total:1,xiTotal:1,
        ["squad"+pos]:1,["team_"+team]:1,["one_"+id]:1,["caplink_"+id]:-1,
        ["xi"+pos+"Min"]:1,["xi"+pos+"Max"]:1
      };
      if(pos==="GK"||pos==="DEF")v["defstack_"+team]=1;
      variables["x_"+id]=v;ints["x_"+id]=1;
      if(pos!=="GK"){
        const captainScore=variant==="recommended"?xfp:typicalScore(r);
        variables["c_"+id]={score:captainScore,capTotal:1,["caplink_"+id]:1};
        ints["c_"+id]=1;
      }
    }
    variables["b_"+id]={
      score:-seedCost,budget:price,total:1,
      ["squad"+pos]:1,["team_"+team]:1,["one_"+id]:1
    };
    ints["b_"+id]=1;
  }
  return {optimize:"score",opType:"max",constraints,variables,ints};
}

function solve(rows:any[],variant:string,rules:any,reference:any=null){
  const model=buildModel(rows,variant,rules,reference);
  const out:any=(solver as any).Solve(model);
  if(!out?.feasible)throw new Error("optimizer infeasible "+variant);
  const xi:number[]=[],bench:number[]=[];let captain=0;
  for(const [k,v] of Object.entries(out)){
    if(k==="feasible"||k==="result"||k==="bounded"||k==="isIntegral")continue;
    if(n(v)<.5)continue;
    if(k.startsWith("x_"))xi.push(Number(k.slice(2)));
    else if(k.startsWith("b_"))bench.push(Number(k.slice(2)));
    else if(k.startsWith("c_"))captain=Number(k.slice(2));
  }
  if(xi.length!==11||bench.length!==4||!captain)throw new Error("bad solution shape "+variant+" "+xi.length+"/"+bench.length+"/"+captain);
  const captainRow=rows.find(r=>Number(r.player_id)===captain);
  if(captainRow?.position==="GK")throw new Error("GK captain invariant violated");
  const xiRows=xi.map(id=>rows.find(r=>Number(r.player_id)===id)).filter(Boolean);
  const counts:any={DEF:0,MID:0,FWD:0};
  for(const r of xiRows)if(r.position!=="GK")counts[r.position]=(counts[r.position]||0)+1;
  const formation=`${counts.DEF}-${counts.MID}-${counts.FWD}`;
  if(!Array.isArray(rules.formations)||!rules.formations.includes(formation))throw new Error("invalid starting formation "+formation);
  return {out,xi,bench,captain,formation};
}
Deno.serve(async(req:Request)=>{
  try{
    const u=new URL(req.url);
    if (!(await gateAuthorized(req))) return Response.json({error:"unauthorized"},{status:401});const mode=(u.searchParams.get("mode")||"recommended").toLowerCase();
    if(!["recommended","alternative"].includes(mode)) return Response.json({error:"bad mode"},{status:400});
    const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let RUN=u.searchParams.get("run");
    if(!RUN){
      const rr=await sb.from("scout_model_runs").select("id").eq("is_current",true).eq("status","ready").order("generated_at",{ascending:false}).limit(1).single();
      if(rr.error)throw rr.error;
      RUN=rr.data.id;
    }
    const [runMeta,rulesRes]=await Promise.all([
      sb.from("scout_model_runs").select("gameweek,simulation_count,model_version,notes,status,is_current").eq("id",RUN).single(),
      sb.from("scout_game_rules").select("rules").order("season",{ascending:false}).limit(1).single()
    ]);
    if(runMeta.error)throw runMeta.error;
    if(rulesRes.error)throw rulesRes.error;
    const rules=rulesRes.data?.rules;
    if(!rules)throw new Error("GAME_RULES_MISSING");
    if(runMeta.data.status!=="ready"||Number(runMeta.data.simulation_count)!==50000)
      throw new Error("OPTIMIZER_REQUIRES_FINALIZED_50K");
    const page=async(table:string,columns:string,modify:(q:any)=>any)=>{
      const all:any[]=[];
      for(let from=0;from<10000;from+=500){
        const q=await modify(sb.from(table).select(columns)).range(from,from+499);
        if(q.error)throw q.error;
        all.push(...(q.data||[]));
        if((q.data||[]).length<500)return all;
      }
      throw new Error("OPTIMIZER_COVERAGE_PAGINATION_LIMIT");
    };
    const gw=Number(runMeta.data.gameweek);
    const notes=String(runMeta.data.notes||"");
    const key=notes.split(" • ")[0];
    let benchmark=notes.split(" • ").find(k=>k.startsWith("intraday-mh"+gw+"-")||k.startsWith("weekly-auto-mh"+gw+"-")||k.startsWith("weekly-preview-mh"+gw+"-"));
    if(!benchmark&&(key.startsWith("weekly-auto:")||key.startsWith("weekly-preview:"))){
      const meta=await sb.from("scout_replay_input_meta").select("benchmark_version")
        .eq("gameweek",gw).like("source_note",key+" •%").single();
      if(meta.error)throw meta.error;
      benchmark=meta.data.benchmark_version;
    }
    if(!benchmark&&RUN==="628301d2-1dc2-4063-902a-d2c0bd7083dc")
      benchmark="mh15-joint-scoreline-v3-0c217e2d";
    const [data,active]=await Promise.all([
      page("scout_player_projections","player_id,xfp,top3_weighted_avg,top3_coverage,top3_outcomes,p90,six_plus_probability,top25_score,xi_probability,appearance_probability,x_minutes,availability_probability,confidence,scout_players!inner(team_id,position,price,active)",q=>q.eq("run_id",RUN).order("player_id")),
      page("scout_players","id",q=>q.eq("active",true).order("id"))
    ]);
    // Newly staged runs must have an immutable replay cohort. For legacy
    // current runs only, the separately read active-player set is the fallback.
    if(!benchmark&&!runMeta.data.is_current)throw new Error("OPTIMIZER_REPLAY_COHORT_UNBOUND");
    const expected=benchmark
      ?await page("scout_replay_player_inputs","player_id",q=>q.eq("gameweek",gw).eq("benchmark_version",benchmark).order("player_id"))
      :active.map(x=>({player_id:x.id}));
    if(!optimizerCoverage(expected.map(x=>x.player_id),data,active.map(x=>x.id)))
      throw new Error("TOP3_50K_COVERAGE_INCOMPLETE");
    const rows=(data||[]).map((x:any)=>({
      player_id:x.player_id,xfp:x.xfp,top3_weighted_avg:x.top3_weighted_avg,top3_coverage:x.top3_coverage,top3_outcomes:x.top3_outcomes,p90:x.p90,six_plus_probability:x.six_plus_probability,top25_score:x.top25_score,xi_probability:x.xi_probability,appearance_probability:x.appearance_probability,x_minutes:x.x_minutes,availability_probability:x.availability_probability,
      team_id:x.scout_players.team_id,position:x.scout_players.position,price:x.scout_players.price,active:x.scout_players.active,confidence:x.confidence||"medium"
    })).filter((x:any)=>x.active && n(x.availability_probability)>=.8 && n(x.price)>0);
    const byPos:any={GK:[],DEF:[],MID:[],FWD:[]};
    for(const r of rows) byPos[r.position]?.push(r);
    const keep=new Set<number>();
    for(const pos of Object.keys(byPos)){
      const arr=byPos[pos];
      [...arr].sort((a,b)=>n(b.xfp)-n(a.xfp)).slice(0,35).forEach(x=>keep.add(Number(x.player_id)));
      [...arr].sort((a,b)=>n(b.top3_weighted_avg)-n(a.top3_weighted_avg)||n(b.xfp)-n(a.xfp)).slice(0,45).forEach(x=>keep.add(Number(x.player_id)));
      [...arr].sort((a,b)=>n(b.p90)-n(a.p90)||n(b.xfp)-n(a.xfp)).slice(0,35).forEach(x=>keep.add(Number(x.player_id)));
      [...arr].sort((a,b)=>n(b.top25_score)-n(a.top25_score)||n(b.six_plus_probability)-n(a.six_plus_probability)).slice(0,30).forEach(x=>keep.add(Number(x.player_id)));
      [...arr].sort((a,b)=>n(a.price)-n(b.price)||n(b.xfp)-n(a.xfp)).slice(0,30).forEach(x=>keep.add(Number(x.player_id)));
    }
    const pool=rows.filter((x:any)=>keep.has(Number(x.player_id)));
    const solved=solve(pool,mode,rules);
    const poolById=new Map(rows.map((x:any)=>[Number(x.player_id),x]));
    const refinedBench=bestBenchOrder(
      solved.xi.map((pid:number)=>poolById.get(pid)).filter(Boolean),
      fixedBench(rows,solved.xi,solved.bench.map((pid:number)=>poolById.get(pid)),rules),
      rules.formations
    );
    const sol={...solved,bench:refinedBench.bench.map((row:any)=>Number(row.player_id)),autosubEv:refinedBench.autosubEv};
    const byId=poolById;
    const old=await sb.from("scout_squad_recommendations").select("id").eq("run_id",RUN).eq("variant",mode);
    if(old.error)throw old.error;
    const oldIds=(old.data||[]).map((x:any)=>x.id);
    if(oldIds.length){const d1=await sb.from("scout_squad_members").delete().in("recommendation_id",oldIds);if(d1.error)throw d1.error}
    const d2=await sb.from("scout_squad_recommendations").delete().eq("run_id",RUN).eq("variant",mode);if(d2.error)throw d2.error;

    const recs:any[]=[];
    for(const [variant,sol2] of [[mode,sol]] as any[]){
      const sol=sol2;
      const id=crypto.randomUUID();
      const xiRows=sol.xi.map((pid:number)=>byId.get(pid));
      const allRows=sol.xi.concat(sol.bench).map((pid:number)=>byId.get(pid));
      const budget=allRows.reduce((s:number,r:any)=>s+n(r.price),0);
      const xiXfp=xiRows.reduce((s:number,r:any)=>s+n(r.xfp),0);
      const cap=byId.get(sol.captain);
      const formation=sol.formation;
      const objective=variant==="recommended"?"xi_primary_exact_autosub_secondary_v1":"xi_top3_weighted_typical_primary_xfp_tiebreak_v1";
      const xiTypical=xiRows.reduce((sum:number,p:any)=>sum+n(p.top3_weighted_avg),0);
      const sims=Number(runMeta.data.simulation_count||0).toLocaleString("tr-TR");
      const autosubLabel=Number(sol.autosubEv||0).toFixed(2);
      const status=variant==="recommended"
        ? `OPTIMAL • availability-integrated • bütçe ≤${Number(rules.budget)}m • ${sims} sim • autosub EV +${autosubLabel}`
        : `OPTIMAL • Tipik Puan 11 • ilk üç farklı puanın görülme sayılarıyla ağırlıklı toplam ${xiTypical.toFixed(2)} • bütçe ≤${Number(rules.budget)}m • ${sims} sim • autosub EV +${autosubLabel}`;
      recs.push({id,run_id:RUN,variant,budget,xi_xfp:xiXfp,captain_xfp:xiXfp+n(cap.xfp),formation,objective,status});
      const posOrder:any={GK:0,DEF:1,MID:2,FWD:3};
      const xis=[...sol.xi].sort((a:number,b:number)=>posOrder[byId.get(a).position]-posOrder[byId.get(b).position]||n(byId.get(b).xfp)-n(byId.get(a).xfp));
      const bns=[...sol.bench];
      const members:any[]=[];
      xis.forEach((pid:number,idx:number)=>{
        const r=byId.get(pid);members.push({recommendation_id:id,player_id:pid,squad_slot:"XI",sort_order:idx+1,is_captain:pid===sol.captain,xfp:n(r.xfp),xi_contribution:n(r.xfp)*(pid===sol.captain?2:1)});
      });
      bns.forEach((pid:number,idx:number)=>{
        const r=byId.get(pid);members.push({recommendation_id:id,player_id:pid,squad_slot:"BENCH",sort_order:idx+1,is_captain:false,xfp:n(r.xfp),xi_contribution:0});
      });
      const ir=await sb.from("scout_squad_recommendations").insert(recs[recs.length-1]);if(ir.error)throw ir.error;
      const im=await sb.from("scout_squad_members").insert(members);if(im.error)throw im.error;
    }
    return Response.json({ok:true,run:RUN,mode,verified_projection_count:data.length,players:rows.length,pool:pool.length,xi:sol.xi,bench:sol.bench,captain:sol.captain,xi_typical_sum:sol.xi.reduce((v:number,id:number)=>v+n(byId.get(id)?.top3_weighted_avg),0),autosub_ev:sol.autosubEv});
  }catch(e:any){return Response.json({error:String(e?.message||e)},{status:500})}
});