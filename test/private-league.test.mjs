import {test} from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { comparePrivateLineups, isPrivateLeagueOwner, parsePrivateLineup, privateLeagueStandings, toWeek, validateArchive } from '../lib/privateLeague.mjs'

const list=Array.from({length:15},(_,i)=>`Test ${i+1} | ${i===0?'KL':'OS'}${i===1?' | K':i===2?' | V':''}`).join('\n')
test('only the exact verified account identity can enter, never generic Pro or metadata',()=>{
  assert.equal(isPrivateLeagueOwner({id:'test',email:'dummy.pro.20261001@example.com'}),true)
  for(const user of [null,{email:'dummy.pro.20261001@example.com'},{id:'test',email:'someone@example.com',plan:'pro',user_metadata:{role:'adminpro'}},{id:'test',email:'dummy.free.20261001@example.com'}]) assert.equal(isPrivateLeagueOwner(user),false)
})
test('validates week, 11+4 roster, captain and unknown/duplicate data',()=>{
  assert.equal(toWeek('34'),34); assert.equal(toWeek('0'),null);assert.equal(toWeek('35'),null)
  const roster=parsePrivateLineup(list)
  assert.equal(roster.length,15);assert.equal(roster.filter(p=>p.starter).length,11)
  assert.equal(parsePrivateLineup('').length,0)
  for(const raw of [list.replace(' | K',''),list.replace('Test 15','Test 14'),list.replace('Test 15 | OS','Test 15 | OS | K'),list.replace('Test 15 | OS','Test 15 | CB')]) assert.throws(()=>parsePrivateLineup(raw))
})
test('keeps common squad and common XI distinct',()=>{
  const a=parsePrivateLineup(list), b=structuredClone(a)
  b[10].starter=false;b[11].starter=true;b[9].name='New player'
  const c=comparePrivateLineups(a,b)
  assert.equal(c.common.length,14);assert.equal(c.commonXI.length,9);assert.equal(c.onlyA.length,1);assert.equal(c.onlyB.length,1)
})
test('keeps a null score separate from a real zero and excludes incomplete weeks',()=>{
  const teams=['A','B','C','D'];const t=score=>({score,card:'',lineup:[]})
  const data={version:1,teams,weeks:[{week:1,teams:[3,3,0,1].map(t)},{week:2,teams:[null,80,70,1].map(t)}]}
  assert.equal(validateArchive(data),true)
  const s=privateLeagueStandings(data,2)
  assert.deepEqual(s.map(({team,total,last3,wins})=>[team,total,last3,wins]),[['A',3,1,1],['B',3,1,1],['D',1,3,0],['C',0,4,0]])
})
test('guard before read and mutation, owner-only RLS with no insert and no shared caching',async()=>{
  const src=await Promise.all(['app/profile/takim-karsilastirma/page.js','app/profile/takim-karsilastirma/actions.js','supabase/migrations/20261209124500_private_league_archive.sql','next.config.mjs'].map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')))
  for(const code of src.slice(0,2)){
    assert.ok(code.indexOf('supabase.auth.getUser()')<code.indexOf("from('scout_private_league_archive')"))
    assert.match(code,/eq\('owner_id',user.id\)/)
  }
  assert.match(src[1],/eq\('revision',revision\)/)
  assert.match(src[2],/enable row level security/);assert.match(src[2],/auth\.uid\(\)\) = owner_id/)
  assert.doesNotMatch(src[2],/grant[^;]*insert[^;]*authenticated/)
  assert.match(src[3],/takim-karsilastirma.*private, no-store/)
})
