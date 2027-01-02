import NextFixture from '@/components/NextFixture'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAuthState, getPlayerDetail, getPlayerDetailPro, getPlayerForecastJournal } from '@/lib/data'
import AccessGate from '@/components/AccessGate'
import WeeklyPointsChart from '@/components/WeeklyPointsChart'
import PredictionHistoryChartEnhancer from '@/components/PredictionHistoryChartEnhancer'
import { teamCssVars } from '@/lib/teamThemes'
import { availabilityDetailLine, availabilityIsIssue } from '@/lib/availability'
import {playerLabel,predictionConfidenceLabel} from '@/lib/playerPresentation'
import {playerRoleLabel} from '@/lib/playerRole'
import {playerEvidenceSummary,xfpComponents} from '@/lib/playerEvidence.mjs'

export const revalidate=300
export const dynamic='force-dynamic'
export const dynamicParams=true
export async function generateStaticParams(){ return [] }
export async function generateMetadata({params}){
  const {id}=await params
  const data=await getPlayerDetail(id)
  if(!data)notFound()
  return {alternates:{canonical:'/players/'+Number(id)},title:data.player.full_name+' • Oyuncu Analizi',description:data.player.full_name+' için takım, mevki, fiyat, haftalık puanlar ve sıradaki maç.'}
}

const pct=v=>`${(Number(v||0)*100).toFixed(0)}%`
const num=(v,d=2)=>Number(v||0).toFixed(d)
const venue=v=>v==='HOME'?'Ev':v==='AWAY'?'Dep':'—'
const journalTime=v=>{
  const time=Date.parse(v||'')
  return Number.isFinite(time)?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(time)):'—'
}
const journalDelta=(v,unit='')=>{
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return '—'
  const x=Number(v),digits=unit===' yüzde puan'?1:unit===' dk'?0:2
  const n=unit===' yüzde puan'?x*100:x
  return (n>0?'+':'')+n.toFixed(digits).replace('.',',')+unit
}
const posLabel=p=>({GK:'KL',DEF:'DEF',MID:'OS',FWD:'FOR'}[p]||p||'—')
const xaSourceLabel=value=>{
  const source=String(value||'')
  if(!source)return '—'
  if(source==='position_prior')return 'Mevki öncülü'
  if(source==='preseason_player_prior')return 'Sezon öncesi oyuncu öncülü'
  if(source.startsWith('fotmob_'))return 'Gözlenen maç verisi'
  return 'Model verisi'
}
function MetricGrid({items,className=''}){
  return <div className={`player-detail-metric-grid ${className}`}>
    {items.map(item=><div className={item.emphasis?'is-emphasis':''} key={item.label}>
      <span>{item.label}</span>
      <b>{item.value}</b>
      {item.note?<small>{item.note}</small>:null}
    </div>)}
  </div>
}

export default async function PlayerPage({ params }){
  const { id }=await params
  const [auth,data]=await Promise.all([getAuthState(),getPlayerDetail(id)])
  if(!data)notFound()
  const isPro=auth.plan==='pro'
  if(!isPro)return <div className="team-player-page detail-pro-gate-page">
    <Link href="/players" className="back-link">← Oyunculara dön</Link>
    <section className="card profile-card">
      <h1>{data.player.full_name}</h1>
      <p>{data.player.team} • {posLabel(data.player.position)} • {num(data.player.price,1)}m</p>
      <p>Sezon toplamı <b>{data.player.total_points??'—'} puan</b></p>
      <NextFixture teamId={data.player.team_id} fixtures={data.matches}/>
      <h2>Haftalık puanlar</h2>
      {data.weekly.length?<div className="detail-list">{[...data.weekly].sort((a,b)=>a.gameweek-b.gameweek).map(w=><div key={w.gameweek}><span>MH{w.gameweek}</span><b>{w.points??'—'}</b></div>)}</div>:<p>Henüz puan kaydı yok.</p>}
    </section>
    <AccessGate
      tier="pro"
      eyebrow="GELİŞMİŞ • DETAY ANALİZ"
      title="Oyuncu detay analizi Gelişmiş üyelikte."
      description="P25–P90 dağılımı, rol ve dakika sinyalleri, ileri istatistikler ve tahmin geçmişi için Gelişmiş üyeliğe geç."
    />
  </div>

  const [pro,forecastJournal]=await Promise.all([getPlayerDetailPro(id,data.run?.id),getPlayerForecastJournal(id,data.run?.id)])
  const {run,player,availability:a,season:s,modelFeatures:mf,weekly,matches=[]}=data
  const r=pro?.role||null
  const advancedRecent=pro?.advancedRecent||[]
  const observed=(value,d=2)=>value===null||value===undefined?'—':Number(value).toFixed(d)
  const p={...(data.projection||{}),...(pro?.projection||{})}
  const evidence=playerEvidenceSummary({run,player,season:s,availability:a})
  const evidenceCards=[evidence.role,evidence.xa,evidence.stats,evidence.actions,evidence.availability,evidence.model]
  const xfpDetail=xfpComponents(p)
  const replay=[...(data.replay||[]).filter(row=>row.history_mode!=='live_frozen'),...(pro?.history||[]).map(row=>({...row,history_mode:'live_frozen'}))].sort((a,b)=>Number(a.gameweek)-Number(b.gameweek)).slice(-12)
  const closedWeeks=[...(weekly||[])].sort((x,y)=>Number(x.gameweek||0)-Number(y.gameweek||0))
  const playedWeeks=closedWeeks.filter(w=>Number(w.minutes||0)>0)
  const advancedWeek=Number(s?.advanced_through_gameweek||0)
  const seasonWeek=Number(s?.through_gameweek||0)
  const advancedStale=seasonWeek>advancedWeek
  const advancedNote=advancedWeek?`MH1–MH${advancedWeek} kaynaklı${advancedStale?', sonrası eksik':''}`:'Doğrulanmış ileri veri bulunmuyor'

  const played=Number(s?.matches_played ?? playedWeeks.length)
  const actual=Number(s?.actual_points ?? closedWeeks.reduce((sum,w)=>sum+Number(w.points||0),0))
  const average=played?actual/played:0
  const fixtures=(matches||[]).map(match=>({
    ...match,
    opponentId:Number(match.home_team_id)===Number(player.team_id)?Number(match.away_team_id):Number(match.home_team_id),
    opponentName:match.opponent?.name||'—',
    venue:Number(match.home_team_id)===Number(player.team_id)?'HOME':'AWAY'
  }))
  const opponent=p?.opponent_name || fixtures.map(f=>f.opponentName).filter(Boolean).join(' + ') || '—'
  const hasAvailabilityIssue=availabilityIsIssue(a)
  const hasAvailabilityInfo=Boolean(a&&hasAvailabilityIssue)
  const availabilityNote=availabilityDetailLine(a)
  const isGK=player.position==='GK'
  const isDEF=player.position==='DEF'
  const themeStyle=teamCssVars(player.team)
  const detailedRole=playerRoleLabel(player)

  const recentWeeks=playedWeeks.slice(-3)
  const recentAverage=recentWeeks.length?recentWeeks.reduce((sum,w)=>sum+Number(w.points||0),0)/recentWeeks.length:0
  const lastWeek=closedWeeks.at(-1)
  const lastWeekZero=lastWeek?.minutes!==null&&lastWeek?.minutes!==undefined&&Number(lastWeek.minutes)===0
  const bestWeek=closedWeeks.length?Math.max(...closedWeeks.map(w=>Number(w.points||0))):0
  const replayRows=(replay||[])
    .filter(row=>row.actual_points!==null&&row.actual_points!==undefined&&row.p25!==null&&row.p25!==undefined&&row.p90!==null&&row.p90!==undefined)
    .map(row=>{
      const low=Number(row.p25||0),high=Number(row.p90||0),actual=Number(row.actual_points||0)
      const inside=actual>=low&&actual<=high
      const distance=inside?0:actual<low?low-actual:actual-high
      return {...row,low,high,actual,inside,distance,status:inside?'inside':actual<low?'below':'above'}
    })
  const replayHitCount=replayRows.filter(row=>row.inside).length
  const replayHitRate=replayRows.length?replayHitCount/replayRows.length:null

  const decisionMetrics=[
    {label:'xFP',value:num(p?.xfp),note:`MH${run?.gameweek||'—'} beklenen`,emphasis:true},
    ...(p?.top3_weighted_avg!=null?[{label:'Tipik puan',value:String(Math.round(Number(p.top3_weighted_avg))),note:`En yaygın 3 sonuç • ${pct(p.top3_coverage)} kapsam`}]:[]),
    {label:'İlk 11',value:pct(p?.xi_probability),note:'başlama ihtimali'},
    {label:'xDakika',value:num(p?.x_minutes,0),note:'beklenen süre'},
    {label:'F/P',value:num(p?.value_score),note:'fiyat verimliliği'},
    ...(isPro?[
      {label:'6+ puan',value:pct(p?.six_plus_probability),note:'yüksek getiri ihtimali'},
      {label:'P90',value:num(p?.p90,1),note:'üst %10 eşiği'},
    ]:[])
  ]

  const scenarioMetrics=[
    {label:'Temkinli',value:num(p?.p25,1),note:'alt çeyrek'},
    {label:'Beklenti',value:num(p?.xfp,1),note:'50K ortalaması',emphasis:true},
    ...(p?.top3_weighted_avg!=null?[{label:'Tipik puan',value:String(Math.round(Number(p.top3_weighted_avg))),note:`Top3 ort. ${num(p.top3_weighted_avg,2)} • ${pct(p.top3_coverage)} kapsam`}]:[]),
    ...(p?.median_points!=null?[{label:'Medyan (P50)',value:String(Math.round(Number(p.median_points))),note:'50K senaryonun ortanca puanı'}]:[]),
    {label:'İyi senaryo',value:num(p?.p75,1),note:'üst çeyreğe giriş'},
    {label:'Tavan',value:num(p?.p90,1),note:'üst %10'},
  ]

  const seasonMetrics=[
    {label:'Toplam puan',value:num(actual,0),emphasis:true},
    {label:'Puan / maç',value:average.toFixed(2)},
    {label:'Maç',value:played},
    {label:'İlk 11',value:Number(s?.starts||0)},
    {label:'Dakika',value:num(s?.minutes,0),note:lastWeekZero?`Son MH${lastWeek.gameweek}: 0 dk kaydı (DNP bağımsız doğrulanmalı)`:undefined},
    ...(isPro?[{label:'6+ maç',value:Number(s?.six_plus_count||0)}]:[]),
  ]
  if(isGK){
    seasonMetrics.push(
      {label:'Gol yemeden',value:Number(s?.clean_sheets||0)},
      {label:'Kurtarış',value:Number(s?.saves||0)}
    )
  }else{
    seasonMetrics.push(
      {label:'Gol',value:Number(s?.goals||0)},
      {label:'Asist',value:Number(s?.assists||0)}
    )
    if(isPro)seasonMetrics.push(
      {label:'xG toplam',value:num(s?.xg_total),note:advancedNote},
      {label:'xA / 90',value:s?.xa_per90===null||s?.xa_per90===undefined?num(s?.xa_model_per90):num(s?.xa_per90),note:s?.xa_per90===null||s?.xa_per90===undefined?'model/öncül':'gözlenen'},
      {label:'Şut',value:s?.shots===null||s?.shots===undefined?'—':Number(s.shots),note:advancedNote},
      {label:'İsabetli şut',value:s?.shots_on_target===null||s?.shots_on_target===undefined?'—':Number(s.shots_on_target)},
      {label:'Şut payı',value:s?.shot_share===null||s?.shot_share===undefined?'—':pct(s.shot_share),note:'takım şutları içindeki pay'},
      {label:'Yaratılan şans',value:s?.key_passes===null||s?.key_passes===undefined?'—':Number(s.key_passes),note:advancedNote},
      {label:'Şans yaratma payı',value:s?.chance_creation_share===null||s?.chance_creation_share===undefined?'—':pct(s.chance_creation_share),note:'takım yaratılan şans payı'},
      {label:'Orta',value:s?.crosses===null||s?.crosses===undefined?'—':`${Number(s.successful_crosses||0)}/${Number(s.crosses)}`,note:'başarılı / toplam'},
      {label:'Çalım',value:s?.takeons===null||s?.takeons===undefined?'—':`${Number(s.successful_takeons||0)}/${Number(s.takeons)}`,note:'başarılı / toplam'},
      {label:'Takım hücum katkısı',value:s?.attack_contribution_share===null||s?.attack_contribution_share===undefined?'—':pct(s.attack_contribution_share),note:'xG + etkili xA payı'},
      {label:'İleri veri kapsamı',value:advancedWeek?`MH1–MH${advancedWeek}`:'—',note:advancedStale?`Sezon MH${seasonWeek}; ileri aksiyonlar kaynak bekliyor`:'kaynaklı maç aksiyonları'}
    )
    if(isDEF)seasonMetrics.push({label:'Gol yemeden',value:Number(s?.clean_sheets||0)})
  }
  seasonMetrics.push(
    {label:'Sarı kart',value:Number(s?.yellow_cards||0)},
    {label:'Kırmızı kart',value:Number(s?.red_cards||0)}
  )

  const roleMetrics=[
    {label:'Son 2 maç İlk 11',value:r?.last2_xi_probability==null?'Veri yok':pct(r.last2_xi_probability)},
    {label:'Önceki 2 maç İlk 11',value:r?.previous2_xi_probability==null?'Veri yok':pct(r.previous2_xi_probability)},
    {label:'Son 2 dakika',value:r?.last2_minutes==null?'Veri yok':num(r.last2_minutes,1)},
    {label:'Önceki 2 dakika',value:r?.previous2_minutes==null?'Veri yok':num(r.previous2_minutes,1)},
  ]

  return <div className="team-player-page player-detail-v2" style={themeStyle}>
    <Link href="/players" className="back-link">← Oyuncu Analizi'ne dön</Link>

    <section className="card player-hero-card team-profile-hero player-detail-hero">
      <div className="player-hero-main">
        <span className={`pos ${player.position} team-pos-badge`}>{posLabel(player.position)}</span>
        <div className="player-detail-identity">
          <span className="eyebrow">OYUNCU ANALİZİ</span>
          <h1>{playerLabel(player)}</h1>
          <p>
            <Link className="team-inline-link" href={'/teams/'+player.team_id}>{player.team}</Link>
            <span>•</span><b>{Number(player.price||0).toFixed(1)}m</b>{detailedRole?<><span>•</span><b>{detailedRole}</b></>:null}
          </p>
          <div className="player-identity-pills">
            <span>{actual} toplam puan</span>
            <span>{average.toFixed(2)} puan/maç</span>
            {lastWeek?<span>Son MH: {Number(lastWeek.points||0)} puan</span>:null}
          </div>
        </div>
      </div>
      <div className="player-hero-score">
        <span>MH{run?.gameweek||'—'} xFP</span>
        <strong>{num(p?.xfp)}</strong>
        <small>{pct(p?.xi_probability)} ilk 11 • {num(p?.x_minutes,0)} dk</small>
      </div>
    </section>

    {hasAvailabilityInfo?<div className="availability-line player-detail-alert">
      <div className="player-availability-copy">
        <span>UYGUNLUK UYARISI</span>
        <b>{availabilityNote||'Oynama durumu takip ediliyor'}</b>
      </div>
    </div>:null}

    <section className="card profile-card player-decision-card">
      <div className="player-detail-section-head">
        <div>
          <span className="eyebrow">KARAR ÖZETİ</span>
          <h2>Haftalık tahmin</h2>
        </div>
        <div className="player-fixture-list">
          {fixtures.length?fixtures.map(f=><div className="player-fixture-chip" key={f.match_id}>
            <span>{venue(f.venue)}</span>
            {f.opponentId?<Link href={'/teams/'+f.opponentId}>{f.opponentName}</Link>:<b>{f.opponentName}</b>}
          </div>):<div className="player-fixture-chip"><span>{venue(p?.venue)}</span><b>{opponent}</b></div>}
        </div>
      </div>
      <MetricGrid items={decisionMetrics} className="decision-metrics"/>
    </section>

    <section className="card profile-card weekly-history-card player-weekly-card">
      <div className="panel-head">
        <div><span className="eyebrow">HAFTA HAFTA</span><h2>Maç puanları</h2></div>
        <Link className="pill" href="/points">Tüm oyuncular →</Link>
      </div>
      <div className="player-form-strip">
        <div><span>Son puan</span><b>{lastWeek?Number(lastWeek.points||0):'—'}</b></div>
        <div><span>Son 3 ort.</span><b>{recentWeeks.length?recentAverage.toFixed(2):'—'}</b></div>
        <div><span>En yüksek</span><b>{closedWeeks.length?bestWeek:'—'}</b></div>
        {isPro?<div><span>6+ maç</span><b>{Number(s?.six_plus_count||0)}</b></div>:<div><span>Oynadığı maç</span><b>{played}</b></div>}
      </div>
      {closedWeeks.length?
        <WeeklyPointsChart rows={closedWeeks.map(h=>({gameweek:Number(h.gameweek||0),points:Number(h.points||0),minutes:h.minutes===null||h.minutes===undefined?null:Number(h.minutes)}))}/>
        :<p className="muted">Henüz kapanmış hafta verisi yok.</p>}
    </section>
    <section className="card profile-card player-xfp-breakdown" aria-labelledby="xfp-breakdown-title">
      <div className="player-detail-section-head">
        <div><span className="eyebrow">xFP'NİN İÇİNDE NE VAR?</span><h2 id="xfp-breakdown-title">Puan beklentisinin bileşenleri</h2></div>
      </div>
      {xfpDetail.available?<div className="player-xfp-equation" aria-label="Temel beklenti artı beklenen bonus eşittir xFP">
        <div><span>Temel puan beklentisi</span><strong>{num(xfpDetail.core)}</strong><small>Oynama, gol, asist, gol yememe ve diğer puan olaylarının ortalaması</small></div>
        <span className="player-xfp-equation-symbol" aria-hidden="true">+</span>
        <div><span>Beklenen bonus</span><strong>{num(xfpDetail.bonus)}</strong><small>Simüle edilen bonus puan katkısı</small></div>
        <span className="player-xfp-equation-symbol" aria-hidden="true">=</span>
        <div className="player-xfp-equation-total"><span>Toplam xFP</span><strong>{num(xfpDetail.total)}</strong><small>{xfpDetail.reconciliation}</small></div>
      </div>:<p className="projection-explainer">Bu oyuncunun xFP alt bileşenleri henüz yayımlanmamış. Eksik tutarı sıfır olarak yorumlama.</p>}
      <div className="player-xfp-signals">{xfpDetail.available?xfpDetail.inputSignals.map(signal=>
        <span key={signal.label}><b>{signal.value}</b> {signal.label}</span>):null}</div>
      <p className="projection-explainer">Bu bir <strong>mevcut modelin puan dökümüdür</strong>; son güncellemeden hangi kaynağın kaç xFP değiştirdiğini gösteren nedensel bir fark analizi değildir. Gol ve asist tahminleri temel bileşenin içindedir.</p>
    </section>

    <details className="card profile-card player-journal" aria-labelledby="player-journal-title">
      <summary className="player-journal-toggle">
        <span><small className="eyebrow">MH{run?.gameweek||'—'} • MODEL TAKİBİ</small><b id="player-journal-title">Tahmin nasıl değişti?</b></span>
        <span className="player-journal-action">Geçmişi göster <span aria-hidden="true">⌄</span></span>
      </summary>
      <div className="player-journal-body">
        <p className="projection-explainer">Aynı maç haftasının tamamlanmış 50K koşularını karşılaştırıyoruz. Önceki koşuların hepsi geçmişte canlıya çıkmış olmayabilir; bunlar <strong>model değişim kayıtlarıdır</strong>, kaynak değişiminin kesin nedeni değildir.</p>
        {forecastJournal?.entries?.length?<div className="player-journal-list">
          {forecastJournal.entries.map(entry=><div className="player-journal-row" key={entry.id}>
            <div className="player-journal-row-title">
              <span>{journalTime(entry.at)}</span>
              {entry.isCurrent?<b className="player-journal-live">Güncel 50K</b>:<b>Önceki 50K</b>}
            </div>
            <div className="player-journal-metrics">
              <div><small>xFP</small><b>{num(entry.old.xfp)} <span aria-hidden="true">→</span> {num(entry.current.xfp)}</b><em className={Number(entry.changes.xfp)>=0?'is-up':'is-down'}>{journalDelta(entry.changes.xfp)}</em></div>
              <div><small>İlk 11</small><b>{pct(entry.old.xi)} <span aria-hidden="true">→</span> {pct(entry.current.xi)}</b><em className={Number(entry.changes.xi)>=0?'is-up':'is-down'}>{journalDelta(entry.changes.xi,' yüzde puan')}</em></div>
              <div><small>Beklenen dakika</small><b>{num(entry.old.minutes,0)} <span aria-hidden="true">→</span> {num(entry.current.minutes,0)}</b><em className={Number(entry.changes.minutes)>=0?'is-up':'is-down'}>{journalDelta(entry.changes.minutes,' dk')}</em></div>
            </div>
            <small className="player-journal-context">{entry.sourceTimestampShift===true?'Genel kaynak kontrol zamanı farklı.':entry.sourceTimestampShift===false?'Genel kaynak zaman damgası aynı.':'Kaynak zamanı karşılaştırılamıyor.'} {entry.modelLabelShift?'Model sürümü etiketi de farklı.':''} {entry.reason}</small>
          </div>)}
        </div>:<p className="player-journal-empty">{forecastJournal?.note||'Karşılaştırılabilir tamamlanmış geçmiş koşu bulunamadı.'}</p>}
        {forecastJournal?.entries?.length?<p className="projection-explainer">{forecastJournal.note} Farklar, sadece bu oyuncunun tahmini için ölçülür. Kaynak günü değişmiş olsa bile bunun xFP farkını tek başına yarattığı kanıtlanmış değildir.</p>:null}
      </div>
    </details>

    <details className="flr-fold"><summary>Veri kaynakları ve güncellik</summary><section className="card profile-card player-evidence-card" aria-labelledby="player-source-title">
      <div className="player-detail-section-head">
        <div><span className="eyebrow">KAYNAK & GÜNCELLİK</span><h2 id="player-source-title">Bu tahmin hangi verilere dayanıyor?</h2></div>
      </div>
      <p className="projection-explainer">Rol, xA, maç aksiyonları ve sakatlık kontrolü <strong>farklı zamanlarda güncellenebilir</strong>. Tek bir model tarihi bütün verilerin yeni olduğu anlamına gelmez.</p>
      <div className="player-evidence-grid">{evidenceCards.map(item=>
        <div key={item.title} className={'player-evidence-item'+(item.missing>0||item.prior?' is-older':'')}>
          <span>{item.title}</span><b>{item.value}</b><small>{item.detail}</small>
        </div>
      )}</div>
      <p className="projection-explainer player-evidence-disclaimer">Kaynak güven katsayısı, maç sonucunu doğru tahmin etme yüzdesi değildir. “Öncül”, oyuncuya özel güncel maç gözlemi yerine kullanılan başlangıç varsayımını ifade eder.</p>
    </section></details>

    {isPro?<div className="profile-grid player-profile-main-grid">
      <section className="card profile-card player-scenario-card">
        <div className="player-detail-section-head">
          <div><span className="eyebrow">PUAN ARALIĞI</span><h2>Olası sonuç dağılımı</h2></div>
        </div>
        <p className="projection-explainer">xFP bütün simülasyonların ortalamasıdır. Tipik puan, en sık üç senaryonun ağırlıklı ortalamasının en yakın tam sayıya yuvarlanmış hâlidir; medyan farklı bir ölçüdür.</p>
        <MetricGrid items={scenarioMetrics} className="scenario-metrics"/>
        {Array.isArray(p?.top3_outcomes)&&p.top3_outcomes.length?
          <p className="projection-explainer">En sık senaryolar: {p.top3_outcomes.map((item,i)=>
            <span key={i}>{i?' · ':''}{item.points} puan ({pct(item.probability)})</span>
          )}. Toplam kapsam: {pct(p.top3_coverage)}.</p>:null}
        {!isGK?<div className="player-attacking-expectation">
          <div><span>Beklenen gol</span><b>{num(p?.expected_goals)}</b></div>
          <div><span>Beklenen asist</span><b>{num(p?.expected_assists)}</b></div>
        </div>:null}
      </section>

      <section className="card profile-card player-role-card">
        <div className="player-detail-section-head">
          <div><span className="eyebrow">ROL & DAKİKA</span><h2>{r?.signal||'Rol sinyali yok'}</h2></div>
        </div>
        <MetricGrid items={roleMetrics} className="role-metrics"/>
        <p className="player-role-caption">Son maçlardaki kullanım ile önceki dönemi yan yana gösterir; rotasyon değişimini daha kolay görürsün.</p>
      </section>
    </div>:<AccessGate
      compact
      tier="pro"
      eyebrow="GELİŞMİŞ • OYUNCU DERİNLİĞİ"
      title="Puan dağılımı, xG/xA ve rol değişimini aç."
      description="P25/P75/P90, 6+ ihtimali, beklenen gol/asist ve son maç rol-dakika karşılaştırmaları Gelişmiş üyelikte görünür."
    />}

    {!isGK&&advancedRecent.length?<details className="flr-fold"><summary>Son maçların ayrıntılı istatistikleri</summary><section className="card profile-card player-verified-source-card">
      <div className="panel-head">
        <div><span className="eyebrow">KAYNAKLI İLERİ VERİ</span><h2>Son doğrulanan maç aksiyonları</h2></div>
        <span className="pill">MH{Math.min(...advancedRecent.map(row=>Number(row.gameweek)))}–MH{Math.max(...advancedRecent.map(row=>Number(row.gameweek)))} • {advancedRecent.length} maç</span>
      </div>
      <div className="profile-grid player-profile-main-grid">
        {advancedRecent.map(row=><div className="card" key={row.gameweek}>
          <span className="eyebrow">MH{row.gameweek} • {observed(row.minutes,0)} dk</span>
          <MetricGrid items={[
            {label:'xG',value:observed(row.xg)},
            {label:'xA',value:observed(row.xa)},
            {label:'Şut',value:observed(row.shots,0)},
            {label:'İsabetli şut',value:observed(row.shots_on_target,0)},
            {label:'Yaratılan şans',value:observed(row.key_passes,0)}
          ]}/>
        </div>)}
      </div>
      <p className="muted">Yalnızca kaynağın açıkça bildirdiği değerler gösterilir. “—” veri yok demektir, sıfır değil. 0 dakika kayıtları kaynakla doğrulanmadan aksiyonlara sıfır olarak eklenmez.</p>
    </section></details>:null}

    <section className="card profile-card season-card player-season-card">
      <div className="panel-head">
        <div>
          <span className="eyebrow">SEZON PERFORMANSI</span>
          <h2>MH1–MH{s?.through_gameweek||'—'}</h2>
        </div>
        <span className="pill team-pill">{posLabel(player.position)} için anlamlı istatistikler</span>
      </div>
      <MetricGrid items={seasonMetrics} className={`season-position-metrics position-${player.position.toLowerCase()}`}/>
    </section>


    {replayRows.length?<details className="flr-fold"><summary>Geçmiş tahminler ve gerçekleşen puanlar</summary><section className="card profile-card player-prediction-history">
      <div className="panel-head">
        <div><span className="eyebrow">TAHMİN ARALIĞI vs GERÇEKLEŞEN</span><h2>Model hangi puan aralığını bekledi, oyuncu ne aldı?</h2></div>
        <span className="pill">Aralık içinde {replayHitCount}/{replayRows.length}{replayHitRate!==null?` • ${Math.round(replayHitRate*100)}%`:''}</span>
      </div>
      <div className="prediction-history-list compact-range-history">{replayRows.map(row=>{
        const scale=Math.max(1,row.high,row.actual)
        const left=Math.max(0,Math.min(100,row.low/scale*100))
        const right=Math.max(left,Math.min(100,row.high/scale*100))
        const actual=Math.max(0,Math.min(100,row.actual/scale*100))
        return <div className="prediction-history-row compact-range-row" key={row.gameweek}>
          <span className="prediction-week">MH{row.gameweek}</span>
          <div className="prediction-range-visual">
            <div className="range-track">
              <i className="range-band" style={{left:left+'%',width:Math.max(2,right-left)+'%'}}/>
              <i className="range-actual" style={{left:actual+'%'}}/>
              <span className="range-bound range-p25" style={{left:left+'%'}}>P25 {num(row.low,1)}</span>
              <span className="range-bound range-p90" style={{left:right+'%'}}>P90 {num(row.high,1)}</span>
              <b className={'range-actual-label '+(actual<12?'edge-left':actual>88?'edge-right':'')} style={{left:actual+'%'}}>Gerçek {num(row.actual,0)}</b>
            </div>
            <small>Merkez xFP {num(row.predicted_xfp,1)}{row.history_mode==='live_frozen'?' • maç öncesi':' • geriye dönük test'}</small>
          </div>
          <b className={'range-result '+row.status}>{row.inside?'Aralık içinde':row.status==='below'?`P25 altı • -${row.distance.toFixed(1)}`:`P90 üstü • +${row.distance.toFixed(1)}`}</b>
        </div>
      })}</div>
      <p className="muted prediction-history-note">Burada başarıyı tek bir xFP noktasına göre değil, modelin ürettiği P25–P90 dağılım aralığına göre okuyoruz. MH7 ve sonrası gerçek haftalar kapanınca maç öncesi dondurulan tahminler otomatik olarak bu geçmişe eklenir.</p>
    </section></details>:null}

    {isPro?<details className="card profile-card player-advanced-details">
      <summary>
        <span>
          <small>İLERİ MODEL DETAYLARI</small>
          <b>Teknik detayları göster</b>
        </span>
        <i>+</i>
      </summary>
      <div className="player-advanced-body">
        <div className="detail-list">
          <div><span>Oynama olasılığı</span><b>{pct(p?.appearance_probability)}</b></div>
          <div><span>60+ dakika</span><b>{pct(p?.over60_probability)}</b></div>
          <div><span>Temel xFP</span><b>{num(p?.core_xfp)}</b></div>
          <div><span>Beklenen bonus</span><b>{num(p?.x_bonus)}</b></div>
          <div><span>İlk 25 sıra</span><b>{p?.top25_rank?`#${p.top25_rank}`:'—'}</b></div>
          <div><span>İlk 25 puanı</span><b>{p?.top25_score===null||p?.top25_score===undefined?'—':num(p.top25_score,3)}</b></div>
          <div><span>Veri güveni</span><b>{predictionConfidenceLabel(run,p)}</b></div>
          {!isGK?<div><span>Takım gol payı</span><b>{pct(r?.team_goal_share)}</b></div>:null}
          {!isGK?<div><span>Model xA / 90</span><b>{mf?.effective_xa_per90===null||mf?.effective_xa_per90===undefined?'—':num(mf.effective_xa_per90,3)}</b></div>:null}
          {!isGK?<div><span>xA veri türü</span><b>{xaSourceLabel(s?.xa_source)}</b></div>:null}
          {detailedRole?<div><span>Detay rol</span><b>{detailedRole}</b></div>:null}
        </div>
        <div className="player-model-note"><span>Rol özeti</span><p>{r?.signal||'Belirgin rol değişimi yok.'}</p></div>
      </div>
    </details>:null}
    <PredictionHistoryChartEnhancer/>
  </div>
}
