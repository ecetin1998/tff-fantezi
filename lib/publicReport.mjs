export function publicReport(weeks,forecasts,actuals){
  const scores=new Map()
  for(const row of actuals){
    if(!row.is_final||row.points==null)continue
    const key=row.gameweek+'/'+row.player_id
    const tally=scores.get(key)||{points:0,minutes:0}
    tally.points+=Number(row.points)
    tally.minutes+=Number(row.minutes||0)
    scores.set(key,tally)
  }
  return weeks.filter(w=>w.status==='closed'&&w.prediction_mode==='live_frozen').map(w=>{
    const errors=[]
    for(const row of forecasts){
      if(!w.run_id||row.run_id!==w.run_id||row.gameweek!==w.gameweek||row.predicted_xfp==null)continue
      const tally=scores.get(w.gameweek+'/'+row.player_id)
      if(tally?.minutes>0)errors.push(Math.abs(tally.points-Number(row.predicted_xfp)))
    }
    return {week:w.gameweek,xi:w.recommended_xi_points,captain:w.captain_points,
      sample:errors.length,mae:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null}
  })
}
