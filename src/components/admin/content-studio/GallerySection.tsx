"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
import { useEffect, useState } from "react";
import { APPROVAL_LABEL, ENUMS, trTime } from "@/lib/content-studio/shared";
import { api, Badge, Btn, Card, Empty, Field, inputCls, Modal, Notice, useApi, type Company } from "./ui";

export function Gallery({ companyId, companies, openId, setOpenId }: { companyId: string; companies: Company[]; openId: string | null; setOpenId: (v: string | null) => void }) {
  const [approval, setApproval] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [offset, setOffset] = useState(0);
  const qs = new URLSearchParams({ ...(companyId ? { companyId } : {}), ...(approval ? { approval } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), limit: "60", offset: String(offset) });
  const { data, error, reload } = useApi<{ images: any[] }>(`images?${qs}`, [companyId, approval, from, to, offset]);
  const [sel, setSel] = useState<string[]>([]); const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const name = (id: string) => companies.find(c => c.id === id)?.name ?? "";
  async function bulk(status: string) { try { await api("approvals", { body: { imageIds: sel, status } }); setMsg({ tone: "ok", text: `${sel.length} görsel: ${APPROVAL_LABEL[status]}` }); setSel([]); reload(); } catch (e: any) { setMsg({ tone: "error", text: e.message }); } }
  async function zip() {
    const imgs = (data?.images ?? []).filter(i => sel.includes(i.id)); const cs = [...new Set(imgs.map(i => i.company_id))];
    if (cs.length !== 1) return setMsg({ tone: "warn", text: "ZIP paketi için tek bir müşterinin görsellerini seçin." });
    try { await api("deliveries", { body: { companyId: cs[0], imageIds: sel, name: `Galeri seçimi (${sel.length})` } }); setMsg({ tone: "ok", text: "ZIP isteği kuyruğa alındı; Mac hazırlayıp yükler. Teslim Paketleri'nden indirilebilir." }); setSel([]); } catch (e: any) { setMsg({ tone: "error", text: e.message }); }
  }
  return (
    <div className="space-y-4">
      <Card title="Görsel galerisi">
        <div className="grid gap-2 sm:grid-cols-4">
          <Field label="Onay"><select className={inputCls} value={approval} onChange={e => { setApproval(e.target.value); setOffset(0); }}><option value="">Tümü</option>{Object.entries(APPROVAL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Başlangıç"><input type="date" className={inputCls} value={from} onChange={e => { setFrom(e.target.value); setOffset(0); }} /></Field>
          <Field label="Bitiş"><input type="date" className={inputCls} value={to} onChange={e => { setTo(e.target.value); setOffset(0); }} /></Field>
          <div className="flex items-end"><Btn variant="ghost" onClick={reload}>Yenile</Btn></div>
        </div>
        {sel.length > 0 && <div className="sticky top-0 z-10 mt-3 flex flex-wrap gap-2 rounded-xl bg-[var(--admin-surface-soft)] p-2"><b className="self-center text-sm">{sel.length} seçili</b><Btn onClick={() => bulk("onaylandi")}>Onayla</Btn><Btn variant="danger" onClick={() => bulk("reddedildi")}>Reddet</Btn><Btn variant="amber" onClick={zip}>ZIP paketi iste</Btn><Btn variant="ghost" onClick={() => setSel([])}>Seçimi temizle</Btn></div>}
        {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      </Card>
      {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : data.images.length ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{data.images.map(i => (
            <figure key={i.id} className={`relative overflow-hidden rounded-xl border-2 ${sel.includes(i.id) ? "border-[#23D9CE]" : "border-transparent"} bg-[var(--admin-surface)]`}>
              <input type="checkbox" aria-label="Seç" className="absolute left-2 top-2 z-10 h-6 w-6" checked={sel.includes(i.id)} onChange={e => setSel(s => e.target.checked ? [...s, i.id] : s.filter(x => x !== i.id))} />
              <button className="block w-full" onClick={() => setOpenId(i.id)} aria-label={`${i.title ?? i.code ?? "Görsel"} aç`}>
                <div className="flex aspect-[4/5] items-center justify-center bg-slate-100">{i.thumbUrl ? <img src={i.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="text-xs">Önizleme yok</span>}</div>
              </button>
              <figcaption className="p-2 text-xs"><b className="block truncate">{i.title ?? i.code ?? "Görsel"}</b><span className="block truncate text-[var(--admin-text-muted)]">{name(i.company_id)} · v{i.current_version}</span><Badge s={i.approval} /></figcaption>
            </figure>
          ))}</div>
          <div className="flex gap-2"><Btn variant="ghost" disabled={offset === 0} onClick={() => setOffset(o => Math.max(0, o - 60))}>Önceki</Btn><Btn variant="ghost" disabled={data.images.length < 60} onClick={() => setOffset(o => o + 60)}>Sonraki</Btn></div>
        </>
      ) : <Empty>Görsel yok. Mac ürettikçe burada görünür.</Empty>}
      <Viewer id={openId} onClose={() => { setOpenId(null); reload(); }} />
    </div>
  );
}

export function Viewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState<string | null>(null); const [zoom, setZoom] = useState(false); const [vIdx, setVIdx] = useState(0);
  const [compare, setCompare] = useState(false); const [split, setSplit] = useState(50); const [rev, setRev] = useState<{ kind: "logo" | "yapay_zeka"; note: string; logoPos: string; logoSize: number } | null>(null); const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const load = async () => { if (!id) return; try { setD(await api(`images/${id}`)); setErr(null); } catch (e: any) { setErr(e.message); } };
  useEffect(() => { setD(null); setVIdx(0); setZoom(false); setCompare(false); setRev(null); setMsg(null); void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!id) return null;
  const v = d?.versions?.[vIdx], prev = d?.versions?.[vIdx + 1];
  const qc = v ? d.qc.find((q: any) => q.image_version_id === v.id) : null;
  async function approve(status: string) { try { await api("approvals", { body: { imageIds: [id], status } }); setMsg({ tone: "ok", text: APPROVAL_LABEL[status] }); load(); } catch (e: any) { setMsg({ tone: "error", text: e.message }); } }
  async function sendRev() {
    if (!rev) return;
    if (rev.kind === "yapay_zeka" && !confirm("Yapay zekâ revizyonu ChatGPT abonelik limitinden düşer. Devam edilsin mi?")) return;
    try { await api("revisions", { body: { imageId: id, ...rev } }); setMsg({ tone: "ok", text: rev.kind === "logo" ? "Logo revizyonu kuyruğa alındı (Mac'te yerel, yapay zekâ yok)." : "Yapay zekâ revizyonu kuyruğa alındı." }); setRev(null); load(); } catch (e: any) { setMsg({ tone: "error", text: e.message }); }
  }
  return (
    <Modal open={!!id} onClose={onClose} title={d?.image ? (d.image.title ?? d.image.code ?? "Görsel") : "Görsel"} wide>
      {err && <Notice tone="error">{err}</Notice>}
      {!d ? <p className="text-sm">Yükleniyor…</p> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div>
            {compare && prev ? (
              <div className="relative overflow-hidden rounded-xl bg-slate-900" aria-label="Önce / sonra karşılaştırma">
                <img src={prev.url} alt="Önceki sürüm" className="block w-full" />
                <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 0 0 ${split}%)` }}><img src={v.url} alt="Seçili sürüm" className="block w-full" /></div>
                <input type="range" min={0} max={100} value={split} onChange={e => setSplit(Number(e.target.value))} aria-label="Karşılaştırma kaydırıcısı" className="absolute bottom-3 left-1/2 w-2/3 -translate-x-1/2" />
                <span className="absolute left-2 top-2 rounded bg-black/60 px-2 text-xs text-white">v{prev.version}</span><span className="absolute right-2 top-2 rounded bg-black/60 px-2 text-xs text-white">v{v.version}</span>
              </div>
            ) : (
              <div className={`overflow-auto rounded-xl bg-slate-900 ${zoom ? "max-h-[70dvh]" : ""}`}>
                {v?.url ? <img src={v.url} alt={`Sürüm ${v.version}`} onClick={() => setZoom(z => !z)} className={`block cursor-zoom-in ${zoom ? "w-[200%] max-w-none cursor-zoom-out" : "w-full"}`} /> : <p className="p-6 text-sm text-white">Dosya bağlantısı üretilemedi.</p>}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn variant="ghost" onClick={() => setZoom(z => !z)}>{zoom ? "Sığdır" : "Yakınlaştır"}</Btn>
              {prev && <Btn variant="ghost" onClick={() => setCompare(c => !c)}>{compare ? "Tek görünüm" : "Önce / sonra"}</Btn>}
              {v?.url && <a className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--admin-border)] px-4 text-sm font-black" href={v.url} download target="_blank" rel="noopener noreferrer">İndir (orijinal)</a>}
            </div>
          </div>
          <aside className="space-y-3 text-sm">
            <p><Badge s={d.image.approval} /> · v{d.image.current_version} · {d.image.format ?? ""}</p>
            <div className="flex flex-wrap gap-2"><Btn onClick={() => approve("onaylandi")}>Onayla</Btn><Btn variant="danger" onClick={() => approve("reddedildi")}>Reddet</Btn></div>
            <div className="flex flex-wrap gap-2"><Btn variant="amber" onClick={() => setRev({ kind: "logo", note: "", logoPos: "Otomatik konum", logoSize: 40 })}>Logo revizyonu</Btn><Btn variant="ghost" onClick={() => setRev({ kind: "yapay_zeka", note: "", logoPos: "", logoSize: 40 })}>Yapay zekâ revizyonu</Btn></div>
            {rev && <div className="space-y-2 rounded-xl border border-[var(--admin-border)] p-3">
              <b>{rev.kind === "logo" ? "Logo revizyonu (yerel, maliyetsiz)" : "Yapay zekâ revizyonu"}</b>
              {rev.kind === "logo" && <div className="grid grid-cols-2 gap-2"><Field label="Konum"><select className={inputCls} value={rev.logoPos} onChange={e => setRev({ ...rev, logoPos: e.target.value })}>{ENUMS.logoPos.map(p => <option key={p}>{p}</option>)}</select></Field><Field label="Boyut %"><input type="number" min={10} max={60} className={inputCls} value={rev.logoSize} onChange={e => setRev({ ...rev, logoSize: Number(e.target.value) })} /></Field></div>}
              <textarea className={inputCls} rows={3} placeholder="Revizyon notu (zorunlu)" value={rev.note} onChange={e => setRev({ ...rev, note: e.target.value })} maxLength={1500} />
              <div className="flex gap-2"><Btn disabled={!rev.note.trim()} onClick={sendRev}>Gönder</Btn><Btn variant="ghost" onClick={() => setRev(null)}>Vazgeç</Btn></div>
            </div>}
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            <div><b>Sürümler</b><ul className="mt-1 space-y-1">{d.versions.map((x: any, i: number) => <li key={x.id}><button className={`w-full rounded-lg px-2 py-2 text-left ${i === vIdx ? "bg-[#107C73] text-white" : "hover:bg-[var(--admin-surface-soft)]"}`} onClick={() => setVIdx(i)}>v{x.version} · {x.provider ?? "—"} · {trTime(x.created_at)}{x.width ? ` · ${x.width}×${x.height}` : ""}</button></li>)}</ul></div>
            {qc && <div><b>Kalite kontrol</b>{qc.manual_review && <span className="ml-2"><Badge s="manuel_inceleme" /></span>}<p className="text-xs">{qc.summary}</p><ul className="text-xs">{qc.checks.map((c: any, i: number) => <li key={i}>{c.result === "gecti" ? "✓" : c.result === "kaldi" ? "✗" : "?"} {c.name}: {c.detail}</li>)}</ul></div>}
            <div><b>Onay geçmişi</b><ul className="text-xs">{d.approvals.map((a: any) => <li key={a.id}>{trTime(a.created_at)} · {APPROVAL_LABEL[a.status]} · {a.source === "masaustu" ? "Mac" : "web"}{a.note ? ` · ${a.note}` : ""}</li>)}</ul></div>
          </aside>
        </div>
      )}
    </Modal>
  );
}
