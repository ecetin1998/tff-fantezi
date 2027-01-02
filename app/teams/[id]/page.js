import NextFixture from '@/components/NextFixture'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAuthState, getTeamDetail, getTeamDetailAdvancedPro, getTeamFixturesOverview } from '@/lib/data'
import AccessGate from '@/components/AccessGate'
import { teamCssVars } from '@/lib/teamThemes'
import TeamRoster from '@/components/TeamRoster'
import {playerLabel} from '@/lib/playerPresentation'

export const revalidate=300
export const dynamic='force-dynamic'
export async function generateStaticParams(){
  const {teams}=await getTeamFixturesOverview()
  const ids=[...new Set((teams||[]).map(t=>Number(t.id)).filter(Boolean))]
  return ids.map(id=>({id:String(id)}))
}
export async function generateMetadata({params}){
  const {id}=await params
  const data=await getTeamDetail(id)
  if(!data)notFound()
  return {alternates:{canonical:'/teams/'+Number(id)},title:data.team.name+' • Takım Analizi',description:data.team.name+' için sezon özeti, kadro ve sıradaki maç.'}
}

const pct=v=>v===null||v===undefined?'—':(Number(v)*100).toFixed(0)+'%'
const num=(v,d=2)=>v===null||v===undefined?'—':Number(v).toFixed(d)
const posLabel=p=>({GK:'KL',DEF:'DEF',MID:'OS',FWD:'FOR'}[p]||p||'—')

export default async function TeamPage({params}){
  const {id}=await params
  const [auth,data]=await Promise.all([getAuthState(),getTeamDetail(id)])
  if(!data)notFound()
  const isPro=auth.plan==='pro'
  if(!isPro)return <div className="team-player-page detail-pro-gate-page">
    <Link href="/teams" className="back-link">← Takımlara dön</Link>
    <section className="card profile-card">
      <h1>{data.team.name}</h1>
      <p>{data.season?.matches_played??'—'} maç • {data.season?.goals_for??'—'} gol attı • {data.season?.goals_against??'—'} gol yedi</p>
      <NextFixture teamId={data.team.id} fixtures={data.currentMatches}/>
      <h2>Oyuncular</h2>
      <ul>{data.players.filter(p=>p.active).sort((a,b)=>playerLabel(a).localeCompare(playerLabel(b),'tr')).map(p=><li key={p.id}><Link href={'/players/'+p.id}>{playerLabel(p)}</Link></li>)}</ul>
    </section>
    <AccessGate
      tier="pro"
      eyebrow="GELİŞMİŞ • DETAY ANALİZ"
      title="Takım detay analizi Gelişmiş üyelikte."
      description="Takımın xG/xGA profili, fantezi karar özeti, maç geçmişi ve gelişmiş hücum-savunma analizi için Gelişmiş üyeliğe geç."
    />
  </div>

  const recent=await getTeamDetailAdvancedPro(id)
  const recentMatches=Number(recent?.source_matches||0)
  const {team,run,season:s,tactical,history,currentMatches=[],currentMatch,opponent,players,fantasyByGameweek}=data
  const isHome=currentMatch?Number(currentMatch.home_team_id)===Number(team.id):false
  const teamXg=currentMatch?(isHome?currentMatch.home_xg:currentMatch.away_xg):null
  const oppXg=currentMatch?(isHome?currentMatch.away_xg:currentMatch.home_xg):null
  const win=currentMatch?(isHome?currentMatch.home_win_probability:currentMatch.away_win_probability):null
  const cs=currentMatch?(isHome?currentMatch.home_cs_probability:currentMatch.away_cs_probability):null

  const played=(history||[]).filter(m=>m.home_goals!==null&&m.home_goals!==undefined&&m.away_goals!==null&&m.away_goals!==undefined)
  const fantasyWeeks=Object.entries(fantasyByGameweek||{}).sort((a,b)=>Number(a[0])-Number(b[0]))
  const matchesPlayed=Number(s?.matches_played||0)
  const safeMatches=Math.max(1,matchesPlayed)
  const goalsPerMatch=Number(s?.goals_for||0)/safeMatches
  const concededPerMatch=Number(s?.goals_against||0)/safeMatches
  // MH11 results must not divide MH7 sourced actions, or subtract
  // MH11 goals from MH7 xG. Carry both periods independently.
  const advancedMatches=Number(s?.advanced_matches||0)
  const advancedWeek=advancedMatches>0?Number(s?.through_gameweek||0)-(matchesPlayed-advancedMatches):0
  const hasAlignedGoals=advancedMatches>0&&advancedMatches===matchesPlayed
  const shotsPerMatch=advancedMatches>0?Number(s?.shots||0)/advancedMatches:null
  const oppSotPerMatch=advancedMatches>0?Number(s?.opponent_sot||0)/advancedMatches:null
  const finishingDelta=hasAlignedGoals?Number(s?.goals_for||0)-Number(s?.xg_total||0):null
  const defensiveDelta=hasAlignedGoals?Number(s?.xga_total||0)-Number(s?.goals_against||0):null
  const xgDiffPerMatch=advancedMatches>0?Number(s?.xg_diff||0)/advancedMatches:null
  const advancedStale=advancedMatches<matchesPlayed
  const tacticalCoverage=tactical?.coverage||'aggregate_only'
  const hasEventProfile=Number(tactical?.event_shot_sample||0)>0
  const hasAdvancedProfile=Number(tactical?.advanced_profile_matches||0)>0
  const aggregateWeek=Number(tactical?.aggregate_through_gameweek||0)||Number(tactical?.advanced_profile_through_gameweek||0)
  const actions=tactical?.source_action_profile
  const playerActions=tactical?.tactical_action_profile
  const goalTypes=tactical?.goal_type_profile
  const zones=tactical?.shot_zone_profile
  const hasZones=Number(zones?.matches||0)>0
  const zoneShare=(n,d)=>Number(d)>0?pct(Number(n)/Number(d)):'—'
  const zoneRate=(n,d)=>Number(d)>0?num(Number(n)/Number(d),1):'—'
  const hasInferredChannels=tactical?.inferred_attack_left_share!==null&&tactical?.inferred_attack_left_share!==undefined
  const idx=v=>v===null||v===undefined?'—':Number(v).toFixed(2)+'×'
  const eventGroups=[
  [
    "Atak yönü",
    [
      [
        "Sol",
        "attack_left_share"
      ],
      [
        "Merkez",
        "attack_center_share"
      ],
      [
        "Sağ",
        "attack_right_share"
      ],
      [
        "Ceza sahası içi goller",
        "goals_box_share"
      ],
      [
        "Uzaktan goller",
        "goals_outside_box_share"
      ],
      [
        "Duran top golleri",
        "goals_set_piece_share"
      ],
      [
        "Kontra golleri",
        "goals_counter_share"
      ]
    ]
  ],
  [
    "Savunma zaafı",
    [
      [
        "Soldan yenen atak",
        "conceded_left_share"
      ],
      [
        "Merkezden yenen atak",
        "conceded_center_share"
      ],
      [
        "Sağdan yenen atak",
        "conceded_right_share"
      ],
      [
        "Ceza sahası içi yenilen",
        "conceded_box_share"
      ],
      [
        "Uzaktan yenilen",
        "conceded_outside_box_share"
      ],
      [
        "Duran toptan yenilen",
        "conceded_set_piece_share"
      ],
      [
        "Kontradan yenilen",
        "conceded_counter_share"
      ]
    ]
  ]
].map(([title,fields])=>({title,rows:fields.filter(([,key])=>{
    const value=tactical?.[key]
    if(value==null||value===''||!Number.isFinite(Number(value)))return false
    if(key==='goals_set_piece_share'&&Number(tactical.set_piece_goals)>0&&Number(value)===0)return false
    return true
  })}))
  const pctShare=v=>v===null||v===undefined?'—':(Number(v)*100).toFixed(0)+'%'

  const sortedPlayers=[...(players||[])].sort((a,b)=>Number(b.projection?.xfp||0)-Number(a.projection?.xfp||0))
  const topAttackContributors=[...(players||[])]
    .filter(p=>Number(p.attack_profile?.attack_contribution_share||0)>0)
    .sort((a,b)=>Number(b.attack_profile?.attack_contribution_share||0)-Number(a.attack_profile?.attack_contribution_share||0))
    .slice(0,5)
  const topPicks=sortedPlayers.slice(0,3)
  const fantasyTotal=fantasyWeeks.reduce((sum,[,pts])=>sum+Number(pts||0),0)
  const recentFantasyWeeks=fantasyWeeks.slice(-3)
  const recentFantasyAvg=recentFantasyWeeks.length
    ? recentFantasyWeeks.reduce((sum,[,pts])=>sum+Number(pts||0),0)/recentFantasyWeeks.length
    : 0
  const lastFantasyWeek=fantasyWeeks.at(-1)
  const bestFantasyWeek=fantasyWeeks.length
    ? Math.max(...fantasyWeeks.map(([,pts])=>Number(pts||0)))
    : 0

  return <div className="team-detail-page team-detail-v2" style={teamCssVars(team.name)}>
    <Link href="/teams" className="back-link">← Takım Analizi'ne dön</Link>

    <section className="card team-detail-hero team-detail-hero-v2">
      <div className="team-detail-mark">{team.short_name||team.name.slice(0,3).toUpperCase()}</div>
      <div className="team-detail-copy">
        <span className="eyebrow">TAKIM ANALİZİ</span>
        <h1>{team.name}</h1>
        <p>MH1–MH{s?.through_gameweek||'—'} sezon sonuçları • {players.length} aktif oyuncu</p>
        {advancedStale?<p className="muted">İleri xG/şut kaynağı: MH1–MH{advancedWeek} ({advancedMatches} maç). Sonraki haftalar henüz doğrulanmadı.</p>:null}
        <div className="team-hero-pills">
          <span>{matchesPlayed} maç</span>
          <span>{advancedMatches?num(s?.xg_per_match):'—'} xG/maç (MH{advancedWeek})</span>
          <span>{advancedMatches?num(s?.xga_per_match):'—'} xGA/maç (MH{advancedWeek})</span>
          <span>{fantasyTotal} fantezi puanı</span>
        </div>
      </div>
      <div className="team-detail-current">
        <span>MH{run?.gameweek||'—'} {currentMatches.length>1?'rakipleri':'rakibi'}</span>
        {currentMatches.length?currentMatches.map(m=><div key={m.match_id}>
          {m.opponent?<Link href={'/teams/'+m.opponent.id}>{m.opponent.name}</Link>:<b>—</b>}
          <small>{m.venue==='HOME'?'Ev sahibi':'Deplasman'}</small>
        </div>):<b>—</b>}
      </div>
    </section>

    <section className="card profile-card team-week-decision">
      <div className="team-detail-section-head">
        <div>
          <span className="eyebrow">BU HAFTA</span>
          <h2>Fantezi karar özeti</h2>
        </div>
        <div className="team-fixture-list">
          {currentMatches.length?currentMatches.map(m=><div className="team-fixture-badge" key={m.match_id}>
            <span>{m.venue==='HOME'?'Ev sahibi':'Deplasman'}</span>
            {m.opponent?<Link href={'/teams/'+m.opponent.id}>{m.opponent.name}</Link>:<b>Rakip yok</b>}
          </div>):<div className="team-fixture-badge"><span>—</span><b>Rakip yok</b></div>}
        </div>
      </div>

      <div className="team-week-metrics">
        <div><span>Takım xG</span><b>{num(teamXg)}</b><small>gol üretim beklentisi</small></div>
        <div><span>Rakip xG</span><b>{num(oppXg)}</b><small>savunma riski</small></div>
        <div><span>Galibiyet</span><b>{pct(win)}</b><small>maç kazanma ihtimali</small></div>
        <div><span>Gol yememe</span><b>{pct(cs)}</b><small>savunma getirisi</small></div>
      </div>

      <div className="team-top-picks">
        <div className="team-top-picks-head"><span>ÖNE ÇIKANLAR</span><small>xFP'ye göre ilk 3</small></div>
        <div className="team-top-picks-grid">
          {topPicks.map((p,i)=><Link href={'/players/'+p.id} className="team-top-pick" key={p.id}>
            <span className={'pos '+p.position}>{posLabel(p.position)}</span>
            <div>
              <small>#{i+1}</small>
              <b>{playerLabel(p)}</b>
              <em>{Number(p.price||0).toFixed(1)}m</em>
            </div>
            <strong>{num(p.projection?.xfp)}<small>xFP</small></strong>
          </Link>)}
        </div>
      </div>
    </section>

    <section className="team-detail-stat-grid team-core-stat-grid">
      <div className="card"><span>Gol / maç</span><b>{num(goalsPerMatch)}</b><small>{s?.goals_for||0} gol</small></div>
      <div className="card"><span>xG / maç</span><b>{advancedMatches?num(s?.xg_per_match):'—'}</b><small>MH1–MH{advancedWeek} • {num(s?.xg_total)} toplam</small></div>
      <div className="card"><span>Yenen / maç</span><b>{num(concededPerMatch)}</b><small>{s?.goals_against||0} gol</small></div>
      <div className="card"><span>xGA / maç</span><b>{advancedMatches?num(s?.xga_per_match):'—'}</b><small>MH1–MH{advancedWeek} • {num(s?.xga_total)} toplam</small></div>
      <div className="card xg-diff-stat"><span>xG farkı / maç</span><b>{xgDiffPerMatch===null?'—':(xgDiffPerMatch>0?'+':'')+num(xgDiffPerMatch)}</b><small>MH1–MH{advancedWeek} kaynak kapsamı</small></div>
    </section>

    {recentMatches===4?<section className="card profile-card team-recent-advanced-source">
      <div className="panel-head">
        <div><span className="eyebrow">GÜNCEL İLERİ VERİ</span><h2>Son 4 maçın kaynaklı profili</h2></div>
        <small>MH{recent.first_gameweek}–MH{recent.through_gameweek} • {recentMatches} maç</small>
      </div>
      <div className="team-detail-stat-grid team-core-stat-grid">
        <div className="card"><span>xG / maç</span><b>{num(Number(recent.xg)/recentMatches)}</b><small>kaynaklı gol beklentisi</small></div>
        <div className="card"><span>xGA / maç</span><b>{num(Number(recent.xga)/recentMatches)}</b><small>kaynaklı rakip xG</small></div>
        <div className="card"><span>Şut / maç</span><b>{num(Number(recent.shots)/recentMatches,1)}</b><small>son dört maç</small></div>
        <div className="card"><span>İsabetli şut / maç</span><b>{num(Number(recent.shots_on_target)/recentMatches,1)}</b><small>son dört maç</small></div>
        <div className="card"><span>Büyük şans</span><b>{recent.big_chances??'—'}</b><small>kaçan: {recent.big_chances_missed??'—'} • toplam</small></div>
        <div className="card"><span>Rakip ceza sahası dokunuşu</span><b>{recent.touches_in_opposition_box??'—'}</b><small>son dört maç toplamı</small></div>
        <div className="card"><span>Duran top xG / maç</span><b>{recent.set_piece_xg==null?'—':num(Number(recent.set_piece_xg)/recentMatches)}</b><small>doğrudan gözlenen</small></div>
        <div className="card"><span>Topa sahip olma</span><b>{recent.possession_pct==null?'—':num(recent.possession_pct,1)+'%'}</b><small>dört maç ortalaması</small></div>
      </div>
      <p className="muted">Bu bölüm MH{recent.first_gameweek}–MH{recent.through_gameweek} maçlarından bağımsız doğrulanan değerleri gösterir. Alttaki tarihsel detay profili ayrı bir kaynak dönemine ait olabilir.</p>
    </section>:null}

    {hasZones?<section className="card profile-card team-tactical-profile">
      <div className="panel-head">
        <div><span className="eyebrow">ŞUT BÖLGELERİ • HÜCUM / SAVUNMA</span><h2>Ceza sahası tehdidi</h2></div>
        <small>MH{zones.first_gameweek}–MH{zones.through_gameweek} • {zones.matches} maç</small>
      </div>
      <div className="team-detail-stat-grid team-core-stat-grid">
        <div className="card"><span>İçeriden şut / maç</span><b>{zoneRate(zones.inside,zones.matches)}</b><small>{zones.inside} / {zones.shots} şut • {zoneShare(zones.inside,zones.shots)}</small></div>
        <div className="card"><span>Dışarıdan şut / maç</span><b>{zoneRate(zones.outside,zones.matches)}</b><small>{zones.outside} şut • {zoneShare(zones.outside,zones.shots)}</small></div>
        <div className="card"><span>Rakibe verilen içeriden şut / maç</span><b>{zoneRate(zones.opponent_inside,zones.matches)}</b><small>{zones.opponent_inside} / {zones.opponent_shots} şut • {zoneShare(zones.opponent_inside,zones.opponent_shots)}</small></div>
        <div className="card"><span>Rakibe verilen dışarıdan şut / maç</span><b>{zoneRate(zones.opponent_outside,zones.matches)}</b><small>{zones.opponent_outside} şut • {zoneShare(zones.opponent_outside,zones.opponent_shots)}</small></div>
      </div>
      {Number(zones.recent_matches)>0?<div className="team-detail-stat-grid team-core-stat-grid">
        <div className="card"><span>Son {zones.recent_matches} maç • içeriden şut</span><b>{zoneRate(zones.recent_inside,zones.recent_matches)}</b><small>MH{zones.recent_first_gameweek}–MH{zones.through_gameweek} • {zoneShare(zones.recent_inside,zones.recent_shots)} pay</small></div>
        <div className="card"><span>Son {zones.recent_matches} maç • rakibe içeriden şut</span><b>{zoneRate(zones.recent_opponent_inside,zones.recent_matches)}</b><small>{zoneShare(zones.recent_opponent_inside,zones.recent_opponent_shots)} pay</small></div>
      </div>:null}
      <p className="muted">Maç bazında gözlenen şut bölgesi istatistikleri. Şutun başladığı bölge, hücumun başladığı kanalı veya gol bölgesini göstermez. Kaynakların şut sayımı farklılaşabilir; oranlar bu veri setinin kendi toplamından hesaplanır.{Number(zones.shot_total_mismatches)>0?' Karşılaştırılan '+zones.compared_matches+' maçın '+zones.shot_total_mismatches+' tanesinde toplam farklıdır.':''}</p>
    </section>:null}

    {goalTypes?.matches>0?<section className="card profile-card team-tactical-profile">
      <div className="panel-head"><div><span className="eyebrow">GOL TÜRLERİ</span><h2>Goller nasıl geldi?</h2></div><small>MH1–MH{goalTypes.through_gameweek} • {goalTypes.goals} gol</small></div>
      <div className="team-detail-stat-grid team-core-stat-grid">
        {[['Ceza sahası içi (normal vuruş)','inside_non_header'],['Ceza sahası dışı (normal vuruş)','outside_non_header'],['Kafa golü','headers'],['Penaltı','penalties'],['Rakibin kendi kalesine attığı','opponent_own_goals']].map(([label,key])=><div className="card" key={key}><span>{label}</span><b>{goalTypes[key]??'—'}</b><small>{goalTypes[key]==null?'—':zoneShare(goalTypes[key],goalTypes.goals)} • gol payı</small></div>)}
      </div>
      <p className="muted">Her gol bir kategoride sayılır. Ceza sahası içi/dışı normal vuruşlar, kafa ve penaltı gollerini içermez. Kafa gollerinin tam konumu veya hücum başlangıç yönü çıkarılmaz.</p>
      <a className="muted" href={goalTypes.source_url} target="_blank" rel="noreferrer">Kaynak: All90 • FotMob / TFF / ESPN</a>
    </section>:null}

    {isPro?<section className="card profile-card team-tactical-profile">
      <div className="panel-head">
        <div><span className="eyebrow">GÜÇLÜ / ZAYIF YANLAR</span><h2>Atak ve savunma profili</h2></div>
        <small>{hasAdvancedProfile?`xG / şut MH${advancedWeek} • Sezon özeti MH${aggregateWeek||'—'} • Ayrıntılı olay MH${tactical.advanced_profile_through_gameweek} (${tactical.advanced_profile_matches} maç)`:tacticalCoverage==='event_complete'?'Detay olay verisi tam':'Genel hücum/savunma profili'}</small>
      </div>
      <p className="muted">xG, şut ve güç endeksleri MH{advancedWeek} kaynaklıdır. Büyük şans, ceza sahası dokunuşu ve sezon özeti MH{aggregateWeek||'—'} kapsamındadır. PPDA, çalım, orta ve hücum kanalı gibi ayrıntılı aksiyonların kendi kaynak dönemi ayrıdır.</p>
      <div className="team-detail-stat-grid team-core-stat-grid">
        <div className="card"><span>Hücum gücü</span><b>{idx(tactical?.attack_strength_index)}</b><small>lig ortalaması = 1.00</small></div>
        <div className="card"><span>Savunma gücü</span><b>{idx(tactical?.defense_strength_index)}</b><small>yüksek değer daha iyi</small></div>
        <div className="card"><span>Şut hacmi</span><b>{idx(tactical?.shot_volume_index)}</b><small>lig ortalaması = 1.00</small></div>
        <div className="card"><span>Rakip isabetli şut baskısı</span><b>{idx(tactical?.keeper_pressure_index)}</b><small>yüksek değer daha fazla baskı</small></div>
        <div className="card"><span>İsabetli şut / maç</span><b>{num(tactical?.shots_on_target_per_match,1)}</b><small>hücum baskısı</small></div>
        <div className="card"><span>Büyük şans</span><b>{tactical?.big_chances??'—'}</b><small>kaçan: {tactical?.big_chances_missed??'—'}</small></div>
        <div className="card"><span>Rakip ceza sahası dokunuşu</span><b>{tactical?.touches_in_opposition_box??'—'}</b><small>MH1–MH{aggregateWeek||'—'} toplamı</small></div>
        <div className="card"><span>Şut dönüşümü</span><b>{tactical?.shot_conversion_rate===null||tactical?.shot_conversion_rate===undefined?'—':Number(tactical.shot_conversion_rate).toFixed(1)+'%'}</b><small>gol / şut</small></div>
      </div>
      {hasAdvancedProfile?<div className="team-detail-stat-grid team-core-stat-grid">
        <div className="card"><span>Ceza sahası dokunuşu / maç</span><b>{num(tactical?.touches_in_box_per_match,1)}</b><small>rakip ceza sahası baskısı</small></div>
        <div className="card"><span>Şut isabeti</span><b>{pctShare(tactical?.shot_accuracy)}</b><small>ayrıntılı kaynak MH{tactical?.advanced_profile_through_gameweek||'—'}</small></div>
        <div className="card"><span>Duran top xG payı</span><b>{pctShare(tactical?.set_piece_xg_share)}</b><small>{num(tactical?.set_piece_xg_per_match,2)} xG/maç</small></div>
        <div className="card"><span>Rakip duran top xG payı</span><b>{pctShare(tactical?.opponent_set_piece_xg_share)}</b><small>{num(tactical?.opponent_set_piece_xg_per_match,2)} xGA/maç</small></div>
        {actions?.matches>0?<><div className="card"><span>İsabetli orta / maç</span><b>{num(actions.accurate_crosses_per_match,1)}</b><small>başarı {pctShare(actions.cross_success_rate)} • MH{actions.through_gameweek}</small></div>
        <div className="card"><span>Çalım denemesi / maç</span><b>{num(actions.dribbles_attempted_per_match,1)}</b><small>MH{actions.through_gameweek} • {actions.matches} maç</small></div>
        <div className="card"><span>Rakip çalım denemesi / maç</span><b>{num(actions.opponent_dribbles_attempted_per_match,1)}</b><small>MH{actions.through_gameweek} • {actions.matches} maç</small></div></>:<>
        <div className="card"><span>Orta / maç</span><b>{num(tactical?.crosses_per_match,1)}</b><small>başarı {pctShare(tactical?.cross_success_rate)} • MH{tactical?.advanced_profile_through_gameweek||'—'}</small></div>
        <div className="card"><span>Çalım / maç</span><b>{num(tactical?.takeons_per_match,1)}</b><small>başarı {pctShare(tactical?.takeon_success_rate)} • MH{tactical?.advanced_profile_through_gameweek||'—'}</small></div></>}
        {playerActions?.matches>0?<><div className="card"><span>Başarılı çalım / maç</span><b>{zoneRate(playerActions.dribbles?.successful,playerActions.matches)}</b><small>başarı {zoneShare(playerActions.dribbles?.successful,playerActions.dribbles?.attempted)} • oyuncu toplamı • MH{playerActions.through_gameweek}</small></div>
        <div className="card"><span>Kilit pas / maç</span><b>{zoneRate(playerActions.key_passes?.total,playerActions.matches)}</b><small>oyuncu toplamı • MH{playerActions.through_gameweek}</small></div></>:<div className="card"><span>Üretilen şans / maç</span><b>{num(tactical?.chances_created_per_match,1)}</b><small>oyuncu aksiyon toplamı • MH{tactical?.advanced_profile_through_gameweek||'—'}</small></div>}
        <div className="card"><span>PPDA</span><b>{num(actions?.ppda_published??tactical?.ppda_avg,1)}</b><small>MH{actions?.ppda_through_gameweek||tactical?.advanced_profile_through_gameweek||'—'} kaynak • düşük değer daha agresif baskı{playerActions?.pressing?.mh11_match_value!=null?` • MH11 maç: ${num(playerActions.pressing.mh11_match_value,2)}`:actions?.ppda_latest_match!=null?` • MH${actions.ppda_latest_match_gameweek} maç: ${num(actions.ppda_latest_match,1)}`:''}</small></div>
      </div>:null}
      {hasInferredChannels?<div className="profile-grid team-detail-history-grid">
        <div className="card">
          <h3>Hücum yönü <small>türetilmiş</small></h3>
          <div className="detail-list">
            <div><span>Sol kanal</span><b>{pctShare(tactical?.inferred_attack_left_share)}</b></div>
            <div><span>Merkez</span><b>{pctShare(tactical?.inferred_attack_center_share)}</b></div>
            <div><span>Sağ kanal</span><b>{pctShare(tactical?.inferred_attack_right_share)}</b></div>
          </div>
          <small className="muted">Oyuncuların gerçek saha rolü + şut + yaratılan şans + başarılı orta aksiyonlarından türetildi.</small>
        </div>
        <div className="card">
          <h3>Rakibin bize karşı hücum yönü <small>türetilmiş</small></h3>
          <div className="detail-list">
            <div><span>Sol kanal</span><b>{pctShare(tactical?.inferred_conceded_left_share)}</b></div>
            <div><span>Merkez</span><b>{pctShare(tactical?.inferred_conceded_center_share)}</b></div>
            <div><span>Sağ kanal</span><b>{pctShare(tactical?.inferred_conceded_right_share)}</b></div>
            <div><span>Rakip şut / maç</span><b>{num(tactical?.opponent_shots_per_match,1)}</b></div>
            <div><span>Rakip ceza sahası dokunuşu / maç</span><b>{num(tactical?.opponent_touches_in_box_per_match,1)}</b></div>
          </div>
          <small className="muted">Bu bölüm golün gerçek başlangıç koordinatı değil; rakip aksiyonlarının rol-kanal dağılımıdır.</small>
        </div>
      </div>:null}

      <div className="profile-grid team-detail-history-grid">
        <div className="card">
          <h3>Duran top üretimi</h3>
          <div className="detail-list">
            <div><span>Duran top golü</span><b>{tactical?.set_piece_goals??'—'}</b></div>
            <div><span>Duran top xG</span><b>{num(tactical?.set_piece_xg,1)}</b></div>
            <div><span>Duran toptan yenilen</span><b>{tactical?.set_piece_goals_conceded??'—'}</b></div>
            <div><span>Duran top xGA</span><b>{num(tactical?.set_piece_xga,1)}</b></div>
            <div><span>Topa sahip olma</span><b>{tactical?.possession_percentage===null||tactical?.possession_percentage===undefined?'—':Number(tactical.possession_percentage).toFixed(1)+'%'}</b></div>
          </div>
        </div>
        <div className="card">
          <h3>Hücuma en çok katkı</h3>
          <div className="detail-list">
            {topAttackContributors.length?topAttackContributors.map(p=><div key={p.id}>
              <span><Link href={'/players/'+p.id}>{playerLabel(p)}</Link></span>
              <b>{pctShare(p.attack_profile?.attack_contribution_share)}</b>
            </div>):<div><span>Veri</span><b>—</b></div>}
          </div>
        </div>
      </div>
      {hasEventProfile&&eventGroups.some(g=>g.rows.length>0)?<div className="profile-grid team-detail-history-grid">
        {eventGroups.filter(g=>g.rows.length).map(({title,rows})=><div className="card" key={title}>
          <h3>{title}</h3>
          <div className="detail-list">{rows.map(([label,key])=><div key={key}><span>{label}</span><b>{pctShare(tactical[key])}</b></div>)}</div>
        </div>)}
      </div>:null}
    </section>:<AccessGate
      compact
      tier="pro"
      eyebrow="GELİŞMİŞ • TAKIM DERİNLİĞİ"
      title="Gelişmiş hücum-savunma profilini aç."
      description="Hücum kanalları, rakibin saldırı yönü, duran top üretimi, baskı ve gelişmiş takım eşleşmeleri Gelişmiş üyelikte görünür."
    />}

    <section className="card team-roster-section team-roster-v2">
      <div className="panel-head team-roster-head">
        <div>
          <span className="eyebrow">OYUNCULAR</span>
          <h2>Fantezi oyuncu havuzu</h2>
        </div>
        <div className="team-roster-summary">
          <span><small>AKTİF</small><b>{players.length} oyuncu</b></span>
        </div>
      </div>
      <TeamRoster players={sortedPlayers}/>
    </section>

    <div className="profile-grid team-detail-history-grid">
      <section className="card team-history-section">
        <div className="panel-head">
          <div><span className="eyebrow">MAÇ GEÇMİŞİ</span><h2>Sezon sonuçları</h2></div>
          <span className="muted">{played.length} maç</span>
        </div>
        <div className="team-history-list">{played.map(m=>{
          const home=Number(m.home_team_id)===Number(team.id)
          const oppId=home?m.away_team_id:m.home_team_id
          const oppName=home?m.away_team_name:m.home_team_name
          const gf=home?m.home_goals:m.away_goals
          const ga=home?m.away_goals:m.home_goals
          const result=gf>ga?'G':gf===ga?'B':'M'
          return <div className="team-history-row" key={m.match_id}>
            <span>MH{m.gameweek}</span>
            <i className={'result '+result}>{result}</i>
            <b>{home?'Ev':'Dep'} • <Link href={'/teams/'+oppId}>{oppName}</Link></b>
            <strong>{gf} - {ga}</strong>
          </div>
        })}</div>
      </section>

      <section className="card team-fantasy-history team-fantasy-history-v2">
        <div className="panel-head">
          <div><span className="eyebrow">FANTEZİ FORMU</span><h2>Haftalık takım üretimi</h2></div>
        </div>
        <div className="team-fantasy-summary">
          <div><span>Son hafta</span><b>{lastFantasyWeek?Number(lastFantasyWeek[1]||0):'—'}</b></div>
          <div><span>Son 3 ort.</span><b>{recentFantasyWeeks.length?recentFantasyAvg.toFixed(1):'—'}</b></div>
          <div><span>En yüksek</span><b>{fantasyWeeks.length?bestFantasyWeek:'—'}</b></div>
          <div><span>Toplam</span><b>{fantasyTotal}</b></div>
        </div>
        <div className="team-week-points">
          {fantasyWeeks.map(([gw,pts])=><div key={gw}><span>MH{gw}</span><b>{pts}</b></div>)}
        </div>
      </section>
    </div>

    {isPro?<details className="card profile-card team-advanced-details">
      <summary>
        <span><small>İLERİ TAKIM İSTATİSTİKLERİ</small><b>Teknik sezon profilini göster</b></span>
        <i>+</i>
      </summary>
      <div className="team-advanced-body">
        <div className="team-advanced-group">
          <div className="team-profile-group-head"><span>HÜCUM</span><b>{s?.goals_for||0} gol</b></div>
          <div className="detail-list">
            <div><span>Toplam xG</span><b>{num(s?.xg_total)}</b></div>
            <div><span>Şut / maç</span><b>{shotsPerMatch===null?'—':num(shotsPerMatch,1)}</b><small>{advancedMatches} kaynaklı maç</small></div>
            <div><span>Gol − xG</span><b>{finishingDelta===null?'—':(finishingDelta>0?'+':'')+num(finishingDelta)}</b><small>{hasAlignedGoals?'Eş dönem':'Dönemler farklı'}</small></div>
          </div>
        </div>
        <div className="team-advanced-group">
          <div className="team-profile-group-head"><span>SAVUNMA & BASKI</span><b>{s?.goals_against||0} gol yedi</b></div>
          <div className="detail-list">
            <div><span>Toplam xGA</span><b>{num(s?.xga_total)}</b></div>
            <div><span>Rakip isabetli şut / maç</span><b>{oppSotPerMatch===null?'—':num(oppSotPerMatch,1)}</b><small>{advancedMatches} kaynaklı maç</small></div>
            <div><span>xGA − yenen gol</span><b>{defensiveDelta===null?'—':(defensiveDelta>0?'+':'')+num(defensiveDelta)}</b><small>{hasAlignedGoals?'Eş dönem':'Dönemler farklı'}</small></div>
            <div><span>PPDA</span><b>{num(actions?.ppda_published??s?.ppda,1)}</b>{actions?.ppda_through_gameweek?<small>MH{actions.ppda_through_gameweek} sezon özeti</small>:null}</div>
          </div>
        </div>
        {s?.coverage_note?<small className="team-profile-coverage">{s.coverage_note}</small>:null}
      </div>
    </details>:null}
  </div>
}
