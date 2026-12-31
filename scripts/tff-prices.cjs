const {chromium}=require('playwright')
const fs=require('node:fs')
const teams=['Trabzonspor','Erzurumspor FK','Kasımpaşa','Kocaelispor','Amed Sportif Faaliyetler','Fenerbahçe','TÜMOSAN Konyaspor','Arca Çorum FK','Beşiktaş','Göztepe','Gençlerbirliği','Çaykur Rizespor','İstanbul Başakşehir','Corendon Alanyaspor','Samsunspor','Eyüpspor','Galatasaray','Gaziantep FK']
const origin='https://tfffantezilig.com'
async function scan(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage({locale:'tr-TR'})
  await p.goto(origin+'/istatistikler',{waitUntil:'domcontentloaded'})
  const next=p.getByRole('button',{name:'Sonraki',exact:true})
  const password=p.locator('input[type=password]:visible')
  await next.or(password).first().waitFor({timeout:30000})
  if(await password.isVisible()){
   if(!process.env.TFF_EMAIL||!process.env.TFF_PASSWORD)throw Error('TFF login required: configure TFF_EMAIL and TFF_PASSWORD')
   if(new URL(p.url()).origin!==origin)throw Error('Unexpected login origin')
   await p.locator('input[type=email]:visible').fill(process.env.TFF_EMAIL)
   await password.fill(process.env.TFF_PASSWORD)
   await password.press('Enter')
   await p.waitForURL(u=>u.origin===origin&&!u.pathname.startsWith('/giris'),{timeout:30000})
   await p.goto(origin+'/istatistikler',{waitUntil:'domcontentloaded'})
  }
  await next.waitFor({timeout:30000})
  let total=0,rows=[]
  for(let i=1;i<=100;i++){
   await p.waitForFunction(n=>document.body.innerText.includes('Önceki\n'+n+' / '),i,{timeout:15000})
   const body=await p.locator('body').innerText()
   const pages=Number(body.match(/Önceki\s*\d+\s*\/\s*(\d+)\s*Sonraki/)?.[1])
   if(!pages||pages>100||(total&&pages!==total))throw Error('Unstable pagination '+i)
   total=pages
   const matches=[...body.matchAll(/\n([^\n]+)\n\n([^\n]+)\n(DEF|KL|OS|FOR)\n\t₺([\d.,]+)m/g)]
   if(!matches.length||matches.length!==body.split('₺').length-1)throw Error('Invalid prices page '+i)
   for(const [,label,team,pos,v] of matches){
    const team_id=teams.indexOf(team.trim())+1,price=Number(v.replace(',','.'))
    if(!team_id||!(price>0))throw Error('Unmapped row page '+i)
    rows.push({team_id,label:label.trim(),pos:({KL:'GK',OS:'MID',FOR:'FWD',DEF:'DEF'})[pos],price})
   }
   if(i===pages)break
   await next.click()
  }
  if(new Set(rows.map(r=>r.team_id)).size!==18)throw Error('Incomplete clubs')
  console.log('Scanned',rows.length,'players',total,'pages')
  return rows
 }finally{await browser.close()}
}
async function main(){
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const rows=await scan()
   fs.writeFileSync('prices.json',JSON.stringify({rows}))
   return
  }catch(e){
   console.error('Scan',attempt,e.message.split('\n')[0])
   if(attempt===3||/login|origin|waitForURL|password/i.test(e.message))throw Error('TFF scan stopped')
   await new Promise(resolve=>setTimeout(resolve,15000*attempt))
  }
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
