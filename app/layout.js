import './identity.css'
import './globals.css'
import { Inter, Poppins, Teko } from 'next/font/google'
import siteShell from '@/components/SiteShell.module.css'
import premiumViews from '@/components/PremiumViews.module.css'
import dataViews from '@/components/DataViews.module.css'
import managerCards from '@/components/ManagerCards.module.css'
import brandTheme from '@/components/BrandTheme.module.css'
import skyBlueTheme from '@/components/SkyBlueTheme.module.css'
import layoutAudit from '@/components/LayoutAudit.module.css'
import Nav from '@/components/Nav'
import JsonLd from '@/components/JsonLd'

const inter=Inter({subsets:['latin','latin-ext'],variable:'--flr-inter',display:'swap'})
const poppins=Poppins({weight:['600','700'],subsets:['latin','latin-ext'],variable:'--flr-poppins',display:'swap',preload:false})
const teko=Teko({weight:'500',subsets:['latin'],variable:'--flr-teko',display:'swap',preload:false})

const cssScopes=[inter.variable,poppins.variable,teko.variable,siteShell.scope,premiumViews.scope,dataViews.scope,managerCards.scope,brandTheme.scope,skyBlueTheme.scope,layoutAudit.scope].join(' ')

const siteUrl=process.env.NEXT_PUBLIC_SITE_URL||'https://fanteziligrehberi.com'
export const metadata={
  manifest:'/manifest.webmanifest',
  applicationName:'Fantezi Lig Rehberi',
  appleWebApp:{title:'FL Rehberi',capable:false},
  metadataBase:new URL(siteUrl),
  title:{default:'Fantezi Lig Rehberi',template:'%s | Fantezi Lig Rehberi'},
  description:'Fantezi Lig için haftalık kadro önerisi, kaptan adayları, oyuncu xFP tahminleri, maç olasılıkları ve sakatlık-ceza takibi.',
  openGraph:{
    images:[{url:'/flr-card-v1.jpg',width:1200,height:684,alt:'Fantezi Lig Rehberi — Veriyi oku. Kararı sen ver.'}],
    type:'website',
    locale:'tr_TR',
    siteName:'Fantezi Lig Rehberi',
    title:'Fantezi Lig Rehberi',
    description:'Süper Lig fantezi için oyuncu, maç ve kadro analizleri.',
    url:siteUrl,
  },
  twitter:{images:['/flr-card-v1.jpg'],card:'summary_large_image',title:'Fantezi Lig Rehberi',description:'Süper Lig fantezi analiz merkezi.'},
}
export const viewport={width:'device-width',initialScale:1,viewportFit:'cover'}
export const headers={
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'X-Content-Type-Options':'nosniff'
}
const siteJsonLd={
  '@context':'https://schema.org',
  '@graph':[
    {'@type':'WebSite','@id':siteUrl+'/#website',url:siteUrl,name:'Fantezi Lig Rehberi',inLanguage:'tr-TR',
      description:'Fantezi Lig için bağımsız oyuncu, maç ve kadro analiz platformu.',publisher:{'@id':siteUrl+'/#organization'}},
    {'@type':'Organization','@id':siteUrl+'/#organization',name:'Fantezi Lig Rehberi',url:siteUrl,logo:siteUrl+'/flr-512.png'},
  ],
}
export default function RootLayout({children}){return <html lang="tr" className={cssScopes}>
  <head>
    <link rel="icon" type="image/png" sizes="32x32" href="/flr-v2-32.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/flr-v2-192.png" />
    <link rel="icon" type="image/svg+xml" sizes="any" href="/flr-v3.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/flr-v2-apple.png" />
  </head>
  <body className={cssScopes}><JsonLd data={siteJsonLd}/><Nav/><main>{children}</main><footer><span>Fantezi Lig Rehberi • bağımsız analiz platformu</span><a href="/sss">SSS & Rehber</a><span>Resmî TFF ürünü değildir. Bahis, kumar veya şans oyunlarıyla bağlantılı değildir; yalnızca fantezi futbol ve istatistiksel analiz amaçlıdır.</span></footer></body></html>}
