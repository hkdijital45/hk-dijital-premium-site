"use client";
/* eslint-disable react-hooks/set-state-in-effect, react/no-unescaped-entities, @next/next/no-img-element -- imzalı Supabase URL'leri: next/image optimizer kotası kullanılmaz */
// AI İçerik Stüdyosu — ortak UI parçaları ve API istemcisi. Marka renkleri: lacivert, antrasit, #107C73, #23D9CE, #F5A000.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { APPROVAL_LABEL, JOB_STATUS_LABEL } from "@/lib/content-studio/shared";

export const BRAND = { navy: "#0B1F3A", anthracite: "#2B2F36", teal: "#107C73", aqua: "#23D9CE", amber: "#F5A000" };

export class ApiError extends Error { code: string; status: number; constructor(m: string, code: string, status: number) { super(m); this.code = code; this.status = status; } }
export async function api<T = any>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const r = await fetch(`/api/admin/content-studio/${path}`, {
    method: init.method ?? (init.body || init.form ? "POST" : "GET"), credentials: "same-origin", cache: "no-store",
    headers: init.form ? undefined : { "Content-Type": "application/json" }, body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !(r.status === 409 && j?.conflict)) throw new ApiError(j?.error || `İstek başarısız (${r.status})`, j?.code || "hata", r.status);
  return j as T;
}
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!path) return; setLoading(true); setError(null);
    try { setData(await api<T>(path)); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, loading, reload: load, setData };
}

export const Card = ({ title, children, actions, className = "" }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5 ${className}`}>
    {(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h3 className="text-base font-black text-[var(--admin-text-primary)]">{title}</h3>}{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>}
    {children}
  </section>
);
type BtnProps = { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "ghost" | "danger" | "amber"; type?: "button" | "submit"; title?: string; testId?: string };
export const Btn = ({ children, onClick, disabled, variant = "primary", type = "button", title, testId }: BtnProps) => {
  const v = variant === "primary" ? "bg-[#107C73] text-white hover:bg-[#0d6a62]" : variant === "danger" ? "bg-rose-600 text-white hover:bg-rose-700" : variant === "amber" ? "bg-[#F5A000] text-[#0B1F3A] hover:bg-amber-400" : "border border-[var(--admin-border)] text-[var(--admin-text-primary)] hover:bg-[var(--admin-surface-soft)]";
  return <button type={type} title={title} data-testid={testId} onClick={onClick} disabled={disabled} className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${v}`}>{children}</button>;
};
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="block text-sm"><span className="mb-1 block text-xs font-black uppercase tracking-wide text-[var(--admin-text-muted)]">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-[var(--admin-text-muted)]">{hint}</span>}</label>
);
export const inputCls = "min-h-[44px] w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3 py-2 text-[16px] text-[var(--admin-text-primary)] sm:text-sm";
export const Notice = ({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode }) => {
  const c = tone === "error" ? "border-rose-300 bg-rose-50 text-rose-800" : tone === "warn" ? "border-amber-300 bg-amber-50 text-amber-900" : tone === "ok" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-cyan-300 bg-cyan-50 text-cyan-900";
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm leading-6 ${c}`}>{children}</div>;
};
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl border border-dashed border-[var(--admin-border)] p-6 text-center text-sm text-[var(--admin-text-muted)]">{children}</p>;
const STATUS_TONE: Record<string, string> = { tamamlandi: "bg-emerald-100 text-emerald-800", onaylandi: "bg-emerald-100 text-emerald-800", calisiyor: "bg-cyan-100 text-cyan-800", atandi: "bg-cyan-100 text-cyan-800", yukleniyor: "bg-cyan-100 text-cyan-800", saglayiciya_gonderildi: "bg-cyan-100 text-cyan-800", basarisiz: "bg-rose-100 text-rose-800", reddedildi: "bg-rose-100 text-rose-800", iptal: "bg-slate-200 text-slate-700", duraklatildi: "bg-amber-100 text-amber-900", manuel_inceleme: "bg-amber-100 text-amber-900", revizyon: "bg-amber-100 text-amber-900", bekliyor: "bg-slate-100 text-slate-700", beklemede: "bg-slate-100 text-slate-700", cevrimici: "bg-emerald-100 text-emerald-800", cevrimdisi: "bg-slate-200 text-slate-700" };
export const Badge = ({ s, label }: { s: string; label?: string }) => <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-black ${STATUS_TONE[s] ?? "bg-slate-100 text-slate-700"}`}>{label ?? JOB_STATUS_LABEL[s] ?? APPROVAL_LABEL[s] ?? s}</span>;
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[var(--admin-surface)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:p-6 ${wide ? "sm:max-w-5xl" : "sm:max-w-2xl"}`} onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-lg font-black text-[var(--admin-text-primary)]">{title}</h3><Btn variant="ghost" onClick={onClose}>Kapat</Btn></div>
        {children}
      </div>
    </div>
  );
}
export function Stat({ label, value, tone = BRAND.teal }: { label: string; value: ReactNode; tone?: string }) {
  return <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4"><p className="text-xs font-black uppercase text-[var(--admin-text-muted)]">{label}</p><p className="mt-1 text-2xl font-black" style={{ color: tone }}>{value}</p></div>;
}
export type Company = { id: string; name: string; sector?: string | null; city?: string | null };
export function CompanySelect({ companies, value, onChange, allowAll }: { companies: Company[]; value: string; onChange: (v: string) => void; allowAll?: boolean }) {
  return (
    <select aria-label="Müşteri" className={inputCls} value={value} onChange={e => onChange(e.target.value)}>
      {allowAll ? <option value="">Tüm müşteriler</option> : <option value="">Müşteri seçin…</option>}
      {companies.map(c => <option key={c.id} value={c.id}>{c.name}{c.city ? ` · ${c.city}` : ""}</option>)}
    </select>
  );
}
