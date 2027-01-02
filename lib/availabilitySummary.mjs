export function availabilitySummary(rows){
  const counts={injuries:0,suspensions:0,risk:0}
  for(const {availability_type:type} of rows)if(Object.hasOwn(counts,type))counts[type]++
  return counts
}
export const xiLabel=row=>row.xi_probability==null?'—':'%'+Math.round(Number(row.xi_probability)*100)
