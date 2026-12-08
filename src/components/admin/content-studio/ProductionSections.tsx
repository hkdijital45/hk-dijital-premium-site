"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
import { useEffect, useMemo, useState } from "react";
import { ENUMS, FORMAT_KEYS, FORMAT_LABELS, JOB_KIND_LABEL, trTime } from "@/lib/content-studio/shared";
import { api, Badge, Btn, Card, CompanySelect, Empty, Field, inputCls, Notice, Stat, useApi, BRAND, type Company } from "./ui";

type Row = { name: string; posts: number; squares: number; carousels: number; stories: number; reels: number; ads: number; variations: number; instruction: string };
const emptyRow = (name = ""): Row => ({ name, posts: 0, squares: 0, carousels: 0, stories: 0, reels: 0, ads: 0, variations: 1, instruction: "" });
const rowTotal = (r: Row) => FORMAT_KEYS.reduce((s, k) => s + (Number(r[k]) || 0), 0) * Math.max(1, r.variations || 1);
const LBL: Record<string, Record<string, string>> = {
  model: { auto: "Mac'teki varsayılan yöntem", local_template: "Yerel şablon (yapay zekâ DEĞİL, maliyetsiz)", chatgpt_codex: "ChatGPT Images (Codex — abonelik limitinden düşer)", manual_package: "Proje paketi (elle üretim)" },
};
const Select = ({ k, value, onChange }: { k: string; value: any; onChange: (v: string) => void }) => (
  <select className={inputCls} value={value ?? ""} onChange={e => onChange(e.target.value)}>
    <option value="">Marka varsayılanı</option>
    {ENUMS[k].map(v => <option key={v} value={v}>{LBL[k]?.[v] ?? v}</option>)}
  </select>
);

export function Dashboard({ go }: { go: (k: string) => void }) {
  const { data, error, reload } = useApi<any>("overview");
  useEffect(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-[var(--admin-text-muted)]">Yükleniyor…</p>;
  const j = data.jobsByStatus as Record<string, number>, a = data.imagesByApproval as Record<string, number>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sıradaki iş" value={j.beklemede ?? 0} />
        <Stat label="Üretilen / aktif" value={(j.atandi ?? 0) + (j.calisiyor ?? 0) + (j.saglayiciya_gonderildi ?? 0) + (j.yukleniyor ?? 0)} tone={BRAND.aqua} />
        <Stat label="Onay bekleyen görsel" value={a.bekliyor ?? 0} tone={BRAND.amber} />
        <Stat label="Çevrimiçi Mac" value={`${data.onlineDevices}/${data.devices.length}`} tone={data.onlineDevices ? BRAND.teal : "#9ca3af"} />
      </div>
      {!data.onlineDevices && <Notice tone="warn">Çevrimiçi üretim Mac'i yok. İşler kuyrukta bekler; Mac açılıp HK Content Studio Pro'da “Uzaktan Üretim Merkezi” çalıştığında otomatik alınır. (Çevrimdışı sayılma: {data.offlineAfterSeconds} sn heartbeat yok.)</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Son işler" actions={<Btn variant="ghost" onClick={() => go("kuyruk")}>Kuyruğa git</Btn>}>
          {data.recentJobs.length ? <ul className="divide-y divide-[var(--admin-border)]">{data.recentJobs.map((x: any) => <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="min-w-0 truncate">{JOB_KIND_LABEL[x.kind]} · {x.done}/{x.total}{x.simulated ? " · test" : ""}<span className="block text-xs text-[var(--admin-text-muted)]">{trTime(x.created_at)}</span></span><Badge s={x.status} /></li>)}</ul> : <Empty>Henüz iş yok. “Yeni Üretim” ile başlayın.</Empty>}
        </Card>
        <Card title="Bildirimler (uygulama içi)">
          {data.notifications.length ? <ul className="space-y-2">{data.notifications.map((n: any) => <li key={n.id} className={`rounded-xl border border-[var(--admin-border)] p-3 text-sm ${n.read_at ? "opacity-60" : ""}`}><b>{n.title}</b><span className="block text-[var(--admin-text-secondary)]">{n.body}</span><span className="text-xs text-[var(--admin-text-muted)]">{trTime(n.created_at)}</span></li>)}</ul> : <Empty>Bildirim yok.</Empty>}
          {data.notifications.some((n: any) => !n.read_at) && <div className="mt-3"><Btn variant="ghost" onClick={async () => { await api("notifications", { body: { ids: data.notifications.filter((n: any) => !n.read_at).map((n: any) => n.id) } }); reload(); }}>Tümünü okundu say</Btn></div>}
        </Card>
      </div>
      <Card title="Bugünkü yapay zekâ kullanımı (tahmini)">
        <p className="text-sm text-[var(--admin-text-secondary)]">Bugün oluşturulan yapay zekâ işlerindeki görsel sayısı: <b>{data.aiUsedToday}</b> / günlük sınır <b>{data.limits.dailyMax}</b>. Maliyet onayı: <b>{data.limits.costAck ? "verildi" : "verilmedi"}</b>. Kesin sayaç Mac'tedir; ChatGPT aboneliğinizdeki ek kredi ayarlarını bu sistem denetleyemez.</p>
      </Card>
    </div>
  );
}

export function NewProduction({ mode, companies, companyId, setCompanyId, go }: { mode: "yeni" | "hizli" | "aylik"; companies: Company[]; companyId: string; setCompanyId: (v: string) => void; go: (k: string) => void }) {
  const today = new Date(); const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 0)).toISOString().slice(0, 10);
  const initialRows = mode === "aylik" ? [{ ...emptyRow("Günaydın"), posts: 18 }, { ...emptyRow("Yeni hafta"), stories: 4 }, { ...emptyRow("Hafta sonu"), posts: 4 }, { ...emptyRow("Pazar"), posts: 4 }] : mode === "hizli" ? [{ ...emptyRow("Hızlı görsel"), posts: 1 }] : [emptyRow("")];
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [brandInfo, setBrandInfo] = useState<string>("");
  const [name, setName] = useState(""); const [start, setStart] = useState(mode === "aylik" ? monthStart : ""); const [end, setEnd] = useState(mode === "aylik" ? monthEnd : "");
  const [simulated, setSimulated] = useState(false); const [priority, setPriority] = useState(5);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const [idem, setIdem] = useState(() => crypto.randomUUID());
  useEffect(() => {
    setBrandInfo(""); if (!companyId) return;
    api<any>(`brand/${companyId}`).then(b => { const d = b.data?.defaults ?? {}; setSettings(s => ({ ...d, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== "" && v != null)) })); setBrandInfo(b.version ? `Marka hafızası v${b.version} yüklendi (${Object.keys(d).length} varsayılan ayar).` : "Bu müşteri için web'de marka hafızası yok; Mac'teki yerel marka hafızası kullanılır."); }).catch(e => setBrandInfo(e.message));
  }, [companyId]);
  const total = useMemo(() => rows.reduce((s, r) => s + (r.name.trim() ? rowTotal(r) : 0), 0), [rows]);
  const set = (k: string, v: any) => setSettings(s => ({ ...s, [k]: v }));
  const upd = (i: number, p: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const usesAi = !simulated && settings.model !== "local_template";
  async function submit(startNow: boolean) {
    if (!companyId) return setMsg({ tone: "error", text: "Müşteri seçin." });
    if (!total) return setMsg({ tone: "error", text: "En az bir kategori ve format adedi girin." });
    setBusy(true); setMsg(null);
    try {
      const r = await api<any>("projects", { body: { companyId, kind: mode === "yeni" ? "ozel" : mode, name, rows, settings, startDate: start || null, endDate: end || null, simulated, start: startNow, priority, idempotencyKey: idem } });
      setMsg({ tone: "ok", text: `${r.duplicate ? "Bu istek zaten oluşturulmuştu (çift kayıt engellendi)." : "Proje oluşturuldu"} — ${r.job.total} görsel ${startNow ? "kuyruğa alındı; çevrimiçi Mac sırayla üretir." : "duraklatılmış olarak kaydedildi."} ${r.costNote ?? ""}` });
      setIdem(crypto.randomUUID());
    } catch (e: any) { setMsg({ tone: "error", text: e.message }); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <Card title={mode === "aylik" ? "Aylık içerik planı" : mode === "hizli" ? "Hızlı görsel üretimi" : "Yeni üretim sihirbazı"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Müşteri (HK Admin kaydı)"><CompanySelect companies={companies} value={companyId} onChange={setCompanyId} /></Field>
          <Field label="Proje adı"><input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Boş bırakılırsa otomatik" maxLength={120} /></Field>
          {mode !== "hizli" && <><Field label="Başlangıç"><input type="date" className={inputCls} value={start} onChange={e => setStart(e.target.value)} /></Field><Field label="Bitiş"><input type="date" className={inputCls} value={end} onChange={e => setEnd(e.target.value)} /></Field></>}
        </div>
        {brandInfo && <p className="mt-2 text-xs text-[var(--admin-text-muted)]">{brandInfo}</p>}
      </Card>
      <Card title="Kategoriler ve format adetleri" actions={mode !== "hizli" ? <Btn variant="ghost" onClick={() => setRows(r => [...r, emptyRow("")])}>+ Kategori</Btn> : undefined}>
        <div className="space-y-3">
          {rows.map((r, i) => (
            <div key={i} className="rounded-xl border border-[var(--admin-border)] p-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <input aria-label="Kategori adı" className={inputCls} value={r.name} onChange={e => upd(i, { name: e.target.value })} placeholder="Kategori (ör. Günaydın)" maxLength={80} />
                {rows.length > 1 && <Btn variant="ghost" onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}>Kaldır</Btn>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {FORMAT_KEYS.map(k => <Field key={k} label={FORMAT_LABELS[k]}><input type="number" inputMode="numeric" min={0} max={60} className={inputCls} value={r[k]} onChange={e => upd(i, { [k]: Math.max(0, Math.min(60, Number(e.target.value) || 0)) } as any)} /></Field>)}
                <Field label="Varyasyon"><input type="number" inputMode="numeric" min={1} max={4} className={inputCls} value={r.variations} onChange={e => upd(i, { variations: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })} /></Field>
              </div>
              <textarea aria-label="Kategori talimatı" className={`${inputCls} mt-2`} rows={2} value={r.instruction} onChange={e => upd(i, { instruction: e.target.value })} placeholder="Bu kategoriye özel not (isteğe bağlı)" maxLength={1500} />
              <p className="mt-1 text-xs text-[var(--admin-text-muted)]">Bu satır: {rowTotal(r)} görsel</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-black text-[var(--admin-text-primary)]" data-testid="cs-total">Toplam: {total} görsel</p>
      </Card>
      <Card title="Creative Engine 2.1 — temel ayarlar">
        <p className="mb-3 text-xs text-[var(--admin-text-muted)]">Boş bırakılan ayar marka varsayılanını kullanır. Görsel talimatı web'de DEĞİL, Mac'teki tek merkezî talimat oluşturucuda bu ayarlardan üretilir (çelişen talimat oluşmaz).</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Üretim yöntemi"><Select k="model" value={settings.model} onChange={v => set("model", v)} /></Field>
          <Field label="Kalite"><Select k="quality" value={settings.quality} onChange={v => set("quality", v)} /></Field>
          <Field label="Çeşitlilik"><Select k="diversity" value={settings.diversity} onChange={v => set("diversity", v)} /></Field>
          <Field label="Stil"><input className={inputCls} value={settings.style ?? ""} onChange={e => set("style", e.target.value)} placeholder="Marka varsayılanı" maxLength={80} /></Field>
          <Field label="Metin tercihi"><Select k="textMode" value={settings.textMode} onChange={v => set("textMode", v)} /></Field>
          <Field label="Logo konumu"><Select k="logoPos" value={settings.logoPos} onChange={v => set("logoPos", v)} /></Field>
          <Field label="Logo boyutu (%)" hint="Varsayılan %40; yüz/başlık çakışmasında Mac güvenli yerleşim uygular."><input type="number" min={10} max={60} className={inputCls} value={settings.logoSize ?? ""} onChange={e => set("logoSize", e.target.value === "" ? undefined : Number(e.target.value))} placeholder="40" /></Field>
          <Field label="Eylem çağrısı (CTA)">
            <div className="flex items-center gap-2"><input type="checkbox" checked={settings.noCta === true} onChange={e => set("noCta", e.target.checked)} id="noCta" className="h-5 w-5" /><label htmlFor="noCta" className="text-sm">CTA kullanma</label></div>
            {settings.noCta !== true && <input className={`${inputCls} mt-2`} value={settings.cta ?? ""} onChange={e => set("cta", e.target.value)} placeholder="ör. Hemen keşfedin" maxLength={120} />}
          </Field>
          <Field label="Logo"><div className="flex items-center gap-2"><input type="checkbox" checked={settings.useLogo !== false} onChange={e => set("useLogo", e.target.checked)} id="useLogo" className="h-5 w-5" /><label htmlFor="useLogo" className="text-sm">Logoyu ekle</label></div></Field>
        </div>
        <details className="mt-4 rounded-xl border border-[var(--admin-border)] p-3">
          <summary className="cursor-pointer text-sm font-black">Gelişmiş ayarlar</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Renk modu"><Select k="colorMode" value={settings.colorMode} onChange={v => set("colorMode", v)} /></Field>
            <Field label="Tasarım modu"><Select k="designMode" value={settings.designMode} onChange={v => set("designMode", v)} /></Field>
            <Field label="Efekt yoğunluğu"><Select k="effects" value={settings.effects} onChange={v => set("effects", v)} /></Field>
            <Field label="Kompozisyon"><Select k="composition" value={settings.composition} onChange={v => set("composition", v)} /></Field>
            <Field label="Logo opaklığı (%)"><input type="number" min={30} max={100} className={inputCls} value={settings.logoOpacity ?? ""} onChange={e => set("logoOpacity", e.target.value === "" ? undefined : Number(e.target.value))} placeholder="100" /></Field>
            <Field label="Sabit başlık metni"><input className={inputCls} value={settings.customText ?? ""} onChange={e => set("customText", e.target.value)} maxLength={200} /></Field>
            <Field label="Öncelik (1 en yüksek)"><input type="number" min={1} max={9} className={inputCls} value={priority} onChange={e => setPriority(Math.max(1, Math.min(9, Number(e.target.value) || 5)))} /></Field>
          </div>
          <Field label="Ek talimat (tüm görseller)"><textarea className={inputCls} rows={3} value={settings.extra ?? ""} onChange={e => set("extra", e.target.value)} maxLength={2000} /></Field>
        </details>
        <div className="mt-4 flex items-center gap-2"><input type="checkbox" id="sim" className="h-5 w-5" checked={simulated} onChange={e => setSimulated(e.target.checked)} /><label htmlFor="sim" className="text-sm">Test işi: yalnız yerel şablonla üret (yapay zekâ yok, maliyet yok)</label></div>
        {usesAi && <Notice tone="warn">Bu iş yapay zekâ kullanabilir: ChatGPT aboneliğinizin Codex kullanım limitinden düşer. Sistem ücretli API kullanmaz ve kredi satın almaz; ancak hesabınızdaki ek kredi ayarlarını denetleyemez. Stüdyo Ayarları'nda maliyet onayı ve sınırlar geçerlidir.</Notice>}
      </Card>
      {msg && <Notice tone={msg.tone}>{msg.text}{msg.tone === "ok" && <> <button className="font-black underline" onClick={() => go("kuyruk")}>Kuyruğu aç</button></>}</Notice>}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap gap-2 bg-[var(--admin-bg,transparent)] px-1 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <Btn disabled={busy || !companyId || !total} onClick={() => submit(true)} testId="cs-submit">{busy ? "Kaydediliyor…" : `Üretimi başlat (${total})`}</Btn>
        <Btn variant="ghost" disabled={busy || !companyId || !total} onClick={() => submit(false)}>Plan olarak kaydet (duraklatılmış)</Btn>
      </div>
    </div>
  );
}

export function Projects({ companyId }: { companyId: string }) {
  const { data, error } = useApi<{ projects: any[] }>(`projects${companyId ? `?companyId=${companyId}` : ""}`, [companyId]);
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <Card title="İçerik projeleri">
      {!data ? <p className="text-sm">Yükleniyor…</p> : data.projects.length ? (
        <div className="grid gap-3 md:grid-cols-2">{data.projects.map(p => (
          <div key={p.id} className="rounded-xl border border-[var(--admin-border)] p-3 text-sm">
            <div className="flex items-start justify-between gap-2"><b className="min-w-0">{p.name}</b><Badge s={p.status} label={p.status} /></div>
            <p className="mt-1 text-[var(--admin-text-secondary)]">{p.total_items} görsel · {p.kind}{p.is_test ? " · test" : ""}</p>
            <p className="text-xs text-[var(--admin-text-muted)]">{(p.rows ?? []).map((r: any) => r.name).join(", ")}</p>
            <p className="text-xs text-[var(--admin-text-muted)]">{p.start_date ? `${p.start_date} → ${p.end_date ?? "?"} · ` : ""}Oluşturma: {trTime(p.created_at)}</p>
          </div>
        ))}</div>
      ) : <Empty>Proje yok.</Empty>}
    </Card>
  );
}
