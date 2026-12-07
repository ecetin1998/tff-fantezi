import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {savedSquadGroups} from '../lib/squadHistory.js'

test('shows the saved XI, captain and bench order using the selected historical week',()=>{
  const snapshot={gameweek:14,captain_id:1,members:[
    {player_id:1,bench_order:null},{player_id:4,bench_order:2},{player_id:2,bench_order:null,is_captain:true},
    {player_id:3,bench_order:1},{player_id:5,bench_order:3}
  ]}
  const players=new Map([
    [1,{full_name:'Mohamed Salah Hamed Mahrous Ghaly',position:'MID'}],[2,{short_label:'Kaleci',position:'GK'}],
    [3,{display_name:'Yedek',position:'FWD'}],[4,{full_name:'Savunmacı',position:'DEF'}]
  ])
  const points=new Map([
    ['14:1',{points:12,is_final:true}],['14:4',{points:0,is_final:true}],
    ['14:3',{points:10,is_final:false}],['15:3',{points:8,is_final:true}],
    ['15:5',{points:7,is_final:true}]
  ])
  const {starters,bench}=savedSquadGroups(snapshot,players,points)
  assert.deepEqual(starters.map(x=>[x.id,x.captain,x.points,x.position]),[[2,false,null,'KL'],[1,true,12,'OS']])
  assert.equal(starters[1].name,'Mohamed Salah Hamed Mahrous Ghaly')
  assert.deepEqual(bench.map(x=>[x.id,x.benchOrder,x.points]),[[3,1,null],[4,2,0],[5,3,null]])
  assert.equal(bench[2].name,'Oyuncu #5')
  assert.equal(snapshot.members[1].player_id,4)
})

test('preserves initial XI selection even when a bench player scored and the starter did not',()=>{
  const snapshot={gameweek:13,members:[{player_id:9,bench_order:null,is_captain:true},{player_id:10,bench_order:1}]}
  const groups=savedSquadGroups(snapshot,new Map(),new Map([
    ['13:9',{points:0,is_final:true}],['13:10',{points:16,is_final:true}]
  ]))
  assert.equal(groups.starters[0].id,9)
  assert.equal(groups.starters[0].captain,true)
  assert.equal(groups.bench[0].id,10)
  assert.equal(groups.bench[0].points,16)
  assert.deepEqual(savedSquadGroups({},new Map(),new Map()),{starters:[],bench:[]})
})

test('history is an expandable server read of the existing authenticated snapshot, not the editable squad',()=>{
  const page=readFileSync(new URL('../app/squad/page.js',import.meta.url),'utf8')
  const component=readFileSync(new URL('../components/SquadHistory.jsx',import.meta.url),'utf8')
  assert.match(page,/if\(!auth\.userId\)/)
  assert.match(page,/supabase\.rpc\('scout_my_squad_page'/)
  assert.match(page,/<SquadHistory snapshots=\{snapshotHistory\}/)
  assert.match(component,/<details[^>]*name="saved-squad-gameweeks"/)
  assert.match(component,/<summary/)
  assert.match(component,/Kayıtlı ilk 11/)
  assert.match(component,/Yedekler/)
  assert.doesNotMatch(component,/<form|use server|fetch\(/)
})
