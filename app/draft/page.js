import Link from 'next/link'
import DraftRoom from '@/components/DraftRoom'
import {getAuthState,getCurrentRun,getProOverlayForRun} from '@/lib/data'

export const metadata={alternates:{canonical:'/draft'},description:'Draft Arena ile arkadaşlarınla veya bilgisayara karşı fantezi kadrosu seç.',title:'Canlı Draft Odası'}
export const dynamic='force-dynamic'

export default async function DraftPage({searchParams}){
  const [auth,params]=await Promise.all([getAuthState(),searchParams])
  if(!auth?.userId) return <section className="auth-wrap">
    <div className="card auth-card">
      <span className="eyebrow">2–8 KİŞİLİK CANLI DRAFT</span>
      <h1>Arkadaşlarınla aynı draft odasına gir.</h1>
      <p>Oda oluşturmak, davet koduyla katılmak ve seçim yapmak için ücretsiz üyelik yeterli.</p>
      <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
        <Link className="cta" href="/login">Giriş yap</Link>
        <Link className="secondary" href="/signup">Ücretsiz üye ol</Link>
      </div>
    </div>
  </section>
  const isPro=auth.plan==='pro'
  const run=isPro?await getCurrentRun():null
  const rows=run?.id?await getProOverlayForRun(run.id).catch(()=>[]):[]
  const initialMetrics=rows.map(({player_id,p90,six_plus_probability})=>({player_id,p90,six_plus_probability}))
  return <DraftRoom isPro={isPro} initialRunId={run?.id||null} initialMetrics={initialMetrics} initialRoom={typeof params?.room==='string'?params.room:''}
    initialInvite={typeof params?.join==='string'?params.join:''}/>
}
