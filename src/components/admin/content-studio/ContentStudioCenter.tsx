"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
// AI İçerik Stüdyosu — HK Admin modülü (18 alt menü). Üretim yetkili Mac'te (HK Content Studio Pro) yapılır.
import { useEffect, useState } from "react";
import { CS_SECTIONS, type CsSectionKey } from "@/lib/content-studio/shared";
import { api, CompanySelect, Notice, type Company } from "./ui";
import { Dashboard, NewProduction, Projects } from "./ProductionSections";
import { BrandMemory, FileLibrary } from "./LibrarySections";
import { Approvals, QualityControl, Queue, Revisions } from "./QueueSections";
import { Gallery } from "./GallerySection";
import { ContentCalendar, Deliveries, EngineStatus, StudioSettings } from "./OpsSections";

export function ContentStudioCenter({ initialLabel, fixedCompanyId }: { initialLabel?: string; fixedCompanyId?: string }) {
  const [key, setKey] = useState<CsSectionKey>(() => CS_SECTIONS.find(s => s.label === initialLabel)?.key ?? "panel");
  const [status, setStatus] = useState<{ ready: boolean; reason: string | null } | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyIdState] = useState(fixedCompanyId ?? "");
  const [openImage, setOpenImage] = useState<string | null>(null);
  useEffect(() => { api<any>("status").then(setStatus).catch(() => setStatus({ ready: false, reason: "hata" })); }, []);
  useEffect(() => { if (!fixedCompanyId) setCompanyIdState(localStorage.getItem("cs.company") ?? ""); }, [fixedCompanyId]);
  useEffect(() => { if (status?.ready) api<{ companies: Company[] }>("companies").then(r => setCompanies(r.companies)).catch(() => setCompanies([])); }, [status?.ready]);
  const setCompanyId = (v: string) => { if (fixedCompanyId) return; setCompanyIdState(v); try { localStorage.setItem("cs.company", v); } catch { /* */ } };
  const go = (k: string) => {
    const s = CS_SECTIONS.find(x => x.key === k); if (!s) return; setKey(s.key);
    if (!fixedCompanyId) window.history.replaceState(null, "", `/hk-admin/${s.slug}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const section = CS_SECTIONS.find(s => s.key === key)!;
  if (!status) return <p className="p-4 text-sm">AI İçerik Stüdyosu yükleniyor…</p>;
  if (!status.ready) return (
    <div className="space-y-3 p-1" data-testid="cs-migration-required">
      <h2 className="text-xl font-black text-[var(--admin-text-primary)]">AI İçerik Stüdyosu</h2>
      <Notice tone="warn">
        {status.reason === "migration_required"
          ? <>Veritabanı tabloları henüz oluşturulmadı; bu nedenle modül <b>kapalı</b> (özellik bayrağı). Yöneticinin depodaki <code>MIGRATION_COPY_PASTE.sql</code> dosyasının “BÖLÜM 2” kısmını Supabase SQL Editor'de çalıştırması gerekir. Migration yıkıcı değildir; yalnız yeni <code>cs_*</code> tabloları ve özel bir depolama alanı ekler.</>
          : status.reason === "yapilandirma" ? "Sunucu Supabase yapılandırması eksik." : "Durum alınamadı. Oturumunuzu ve yetkinizi kontrol edin."}
      </Notice>
    </div>
  );
  const needsCompany = ["marka", "logo", "referans", "urun"].includes(key);
  return (
    <div className="space-y-4" data-testid="content-studio">
      {!fixedCompanyId && <header className="rounded-3xl p-4 text-white sm:p-6" style={{ background: "linear-gradient(135deg,#0B1F3A 0%,#2B2F36 55%,#107C73 100%)" }}>
        <p className="text-xs font-black uppercase tracking-widest text-[#23D9CE]">AI İçerik Stüdyosu · Hibrit Entegrasyon 1.0</p>
        <h2 className="mt-1 text-2xl font-black">{section.label}</h2>
        <p className="mt-1 text-sm text-white/80">{section.description}</p>
      </header>}
      <nav aria-label="İçerik Stüdyosu alt menüleri" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
        {CS_SECTIONS.map(s => (
          <button key={s.key} onClick={() => go(s.key)} aria-current={s.key === key ? "page" : undefined}
            className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-black transition ${s.key === key ? "bg-[#107C73] text-white" : "border border-[var(--admin-border)] text-[var(--admin-text-primary)] hover:bg-[var(--admin-surface-soft)]"}`}>{s.label}</button>
        ))}
      </nav>
      {!fixedCompanyId && !["motor", "ayarlar", "revizyon", "qc"].includes(key) && (
        <div className="max-w-md"><CompanySelect companies={companies} value={companyId} onChange={setCompanyId} allowAll={!needsCompany && !["yeni", "hizli", "aylik"].includes(key)} /></div>
      )}
      {key === "panel" && <Dashboard go={go} />}
      {(key === "yeni" || key === "hizli" || key === "aylik") && <NewProduction key={key} mode={key} companies={companies} companyId={companyId} setCompanyId={setCompanyId} go={go} />}
      {key === "projeler" && <Projects companyId={companyId} />}
      {key === "marka" && <BrandMemory companyId={companyId} />}
      {key === "logo" && <FileLibrary companyId={companyId} kind="logo" />}
      {key === "referans" && <FileLibrary companyId={companyId} kind="referans" />}
      {key === "urun" && <FileLibrary companyId={companyId} kind="urun" />}
      {key === "kuyruk" && <Queue companyId={companyId} companies={companies} />}
      {key === "galeri" && <Gallery companyId={companyId} companies={companies} openId={openImage} setOpenId={setOpenImage} />}
      {key === "revizyon" && <Revisions />}
      {key === "qc" && <QualityControl />}
      {key === "takvim" && <ContentCalendar companyId={companyId} companies={companies} />}
      {key === "onay" && <Approvals companyId={companyId} onOpen={(id) => { setOpenImage(id); go("galeri"); }} />}
      {key === "teslim" && <Deliveries companyId={companyId} companies={companies} />}
      {key === "motor" && <EngineStatus />}
      {key === "ayarlar" && <StudioSettings />}
    </div>
  );
}

/** Müşteri 360 → “İçerik Stüdyosu” sekmesi: aynı modül, mevcut HK Admin müşteri kimliğine sabitlenmiş (yeni müşteri oluşturulmaz). */
export function CustomerContentStudioPanel({ companyId }: { companyId: string }) {
  return <div className="mt-5"><ContentStudioCenter initialLabel="Görsel Galerisi" fixedCompanyId={companyId} /></div>;
}
