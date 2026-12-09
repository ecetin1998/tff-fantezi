export const privateLeaguePath = '/profile/takim-karsilastirma'
const adminproEmail = 'dummy.pro.20261001@example.com'
export const isPrivateLeagueOwner = user => Boolean(user?.id && user.email === adminproEmail)
export const toWeek = value => /^([1-9]|[12]\d|3[0-4])$/.test(String(value)) ? Number(value) : null
const places = new Set(['KL','DEF','OS','FOR'])
const playerKey = ({name,position}) => position + ':' + name.trim().normalize('NFC').toLocaleLowerCase('tr-TR')
export function parsePrivateLineup(raw) {
  const lines = String(raw).trim().split(/\r?\n/).filter(l=>l.trim())
  if (lines.length === 0 || lines.length === 1 && !lines[0]) return []
  if (lines.length !== 15) throw new Error('İlk 11 ve 4 yedek için 15 satır gir.')
  const roster = lines.map((line,i) => {
    const [name, position, captain = '', ...extra] = line.split('|').map(s=>s.trim())
    if (!name || name.length>100 || extra.length || !places.has(position) || !['','K','V'].includes(captain) || (i>=11 && captain)) {
      throw new Error(`Satır ${i+1}: Oyuncu | KL, DEF, OS veya FOR | isteğe bağlı K ya da V.`)
    }
    return {name,position,starter:i<11,captain}
  })
  if (new Set(roster.map(playerKey)).size!==15 || roster.filter(p=>p.captain==='K').length!==1 || roster.filter(p=>p.captain==='V').length>1) throw new Error('15 farklı oyuncu, 1 kaptan ve en fazla 1 vekil kaptan gir.')
  return roster
}
export function comparePrivateLineups(a=[], b=[]) {
  const bs = new Map(b.map(p=>[playerKey(p),p]))
  const as = new Set(a.map(playerKey))
  const common = a.filter(p=>bs.has(playerKey(p)))
  return {common, commonXI:common.filter(p=>p.starter&&bs.get(playerKey(p)).starter), onlyA:a.filter(p=>!bs.has(playerKey(p))),onlyB:b.filter(p=>!as.has(playerKey(p)))}
}
export function privateLeagueStandings(data, through=34) {
  const names=data.teams
  const complete=data.weeks.filter(w=>w.week<=through&&names.every((_,i)=>Number.isFinite(w.teams[i]?.score))).sort((a,b)=>a.week-b.week)
  const ranks=complete.map(w=>w.teams.map(t=>1+w.teams.filter(o=>o.score>t.score).length))
  const avg=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null
  const sums=names.map((_,i)=>complete.reduce((n,w)=>n+w.teams[i].score,0))
  return names.map((team,i)=>({team,i,total:sums[i],weeks:complete.length, wins:ranks.filter(r=>r[i]===1).length, last3:avg(ranks.slice(-3).map(r=>r[i])),last5:avg(ranks.slice(-5).map(r=>r[i]))})).sort((a,b)=>b.total-a.total||a.i-b.i)
}
export function validateArchive(data) {
  if (!data || data.version!==1 || !Array.isArray(data.teams) || data.teams.length!==4 || new Set(data.teams).size!==4 || !data.teams.every(n=>typeof n==='string'&&n.length>0&&n.length<=60) ||
    !Array.isArray(data.weeks) || data.weeks.length>34 || new Set(data.weeks.map(w=>w?.week)).size!==data.weeks.length) return false
  return data.weeks.every(w=>Number.isInteger(w?.week)&&toWeek(w.week)===w.week&&Array.isArray(w.teams)&&w.teams.length===4&&w.teams.every(t=>{
    if(!t || !(t.score===null||Number.isInteger(t.score)&&t.score>=-100&&t.score<=1000) || typeof t.card!=='string'||t.card.length>80 || !Array.isArray(t.lineup) || ![0,15].includes(t.lineup.length)) return false
    if(!t.lineup.length) return true
    return t.lineup.every((p,i)=>p&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=100&&places.has(p.position)&&p.starter===(i<11)&&['','K','V'].includes(p.captain)&& (i<11||!p.captain)) && new Set(t.lineup.map(playerKey)).size===15 && t.lineup.filter(p=>p.captain==='K').length===1 && t.lineup.filter(p=>p.captain==='V').length<=1
  }))
}

export function privateLeagueSeason(data, through=34) {
  const complete=data.weeks.filter(w=>w.week<=through&&w.teams.every(t=>Number.isFinite(t.score))).sort((a,b)=>a.week-b.week)
  const running=data.teams.map(()=>0)
  return complete.map(w=>{
    const scores=w.teams.map(t=>t.score), high=Math.max(...scores)
    return {week:w.week,scores,cards:w.teams.map(t=>t.card),leaders:data.teams.filter((_,i)=>scores[i]===high),
      ranks:scores.map(s=>1+scores.filter(other=>other>s).length),gap:high-Math.min(...scores),
      cumulative:scores.map((s,i)=>(running[i]+=s))}
  })
}

export function privateLeagueSelections(data,through=34) {
  const counts=new Map(), pairs=[]
  for(let a=0;a<4;a++) for(let b=a+1;b<4;b++) pairs.push({a,b,weeks:0,xi:0,squad:0})
  const coverage=[]
  for(const w of data.weeks.filter(w=>w.week<=through).sort((a,b)=>a.week-b.week)){
    coverage.push({week:w.week,counts:w.teams.map(t=>t.lineup.length)})
    for(const {lineup} of w.teams) for(const p of lineup){
      const key=p.name.trim().normalize('NFC').toLocaleLowerCase('tr-TR')
      const item=counts.get(key)??{name:p.name,xi:0,bench:0,captain:0,weeks:new Set()}
      item[p.starter?'xi':'bench']++
      if(p.captain==='K') item.captain++
      item.weeks.add(w.week)
      counts.set(key,item)
    }
    for(const pair of pairs){
      const a=w.teams[pair.a].lineup, b=w.teams[pair.b].lineup
      if(a.length!==15 || b.length!==15) continue
      const c=comparePrivateLineups(a,b)
      pair.weeks++; pair.xi+=c.commonXI.length; pair.squad+=c.common.length
    }
  }
  const players=[...counts.values()].map(p=>({...p,weeks:p.weeks.size,total:p.xi+p.bench})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'tr'))
  return {players,pairs,coverage}
}

export function validateMatchDetail(detail) {
  if(!detail||!Array.isArray(detail.fixtures)||detail.fixtures.length<1||detail.fixtures.length>10||
    !Array.isArray(detail.players)||detail.players.length<1||detail.players.length>60||
    !Array.isArray(detail.teams)||detail.teams.length!==4) return false
  const str=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max
  return detail.fixtures.every(f=>str(f?.name,120)&&str(f.date,12)&&str(f.time,8)) &&
    detail.players.every(p=>p&&Number.isInteger(p.match)&&p.match>=0&&p.match<detail.fixtures.length&&str(p.name,100)&&places.has(p.position)&&
      (p.score===null||Number.isInteger(p.score)&&p.score>=-100&&p.score<=100)) &&
    detail.teams.every(t=>Array.isArray(t)&&t.length===15&&new Set(t.map(e=>e?.player)).size===15&&t.every(e=>e&&Number.isInteger(e.player)&&e.player>=0&&e.player<detail.players.length&&str(e.label,50)&&[0,1,2,3,4].includes(e.factor)))
}

export function privateLeagueMatchScores(detail) {
  const sum=items=>items.length&&items.every(Number.isFinite)?items.reduce((a,b)=>a+b,0):null
  const accum=detail.teams.map(()=>null)
  const matches=detail.fixtures.map((fixture,i)=>{
    const teams=detail.teams.map(entries=>entries.filter(e=>detail.players[e.player].match===i).map(e=>({...e,...detail.players[e.player]})))
    const points=teams.map(entries=>sum(entries.filter(e=>e.factor).map(e=>e.score===null?null:e.score*e.factor)))
    const cumulative=points.map((p,t)=>p===null?accum[t]:(accum[t]=(accum[t]??0)+p))
    return {...fixture,teams,points,cumulative}
  })
  const totals=detail.teams.map(entries=>sum(entries.filter(e=>e.factor).map(e=>detail.players[e.player].score===null?null:detail.players[e.player].score*e.factor)))
  return {matches,totals}
}

export function matchRosterSnapshot(week) {
  return JSON.stringify(week.teams.map(t=>([t.card,t.lineup.map(p=>[p.name,p.position,p.starter,p.captain])])))
}
