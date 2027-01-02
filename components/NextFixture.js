import {getNextFixture} from "@/lib/data"
export default async function NextFixture({teamId,fixtures=[]}){
  const next=await getNextFixture(teamId,fixtures)
  if(!next)return <p>Sıradaki maç bilgisi henüz yok.</p>
  const date=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(next.kickoff_at))
  return <p>Sıradaki maç • {next.opponent?.name||'—'} ({next.venue==='HOME'?'Ev':'Dep'}) • {date}</p>
}
