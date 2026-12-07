// Trusted match-specific health decisions can change fantasy selection before
// the deadline. Refresh only when the active forecast still uses a different
// probability, not every time the same evidence is checked by the provider.
export function verifiedHealthForecastChanges({availability=[],projections=[],now,deadline}){
  if(!Number.isFinite(now)||!Number.isFinite(deadline)||now>=deadline)return [];
  const previous=new Map(projections.map(p=>[Number(p.player_id),p.availability_probability]));
  return availability.flatMap(row=>{
    const id=Number(row.player_id), before=previous.get(id), after=row.availability_probability;
    const checked=Date.parse(row.detail_source_updated_at);
    if(row.detail_source_label!=='independently_verified_health_update'||
       !/^https:\/\//.test(row.detail_source_url||'')||!Number.isFinite(checked)||
       checked>now+60000||checked<now-86400000||before==null||after==null)return [];
    const x=Number(before),y=Number(after);
    return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=1&&y>=0&&y<=1&&Math.abs(x-y)>.001?[id]:[];
  });
}
