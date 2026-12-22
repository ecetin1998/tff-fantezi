import {getRequestIdentity} from '@/lib/data'
import Link from 'next/link'
import {DesktopNavLinks,MobileBottomNav,MobileMenu} from '@/components/AppNavLinks'
import NavAccountControls from '@/components/NavAccountControls'
import GlobalPlayerSearch from '@/components/GlobalPlayerSearch'

const primary=[['/','Ana Sayfa'],['/players','Oyuncu Analizi'],['/points','Fantezi Puanları'],['/matches','Maç Tahminleri'],['/squads','Kadro Önerileri']]
const analysis=[['/teams','Takım Analizi'],['/availability','Sakatlık / Ceza Durumu'],['/roles','Rol & Dakika Takibi'],['/backtest','Model Performansı'],['/model-health','Model Sağlığı'],['/draft','Canlı Draft Odası'],['/sss','SSS & Rehber']]
const bottom=[['/','home','Ana'],['/players','players','Oyuncular'],['/matches','matches','Maçlar'],['/squads','recommendations','Öneriler'],['/squad','squad','Kadrom']]

export default async function Nav(){
  const identity=await getRequestIdentity().catch(()=>null)
  const signedIn=Boolean(identity?.claimsData?.claims?.sub)
  const admin=signedIn&&identity.claimsData.claims.email==='dummy.pro.20261001@example.com'
  return <>
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="brand-mark">FR</span>
        <span className="brand-copy"><b>Fantezi Lig Rehberi</b><small>Süper Lig analiz merkezi</small></span>
        <span className="beta">DENEME</span>
      </Link>
      <DesktopNavLinks initialAdmin={admin} primary={primary} analysis={analysis}/>
      <div className="nav-actions">
        <GlobalPlayerSearch/>
        <Link href="/squad" className="my-team-btn">Benim Kadrom</Link>
        <NavAccountControls initialSignedIn={signedIn}/>
        <MobileMenu initialSignedIn={signedIn} initialAdmin={admin} primary={primary} analysis={analysis}/>
      </div>
    </header>
    <MobileBottomNav items={bottom}/>
  </>
}
