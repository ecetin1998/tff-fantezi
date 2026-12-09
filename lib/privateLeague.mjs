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
