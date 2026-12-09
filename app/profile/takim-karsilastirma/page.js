import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { comparePrivateLineups, isPrivateLeagueOwner, privateLeaguePath, privateLeagueStandings, toWeek, validateArchive } from '@/lib/privateLeague.mjs'
import EntryForm from './EntryForm'
import styles from './panel.module.css'

export const dynamic='force-dynamic'
export const metadata={ title:'Takım Karşılaştırması', robots:{index:false,follow:false,archive:false} }
const fmt=value=>value==null?'—':new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(value)
const empty={score:null,card:'',lineup:[]}
const teamIndex=(value,fallback)=>/^[0-3]$/.test(String(value))?Number(value):fallback

function Players({title,list}) {
  return <section className={styles.list}><h3>{title} <small>{list.length}</small></h3>
    {list.length?<ul>{list.map(p=><li key={p.position+':'+p.name}><span><strong>{p.name}</strong><small>{p.position} · {p.starter?'İlk 11':'Yedek'}</small></span>{p.captain&&<b title={p.captain==='K'?'Kaptan':'Vekil kaptan'}>{p.captain}</b>}</li>)}</ul>:<p className="muted">Oyuncu yok.</p>}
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
  const table=privateLeagueStandings(league,week)
  return <div className={styles.panel}>
    <header className={styles.head}><div><span className="eyebrow">SADECE ADMİNPRO</span><h1>Takım Karşılaştırması</h1><p className="muted">Haftalık rekabet, kadrolar ve sezon formu.</p></div><Link href="/profile">Profilime dön</Link></header>
    <section className="card" aria-label="Seçim">
      <form className={styles.filters} action={privateLeaguePath}>
        <label>Maç haftası<select name="week" defaultValue={week}>{Array.from({length:34},(_,i)=><option key={i+1} value={i+1}>MH{i+1}</option>)}</select></label>
        <label>İlk takım<select name="a" defaultValue={a}>{league.teams.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
        <label>İkinci takım<select name="b" defaultValue={b}>{league.teams.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
        <button className="cta">Karşılaştır</button>
      </form>
    </section>
    <section aria-labelledby="weekly-title">
      <h2 id="weekly-title">MH{week} · Dört takım</h2>
      <div className={styles.weekly}>{league.teams.map((n,i)=>{
        const t=selected?.teams[i]??empty, captain=t.lineup.find(p=>p.captain==='K'), vice=t.lineup.find(p=>p.captain==='V')
        return <article key={n} className={`card ${styles.team}`}>
          <h3>{n}</h3><strong className={styles.score}>{fmt(t.score)}</strong><small>{t.score==null?'Puan girilmedi':'Hafta puanı'}</small>
          <p className={styles.teamMeta}>Kart: {t.card||'—'}<br/>Kaptan: {captain?.name??'—'}{vice&&<><br/>Vekil: {vice.name}</>}</p>
          {t.lineup.length>0&&<details><summary>15 kişilik kadroyu aç</summary><Players title="İlk 11" list={t.lineup.filter(p=>p.starter)}/><Players title="Yedekler" list={t.lineup.filter(p=>!p.starter)}/></details>}
          <Link prefetch={false} href={{pathname:privateLeaguePath,query:{week,a,b,edit:i},hash:'duzenle'}}>Düzenle</Link>
        </article>
      })}</div>
    </section>
    <section className="card" aria-labelledby="pair-title">
      <div className={styles.head}><div><h2 id="pair-title">{league.teams[a]} / {league.teams[b]}</h2>
        <p className="muted">{both?`${compared.commonXI.length}/11 ortak ilk 11 · ${compared.common.length}/15 ortak kadro`:'Karşılaştırma için iki takımda da 15 oyuncu kayıtlı olmalı.'}</p>
      </div></div>
      {both&&<div className={styles.compare}><Players title="Ortak oyuncular" list={compared.common}/><Players title={`Sadece ${league.teams[a]}`} list={compared.onlyA}/><Players title={`Sadece ${league.teams[b]}`} list={compared.onlyB}/></div>}
    </section>
    <section className="card" aria-labelledby="table-title">
      <h2 id="table-title">MH{week} itibarıyla klasman</h2>
      <div className={styles.scroll}><table className={styles.standings}><thead><tr><th>Takım</th><th>Puan</th><th>1.’lik</th><th>Son 3 sıra</th><th>Son 5 sıra</th></tr></thead>
        <tbody>{table.map(t=><tr key={t.team}><th scope="row">{t.team}</th><td>{t.weeks?fmt(t.total):'—'}</td><td>{fmt(t.wins)}</td><td>{fmt(t.last3)}</td><td>{fmt(t.last5)}</td></tr>)}</tbody></table></div>
      <small className="muted">Yalnızca dört takımın da puanı girilen haftalar dahil. Formda daha düşük sıra daha iyi.</small>
    </section>
    {edit>=0&&<section id="duzenle" className={`card ${styles.editor}`}><h2>MH{week} · {league.teams[edit]} düzenle</h2>
      <EntryForm key={`${week}-${edit}-${archive.revision}`} week={week} team={edit} revision={archive.revision} record={selected?.teams[edit]??empty}/>
    </section>}
  </div>
}
