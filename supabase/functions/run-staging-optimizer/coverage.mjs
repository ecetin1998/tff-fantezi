// The expected cohort is the exact replay input set, not a season-wide constant.
// Incomplete or substituted IDs must fail closed before any squad is deleted.
const numeric=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))
const id=v=>numeric(v)&&Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):null
export function samePlayerIds(expected,actual){
  const a=expected.map(id),b=actual.map(id)
  if(!a.length||a.length!==b.length||a.includes(null)||b.includes(null))return false
  const A=new Set(a),B=new Set(b)
  return A.size===a.length&&B.size===b.length&&a.every(v=>B.has(v))
}
export function completeTop3(row){
  if(!numeric(row.top3_weighted_avg)||!numeric(row.top3_coverage))return false
  const outcomes=row.top3_outcomes
  if(!Array.isArray(outcomes)||outcomes.length<1||outcomes.length>3)return false
  if(outcomes.some(x=>!numeric(x?.points)||!Number.isInteger(Number(x.points))||!numeric(x?.probability)||Number(x.probability)<=0||Number(x.probability)>1))return false
  if(new Set(outcomes.map(x=>Number(x.points))).size!==outcomes.length)return false
  const sum=outcomes.reduce((s,x)=>s+Number(x.probability),0)
  const weighted=outcomes.reduce((s,x)=>s+Number(x.points)*Number(x.probability),0)/sum
  // Sim finalization stores probabilities/coverage to 6 decimals and mean to 3.
  return sum<=1.000003&&Math.abs(sum-Number(row.top3_coverage))<=0.000003&&Math.abs(weighted-Number(row.top3_weighted_avg))<=0.001
}
export function optimizerCoverage(expectedIds,joinedRows,activeIds){
  return samePlayerIds(expectedIds,joinedRows.map(x=>x.player_id))&&
    samePlayerIds(expectedIds,activeIds)&&joinedRows.every(completeTop3)
}
