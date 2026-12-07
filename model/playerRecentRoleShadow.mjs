// Forecast experiment only: not connected to production.
export const VERSION = 'recent-comparable-role-balanced-v2';
export const SPEC = Object.freeze({lookback:6,minRecords:3,ageDecay:.88,minuteScale:20,
  xiScale:.5,evidencePrior:1.25,minEffectiveEvidence:.6,strength:.35});
const num=Number.isFinite;
function validateDistribution(hist){
  if(!Array.isArray(hist)||!hist.length||hist.some(([s,p],i)=>
    !Number.isInteger(s)||!num(p)||p<=0||(i>0&&hist[i-1][0]>=s))||
    Math.abs(hist.reduce((n,x)=>n+x[1],0)-1)>1e-8)throw Error('Invalid baseline distribution');
}
function mix(base,other,w){
  if(w===0)return base;
  const b=new Map(base.map(([s,p])=>[s,p*(1-w)]));
  for(const [s,p] of other)b.set(s,(b.get(s)||0)+p*w);
  return [...b].filter(x=>x[1]>0).sort((x,y)=>x[0]-y[0]);
}
export function estimateTeamBalanced({history,rows,week,cutoff}){
  const cut=Date.parse(cutoff), h=new Map(), teams=new Map();
  if(!Number.isInteger(week)||!num(cut)||!Array.isArray(rows)||!rows.length||
     new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid frozen target');
  const seen=new Set();
  for(const x of history){
    const fk=Date.parse(x.firstKickoffAt), fr=Date.parse(x.forecastAt), act=Date.parse(x.actualAvailableAt);
    if(!Number.isInteger(x.week)||x.week>=week||!Number.isInteger(x.id)||
      ![fk,fr,act].every(num)||!(fr<fk&&fk<=act&&act<cut)||
      !num(x.minutes)||x.minutes<0||x.minutes>90||!num(x.xi)||x.xi<0||x.xi>1||
      !Number.isInteger(x.actualMinutes)||x.actualMinutes<0||x.actualMinutes>130||
      !Number.isInteger(x.actualPoints)||seen.has(x.week+':'+x.id))throw Error('Unverified or future actual');
    seen.add(x.week+':'+x.id);
    if(x.week<week-SPEC.lookback)continue;
    if(!h.has(x.id))h.set(x.id,[]);
    h.get(x.id).push(x);
  }
  const props=rows.map(r=>{
    const fr=Date.parse(r.forecastAt),fk=Date.parse(r.firstKickoffAt);
    if(!num(fr)||!num(fk)||fr!==cut||fr>=fk||!Number.isInteger(r.id)||
       !Number.isInteger(r.team)||!num(r.minutes)||r.minutes<0||r.minutes>90||
       !num(r.xi)||r.xi<0||r.xi>1||!num(r.appearance)||r.appearance<0||r.appearance>1)
      throw Error('Invalid target/fixture identity');
    validateDistribution(r.hist);
    const prior=h.get(r.id)||[];
    let weight=0, delta=0, empirical=[];
    if(!r.hardUnavailable&&r.appearance>=.02&&prior.length>=SPEC.minRecords){
      let n=0, min=0;const freq=new Map();
      for(const z of prior){
        const w=SPEC.ageDecay**(week-1-z.week)*Math.exp(-(((z.minutes-r.minutes)/SPEC.minuteScale)**2)-((z.xi-r.xi)/SPEC.xiScale)**2);
        n+=w;min+=w*Math.min(z.actualMinutes,90);
        freq.set(z.actualPoints,(freq.get(z.actualPoints)||0)+w);
      }
      if(n>=SPEC.minEffectiveEvidence){
        weight=SPEC.strength*n/(n+SPEC.evidencePrior);
        delta=weight*(min/n-r.minutes);
        empirical=[...freq].map(([s,w])=>[s,w/n]);
      }
    }
    const t=teams.get(r.team)||{plus:0,minus:0};
    t.plus+=Math.max(0,delta);t.minus+=Math.max(0,-delta);teams.set(r.team,t);
    return {r,weight,delta,empirical};
  });
  return props.map(({r,weight,delta,empirical})=>{
    const {plus,minus}=teams.get(r.team);
    const k=delta>0?Math.min(1,minus/plus):delta<0?Math.min(1,plus/minus):1;
    const adj=weight*k;
    const hist=mix(r.hist,empirical,adj);
    return {id:r.id,team:r.team,minutes:r.minutes+k*delta,weight:adj,hist,
      xfp:hist.reduce((n,[x,p])=>n+x*p,0)};
  });
}
