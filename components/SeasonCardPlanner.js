'use client'

import {useEffect,useMemo,useState} from 'react'
import {MANAGER_CARD_MAP} from '@/lib/managerCards'
import {CARD_IDS,CARD_MIN_GAIN,CARD_PLANNER_FIRST_WEEK,CARD_PLANNER_LAST_WEEK,buildPlannerModel,cardPlannerStartWeek,restorePlannerRights,optimizeCardCalendar,projectPlannerWeek} from '@/lib/seasonCardPlanner.mjs'
import styles from './SeasonCardPlanner.module.css'

const fmt=(value,digits=1)=>Number(value).toLocaleString('tr-TR',{minimumFractionDigits:digits,maximumFractionDigits:digits})

export default function SeasonCardPlanner({inputs,storageKey}){
  const model=useMemo(()=>buildPlannerModel(inputs),[inputs])
  const current=Number(inputs.run.gameweek)
  const kickoff=inputs.currentMatches.map(m=>Date.parse(m.kickoff_at)).filter(Number.isFinite).sort((a,b)=>a-b)[0]
  const [startWeek,setStartWeek]=useState(Math.max(CARD_PLANNER_FIRST_WEEK,current))
  const [rows,setRows]=useState([])
  const [rights,setRights]=useState(null)
  const [savedWeek,setSavedWeek]=useState(null)
  const [storageStatus,setStorageStatus]=useState('')
  const [error,setError]=useState(false)
  const [legacyRights,setLegacyRights]=useState(false)
  useEffect(()=>{
    const start=cardPlannerStartWeek(current,kickoff)
    setStartWeek(start)
    try{
      const stored=JSON.parse(localStorage.getItem(storageKey)||'null')
      const restored=restorePlannerRights(stored,start)
      setRights(restored.rights)
      setSavedWeek(restored.savedWeek)
      setLegacyRights(restored.legacy)
    }catch{
      setRights(restorePlannerRights(null,start).rights)
      setSavedWeek(null)
      setLegacyRights(false)
    }
  },[storageKey,current,kickoff])
  useEffect(()=>{
    if(!model)return
    let cancelled=false,timer
    const output=[]
    let week=startWeek
    setRows([]);setError(false)
    const tick=()=>{
      if(cancelled)return
      if(week>CARD_PLANNER_LAST_WEEK)return
      try{output.push(projectPlannerWeek(model,week));setRows([...output]);week++;timer=setTimeout(tick,0)}
      catch{setError(true)}
    }
    timer=setTimeout(tick,0)
    return ()=>{cancelled=true;clearTimeout(timer)}
  },[model,startWeek])
  const remainingWeeks=Math.max(0,CARD_PLANNER_LAST_WEEK-startWeek+1)
  const complete=rows.length===remainingWeeks&&!error
  const selectedRights=rights||restorePlannerRights(null,startWeek).rights
  const plan=useMemo(()=>complete?optimizeCardCalendar(rows,selectedRights):null,[complete,rows,selectedRights])
  const change=(card,value)=>{
    const next={...selectedRights,[card]:value}
    setRights(next);setSavedWeek(startWeek);setLegacyRights(false)
    try{localStorage.setItem(storageKey,JSON.stringify({version:2,week:startWeek,rights:next}));setStorageStatus('Hakların bu cihazda kaydedildi.')}
    catch{setStorageStatus('Bu cihazda kaydedilemedi; değişiklik yalnızca bu oturumda geçerli.')}
  }
  if(!model)return <section className={`card ${styles.section}`}><h2>Plan hazırlanamadı</h2><p className="muted">Fikstür, takım xG/xGA veya tamamlanmış maç verileri eksik. Eksik haftalara tahmin uydurulmuyor.</p></section>
  if(startWeek>CARD_PLANNER_LAST_WEEK)return <section className={`card ${styles.section}`}><h2>Sezon tamamlandı.</h2></section>
  return <div className={styles.planner}>
    <section className={`card ${styles.section}`}>
      <div className={styles.heading}><div><span className="eyebrow">HAK YÖNETİMİ</span><h2>Kalan kart haklarım</h2></div>
        <span className={styles.period}>MH{CARD_PLANNER_FIRST_WEEK}–{CARD_PLANNER_LAST_WEEK}</span></div>
      <p className="muted">Oyunda yeni kart hakları MH17'de başlar. Bu 18 haftalık dönemde her kartın en fazla 2 kullanım hakkı vardır. Bu giriş kartı etkinleştirmez; yalnızca analiz içindir.</p>
      {legacyRights?<p className={styles.notice}>Önceki ekrandaki 2. devre hakların aktarıldı. Kalan haklarını kontrol et.</p>:null}
      {savedWeek==null&&startWeek>CARD_PLANNER_FIRST_WEEK?<p className={styles.notice}>Henüz kayıtlı kart hakkın yok. Gerçek kalan haklarını gir.</p>:null}
      {savedWeek!=null&&savedWeek!==startWeek?<p className={styles.notice}>Son giriş MH{savedWeek}. Kart kullandıysan bu hafta kalan haklarını güncelle.</p>:null}
      <div className={styles.rights}>{CARD_IDS.map(card=><div key={card} className={styles.right}>
        <div className={styles.rightType}><span>{MANAGER_CARD_MAP[card].label}</span><small>{selectedRights[card]} hak kaldı</small></div><div className={styles.segment} role="group" aria-label={MANAGER_CARD_MAP[card].label+' kalan hak'}>{[0,1,2].map(value=><button type="button" key={value} disabled={!rights} aria-pressed={selectedRights[card]===value} onClick={()=>change(card,value)}>{value}</button>)}</div>
      </div>)}</div>
      <p className="muted" role="status">{storageStatus||'Haklar bu cihazda ve hesabına özel saklanır. Haftalık kullanımını kendin güncelle.'}</p>
    </section>
    <section className={`card ${styles.section}`} aria-busy={!complete&&!error}>
      <div className={styles.heading}><div><span className="eyebrow">KART TAKVİMİ</span><h2>MH{startWeek}–{CARD_PLANNER_LAST_WEEK} kart planı</h2></div>{plan?<strong className={styles.total}>+{fmt(plan.score)} xFP</strong>:null}</div>
      <p className="muted">MH{current} koşusu • {model.finishedWeeks} tamamlanmış maç haftası • Fikstür ve mevcut fiyatlar değiştikçe yeniden hesaplanır.</p>
      {!complete?<p role="status">{error?'Plan hesaplanırken bir sorun oluştu. Sayfayı yenile.':`Kalan haftalar hesaplanıyor… ${rows.length}/${remainingWeeks}`}</p>:null}
      {plan?<><div className={styles.stats} aria-label="Plan özeti">
        <div className={styles.stat}><span>Önerilen kart</span><b>{plan.choices.filter(x=>x.card).length}</b></div>
        <div className={styles.stat}><span>Boş hafta</span><b>{plan.choices.filter(x=>!x.card).length}</b></div>
        <div className={styles.stat}><span>Rezerv hak</span><b>{Object.values(plan.remaining).reduce((a,b)=>a+b,0)}</b></div>
      </div>
      <div className={styles.calendarHead} aria-hidden="true"><span>Hafta</span><span>Kart önerisi</span><span>Ek xFP</span><span/></div>
        <div className={styles.calendar}>{rows.map(row=>{
          const chosen=plan.choices.find(x=>x.week===row.week)
          const choice=chosen?.card?row.options?.[chosen.card]:null
          return <details key={row.week} className={styles.week}>
            <summary><span className={styles.weekName}><b>MH{row.week}</b><small>{!row.options?'Veri eksik':row.source==='reverse'?'Rövanş fikstürü':'Kayıtlı fikstür'}</small></span>
              <span className={chosen?.card?styles.pick:styles.empty}>{chosen?.card?MANAGER_CARD_MAP[chosen.card].label:row.options?'Kart yok':'Planlanamadı'}</span>
              <strong>{choice?'+'+fmt(choice.extra):'—'}</strong><i className={styles.chevron} aria-hidden="true"/></summary>
            {row.options?<div className={styles.expanded}>
              <span className="eyebrow">ÖNE ÇIKAN EŞLEŞMELER</span>
              <div className={styles.fixtureList}>{row.attacks.map(x=><div key={x.id} className={styles.fixture}><span>{x.team} – {x.opponent}</span><b>{fmt(x.gf,2)} xG</b></div>)}</div>
              <span className="eyebrow">KART KARŞILAŞTIRMASI</span>
              <div className={styles.options}>{CARD_IDS.map(card=>{const option=row.options[card]
                return <div className={styles.option} key={card}><span>{MANAGER_CARD_MAP[card].label}</span><b>{option?'+ '+fmt(option.extra):'—'}</b>
                  {option?<small>{card==='unlimited_budget'?`Normal ${fmt(option.normalCost)}M → limitsiz ${fmt(option.cost)}M · ${option.extra<CARD_MIN_GAIN[card]?'Bekle':'Bütçe fırsatı'}`:
                    card==='attack'?`${option.formation} · ${fmt(option.cost)}M`:card==='bench_boost'?`Yedekler: ${option.bench.map(x=>x.name).join(', ')}`:`${option.captain} · ${option.captainTeam} – ${option.captainOpponent}`}</small>:null}
                </div>})}</div>
            </div>:<p className="muted">Tam fikstür ve uygulanabilir kadro bulunamadı. Kart önerilmiyor.</p>}
          </details>})}</div>
      </>:null}
    </section>
    <section className={`card ${styles.section}`}><span className="eyebrow">NASIL HESAPLANIR?</span><h2>Normal kadroya göre ek değer</h2>
      <p className="muted">Uzun vadeli, yaklaşık analiz: takım xG/xGA, maçlardan türetilen Elo, iç/dış saha ve oyuncuların sezon performansı. Güncel haftada canlı xFP kullanılır. Kadro araması yaklaşık; kart takvimi kalan haklar ve haftada bir kart sınırı altında hesaplanır.</p>
      <p className="muted">Limitsiz Bütçe ancak en az +3 xFP, Hücum en az +1 xFP getirirse planlanır. Böylece boş hak var diye verimsiz kart harcanmaz. 15 kişilik Hücum kartı dağılımı 2 KL / 3 DEF / 5 OS / 5 FOR, bütçesi 105M. Yedeklerin olası otomatik girişine normal kadroda küçük bir karşılık ayrılır. Tahminler 50K maç simülasyonu değildir ve fiyat/transfer/rol değişiklikleriyle oynar.</p>
    </section>
  </div>
}
