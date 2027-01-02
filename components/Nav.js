import {isAdmin} from '@/lib/admin.mjs'
import {getRequestIdentity} from '@/lib/data'
import Link from 'next/link'
import {NavigationProvider,DesktopNavLinks,MobileBottomNav,MobileMenu} from '@/components/AppNavLinks'
import NavAccountControls from '@/components/NavAccountControls'
import GlobalPlayerSearch from '@/components/GlobalPlayerSearch'

const primary=[['/','Ana Sayfa'],['/players','Oyuncu Analizi'],['/points','Fantezi Puanları'],['/matches','Maç Tahminleri'],['/squads','Kadro Önerileri']]
const analysis=[['/teams','Takım Analizi'],['/availability','Sakatlık / Ceza Durumu'],['/roles','Rol & Dakika Takibi'],['/backtest','Model Performansı'],['/model-health','Model Sağlığı'],['/draft','Canlı Draft Odası'],['/sss','SSS & Rehber']]
const bottom=[['/','home','Ana sayfa'],['/players','players','Oyuncular'],['/squad','squad','Kadrom'],['/matches','matches','Maçlar']]

export default async function Nav(){
  const identity=await getRequestIdentity().catch(()=>null)
  const signedIn=Boolean(identity?.claimsData?.claims?.sub)
  const admin=signedIn&&isAdmin(identity.claimsData.claims)
  return <NavigationProvider>
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Fantezi Lig Rehberi">
        <svg aria-hidden="true" viewBox="0 0 240 96" width="96" height="39" style={{width:'clamp(64px, 19vw, 96px)',maxWidth:'100%',height:'auto'}}>
          <path fill="#165bf0" fillRule="evenodd" d="M2 92 37 18 103 10 94 29 53 34 48 45 84 40 75 59 39 64 28 88ZM79 81 112 9 139 6 116 56 153 51 143 72ZM149 71 180 2 214 0C250-2 240 33 215 41L235 60 202 64 187 46 177 68ZM195 29 206 28C216 27 221 16 211 17L200 18Z"/><path fill="#ff303b" d="M90 94 234 67 220 88Z"/>
        </svg>
        <span className="beta">DENEME</span>
      </Link>
      <DesktopNavLinks initialAdmin={admin} primary={primary} analysis={analysis}/>
      <div className="nav-actions">
        <GlobalPlayerSearch/>
        <Link href="/squad" className="my-team-btn">Kadrom</Link>
        <NavAccountControls initialSignedIn={signedIn}/>
        <MobileMenu initialSignedIn={signedIn} initialAdmin={admin} primary={primary} analysis={analysis}/>
      </div>
    </header>
    <MobileBottomNav items={bottom}/>
  </NavigationProvider>
}
