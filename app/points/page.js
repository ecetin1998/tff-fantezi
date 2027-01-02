import WeeklyPointsTable from '@/components/WeeklyPointsTable'
import { getWeeklyPoints } from '@/lib/data'

// Reduce KV ISR writes for read-heavy historical data.
// Week-aware HTML must not be frozen at build time or kept in Worker ISR
// when the active model is promoted; data fetching stays in run-scoped caches.
export const dynamic='force-dynamic'
export const metadata={alternates:{canonical:'/points'},description:'Oyuncuların kesinleşen haftalık ve sezonluk fantezi puanları.',title:'Fantezi Puanları'}

export default async function WeeklyPoints(){
  const {players,throughGameweek,finalThroughGameweek}=await getWeeklyPoints()
  return <>
    <div className="section-title">
      <div><span className="eyebrow">GERÇEK FANTEZİ PUANLARI</span><h1>Haftalık Fantezi Puanları</h1></div>
      <span className="muted">MH1–MH{throughGameweek||'—'} • kesinleşen MH{finalThroughGameweek||'—'} • 0 dk maçlar form hesabına dahil değil</span>
    </div>
    <WeeklyPointsTable players={players} throughGameweek={throughGameweek} finalThroughGameweek={finalThroughGameweek}
      initialFilters={{q:'',team:'',pos:'',sort:'total',week:'',dir:'desc',page:1}}/>
  </>
}
