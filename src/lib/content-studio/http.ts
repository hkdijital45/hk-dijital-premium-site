// AI İçerik Stüdyosu — HTTP yardımcıları (yalnız sunucu). service_role anahtarı yalnız burada, sunucuda kullanılır.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { canAccessModule } from "@/lib/permissions";
import { hasSupabaseConfig, supabaseRest } from "@/lib/supabase";
import { CsError } from "./core.ts";
import { restDb, supabaseBlobStore, type Db } from "./store.ts";
import { authDevice, schemaReady, type Ctx } from "./service.ts";

export const MODULE = "icerik-studyosu";
let schemaCache: { ok: boolean; at: number } | null = null;
export const db = (): Db => restDb(<T,>(p: string, i?: RequestInit) => supabaseRest<T>(p, i));

async function ensureSchema() {
  if (!hasSupabaseConfig()) throw new CsError(503, "yapilandirma", "Sunucu yapılandırması eksik.");
  if (!schemaCache || Date.now() - schemaCache.at > (schemaCache.ok ? 300_000 : 30_000)) schemaCache = { ok: await schemaReady(db()), at: Date.now() };
  if (!schemaCache.ok) throw new CsError(503, "migration_required", "AI İçerik Stüdyosu veritabanı tabloları henüz oluşturulmadı. MIGRATION_COPY_PASTE.sql (Bölüm 2) Supabase SQL Editor'de çalıştırılmalı.");
}
export async function featureStatus() {
  if (!hasSupabaseConfig()) return { ready: false, reason: "yapilandirma" };
  try { await ensureSchema(); return { ready: true, reason: null }; } catch (e) { return { ready: false, reason: e instanceof CsError ? e.code : "hata" }; }
}

const hits = new Map<string, { n: number; t: number }>();
export function rateLimited(key: string, perMinute: number) {
  const now = Date.now(); const h = hits.get(key);
  if (!h || now - h.t > 60_000) { hits.set(key, { n: 1, t: now }); if (hits.size > 5000) hits.clear(); return false; }
  h.n += 1; return h.n > perMinute;
}
/** CSRF: durum değiştiren yönetici istekleri yalnız aynı kökenden kabul edilir (çerez tabanlı oturum). */
function sameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin"); const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin || !host) return req.headers.get("sec-fetch-site") === "same-origin";
  try { return new URL(origin).host === host; } catch { return false; }
}
export async function adminCtx(req: Request): Promise<Ctx> {
  const session = await getSession();
  if (!session || !canAccessModule(session, MODULE)) throw new CsError(403, "yetkisiz", "Bu modüle erişim yetkiniz yok.");
  if (!sameOrigin(req)) throw new CsError(403, "csrf", "Geçersiz istek kaynağı.");
  const actorId = session.profileId || session.authUserId || "admin";
  if (rateLimited(`a:${actorId}`, 240)) throw new CsError(429, "cok_istek", "Çok fazla istek.");
  await ensureSchema();
  return { db: db(), blobs: supabaseBlobStore(), actor: { type: "admin", id: actorId, label: session.fullName } };
}
export async function deviceCtx(req: Request) {
  if (!hasSupabaseConfig()) throw new CsError(503, "yapilandirma", "Sunucu yapılandırması eksik.");
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  if (rateLimited(`ip:${ip}`, 300)) throw new CsError(429, "cok_istek", "Çok fazla istek.");
  await ensureSchema();
  const device = await authDevice(db(), req.headers.get("authorization"));
  if (rateLimited(`d:${device.id}`, 180)) throw new CsError(429, "cok_istek", "Çok fazla istek.");
  return { ctx: { db: db(), blobs: supabaseBlobStore(), actor: { type: "cihaz" as const, id: device.id } } as Ctx, device };
}
export function fail(e: unknown) {
  if (e instanceof CsError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status, headers: { "Cache-Control": "no-store" } });
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[content-studio]", msg.replace(/Bearer\s+\S+/g, "Bearer ***").slice(0, 500));
  // İç ayrıntı (SQL, anahtar, yol) istemciye sızdırılmaz
  return NextResponse.json({ error: /duplicate|unique/i.test(msg) ? "Kayıt zaten mevcut." : "İşlem şu anda yapılamadı.", code: "sunucu" }, { status: /duplicate|unique/i.test(msg) ? 409 : 500, headers: { "Cache-Control": "no-store" } });
}
export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function body(req: Request, max = 256 * 1024): Promise<Record<string, any>> {
  const len = Number(req.headers.get("content-length") || 0); if (len > max) throw new CsError(413, "buyuk", "İstek gövdesi çok büyük.");
  const t = await req.text(); if (t.length > max) throw new CsError(413, "buyuk", "İstek gövdesi çok büyük.");
  if (!t) return {};
  try { const j = JSON.parse(t); if (!j || typeof j !== "object" || Array.isArray(j)) throw 0; return j; } catch { throw new CsError(400, "json", "Geçersiz JSON."); }
}
