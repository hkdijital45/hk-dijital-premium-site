// AI İçerik Stüdyosu — iş kuralları. Route'lar ince sarmalayıcıdır; tüm yetki/doğrulama/durum geçişi burada.
import { randomUUID } from "node:crypto";
import type { BlobStore, Db, Row } from "./store.ts";
import {
  CsError, DEFAULT_LIMITS, DEVICE_TOKEN_RE, INTEGRATION_VERSION, OFFLINE_AFTER_MS, TERMINAL, assertTransition, cancelPlan, cleanText, clampInt, costCheck,
  deviceState, isUuid, isoDate, mergeBrand, newDeviceToken, newPairingCode, normalizePairingCode, normalizeRows, retryAllowed, rowTotal, safeEqualHex,
  sanitizeLimits, sanitizeSettings, settingsSnapshot, sha256Hex, storagePath, uuidOrThrow, validateUpload, type CostLimits, type JobStatus,
} from "./core.ts";

export interface Actor { type: "admin" | "cihaz" | "sistem"; id: string; label?: string }
export interface Ctx { db: Db; blobs: BlobStore; actor: Actor; now?: () => Date }
const nowIso = (c: Ctx) => (c.now ? c.now() : new Date()).toISOString();
const SIGN_SECONDS = 600; // imzalı URL'ler 10 dk geçerli
const LEASE_SECONDS = 300;

async function audit(c: Ctx, action: string, entity: string, entityId: string | null, detail?: Row) {
  try { await c.db.insert("cs_audit_log", { actor_type: c.actor.type, actor_id: c.actor.id, action, entity, entity_id: entityId, detail: detail ?? null, created_at: nowIso(c) }); } catch { /* denetim yazılamazsa işlem bozulmaz */ }
}
async function notify(c: Ctx, kind: string, title: string, body: string, entity?: string, entityId?: string) {
  try { await c.db.insert("cs_notifications", { kind, title, body, entity: entity ?? null, entity_id: entityId ?? null, created_at: nowIso(c) }); } catch { /* */ }
}
async function one<T extends Row>(c: Ctx, table: string, id: string, name: string): Promise<T> {
  const r = (await c.db.select<T>(table, { id: uuidOrThrow(id, name) }, { limit: 1 }))[0];
  if (!r) throw new CsError(404, "bulunamadi", `${name[0].toLocaleUpperCase("tr")}${name.slice(1)} bulunamadı.`);
  return r;
}

// ── Özellik bayrağı: migration uygulanmış mı? ────────────────────────────────────────
export async function schemaReady(db: Db) {
  try { await db.select("cs_settings", {}, { limit: 1, select: "key" }); await db.select("cs_jobs", {}, { limit: 1, select: "id" }); return true; } catch { return false; }
}

// ── Ayarlar ──────────────────────────────────────────────────────────────────────
export interface StoragePolicy { keepVersions: number; uploadOriginals: boolean; thumbMaxPx: number }
export const DEFAULT_STORAGE: StoragePolicy = { keepVersions: 5, uploadOriginals: true, thumbMaxPx: 480 };
export async function getSettings(c: Ctx) {
  const rows = await c.db.select<{ key: string; value: any }>("cs_settings");
  const m = Object.fromEntries(rows.map(r => [r.key, r.value]));
  const sp = m.storage ?? {};
  return {
    limits: sanitizeLimits(m.limits ?? DEFAULT_LIMITS),
    storage: { keepVersions: clampInt(sp.keepVersions, 1, 50, DEFAULT_STORAGE.keepVersions), uploadOriginals: sp.uploadOriginals !== false, thumbMaxPx: clampInt(sp.thumbMaxPx, 160, 1080, DEFAULT_STORAGE.thumbMaxPx) } as StoragePolicy,
    worker: { concurrency: 1, pollSeconds: clampInt(m.worker?.pollSeconds, 15, 300, 30) },
  };
}
export async function putSettings(c: Ctx, input: Row) {
  const cur = await getSettings(c);
  const next = {
    limits: input.limits ? sanitizeLimits({ ...cur.limits, ...input.limits }) : cur.limits,
    storage: input.storage ? { keepVersions: clampInt(input.storage.keepVersions, 1, 50, cur.storage.keepVersions), uploadOriginals: input.storage.uploadOriginals !== false, thumbMaxPx: clampInt(input.storage.thumbMaxPx, 160, 1080, cur.storage.thumbMaxPx) } : cur.storage,
    worker: input.worker ? { pollSeconds: clampInt(input.worker.pollSeconds, 15, 300, cur.worker.pollSeconds) } : { pollSeconds: cur.worker.pollSeconds },
  };
  for (const [key, value] of Object.entries(next)) {
    const ex = await c.db.select("cs_settings", { key }, { limit: 1 });
    if (ex.length) await c.db.update("cs_settings", { key }, { value, updated_at: nowIso(c) }); else await c.db.insert("cs_settings", { key, value, updated_at: nowIso(c) });
  }
  await audit(c, "ayarlar_guncellendi", "cs_settings", null, next);
  return getSettings(c);
}

// ── Marka hafızası ────────────────────────────────────────────────────────────────
export async function getBrand(c: Ctx, companyId: string) {
  uuidOrThrow(companyId, "müşteri");
  const b = (await c.db.select("cs_brand_profiles", { company_id: companyId }, { limit: 1 }))[0];
  const history = await c.db.select("cs_brand_profile_history", { company_id: companyId }, { order: [{ col: "version", asc: false }], limit: 20, select: "version,source,note,created_at" });
  return { version: b?.version ?? 0, data: b?.data ?? {}, updatedAt: b?.updated_at ?? null, source: b?.updated_source ?? null, history };
}
export async function putBrand(c: Ctx, companyId: string, input: { data: Row; baseVersion: number | null; clear?: string[]; note?: string }) {
  uuidOrThrow(companyId, "müşteri");
  if (!(await c.db.select("companies", { id: companyId }, { limit: 1, select: "id" })).length) throw new CsError(404, "musteri_yok", "Müşteri bulunamadı.");
  const cur = (await c.db.select("cs_brand_profiles", { company_id: companyId }, { limit: 1 }))[0];
  let serverChanged: string[] | undefined;
  if (cur && input.baseVersion != null && input.baseVersion < cur.version) {
    const base = (await c.db.select("cs_brand_profile_history", { company_id: companyId, version: input.baseVersion }, { limit: 1 }))[0];
    if (base) serverChanged = Object.keys({ ...base.data, ...cur.data }).filter(k => JSON.stringify(base.data?.[k]) !== JSON.stringify(cur.data?.[k]));
  }
  const m = mergeBrand(cur ? { version: cur.version, data: cur.data } : null, input.data ?? {}, input.baseVersion, input.clear ?? [], serverChanged);
  if (!m.ok) { await audit(c, "marka_cakisma", "cs_brand_profiles", companyId, { fields: m.fields }); return m; }
  if (!m.changed.length) return { ...m, unchanged: true };
  const source = c.actor.type === "cihaz" ? "masaustu" : "web";
  if (cur) {
    const upd = await c.db.update("cs_brand_profiles", { company_id: companyId, version: cur.version }, { data: m.data, version: m.version, updated_source: source, updated_by: c.actor.id, updated_at: nowIso(c) });
    if (!upd.length) return { ok: false as const, conflict: true as const, serverVersion: -1, server: {}, fields: ["eszamanli_guncelleme"] }; // optimistik kilit
  } else await c.db.insert("cs_brand_profiles", { company_id: companyId, data: m.data, version: m.version, updated_source: source, updated_by: c.actor.id, updated_at: nowIso(c) });
  await c.db.insert("cs_brand_profile_history", { company_id: companyId, version: m.version, data: m.data, source, note: cleanText(input.note, 200) || `Değişen: ${m.changed.join(", ")}`, created_at: nowIso(c) });
  await audit(c, "marka_guncellendi", "cs_brand_profiles", companyId, { version: m.version, changed: m.changed });
  return m;
}

// ── Dosyalar (logo / referans / ürün) ──────────────────────────────────────────────
export async function uploadFile(c: Ctx, o: { companyId: string; kind: string; bytes: Uint8Array; declaredMime?: string; label?: string; variant?: string }) {
  uuidOrThrow(o.companyId, "müşteri");
  const v = validateUpload(o.kind, o.bytes, o.declaredMime);
  const dup = (await c.db.select("cs_files", { company_id: o.companyId, kind: o.kind, sha256: v.sha256, deleted_at: null }, { limit: 1 }))[0];
  if (dup) return { file: dup, duplicate: true };
  const path = storagePath(o.companyId, o.kind, `${v.sha256.slice(0, 32)}.${v.ext}`);
  await c.blobs.put(path, o.bytes, v.mime);
  const [file] = await c.db.insert("cs_files", { company_id: o.companyId, kind: o.kind, variant: cleanText(o.variant, 30) || null, label: cleanText(o.label, 120) || null, storage_path: path, sha256: v.sha256, mime: v.mime, bytes: v.bytes, width: v.width, height: v.height, has_alpha: v.hasAlpha, created_by: c.actor.id, created_at: nowIso(c) });
  await audit(c, "dosya_yuklendi", "cs_files", file.id, { kind: o.kind, bytes: v.bytes });
  return { file, duplicate: false };
}
export async function listFiles(c: Ctx, companyId: string, kind?: string) {
  const files = await c.db.select("cs_files", { company_id: uuidOrThrow(companyId, "müşteri"), deleted_at: null, ...(kind ? { kind } : {}) }, { order: [{ col: "created_at", asc: false }], limit: 200 });
  return Promise.all(files.map(async f => ({ ...f, url: await c.blobs.signDownload(f.storage_path, SIGN_SECONDS).catch(() => null) })));
}
export async function deleteFile(c: Ctx, id: string) {
  const f = await one(c, "cs_files", id, "dosya");
  await c.db.update("cs_files", { id: f.id }, { deleted_at: nowIso(c) }); // yumuşak silme: eski işlerin anlık kopyası bozulmaz
  await audit(c, "dosya_silindi", "cs_files", f.id);
  return { ok: true };
}

// ── Projeler ve işler ─────────────────────────────────────────────────────────────
async function aiUsedToday(c: Ctx) {
  const since = nowIso(c).slice(0, 10) + "T00:00:00.000Z";
  const jobs = await c.db.select("cs_jobs", { created_at: { gte: since }, simulated: false, kind: { in: ["uretim", "revizyon"] } }, { select: "total,settings_snapshot,status" });
  return jobs.filter(j => j.status !== "iptal" && j.settings_snapshot?.settings?.model !== "local_template").reduce((s, j) => s + (j.total || 0), 0);
}
export async function createProject(c: Ctx, input: Row) {
  const companyId = uuidOrThrow(input.companyId, "müşteri");
  const company = (await c.db.select("companies", { id: companyId }, { limit: 1, select: "id,name" }))[0];
  if (!company) throw new CsError(404, "musteri_yok", "Müşteri bulunamadı (HK Admin müşteri kaydı kullanılır; yeni müşteri oluşturulmaz).");
  const kind = ["ozel", "hizli", "aylik"].includes(input.kind) ? input.kind : "ozel";
  const rows = normalizeRows(input.rows);
  const total = rows.reduce((s, r) => s + rowTotal(r), 0);
  const settings = sanitizeSettings(input.settings);
  const simulated = input.simulated === true;
  const start = isoDate(input.startDate), end = isoDate(input.endDate);
  if (start && end && end < start) throw new CsError(400, "tarih", "Bitiş tarihi başlangıçtan önce olamaz.");
  const idem = cleanText(input.idempotencyKey, 80) || randomUUID();
  const existing = (await c.db.select("cs_jobs", { idempotency_key: idem }, { limit: 1 }))[0];
  if (existing) return { project: (await c.db.select("cs_projects", { id: existing.project_id }, { limit: 1 }))[0], job: existing, duplicate: true };
  const { limits } = await getSettings(c);
  const usesAi = !simulated && settings.model !== "local_template";
  const cc = costCheck({ aiItems: usesAi ? total : 0, usedToday: await aiUsedToday(c), limits, kind: "uretim" });
  if (!cc.ok && !(cc as any).soft) throw new CsError(402, "maliyet_siniri", cc.reason);
  const brand = (await c.db.select("cs_brand_profiles", { company_id: companyId }, { limit: 1 }))[0];
  const name = cleanText(input.name, 120) || `${company.name} — ${kind === "aylik" ? "Aylık plan" : kind === "hizli" ? "Hızlı görsel" : "Üretim"}`;
  const [project] = await c.db.insert("cs_projects", { company_id: companyId, name, kind, status: input.start === false ? "planlandi" : "kuyrukta", settings, rows, start_date: start, end_date: end, total_items: total, is_test: simulated, created_by: c.actor.id, created_at: nowIso(c), updated_at: nowIso(c) });
  const snap = settingsSnapshot(brand ? { ...brand.data, __version: brand.version } : null, settings, rows, { projectName: name, companyName: company.name, startDate: start, endDate: end, kind, simulated });
  const [job] = await c.db.insert("cs_jobs", { project_id: project.id, company_id: companyId, kind: "uretim", status: input.start === false ? "duraklatildi" : "beklemede", priority: clampInt(input.priority, 1, 9, 5), settings_snapshot: snap, idempotency_key: idem, simulated, total, created_by: c.actor.id, created_at: nowIso(c), updated_at: nowIso(c) });
  await audit(c, "proje_olusturuldu", "cs_projects", project.id, { total, simulated, jobId: job.id });
  return { project, job, duplicate: false, costNote: cc.reason };
}
export async function listProjects(c: Ctx, companyId?: string) {
  return c.db.select("cs_projects", companyId ? { company_id: uuidOrThrow(companyId, "müşteri") } : {}, { order: [{ col: "created_at", asc: false }], limit: 200 });
}
export async function listJobs(c: Ctx, f: { status?: string; companyId?: string; kind?: string } = {}) {
  const w: Row = {}; if (f.status) w.status = f.status; if (f.kind) w.kind = f.kind; if (f.companyId) w.company_id = uuidOrThrow(f.companyId, "müşteri");
  return c.db.select("cs_jobs", w, { order: [{ col: "priority", asc: true }, { col: "created_at", asc: false }], limit: 300, select: "id,project_id,company_id,kind,status,priority,simulated,device_id,total,done,failed,progress_text,error,cancel_requested,provider_sent_at,attempt_count,created_at,updated_at,started_at,finished_at" });
}
export async function jobDetail(c: Ctx, id: string) {
  const job = await one(c, "cs_jobs", id, "iş");
  const attempts = await c.db.select("cs_job_attempts", { job_id: job.id }, { order: [{ col: "started_at", asc: false }] });
  const images = await c.db.select("cs_images", { job_id: job.id }, { order: [{ col: "created_at", asc: true }], limit: 300 });
  return { job, attempts, images };
}
export async function jobAction(c: Ctx, id: string, action: string, opts: Row = {}) {
  const job = await one(c, "cs_jobs", id, "iş");
  const t = nowIso(c);
  const set = async (status: JobStatus, extra: Row = {}) => { assertTransition(job.status, status); const r = await c.db.update("cs_jobs", { id: job.id, status: job.status }, { status, updated_at: t, ...extra }); if (!r.length) throw new CsError(409, "eszamanli", "İş durumu bu sırada değişti; sayfayı yenileyin."); return r[0]; };
  let out: Row;
  switch (action) {
    case "duraklat": out = await set("duraklatildi"); break;
    case "devam": case "baslat": out = await set("beklemede", { device_id: null, lease_until: null }); break;
    case "iptal": {
      const p = cancelPlan(job.status);
      if (p === "yok") throw new CsError(409, "iptal_edilemez", "Tamamlanmış/başarısız iş iptal edilemez.");
      out = p === "hemen" ? await set("iptal", { finished_at: t }) : (await c.db.update("cs_jobs", { id: job.id }, { cancel_requested: true, updated_at: t }))[0];
      break;
    }
    case "yeniden_dene": {
      const { limits } = await getSettings(c);
      const r = retryAllowed(job as any, opts.costAck === true && limits.costAck);
      if (!r.ok) throw new CsError(409, "yeniden_denenemez", r.reason);
      out = await set("beklemede", { error: null, device_id: null, lease_until: null, cancel_requested: false, provider_sent_at: null, finished_at: null });
      break;
    }
    case "oncelik": out = (await c.db.update("cs_jobs", { id: job.id }, { priority: clampInt(opts.priority, 1, 9, job.priority), updated_at: t }))[0]; break;
    default: throw new CsError(400, "gecersiz_islem", "Geçersiz kuyruk işlemi.");
  }
  await audit(c, `is_${action}`, "cs_jobs", job.id, { from: job.status, to: out.status });
  return out;
}

// ── Görseller, onaylar, revizyonlar ────────────────────────────────────────────────
export async function listImages(c: Ctx, f: { companyId?: string; approval?: string; projectId?: string; from?: string; to?: string; limit?: number; offset?: number } = {}): Promise<Row[]> {
  const w: Row = {};
  if (f.companyId) w.company_id = uuidOrThrow(f.companyId, "müşteri");
  if (f.projectId) w.project_id = uuidOrThrow(f.projectId, "proje");
  if (f.approval && ["bekliyor", "onaylandi", "reddedildi", "revizyon"].includes(f.approval)) w.approval = f.approval;
  if (isoDate(f.from)) w.created_at = { gte: `${f.from}T00:00:00.000Z` };
  const images = await c.db.select("cs_images", w, { order: [{ col: "created_at", asc: false }], limit: clampInt(f.limit, 1, 200, 60), offset: clampInt(f.offset, 0, 100000, 0) });
  const filtered = isoDate(f.to) ? images.filter(i => i.created_at <= `${f.to}T23:59:59.999Z`) : images;
  return Promise.all(filtered.map(async i => {
    const v = (await c.db.select("cs_image_versions", { image_id: i.id, version: i.current_version }, { limit: 1 }))[0];
    return { ...i, thumbUrl: v ? await c.blobs.signDownload(v.thumb_path || v.storage_path, SIGN_SECONDS).catch(() => null) : null };
  }));
}
export async function imageDetail(c: Ctx, id: string) {
  const image = await one(c, "cs_images", id, "görsel");
  const versions = await c.db.select("cs_image_versions", { image_id: image.id }, { order: [{ col: "version", asc: false }] });
  const vs: Row[] = await Promise.all(versions.map(async v => ({ ...v, url: await c.blobs.signDownload(v.storage_path, SIGN_SECONDS).catch(() => null), thumbUrl: v.thumb_path ? await c.blobs.signDownload(v.thumb_path, SIGN_SECONDS).catch(() => null) : null })));
  const qc = versions.length ? await c.db.select("cs_qc_results", { image_version_id: { in: versions.map(v => v.id) } }) : [];
  const approvals = await c.db.select("cs_approvals", { image_id: image.id }, { order: [{ col: "created_at", asc: false }], limit: 50 });
  const revisions = await c.db.select("cs_revisions", { image_id: image.id }, { order: [{ col: "created_at", asc: false }], limit: 50 });
  return { image, versions: vs, qc, approvals, revisions };
}
export async function setApproval(c: Ctx, imageIds: string[], status: string, note?: string) {
  if (!["onaylandi", "reddedildi", "bekliyor"].includes(status)) throw new CsError(400, "gecersiz_onay", "Geçersiz onay durumu.");
  const ids = [...new Set(imageIds)].filter(isUuid).slice(0, 200);
  if (!ids.length) throw new CsError(400, "secim_yok", "Görsel seçilmedi.");
  const out: Row[] = [];
  for (const id of ids) {
    const img = (await c.db.select("cs_images", { id }, { limit: 1 }))[0]; if (!img) continue;
    await c.db.insert("cs_approvals", { image_id: id, status, note: cleanText(note, 500) || null, source: "web", sync_id: `web:${randomUUID()}`, actor: c.actor.id, created_at: nowIso(c) });
    out.push((await c.db.update("cs_images", { id }, { approval: status, approval_version: img.current_version, updated_at: nowIso(c) }))[0]);
  }
  await audit(c, "onay", "cs_images", null, { status, count: out.length });
  return out;
}
export async function createRevision(c: Ctx, imageId: string, input: Row) {
  const img = await one(c, "cs_images", imageId, "görsel");
  const kind = input.kind === "logo" ? "logo" : "yapay_zeka";
  const note = cleanText(input.note, 1500); if (!note) throw new CsError(400, "not_yok", "Revizyon notu gerekli.");
  const params: Row = kind === "logo" ? sanitizeSettings({ logoPos: input.logoPos, logoSize: input.logoSize, logoOpacity: input.logoOpacity, useLogo: true }) : {};
  const simulated = input.simulated === true;
  if (kind === "yapay_zeka" && !simulated) {
    const { limits } = await getSettings(c);
    const prev = await c.db.count("cs_revisions", { image_id: img.id, kind: "yapay_zeka", status: { neq: "iptal" } });
    const cc = costCheck({ aiItems: 1, usedToday: await aiUsedToday(c), limits, kind: "revizyon", revisionsForImage: prev });
    if (!cc.ok && !(cc as any).soft) throw new CsError(402, "maliyet_siniri", cc.reason);
  }
  const [rev] = await c.db.insert("cs_revisions", { image_id: img.id, kind, note, params, status: "beklemede", created_by: c.actor.id, created_at: nowIso(c) });
  const snap = Object.freeze({ v: 1, integration: INTEGRATION_VERSION, revision: { kind, note, params }, localAssetId: img.local_asset_id, baseVersion: img.current_version, simulated, frozenAt: nowIso(c) });
  const [job] = await c.db.insert("cs_jobs", { project_id: img.project_id, company_id: img.company_id, kind: kind === "logo" ? "logo_revizyon" : "revizyon", status: "beklemede", priority: 2, settings_snapshot: snap, idempotency_key: `rev:${rev.id}`, simulated: kind === "logo" || simulated, total: 1, source_image_id: img.id, revision_id: rev.id, created_by: c.actor.id, created_at: nowIso(c), updated_at: nowIso(c) });
  await c.db.update("cs_revisions", { id: rev.id }, { job_id: job.id });
  await c.db.update("cs_images", { id: img.id }, { approval: "revizyon", updated_at: nowIso(c) });
  await c.db.insert("cs_approvals", { image_id: img.id, status: "revizyon", note, source: "web", sync_id: `web:${randomUUID()}`, actor: c.actor.id, created_at: nowIso(c) });
  await audit(c, "revizyon_istendi", "cs_revisions", rev.id, { kind, jobId: job.id });
  return { revision: { ...rev, job_id: job.id }, job };
}
export async function listRevisions(c: Ctx, f: { status?: string } = {}) {
  const revs = await c.db.select("cs_revisions", f.status ? { status: f.status } : {}, { order: [{ col: "created_at", asc: false }], limit: 200 });
  return revs;
}
export async function listQc(c: Ctx, f: { manualOnly?: boolean } = {}) {
  return c.db.select("cs_qc_results", f.manualOnly ? { manual_review: true } : {}, { order: [{ col: "created_at", asc: false }], limit: 200 });
}
export async function listApprovals(c: Ctx, f: { status?: string; companyId?: string } = {}) {
  const w: Row = {}; if (f.status) w.approval = f.status; if (f.companyId) w.company_id = uuidOrThrow(f.companyId, "müşteri");
  return c.db.select("cs_images", w, { order: [{ col: "updated_at", asc: false }], limit: 200, select: "id,company_id,project_id,code,title,format,category,approval,approval_version,current_version,updated_at" });
}

// ── Takvim (yalnız planlama) ───────────────────────────────────────────────────────
export async function listCalendar(c: Ctx, f: { from: string; to: string; companyId?: string }) {
  const from = isoDate(f.from), to = isoDate(f.to); if (!from || !to) throw new CsError(400, "tarih", "Geçerli tarih aralığı gerekli.");
  const w: Row = { date: { gte: from } }; if (f.companyId) w.company_id = uuidOrThrow(f.companyId, "müşteri");
  return (await c.db.select("cs_calendar_entries", w, { order: [{ col: "date", asc: true }], limit: 1000 })).filter(e => e.date <= to);
}
export async function upsertCalendar(c: Ctx, input: Row) {
  const date = isoDate(input.date); if (!date) throw new CsError(400, "tarih", "Geçerli tarih gerekli.");
  const status = ["planlandi", "hazir", "paylasildi_elle", "iptal"].includes(input.status) ? input.status : "planlandi";
  const row = { date, time: /^\d{2}:\d{2}$/.test(input.time ?? "") ? input.time : null, title: cleanText(input.title, 160) || "Planlı içerik", category: cleanText(input.category, 80) || null, format: cleanText(input.format, 40) || null, status, note: cleanText(input.note, 500) || null };
  if (input.id) { const e = await one(c, "cs_calendar_entries", input.id, "takvim kaydı"); return (await c.db.update("cs_calendar_entries", { id: e.id }, row))[0]; }
  const [e] = await c.db.insert("cs_calendar_entries", { ...row, company_id: uuidOrThrow(input.companyId, "müşteri"), image_id: isUuid(input.imageId) ? input.imageId : null, created_at: nowIso(c) });
  return e;
}

// ── Teslim paketleri (ZIP Mac'te hazırlanır; Vercel'de uzun iş yok) ─────────────────
export async function createDelivery(c: Ctx, input: Row) {
  const companyId = uuidOrThrow(input.companyId, "müşteri");
  const imageIds: string[] = Array.isArray(input.imageIds) ? input.imageIds.filter(isUuid).slice(0, 300) : [];
  const imgs = imageIds.length ? await c.db.select("cs_images", { id: { in: imageIds }, company_id: companyId }) : await c.db.select("cs_images", { company_id: companyId, approval: "onaylandi" }, { limit: 300 });
  if (!imgs.length) throw new CsError(400, "gorsel_yok", "Pakete eklenecek (onaylı) görsel yok.");
  const snap = Object.freeze({ v: 1, integration: INTEGRATION_VERSION, delivery: { name: cleanText(input.name, 120) || "Teslim paketi", localAssetIds: imgs.map(i => i.local_asset_id), imageIds: imgs.map(i => i.id), format: ["png", "jpg"].includes(input.format) ? input.format : "png" }, frozenAt: nowIso(c) });
  const [job] = await c.db.insert("cs_jobs", { company_id: companyId, project_id: null, kind: "teslim_zip", status: "beklemede", priority: 4, settings_snapshot: snap, idempotency_key: `zip:${randomUUID()}`, simulated: true, total: imgs.length, created_by: c.actor.id, created_at: nowIso(c), updated_at: nowIso(c) });
  await audit(c, "teslim_paketi_istendi", "cs_jobs", job.id, { count: imgs.length });
  return job;
}
export async function listDeliveries(c: Ctx, companyId?: string) {
  const jobs = await c.db.select("cs_jobs", { kind: "teslim_zip", ...(companyId ? { company_id: uuidOrThrow(companyId, "müşteri") } : {}) }, { order: [{ col: "created_at", asc: false }], limit: 100 });
  return Promise.all(jobs.map(async j => ({ ...j, settings_snapshot: undefined, name: j.settings_snapshot?.delivery?.name, url: j.status === "tamamlandi" && j.result?.zipPath ? await c.blobs.signDownload(j.result.zipPath, SIGN_SECONDS).catch(() => null) : null })));
}

// ── Cihazlar: eşleştirme, iptal ────────────────────────────────────────────────────
export async function createPairingCode(c: Ctx, label: string) {
  const code = newPairingCode();
  await c.db.insert("cs_pairing_codes", { code_hash: sha256Hex(normalizePairingCode(code)), label: cleanText(label, 60) || "Mac", expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), created_by: c.actor.id, created_at: nowIso(c) });
  await audit(c, "eslestirme_kodu", "cs_pairing_codes", null, { label });
  return { code, expiresInSeconds: 600 }; // kod yalnız bir kez gösterilir; veritabanında özeti kalır
}
export async function listDevices(c: Ctx) {
  const ds = await c.db.select("cs_devices", {}, { order: [{ col: "created_at", asc: false }], select: "id,label,platform,app_version,integration_version,capabilities,status,active_job_id,last_seen_at,revoked_at,created_at" });
  return ds.map(d => ({ ...d, state: deviceState(d as any) }));
}
export async function revokeDevice(c: Ctx, id: string) {
  const d = await one(c, "cs_devices", id, "cihaz");
  await c.db.update("cs_devices", { id: d.id }, { revoked_at: nowIso(c), status: "iptal" });
  // Bu cihaza atanmış ve sağlayıcıya GÖNDERİLMEMİŞ işler kuyruğa döner; gönderilmiş olanlar manuel incelemeye düşer (maliyet tekrarı yok).
  for (const j of await c.db.select("cs_jobs", { device_id: d.id, status: { in: ["atandi", "calisiyor"] } })) {
    await c.db.update("cs_jobs", { id: j.id }, j.provider_sent_at ? { status: "manuel_inceleme", error: "Cihaz iptal edildi; sağlayıcıya gönderilmiş iş otomatik tekrar edilmez.", updated_at: nowIso(c) } : { status: "beklemede", device_id: null, lease_until: null, updated_at: nowIso(c) });
  }
  await audit(c, "cihaz_iptal", "cs_devices", d.id);
  return { ok: true };
}
export async function pairDevice(c: Ctx, input: Row) {
  const norm = normalizePairingCode(input.code);
  if (norm.length !== 8) throw new CsError(400, "kod", "Geçersiz eşleştirme kodu.");
  const pc = (await c.db.select("cs_pairing_codes", { code_hash: sha256Hex(norm) }, { limit: 1 }))[0];
  if (!pc || pc.used_at || Date.parse(pc.expires_at) < Date.now() || pc.attempts >= 5) throw new CsError(401, "kod", "Eşleştirme kodu geçersiz, kullanılmış veya süresi dolmuş.");
  const used = await c.db.update("cs_pairing_codes", { id: pc.id, used_at: null }, { used_at: nowIso(c), attempts: pc.attempts + 1 });
  if (!used.length) throw new CsError(401, "kod", "Eşleştirme kodu zaten kullanıldı.");
  const token = newDeviceToken();
  const [d] = await c.db.insert("cs_devices", { label: cleanText(input.label, 60) || pc.label, token_hash: sha256Hex(token), platform: cleanText(input.platform, 40) || null, app_version: cleanText(input.appVersion, 20) || null, integration_version: cleanText(input.integrationVersion, 20) || null, capabilities: sanitizeCaps(input.capabilities), status: "cevrimici", last_seen_at: nowIso(c), created_by: pc.created_by, created_at: nowIso(c) });
  await c.db.update("cs_pairing_codes", { id: pc.id }, { device_id: d.id });
  await audit({ ...c, actor: { type: "cihaz", id: d.id } }, "cihaz_eslesti", "cs_devices", d.id, { label: d.label });
  await notify(c, "cihaz", "Yeni Mac eşleştirildi", `${d.label} uzaktan üretim için eşleştirildi.`, "cs_devices", d.id);
  return { token, deviceId: d.id, label: d.label }; // belirteç yalnız bu yanıtta döner; Mac Keychain'e yazar
}
const sanitizeCaps = (v: unknown) => { const s = (v && typeof v === "object" ? v : {}) as Row; return { codex: s.codex === true, localTemplate: s.localTemplate !== false, vision: s.vision === true, maxConcurrency: 1 }; };
/** Cihaz kimliği: Bearer hkd_… → SHA-256 → cs_devices. Kullanıcı oturumundan tamamen ayrıdır. */
export async function authDevice(db: Db, header: string | null) {
  const m = /^Bearer\s+(\S+)$/.exec(header || ""); const tok = m?.[1] ?? "";
  if (!DEVICE_TOKEN_RE.test(tok)) throw new CsError(401, "yetkisiz", "Cihaz belirteci gerekli.");
  const h = sha256Hex(tok);
  const d = (await db.select("cs_devices", { token_hash: h }, { limit: 1 }))[0];
  if (!d || !safeEqualHex(d.token_hash, h)) throw new CsError(401, "yetkisiz", "Geçersiz cihaz belirteci.");
  if (d.revoked_at) throw new CsError(401, "iptal", "Bu cihazın erişimi iptal edildi. Yeniden eşleştirin.");
  return d;
}

// ── Cihaz uçları ─────────────────────────────────────────────────────────────────
export async function heartbeat(c: Ctx, device: Row, input: Row) {
  const status = ["cevrimici", "calisiyor", "duraklatildi"].includes(input.status) ? input.status : "cevrimici";
  await c.db.update("cs_devices", { id: device.id }, { status, last_seen_at: nowIso(c), app_version: cleanText(input.appVersion, 20) || device.app_version, integration_version: cleanText(input.integrationVersion, 20) || device.integration_version, active_job_id: isUuid(input.activeJobId) ? input.activeJobId : null, capabilities: sanitizeCaps(input.capabilities) });
  const mine = await c.db.select("cs_jobs", { device_id: device.id, status: { in: ["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor"] } }, { select: "id,cancel_requested,status" });
  // Aktif işlerin lease süresi heartbeat ile uzar (Mac çalışıyor olduğu sürece başka cihaz almaz)
  for (const j of mine) await c.db.update("cs_jobs", { id: j.id }, { lease_until: new Date(Date.now() + LEASE_SECONDS * 1000).toISOString() });
  const pending = await c.db.count("cs_jobs", { status: "beklemede", cancel_requested: false });
  const settings = await getSettings(c);
  return { now: nowIso(c), pending, cancel: mine.filter(j => j.cancel_requested).map(j => j.id), limits: settings.limits, storage: settings.storage, worker: settings.worker, apiVersion: 1, integrationVersion: INTEGRATION_VERSION };
}
export async function claimJob(c: Ctx, device: Row): Promise<{ job: Row | null; reason?: string; company?: Row | null; brand?: Row | null; files: Row[]; sourceImage?: Row | null }> {
  const busy = await c.db.count("cs_jobs", { device_id: device.id, status: { in: ["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor"] } });
  if (busy >= 1) return { job: null, files: [], reason: "Cihazın zaten aktif bir işi var (eşzamanlılık 1)." };
  const rows = await c.db.rpc<Row[]>("cs_claim_job", { p_device: device.id, p_lease_seconds: LEASE_SECONDS });
  const job = rows?.[0] ?? null;
  if (!job) return { job: null, files: [] };
  await c.db.insert("cs_sync_log", { device_id: device.id, direction: "web_to_mac", entity: "cs_jobs", entity_id: job.id, sync_id: `claim:${job.id}:${job.attempt_count}`, status: "atandi", created_at: nowIso(c) }).catch(() => {});
  const files = await c.db.select("cs_files", { company_id: job.company_id, deleted_at: null }, { select: "id,kind,variant,label,sha256,mime,bytes,width,height,has_alpha,created_at" });
  const company = (await c.db.select("companies", { id: job.company_id }, { limit: 1, select: "id,name,sector,city" }))[0] ?? null;
  const brand = (await c.db.select("cs_brand_profiles", { company_id: job.company_id }, { limit: 1 }))[0] ?? null;
  let sourceImage: Row | null = null;
  if (job.source_image_id) sourceImage = (await c.db.select("cs_images", { id: job.source_image_id }, { limit: 1, select: "id,local_asset_id,current_version,code" }))[0] ?? null;
  return { job, company, brand: brand ? { version: brand.version, data: brand.data } : null, files, sourceImage };
}
async function deviceJob(c: Ctx, device: Row, jobId: string) {
  const job = await one(c, "cs_jobs", jobId, "iş");
  if (job.device_id !== device.id) throw new CsError(403, "yetkisiz", "Bu iş bu cihaza atanmamış."); // nesne düzeyi yetki
  return job;
}
export async function jobProgress(c: Ctx, device: Row, jobId: string, input: Row) {
  const job = await deviceJob(c, device, jobId);
  if ((TERMINAL as string[]).includes(job.status)) throw new CsError(409, "bitti", "İş zaten sonuçlandı.");
  const patch: Row = { updated_at: nowIso(c), lease_until: new Date(Date.now() + LEASE_SECONDS * 1000).toISOString() };
  const to = input.status as JobStatus | undefined;
  if (to && to !== job.status) { if (!["calisiyor", "saglayiciya_gonderildi", "yukleniyor"].includes(to)) throw new CsError(400, "durum", "Bu uçtan yalnız ilerleme durumları bildirilebilir."); assertTransition(job.status, to); patch.status = to; if (to === "calisiyor" && !job.started_at) patch.started_at = nowIso(c); }
  if (input.providerSent === true && !job.provider_sent_at) patch.provider_sent_at = nowIso(c);
  if (input.done != null) patch.done = clampInt(input.done, 0, job.total || 10000, job.done);
  if (input.failed != null) patch.failed = clampInt(input.failed, 0, job.total || 10000, job.failed);
  if (input.text != null) patch.progress_text = cleanText(input.text, 300);
  if (input.promptText != null) patch.prompt_text = cleanText(input.promptText, 20000);
  const r = await c.db.update("cs_jobs", { id: job.id, status: job.status }, patch);
  if (!r.length) throw new CsError(409, "eszamanli", "İş durumu değişti.");
  return { ok: true, cancelRequested: !!job.cancel_requested };
}
export async function signResultUpload(c: Ctx, device: Row, jobId: string, input: Row) {
  const job = await deviceJob(c, device, jobId);
  if ((TERMINAL as string[]).includes(job.status)) throw new CsError(409, "bitti", "İş sonuçlandı.");
  const ext = ["png", "jpg", "webp", "zip"].includes(input.ext) ? input.ext : "png";
  if (ext === "zip" && job.kind !== "teslim_zip") throw new CsError(400, "tur", "ZIP yalnız teslim paketi işinde yüklenebilir.");
  const area = ext === "zip" ? "teslim" : input.thumb === true ? "kucuk" : "sonuc";
  const path = storagePath(job.company_id, area, `${job.id.slice(0, 8)}-${randomUUID()}.${ext}`);
  return { path, ...(await c.blobs.signUpload(path)) };
}
export async function reportImage(c: Ctx, device: Row, jobId: string, input: Row) {
  const job = await deviceJob(c, device, jobId);
  const syncId = cleanText(input.syncId, 120); if (!/^mac:[A-Za-z0-9:_-]{8,}$/.test(syncId)) throw new CsError(400, "sync", "Geçersiz senkron kimliği.");
  const dupe = (await c.db.select("cs_image_versions", { sync_id: syncId }, { limit: 1 }))[0];
  if (dupe) return { imageId: dupe.image_id, versionId: dupe.id, duplicate: true }; // tekrar gönderim (yeniden deneme) çift kayıt oluşturmaz
  const prefix = `${job.company_id}/`;
  for (const p of [input.path, input.thumbPath].filter(Boolean)) {
    if (typeof p !== "string" || !p.startsWith(prefix) || p.includes("..") || !/\/(sonuc|kucuk)\//.test(p) || !p.includes(`/${job.id.slice(0, 8)}-`)) throw new CsError(403, "yol", "Yükleme yolu bu işe ait değil.");
    if (!(await c.blobs.exists(p))) throw new CsError(409, "dosya_yok", "Dosya depolamaya yüklenmemiş; önce imzalı URL ile yükleyin.");
  }
  if (!/^[0-9a-f]{64}$/.test(input.sha256 ?? "")) throw new CsError(400, "sha", "Geçersiz SHA-256.");
  const localAssetId = cleanText(input.localAssetId, 80); if (!localAssetId) throw new CsError(400, "asset", "Yerel görsel kimliği gerekli.");
  let img = (await c.db.select("cs_images", { company_id: job.company_id, local_asset_id: localAssetId }, { limit: 1 }))[0];
  const version = clampInt(input.version, 1, 999, 1);
  if (!img) {
    [img] = await c.db.insert("cs_images", { company_id: job.company_id, project_id: job.project_id, job_id: job.id, local_asset_id: localAssetId, code: cleanText(input.code, 40) || null, format: cleanText(input.format, 40) || null, category: cleanText(input.category, 80) || null, title: cleanText(input.title, 160) || null, planned_date: isoDate(input.plannedDate), current_version: version, qc_summary: cleanText(input.qc?.summary, 500) || null, created_at: nowIso(c), updated_at: nowIso(c) });
    if (img.planned_date) await c.db.insert("cs_calendar_entries", { company_id: job.company_id, image_id: img.id, date: img.planned_date, time: /^\d{2}:\d{2}$/.test(input.plannedTime ?? "") ? input.plannedTime : null, title: img.title || img.code || "İçerik", category: img.category, format: img.format, status: "hazir", created_at: nowIso(c) });
  } else if (version > img.current_version) {
    await c.db.update("cs_images", { id: img.id }, { current_version: version, approval: "bekliyor", qc_summary: cleanText(input.qc?.summary, 500) || img.qc_summary, updated_at: nowIso(c) });
  }
  const [v] = await c.db.insert("cs_image_versions", { image_id: img.id, version, storage_path: input.path, thumb_path: input.thumbPath || null, sha256: input.sha256, width: clampInt(input.width, 0, 20000, 0) || null, height: clampInt(input.height, 0, 20000, 0) || null, bytes: clampInt(input.bytes, 0, 1e9, 0) || null, provider: cleanText(input.provider, 60) || null, note: cleanText(input.note, 500) || null, sync_id: syncId, created_at: nowIso(c) });
  if (input.qc) await c.db.insert("cs_qc_results", { image_version_id: v.id, checks: Array.isArray(input.qc.checks) ? input.qc.checks.slice(0, 60).map((k: Row) => ({ name: cleanText(k.name, 80), result: ["gecti", "kaldi", "manuel"].includes(k.result) ? k.result : "manuel", detail: cleanText(k.detail, 300) })) : [], summary: cleanText(input.qc.summary, 500) || null, manual_review: input.qc.manualReview === true, created_at: nowIso(c) });
  await c.db.insert("cs_sync_log", { device_id: device.id, direction: "mac_to_web", entity: "cs_image_versions", entity_id: v.id, sync_id: syncId, status: "ok", created_at: nowIso(c) }).catch(() => {});
  return { imageId: img.id, versionId: v.id, duplicate: false };
}
export async function finishJob(c: Ctx, device: Row, jobId: string, input: Row) {
  const job = await deviceJob(c, device, jobId);
  const to: JobStatus = input.outcome === "tamamlandi" ? "tamamlandi" : input.outcome === "manuel_inceleme" ? "manuel_inceleme" : input.outcome === "iptal" ? "iptal" : "basarisiz";
  if (job.status === to) return { ok: true, duplicate: true };
  assertTransition(job.status, to);
  const result: Row = {};
  if (job.kind === "teslim_zip" && to === "tamamlandi") {
    const p = String(input.zipPath ?? "");
    if (!p.startsWith(`${job.company_id}/teslim/${job.id.slice(0, 8)}-`) || !(await c.blobs.exists(p))) throw new CsError(409, "zip", "ZIP dosyası yüklenmemiş.");
    result.zipPath = p;
  }
  const r = await c.db.update("cs_jobs", { id: job.id, status: job.status }, { status: to, error: to === "tamamlandi" ? null : cleanText(input.error, 1000) || null, done: input.done != null ? clampInt(input.done, 0, job.total || 10000, job.done) : job.done, failed: input.failed != null ? clampInt(input.failed, 0, job.total || 10000, job.failed) : job.failed, result: Object.keys(result).length ? result : job.result ?? null, lease_until: null, finished_at: nowIso(c), updated_at: nowIso(c) });
  if (!r.length) throw new CsError(409, "eszamanli", "İş durumu değişti.");
  await c.db.update("cs_job_attempts", { job_id: job.id, ended_at: null }, { ended_at: nowIso(c), outcome: to, error: cleanText(input.error, 500) || null });
  if (job.revision_id) await c.db.update("cs_revisions", { id: job.revision_id }, { status: to === "tamamlandi" ? "tamamlandi" : to === "iptal" ? "iptal" : "basarisiz" });
  if (job.project_id && job.kind === "uretim") await c.db.update("cs_projects", { id: job.project_id }, { status: to === "tamamlandi" ? "tamamlandi" : to, updated_at: nowIso(c) });
  await notify(c, "is", to === "tamamlandi" ? "Üretim tamamlandı" : to === "manuel_inceleme" ? "Manuel inceleme gerekli" : "Üretim tamamlanamadı", `${job.kind}: ${r[0].done}/${job.total} görsel${input.error ? " — " + cleanText(input.error, 160) : ""}`, "cs_jobs", job.id);
  await audit({ ...c, actor: { type: "cihaz", id: device.id } }, "is_bitti", "cs_jobs", job.id, { to });
  return { ok: true };
}
/** Cihazın bir dosyayı indirebilmesi için: dosyanın müşterisine ait, bu cihaza atanmış aktif bir iş olmalı (nesne düzeyi yetki). */
export async function deviceFileUrl(c: Ctx, device: Row, fileId: string) {
  const f = await one(c, "cs_files", fileId, "dosya");
  const ok = await c.db.count("cs_jobs", { device_id: device.id, company_id: f.company_id, status: { in: ["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor"] } });
  if (!ok) throw new CsError(403, "yetkisiz", "Bu dosyaya erişim için aktif iş yok.");
  return { url: await c.blobs.signDownload(f.storage_path, SIGN_SECONDS), sha256: f.sha256, mime: f.mime, bytes: f.bytes };
}
export async function deviceImageUrl(c: Ctx, device: Row, imageId: string) {
  const img = await one(c, "cs_images", imageId, "görsel");
  const ok = await c.db.count("cs_jobs", { device_id: device.id, source_image_id: img.id, status: { in: ["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor"] } });
  if (!ok) throw new CsError(403, "yetkisiz", "Bu görsele erişim için aktif revizyon işi yok.");
  const v = (await c.db.select("cs_image_versions", { image_id: img.id, version: img.current_version }, { limit: 1 }))[0];
  if (!v) throw new CsError(404, "surum", "Sürüm bulunamadı.");
  return { url: await c.blobs.signDownload(v.storage_path, SIGN_SECONDS), sha256: v.sha256, version: v.version };
}
/** Onay senkronu. Mac → web (sync_id ile idempotent) ve web → Mac (imleçten sonraki web kaynaklı kayıtlar). */
export async function syncApprovals(c: Ctx, device: Row, input: Row) {
  const pushed: Row[] = [];
  for (const a of (Array.isArray(input.push) ? input.push : []).slice(0, 200)) {
    const syncId = cleanText(a.syncId, 120); if (!/^mac:[A-Za-z0-9:_-]{8,}$/.test(syncId)) continue;
    if ((await c.db.select("cs_approvals", { sync_id: syncId }, { limit: 1 })).length) { pushed.push({ syncId, duplicate: true }); continue; }
    const img = (await c.db.select("cs_images", { local_asset_id: cleanText(a.localAssetId, 80), ...(isUuid(a.companyId) ? { company_id: a.companyId } : {}) }, { limit: 1 }))[0];
    if (!img || !["onaylandi", "reddedildi", "revizyon", "bekliyor"].includes(a.status)) continue;
    await c.db.insert("cs_approvals", { image_id: img.id, status: a.status, note: cleanText(a.note, 500) || null, source: "masaustu", sync_id: syncId, actor: device.id, created_at: nowIso(c) });
    await c.db.update("cs_images", { id: img.id }, { approval: a.status, updated_at: nowIso(c) });
    pushed.push({ syncId, imageId: img.id });
  }
  const since = typeof input.since === "string" && !Number.isNaN(Date.parse(input.since)) ? input.since : "1970-01-01T00:00:00.000Z";
  const web = await c.db.select("cs_approvals", { source: "web", created_at: { gte: since } }, { order: [{ col: "created_at", asc: true }], limit: 500 });
  const imgIds = [...new Set(web.map(a => a.image_id))];
  const imgs = imgIds.length ? await c.db.select("cs_images", { id: { in: imgIds } }, { select: "id,local_asset_id,company_id" }) : [];
  const map = new Map(imgs.map(i => [i.id, i]));
  const pull = web.map(a => ({ syncId: a.sync_id, status: a.status, note: a.note, at: a.created_at, localAssetId: map.get(a.image_id)?.local_asset_id, companyId: map.get(a.image_id)?.company_id })).filter(x => x.localAssetId);
  return { pushed, pull, cursor: web.length ? web[web.length - 1].created_at : since };
}

// ── Genel bakış ───────────────────────────────────────────────────────────────────
export async function overview(c: Ctx) {
  const jobs = await c.db.select("cs_jobs", {}, { order: [{ col: "created_at", asc: false }], limit: 500, select: "id,status,kind,total,done,failed,created_at,company_id,simulated" });
  const byStatus: Record<string, number> = {}; for (const j of jobs) byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
  const images = await c.db.select("cs_images", {}, { limit: 2000, select: "approval" });
  const byApproval: Record<string, number> = {}; for (const i of images) byApproval[i.approval] = (byApproval[i.approval] ?? 0) + 1;
  const devices = await listDevices(c);
  const notifications = await c.db.select("cs_notifications", {}, { order: [{ col: "created_at", asc: false }], limit: 20 });
  const settings = await getSettings(c);
  return { jobsByStatus: byStatus, imagesByApproval: byApproval, totalImages: images.length, devices, onlineDevices: devices.filter(d => d.state !== "cevrimdisi" && d.state !== "iptal").length, recentJobs: jobs.slice(0, 10), notifications, aiUsedToday: await aiUsedToday(c), limits: settings.limits, offlineAfterSeconds: OFFLINE_AFTER_MS / 1000 };
}
export async function markNotificationsRead(c: Ctx, ids: string[]) {
  for (const id of ids.filter(isUuid).slice(0, 100)) await c.db.update("cs_notifications", { id }, { read_at: nowIso(c) });
  return { ok: true };
}
export async function listAudit(c: Ctx) { return c.db.select("cs_audit_log", {}, { order: [{ col: "created_at", asc: false }], limit: 200 }); }
export type { CostLimits };
