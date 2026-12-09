import {matchRosterSnapshot, privateLeagueMatchScores, privateLeagueSeason, privateLeagueSelections, validateMatchDetail} from '@/lib/privateLeague.mjs'
import PointsForm from './PointsForm'
import styles from './panel.module.css'

const fmt=value=>value==null?'—':new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(value)
const percent=(value,total)=>total?new Intl.NumberFormat('tr-TR',{style:'percent',maximumFractionDigits:1}).format(value/total):'—'

function Block({eyebrow,title,children}){
  return <section className={`card ${styles.section}`}>
    <div className={styles.heading}><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div></div>
    {children}
  </section>
}
function Table({label,headers,rows,wide=false}){
  return <div className={`${styles.tableFrame} ${wide?styles.scrollTable:''}`} tabIndex={wide?0:undefined} role={wide?'region':undefined} aria-label={wide?label:undefined}>
    <table className={styles.standings} aria-label={label}>
      <thead><tr>{headers.map((c,i)=><th key={i} scope="col">{c}</th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i}><th scope="row">{row[0]}</th>{row.slice(1).map((c,j)=><td key={j}>{c??'—'}</td>)}</tr>)}</tbody>
    </table>
  </div>
}
function Empty({children}){return <p className={`muted ${styles.empty}`}>{children}</p>}
const ranks=scores=>scores.map(s=>1+scores.filter(o=>o>s).length)

export function SeasonView({league,week,table}) {
  const history=privateLeagueSeason(league,week)
  const weekly=league.weeks.filter(w=>w.week<=week).sort((a,b)=>b.week-a.week)
  return <>
    <Block eyebrow="SEZON PUAN PANOSU" title={`MH${week} itibarıyla genel klasman`}>
      <Table wide label="Sezon genel klasmanı" headers={['Takım','MH','Puan','Ort. puan','1.’lik','En yüksek','Lidere fark','Ort. sıra','Son 3','Son 5']} rows={table.map(t=>{
        const scores=history.map(w=>w.scores[t.i])
        return [t.team,t.weeks,fmt(t.weeks?t.total:null),fmt(t.weeks?t.total/t.weeks:null),t.wins,fmt(scores.length?Math.max(...scores):null),
          fmt(t.weeks?t.total-table[0].total:null),fmt(t.weeks?history.reduce((n,w)=>n+w.ranks[t.i],0)/t.weeks:null),fmt(t.last3),fmt(t.last5)]
      })}/>
      <small className="muted">Genel klasman ve sıra ortalamaları, dördünün de puanı girilmiş haftalardan hesaplanır.</small>
    </Block>
    <Block eyebrow="HAFTALIK PUANLAR" title="Hafta sonuçları ve kartlar">
      {weekly.length===0?<Empty>Kayıtlı hafta yok.</Empty>:weekly.map(w=>{
        const scores=w.teams.map(t=>t.score), complete=scores.every(Number.isFinite), high=complete?Math.max(...scores):null
        const winners=complete?league.teams.filter((_,i)=>scores[i]===high):[]
        const weekRanks=complete?ranks(scores):[]
        return <details key={w.week} className={styles.disclosure} open={w.week===week}>
          <summary><strong>MH{w.week}</strong><span>{complete?`${winners.join(' / ')} · ${high} puan · ${high-Math.min(...scores)} fark`:'Puan girişi eksik'}</span></summary>
          <Table label={`MH${w.week} takım puanları ve kartları`} headers={['Takım','Kart','Puan','Sıra']} rows={w.teams.map((t,i)=>[league.teams[i],t.card||'—',t.score,weekRanks[i]])}/>
        </details>
      })}
    </Block>
    <Block eyebrow="PUAN YARIŞI" title="Hafta hafta birikimli puan">
      {history.length===0?<Empty>Tamamlanan hafta yok.</Empty>:<Table label="Birikimli puan" headers={['MH',...league.teams]} rows={history.map(w=>['MH'+w.week,...w.cumulative])}/>}
    </Block>
  </>
}

export function SelectionsView({league,week}){
  const {players,pairs,coverage}=privateLeagueSelections(league,week)
  const h=['Oyuncu','İlk 11','Yedek','Toplam','MH','Kaptan']
  const playerRow=p=>[p.name,p.xi,p.bench,p.total,p.weeks,p.captain]
  return <>
    <Block eyebrow="KADRO KARŞILAŞTIRMA" title="Sezon boyu takım benzerliği">
      <Table label="Takım benzerliği" headers={['Takım çifti','MH','Ortak ilk 11','Ortak 15']} rows={pairs.map(p=>[`${league.teams[p.a]} / ${league.teams[p.b]}`,p.weeks,percent(p.xi,p.weeks*11),percent(p.squad,p.weeks*15)])}/>
      <small className="muted">Yalnızca iki takımın 15 kişilik kadrosu da kayıtlıysa o hafta hesaba katılır.</small>
    </Block>
    <Block eyebrow="OYUNCU TERCİHLERİ" title="En çok seçilen oyuncular">
      {players.length===0?<Empty>Kayıtlı oyuncu tercihi yok.</Empty>:<>
        <Table label="En çok seçilen oyuncular" headers={h} rows={players.slice(0,15).map(playerRow)}/>
        {players.length>15&&<details className={styles.disclosure}><summary><strong>Diğer {players.length-15} oyuncu</strong></summary>
          <Table label="Diğer oyuncular" headers={h} rows={players.slice(15).map(playerRow)}/>
        </details>}
      </>}
    </Block>
    <Block eyebrow="SEZON KADRO ANALİZİ" title="Hafta kapsamı">
      {coverage.length===0?<Empty>Kayıtlı hafta yok.</Empty>:<Table label="Kadro giriş kapsamı" headers={['MH',...league.teams]} rows={coverage.map(w=>['MH'+w.week,...w.counts.map(n=>n+'/15')])}/>}
    </Block>
  </>
}

export function MatchesView({league,week,selected,revision}){
  const detail=selected?.matchDetail
  if(!validateMatchDetail(detail)) return <Block eyebrow="MAÇ TAKİBİ" title={`MH${week} maç dökümü`}>
    <Empty>Bu hafta için oyuncu puanları ve maç eşleştirmeleri aktarılmadı. Kadro ve takım puanlarını haftalık görünümden inceleyebilirsin.</Empty>
  </Block>
  const {matches,totals}=privateLeagueMatchScores(detail)
  const canEdit=detail.rosterSnapshot===matchRosterSnapshot(selected)&&totals.every((n,i)=>n===selected.teams[i].score)
  return <>
    <Block eyebrow="MAÇ TAKİBİ" title={`MH${week} · Maç ve birikimli puanlar`}>
      <small className="muted">Maç puanının altında, o maç sonundaki birikimli puan gösterilir. Çizgi, o maçta katkı olmadığını belirtir. Bu döküm canlı maç akışına bağlı değildir.</small>
      <Table label="Maç puanı ve birikimli puan" headers={['Maç',...league.teams]} rows={matches.map((m,i)=>[
        <span key={i}>{m.name}<small className={styles.gameLabel}>{m.date} · {m.time}</small></span>,
        ...m.points.map((p,t)=><span key={t}>{fmt(p)}<small className={styles.gameLabel}>{fmt(m.cumulative[t])}</small></span>)
      ])}/>
    </Block>
    <Block eyebrow="MAÇ KADROLARI" title="Maç maç ilk 11 ve yedekler">
      {matches.map(m=><details key={m.name} className={styles.disclosure}>
        <summary><strong>{m.name}</strong><span>{m.date} · {m.time}</span></summary>
        <div className={styles.weekly}>{m.teams.map((entries,i)=><article key={league.teams[i]} className={styles.team}>
          <h3>{league.teams[i]}</h3>
          <dl className={styles.teamMeta}>
            <div><dt>İlk 11</dt><dd>{entries.filter(e=>e.factor>0).map(e=>e.name).join(', ')||'—'}</dd></div>
            <div><dt>Yedek</dt><dd>{entries.filter(e=>e.factor===0).map(e=>e.name).join(', ')||'—'}</dd></div>
          </dl>
        </article>)}</div>
      </details>)}
    </Block>
    <Block eyebrow="TAKIM DÖKÜMÜ" title="Oyuncuların takım puanına katkısı">
      {detail.teams.map((entries,i)=><details key={league.teams[i]} className={styles.disclosure}>
        <summary><strong>{league.teams[i]}</strong><span>{fmt(totals[i])} puan</span></summary>
        <Table label={league.teams[i]+' oyuncu katkıları'} headers={['Oyuncu','Ham puan','Katsayı','Katkı']} rows={entries.map(e=>{
          const p=detail.players[e.player]
          return [<span key={e.player}>{p.name}<small className={styles.gameLabel}>{e.label} · {detail.fixtures[p.match].name}</small></span>,fmt(p.score),e.factor,fmt(p.score==null?null:p.score*e.factor)]
        })}/>
      </details>)}
    </Block>
    <Block eyebrow="OYUNCU PUAN GİRİŞİ" title="Oyuncu puanlarını düzenle">
      {canEdit?<details className={styles.disclosure}><summary><strong>{detail.players.length} oyuncu</strong><span>Puan girişini aç</span></summary>
        <PointsForm key={week} week={week} revision={revision} players={detail.players} fixtures={detail.fixtures}/>
      </details>:<Empty>Kadro, kart veya takım toplamı maç kaydından farklı. Arşiv dökümü gösteriliyor; puan girişi kapalı.</Empty>}
    </Block>
  </>
}
