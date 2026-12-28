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
  const myCaptain=mySquad?.captain||null
  const captainAlternative=myCaptain&&mySquad?.topPlayer?.player_id!==myCaptain?.player_id&&
    Number(mySquad?.topPlayer?.xfp||0)>Number(myCaptain?.xfp||0)+.25?mySquad?.topPlayer:null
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
        <h1>{mySquad?.hasSquad
          ? <>Beklenen puan<br/><span>{Number(mySquad.xiXfp||0).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1})} xFP</span></>
          : <>Haftanın tahminleri</>}</h1>
        <div className="home-intro-actions" aria-label="Hızlı erişim">
          <Link href="/squad" className="cta home-cta-btn home-cta-primary">{mySquad?.hasSquad?'Kadromu aç':'Kadromu kur'} →</Link>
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



    {mySquad?<section className="card home-decision-center" aria-labelledby="home-decision-title">
      <div className="home-decision-head">
        <div className="home-decision-heading">
          <span className="eyebrow">MH{run?.gameweek||'—'} • KADROM</span>
          <h2 id="home-decision-title">Haftalık kontroller</h2>
        </div>
        <Link href="/squad" className="home-decision-link">Kadroyu aç <span aria-hidden="true">→</span></Link>
      </div>
      {mySquad.hasSquad?<div className="home-decision-grid">
        <div className="home-decision-item home-decision-points">
          <span className="home-decision-label">İlk 11 + kaptan</span>
          <div className="home-decision-value"><strong>{Number(mySquad.xiXfp||0).toFixed(1)}</strong><span>xFP</span></div>
          <p>Kaptan dahil</p>
        </div>
        <div className={'home-decision-item home-decision-risk'+(Number(mySquad.riskCount||0)>0?' has-risk':' is-clear')}>
          <span className="home-decision-label">Oynama riski</span>
          <div className="home-decision-value"><strong>{Number(mySquad.riskCount||0)}</strong><span>{Number(mySquad.riskCount||0)>0?'Kontrol gerekli':'Uyarı yok'}</span></div>
          <p>{mySquad.riskPlayer?<><Link href={'/players/'+mySquad.riskPlayer.player_id}>{playerLabel(mySquad.riskPlayer)}</Link> için dakika ve ilk 11 sinyallerine bak.</>:'Kadronun ana süre ve uygunluk eşiklerinde uyarı yok.'}</p>
        </div>
        <div className="home-decision-item home-decision-captain">
          <span className="home-decision-label">Kaptan tercihin</span>
          <strong className="home-decision-captain-name">{myCaptain?playerLabel(myCaptain):'Kaptan seçilmedi'}</strong>
          <p>{captainAlternative?<><Link href={'/players/'+captainAlternative.player_id}>{playerLabel(captainAlternative)}</Link> daha yüksek xFP’li bir alternatif.</>:myCaptain?'Kaptanını diğer ilk 11 adaylarıyla karşılaştır.':'Kadro ekranından kaptanını belirle.'}</p>
        </div>
      </div>:<p className="home-decision-empty">Henüz kayıtlı 15 kişilik kadron yok. Kadronu kaydettiğinde bu haftanın xFP, kaptan ve risk özeti burada görünecek.</p>}
      {mySquad.hasSquad?<details className="home-decision-method">
        <summary>Risk eşikleri nasıl hesaplanıyor?</summary>
        <p>Oynama uygunluğu %80, ilk 11 ihtimali %55 veya beklenen süre 45 dakikanın altındaysa kontrol önerilir. Bu kesin oynamama ya da transfer tavsiyesi değildir.</p>
      </details>:null}
    </section>:null}

    <nav className="quick-week" aria-label="Haftalık araçlar">
      <Link href="/squads">Kadro önerileri →</Link>
      <Link href="/availability">Sakatlık ve cezalar →</Link>
      <Link href="/teams">Takımlar →</Link>
      <Link href="/sss">Puan rehberi →</Link>
      <Link href="/pricing" aria-label="GELİŞMİŞ • Tavan analizi">İlk 25 ve P90 →</Link>
    </nav>
  </div>
}
