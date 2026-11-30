import test from "node:test";
import assert from "node:assert/strict";
import {mh8CalculatedAdvancedLagAccepted as allow} from "../supabase/functions/model-refresh-control/mh8AdvancedLag.mjs";

function sample(){
 const activePlayers=Array.from({length:456},(_,i)=>({id:i+1}));
 const stats=activePlayers.map(p=>({player_id:p.id,through_gameweek:8,advanced_through_gameweek:7}));
 const teamStats=Array.from({length:18},(_,i)=>({team_id:i+1}));
 const matches=Array.from({length:9},(_,i)=>({match_id:317847+i,match_status:"Bitti",fantasy_closure:"KAPANDI"}));
 const weekly=activePlayers.map((p,i)=>{
   const played=i<286;
   const base=played?(i<118?3:2):0;
   const bonus=played?(i<37?3:i===37?2:0):0;
   return {player_id:p.id,minutes:played?90:0,points:base+bonus,
     base_points:base,bonus_points:bonus,is_final:true,source_kind:"independently_calculated_source_events"};
 });
 return {gameweek:8,activePlayers,stats,teamStats,matches,weekly};
}

test("exact MH8 derived closure permits one-week xG lag without mislabeling advanced data",()=>{
 const s=sample();
 assert.equal(s.weekly.reduce((sum,w)=>sum+w.points,0),803);
 assert.equal(s.weekly.reduce((sum,w)=>sum+w.bonus_points,0),113);
 assert.equal(allow(s),true);
 assert.equal(s.stats[0].advanced_through_gameweek,7);
 assert.equal(allow({...s,gameweek:7}),false);
 assert.equal(allow({...s,gameweek:9}),false);
});

test("reject incomplete closure, unofficial source or fabricated advanced freshness",()=>{
 const make=(change)=>{const s=sample();change(s);return allow(s)};
 assert.equal(make(s=>s.weekly[0].is_final=false),false);
 assert.equal(make(s=>s.weekly[0].source_kind="fresh_closed_actual"),false);
 assert.equal(make(s=>s.weekly[0].minutes=null),false);
 assert.equal(make(s=>s.weekly[0].bonus_points=4),false);
 assert.equal(make(s=>s.weekly[0].points+=1),false);
 assert.equal(make(s=>s.weekly[286].points=2),false);
 assert.equal(make(s=>s.stats[0].advanced_through_gameweek=6),false);
 assert.equal(make(s=>s.stats[0].advanced_through_gameweek=8),false);
 assert.equal(make(s=>s.matches[0].fantasy_closure="PUAN KONTROLÜ BEKLENİYOR"),false);
 assert.equal(make(s=>s.matches.pop()),false);
 assert.equal(make(s=>s.teamStats.pop()),false);
 assert.equal(make(s=>s.weekly.pop()),false);
 assert.equal(make(s=>s.activePlayers.pop()),false);
});

test("requires source-backed exact week8 bonus and scoring checksum",()=>{
 const s=sample();
 s.weekly[0].points+=1;
 s.weekly[0].base_points+=1;
 assert.equal(allow(s),false);
});


import {mh13OwnerApprovedAdvancedLagAccepted as allow13} from "../supabase/functions/model-refresh-control/mh8AdvancedLag.mjs";
function sample13(){
  const lag=[44,82,88,102,112,154,215,242,285,295,300,303,319,364,371,395,423,429,443,498,520,541,559,601,1372,1504,1540,1571,1605,1607];
  const box=[...lag.filter(id=>id!==498),...Array.from({length:290},(_,i)=>2000+i)];
  const tff=Array.from({length:49},(_,i)=>3000+i);
  const roster=[498,...Array.from({length:87},(_,i)=>4000+i)];
  const activePlayers=[...box,...tff,...roster].map(id=>({id}));
  const stats=activePlayers.map(p=>({player_id:p.id,through_gameweek:13,advanced_through_gameweek:lag.includes(p.id)?9:13}));
  const matches=Array.from({length:9},(_,i)=>({match_id:317892+i,match_status:"Bitti",fantasy_closure:"KAPANDI"}));
  const teamStats=Array.from({length:18},(_,i)=>({team_id:i+1}));
  const weekly=activePlayers.map((p,i)=>{
    const played=i<246||(i>=319&&i<348)||p.id===498;
    const base=played?(i<87?3:2):0;
    const bonus=played&&i<27?3:0;
    return {player_id:p.id,match_id:i>=319&&i<368?317900:317892+i%8,minutes:played?(p.id===498?1:90):0,points:base+bonus,base_points:base,bonus_points:bonus,is_final:true,
      source_kind:i<319?"mh13_owner_approved_highlightly_partial":i<368?"mh13_owner_approved_tff_reconciled":"mh13_owner_approved_roster_reconciled"};
  });
  return {gameweek:13,activePlayers,stats,teamStats,matches,weekly};
}
test("MH13 accepts bounded owner-approved advanced lag without altering source markers",()=>{
  const x=sample13();
  assert.equal(x.weekly.filter(w=>w.minutes>0).length,276);
  assert.equal(x.weekly.reduce((n,w)=>n+w.points,0),720);
  assert.equal(allow13(x),true);
  assert.equal(x.stats[0].advanced_through_gameweek,9);
  x.stats[0].advanced_through_gameweek=13;
  assert.equal(allow13(x),true);
});
test("MH13 rejects unauthorized lag, invalid source, score, fixture or finality",()=>{
  const bad=change=>{const x=sample13();change(x);assert.equal(allow13(x),false)};
  bad(x=>x.gameweek=14);
  bad(x=>x.stats.find(s=>s.player_id===2000).advanced_through_gameweek=12);
  bad(x=>x.stats[0].through_gameweek=12);
  bad(x=>x.weekly[0].is_final=false);
  bad(x=>x.weekly[0].match_id=317900);
  bad(x=>x.weekly[0].minutes=null);
  bad(x=>x.weekly[0].source_kind="fresh_closed_actual");
  bad(x=>x.weekly[0].base_points++);
  bad(x=>x.weekly[0].points++);
  bad(x=>x.weekly[319].match_id=317892);
  bad(x=>x.matches[0].fantasy_closure="AÇIK");
  bad(x=>x.weekly.find(w=>w.player_id===498).minutes=0);
  bad(x=>x.teamStats.pop());
});
