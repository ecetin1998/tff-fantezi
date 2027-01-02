const fs=require('node:fs')
const assert=require('node:assert/strict')
assert.equal(fs.existsSync('proxy.js'),false,'Global proxy stays removed: auth is enforced by server routes/actions and this avoids OpenNext Node middleware bundling.')
assert.ok(fs.readFileSync('middleware.js','utf8').includes("matcher:['/backtest','/model-health',{source:'/:path*',has:[{type:'host',value:'www[.]fanteziligrehberi[.]com'}]}]"),'Early HTTP 404 must stay limited to the two admin routes')
console.log('proxyMatcher: global proxy removed')

 
// The Cloudflare adapter invokes this middleware even when its host matcher
// should not match. Exercise the actual function with minimal request/response
// and authentication mocks, independent of Next's matcher.
const vm=require('node:vm')
const source=fs.readFileSync('middleware.js','utf8')
  .replace(/^import .*$/gm,'')
  .replace('export async function middleware','async function middleware')
  .replace(/^export const config=.*$/m,'')
class ResponseMock {
  constructor(body,options={}){this.body=body;this.status=options.status||200;this.cookies={set(){}}}
  static next(){return new ResponseMock(null)}
  static redirect(url,status){const response=new ResponseMock(null,{status});response.location=url.href;return response}
}
let authReads=0
let user=null
let subscription=null
const middleware=vm.runInNewContext(source+'\nmiddleware',{
  URL,NextResponse:ResponseMock,SUPABASE_URL:'url',SUPABASE_PUBLISHABLE_KEY:'key',
  isAdmin:claims=>claims?.app_metadata?.role==='admin',
  createServerClient:()=>({
    auth:{getUser:async()=>{authReads++;return {data:{user}}}},
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:subscription})})})})
  })
})
const request=(path,host='fanteziligrehberi.com')=>({
  headers:{get:name=>name==='host'?host:null},
  nextUrl:new URL('https://'+host+path),
  cookies:{getAll:()=>[],set(){}}
})
;(async()=>{
  for(const path of ['/','/api/health','/api/scout-data?section=squads','/model-karnesi','/players/1']){
    assert.equal((await middleware(request(path))).status,200,path)
  }
  assert.equal(authReads,0,'Public routes never depend on admin authentication')
  for(const path of ['/backtest','/backtest/','/model-health']){
    assert.equal((await middleware(request(path))).status,404,path)
  }
  user={id:'user',app_metadata:{role:'member'}}
  subscription={plan:'pro',status:'active'}
  assert.equal((await middleware(request('/backtest'))).status,404)
  user={id:'admin',app_metadata:{role:'admin'}}
  assert.equal((await middleware(request('/backtest'))).status,200)
  assert.equal((await middleware(request('/model-health'))).status,200)
  const redirect=await middleware(request('/players/1?x=1','www.fanteziligrehberi.com'))
  assert.equal(redirect.status,301)
  assert.equal(redirect.location,'https://fanteziligrehberi.com/players/1?x=1')
  console.log('Cloudflare broad middleware invocation: public, admin and www routes passed')
})().catch(error=>{console.error(error);process.exitCode=1})
