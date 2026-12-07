import {playerLabel} from './playerPresentation.js'

const positions={GK:'KL',DEF:'DEF',MID:'OS',FWD:'FOR'}
const positionOrder=Object.keys(positions)

export function savedSquadGroups(snapshot,players,points){
  const rows=(Array.isArray(snapshot.members)?snapshot.members:[]).map(member=>{
    const id=Number(member.player_id)
    const player=players.get(id)
    const benchOrder=member.bench_order==null?null:Number(member.bench_order)
    const score=points.get(`${snapshot.gameweek}:${id}`)
    return {
      id,
      name:player?playerLabel(player):`Oyuncu #${id}`,
      position:positions[player?.position]||'—',
      positionOrder:positionOrder.includes(player?.position)?positionOrder.indexOf(player.position):positionOrder.length,
      benchOrder,
      captain:snapshot.captain_id==null?Boolean(member.is_captain):id===Number(snapshot.captain_id),
      points:score?.is_final===true&&score.points!=null?score.points:null,
    }
  })
  return {
    starters:rows.filter(row=>row.benchOrder===null).sort((a,b)=>a.positionOrder-b.positionOrder),
    bench:rows.filter(row=>row.benchOrder!==null).sort((a,b)=>a.benchOrder-b.benchOrder),
  }
}
