'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { isPrivateLeagueOwner, parsePrivateLineup, privateLeaguePath, toWeek, validateArchive, validateMatchDetail, matchRosterSnapshot, privateLeagueMatchScores } from '@/lib/privateLeague.mjs'

export async function savePrivateLeagueEntry(_previous, form) {
  const supabase = await createClient()
  const {data, error:authError} = await supabase.auth.getUser()
  const user=data?.user
  if (authError || !isPrivateLeagueOwner(user)) return {error:'Bu işlem için yetkin yok.'}
  const week=toWeek(form.get('week')), index=Number(form.get('team')), revision=Number(form.get('revision'))
  if (!week || !/^[0-3]$/.test(String(form.get('team'))) || !Number.isSafeInteger(revision) || revision<1) return {error:'Hafta ya da takım geçersiz.'}
  const rawScore=String(form.get('score')??'').trim(), card=String(form.get('card')??'').trim()
  if (rawScore && !/^-?\d{1,4}$/.test(rawScore) || card.length>80) return {error:'Puan ya da menajer kartı geçersiz.'}
  const score=rawScore?Number(rawScore):null
  if(score!==null && (score < -100 || score > 1000)) return {error:'Puan -100 ile 1.000 arasında olmalı.'}
  let lineup
  try {lineup=parsePrivateLineup(form.get('lineup')??'')} catch (error) {return {error:error.message}}
  const {data:row,error}=await supabase.from('scout_private_league_archive').select('payload,revision').eq('owner_id',user.id).maybeSingle()
  if(error || !row || !validateArchive(row.payload)) return {error:'Arşiv okunamadı. Mevcut kayıt değiştirilmedi.'}
  if(row.revision!==revision) return {error:'Başka bir kayıt güncellendi. Sayfayı yenileyip tekrar dene.'}
  const updated=structuredClone(row.payload)
  let selected=updated.weeks.find(w=>w.week===week)
  if(!selected){ selected={week,teams:updated.teams.map(()=>({score:null,card:'',lineup:[]}))};updated.weeks.push(selected) }
  selected.teams[index]={score,card,lineup}
  if(!validateArchive(updated)) return {error:'Geçersiz veri. Mevcut kayıt değiştirilmedi.'}
  const {data:saved,error:saveError}=await supabase.from('scout_private_league_archive').update({payload:updated,revision:revision+1,updated_at:new Date().toISOString()}).eq('owner_id',user.id).eq('revision',revision).select('revision').maybeSingle()
  if(saveError || !saved) return {error:'Arşiv kaydedilemedi; sayfayı yenileyip tekrar dene.'}
  revalidatePath(privateLeaguePath)
  return {success:'Haftalık takım kaydı güncellendi.'}
}

export async function savePrivateLeaguePlayerPoints(_previous, form) {
  const supabase=await createClient()
  const {data,error:authError}=await supabase.auth.getUser()
  const user=data?.user
  if(authError||!isPrivateLeagueOwner(user)) return {error:'Bu işlem için yetkin yok.'}
  const week=toWeek(form.get('week')), revision=Number(form.get('revision'))
  if(!week||!Number.isSafeInteger(revision)||revision<1) return {error:'Hafta geçersiz.'}
  const {data:row,error}=await supabase.from('scout_private_league_archive').select('payload,revision').eq('owner_id',user.id).maybeSingle()
  if(error||!row||!validateArchive(row.payload)) return {error:'Arşiv okunamadı.'}
  if(row.revision!==revision) return {error:'Kayıt değişmiş. Sayfayı yenileyip tekrar dene.'}
  const selected=row.payload.weeks.find(w=>w.week===week), detail=selected?.matchDetail
  if(!validateMatchDetail(detail)||detail.rosterSnapshot!==matchRosterSnapshot(selected)){
    return {error:'Kadro veya kart değiştiği için maç dökümü güncel değil. Puanlar değiştirilmedi.'}
  }
  const previous=privateLeagueMatchScores(detail).totals
  if(!previous.every((score,i)=>selected.teams[i].score===score)){
    return {error:'Elle girilen takım toplamları maç dökümünden farklı. Puanlar değiştirilmedi.'}
  }
  for(const [i,p] of detail.players.entries()){
    const raw=String(form.get('p'+i)??'').trim()
    if(!/^-?\d{1,3}$/.test(raw)||Math.abs(Number(raw))>100) return {error:`${p.name} için -100 ile 100 arasında bir tam sayı gir.`}
    p.score=Number(raw)
  }
  const {totals}=privateLeagueMatchScores(detail)
  selected.teams.forEach((t,i)=>{t.score=totals[i]})
  if(!validateArchive(row.payload)) return {error:'Takım toplamları geçersiz, kayıt değiştirilmedi.'}
  const {data:saved,error:saveError}=await supabase.from('scout_private_league_archive')
    .update({payload:row.payload,revision:revision+1,updated_at:new Date().toISOString()}).eq('owner_id',user.id).eq('revision',revision).select('revision').maybeSingle()
  if(saveError||!saved) return {error:'Puanlar kaydedilemedi. Sayfayı yenileyip tekrar dene.'}
  revalidatePath(privateLeaguePath)
  return {success:'Oyuncu puanları ve dört takımın toplamları güncellendi.'}
}
