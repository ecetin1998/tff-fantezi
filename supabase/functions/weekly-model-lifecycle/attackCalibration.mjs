// Changes conditional shares within the team only. The final two slots are
// overwritten on every refresh so earlier calibrations cannot compound.
const known=v=>v!=null && v!=="" && Number.isFinite(Number(v)) && Number(v)>=0
const sum=(xs,k)=>xs.reduce((n,x)=>n+x[k],0)
const rate=(xs,k)=>90*sum(xs,k)/sum(xs,"m")
const cap=(x,maximum)=>Math.min(maximum,Math.max(0,x))
export function attackFactors(position,rows){
  const out={goal:1,assist:1}
  if(position==="GK"||rows.length<6||sum(rows,"m")<450)return out
  const recent=rows.slice(0,3),prior=rows.slice(3,8)
  if(position==="DEF"&&rows.every(r=>known(r.s)&&known(r.g))){
    const shots=rate(rows,"s"), xg=rate(rows,"g")
    const repeat=rows.filter(x=>x.s>0).length
    // Larger regression for chance totals resting on very few opportunities.
    const exposure=cap((xg-.025)/.075,1)
    const sparse=cap((1.15-shots)/.85,1)
    const concentrated=cap((4-repeat)/3,1)
    out.goal=1-cap(.20*exposure+.14*sparse+.12*concentrated,.42)
  }
  if(prior.length!==5||sum(recent,"m")<180||sum(prior,"m")<270)return out
  function lift(count,quality,floor,minimum){
    if(!rows.every(r=>known(r[count]))||!recent.every(r=>known(r[quality])))return 0
    if(recent.filter(r=>r[count]>0&&r[quality]>0).length<2)return 0
    if(Math.max(...recent.map(r=>r[count]))>.65*sum(recent,count))return 0
    const activity=rate(recent,count), baseline=rate(prior,count)
    if(activity<floor||activity<1.25*baseline||activity-baseline<.75)return 0
    const chance=rate(recent,quality)
    if(chance<minimum)return 0
    const previous=prior.filter(r=>known(r[quality]))
    if(previous.length<3||sum(previous,"m")<180||(chance<1.1*rate(previous,quality)&&chance<2*minimum))return 0
    return cap(.09*Math.log((activity+.5)/(baseline+.5)),.09)
  }
  // Require broader involvement as well as chance quality. A spike in
  // shots without an increase in total attacking activity is insufficient.
  if(!rows.every(r=>known(r.k)&&known(r.s)))return out
  const involvement=xs=>rate(xs,"s")+rate(xs,"k")
  if(involvement(recent)<Math.max(3,1.5*involvement(prior),involvement(prior)+1.5))return out
  const creation=lift("k","a",1.5,.10)
  if(creation>0&&(position==="MID"||position==="FWD"))out.goal+=lift("s","g",2,.2)
  out.assist+=creation
  return out
}
export function freezeAttack(rates,position,week,cutoff,weekly,advanced,verified){
  if(week<16)return ""
  const limit=new Date(cutoff).getTime()
  const before=s=>s&&new Date(s).getTime()<limit
  const index=(xs,key)=>new Map((xs||[]).filter(x=>before(x[key])).map(x=>[Number(x.gameweek),x]))
  const acts=index(advanced,"source_updated_at"), evidence=index(verified,"observed_at")
  const rows=(weekly||[]).filter(x=>x.is_final===true&&x.minutes>0&&x.gameweek<week&&x.gameweek>=week-10&&before(x.source_updated_at))
    .sort((a,b)=>b.gameweek-a.gameweek).slice(0,8).map(w=>{
      const v=evidence.get(Number(w.gameweek)), t=acts.get(Number(w.gameweek))
      const num=x=>known(x)?Number(x):null
      return {week:Number(w.gameweek),m:Number(w.minutes),s:num(v?.shots??t?.shots),k:num(v?.key_passes??(String(t?.source||"").includes("UNMEASURED")?null:t?.key_passes)),g:num(v?.xg),a:num(v?.xa)}
    })
  const f=new Set(rows.map(r=>r.week)).size===rows.length?attackFactors(position,rows):{goal:1,assist:1}
  if(rates.length===14)rates.push(1)
  rates[15]=Number(f.goal.toFixed(6))
  rates[16]=Number(f.assist.toFixed(6))
  return " • attack-calibration-v1 g="+rates[15]+" a="+rates[16]
}
