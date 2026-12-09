import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { comparePrivateLineups, isPrivateLeagueOwner, privateLeaguePath, privateLeagueStandings, toWeek, validateArchive } from '@/lib/privateLeague.mjs'
import EntryForm from './EntryForm'
import { MatchesView, SeasonView, SelectionsView } from './LeagueViews'
import styles from './panel.module.css'

export const dynamic='force-dynamic'
export const metadata={ title:'Takım Karşılaştırması', robots:{index:false,follow:false,archive:false} }
const fmt=value=>value==null?'—':new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(value)
const empty={score:null,card:'',lineup:[]}
const sections=[['hafta','Haftalık'],['maclar','Maç takibi'],['sezon','Sezon puanları'],['tercihler','Kadro analizi']]
const teamIndex=(value,fallback)=>/^[0-3]$/.test(String(value))?Number(value):fallback

function Players({title,list}) {
  return <section className={styles.list}>
    <h3>{title} <span className={styles.badge}>{list.length}</span></h3>
    {list.length ? <ul>{list.map(p=><li key={p.position+':'+p.name}>
      <span><strong>{p.name}</strong><small>{p.position} · {p.starter?'İlk 11':'Yedek'}</small></span>
      {p.captain && <abbr className={styles.badge} title={p.captain==='K'?'Kaptan':'Vekil kaptan'}>{p.captain}</abbr>}
    </li>)}</ul> : <p className="muted">Oyuncu yok.</p>}
  </section>
}

export default async function PrivateLeaguePage({searchParams}) {
  const supabase=await createClient()
  const {data,error}=await supabase.auth.getUser()
  const user=data?.user
  if(error || !isPrivateLeagueOwner(user)) notFound()
  const {data:archive,error:archiveError}=await supabase.from('scout_private_league_archive').select('payload,revision').eq('owner_id',user.id).maybeSingle()
  if(archiveError || !archive || !validateArchive(archive.payload)) return <section className="card"><h1>Takım Karşılaştırması</h1><p>Özel sezon arşivi şu anda görüntülenemiyor.</p></section>
  const league=archive.payload, params=await searchParams
  const newest=Math.max(1,...league.weeks.map(w=>w.week))
  const week=toWeek(params?.week)??newest, a=teamIndex(params?.a,0)
  const right=teamIndex(params?.b,1), b=right===a?(a+1)%4:right
  const selected=league.weeks.find(w=>w.week===week)
  const compared=comparePrivateLineups(selected?.teams[a]?.lineup,selected?.teams[b]?.lineup)
  const both=Boolean(selected?.teams[a]?.lineup.length&&selected?.teams[b]?.lineup.length)
  const edit=teamIndex(params?.edit,-1)
  const view=sections.some(([id])=>id===params?.view)?params.view:'hafta'
  const table=privateLeagueStandings(league,week)

  return <div className={styles.panel}>
    <header className={`section-title ${styles.pageHead}`}>
      <div>
        <span className="eyebrow">ÖZEL LİG</span>
        <h1>Takım Karşılaştırması</h1>
        <p className="muted">Kadroları, haftalık puanları ve sezon formunu karşılaştır.</p>
      </div>
      <Link className="secondary" href="/profile">Profilime dön</Link>
    </header>

    <nav className={styles.views} aria-label="Özel lig bölümleri">
      {sections.map(([id,label])=><Link key={id} className="secondary" aria-current={view===id?'page':undefined} prefetch={false}
        href={{pathname:privateLeaguePath,query:{week,a,b,view:id}}}>{label}</Link>)}
    </nav>
    {view!=='hafta' && <form className={`card ${styles.filters} ${styles.weekFilter}`} action={privateLeaguePath}>
      <input type="hidden" name="view" value={view}/><input type="hidden" name="a" value={a}/><input type="hidden" name="b" value={b}/>
      <label>Maç haftası<select name="week" defaultValue={week}>{Array.from({length:34},(_,i)=><option key={i+1} value={i+1}>MH{i+1}</option>)}</select></label>
      <button className="cta">Göster</button>
    </form>}
    {view==='maclar' && <MatchesView league={league} week={week} selected={selected} revision={archive.revision}/>}
    {view==='sezon' && <SeasonView league={league} week={week} table={table}/>}
    {view==='tercihler' && <SelectionsView league={league} week={week}/>}
    {view==='hafta' && <>
    <section className={`card ${styles.section}`} aria-labelledby="pair-title">
      <div className={styles.heading}>
        <div><span className="eyebrow">KADRO KARŞILAŞTIRMASI</span><h2 id="pair-title">{league.teams[a]} <span className={styles.separator}>/</span> {league.teams[b]}</h2></div>
        <span className={styles.badge}>MH{week}</span>
      </div>
      <form className={styles.filters} action={privateLeaguePath}>
        <label>Maç haftası<select name="week" defaultValue={week}>{Array.from({length:34},(_,i)=><option key={i+1} value={i+1}>MH{i+1}</option>)}</select></label>
        <label>İlk takım<select name="a" defaultValue={a}>{league.teams.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
        <label>İkinci takım<select name="b" defaultValue={b}>{league.teams.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
        <button className="cta">Karşılaştır</button>
      </form>
      {both ? <>
        <div className={styles.highlights}>
          <div><strong>{compared.commonXI.length}<span>/11</span></strong><span>Ortak ilk 11</span></div>
          <div><strong>{compared.common.length}<span>/15</span></strong><span>Ortak kadro</span></div>
        </div>
        <div className={styles.compare}><Players title="Ortak oyuncular" list={compared.common}/><Players title={`Sadece ${league.teams[a]}`} list={compared.onlyA}/><Players title={`Sadece ${league.teams[b]}`} list={compared.onlyB}/></div>
      </> : <p className={`muted ${styles.empty}`}>Karşılaştırma için iki takımda da 15 oyuncu kayıtlı olmalı.</p>}
    </section>

    <section className={`card ${styles.section}`} aria-labelledby="weekly-title">
      <div className={styles.heading}>
        <div><span className="eyebrow">HAFTALIK PUANLAR</span><h2 id="weekly-title">Dört takımın kadrosu</h2></div>
        <span className={styles.badge}>MH{week}</span>
      </div>
      <div className={styles.weekly}>{league.teams.map((n,i)=>{
        const t=selected?.teams[i]??empty, captain=t.lineup.find(p=>p.captain==='K'), vice=t.lineup.find(p=>p.captain==='V')
        return <article key={n} className={styles.team}>
          <div className={styles.teamHead}><h3>{n}</h3><div><strong className={styles.score}>{fmt(t.score)}</strong><small>{t.score==null?'Puan girilmedi':'Puan'}</small></div></div>
          <dl className={styles.teamMeta}>
            <div><dt>Kart</dt><dd>{t.card||'—'}</dd></div>
            <div><dt>Kaptan</dt><dd>{captain?.name??'—'}</dd></div>
            {vice&&<div><dt>Vekil</dt><dd>{vice.name}</dd></div>}
          </dl>
          {t.lineup.length>0&&<details className={styles.lineup}><summary>15 kişilik kadroyu aç</summary><Players title="İlk 11" list={t.lineup.filter(p=>p.starter)}/><Players title="Yedekler" list={t.lineup.filter(p=>!p.starter)}/></details>}
          <Link className="secondary" prefetch={false} href={{pathname:privateLeaguePath,query:{week,a,b,edit:i},hash:'duzenle'}}>Düzenle</Link>
        </article>
      })}</div>
    </section>

    <section className={`card ${styles.section}`} aria-labelledby="table-title">
      <div className={styles.heading}><div><span className="eyebrow">SEZON FORMU</span><h2 id="table-title">MH{week} itibarıyla klasman</h2></div></div>
      <div className={styles.tableFrame}><table className={styles.standings}><thead><tr><th scope="col">Takım</th><th scope="col">Puan</th><th scope="col">1.’lik</th><th scope="col">Son 3<br/>sıra</th><th scope="col">Son 5<br/>sıra</th></tr></thead>
        <tbody>{table.map(t=><tr key={t.team}><th scope="row">{t.team}</th><td>{t.weeks?fmt(t.total):'—'}</td><td>{fmt(t.wins)}</td><td>{fmt(t.last3)}</td><td>{fmt(t.last5)}</td></tr>)}</tbody></table></div>
      <small className="muted">Yalnızca dört takımın da puanı girilen haftalar dahil. Formda daha düşük sıra daha iyi.</small>
    </section>

    {edit>=0&&<section id="duzenle" className={`card ${styles.section} ${styles.editor}`}>
      <div className={styles.heading}><div><span className="eyebrow">KADRO VE PUAN GİRİŞİ</span><h2>MH{week} · {league.teams[edit]}</h2></div></div>
      <EntryForm key={`${week}-${edit}-${archive.revision}`} week={week} team={edit} revision={archive.revision} record={selected?.teams[edit]??empty}/>
    </section>}
    </>}
  </div>
}
