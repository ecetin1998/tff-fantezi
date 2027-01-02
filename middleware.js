import {NextResponse} from 'next/server'
import {createServerClient} from '@supabase/ssr'
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '@/lib/config'
import {isAdmin} from '@/lib/admin.mjs'

// Reject before loading.js can stream an HTTP 200. Pages also check verified claims.
export async function middleware(request){
  if(request.headers.get('host')?.split(':')[0].toLowerCase()==='www.fanteziligrehberi.com'){
    const target=new URL('https://fanteziligrehberi.com')
    target.pathname=request.nextUrl.pathname
    target.search=request.nextUrl.search
    return NextResponse.redirect(target,301)
  }
  // OpenNext may invoke middleware for other routes despite the host matcher.
  // Fail closed only for admin pages; public pages and APIs must pass through.
  const pathname=request.nextUrl.pathname.replace(/\/+$/, '')
  if(pathname!=='/backtest'&&pathname!=='/model-health')return NextResponse.next()
  let response=NextResponse.next()
  const supabase=createServerClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll:changes=>{
        for(const {name,value} of changes)request.cookies.set(name,value)
        response=NextResponse.next({request:{headers:request.headers}})
        for(const {name,value,options} of changes){
          response.cookies.set(name,value,options)
        }
      }
    }
  })
  const {data:{user}}=await supabase.auth.getUser()
  if(isAdmin({sub:user?.id,app_metadata:user?.app_metadata})){
    const {data:sub}=await supabase.from('scout_subscriptions').select('plan,status,valid_until').eq('user_id',user.id).maybeSingle()
    if(sub?.plan==='pro'&&['active','trialing'].includes(sub.status)&&(!sub.valid_until||new Date(sub.valid_until)>new Date()))return response
  }
  return new NextResponse('404 — Sayfa bulunamadı',{status:404,headers:{'Cache-Control':'private, no-store','Content-Type':'text/plain; charset=utf-8'}})
}
export const config={matcher:['/backtest','/model-health',{source:'/:path*',has:[{type:'host',value:'www[.]fanteziligrehberi[.]com'}]}]}
