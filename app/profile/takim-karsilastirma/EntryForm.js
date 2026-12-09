'use client'
import { useActionState } from 'react'
import { savePrivateLeagueEntry } from './actions'

export default function EntryForm({week,team,revision,record}) {
  const [result, submit, pending]=useActionState(savePrivateLeagueEntry,{})
  return <form action={submit}>
    <input type="hidden" name="week" value={week}/>
    <input type="hidden" name="team" value={team}/>
    <input type="hidden" name="revision" value={revision}/>
    <label>Puan<input name="score" type="number" min={-100} max={1000} defaultValue={record.score??''} placeholder="Henüz girilmedi"/></label>
    <label>Menajer kartı<input name="card" maxLength={80} defaultValue={record.card}/></label>
    <label>Kadro<textarea name="lineup" rows={15} spellCheck={false} maxLength={3000} defaultValue={record.lineup.map(({name,position,captain})=>[name,position,captain].filter(Boolean).join(' | ')).join('\n')}/></label>
    <p className="muted">Her satır: Oyuncu | Mevki | K veya V. Önce ilk 11, sonra 4 yedek. K = kaptan, V = vekil. Henüz kadro yoksa boş bırak.</p>
    <button className="cta" disabled={pending}>{pending?'Kaydediliyor…':'Kaydet'}</button>
    {result.error && <p role="alert">{result.error}</p>}
    {result.success && <p role="status">{result.success}</p>}
  </form>
}
