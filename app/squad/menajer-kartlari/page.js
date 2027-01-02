import Link from 'next/link'
import AccessGate from '@/components/AccessGate'
import SeasonCardPlanner from '@/components/SeasonCardPlanner'
import {getAuthState,getSeasonCardPlannerInputs} from '@/lib/data'
import {reportServerError} from '@/lib/observability'

export const metadata={alternates:{canonical:'/squad/menajer-kartlari'},description:'Menajer kartlarının kalan haftalardaki kullanımını planla.',title:'Menajer Kartı Planlayıcısı'}
export default async function ManagerCardPlannerPage(){
  const auth=await getAuthState()
  return <div className="profile-page">
    <div className="section-title"><div><span className="eyebrow">SEZON STRATEJİSİ</span><h1>Menajer Kartı Planlayıcısı</h1><p className="muted">Kalan haklarını gir, sezonun hangi haftasında hangi kartın daha çok puan getirebileceğini gör.</p></div>
      <Link href="/squad" className="secondary">Benim Kadrom</Link></div>
    {!auth.signedIn?<AccessGate tier="member" title="Kart planına erişmek için giriş yap." description="Kalan kart haklarına göre sezon planını oluştur."/>:
      auth.plan!=='pro'?<AccessGate tier="pro" title="Gelişmiş menajer kartı optimizasyonu" description="Kalan haftaların fikstür ve puan potansiyelini karşılaştır."/>:
      <PlannerBody userId={auth.userId}/>}
  </div>
}
async function PlannerBody({userId}){
  let inputs
  try{inputs=await getSeasonCardPlannerInputs()}catch(error){reportServerError('card-planner:inputs',error);return <div className="card"><p>Planlama verileri yüklenemedi. Biraz sonra yeniden dene.</p></div>}
  if(!inputs)return <div className="card"><p>Henüz kullanılabilir bir model koşusu yok.</p></div>
  return <SeasonCardPlanner inputs={inputs} storageKey={'season-card-rights-2026-27:'+userId}/>
}
