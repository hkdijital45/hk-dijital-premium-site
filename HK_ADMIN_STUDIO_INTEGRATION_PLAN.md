# HK Admin × HK Content Studio Pro — Hibrit Entegrasyon 1.0 — Kısa Plan

## Faz A bulguları (doğrulanmış)
- HK Admin kodu: `~/Developer/hk-admin-main` (main ile aynı; read-only Studio API `4f21910`).
- MCP ile erişilebilen tek Supabase projesi (`yhawvnqjgnsxqeaqspnt`) **INACTIVE** ve 2026-07-22'de oluşturulmuş; canlı sitenin Supabase ortam değişkenleri 2026-05-29'da tanımlanmış → bu proje **canlı veritabanı değil**. Canlı veritabanına yetkili bir bağlantı yok → migration **uygulanamaz**, kullanıcıya `MIGRATION_COPY_PASTE.sql` olarak verilir.
- Masaüstünde salt okunur Studio belirteci hiç tanımlanmamış (sync_history: "Belirteç tanımlı değil").
- Vercel projesi: `hk-dijital-premium-site`; Supabase URL/anahtarları "sensitive" (okunamaz, okunmadı).

## Mimari
- **Bulut (HK Admin / Vercel):** yalnız durum, kuyruk, dosya meta verisi, imzalı URL'ler. Uzun iş yok.
- **Mac (Content Studio Pro):** gerçek üretim; mevcut motor + kuyruk + merkezi talimat oluşturucu (prompt.ts) kullanılır. Web yalnız ayar gönderir → çelişen talimat yok.
- **Kimlik:** admin oturumu (çerez + modül yetkisi `icerik-studyosu`) ≠ cihaz belirteci (`cs_devices.token_hash`, SHA-256, Keychain'de). Salt okunur `studio_api_tokens` yükseltilmez.
- **Özellik bayrağı:** sunucu, `cs_*` tabloları yoksa tüm uçlarda `migration_required` döner; arayüz "Migration bekleniyor" gösterir.
- **Kuyruk durumu:** `beklemede → atandi → calisiyor → (saglayiciya_gonderildi) → yukleniyor → tamamlandi | basarisiz | iptal | duraklatildi | manuel_inceleme`. Sağlayıcıya gönderilmiş iş otomatik yeniden çalıştırılmaz.
- **Atomik claim:** `cs_claim_job()` (FOR UPDATE SKIP LOCKED + lease).

## Fazlar
B şema+migration → C sunucu çekirdeği (saf modüller + test) → D cihaz API → E admin API → F web arayüzü (18 alt menü + müşteri sekmesi) → G masaüstü worker + Uzaktan Üretim Merkezi → H testler → I commit/push → J Vercel (migration yoksa bayrak kapalı) → K masaüstü build/kurulum → L rapor.
