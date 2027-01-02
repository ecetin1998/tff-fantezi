import Link from 'next/link'
import { getAuthState, getMatches } from '@/lib/data'
import { teamCssVars } from '@/lib/teamThemes'
import AccessGate from '@/components/AccessGate'

// Week-aware HTML must not be frozen at build time or kept in Worker ISR
// when the active model is promoted; data fetching stays in run-scoped caches.
export const dynamic='force-dynamic'
export const metadata={alternates:{canonical:'/matches'},description:'Haftanın Süper Lig maçları, gol beklentileri ve eşleşme yorumları.',title:'Maç Tahminleri'}

const matchupLabel={good:'Avantajlı',neutral:'Dengeli',tough:'Dezavantajlı'}
const profileClass=total=>total>=3?'high':total<=2?'low':'medium'
const pct=v=>Math.round(Number(v||0)*100)

function additive(name){
  const vowel=String(name).toLocaleLowerCase('tr').match(/[aeıioöuü]/g)?.at(-1)
  return vowel&&'eiöü'.includes(vowel)?'de':'da'
}

function fantasyReading(m,index){
  const sides=['home','away'].map(side=>({
    name:m[side+'_team'],xg:m[side+'_xg'],cs:m[side+'_cs_probability'],
    attack:matchupLabel[m[side+'_attack_level']],top:m[side+'_fantasy']?.top_attack,
  }))
  if(sides.some(s=>s.xg==null||s.cs==null))return {label:'Eksik veri',text:'Maç için xG veya gol yememe tahmini eksik.'}
  const [home,away]=sides
  const attack=Number(home.xg)>=Number(away.xg)?home:away
  const defense=Number(home.cs)>=Number(away.cs)?home:away
  const total=Number(home.xg)+Number(away.xg)
  const gap=Math.abs(home.xg-away.xg)
  const fmt=n=>Number(n).toFixed(2).replace('.',',')
  const lines=[
    `${home.name} için ${fmt(home.xg)}, ${away.name} için ${fmt(away.xg)} gol bekleniyor.`,
    `${defense.name} için gol yememe ihtimali ${pct(defense.cs)}%. İki takımın toplam gol beklentisi ${fmt(total)}.`,
    `İki takımın gol beklentileri arasındaki fark ${fmt(gap)}. ${attack.name} için model ${fmt(attack.xg)} xG hesaplıyor.`,
    `Gol yememe ihtimali ev sahibinde ${pct(home.cs)}%, deplasmanda ${pct(away.cs)}%.`,
  ]
  if(attack.attack)lines.push(`${attack.name} için hücum eşleşmesi ${attack.attack.toLocaleLowerCase('tr')}. Takımın gol beklentisi ${fmt(attack.xg)}.`)
  const players=sides.map(s=>s.top).filter(p=>p?.name&&p.xfp!=null).sort((a,b)=>b.xfp-a.xfp)
  const [a,b]=players
  const comparison=a?` ${a.name} için tahmin ${fmt(a.xfp)} xFP.${b?` ${b.name} ${additive(b.name)} ${fmt(b.xfp)} xFP ile öne çıkıyor.`:''}`:''
  return {label:gap<.25?'Yakın gol beklentisi':total>=3?'Yüksek gol beklentisi':'Maç dengesi',text:lines[index%lines.length]+comparison}
}

export default async function Matches(){
  const [{matches,run},auth]=await Promise.all([getMatches(),getAuthState()])
  const featuredMatch=(matches||[]).reduce((best,m)=>{
    if(!best)return m
    const strength=Math.max(Number(m.home_win_probability||0),Number(m.away_win_probability||0))
    const bestStrength=Math.max(Number(best.home_win_probability||0),Number(best.away_win_probability||0))
    if(strength!==bestStrength)return strength>bestStrength?m:best
    const edge=Math.abs(Number(m.home_xg||0)-Number(m.away_xg||0))
    const bestEdge=Math.abs(Number(best.home_xg||0)-Number(best.away_xg||0))
    return edge>bestEdge?m:best
  },null)
  const isVisitor=auth.tier==='visitor'
  const visibleMatches=isVisitor?(featuredMatch?[featuredMatch]:[]):matches
  const lockedMatchCount=Math.max(0,(matches||[]).length-visibleMatches.length)
  return <>
<div className="section-title">
      <div><span className="eyebrow">MAÇ MODELİ</span><h1>MH{run?.gameweek||'—'} Maç Tahminleri</h1></div>
      <span className="muted">{isVisitor?'Haftanın öne çıkan maçı • ücretsiz üyelikle tüm fikstür':'xG • sonuç olasılığı • gol yememe • fantezi maç profili'}</span>
    </div>

    <div className="grid match-grid modern-match-grid match-analysis-grid">
      {visibleMatches.map((m,index)=>{
        const home=Number(m.home_win_probability||0),draw=Number(m.draw_probability||0),away=Number(m.away_win_probability||0)
        const homeXg=Number(m.home_xg||0),awayXg=Number(m.away_xg||0),totalXg=homeXg+awayXg
        const homeCs=Number(m.home_cs_probability||0),awayCs=Number(m.away_cs_probability||0)
        const attackEdge=homeXg===awayXg?null:(homeXg>awayXg?'home':'away')
        const cleanEdge=homeCs===awayCs?null:(homeCs>awayCs?'home':'away')
        const reading=fantasyReading(m,index)
        const homeFantasy=m.home_fantasy||{}
        const awayFantasy=m.away_fantasy||{}
        const homeTop=homeFantasy.top_player
        const awayTop=awayFantasy.top_player
        return <article className="card match-card modern-match-card match-analysis-card" key={m.match_id}>
          <div className="match-card-top">
            <span className="match-date-label">
              <b>{m.kickoff_at?new Intl.DateTimeFormat('tr-TR',{weekday:'short',day:'2-digit',month:'short',timeZone:'Europe/Istanbul'}).format(new Date(m.kickoff_at)):'—'}</b>
              <em>{m.kickoff_at?new Intl.DateTimeFormat('tr-TR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(new Date(m.kickoff_at)):'—'}</em>
            </span>
            <span className={`match-profile-pill ${profileClass(totalXg)}`}>{reading.label}</span>
          </div>

          <div className="match-teams">
            <div className="match-team-block">
              <span>Ev sahibi</span>
              <Link className="match-team-link match-team-identity home-identity" style={teamCssVars(m.home_team)} href={'/teams/'+m.home_team_id}>
                <b>{m.home_team}</b>
                <span className="match-team-shirt" aria-hidden="true"><i/></span>
              </Link>
              <div className="match-team-meta matchup-badges">
                <em className={'matchup-pill '+(m.home_attack_level||'neutral')}>Hücum: {matchupLabel[m.home_attack_level]||'Dengeli'}</em>
                <em className={'matchup-pill '+(m.home_defense_level||'neutral')}>Savunma: {matchupLabel[m.home_defense_level]||'Dengeli'}</em>
              </div>
            </div>

            <div className="away match-team-block">
              <span>Deplasman</span>
              <Link className="match-team-link away-link match-team-identity away-identity" style={teamCssVars(m.away_team)} href={'/teams/'+m.away_team_id}>
                <span className="match-team-shirt" aria-hidden="true"><i/></span>
                <b>{m.away_team}</b>
              </Link>
              <div className="match-team-meta away-meta matchup-badges">
                <em className={'matchup-pill '+(m.away_attack_level||'neutral')}>Hücum: {matchupLabel[m.away_attack_level]||'Dengeli'}</em>
                <em className={'matchup-pill '+(m.away_defense_level||'neutral')}>Savunma: {matchupLabel[m.away_defense_level]||'Dengeli'}</em>
              </div>
            </div>
          </div>

          <div className="outcome-bar outcome-bar-labeled" aria-label="Maç sonucu olasılıkları">
            <i className="home" style={{width:(home*100)+'%'}} title={`Ev sahibi ${(home*100).toFixed(0)}%`}>
              <span><strong>Ev sahibi</strong><b>%{(home*100).toFixed(0)}</b></span>
            </i>
            <i className="draw" style={{width:(draw*100)+'%'}} title={`Beraberlik ${(draw*100).toFixed(0)}%`}>
              <span><strong>Beraberlik</strong><b>%{(draw*100).toFixed(0)}</b></span>
            </i>
            <i className="away" style={{width:(away*100)+'%'}} title={`Deplasman ${(away*100).toFixed(0)}%`}>
              <span><strong>Deplasman</strong><b>%{(away*100).toFixed(0)}</b></span>
            </i>
          </div>

          <div className="match-fantasy-meta fantasy-first-meta">
            <span className={attackEdge==='home'?'edge':''}><small>{m.home_team} hücum</small><b>{homeXg.toFixed(2)} xG</b></span>
            <span className={cleanEdge==='home'?'edge':''}><small>{m.home_team} gol yememe</small><b>{(homeCs*100).toFixed(0)}%</b></span>
            <span className={attackEdge==='away'?'edge':''}><small>{m.away_team} hücum</small><b>{awayXg.toFixed(2)} xG</b></span>
            <span className={cleanEdge==='away'?'edge':''}><small>{m.away_team} gol yememe</small><b>{(awayCs*100).toFixed(0)}%</b></span>
          </div>

          <div className="match-team-xfp-strip">
            <div className="match-team-xfp-side" style={teamCssVars(m.home_team)}>
              <span><small>{m.home_team} XI ağırlıklı xFP</small><b>{Number(homeFantasy.total_xfp||0).toFixed(2)}</b></span>
              <Link href={homeTop?'/players/'+homeTop.player_id:'/players'} title={homeTop?.name||''}>
                <small>En yüksek xFP</small>
                <b>{homeTop?.name||'—'}</b>
                <em>{homeTop?homeTop.xfp.toFixed(2)+' xFP':'—'}</em>
              </Link>
            </div>
            <div className="match-team-xfp-side away" style={teamCssVars(m.away_team)}>
              <span><small>{m.away_team} XI ağırlıklı xFP</small><b>{Number(awayFantasy.total_xfp||0).toFixed(2)}</b></span>
              <Link href={awayTop?'/players/'+awayTop.player_id:'/players'} title={awayTop?.name||''}>
                <small>En yüksek xFP</small>
                <b>{awayTop?.name||'—'}</b>
                <em>{awayTop?awayTop.xfp.toFixed(2)+' xFP':'—'}</em>
              </Link>
            </div>
          </div>

          <div className="match-fantasy-note">
            <span>FANTEZİ YORUMU • {reading.label.toLocaleUpperCase('tr')}</span>
            <p>{reading.text}</p>
          </div>

          <details className="match-technical-details">
            <summary>Teknik maç detayları <span>+</span></summary>
            <div>
              <small>{m.home_team} xG</small><b>{homeXg.toFixed(2)}</b>
              <small>{m.away_team} xG</small><b>{awayXg.toFixed(2)}</b>
              <small>Model haftası</small><b>MH{run?.gameweek||'—'}</b>
              <small>1-X-2</small><b>%{(home*100).toFixed(0)} / %{(draw*100).toFixed(0)} / %{(away*100).toFixed(0)}</b>
            </div>
          </details>
        </article>
      })}
    </div>

    {isVisitor&&lockedMatchCount>0?<AccessGate
      compact
      tier="member"
      eyebrow="ÜCRETSİZ ÜYELİK"
      title="Haftanın öne çıkan maçını gördün."
      description={`Kalan ${lockedMatchCount} maçın tahminini, xG/sonuç olasılıklarını ve fantezi yorumlarını ücretsiz hesapla aç.`}
    />:null}
  </>
}
