import {availabilitySummary} from '@/lib/availabilitySummary.mjs'
import AvailabilityTable from '@/components/AvailabilityTable'
import AccessGate from '@/components/AccessGate'
import { getAuthState, getAvailability } from '@/lib/data'

export const metadata={alternates:{canonical:'/availability'},description:'Süper Lig’de sakatlık, ceza, ilk 11 ihtimali ve beklenen dönüş bilgileri.',title:'Sakatlık ve Ceza Durumu'}

// Week-aware HTML must not be frozen at build time or kept in Worker ISR
// when the active model is promoted; data fetching stays in run-scoped caches.
export const dynamic='force-dynamic'

export default async function Availability(){
  const [auth,{run,rows}]=await Promise.all([getAuthState(),getAvailability()])
  const visibleRows=auth.tier==='visitor'?rows.slice(0,8):rows
  return <>
    <div className="section-title">
      <div>
        <span className="eyebrow">SAKATLIK & CEZA</span>
        <h1>MH{run?.gameweek||'—'} Durum Takibi</h1>
      </div>
      <span className="muted">{auth.tier==='visitor'?`${rows.length} kaydın ${visibleRows.length}'i gösteriliyor`:rows.length+' kayıt'}</span>
    </div>
    <AvailabilityTable counts={availabilitySummary(rows)} rows={visibleRows} freshnessAt={run?.availability_checked_at||null}/>
    {auth.tier==='visitor'&&rows.length>visibleRows.length?<AccessGate
      compact
      tier="member"
      eyebrow="ÜCRETSİZ ÜYELİK"
      title="Tüm sakatlık ve ceza listesini aç."
      description="Ücretsiz hesapla güncel uygunluk listesinin tamamını ve Benim Kadrom alanını kullanabilirsin."
    />:null}
  </>
}
