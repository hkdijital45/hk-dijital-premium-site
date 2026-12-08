"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
import { useMemo, useState } from "react";
import { JOB_STATUS_LABEL, trTime } from "@/lib/content-studio/shared";
import { api, Badge, Btn, Card, CompanySelect, Empty, Field, inputCls, Notice, useApi, type Company } from "./ui";

// Takvim günleri İstanbul saatine göre hesaplanır (tarih alanları zaten yerel tarih olarak saklanır).
const istToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
const addDays = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dow = (d: string) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7; // Pazartesi=0
const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const CAL_STATUS: Record<string, string> = { planlandi: "Planlandı", hazir: "Görsel hazır", paylasildi_elle: "Elle paylaşıldı", iptal: "İptal" };

export function ContentCalendar({ companyId, companies }: { companyId: string; companies: Company[] }) {
  const [view, setView] = useState<"gun" | "hafta" | "ay">("hafta"); const [anchor, setAnchor] = useState(istToday());
  const range = useMemo(() => {
    if (view === "gun") return { from: anchor, to: anchor };
    if (view === "hafta") { const s = addDays(anchor, -dow(anchor)); return { from: s, to: addDays(s, 6) }; }
    const s = anchor.slice(0, 8) + "01"; const e = new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7), 0)).toISOString().slice(0, 10); return { from: s, to: e };
  }, [view, anchor]);
  const { data, error, reload } = useApi<{ entries: any[] }>(`calendar?${new URLSearchParams({ ...range, ...(companyId ? { companyId } : {}) })}`, [range.from, range.to, companyId]);
  const [form, setForm] = useState<{ companyId: string; date: string; time: string; title: string; note: string } | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const step = (n: number) => setAnchor(a => view === "gun" ? addDays(a, n) : view === "hafta" ? addDays(a, 7 * n) : new Date(Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10));
  const days: string[] = []; for (let d = view === "ay" ? addDays(range.from, -dow(range.from)) : range.from; d <= range.to || (view === "ay" && dow(d) !== 0); d = addDays(d, 1)) days.push(d);
  const byDay = (d: string) => (data?.entries ?? []).filter(e => e.date === d);
  const name = (id: string) => companies.find(c => c.id === id)?.name ?? "";
  async function save() { if (!form) return; try { await api("calendar", { body: form }); setForm(null); reload(); } catch (e: any) { setMsg(e.message); } }
  async function setStatus(e: any, status: string) { try { await api("calendar", { body: { ...e, status, imageId: e.image_id } }); reload(); } catch (x: any) { setMsg(x.message); } }
  return (
    <Card title="İçerik takvimi" actions={<>
      {(["gun", "hafta", "ay"] as const).map(v => <Btn key={v} variant={view === v ? "primary" : "ghost"} onClick={() => setView(v)}>{v === "gun" ? "Gün" : v === "hafta" ? "Hafta" : "Ay"}</Btn>)}
      <Btn variant="ghost" onClick={() => step(-1)}>‹</Btn><Btn variant="ghost" onClick={() => setAnchor(istToday())}>Bugün</Btn><Btn variant="ghost" onClick={() => step(1)}>›</Btn>
      <Btn variant="amber" onClick={() => setForm({ companyId, date: anchor, time: "10:00", title: "", note: "" })}>+ Plan</Btn></>}>
      <Notice tone="warn">Takvim yalnız PLANLAMA içindir. Instagram/Facebook'a otomatik paylaşım YAPILMAZ; “Elle paylaşıldı” işaretini paylaştıktan sonra siz koyarsınız.</Notice>
      <p className="my-2 text-sm font-black">{range.from} → {range.to} (Europe/Istanbul)</p>
      {msg && <Notice tone="error">{msg}</Notice>}
      {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : view === "ay" ? (
        <div className="grid grid-cols-7 gap-1 text-xs">
          {DAYS.map(d => <div key={d} className="p-1 text-center font-black">{d}</div>)}
          {days.map(d => <div key={d} className={`min-h-[72px] rounded-lg border border-[var(--admin-border)] p-1 ${d.slice(0, 7) !== anchor.slice(0, 7) ? "opacity-40" : ""} ${d === istToday() ? "ring-2 ring-[#23D9CE]" : ""}`}><button className="font-black" onClick={() => { setView("gun"); setAnchor(d); }}>{+d.slice(8)}</button>{byDay(d).slice(0, 3).map(e => <div key={e.id} className="mt-0.5 truncate rounded bg-[#107C73]/10 px-1" title={e.title}>{e.time ?? ""} {e.title}</div>)}{byDay(d).length > 3 && <div>+{byDay(d).length - 3}</div>}</div>)}
        </div>
      ) : (
        <div className={`grid gap-2 ${view === "hafta" ? "sm:grid-cols-7" : ""}`}>
          {days.map(d => <div key={d} className="rounded-xl border border-[var(--admin-border)] p-2"><b className="text-sm">{DAYS[dow(d)]} {d.slice(8)}.{d.slice(5, 7)}</b>
            {byDay(d).length ? byDay(d).map(e => <div key={e.id} className="mt-2 rounded-lg bg-[var(--admin-surface-soft)] p-2 text-xs"><b className="block">{e.time ?? ""} {e.title}</b><span className="block text-[var(--admin-text-muted)]">{name(e.company_id)} · {e.format ?? ""}</span>
              <select aria-label="Durum" className="mt-1 w-full rounded border border-[var(--admin-border)] p-1" value={e.status} onChange={x => setStatus(e, x.target.value)}>{Object.entries(CAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>) : <p className="mt-2 text-xs text-[var(--admin-text-muted)]">—</p>}</div>)}
        </div>
      )}
      {form && <div className="mt-4 grid gap-2 rounded-xl border border-[var(--admin-border)] p-3 sm:grid-cols-2">
        <Field label="Müşteri"><CompanySelect companies={companies} value={form.companyId} onChange={v => setForm({ ...form, companyId: v })} /></Field>
        <Field label="Başlık"><input className={inputCls} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} maxLength={160} /></Field>
        <Field label="Tarih"><input type="date" className={inputCls} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Saat"><input type="time" className={inputCls} value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} /></Field>
        <div className="flex gap-2 sm:col-span-2"><Btn disabled={!form.companyId || !form.title} onClick={save}>Kaydet</Btn><Btn variant="ghost" onClick={() => setForm(null)}>Vazgeç</Btn></div>
      </div>}
    </Card>
  );
}

export function Deliveries({ companyId, companies }: { companyId: string; companies: Company[] }) {
  const { data, error, reload } = useApi<{ deliveries: any[] }>(`deliveries${companyId ? `?companyId=${companyId}` : ""}`, [companyId]);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const name = (id: string) => companies.find(c => c.id === id)?.name ?? "";
  async function create() { try { await api("deliveries", { body: { companyId, name: "Onaylı görseller" } }); setMsg({ tone: "ok", text: "Teslim paketi kuyruğa alındı; ZIP Mac'te hazırlanıp yüklenecek." }); reload(); } catch (e: any) { setMsg({ tone: "error", text: e.message }); } }
  return (
    <Card title="Teslim paketleri" actions={<><Btn disabled={!companyId} onClick={create}>Onaylı görsellerden paket iste</Btn><Btn variant="ghost" onClick={reload}>Yenile</Btn></>}>
      <p className="mb-3 text-xs text-[var(--admin-text-muted)]">ZIP dosyası sunucuda değil, Mac'te hazırlanır (Vercel'de uzun iş yok). İndirme bağlantısı 10 dk geçerlidir; süre dolarsa sayfayı yenileyin. Paket müşteriye otomatik GÖNDERİLMEZ.</p>
      {!companyId && <Notice>Paket istemek için üstten müşteri seçin.</Notice>}
      {msg && <div className="my-2"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : data.deliveries.length ? <ul className="divide-y divide-[var(--admin-border)] text-sm">{data.deliveries.map(d => <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{d.name ?? "Teslim paketi"} · {name(d.company_id)} · {d.total} görsel<span className="block text-xs text-[var(--admin-text-muted)]">{trTime(d.created_at)}</span></span><span className="flex items-center gap-2"><Badge s={d.status} />{d.url && <a className="font-black text-[#107C73] underline" href={d.url}>ZIP indir</a>}</span></li>)}</ul> : <Empty>Paket yok.</Empty>}
    </Card>
  );
}

export function EngineStatus() {
  const { data, error, reload } = useApi<{ devices: any[] }>("devices");
  const [label, setLabel] = useState("Stüdyo Mac"); const [code, setCode] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  async function newCode() { try { const r = await api<any>("devices/pairing-code", { body: { label } }); setCode(r.code); } catch (e: any) { setMsg(e.message); } }
  async function revoke(id: string) { if (!confirm("Bu Mac'in erişimi iptal edilsin mi? Atanmış ama sağlayıcıya gönderilmemiş işler kuyruğa döner.")) return; try { await api(`devices/${id}/revoke`, { body: {} }); reload(); } catch (e: any) { setMsg(e.message); } }
  return (
    <div className="space-y-4">
      <Card title="Mac eşleştir">
        <p className="mb-2 text-sm text-[var(--admin-text-secondary)]">1) Kod oluşturun · 2) Mac'te HK Content Studio Pro → Uzaktan Üretim Merkezi → “Eşleştir” alanına girin. Kod 10 dk geçerli ve tek kullanımlıktır. Cihaz belirteci Mac'in Anahtar Zinciri'nde saklanır; burada gösterilmez.</p>
        <div className="flex flex-wrap items-end gap-2"><Field label="Cihaz adı"><input className={inputCls} value={label} onChange={e => setLabel(e.target.value)} maxLength={60} /></Field><Btn onClick={newCode}>Eşleştirme kodu oluştur</Btn></div>
        {code && <p className="mt-3 rounded-xl bg-[#0B1F3A] p-4 text-center font-mono text-3xl font-black tracking-[0.3em] text-[#23D9CE]" data-testid="cs-pair-code">{code}</p>}
        <p className="mt-2 text-xs text-[var(--admin-text-muted)]">Güvenlik: Mac yalnız HTTPS ile dışarı bağlanır. Port açma, tünel veya uzaktan komut/terminal YOKTUR; sunucudan gelen veri komut olarak çalıştırılmaz.</p>
      </Card>
      {msg && <Notice tone="error">{msg}</Notice>}
      <Card title="Cihazlar" actions={<Btn variant="ghost" onClick={reload}>Yenile</Btn>}>
        {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : data.devices.length ? <ul className="space-y-2">{data.devices.map(d => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-border)] p-3 text-sm">
            <span><b>{d.label}</b> · {d.platform ?? "—"} · uygulama {d.app_version ?? "?"} · entegrasyon {d.integration_version ?? "?"}<span className="block text-xs text-[var(--admin-text-muted)]">Son sinyal: {trTime(d.last_seen_at)}{d.active_job_id ? " · aktif iş var" : ""} · eşzamanlılık 1{d.capabilities?.codex ? " · Codex hazır" : ""}</span></span>
            <span className="flex items-center gap-2"><Badge s={d.state} label={d.state === "cevrimici" ? "Çevrimiçi" : d.state === "cevrimdisi" ? "Çevrimdışı" : d.state === "iptal" ? "İptal edildi" : JOB_STATUS_LABEL[d.state] ?? d.state} />{!d.revoked_at && <Btn variant="danger" onClick={() => revoke(d.id)}>Erişimi iptal et</Btn>}</span>
          </li>))}</ul> : <Empty>Eşleştirilmiş Mac yok.</Empty>}
      </Card>
    </div>
  );
}

export function StudioSettings() {
  const { data, error, reload } = useApi<any>("settings");
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const v = f ?? data;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!v) return <p className="text-sm">Yükleniyor…</p>;
  const set = (g: string, k: string, val: any) => setF({ ...v, [g]: { ...v[g], [k]: val } });
  async function save() { try { await api("settings", { method: "PUT", body: v }); setMsg({ tone: "ok", text: "Kaydedildi. Mac bir sonraki heartbeat'te yeni sınırları alır." }); setF(null); reload(); } catch (e: any) { setMsg({ tone: "error", text: e.message }); } }
  return (
    <div className="space-y-4">
      <Card title="Maliyet sınırları (Mac'teki sayaçla ortak)">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Günlük yapay zekâ görsel sınırı"><input type="number" min={0} max={500} className={inputCls} value={v.limits.dailyMax} onChange={e => set("limits", "dailyMax", Number(e.target.value))} /></Field>
          <Field label="Proje başına sınır"><input type="number" min={0} max={500} className={inputCls} value={v.limits.projectMax} onChange={e => set("limits", "projectMax", Number(e.target.value))} /></Field>
          <Field label="Görsel başına yapay zekâ revizyonu"><input type="number" min={0} max={20} className={inputCls} value={v.limits.revisionMax} onChange={e => set("limits", "revisionMax", Number(e.target.value))} /></Field>
        </div>
        <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={v.limits.costAck} onChange={e => set("limits", "costAck", e.target.checked)} /><span>Yapay zekâ üretiminin ChatGPT aboneliğimin Codex kullanım limitinden düşeceğini; sistemin ücretli API kullanmadığını ve kredi satın almadığını, ancak hesabımdaki ek kredi/ücretli kullanım ayarlarını denetleyemeyeceğini anlıyorum. (Mac'teki maliyet onayı da ayrıca geçerlidir.)</span></label>
      </Card>
      <Card title="Depolama politikası (ekonomik)">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Saklanacak sürüm sayısı (Mac yükleme sınırı)"><input type="number" min={1} max={50} className={inputCls} value={v.storage.keepVersions} onChange={e => set("storage", "keepVersions", Number(e.target.value))} /></Field>
          <Field label="Küçük önizleme genişliği (px)"><input type="number" min={160} max={1080} className={inputCls} value={v.storage.thumbMaxPx} onChange={e => set("storage", "thumbMaxPx", Number(e.target.value))} /></Field>
          <Field label="Orijinalleri yükle"><label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={v.storage.uploadOriginals} onChange={e => set("storage", "uploadOriginals", e.target.checked)} />Evet (kapalıysa yalnız önizleme yüklenir)</label></Field>
        </div>
      </Card>
      <Card title="Worker"><Field label="Kuyruk yoklama aralığı (sn)"><input type="number" min={15} max={300} className={inputCls} value={v.worker.pollSeconds} onChange={e => set("worker", "pollSeconds", Number(e.target.value))} /></Field><p className="mt-2 text-xs text-[var(--admin-text-muted)]">Eşzamanlılık her Mac için 1'dir (sabit).</p></Card>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Btn onClick={save}>Ayarları kaydet</Btn>
    </div>
  );
}
