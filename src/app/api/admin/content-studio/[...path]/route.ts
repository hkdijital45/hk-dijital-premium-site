// AI İçerik Stüdyosu — yönetici API'si (oturum çerezi + modül yetkisi + aynı köken). Uzun iş yok; üretim Mac'te.
import { adminCtx, body, fail, featureStatus, ok } from "@/lib/content-studio/http";
import * as S from "@/lib/content-studio/service";
import { CsError, uuidOrThrow } from "@/lib/content-studio/core";
import { supabaseRest } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
type P = { params: Promise<{ path: string[] }> };
const qs = (req: Request) => new URL(req.url).searchParams;

export async function GET(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    if (path[0] === "status") return ok({ ...(await featureStatus()), integrationVersion: "1.0", apiVersion: 1 });
    const c = await adminCtx(req); const q = qs(req);
    switch (path[0]) {
      case "overview": return ok(await S.overview(c));
      case "companies": return ok({ companies: await supabaseRest("companies?select=id,name,sector,city,status&order=name.asc&limit=500") });
      case "brand": return ok(await S.getBrand(c, uuidOrThrow(path[1], "müşteri")));
      case "files": return ok({ files: await S.listFiles(c, uuidOrThrow(q.get("companyId"), "müşteri"), q.get("kind") || undefined) });
      case "projects": return ok({ projects: await S.listProjects(c, q.get("companyId") || undefined) });
      case "jobs": return path[1] ? ok(await S.jobDetail(c, path[1])) : ok({ jobs: await S.listJobs(c, { status: q.get("status") || undefined, companyId: q.get("companyId") || undefined, kind: q.get("kind") || undefined }) });
      case "images": return path[1] ? ok(await S.imageDetail(c, path[1])) : ok({ images: await S.listImages(c, { companyId: q.get("companyId") || undefined, approval: q.get("approval") || undefined, projectId: q.get("projectId") || undefined, from: q.get("from") || undefined, to: q.get("to") || undefined, limit: Number(q.get("limit") || 60), offset: Number(q.get("offset") || 0) }) });
      case "revisions": return ok({ revisions: await S.listRevisions(c, { status: q.get("status") || undefined }) });
      case "qc": return ok({ qc: await S.listQc(c, { manualOnly: q.get("manual") === "1" }) });
      case "approvals": return ok({ images: await S.listApprovals(c, { status: q.get("status") || undefined, companyId: q.get("companyId") || undefined }) });
      case "calendar": return ok({ entries: await S.listCalendar(c, { from: q.get("from") || "", to: q.get("to") || "", companyId: q.get("companyId") || undefined }) });
      case "deliveries": return ok({ deliveries: await S.listDeliveries(c, q.get("companyId") || undefined) });
      case "devices": return ok({ devices: await S.listDevices(c) });
      case "settings": return ok(await S.getSettings(c));
      case "audit": return ok({ audit: await S.listAudit(c) });
    }
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}

export async function POST(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    const c = await adminCtx(req);
    if (path[0] === "files") { // multipart; içerik baytlardan doğrulanır
      const len = Number(req.headers.get("content-length") || 0); if (len > 4.4 * 1024 * 1024) throw new CsError(413, "buyuk", "Dosya çok büyük (en fazla 4 MB).");
      const fd = await req.formData(); const f = fd.get("file");
      if (!(f instanceof File)) throw new CsError(400, "dosya", "Dosya seçilmedi.");
      const r = await S.uploadFile(c, { companyId: String(fd.get("companyId") || ""), kind: String(fd.get("kind") || ""), bytes: new Uint8Array(await f.arrayBuffer()), declaredMime: f.type || undefined, label: String(fd.get("label") || f.name || ""), variant: String(fd.get("variant") || "") });
      return ok(r, r.duplicate ? 200 : 201);
    }
    const b = await body(req);
    switch (path[0]) {
      case "projects": return ok(await S.createProject(c, b), 201);
      case "jobs": if (path[1] && path[2]) return ok(await S.jobAction(c, path[1], path[2], b)); break;
      case "approvals": return ok({ images: await S.setApproval(c, b.imageIds ?? [], b.status, b.note) });
      case "revisions": return ok(await S.createRevision(c, uuidOrThrow(b.imageId, "görsel"), b), 201);
      case "calendar": return ok(await S.upsertCalendar(c, b));
      case "deliveries": return ok(await S.createDelivery(c, b), 201);
      case "devices":
        if (path[1] === "pairing-code") return ok(await S.createPairingCode(c, b.label), 201);
        if (path[1] && path[2] === "revoke") return ok(await S.revokeDevice(c, path[1]));
        break;
      case "notifications": return ok(await S.markNotificationsRead(c, b.ids ?? []));
    }
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}

export async function PUT(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    const c = await adminCtx(req); const b = await body(req);
    if (path[0] === "brand") { const r = await S.putBrand(c, uuidOrThrow(path[1], "müşteri"), { data: b.data ?? {}, baseVersion: typeof b.baseVersion === "number" ? b.baseVersion : null, clear: Array.isArray(b.clear) ? b.clear : [], note: b.note }); return ok(r, r.ok ? 200 : 409); }
    if (path[0] === "settings") return ok(await S.putSettings(c, b));
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request, { params }: P) {
  const path = (await params).path ?? [];
  try {
    const c = await adminCtx(req);
    if (path[0] === "files" && path[1]) return ok(await S.deleteFile(c, path[1]));
    throw new CsError(404, "yok", "Bilinmeyen uç.");
  } catch (e) { return fail(e); }
}
