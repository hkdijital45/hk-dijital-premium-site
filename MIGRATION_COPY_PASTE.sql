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


-- ════════════════════════════════════════════════════════════════════════════
-- BÖLÜM 2 — AI İçerik Stüdyosu × HK Content Studio Pro hibrit entegrasyonu (2026-12-08)
-- Aynı dosya: supabase/migrations/20261208_content_studio.sql. Bölüm 1 zaten uygulandıysa yeniden çalıştırmak güvenlidir (IF NOT EXISTS).
-- ════════════════════════════════════════════════════════════════════════════
-- HK Dijital — AI İçerik Stüdyosu × HK Content Studio Pro — Hibrit Bulut Entegrasyonu 1.0
-- YIKICI DEĞİL: yalnız yeni tablolar/fonksiyon/bucket ekler (IF NOT EXISTS). Mevcut hiçbir tabloya dokunmaz.
-- Tüm tablolarda RLS AÇIK ve HİÇ politika yok → anon/authenticated erişemez; yalnız sunucu (service_role) erişir.
-- Geri alma (yalnız bu özelliği kaldırmak isterseniz): dosyanın sonundaki ROLLBACK bölümüne bakın.

create extension if not exists pgcrypto;

-- ── Cihazlar (Mac üretim istasyonları) ──────────────────────────────────────────────
create table if not exists public.cs_devices (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  token_hash text not null unique,              -- SHA-256 (hex); belirteç asla saklanmaz
  platform text,
  app_version text,
  integration_version text,
  capabilities jsonb not null default '{}'::jsonb,
  status text not null default 'cevrimdisi' check (status in ('cevrimici','cevrimdisi','calisiyor','duraklatildi','iptal')),
  active_job_id uuid,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.cs_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  label text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  device_id uuid references public.cs_devices(id) on delete set null,
  attempts int not null default 0,
  created_by text,
  created_at timestamptz not null default now()
);

-- ── Projeler / işler ───────────────────────────────────────────────────────────────
create table if not exists public.cs_projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null,
  kind text not null default 'ozel' check (kind in ('ozel','hizli','aylik','revizyon','teslim')),
  status text not null default 'planlandi',
  settings jsonb not null default '{}'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  start_date date,
  end_date date,
  total_items int not null default 0,
  is_test boolean not null default false,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cs_projects_company_idx on public.cs_projects(company_id, created_at desc);

create table if not exists public.cs_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.cs_projects(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  kind text not null check (kind in ('uretim','revizyon','logo_revizyon','teslim_zip')),
  status text not null default 'beklemede' check (status in ('beklemede','atandi','calisiyor','saglayiciya_gonderildi','yukleniyor','tamamlandi','basarisiz','iptal','duraklatildi','manuel_inceleme')),
  priority int not null default 5 check (priority between 1 and 9),
  settings_snapshot jsonb not null,            -- iş oluşturulduğu andaki DEĞİŞMEZ ayar kopyası
  idempotency_key text not null unique,
  simulated boolean not null default false,    -- true: yalnız yerel şablon (yapay zekâ yok, maliyet yok)
  device_id uuid references public.cs_devices(id) on delete set null,
  lease_until timestamptz,
  attempt_count int not null default 0,
  provider_sent_at timestamptz,
  cancel_requested boolean not null default false,
  total int not null default 0,
  done int not null default 0,
  failed int not null default 0,
  progress_text text,
  prompt_text text,
  error text,
  source_image_id uuid,
  revision_id uuid,
  result jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists cs_jobs_queue_idx on public.cs_jobs(status, priority, created_at);
create index if not exists cs_jobs_company_idx on public.cs_jobs(company_id, created_at desc);
create index if not exists cs_jobs_device_idx on public.cs_jobs(device_id) where device_id is not null;

create table if not exists public.cs_job_attempts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cs_jobs(id) on delete cascade,
  device_id uuid references public.cs_devices(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  outcome text,
  error text
);
create index if not exists cs_job_attempts_job_idx on public.cs_job_attempts(job_id);

-- ── Marka hafızası (sürümlü) ──────────────────────────────────────────────────────
create table if not exists public.cs_brand_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,
  version int not null default 1,
  data jsonb not null default '{}'::jsonb,
  updated_source text not null default 'web' check (updated_source in ('web','masaustu')),
  updated_by text,
  updated_at timestamptz not null default now()
);
create table if not exists public.cs_brand_profile_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  version int not null,
  data jsonb not null,
  source text not null,
  note text,
  created_at timestamptz not null default now(),
  unique (company_id, version)
);

-- ── Dosyalar (logo / referans / ürün / teslim) ─────────────────────────────────────
create table if not exists public.cs_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('logo','referans','urun','teslim')),
  variant text,
  label text,
  storage_path text not null unique,
  sha256 text not null,
  mime text not null,
  bytes bigint not null,
  width int,
  height int,
  has_alpha boolean,
  created_by text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists cs_files_dedup_idx on public.cs_files(company_id, kind, sha256) where deleted_at is null;

-- ── Görseller ve sürümler ─────────────────────────────────────────────────────────
create table if not exists public.cs_images (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.cs_projects(id) on delete set null,
  job_id uuid references public.cs_jobs(id) on delete set null,
  local_asset_id text not null,                  -- masaüstündeki generated_assets.id
  code text,
  format text,
  category text,
  title text,
  planned_date date,
  approval text not null default 'bekliyor' check (approval in ('bekliyor','onaylandi','reddedildi','revizyon')),
  approval_version int not null default 0,
  current_version int not null default 1,
  qc_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, local_asset_id)
);
create index if not exists cs_images_filter_idx on public.cs_images(company_id, approval, created_at desc);
create index if not exists cs_images_project_idx on public.cs_images(project_id);

create table if not exists public.cs_image_versions (
  id uuid primary key default gen_random_uuid(),
  image_id uuid not null references public.cs_images(id) on delete cascade,
  version int not null,
  storage_path text not null,
  thumb_path text,
  sha256 text not null,
  width int, height int, bytes bigint,
  provider text,
  note text,
  sync_id text not null unique,                  -- değişmez senkron kimliği (çift kayıt önler)
  created_at timestamptz not null default now(),
  unique (image_id, version)
);

create table if not exists public.cs_revisions (
  id uuid primary key default gen_random_uuid(),
  image_id uuid not null references public.cs_images(id) on delete cascade,
  kind text not null check (kind in ('logo','yapay_zeka')),
  note text not null,
  params jsonb not null default '{}'::jsonb,
  status text not null default 'beklemede' check (status in ('beklemede','isleniyor','tamamlandi','basarisiz','iptal')),
  job_id uuid references public.cs_jobs(id) on delete set null,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists cs_revisions_image_idx on public.cs_revisions(image_id);

create table if not exists public.cs_qc_results (
  id uuid primary key default gen_random_uuid(),
  image_version_id uuid not null references public.cs_image_versions(id) on delete cascade,
  checks jsonb not null default '[]'::jsonb,
  summary text,
  manual_review boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists cs_qc_version_idx on public.cs_qc_results(image_version_id);

create table if not exists public.cs_approvals (
  id uuid primary key default gen_random_uuid(),
  image_id uuid not null references public.cs_images(id) on delete cascade,
  status text not null check (status in ('bekliyor','onaylandi','reddedildi','revizyon')),
  note text,
  source text not null check (source in ('web','masaustu')),
  sync_id text not null unique,
  actor text,
  created_at timestamptz not null default now()
);
create index if not exists cs_approvals_image_idx on public.cs_approvals(image_id, created_at desc);

-- ── Takvim (yalnız planlama; otomatik paylaşım YOK) ───────────────────────────────
create table if not exists public.cs_calendar_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  image_id uuid references public.cs_images(id) on delete set null,
  date date not null,
  time text,
  title text not null,
  category text,
  format text,
  status text not null default 'planlandi' check (status in ('planlandi','hazir','paylasildi_elle','iptal')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists cs_calendar_idx on public.cs_calendar_entries(company_id, date);

-- ── Senkron günlüğü / denetim / bildirim / ayarlar ─────────────────────────────────
create table if not exists public.cs_sync_log (
  id uuid primary key default gen_random_uuid(),
  device_id uuid references public.cs_devices(id) on delete set null,
  direction text not null check (direction in ('web_to_mac','mac_to_web')),
  entity text not null,
  entity_id text,
  sync_id text unique,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);
create table if not exists public.cs_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_type text not null check (actor_type in ('admin','cihaz','sistem')),
  actor_id text,
  action text not null,
  entity text,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cs_audit_idx on public.cs_audit_log(created_at desc);
create table if not exists public.cs_notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  title text not null,
  body text,
  entity text,
  entity_id text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cs_notifications_idx on public.cs_notifications(read_at, created_at desc);
create table if not exists public.cs_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ── RLS: açık, politika yok (yalnız service_role) ─────────────────────────────────
do $$ declare t text; begin
  foreach t in array array['cs_devices','cs_pairing_codes','cs_projects','cs_jobs','cs_job_attempts','cs_brand_profiles','cs_brand_profile_history','cs_files','cs_images','cs_image_versions','cs_revisions','cs_qc_results','cs_approvals','cs_calendar_entries','cs_sync_log','cs_audit_log','cs_notifications','cs_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ── Atomik iş alma (lease) ────────────────────────────────────────────────────────
-- Aynı iş iki cihaza verilmez (FOR UPDATE SKIP LOCKED). Süresi dolmuş lease'li 'atandi' işler yeniden alınabilir;
-- 'saglayiciya_gonderildi' durumundaki işler ASLA otomatik yeniden verilmez (yapay zekâ maliyeti tekrar edilmez).
create or replace function public.cs_claim_job(p_device uuid, p_lease_seconds int default 300)
returns setof public.cs_jobs
language plpgsql
set search_path = public
as $$
declare j public.cs_jobs;
begin
  select * into j from public.cs_jobs
   where cancel_requested = false
     and (status = 'beklemede' or (status = 'atandi' and lease_until < now()))
   order by priority asc, created_at asc
   for update skip locked
   limit 1;
  if not found then return; end if;
  update public.cs_jobs
     set status = 'atandi', device_id = p_device, lease_until = now() + make_interval(secs => p_lease_seconds),
         attempt_count = attempt_count + 1, updated_at = now()
   where id = j.id
  returning * into j;
  insert into public.cs_job_attempts(job_id, device_id) values (j.id, p_device);
  return next j;
end $$;
revoke all on function public.cs_claim_job(uuid, int) from public, anon, authenticated;

-- ── Özel depolama alanı (herkese açık DEĞİL; yalnız süreli imzalı URL) ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-studio', 'content-studio', false, 26214400, array['image/png','image/jpeg','image/webp','application/zip'])
on conflict (id) do nothing;

-- ROLLBACK (yalnız gerekirse, elle):
-- drop function if exists public.cs_claim_job(uuid,int);
-- drop table if exists public.cs_settings, public.cs_notifications, public.cs_audit_log, public.cs_sync_log, public.cs_calendar_entries,
--   public.cs_approvals, public.cs_qc_results, public.cs_revisions, public.cs_image_versions, public.cs_images, public.cs_files,
--   public.cs_brand_profile_history, public.cs_brand_profiles, public.cs_job_attempts, public.cs_jobs, public.cs_projects,
--   public.cs_pairing_codes, public.cs_devices;
