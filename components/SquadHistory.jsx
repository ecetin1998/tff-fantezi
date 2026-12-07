import {playerLabel} from '../lib/playerPresentation.js'
import {managerCardInfo} from '../lib/managerCards.js'
import {savedSquadGroups} from '../lib/squadHistory.js'
import styles from './SquadHistory.module.css'

function SavedPlayers({title,rows,ordered=false}){
  return <section className={styles.group}>
    <h3>{title} <span>{rows.length} oyuncu</span></h3>
    {rows.length?<ul className={styles.players}>{rows.map(player=>
      <li className={styles.player} key={player.id}>
        <span className={styles.slot}>{ordered?`${player.benchOrder}. `:''}{player.position}</span>
        <span className={styles.name}>{player.name}{player.captain&&<span className={styles.captain}>Kaptan</span>}</span>
        <span className={styles.points}>{player.points===null?'—':`${player.points} p`}</span>
      </li>)}</ul>:<p className={styles.note}>Kayıtlı oyuncu yok.</p>}
  </section>
}

export default function SquadHistory({snapshots,players,points,currentGameweek}){
  return <section className="card squad-history-card">
    <div className="squad-history-head">
      <div><span className="eyebrow">HAFTALIK KAYIT</span><h2>Geçmiş haftalar</h2></div>
      <p>Bir haftaya dokunup kaydettiğin ilk 11’i ve yedek sırasını gör.</p>
    </div>
    {snapshots.length?<div className="squad-history-list">{snapshots.map(snapshot=>{
      const complete=snapshot.actual_points!==null
      const {starters,bench}=savedSquadGroups(snapshot,players,points)
      return <details className={styles.week} name="saved-squad-gameweeks" key={snapshot.gameweek}>
        <summary className={`squad-history-item ${styles.summary}`}>
          <span className="squad-history-week">
            <span>MH{snapshot.gameweek}</span>
            <em className={complete?'complete':'pending'}>{complete?'Tamamlandı':'Puanlar bekleniyor'}</em>
          </span>
          <span className="squad-history-captain">
            <small>Kaptan</small>
            <b>{playerLabel(players.get(Number(snapshot.captain_id)))}</b>
            <em>{managerCardInfo(snapshot.manager_card||snapshot.members?.[0]?.manager_card).label}</em>
          </span>
          <span className="squad-history-score">
            <small>Gerçek puan</small>
            <strong>{complete?snapshot.actual_points:'—'}</strong>
          </span>
          <span className={styles.toggle}>
            <span className={styles.openLabel}>Kadroyu gör</span>
            <span className={styles.closeLabel}>Kadroyu gizle</span>
            <span className={styles.arrow} aria-hidden="true" />
          </span>
        </summary>
        <div className={styles.panel}>
          {starters.length||bench.length?<><SavedPlayers title="Kayıtlı ilk 11" rows={starters}/>
            <SavedPlayers title="Yedekler" rows={bench} ordered/>
            <p className={styles.note}>Satırlarda oyuncunun hafta puanı görünür. Toplam puan, otomatik yedekleri ve kaptan bonusunu içerir.</p></>:
            <p className={styles.note}>Bu haftanın oyuncu listesi kayıtta yok.</p>}
        </div>
      </details>
    })}</div>:<div className="squad-history-empty">
      <b>Henüz tamamlanan maç haftası yok.</b>
      <span>MH{currentGameweek||'—'} kadron aktif. Hafta kapanıp oyuncu puanları kesinleşince ilk haftalık kayıt burada görünecek.</span>
    </div>}
  </section>
}
