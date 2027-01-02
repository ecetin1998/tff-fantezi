import {test} from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { comparePrivateLineups, isPrivateLeagueOwner, parsePrivateLineup, privateLeagueStandings, toWeek, validateArchive } from '../lib/privateLeague.mjs'

const list=Array.from({length:15},(_,i)=>`Test ${i+1} | ${i===0?'KL':'OS'}${i===1?' | K':i===2?' | V':''}`).join('\n')
test('only the exact verified account identity can enter, never generic Pro or metadata',()=>{
  assert.equal(isPrivateLeagueOwner({id:'test',app_metadata:{private_league_owner:true}}),true)
  for(const user of [null,{app_metadata:{private_league_owner:true}},{id:'test',email:'someone@example.com',plan:'pro',user_metadata:{role:'adminpro'}},{id:'test',app_metadata:{role:'admin'},user_metadata:{private_league_owner:true}}]) assert.equal(isPrivateLeagueOwner(user),false)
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

test('season history keeps ties, high/low spread and cumulative points while skipping incomplete weeks',async()=>{
  const {privateLeagueSeason}=await import('../lib/privateLeague.mjs')
  const t=score=>({score,card:'X',lineup:[]})
  const data={teams:['A','B','C','D'],weeks:[{week:1,teams:[3,3,0,1].map(t)},{week:2,teams:[null,80,70,1].map(t)},{week:3,teams:[2,2,2,2].map(t)}]}
  const [first,last]=privateLeagueSeason(data)
  assert.deepEqual(first.leaders,['A','B']); assert.deepEqual(first.ranks,[1,1,4,3])
  assert.equal(first.gap,3)
  assert.deepEqual(last.cumulative,[5,5,2,3])
})

test('season roster analysis only compares complete squads and counts paid-off picks once per selection',async()=>{
  const {privateLeagueSelections}=await import('../lib/privateLeague.mjs')
  const lineup=parsePrivateLineup(list)
  const out=privateLeagueSelections({weeks:[{week:2,teams:[{lineup},{lineup},{lineup:[]},{lineup}]}]})
  assert.deepEqual(out.coverage,[{week:2,counts:[15,15,0,15]}])
  assert.deepEqual(out.pairs[0],{a:0,b:1,weeks:1,xi:11,squad:15})
  const pick=out.players.find(p=>p.name==='Test 2')
  assert.deepEqual([pick.total,pick.xi,pick.bench,pick.weeks,pick.captain],[3,3,0,1,3])
})

test('match breakdown respects original card factors, distinguish no contribution and zero and guards missing points',async()=>{
  const {privateLeagueMatchScores,validateMatchDetail}=await import('../lib/privateLeague.mjs')
  const fixtures=[{date:'01.01.2026',time:'20:00',name:'A – B'},{date:'02.01.2026',time:'20:00',name:'C – D'}]
  const players=Array.from({length:15},(_,i)=>({match:i===0?1:0,name:'Test '+i,position:'OS',score:i===0?0:2}))
  const entry=players.map((_,player)=>({player,label:'As',factor:player===1?3:player>10?0:1}))
  const detail={fixtures,players,teams:[entry,entry,entry,entry]}
  assert.ok(validateMatchDetail(detail))
  const {matches,totals}=privateLeagueMatchScores(detail)
  assert.deepEqual(totals,[24,24,24,24])
  assert.deepEqual(matches[1].points,[0,0,0,0])
  assert.deepEqual(matches[1].cumulative,[24,24,24,24])
  players[0].score=null
  assert.deepEqual(privateLeagueMatchScores(detail).totals,[null,null,null,null])
})

test('admin pages require both verified admin role and Pro',async()=>{
  const {isAdmin}=await import('../lib/admin.mjs')
  for(const claims of [null,{sub:'x',user_metadata:{role:'admin'}},{app_metadata:{role:'admin'}},{sub:'x',app_metadata:{private_league_owner:true}}]) assert.equal(isAdmin(claims),false)
  assert.equal(isAdmin({sub:'x',app_metadata:{role:'admin'}}),true)
  for(const page of ['backtest','model-health']){
    const source=await readFile('app/'+page+'/page.js','utf8')
    assert.ok(source.includes("if(!auth.admin||auth.plan!=='pro')notFound()"))
  }
})
