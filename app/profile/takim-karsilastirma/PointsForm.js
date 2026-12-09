'use client'
import {useActionState} from 'react'
import {savePrivateLeaguePlayerPoints} from './actions'
import styles from './panel.module.css'

export default function PointsForm({week,revision,players,fixtures}) {
  const [result,submit,pending]=useActionState(savePrivateLeaguePlayerPoints,{})
  return <form className={styles.pointsForm} action={submit}>
    <input type="hidden" name="week" value={week}/>
    <input type="hidden" name="revision" value={revision}/>
    <p className="muted">Buradaki puanlar özel lige aittir. Kaydettiğinde takım toplamları da kadrodaki katsayılara göre güncellenir.</p>
    <div className={styles.tableFrame}><table className={styles.standings}>
      <thead><tr><th scope="col">Oyuncu / maç</th><th scope="col">Puan</th></tr></thead>
      <tbody>{players.map((p,i)=><tr key={i}><th scope="row">{p.name}<small className={styles.gameLabel}>{p.position} · {fixtures[p.match].name}</small></th><td>
        <input key={revision} aria-label={p.name+' puanı'} type="number" name={'p'+i} min={-100} max={100} step={1} required defaultValue={p.score??''}/>
      </td></tr>)}</tbody>
    </table></div>
    <button className="cta" disabled={pending}>{pending?'Kaydediliyor…':'Oyuncu puanlarını kaydet'}</button>
    {result.error && <p role="alert">{result.error}</p>}
    {result.success && <p role="status">{result.success}</p>}
  </form>
}
