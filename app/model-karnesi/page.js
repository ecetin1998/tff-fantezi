import {getPublicReport} from '@/lib/data'

export const dynamic='force-dynamic'
export const metadata={title:'Model karnesi',alternates:{canonical:'/model-karnesi'},description:'Kapanan her hafta için önerilen 11, kaptan puanı ve süre alan oyuncuların ortalama mutlak puan hatası.'}

export default async function ModelReport(){
  const rows=await getPublicReport()
  return <>
    <div className="section-title"><h1>Model karnesi</h1></div>
    <p>Maçlardan önce dondurulan tahminlerin bulunduğu tüm kapanmış haftalar gösterilir. İlk arşiv kaydı MH7’ye aittir.</p>
    <p>Ortalama mutlak hata, tahminle kesinleşmiş puan arasındaki farkın büyüklüğüdür. Yalnızca süre alan ve tahmini bulunan oyuncular hesaba katılır. Düşük değer daha iyidir.</p>
    {rows.length?<div className="card table-wrap"><table>
      <thead><tr><th>Hafta</th><th>Önerilen 11</th><th>Kaptan</th><th>Ortalama mutlak hata</th><th>Oyuncu</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.week}>
        <th scope="row">MH{r.week}</th><td>{r.xi??'—'}</td><td>{r.captain??'—'}</td>
        <td>{r.mae==null?'—':r.mae.toFixed(2).replace('.',',')}</td><td>{r.sample}</td>
      </tr>)}</tbody>
    </table></div>:<p>Henüz kapanmış hafta yok.</p>}
  </>
}
