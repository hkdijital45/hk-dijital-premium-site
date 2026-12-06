-- HK Content Studio Pro — salt okunur Studio API belirteç tablosu
-- UYGULAMA: Supabase SQL Editor'e kopyalayıp YALNIZCA siz çalıştırın. Mevcut tablolara dokunmaz (yalnızca yeni bir tablo ekler).
-- Geri alma: DROP TABLE public.studio_api_tokens;

create extension if not exists pgcrypto;

create table if not exists public.studio_api_tokens (
  id uuid primary key default gen_random_uuid(),
  label text,
  token_hash text not null unique,          -- SHA-256 (hex). Belirtecin kendisi ASLA saklanmaz.
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz
);

-- RLS açık, HİÇ politika yok → anon/authenticated erişemez; yalnızca sunucu tarafı service_role okuyabilir.
alter table public.studio_api_tokens enable row level security;
revoke all on public.studio_api_tokens from anon, authenticated;

-- ── Belirteç üretme (bir kez çalıştırın; çıkan 'token' değerini kopyalayıp masaüstü uygulamasında
--    Hesaplar ve Entegrasyonlar > HK Admin alanına yapıştırın. Veritabanında yalnızca özeti kalır.) ──
-- with t as (select encode(gen_random_bytes(32), 'hex') as token)
-- insert into public.studio_api_tokens(label, token_hash, expires_at)
-- select 'HK Content Studio Pro', encode(digest(token, 'sha256'), 'hex'), now() + interval '180 days' from t
-- returning (select token from t) as token_gosterilen_tek_sefer;

-- İptal:  update public.studio_api_tokens set revoked_at = now() where label = 'HK Content Studio Pro';
