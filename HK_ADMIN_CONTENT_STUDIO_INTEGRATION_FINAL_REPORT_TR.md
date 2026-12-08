# HK DİJİTAL — HK Admin × HK Content Studio Pro — Hibrit Bulut Entegrasyonu 1.0 — Final Raporu

Tarih: 08.12.2026 (Europe/Istanbul) · Masaüstü uygulama sürümü: **0.3.0** · Entegrasyon sürümü: **1.0**

---

## 1. Özet
HK Admin'e **AI İçerik Stüdyosu** modülü (18 alt menü) eklendi. HK Content Studio Pro'ya **HK Admin Uzaktan Üretim Merkezi** eklendi. Web'de oluşturulan işler, eşleştirilmiş Mac tarafından alınır, mevcut masaüstü üretim motoruyla üretilir ve sonuçlar web'e geri yüklenir.

Gerçek uygulama ile yerel test sunucusu arasında uçtan uca test yapıldı: **17/17 adım geçti**. 30 görsel üretildi; logo revizyonu, simüle revizyon, teslim ZIP, iki yönlü onay ve cihaz iptali denendi. **Yapay zekâ çağrısı 0, maliyet 0.**

**Bu entegrasyon canlıda henüz kullanılamaz.** Canlı Supabase migration'ı uygulanmadı. Canlı veritabanına erişimim yoktu (bkz. Bölüm 9). Migration uygulanana kadar modül özellik bayrağıyla kapalı kalır ve yalnız "migration gerekli" uyarısı gösterir.

## 2. Kapsam ve teslim edilenler
- **HK Admin:**
  - servis katmanı, yönetici API'si, cihaz API'si v1;
  - 18 alt menülü web arayüzü;
  - müşteri detayında "İçerik Stüdyosu" sekmesi;
  - Supabase migration;
  - birim ve uçtan uca testler.
- **HK Content Studio Pro:**
  - uzaktan üretim worker'ı (`src/lib/remote.ts`);
  - Rust komutları: eşleştirme, cihaz isteği, imzalı yükleme, LaunchAgent;
  - SQLite migration 005;
  - "Uzaktan Üretim Merkezi" ekranı;
  - sürüm 0.3.0;
  - testler.
- **Raporlar:** bu rapor iki depoda da var. Ayrıca `HK_ADMIN_STUDIO_INTEGRATION_PLAN.md` ve `~/Developer/HK-Rollback/HKINT_STATE.md` (kalıcı ilerleme dosyası).

## 3. Mimari
- **Web (Vercel, Next.js 16):** iş oluşturur, sıraya koyar, galeri, onay, takvim ve teslim yönetimini yapar. Uzun süren iş çalıştırmaz.
- **Supabase:**
  - kalıcı durum (cs_* tabloları);
  - özel `content-studio` deposu;
  - atomik iş alma fonksiyonu `cs_claim_job`.
- **Mac (Tauri):**
  - yalnız **giden** HTTPS bağlantısı kurar;
  - döngüsü: heartbeat → iptal listesi → aktif işi ilerletme → onay senkronu → iş alma;
  - üretim, logo uygulama ve ZIP işlemleri Mac'te yapılır.
- **Merkezi prompt üretimi:** tek merkez masaüstündeki prompt builder'dır. Web, yalnız beyaz listeli ayarları ve iş anlık kopyasını gönderir.

## 4. HK Admin — AI İçerik Stüdyosu (18 alt menü)
Alt menüler:
1. İçerik Kontrol Paneli
2. Yeni Üretim
3. Hızlı Görsel Üretimi
4. Aylık İçerik Planı
5. İçerik Projeleri
6. Marka Hafızası
7. Logo Kütüphanesi
8. Referans Kütüphanesi
9. Ürün Kütüphanesi
10. Üretim Kuyruğu
11. Görsel Galerisi
12. Revizyon Merkezi
13. Kalite Kontrol
14. İçerik Takvimi
15. Müşteri Onayları
16. Teslim Paketleri
17. Üretim Motoru Durumu
18. Stüdyo Ayarları

Teknik ayrıntılar:
- Rota: `/hk-admin/icerik-studyosu/[[...section]]`
- Gezinme grubu: "AI İçerik Stüdyosu"
- Modül yetkisi: `icerik-studyosu` (admin ve owner rollerine otomatik açık)
- Her alt menü gerçek API'ye bağlıdır. Sahte veya örnek veri gösterilmez.

## 5. Müşteri detayı sekmesi
Müşteri 360 penceresine "İçerik Stüdyosu" sekmesi eklendi. Sekme mevcut müşteri kimliğiyle sabitlenmiş stüdyo panelini açar.

Web'de **yeni müşteri oluşturulmaz**. Mac tarafında müşteri `hkadmin_id` ile eşlenir; yoksa yerelde bir kez oluşturulur.

## 6. Mobil kullanım (iPhone 13 Pro)
- Bütün düğmeler en az 44 px yüksekliğinde.
- Giriş alanlarında 16 px yazı kullanılıyor, iOS yakınlaştırma yapmıyor.
- Pencereler alttan açılan sayfa biçiminde ve güvenli alan boşluğuna uyuyor.
- Alt menü yatay kaydırılıyor.
- Galeri ızgarası duyarlı.

## 7. Marka renkleri
Lacivert `#0B1F3A`, antrasit `#2B2F36`, `#107C73`, `#23D9CE`, `#F5A000`. Hepsi `ui.tsx` içindeki `BRAND` sabitinde ve düğme varyantlarında kullanılıyor.

## 8. Yeni Üretim sihirbazı
- Temel ve gelişmiş ayarlar var.
- Her format için ayrı adet girilir: post, story, kare, carousel, reels, reklam.
- Marka varsayılanları otomatik yüklenir.
- Ayar değerleri masaüstü seçenekleriyle **birebir aynıdır**: "Standart / Premium / Maksimum kalite", "Otomatik konum" vb.
- Aylık hazır şablon: Günaydın 18 post, Yeni hafta 4 story, Hafta sonu 4 story, Pazar 4 story.
- Her işte idempotency anahtarı vardır; aynı istek tekrar gönderilirse ikinci iş oluşmaz.
- Maliyet notu açık yazılır.

## 9. Supabase şeması ve migration durumu
- **Dosyalar:**
  - `supabase/migrations/20261208_content_studio.sql`
  - aynı içerik `MIGRATION_COPY_PASTE.sql` içinde "BÖLÜM 2" olarak
- **İçerik:**
  - 20 tablo (cs_devices, cs_jobs, cs_images, …);
  - yabancı anahtarlar ve indeksler;
  - hash tekilleştirme indeksi;
  - RLS açık ama politika yok, yani yalnız sunucu erişebilir;
  - `cs_claim_job` fonksiyonu (`FOR UPDATE SKIP LOCKED`);
  - özel bucket: 25 MB sınırı, yalnız png/jpeg/webp/zip.
- **Doğrulama:** Gerçek PostgreSQL 17 üzerinde (PGlite) denendi.
  - Migration iki kez çalıştırılabilir (idempotent).
  - Öncelik sırasına uyuluyor.
  - Sağlayıcıya gönderilmiş iş yeniden alınmıyor.
  - Aynı idempotency anahtarı reddediliyor.
- **UYGULANMADI.** MCP ile görünen Supabase projesi (`yhawvnqjgnsxqeaqspnt`) INACTIVE durumda ve canlı ortam değişkenlerinden daha yeni bir proje. Canlı projeye erişimim yok. Canlı veritabanında işlem yapılmadı.
- **Uygulama adımları:**
  1. Supabase Dashboard'da canlı projeyi açın: SQL Editor → New query.
  2. `MIGRATION_COPY_PASTE.sql` dosyasındaki **BÖLÜM 2** bloğunu yapıştırıp çalıştırın.
  3. HK Admin'de "AI İçerik Stüdyosu"nu açın. Uyarı kaybolursa şema hazırdır.
- **Geri alma:** Dosyanın sonundaki yorum satırı hâlindeki ROLLBACK bölümünü kullanın. Yalnız cs_* tablolarını ve bucket'ı kaldırır; mevcut tablolara dokunmaz.

## 10. Özellik bayrağı
`ensureSchema` şemayı kontrol eder. `cs_settings` tablosu yoksa:
- yönetici API'si 503 döner ve "migration gerekli" der;
- arayüz `data-testid="cs-migration-required"` uyarısını gösterir.

Migration uygulanmadan yeni şemaya bağlı hiçbir özellik çalışmaz.

## 11. Marka hafızası (çift yönlü, sürümlü)
- İyimser kilit kullanılır: `baseVersion` ile sunucu sürümü uyuşmazsa ve aynı alanlar değişmişse **409 çakışma** döner, değişen alanlar listelenir ve sessizce üzerine yazılmaz.
- **Boş değer mevcut veriyi silmez.** Silme yalnız açık `clear` listesiyle, yalnız web'den yapılabilir.
- Her değişiklik `cs_brand_profile_history` tablosuna kaydedilir.
- Mac → web yönünde yalnız dolu alanlar gönderilir.
- Web → Mac yönünde yalnız yerelde **boş** olan alanlar doldurulur.

## 12. İş anlık kopyası
Her iş oluşturulurken ayarlar, marka verisi ve satırlar dondurulur (`settings_snapshot`, `Object.freeze`). Sonradan yapılan marka değişikliği çalışan işi etkilemez.

## 13. Dosya yükleme güvenliği
- Dosya türü uzantıdan değil **içerik baytlarından** belirlenir (PNG, JPEG, WEBP, ZIP). SVG, PHP ve HTML reddedilir.
- Boyut sınırı web'den 4 MB. Vercel'in 4,5 MB gövde sınırı nedeniyle bu kadar.
- SHA-256 ile tekilleştirme yapılır.
- Alfa kanalı algılanıyor ve korunuyor. E2E testinde Mac'e inen logo **PNG RGBA (renk türü 6)** olarak doğrulandı.
- `storagePath` path traversal girişimlerini reddeder.

## 14. Depolama
- Özel bucket kullanılır.
- Bütün erişim 10 dakikalık imzalı URL ile yapılır.
- Küçük resimler Mac'te üretilir (varsayılan 480 px).
- Orijinal dosya yükleme açılıp kapatılabilir.
- Dosya silme yumuşak silmedir: eski işlerin anlık kopyası bozulmaz.

## 15. Tauri masaüstü worker'ı
- Eşleştirme: 8 karakterlik, 10 dakika geçerli, tek kullanımlık kod; en fazla 5 deneme.
- Belirteç `hkd_…` biçiminde ve **Keychain'de** saklanır. JavaScript tarafına hiç dönmez.
- Heartbeat; lease süresi 300 sn ve heartbeat ile uzar.
- Eşzamanlılık **1**.
- İlerleme bildirimi, imzalı yükleme, revizyonlar, ZIP.
- İsteğe bağlı **LaunchAgent**: uygulamayı oturum açılışında arka planda başlatır. Başlat/durdur yapılabilir.
- Ekran: **Uzaktan Üretim Merkezi**. Kenar çubuğunda ayrıca "HK Admin Entegrasyonu 1.0" yazar.

## 16. Cihaz yönetimi
- Cihaz 120 saniye sinyal göndermezse çevrimdışı sayılır.
- Cihaz iptal edildiğinde:
  - sağlayıcıya gönderilmemiş işler kuyruğa döner;
  - gönderilmiş işler manuel incelemeye alınır.
- İptal edilen cihazın istekleri 401 alır ve worker kendini durdurur. Bu E2E'de doğrulandı.
- **Uzaktan kabuk, port açma, tünel ve genel komut çalıştırma yok.**

## 17. Kalıcı durum makinesi
- Durumlar: beklemede → atandi → calisiyor → saglayiciya_gonderildi → yukleniyor → tamamlandi / basarisiz / manuel_inceleme / iptal / duraklatildi.
- Geçişler `TRANSITIONS` tablosuyla doğrulanır.
- **Sağlayıcıya istek gönderildikten sonra yapay zekâ işi otomatik yeniden çalıştırılmaz.** Yeniden deneme için açık maliyet onayı gerekir.
- Yükleme denemeleri üretimden ayrıdır. Bir görsel 5 denemede yüklenemezse iş manuel incelemeye alınır ve üretim tekrarlanmaz.
- Yeniden başlatmada `recoveryAction` karar verir: başlat, izle, yükle ya da manuel.

## 18. Kuyruk eylemleri
Duraklat, devam ettir, başlat, iptal (bekleyen iş hemen, aktif iş istekle), yeniden dene (maliyet koruması altında), öncelik değiştir. İş ayrıntısında anlık kopya ve kullanılan prompt metni görünür.

## 19. Galeri
- Filtreler, sayfalama, çoklu seçim.
- Toplu onay ve red, ZIP talebi.
- Görüntüleyici:
  - yakınlaştırma;
  - önce/sonra kaydırıcısı;
  - sürüm listesi;
  - indirme;
  - logo veya yapay zekâ revizyon formu;
  - kalite kontrol sonucu;
  - onay geçmişi.

## 20. Zaman
Bütün zamanlar UTC olarak saklanır. Arayüzde Europe/Istanbul saatiyle gösterilir (`trTime`).

## 21. Revizyonlar
- **Logo revizyonu Mac'te yerel çalışır**, yapay zekâ kullanmaz. E2E'de yeni sürüm oluştu ve web'e geldi.
- Yapay zekâ revizyonu maliyet korumasına ve görsel başına revizyon sınırına (varsayılan 3) tabidir.

## 22. Onaylar (çift yönlü)
- Web → Mac ve Mac → web yönlerinde her kayıt `sync_id` taşır, bu yüzden aynı onay iki kez işlenmez.
- Yankı önleme için `remote_sync_seen` kullanılır.
- E2E sonucu: web'deki 6 onay ve red kaydı Mac'e uygulandı; Mac'te verilen 1 onay web'e geldi.

## 23. İçerik takvimi
Takvim **yalnız planlama** içindir. Otomatik paylaşım yapılmaz. Instagram/Facebook bağlantısı yok. "Elle paylaşıldı" işareti manuel konur. E2E'de 30 takvim kaydı oluştu.

## 24. Teslim paketleri
ZIP **Mac'te** hazırlanır ve imzalı URL ile yüklenir. Vercel'de uzun süren iş çalışmaz. E2E'de 3 görsellik ZIP yüklendi ve PK imzası doğrulandı.

## 25. Maliyet korumaları
- Varsayılan sınırlar: günlük 20, proje başına 60, görsel başına 3 revizyon.
- Varsayılan **maliyet onayı KAPALI**. Onay olmadan yapay zekâ işi web'de reddedilir.
- Mac tarafında ayrıca yerel maliyet onayı aranır. Onay yoksa iş manuel incelemeye alınır.
- Test işleri (`simulated`) her iki tarafta da yalnız yerel şablonla üretilir.
- **Bu çalışmada harcanan gerçek yapay zekâ bütçesi: 0.**

## 26. Güvenlik kontrolleri

| Risk | Önlem |
|---|---|
| XSS | React kaçışı kullanılıyor; `dangerouslySetInnerHTML` yok; SVG ve HTML yüklemesi reddediliyor. |
| CSRF | Yönetici API'sinde `sameOrigin` (Origin ve Host) kontrolü ve oturum çerezi gerekiyor. |
| SSRF | Sunucu kullanıcıdan URL almıyor. Mac yalnız `*.hkdijital.com.tr` adresine ve Supabase imzalı yükleme yoluna bağlanıyor; yönlendirmeler kapalı. |
| Enjeksiyon | PostgREST sütun adları beyaz listeyle doğrulanıyor, değerler kodlanıyor. Filtresiz güncelleme reddediliyor. |
| Path traversal | `storagePath` ve sunucuda yol sahipliği denetimi (`/<şirket>/<alan>/<iş8>-`). |
| Hız sınırı | Yönetici 240/dk; cihaz IP başına 300/dk, cihaz başına 180/dk; eşleştirme IP başına 10/dk. |
| Replay | Tek kullanımlık eşleştirme kodu, idempotency anahtarı, `sync_id` benzersizliği, sabit zamanlı karşılaştırma. |
| Nesne düzeyi yetki | Cihaz bir dosyayı ya da görseli yalnız kendisine atanmış aktif iş varsa indirebiliyor. |

- E2E için yerel sunucuya (`http://127.0.0.1`) izin **yalnız** uygulama `HK_E2E=1` ile açıldığında verilir. Normal kullanımda kapalıdır.
- Rapor ve günlüklerde gizli bilgi yok. Eşleştirme kodu çıktılarda maskelendi.

## 27. Sürümlü API
- Cihaz API'si: `/api/studio/v1/*` (pair, heartbeat, claim, approvals, jobs/:id/{progress, upload-url, images, finish}, files/:id, images/:id, brand/:id, me).
- Yönetici API'si: `/api/admin/content-studio/*`.
- **`/api/studio/ping` ve `/api/studio/customers` değiştirilmedi.**
- Mac `https://www.hkdijital.com.tr` adresini kullanır.

## 28. Bildirimler
Yalnız uygulama içi bildirim (`cs_notifications`) vardır. E-posta, SMS ve müşteriye otomatik mesaj gönderilmez.

## 29. Masaüstü SQLite migration
- `005_remote_worker.sql` yalnız yeni tablolar ekler: remote_jobs, remote_uploads, remote_files, remote_sync_seen. Mevcut verilere dokunmaz.
- Önce yedek alındı: `~/Developer/HK-Rollback/HKINT_pre_20261208_025030/`. Bu klasörde veritabanı, eski uygulama ve her iki deponun HEAD bilgisi var.
- E2E öncesinde ayrı bir anlık görüntü alındı. Testten sonra gerçek veritabanı bu görüntüden geri yüklendi ve test müşterisi klasörü silindi (bkz. Bölüm 31).

## 30. Testler

| Paket | Sonuç |
|---|---|
| HK Admin birim testleri (tüm depo) | 666 test: **661 geçti, 0 başarısız**, 5 atlandı (önceki taban 646 geçti). İçerik Stüdyosu: 15 test. |
| HK Admin `tsc --noEmit`, ESLint (değişen dosyalar) | Temiz |
| HK Admin `next build` | Başarılı (EXIT 0); yeni rotalar derlendi |
| Masaüstü vitest | **106/106** (önceki 98 + 8 yeni `remote.test.ts`) |
| Masaüstü `tsc` | Temiz |
| Rust `cargo test` | 4/4 |
| Masaüstü arayüz denetimleri (gerçek uygulama) | 63 kontrol. Önceki 59'a ek olarak 4 yeni Uzaktan Üretim kontrolü var. Sabit "v0.2.1" beklediği için sürüm yükseltmesinden sonra başarısız olan sürüm kontrolü `APP_VERSION`'dan okuyacak şekilde düzeltildi. Son derlemede **63/63 geçti**. |
| 30 görevlik simülasyon (birim) | 18 Günaydın + 4 Yeni hafta + 4 Hafta sonu + 4 Pazar = 30. Geçti. |
| **Gerçek uçtan uca test** | **17/17 geçti**, 223 sn, 204 istek, 65 imzalı yükleme, 0 yapay zekâ çağrısı |
| Hata senaryoları | Lease süresi dolunca devralma, sağlayıcıya gönderilmiş işin tekrar edilmemesi, iptal, çevrimdışı cihaz, maliyet reddi, yükleme yeniden denemesi, cihaz iptali (401). Geçti. |

E2E nasıl çalıştırılır:
1. `node --experimental-strip-types scripts/content-studio-e2e-server.ts 47811 rapor.json` komutunu çalıştırın. Sunucu gerçek servis katmanını bellek içi veritabanıyla kullanır ve yalnız 127.0.0.1'e bağlanır.
2. Ardından `open --env HK_E2E=1 "~/Applications/HK Content Studio Pro.app"` ile uygulamayı açın.

## 31. Kurulum (macOS)
- ARM64 derlemesi `~/Applications/HK Content Studio Pro.app` konumuna kuruldu (0.3.0).
- Eski 0.2.1 sürümü yedeklendi: `~/Developer/HK-Rollback/HKINT_pre_20261208_025030/app_v0.2.1/`.
- Uygulama açıldı.
- Geri dönmek için:
  1. Uygulamayı kapatın.
  2. Yedekteki `.app` dosyasını `~/Applications` klasörüne kopyalayın.
  3. Gerekirse yedekteki `hkstudio.db` dosyasını `~/Library/Application Support/tr.com.hkdijital.contentstudiopro/` klasörüne geri koyun.

## 32. Dağıtım (Git ve Vercel)
- **Masaüstü** (`hk-content-studio-pro`, özel depo): `main` dalına `feat: add secure HK Admin remote production worker and bidirectional sync` mesajıyla commit ve push yapıldı (force push yok).
- **HK Admin** (`hk-dijital-premium-site`): `studio/api-on-main` dalına `feat: integrate AI Content Studio management and secure remote production` mesajıyla commit ve push yapıldı. Bu dal Vercel **önizleme** dağıtımını tetikler.
- **Canlı (production) dağıtım YAPILMADI.** Koşul migration, ortam değişkenleri ve kimlik doğrulamanın hazır olmasıydı; migration uygulanmadığı için koşul sağlanmadı.
- Migration uygulandıktan sonraki adımlar:
  1. Önizlemede modülü doğrulayın.
  2. Dalı `main`'e birleştirin.
- **Uyarı:** `hk-dijital-premium-site` deposu GitHub'da **herkese açık** görünüyor. Eklenen kodda gizli bilgi yok ve mevcut düzeniniz zaten bu depodan dağıtım yapıyor. Yine de yönetici panelinin kaynak kodunun herkese açık olmasını istemiyorsanız depoyu özel yapmanızı öneririm.

## 33. Bilinen sınırlamalar ve sonraki adımlar
1. **Canlı Supabase migration'ı uygulanmadı.** Modül canlıda kapalı. Bölüm 9'daki adımlarla siz uygulamalısınız.
2. Canlı uçtan uca test (gerçek Supabase deposu ve gerçek www alan adı) migration'dan sonra yapılmalı. Yerel E2E aynı servis kodunu kullanıyor; ancak Supabase PostgREST, Storage ve RLS davranışı canlıda doğrulanmadı.
3. **Vision metin tanıma sınırı:** Logo yerleşimi ve kalite kontrolü için kullanılan macOS Vision metin algılaması stilize, çok küçük ya da düşük kontrastlı yazıları kaçırabilir. Bu durumda sistem "manuel inceleme" der. Kalite kontrol sonucu kesin değildir ve arayüz bunu açıkça yazar.
4. Web'den yükleme sınırı 4 MB (Vercel gövde sınırı). Daha büyük dosyalar Mac'ten eklenmeli.
5. Hız sınırı sunucu örneği başına bellekte tutulur. Birden çok Vercel örneğinde sınır yaklaşık uygulanır.
6. Masaüstünün eski salt okunur HK Admin belirteci (`/api/studio/customers`) bu Mac'te hiç tanımlanmamıştı. Yeni cihaz eşleştirmesi ondan bağımsız çalışır.
7. Gerçek yapay zekâ üretimi bu çalışmada bilinçli olarak denenmedi (bütçe 0). İlk gerçek yapay zekâ işi, Mac'teki maliyet onayı ve web'deki maliyet onayı birlikte açıkken küçük bir işle izlenerek denenmeli.

**Son doğrulama:** Masaüstü arayüz denetimleri 63/63, `next build` başarılı. Gerçek masaüstü veritabanı E2E'den sonra anlık görüntüden geri yüklendi; sayılar başlangıçla aynı (müşteri 2, görsel 35, sürüm 52, iş 38, proje 14) ve bütünlük denetimi "ok". E2E'nin ürettiği dosyalar silinmedi, `~/Developer/HK-Rollback/HKINT_e2e_snapshot_*/post_e2e/` klasörüne taşındı.
