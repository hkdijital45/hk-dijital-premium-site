# Studio API (salt okunur) — HK Content Studio Pro

Bu dal yalnızca YENİ dosyalar ekler; mevcut kodu/şemayı değiştirmez.

- `GET /api/studio/ping` → `{ ok, readonly: true, version: 1 }`
- `GET /api/studio/customers` → `{ ok, count, customers: [...] }` (companies + customer_branding; yazma yok)
- Kimlik doğrulama: `Authorization: Bearer <belirteç>`; belirtecin SHA-256 özeti `studio_api_tokens` tablosunda aranır (RLS kilitli, service_role yalnızca sunucuda).
- Dakikada 60 istek sınırı (bellek içi). Belirteç iptal/süre sonu desteklenir.
- Dağıtım öncesi: `MIGRATION_COPY_PASTE.sql` elle çalıştırılmalı; dal merge/deploy edilmeden önce gözden geçirilmelidir.
