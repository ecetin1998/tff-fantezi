import Link from 'next/link'
import SignupSuccessDialog from '@/components/SignupSuccessDialog'
import { getHomeOverview, getMySquadOverview } from '@/lib/data'
import { teamCssVars, teamHref } from '@/lib/teamThemes'
import {playerLabel} from '@/lib/playerPresentation'

// Do not cache a timestamp-dependent freshness badge in ISR/KV.
export const dynamic='force-dynamic'
export const metadata={
  title:{absolute:'Fantezi Lig Rehberi'},
  description:'Fantezi Lig için her maç haftası güncellenen kadro önerisi, kaptan adayları, oyuncu xFP tahminleri, maç olasılıkları ve sakatlık-ceza listesi.',
  alternates:{canonical:'/'},
}

export default async function Home(){
  const [overview,savedSquad]=await Promise.all([getHomeOverview(),getMySquadOverview()])
  const {run,best,value,teamXfpLeader,playerCount,matchCount}=overview
  // Use per-request authenticated squad data only when it belongs to this exact
  // current run; never place it in the globally shared home overview cache.
  const mySquad=savedSquad?.run?.id===run?.id?savedSquad:null
  const latestDataAt=run?.decision_data_at||run?.source_updated_at||null
  const sourceUpdated=latestDataAt?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(latestDataAt)):'—'
  const modelUpdated=run?.generated_at?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(run.generated_at)):'—'
  const sourceAgeHours=run?.decision_data_age_hours!=null&&Number.isFinite(Number(run?.decision_data_age_hours))?Number(run.decision_data_age_hours):Infinity
  const sourceFresh=sourceAgeHours<=24
  const freshnessLabel=!Number.isFinite(sourceAgeHours)?'Bilinmiyor':sourceAgeHours<1?'1 saatten yeni':sourceAgeHours<24?`${Math.round(sourceAgeHours)} saat önce`:`${Math.round(sourceAgeHours/24)} gün önce`
  const simulationLabel=Number(run?.simulation_count||0)>=1000?`${Math.round(Number(run.simulation_count)/1000)}K`:String(run?.simulation_count||'—')
  const highlights=[
    {
      label:`MH${run?.gameweek||'—'} xFP lideri`,
      title:playerLabel(best),meta:`${best?.team||'—'}`,
      val:Number(best?.projection?.xfp||0).toFixed(2),unit:'xFP',
      href:best?'/players/'+best.id:'/players',team:best?.team,
    },
    {
      label:`MH${run?.gameweek||'—'} fiyat / performans`,
      title:playerLabel(value),meta:`${value?.team||'—'}`,
      val:Number(value?.projection?.value_score||0).toFixed(2),unit:'xFP/m',
      href:value?'/players/'+value.id:'/players',team:value?.team,
    },
    {
      label:`MH${run?.gameweek||'—'} takım lideri`,
      title:teamXfpLeader?.name||'—',
      meta:`${teamXfpLeader?.player_count||0} aktif oyuncu`,
      val:Number(teamXfpLeader?.total_xfp||0).toFixed(2),unit:'xFP',
      href:teamHref(teamXfpLeader?.name,teamXfpLeader?.id),team:teamXfpLeader?.name,
    },
  ]

  return <div className="home-shell">
    <SignupSuccessDialog/>
    <section className="home-intro-layout">
      <div className="card home-intro-hero">
        <div className="home-hero-kicker">
          <span className="eyebrow">{mySquad?.hasSquad?'İlk 11 + kaptan':'Süper Lig'}</span>
          <span className="home-live-pill">MH{run?.gameweek||'—'}{run?.is_preview?' ön tahmini':''}</span>
        </div>
        <h1 className="home-mobile-title">{mySquad?.hasSquad
          ? <>Beklenen puan<br/><span>{Number(mySquad.xiXfp||0).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1})} xFP</span></>
          : <>Haftanın tahminleri</>}</h1>
        <div className="home-brand-block">
          <h1>Fantezi Lig Rehberi</h1>
          <p>Veriyi oku.<br/>Kararı sen ver.</p>
        </div>
        <div className="home-intro-actions" aria-label="Hızlı erişim">
          <Link href="/squad" className="cta home-cta-btn home-cta-primary">{mySquad?.hasSquad?'Kadromu aç':'Kadromu kur'} {mySquad?.hasSquad && <span className="home-squad-score">· {Number(mySquad.xiXfp||0).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1})} xFP</span>} →</Link>
          <Link href="/players" className="secondary home-cta-btn home-cta-outline">Oyuncuları incele</Link>
          <Link href="/matches" className="secondary home-cta-btn home-cta-outline">Maç modeline git</Link>
        </div>
        <div className="home-hero-mini">
          <div><b>{playerCount}</b><span>aktif oyuncu</span></div>
          <div><b>{matchCount}</b><span>haftalık maç</span></div>
          <div><b>{simulationLabel}</b><span>simülasyon</span></div>
        </div>
      </div>

      <aside className="home-highlight-grid">
        {highlights.map(h=><Link key={h.label} className="card spotlight-card home-highlight-card team-accent-card" style={teamCssVars(h.team)} href={h.href}>
          <span>{h.label}</span>
          <b>{h.title}</b>
          <small>{h.meta}</small>
          <strong>{h.val} <em>{h.unit}</em></strong>
        </Link>)}
        <div className={`card spotlight-card home-status-card home-status-ready ${sourceFresh?'fresh':'stale'}`}>
          <span>Son güncelleme</span>
          <b>{run?.status==='ready'?'Hazır':'Hazırlanıyor'}</b>
          <small>Sakatlık/ceza: {freshnessLabel}<br/>Kaynak {sourceUpdated} • model {modelUpdated}</small>
          <strong>{sourceFresh?'Güncel':'Tazelik kontrolü'}</strong>
        </div>
      </aside>
    </section>
    {run?.is_preview?<p>MH{run.results_gameweek} puanları henüz kesinleşmedi.</p>:null}

    <nav className="quick-week" aria-label="Haftalık araçlar">
      <Link href="/squads">Kadro önerileri →</Link>
      <Link href="/availability">Sakatlık ve cezalar →</Link>
      <Link href="/teams">Takımlar →</Link>
      <Link href="/sss">Puan rehberi →</Link>
      <Link href="/pricing" aria-label="GELİŞMİŞ • Tavan analizi">İlk 25 ve P90 →</Link>
    </nav>
  </div>
}
