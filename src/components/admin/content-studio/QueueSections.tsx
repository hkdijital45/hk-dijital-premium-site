"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
import { useEffect, useState } from "react";
import { APPROVAL_LABEL, JOB_KIND_LABEL, JOB_STATUS_LABEL, trTime } from "@/lib/content-studio/shared";
import { api, Badge, Btn, Card, Empty, inputCls, Modal, Notice, useApi, type Company } from "./ui";

const ACTIVE = ["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor"];
export function Queue({ companyId, companies }: { companyId: string; companies: Company[] }) {
  const [status, setStatus] = useState("");
  const { data, error, reload } = useApi<{ jobs: any[] }>(`jobs?${new URLSearchParams({ ...(status ? { status } : {}), ...(companyId ? { companyId } : {}) })}`, [status, companyId]);
  const [detail, setDetail] = useState<any>(null); const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  useEffect(() => { const t = setInterval(reload, 15_000); return () => clearInterval(t); }, [reload]);
  const name = (id: string) => companies.find(c => c.id === id)?.name ?? "—";
  async function act(id: string, action: string, opts: Record<string, unknown> = {}) {
    setMsg(null);
    try {
      if (action === "yeniden_dene") {
        const j = data?.jobs.find(x => x.id === id);
        if (j?.provider_sent_at && !j.simulated && !confirm("Bu iş daha önce yapay zekâ sağlayıcısına gönderildi. Yeniden denemek yeni bir üretim kullanımı demektir (ChatGPT abonelik limitinden düşer). Devam edilsin mi?")) return;
        opts.costAck = true;
      }
      if (action === "iptal" && !confirm("İş iptal edilsin mi? Aktif işte Mac güvenli noktada durdurur.")) return;
      const r = await api<any>(`jobs/${id}/${action}`, { body: opts });
      setMsg({ tone: "ok", text: action === "iptal" && r.cancel_requested ? "İptal isteği gönderildi; Mac bir sonraki heartbeat'te (≤30 sn) durduracak." : `İşlem uygulandı: ${JOB_STATUS_LABEL[r.status] ?? r.status}` }); reload();
    } catch (e: any) { setMsg({ tone: "error", text: e.message }); }
  }
  async function open(id: string) { try { setDetail(await api(`jobs/${id}`)); } catch (e: any) { setMsg({ tone: "error", text: e.message }); } }
  return (
    <Card title="Üretim kuyruğu" actions={<><select aria-label="Durum filtresi" className={inputCls} value={status} onChange={e => setStatus(e.target.value)}><option value="">Tüm durumlar</option>{Object.entries(JOB_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><Btn variant="ghost" onClick={reload}>Yenile</Btn></>}>
      {msg && <div className="mb-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error ? <Notice tone="error">{error}</Notice> : !data ? <p className="text-sm">Yükleniyor…</p> : data.jobs.length ? (
        <ul className="space-y-2">{data.jobs.map(j => (
          <li key={j.id} className="rounded-xl border border-[var(--admin-border)] p-3 text-sm" data-testid="cs-job">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0"><b>{name(j.company_id)}</b> · {JOB_KIND_LABEL[j.kind]}{j.simulated ? " · test/yerel" : ""}<span className="block text-xs text-[var(--admin-text-muted)]">Öncelik {j.priority} · {trTime(j.created_at)}{j.progress_text ? ` · ${j.progress_text}` : ""}{j.cancel_requested ? " · iptal istendi" : ""}</span></div>
              <Badge s={j.status} />
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" aria-label={`İlerleme ${j.done}/${j.total}`}><div className="h-full bg-[#23D9CE]" style={{ width: `${j.total ? Math.round((j.done / j.total) * 100) : 0}%` }} /></div>
            <p className="mt-1 text-xs">{j.done}/{j.total} tamam{j.failed ? ` · ${j.failed} hatalı` : ""}{j.error ? <span className="block text-rose-600">Hata: {j.error}</span> : null}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {j.status === "duraklatildi" && <Btn onClick={() => act(j.id, "devam")}>Başlat / devam</Btn>}
              {j.status === "beklemede" && <Btn variant="ghost" onClick={() => act(j.id, "duraklat")}>Duraklat</Btn>}
              {["beklemede", "duraklatildi", ...ACTIVE, "manuel_inceleme"].includes(j.status) && !j.cancel_requested && <Btn variant="danger" onClick={() => act(j.id, "iptal")}>{["beklemede", "duraklatildi"].includes(j.status) ? "İptal et" : "İptal iste"}</Btn>}
              {["basarisiz", "iptal"].includes(j.status) && <Btn variant="amber" onClick={() => act(j.id, "yeniden_dene")}>Yeniden dene</Btn>}
              {!["tamamlandi", "basarisiz", "iptal"].includes(j.status) && <select aria-label="Öncelik" className="min-h-[44px] rounded-full border border-[var(--admin-border)] px-3 text-sm" value={j.priority} onChange={e => act(j.id, "oncelik", { priority: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(p => <option key={p} value={p}>Öncelik {p}</option>)}</select>}
              <Btn variant="ghost" onClick={() => open(j.id)}>Ayrıntı</Btn>
            </div>
          </li>
        ))}</ul>
      ) : <Empty>Kuyruk boş.</Empty>}
      <Modal open={!!detail} onClose={() => setDetail(null)} title="İş ayrıntısı" wide>
        {detail && <div className="space-y-3 text-sm">
          <p><Badge s={detail.job.status} /> {JOB_KIND_LABEL[detail.job.kind]} · deneme {detail.job.attempt_count} · {detail.job.provider_sent_at ? `sağlayıcıya gönderildi ${trTime(detail.job.provider_sent_at)}` : "sağlayıcıya gönderilmedi"}</p>
          {detail.job.error && <Notice tone="error">{detail.job.error}</Notice>}
          <details open><summary className="cursor-pointer font-black">Değişmez ayar kopyası</summary><pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(detail.job.settings_snapshot, null, 2)}</pre></details>
          <details><summary className="cursor-pointer font-black">Mac'te üretilen talimat (prompt)</summary>{detail.job.prompt_text ? <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 text-xs text-slate-100">{detail.job.prompt_text}</pre> : <p className="mt-2 text-[var(--admin-text-muted)]">Talimat, Mac işi başlattığında merkezî talimat oluşturucudan gelir.</p>}</details>
          <div><b>Denemeler</b><ul className="mt-1 text-xs">{detail.attempts.map((a: any) => <li key={a.id}>{trTime(a.started_at)} → {a.ended_at ? trTime(a.ended_at) : "sürüyor"} · {a.outcome ?? "—"}{a.error ? ` · ${a.error}` : ""}</li>)}</ul></div>
          <div><b>Görseller ({detail.images.length})</b><ul className="mt-1 text-xs">{detail.images.map((i: any) => <li key={i.id}>{i.code ?? i.local_asset_id} · v{i.current_version} · {APPROVAL_LABEL[i.approval]}</li>)}</ul></div>
        </div>}
      </Modal>
    </Card>
  );
}

export function Revisions() {
  const { data, error, reload } = useApi<{ revisions: any[] }>("revisions");
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <Card title="Revizyon merkezi" actions={<Btn variant="ghost" onClick={reload}>Yenile</Btn>}>
      <p className="mb-3 text-xs text-[var(--admin-text-muted)]">Revizyon, Görsel Galerisi'nde bir görsel açılarak istenir. Logo revizyonu Mac'te yerel çalışır (yapay zekâ yok). Eski sürümler her zaman korunur.</p>
      {!data ? <p className="text-sm">Yükleniyor…</p> : data.revisions.length ? <ul className="divide-y divide-[var(--admin-border)] text-sm">{data.revisions.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0">{r.kind === "logo" ? "Logo (yerel)" : "Yapay zekâ"} · {r.note}<span className="block text-xs text-[var(--admin-text-muted)]">{trTime(r.created_at)}</span></span><Badge s={r.status === "isleniyor" ? "calisiyor" : r.status} /></li>)}</ul> : <Empty>Revizyon yok.</Empty>}
    </Card>
  );
}

export function QualityControl() {
  const [manual, setManual] = useState(false);
  const { data, error } = useApi<{ qc: any[] }>(`qc${manual ? "?manual=1" : ""}`, [manual]);
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <Card title="Kalite kontrol" actions={<label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={manual} onChange={e => setManual(e.target.checked)} />Yalnız manuel inceleme</label>}>
      <p className="mb-3 text-xs text-[var(--admin-text-muted)]">Kontroller Mac'te yapılır (çözünürlük, logo yerleşimi, yüz koruması). Not: macOS Vision metin tanıma bu Mac'te güvenilir değil; metin–logo boşluğu doğrulanamadığında sonuç “manuel inceleme” olarak işaretlenir.</p>
      {!data ? <p className="text-sm">Yükleniyor…</p> : data.qc.length ? <ul className="space-y-2">{data.qc.map(q => <li key={q.id} className="rounded-xl border border-[var(--admin-border)] p-3 text-sm"><div className="flex items-center justify-between gap-2"><b>{q.summary ?? "—"}</b>{q.manual_review ? <Badge s="manuel_inceleme" /> : <Badge s="tamamlandi" label="Otomatik geçti" />}</div><ul className="mt-1 grid gap-1 text-xs sm:grid-cols-2">{(q.checks ?? []).map((c: any, i: number) => <li key={i}><span className={c.result === "gecti" ? "text-emerald-700" : c.result === "kaldi" ? "text-rose-700" : "text-amber-700"}>●</span> {c.name}: {c.detail}</li>)}</ul><span className="text-xs text-[var(--admin-text-muted)]">{trTime(q.created_at)}</span></li>)}</ul> : <Empty>Kalite kontrol kaydı yok.</Empty>}
    </Card>
  );
}

export function Approvals({ companyId, onOpen }: { companyId: string; onOpen: (id: string) => void }) {
  const [status, setStatus] = useState("bekliyor");
  const { data, error, reload } = useApi<{ images: any[] }>(`approvals?${new URLSearchParams({ ...(status ? { status } : {}), ...(companyId ? { companyId } : {}) })}`, [status, companyId]);
  const [sel, setSel] = useState<string[]>([]); const [msg, setMsg] = useState<string | null>(null);
  async function set(s: string) { try { await api("approvals", { body: { imageIds: sel, status: s } }); setMsg(`${sel.length} görsel: ${APPROVAL_LABEL[s]}. Mac bir sonraki eşitlemede alır.`); setSel([]); reload(); } catch (e: any) { setMsg(e.message); } }
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <Card title="Müşteri onayları" actions={<select aria-label="Onay filtresi" className={inputCls} value={status} onChange={e => { setStatus(e.target.value); setSel([]); }}><option value="">Tümü</option>{Object.entries(APPROVAL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}>
      <p className="mb-3 text-xs text-[var(--admin-text-muted)]">Onaylar Mac ile iki yönlü eşitlenir. Müşteriye otomatik mesaj/e-posta GÖNDERİLMEZ.</p>
      {msg && <div className="mb-3"><Notice>{msg}</Notice></div>}
      {sel.length > 0 && <div className="mb-3 flex flex-wrap gap-2"><Btn onClick={() => set("onaylandi")}>Onayla ({sel.length})</Btn><Btn variant="danger" onClick={() => set("reddedildi")}>Reddet</Btn><Btn variant="ghost" onClick={() => set("bekliyor")}>Beklemeye al</Btn></div>}
      {!data ? <p className="text-sm">Yükleniyor…</p> : data.images.length ? <ul className="divide-y divide-[var(--admin-border)] text-sm">{data.images.map(i => <li key={i.id} className="flex items-center gap-3 py-2"><input type="checkbox" className="h-5 w-5" aria-label="Seç" checked={sel.includes(i.id)} onChange={e => setSel(s => e.target.checked ? [...s, i.id] : s.filter(x => x !== i.id))} /><button className="min-w-0 flex-1 text-left" onClick={() => onOpen(i.id)}><b>{i.title ?? i.code ?? "Görsel"}</b> · v{i.current_version}<span className="block text-xs text-[var(--admin-text-muted)]">{i.category ?? ""} · {trTime(i.updated_at)}</span></button><Badge s={i.approval} /></li>)}</ul> : <Empty>Kayıt yok.</Empty>}
    </Card>
  );
}
