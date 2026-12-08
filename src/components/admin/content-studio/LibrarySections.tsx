"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
import { useEffect, useRef, useState } from "react";
import { trTime } from "@/lib/content-studio/shared";
import { api, Btn, Card, Empty, Field, inputCls, Notice, useApi } from "./ui";

const BRAND_TEXT: [string, string][] = [["slogan", "Slogan"], ["description", "Marka açıklaması"], ["tone", "İletişim tonu"], ["target_audience", "Hedef kitle"], ["products_text", "Ürünler"], ["services_text", "Hizmetler"], ["cta_preferences", "CTA tercihleri"], ["design_rules", "Tasarım kuralları"], ["differentiators", "Farklılaştırıcılar"], ["heading_font", "Başlık fontu"], ["body_font", "Metin fontu"]];
const BRAND_COLORS: [string, string][] = [["primary_color", "Ana renk"], ["secondary_colors", "İkincil renkler"], ["accent_colors", "Vurgu renkleri"], ["palette", "Palet"]];
const DEFAULT_KEYS: [string, string][] = [["style", "Stil"], ["quality", "Kalite (Standart / Premium / Maksimum kalite)"], ["diversity", "Çeşitlilik (Tutarlı … Maksimum yaratıcı çeşitlilik)"], ["logoPos", "Logo konumu"], ["logoSize", "Logo boyutu %"], ["textMode", "Metin tercihi"]];

export function BrandMemory({ companyId }: { companyId: string }) {
  const { data, error, reload } = useApi<any>(companyId ? `brand/${companyId}` : null, [companyId]);
  const [form, setForm] = useState<Record<string, any>>({}); const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(structuredClone(data.data ?? {})); }, [data]);
  if (!companyId) return <Notice>Marka hafızasını görmek için üstten müşteri seçin.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm">Yükleniyor…</p>;
  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
  const setDef = (k: string, v: any) => setForm(f => ({ ...f, defaults: { ...(f.defaults ?? {}), [k]: v } }));
  async function save() {
    setBusy(true); setMsg(null);
    try {
      const r = await api<any>(`brand/${companyId}`, { method: "PUT", body: { data: form, baseVersion: data.version } });
      if (r.ok === false) setMsg({ tone: "warn", text: `Çakışma: bu alanlar siz düzenlerken başka yerde (Mac veya başka kullanıcı) değişti: ${r.fields.join(", ")}. Sunucudaki sürüm v${r.serverVersion}. Sayfayı yenileyip değişikliğinizi tekrar uygulayın — sessiz ezme yapılmadı.` });
      else if (r.unchanged) setMsg({ tone: "ok", text: "Değişiklik yok." });
      else { setMsg({ tone: "ok", text: `Kaydedildi — v${r.version}. Değişen: ${r.changed.join(", ")}. Mac bir sonraki eşitlemede alır.` }); reload(); }
    } catch (e: any) { setMsg({ tone: "error", text: e.message }); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <Notice>Sürüm v{data.version}{data.updatedAt ? ` · son güncelleme ${trTime(data.updatedAt)} (${data.source === "masaustu" ? "Mac" : "web"})` : ""}. Boş bırakılan alan mevcut değeri SİLMEZ. Her iş, oluşturulduğu andaki ayarların değişmez bir kopyasıyla üretilir.</Notice>
      <Card title="Marka bilgileri">
        <div className="grid gap-3 sm:grid-cols-2">{BRAND_TEXT.map(([k, l]) => <Field key={k} label={l}><textarea rows={k.includes("font") || k === "slogan" || k === "tone" ? 1 : 3} className={inputCls} value={form[k] ?? ""} onChange={e => set(k, e.target.value)} maxLength={3000} /></Field>)}</div>
      </Card>
      <Card title="Renkler">
        <div className="grid gap-3 sm:grid-cols-2">{BRAND_COLORS.map(([k, l]) => (
          <Field key={k} label={l} hint="#RRGGBB, virgülle ayırın">
            <div className="flex items-center gap-2"><input className={inputCls} value={form[k] ?? ""} onChange={e => set(k, e.target.value)} placeholder="#107C73, #23D9CE" />
              <span className="flex gap-1">{String(form[k] ?? "").split(/[,\s]+/).filter(c => /^#[0-9a-f]{3,6}$/i.test(c)).slice(0, 6).map(c => <span key={c} title={c} className="h-6 w-6 rounded-full border" style={{ background: c }} />)}</span></div>
          </Field>
        ))}</div>
      </Card>
      <Card title="Üretim varsayılanları (Yeni Üretim'e otomatik yüklenir)">
        <div className="grid gap-3 sm:grid-cols-3">
          {DEFAULT_KEYS.map(([k, l]) => <Field key={k} label={l}><input className={inputCls} value={form.defaults?.[k] ?? ""} onChange={e => setDef(k, k === "logoSize" ? (e.target.value === "" ? undefined : Number(e.target.value)) : e.target.value)} /></Field>)}
          <Field label="CTA"><div className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={form.defaults?.noCta === true} onChange={e => setDef("noCta", e.target.checked)} id="bnocta" /><label htmlFor="bnocta">CTA kullanma</label></div></Field>
        </div>
      </Card>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Btn disabled={busy} onClick={save}>{busy ? "Kaydediliyor…" : "Marka hafızasını kaydet"}</Btn>
      <Card title="Sürüm geçmişi">
        {data.history.length ? <ul className="divide-y divide-[var(--admin-border)] text-sm">{data.history.map((h: any) => <li key={h.version} className="py-2">v{h.version} · {h.source === "masaustu" ? "Mac" : "web"} · {trTime(h.created_at)}<span className="block text-xs text-[var(--admin-text-muted)]">{h.note}</span></li>)}</ul> : <Empty>Geçmiş yok.</Empty>}
      </Card>
    </div>
  );
}

const KIND_TITLE: Record<string, string> = { logo: "Logo kütüphanesi", referans: "Referans kütüphanesi", urun: "Ürün kütüphanesi" };
export function FileLibrary({ companyId, kind }: { companyId: string; kind: "logo" | "referans" | "urun" }) {
  const { data, error, reload } = useApi<{ files: any[] }>(companyId ? `files?companyId=${companyId}&kind=${kind}` : null, [companyId, kind]);
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const [variant, setVariant] = useState(kind === "logo" ? "seffaf" : ""); const ref = useRef<HTMLInputElement>(null);
  if (!companyId) return <Notice>Dosyaları görmek için üstten müşteri seçin.</Notice>;
  async function upload(files: FileList | null) {
    if (!files?.length) return; setBusy(true); setMsg(null); const out: string[] = [];
    for (const f of Array.from(files).slice(0, 10)) {
      if (f.size > 4 * 1024 * 1024) { out.push(`${f.name}: 4 MB sınırını aşıyor`); continue; }
      const fd = new FormData(); fd.set("file", f); fd.set("companyId", companyId); fd.set("kind", kind); fd.set("label", f.name.slice(0, 120)); if (variant) fd.set("variant", variant);
      try { const r = await api<any>("files", { form: fd }); out.push(`${f.name}: ${r.duplicate ? "zaten vardı (aynı içerik, tekrar eklenmedi)" : "yüklendi"}${r.file?.has_alpha ? " · şeffaflık korunuyor" : ""}`); }
      catch (e: any) { out.push(`${f.name}: ${e.message}`); }
    }
    setMsg({ tone: out.some(x => /sınır|Yalnız|uyuşmuyor|desteklenmiyor|yapılamadı/.test(x)) ? "warn" : "ok", text: out.join(" · ") }); setBusy(false); if (ref.current) ref.current.value = ""; reload();
  }
  return (
    <Card title={KIND_TITLE[kind]} actions={<>
      {kind === "logo" && <select aria-label="Logo varyantı" className={inputCls} value={variant} onChange={e => setVariant(e.target.value)}><option value="seffaf">Şeffaf</option><option value="ana">Ana</option><option value="acik_zemin">Açık zemin</option><option value="koyu_zemin">Koyu zemin</option></select>}
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={e => upload(e.target.files)} />
      <Btn disabled={busy} onClick={() => ref.current?.click()}>{busy ? "Yükleniyor…" : "Dosya yükle"}</Btn></>}>
      <p className="mb-3 text-xs text-[var(--admin-text-muted)]">PNG, JPG/JPEG, WEBP · en fazla 4 MB · tür dosya içeriğinden doğrulanır · aynı dosya (SHA-256) iki kez eklenmez · özel depolama, bağlantılar 10 dk geçerli.</p>
      {msg && <div className="mb-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : data.files.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{data.files.map(f => (
          <figure key={f.id} className="overflow-hidden rounded-xl border border-[var(--admin-border)]">
            <div className="flex aspect-square items-center justify-center" style={{ background: f.has_alpha ? "repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 16px 16px" : "#f8fafc" }}>{f.url ? <img src={f.url} alt={f.label ?? ""} className="max-h-full max-w-full object-contain" loading="lazy" /> : <span className="text-xs">Önizleme yok</span>}</div>
            <figcaption className="p-2 text-xs"><b className="block truncate">{f.label ?? "—"}</b>{f.width}×{f.height} · {Math.round(f.bytes / 1024)} KB{f.variant ? ` · ${f.variant}` : ""}
              <button className="mt-1 block font-black text-rose-600" onClick={async () => { if (!confirm("Dosya kütüphaneden kaldırılsın mı? (Eski işlerin kopyaları etkilenmez)")) return; await api(`files/${f.id}`, { method: "DELETE" }); reload(); }}>Kaldır</button></figcaption>
          </figure>
        ))}</div>
      ) : <Empty>Henüz dosya yok.</Empty>}
    </Card>
  );
}
