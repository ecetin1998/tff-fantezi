import Link from 'next/link'
import SignupSuccessDialog from '@/components/SignupSuccessDialog'
import { getHomeOverview, getMySquadOverview } from '@/lib/data'
import { teamCssVars, teamHref } from '@/lib/teamThemes'
import {playerLabel} from '@/lib/playerPresentation'

// Do not cache a timestamp-dependent freshness badge in ISR/KV.
export const dynamic='force-dynamic'
export const metadata={
  title:{absolute:'Fantezi Lig Rehberi — Fantezi Lig Kadro Önerisi, Kaptan ve Oyuncu Analizi'},
  description:'Fantezi Lig için her maç haftası güncellenen kadro önerisi, kaptan adayları, oyuncu xFP tahminleri, maç olasılıkları ve sakatlık-ceza listesi.',
  alternates:{canonical:'/'},
}

export default async function Home(){
  const [overview,savedSquad]=await Promise.all([getHomeOverview(),getMySquadOverview()])
  const {run,best,value,teamXfpLeader,top25,playerCount,matchCount}=overview
  // Use per-request authenticated squad data only when it belongs to this exact
  // current run; never place it in the globally shared home overview cache.
  const mySquad=savedSquad?.run?.id===run?.id?savedSquad:null
  const myCaptain=mySquad?.captain||null
  const captainAlternative=myCaptain&&mySquad?.topPlayer?.player_id!==myCaptain?.player_id&&
    Number(mySquad?.topPlayer?.xfp||0)>Number(myCaptain?.xfp||0)+.25?mySquad?.topPlayer:null
  const latestDataAt=run?.decision_data_at||run?.source_updated_at||null
  const sourceUpdated=latestDataAt?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(latestDataAt)):'—'
  const modelUpdated=run?.generated_at?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(run.generated_at)):'—'
  const sourceAgeHours=Number.isFinite(Number(run?.decision_data_age_hours))?Number(run.decision_data_age_hours):Infinity
  const sourceFresh=sourceAgeHours<=24
  const freshnessLabel=!Number.isFinite(sourceAgeHours)?'Bilinmiyor':sourceAgeHours<1?'1 saatten yeni':sourceAgeHours<24?`${Math.round(sourceAgeHours)} saat önce`:`${Math.round(sourceAgeHours/24)} gün önce`
  const simulationLabel=Number(run?.simulation_count||0)>=1000?`${Math.round(Number(run.simulation_count)/1000)}K`:String(run?.simulation_count||'—')
  const highlights=[
    {
      label:`MH${run?.gameweek||'—'} xFP lideri`,
      title:playerLabel(best),meta:`${best?.team||'—'} • en yüksek ortalama beklenti`,
      val:Number(best?.projection?.xfp||0).toFixed(2),unit:'xFP',
      href:best?'/players/'+best.id:'/players',team:best?.team,
    },
    {
      label:`MH${run?.gameweek||'—'} fiyat / performans`,
      title:playerLabel(value),meta:`${value?.team||'—'} • bütçe başına en güçlü verim`,
      val:Number(value?.projection?.value_score||0).toFixed(2),unit:'xFP/m',
      href:value?'/players/'+value.id:'/players',team:value?.team,
    },
    {
      label:`MH${run?.gameweek||'—'} takım beklenen fantezi puanı lideri`,
      title:teamXfpLeader?.name||'—',
      meta:`${teamXfpLeader?.player_count||0} aktif oyuncu • takım beklenen fantezi puanı`,
      val:Number(teamXfpLeader?.total_xfp||0).toFixed(2),unit:'xFP',
      href:teamHref(teamXfpLeader?.name,teamXfpLeader?.id),team:teamXfpLeader?.name,
    },
{
      label:'GELİŞMİŞ • Tavan analizi',
      title:'İlk 25 ve P90',
      meta:'yüksek skor adayları • gelişmiş dağılım',
      val:'GELİŞMİŞ',unit:'analiz',
      href:'/pricing',team:null,
    },
  ]

  return <div className="home-shell">
    <SignupSuccessDialog/>
    <section className="home-intro-layout">
      <div className="card home-intro-hero">
        <div className="home-hero-kicker">
          <span className="eyebrow">SÜPER LİG FANTEZİ ANALİZ PLATFORMU</span>
          <span className="home-live-pill">MH{run?.gameweek||'—'}{run?.is_preview?' ön tahmini':''} • {simulationLabel} simülasyon</span>
        </div>
        <h1>Fantezi Lig Rehberi<br/><span>Veriyi oku, kararı sen ver.</span></h1>
        <p>Oyuncu rolü, dakika ihtimali, maç modeli ve puan dağılımını tek bir karar ekranında birleştiriyoruz. Tek bir “doğru kadro” yerine, nedenini görebildiğin daha güçlü seçimler yap.</p>
        <div className="home-intro-actions" aria-label="Hızlı erişim">
          <Link href="/players" className="cta home-cta-btn home-cta-primary">Oyuncuları incele</Link>
          <Link href="/squad" className="secondary home-cta-btn home-cta-outline">Kadromu kur</Link>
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
        <div className="card spotlight-card home-status-card home-status-week">
          <span>Yayınlanan hafta</span>
          <b>MH{run?.gameweek||'—'}</b>
          <small>{matchCount} maç • {playerCount} oyuncu • {simulationLabel} simülasyon{run?.is_preview?<><br/>MH{run.results_gameweek} puanları kapanış bekliyor.</>:null}</small>
          <strong>{run?.is_preview?'Ön tahmin':'Canlı'} <em>model</em></strong>
        </div>
        <div className={`card spotlight-card home-status-card home-status-ready ${sourceFresh?'fresh':'stale'}`}>
          <span>Model & veri durumu</span>
          <b>{run?.status==='ready'?'HAZIR':'Hazırlanıyor'}</b>
          <small>Sakatlık/ceza: {freshnessLabel}<br/>Kaynak {sourceUpdated} • model {modelUpdated}</small>
          <strong>{sourceFresh?'Veri taze':'Tazelik kontrolü'} <em>uygunluk</em></strong>
        </div>
      </aside>
    </section>



    {mySquad?<section className="card home-decision-center" aria-labelledby="home-decision-title">
      <div className="home-decision-head">
        <div className="home-decision-heading">
          <span className="eyebrow">MH{run?.gameweek||'—'} • KİŞİSEL KARAR MERKEZİ</span>
          <h2 id="home-decision-title">Kadronun özeti</h2>
        </div>
        <Link href="/squad" className="home-decision-link">Kadroyu aç <span aria-hidden="true">→</span></Link>
      </div>
      {mySquad.hasSquad?<div className="home-decision-grid">
        <div className="home-decision-item home-decision-points">
          <span className="home-decision-label">İlk 11 + kaptan</span>
          <div className="home-decision-value"><strong>{Number(mySquad.xiXfp||0).toFixed(1)}</strong><span>xFP</span></div>
          <p>Kaydedilmiş kadronun toplam beklentisi</p>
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

    <section className="home-feature-section">
      <div className="home-section-head">
        <div><span className="eyebrow">MH{run?.gameweek||'—'} HIZLI BAKIŞ</span><h2>Bu hafta ne yapmalı?</h2></div>
        <p>Önerilen kadroyu, kaptan adaylarını ve oyuncu uygunluğunu tek yerden karşılaştır.</p>
      </div>
      <div className="home-feature-grid">
        <Link href="/squads" className="card home-feature-card">
          <span className="home-feature-no">01</span>
          <div><b>MH{run?.gameweek||'—'} kadro önerisi</b><p>Modelin dengeli Önerilen Kadro’su ve tavanı yüksek Agresif 11; ilk 11, yedek sırası ve kaptanıyla.</p></div>
          <strong>Kadro önerileri <i>→</i></strong>
        </Link>
        <Link href="/players" className="card home-feature-card">
          <span className="home-feature-no">02</span>
          <div><b>MH{run?.gameweek||'—'} kaptan adayları</b><p>xFP, ilk 11 ihtimali ve beklenen dakikaya göre haftanın en güçlü kaptan seçeneklerini sırala.</p></div>
          <strong>Oyuncu analizi <i>→</i></strong>
        </Link>
        <Link href="/availability" className="card home-feature-card">
          <span className="home-feature-no">03</span>
          <div><b>Sakatlık ve ceza listesi</b><p>Sakat, cezalı ve dönüş yapan oyuncuları transfer yapmadan önce kontrol et.</p></div>
          <strong>Uygunluk durumu <i>→</i></strong>
        </Link>
      </div>
    </section>

    <section className="card home-model-guide">
      <div className="home-guide-copy">
        <span className="eyebrow">MODELİ NASIL OKUYACAKSIN?</span>
        <h2>Tek sayıya değil,<br/><span>dağılıma bak.</span></h2>
        <p><strong>xFP</strong> ortalama beklentiyi gösterir. <strong>P90</strong> ve <strong>İlk 25</strong> yüksek tavanı ve haftanın üst puan dilimine girme profilini anlatan gelişmiş üyelik katmanlarıdır.</p>
        <Link href="/sss" className="home-guide-link">Metodolojiyi aç <span>→</span></Link>
      </div>
      <div className="home-guide-metrics">
        <div><b>xFP</b><span>Beklenen fantezi puanı</span><small>Ortalama senaryo</small></div>
        <div><b>xDakika</b><span>Beklenen oynama süresi</span><small>Rol + ilk 11 ihtimali</small></div>
        <div><b>P90</b><span>Üst %10 puan eşiği</span><small>Tavan senaryosu</small></div>
        <div><b>İlk 25</b><span>Üst dilime girme profili</span><small>Patlama ihtimali</small></div>
      </div>
    </section>

    <section className="home-feature-section">
      <div className="home-section-head">
        <div><span className="eyebrow">ANALİZ MERKEZİ</span><h2>Karar akışın tek yerde.</h2></div>
        <p>Oyuncudan maça, maçtan kadroya aynı veri zincirini takip et.</p>
      </div>
      <div className="home-feature-grid">
        <Link href="/players" className="card home-feature-card">
          <span className="home-feature-no">01</span>
          <div><b>Oyuncu Analizleri</b><p>Tam ad, takım, rakip, rol, dakika, xFP, P90 ve gerçek haftalık performansı birlikte gör.</p></div>
          <strong>Oyuncu havuzu <i>→</i></strong>
        </Link>
        <Link href="/teams" className="card home-feature-card">
          <span className="home-feature-no">02</span>
          <div><b>Takım Profilleri</b><p>Takım formu, xG/xGA, hücum kanalları, fikstür ve eşleşme etkisini aynı profilde incele.</p></div>
          <strong>Takım analizleri <i>→</i></strong>
        </Link>
        <Link href="/squad" className="card home-feature-card">
          <span className="home-feature-no">03</span>
          <div><b>Benim Kadrom</b><p>15 oyuncunu kur, sahayı otomatik diz, kaptanı seç ve model kadronla farkları anında gör.</p></div>
          <strong>Kadromu aç <i>→</i></strong>
        </Link>
      </div>
    </section>
  </div>
}
