// HK Content Studio Pro cihaz API'si v1 (Bearer hkd_… cihaz belirteci; kullanıcı oturumundan ayrı).
// Yalnız veri alışverişi: hiçbir uç sunucudan gelen veriyi komut olarak çalıştırmaz; uzaktan kabuk/komut YOK.
// /api/studio/ping ve /api/studio/customers (salt okunur belirteç) DEĞİŞMEDİ.
import { body, db, deviceCtx, fail, ok, rateLimited } from "@/lib/content-studio/http";
import * as S from "@/lib/content-studio/service";
import { CsError } from "@/lib/content-studio/core";
import { supabaseBlobStore } from "@/lib/content-studio/store";
import { hasSupabaseConfig } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
type P = { params: Promise<{ path: string[] }> };

export async function GET(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    const { ctx, device } = await deviceCtx(req);
    if (path[0] === "files" && path[1]) return ok(await S.deviceFileUrl(ctx, device, path[1]));
    if (path[0] === "images" && path[1]) return ok(await S.deviceImageUrl(ctx, device, path[1]));
    if (path[0] === "brand" && path[1]) return ok(await S.getBrand(ctx, path[1]));
    if (path[0] === "me") return ok({ id: device.id, label: device.label, integrationVersion: "1.0" });
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}

export async function POST(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    if (path[0] === "pair") { // kimliksiz tek uç: tek kullanımlık, 10 dk'lık, 5 denemeli kod + IP hız sınırı
      if (!hasSupabaseConfig()) throw new CsError(503, "yapilandirma", "Sunucu yapılandırması eksik.");
      const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
      if (rateLimited(`pair:${ip}`, 10)) throw new CsError(429, "cok_istek", "Çok fazla deneme.");
      const b = await body(req, 8 * 1024);
      return ok(await S.pairDevice({ db: db(), blobs: supabaseBlobStore(), actor: { type: "sistem", id: "eslestirme" } }, b), 201);
    }
    const { ctx, device } = await deviceCtx(req);
    const b = await body(req, 512 * 1024);
    switch (path[0]) {
      case "heartbeat": return ok(await S.heartbeat(ctx, device, b));
      case "claim": return ok(await S.claimJob(ctx, device));
      case "approvals": return ok(await S.syncApprovals(ctx, device, b));
      case "jobs": {
        const id = path[1]; if (!id) break;
        if (path[2] === "progress") return ok(await S.jobProgress(ctx, device, id, b));
        if (path[2] === "upload-url") return ok(await S.signResultUpload(ctx, device, id, b));
        if (path[2] === "images") return ok(await S.reportImage(ctx, device, id, b));
        if (path[2] === "finish") return ok(await S.finishJob(ctx, device, id, b));
        break;
      }
    }
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}

export async function PUT(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    const { ctx } = await deviceCtx(req);
    const b = await body(req);
    if (path[0] === "brand" && path[1]) { const r = await S.putBrand(ctx, path[1], { data: b.data ?? {}, baseVersion: typeof b.baseVersion === "number" ? b.baseVersion : null, clear: [], note: "Masaüstünden" }); return ok(r, r.ok ? 200 : 409); }
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}
