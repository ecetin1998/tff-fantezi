import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.0'
import {createClient} from 'npm:@supabase/supabase-js@2.89.0'
const issuer='https://token.actions.githubusercontent.com'
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'))
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405})
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||''
 const {payload:p}=await jwtVerify(token,keys,{issuer,audience:'flr-price-sync',algorithms:['RS256'],maxTokenAge:'5m'}).catch(()=>({payload:null}))
 const repo='ecetin1998/tff-fantezi'
 if(!p||p.repository!==repo||p.ref!=='refs/heads/main'||p.workflow_ref!==repo+'/.github/workflows/tff-price-sync.yml@refs/heads/main'||!['schedule','workflow_dispatch','push'].includes(String(p.event_name)))return new Response('Forbidden',{status:403})
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
 const body=await req.json()
 if(body.verify){
   const {data,error}=await db.from('scout_model_runs').select('id,generated_at').eq('gameweek',body.week).eq('is_current',true).eq('status','ready').eq('simulation_count',50000).single()
   return Response.json({published:!error&&data?.id!==body.base&&Date.parse(data?.generated_at)>Date.parse(body.since),id:data?.id})
 }
 if(!Array.isArray(body.rows)||body.rows.length>1500)return new Response('Bad snapshot',{status:400})
 const {data,error}=await db.rpc('flr_sync_prices_v1',{batch:body.rows,run_key_in:p.run_id+'-'+p.run_attempt})
 if(error)return Response.json({error:error.message},{status:409})
 return Response.json(data)
})