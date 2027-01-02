# Üyelik duvarı için geçiş planı

2 Ocak 2027 • Karar bekleyen taslak. Bu dalda uygulama, migration veya yetki değişikliği yok.

## Doğrulanan durum

Canlı Supabase üzerinde salt okunur işlemde anon rolüyle 495 aktif tahmin, dokuz maç ve alternatif kadronun 11 as oyuncusu okunabildi. 2026-27 sezonunda 574 istatistik satırının 530’unda xG, 378’inde xA var. En az bir alanı dolu 531 ayrı oyuncu, ikisi birden dolu 377 oyuncu var. Bildirilen 451 sayısını aynı tanımla doğrulayamadım. Aktif oyuncularla sınırlanınca ikisi dolu sayı 375.

scout_match_predictions doğrudan anon erişimine kapalı. v_scout_match_predictions_public, v_forecast_player_cards_public, v_scout_backtest_players_public ve iki replay görünümü security_invoker=false. Bu görünümlerin izinleri ayrıca ele alınmalı. scout_player_projections ve scout_player_season_stats üzerinde tablo seviyesinde SELECT görünmese de sütun yetkileri var. Hem PUBLIC hem anon ve authenticated için tablo, sütun, görünüm ve RPC yetkileri birlikte incelenmeli.

lib/supabase/public.js kalıcı oturum kullanmayan ortak istemci. lib/data.js listeleri ve ayrıntıları bununla okuyor. Sayfalar veriyi kendi yükleyicilerinden alıyor. /players tüm aktif oyuncuları PlayersTable bileşenine geçiriyor ve 15 sınırı tarayıcıda uygulanıyor. /api/player-search en fazla sekiz sonuçla birlikte xFP veriyor. Bu iki yol da kapatılmalı.

## Hedef erişim

Aşağıdaki izinler sitede dönebilecek alanları tarif eder. Ham analiz kaynaklarına tarayıcıdan tek tek erişim verilmez. Ücretsiz üye ve Pro aynı authenticated veritabanı rolünü kullanır. Sunucu Pro durumunu geçerli abonelikten, yönetici rolünü doğrulanmış app_metadata üzerinden kontrol eder.

| Kaynak | Ziyaretçi | Ücretsiz üye | Pro ve yönetici |
| --- | --- | --- | --- |
| scout_players, scout_teams, scout_match_history, scout_team_season_stats | Tam ad, takım, mevki, fiyat, maç, gol, fikstür | Aynı | Ek analiz ayrı yüklenir |
| scout_player_weekly_points, scout_public_weekly_points | Kesinleşen puan özeti ve hafta puanları | Aynı | Aynı |
| v_forecast_model_run, scout_model_runs, v_scout_public_freshness | Yalnız yayındaki hafta ve güncelleme zamanı | Aynı | İç notlar yöneticide |
| v_forecast_player_cards_public, scout_player_projections | Oyuncu listesinde sabit ilk 15 temel tahmin, profilde tahmin yok | Güncel temel xFP ve oyuncu listesi | Yüzdelikler, 6+, rol ve dakika analizi |
| v_scout_match_predictions_public, scout_match_predictions | Tek öne çıkan maç | Dokuz maç | Tüm maçlar |
| scout_squad_recommendations, scout_squad_members | Önerilen 11’den üç oyuncu | Önerilen kadro | Tipik Puan 11 ve kartlı optimizasyon |
| scout_availability | Tam sayaç ve sekiz kayıt | Tam liste | Tam liste |
| scout_player_season_stats, v_scout_player_model_features, scout_team_tactical_profiles, scout_pro_* | Genel kimlik ve sonuçlar dışında kapalı | İleri alanlar kapalı | xG/xA, taktik, rol ve dakika |
| scout_backtest_weeks, v_scout_backtest_players_public, v_scout_replay_players_public, v_scout_replay_weeks_public | Yalnız toplu model karnesi | Aynı | Kendi yetkisine uygun oyuncu geçmişi, yönetim raporu sadece yönetici + Pro |
| scout_learning_log, scout_run_qa_results, scout_public_model_health | Kapalı | Kapalı | Yalnız yönetici + Pro |
| v_forecast_player_cards_internal, denetim ve hazırlık tabloları | Kapalı | Kapalı | Yalnız arka uç işleri |
| scout_subscriptions, kişisel kadro, özel lig, Draft | Kişisel veri yok | Oturum ve mevcut RLS ile kendi verisi ve yetkili oda | Aynı sahiplik kuralları |

## API ve bağımlılıklar

- app/api/scout-data/route.js içinde all, summary, players, matches, squads, availability, roles, weekly ve performance ayrı ayrı sınırlandırılmalı. all diğer bölümleri birleştirerek sınırı aşmamalı. lib/scoutFeed.js içindeki summary şu anda 35 oyuncu, tüm maçlar, iki kadro ve 50’ye kadar durum kaydı içeriyor. Varsayılan açık özet yalnız genel hafta bilgisi ve izinli önizleme olmalı.
- Önizleme kümesini önce sabitle. Filtre, takım, pozisyon, sıralama, limit, sayfa ve fields yalnız o küme üzerinde çalışsın. Arama kimlik ve fiyatla sınırlı kalsın. HTML, React sunucu verisi, JSON, ön yüklemeler ve istemciye gönderilen başlangıç verisi aynı sınırı kullansın.
- Anahtarlı /api/scout-data/summary ayrı uç nokta. Mevcut x-api-key zorunluluğu korunsun. Otomasyonlara sunucu tarafında ayrı, kapsamlı ve döndürülebilir anahtar verilsin. Anahtar tarayıcıya, URL’ye ve loglara yazılmasın. Anahtarsız performance yalnız toplu karne olsun.
- Doğrudan çağıran iş akışları .github/workflows/cloudflare-deploy.yml, mh12-tactical-one-time-release.yml, mh8-live-probe.yml ve verify-mh11-public-live-20261103.yml. Dördü de matches kullanıyor. Geçmiş işlerin dosyaları bu fazda temizlenmez.
- scripts/verify-published-gameweek.sh ve release-mh15-joint-v3.sh maç verisi okuyor. resume-mh17-495-candidate.sh ayrıca players ve squads kullanıyor. audit-responsive-routes.mjs summary okuyor. runtime-route-test.sh ile smoke.sh genel, filtreli ve anahtarlı yanıtları denetliyor. Tam sayım gereken aktif denetimler önce özel yola taşınmalı.
- Repo içinde sayfalardan doğrudan HTTP çağrısı bulunmadı. next.config.mjs yanıt politikası tanımlıyor. Harici tüketiciler yalnız kod taramasıyla dışlanamaz. Geçişten önce Cloudflare istek kayıtlarında bölüm ve istemci bazında kullanım doğrulanmalı.

## Geçiş sırası ve durma koşulları

1. Mevcut ACL, sütun izinleri, RLS, view tanımları, RPC EXECUTE ve varsayılan yetkileri kaydet. Kullanılan her SQL işlevi için canlı pg_get_functiondef karşılaştır. Aynı verilerle ziyaretçi, ücretsiz, Pro, yönetici ve otomasyon örnekleri al.
2. Ayrı server-only modül ve yalnız gerekli okuma işlevlerine erişen sunucu kimliği kur. Worker secret kullan. Tarayıcı istemcisi ve oturumlu RLS istemcisi ayrı kalsın. Kullanıcı adına yapılan yazma, abonelik, kadro ve özel lig işlemlerini ayrıcalıklı istemciye taşıma. Yetki hatasında kapalı kal.
3. Önizleme ortamında lib/data.js okumalarını kademeli taşı. Eski ve yeni sonuçları sunucuda sayı, hafta, kimlik ve izinli alan bazında karşılaştır. Hatalı veya eksik satırlarda geçişi durdur. Model hesabı, kilitler, donmuş tahminler, kesin puanlar ve elo değişmez.
4. Sayfa ve API çıkışlarını ortak izinli alan listelerinden üret. Üyeye özel önbellekleri private, no-store yap. Paylaşılan önbelleğe yalnız açık çıktı yaz. Eski all ve summary dahil önbellek anahtarlarını değiştir. Önce otomasyonları taşı, ardından sunucu sürümünü onayla yayınla ve eski CDN, Worker ve Next önbelleklerini temizle.
5. Ancak tüm sunucu okumaları yeni yoldan geçtikten sonra ayrı onayla migration uygula. PUBLIC, anon ve authenticated yetkilerini tablo, sütun, view ve RPC düzeyinde en aza indir. İzinli açık çıktılar için dar görünümler bırak. İstemciden ham tablo, view ve RPC kontrollerini tekrarla.
6. Kabul ölçütleri açık listede 15 oyuncu, 1 maç, 3 öneri, 8 durum satırı ve 0 alternatif kadro. Kimlik araması tahmin döndürmez. Ücretsiz ve Pro sonuçları matrise uyar. Pro isteğinin ardından aynı URL’de ziyaretçi yanıtına kilitli alan karışmaz. Tam sayı kontrolleri yetkili otomasyonda çalışır. Hata oranı ve eksik satır sayısı artarsa ilerleme durur.

## Geri dönüş

Yetki daraltılmadan önce hata olursa sunucu okuma anahtarını önceki sürüme çevir, çıktı sınırlarını koru. Daraltmadan sonra önce yeni yetkilerle çalışan son sunucu sürümüne dön. Gerekirse yalnız sunucu kimliğinin eksik okuma izinlerini kayıtlı durumdan geri yükle. Genel erişimi topluca açma. Etkilenen analizi geçici olarak kapat, önbellekleri tekrar temizle ve rol testlerini çalıştır. Verileri ve model koşularını geri yazma.
