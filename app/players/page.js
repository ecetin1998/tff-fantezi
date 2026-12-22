import PlayersTable from '@/components/PlayersTable'
import {getPlayersWithProjection,getAuthState,getForecastRun,getProOverlayForRun} from '@/lib/data'

// Week-aware HTML must not be frozen at build time or kept in Worker ISR
// when the active model is promoted; data fetching stays in run-scoped caches.
export const dynamic='force-dynamic'
export const metadata={title:'Oyuncu Analizi',description:'Süper Lig fantezi oyuncuları için xFP, ilk 11 ihtimali, beklenen dakika, puan aralığı ve fiyat/performans analizi.'}

export default async function Players(){
  const pool=getPlayersWithProjection()
  const [auth,forecast]=await Promise.all([getAuthState(),getForecastRun()])
  const pro=auth.plan==='pro'&&forecast?.id
    ?getProOverlayForRun(forecast.id).catch(()=>null):null
  const [{players,run},rows]=await Promise.all([pool,pro])
  const active=(players||[]).filter(p=>p.active)
  const metrics=new Map((rows||[]).map(row=>[Number(row.player_id),row]))
  const ready=auth.plan==='pro'&&run?.id===forecast?.id&&active.length>0&&active.every(p=>metrics.has(Number(p.id)))
  const initial=ready?active.map(p=>{
    const {p25,p75,p90,six_plus_probability,expected_goals,expected_assists,top25_score,top25_rank}=metrics.get(Number(p.id))
    return {...p,projection:{...p.projection,p25,p75,p90,six_plus_probability,expected_goals,expected_assists,top25_score,top25_rank}}
  }):active
  const teams=[...new Set(active.map(p=>p.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'))
  return <>
    <div className="section-title"><div><span className="eyebrow">OYUNCU HAVUZU</span><h1>MH{run?.gameweek||'—'} Oyuncu Analizi</h1></div><span className="muted">{active.length} oyuncu • karar odaklı görünüm</span></div>
    <PlayersTable key={`${run?.id}-${auth.tier}-${ready}`} players={initial} total={active.length} page={1} pageCount={1} teams={teams} filters={{q:'',team:'',pos:'',sort:'xfp',dir:'desc',page:1}} accessTier={auth.tier} initialOverlayReady={ready} staticPool runId={run?.id||null}/>
  </>
}
