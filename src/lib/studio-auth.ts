import { createHash, timingSafeEqual } from "node:crypto";
import { hasSupabaseConfig, supabaseRest } from "@/lib/supabase";

/**
 * HK Content Studio Pro (masaüstü) için SALT OKUNUR erişim doğrulaması.
 * - Belirteç yalnızca SHA-256 özeti olarak `studio_api_tokens` tablosunda tutulur (düz metin saklanmaz).
 * - Tablo RLS ile kilitlidir (politika yok); yalnızca sunucu tarafı service_role okuyabilir.
 * - Hiçbir yazma yapılmaz (yalnızca last_used_at güncellemesi dışında, en iyi çaba).
 */
const hits = new Map<string, { n: number; t: number }>();
function limited(key: string) {
  const now = Date.now(); const h = hits.get(key);
  if (!h || now - h.t > 60_000) { hits.set(key, { n: 1, t: now }); return false; }
  h.n += 1; return h.n > 60; // dakikada 60 istek
}

export type StudioAuth = { ok: true; tokenId: string; label: string } | { ok: false; status: number; error: string };

export async function authorizeStudio(request: Request): Promise<StudioAuth> {
  if (!hasSupabaseConfig()) return { ok: false, status: 503, error: "Sunucu yapılandırması eksik." };
  const header = request.headers.get("authorization") || "";
  const m = /^Bearer\s+([A-Za-z0-9_\-]{32,128})$/.exec(header);
  if (!m) return { ok: false, status: 401, error: "Yetkilendirme gerekli." };
  const hash = createHash("sha256").update(m[1]).digest("hex");
  if (limited(hash)) return { ok: false, status: 429, error: "Çok fazla istek." };
  let rows: { id: string; label: string | null; token_hash: string; expires_at: string | null; revoked_at: string | null }[] = [];
  try {
    rows = await supabaseRest(`studio_api_tokens?token_hash=eq.${hash}&select=id,label,token_hash,expires_at,revoked_at&limit=1`);
  } catch {
    return { ok: false, status: 503, error: "Doğrulama şu anda yapılamıyor." };
  }
  const row = rows[0];
  const a = Buffer.from(row?.token_hash ?? "0".repeat(64)), b = Buffer.from(hash);
  if (!row || a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, status: 401, error: "Geçersiz belirteç." };
  if (row.revoked_at) return { ok: false, status: 401, error: "Belirteç iptal edilmiş." };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return { ok: false, status: 401, error: "Belirtecin süresi dolmuş." };
  void supabaseRest(`studio_api_tokens?id=eq.${row.id}`, { method: "PATCH", headers: { Prefer: "return=minimal", "Content-Type": "application/json" }, body: JSON.stringify({ last_used_at: new Date().toISOString() }) }).catch(() => {});
  return { ok: true, tokenId: row.id, label: row.label ?? "studio" };
}
