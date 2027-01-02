// Run only after the original XI and captain are final. Keep the same position
// quotas. Grouping by club lets us forget its count once we move to the next.
export function fixedBench(rows,xi,original,rules){
  const starters=new Set(xi)
  const limit=rules.effectiveBudget===undefined?rules.budget:rules.effectiveBudget
  const cost=row=>Math.round(Number(row.price)*100)
  const first=rows.filter(r=>starters.has(Number(r.player_id)))
  const budget=Number.isFinite(Number(limit))&&limit!=null?Math.round(100*Number(limit))-first.reduce((a,r)=>a+cost(r),0):Infinity
  const need=original.map(r=>r.position).sort().join(',')
  const clubs=new Map()
  for(const row of rows){
    if(starters.has(Number(row.player_id))||!need.split(',').includes(row.position))continue
    if(!clubs.has(row.team_id))clubs.set(row.team_id,[])
    clubs.get(row.team_id).push(row)
  }
  let states=new Map([['',{players:[],left:need,spent:0,points:0}]])
  for(const [team,options] of clubs){
    const room=Number(rules.max_per_club||3)-first.filter(r=>r.team_id===team).length
    if(room<=0)continue
    const local=new Map()
    for(const state of states.values())local.set(state.left+'|'+state.spent+'|0',{...state,count:0})
    for(const row of options){
      for(const state of [...local.values()]){
        if(state.count>=room||!state.left||state.spent+cost(row)>budget)continue
        const positions=state.left.split(',')
        const index=positions.indexOf(row.position)
        if(index<0)continue
        positions.splice(index,1)
        const left=positions.join(','),spent=state.spent+cost(row),count=state.count+1
        const points=state.points+Math.round(Number(row.xfp)*1e6)
        const key=left+'|'+spent+'|'+count
        if((local.get(key)?.points??-Infinity)<points)local.set(key,{left,spent,count,points,players:[...state.players,row]})
      }
    }
    states=new Map()
    for(const state of local.values()){
      const key=state.left+'|'+state.spent
      if((states.get(key)?.points??-Infinity)<state.points)states.set(key,state)
    }
  }
  const best=[...states.values()].filter(s=>!s.left).sort((a,b)=>b.points-a.points||a.spent-b.spent)[0]
  if(!best)throw new Error('No legal bench for fixed XI')
  return best.players
}
