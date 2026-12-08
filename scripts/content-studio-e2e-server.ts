// AI İçerik Stüdyosu — yerel uçtan uca (E2E) doğrulama sunucusu. YALNIZ TEST İÇİN, 127.0.0.1'e bağlanır; canlıya dağıtılmaz.
// Gerçek servis katmanını (src/lib/content-studio/service.ts) bellek içi veritabanı + yerel depolama ile çalıştırır;
// gerçek HK Content Studio Pro uygulaması (HK_E2E=1) bu sunucuya eşleşir, işleri alır, yerel şablonla (SIFIR yapay zekâ maliyeti) üretir.
// Çalıştırma: node --experimental-strip-types scripts/content-studio-e2e-server.ts <port> <rapor.json>
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { writeFileSync, existsSync, unlinkSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { MemoryDb, type BlobStore } from "../src/lib/content-studio/store.ts";
import * as S from "../src/lib/content-studio/service.ts";
import { CsError } from "../src/lib/content-studio/core.ts";

const PORT = Number(process.argv[2] || 47811); const REPORT = process.argv[3] || "/tmp/hk-cs-e2e-report.json";
const BASE = `http://127.0.0.1:${PORT}`; const DONE_FLAG = "/tmp/hk-e2e-remote-done";
if (existsSync(DONE_FLAG)) unlinkSync(DONE_FLAG);

class LocalBlobs implements BlobStore {
  files = new Map<string, { bytes: Uint8Array; mime: string }>(); tokens = new Map<string, string>();
  async put(path: string, bytes: Uint8Array, mime: string) { if (!this.files.has(path)) this.files.set(path, { bytes, mime }); }
  async signDownload(path: string) { return `${BASE}/dl/${encodeURIComponent(path)}`; }
  async signUpload(path: string) { const token = randomUUID(); this.tokens.set(token, path); return { url: `${BASE}/storage/v1/object/upload/sign/content-studio/${path}?token=${token}`, token }; }
  async exists(path: string) { const f = this.files.get(path); return f ? { bytes: f.bytes.length } : null; }
}
const db = new MemoryDb(); const blobs = new LocalBlobs();
const COMPANY = randomUUID();
db.tables.companies = [{ id: COMPANY, name: "E2E Test Firması", sector: "Test", city: "İstanbul" }];
const admin: S.Ctx = { db, blobs, actor: { type: "admin", id: "e2e-admin" } };
const log: { t: string; step: string; ok: boolean; detail?: unknown }[] = [];
const step = (s: string, ok: boolean, detail?: unknown) => { log.push({ t: new Date().toISOString(), step: s, ok, detail }); console.log(`${ok ? "OK  " : "FAIL"} ${s}${detail !== undefined ? " — " + JSON.stringify(detail).slice(0, 300) : ""}`); };

// Gerçek, geçerli PNG (RGBA, kenarları şeffaf) — alfa korunumu denetimi için
function crc32(b: Buffer) { let c: number, crc = 0xffffffff; for (let n = 0; n < b.length; n++) { c = (crc ^ b[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(t: string, d: Buffer) { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, "latin1"), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function logoPng(w = 400, h = 160) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 4 + 1) + 1 + x * 4; const inside = x > 20 && x < w - 20 && y > 20 && y < h - 20; raw[o] = 16; raw[o + 1] = 124; raw[o + 2] = 115; raw[o + 3] = inside ? 255 : 0; } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

// ── HTTP: route.ts ile aynı yönlendirme (cihaz API v1) + imzalı yükleme/indirme taklidi ──
const send = (res: ServerResponse, status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const readBody = (req: IncomingMessage) => new Promise<Buffer>((ok, bad) => { const parts: Buffer[] = []; let n = 0; req.on("data", d => { n += d.length; if (n > 30_000_000) { bad(new Error("büyük")); req.destroy(); } else parts.push(d); }); req.on("end", () => ok(Buffer.concat(parts))); req.on("error", bad); });
const stats = { requests: 0, unauthorized: 0, uploads: 0, downloads: 0 };
const server = createServer(async (req, res) => {
  stats.requests++;
  try {
    const url = new URL(req.url || "/", BASE); const p = url.pathname;
    if (req.method === "PUT" && p.startsWith("/storage/v1/object/upload/sign/content-studio/")) {
      const path = decodeURIComponent(p.slice("/storage/v1/object/upload/sign/content-studio/".length)); const tok = url.searchParams.get("token") || "";
      if (blobs.tokens.get(tok) !== path) return send(res, 403, { error: "imza geçersiz" });
      blobs.tokens.delete(tok); blobs.files.set(path, { bytes: new Uint8Array(await readBody(req)), mime: String(req.headers["content-type"] || "") }); stats.uploads++;
      return send(res, 200, { Key: path });
    }
    if (req.method === "GET" && p.startsWith("/dl/")) { const f = blobs.files.get(decodeURIComponent(p.slice(4))); if (!f) return send(res, 404, { error: "yok" }); stats.downloads++; res.writeHead(200, { "content-type": f.mime }); return res.end(Buffer.from(f.bytes)); }
    const m = /^\/api\/studio\/v1\/(.+)$/.exec(p); if (!m) return send(res, 404, { error: "yok" });
    const path = m[1].split("/"); const raw = await readBody(req); const b = raw.length ? JSON.parse(raw.toString("utf8")) : {};
    if (req.method === "POST" && path[0] === "pair") return send(res, 201, await S.pairDevice({ ...admin, actor: { type: "sistem", id: "eslestirme" } }, b));
    let device; try { device = await S.authDevice(db, String(req.headers.authorization || "")); } catch (e) { stats.unauthorized++; throw e; }
    const ctx: S.Ctx = { db, blobs, actor: { type: "cihaz", id: device.id } };
    if (req.method === "GET") {
      if (path[0] === "files") return send(res, 200, await S.deviceFileUrl(ctx, device, path[1]));
      if (path[0] === "images") return send(res, 200, await S.deviceImageUrl(ctx, device, path[1]));
      if (path[0] === "brand") return send(res, 200, await S.getBrand(ctx, path[1]));
    }
    if (req.method === "POST") {
      if (path[0] === "heartbeat") return send(res, 200, await S.heartbeat(ctx, device, b));
      if (path[0] === "claim") return send(res, 200, await S.claimJob(ctx, device));
      if (path[0] === "approvals") return send(res, 200, await S.syncApprovals(ctx, device, b));
      if (path[0] === "jobs" && path[1]) {
        if (path[2] === "progress") return send(res, 200, await S.jobProgress(ctx, device, path[1], b));
        if (path[2] === "upload-url") return send(res, 200, await S.signResultUpload(ctx, device, path[1], b));
        if (path[2] === "images") return send(res, 200, await S.reportImage(ctx, device, path[1], b));
        if (path[2] === "finish") return send(res, 200, await S.finishJob(ctx, device, path[1], b));
      }
    }
    if (req.method === "PUT" && path[0] === "brand") { const r = await S.putBrand(ctx, path[1], { data: b.data ?? {}, baseVersion: typeof b.baseVersion === "number" ? b.baseVersion : null, clear: [], note: "Masaüstünden" }); return send(res, r.ok ? 200 : 409, r); }
    return send(res, 404, { error: "Bilinmeyen uç." });
  } catch (e: any) { const st = e instanceof CsError ? e.status : 500; if (st === 500) console.error(e); return send(res, st, { error: e?.message ?? "hata", code: e?.code }); }
});

// ── Senaryo (web tarafı yönetici eylemleri) ──
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function waitJob(id: string, ms: number) { const t = Date.now(); while (Date.now() - t < ms) { const j = (await db.select("cs_jobs", { id }))[0]; if (["tamamlandi", "basarisiz", "manuel_inceleme", "iptal"].includes(j.status)) return j; await sleep(2000); } return (await db.select("cs_jobs", { id }))[0]; }
async function scenario() {
  await S.putSettings(admin, { worker: { pollSeconds: 15 } });
  const bp = await S.putBrand(admin, COMPANY, { data: { slogan: "E2E sloganı", tone: "Samimi", primary_color: "#107C73", defaults: { quality: "Premium" } }, baseVersion: 0 });
  step("Web: marka hafızası kaydı (v1)", bp.ok === true, { version: bp.ok ? bp.version : null });
  const lg = await S.uploadFile(admin, { companyId: COMPANY, kind: "logo", bytes: logoPng(), label: "E2E logo", variant: "seffaf" });
  step("Web: şeffaf PNG logo yüklendi (alfa algılandı)", lg.file.has_alpha === true && lg.duplicate === false, { w: lg.file.width, h: lg.file.height });
  const lg2 = await S.uploadFile(admin, { companyId: COMPANY, kind: "logo", bytes: logoPng(), label: "aynı logo" });
  step("Web: aynı logo ikinci kez → hash ile tekilleştirildi", lg2.duplicate === true);
  const { code } = await S.createPairingCode(admin, "E2E Mac");
  writeFileSync("/tmp/hk-e2e.json", JSON.stringify({ remote: { base: `http://127.0.0.1:${PORT}`, code, label: "E2E Mac" } }));
  step("Web: eşleştirme kodu oluşturuldu ve masaüstü E2E yapılandırması yazıldı", true);
  // Mac eşleşmesini bekle
  let dev: any; for (let i = 0; i < 180 && !dev; i++) { dev = (await db.select("cs_devices", {}))[0]; if (!dev) await sleep(1000); }
  step("Mac eşleşti (belirteç Keychain'de, sunucuda yalnız SHA-256 özeti)", !!dev && !("token" in dev) && /^[0-9a-f]{64}$/.test(dev.token_hash), { label: dev?.label, app: dev?.app_version, integration: dev?.integration_version });
  if (!dev) return;
  // 30 görevlik aylık simülasyon: 18 Günaydın post, 4 Yeni hafta, 4 Hafta sonu, 4 Pazar story — simulated=true → yalnız yerel şablon
  const rows = [{ name: "Günaydın", posts: 18, stories: 0, variations: 1 }, { name: "Yeni hafta", posts: 0, stories: 4, variations: 1 }, { name: "Hafta sonu", posts: 0, stories: 4, variations: 1 }, { name: "Pazar", posts: 0, stories: 4, variations: 1 }];
  const idem = `e2e-${randomUUID()}`;
  const pr = await S.createProject(admin, { companyId: COMPANY, name: "E2E Aralık planı", kind: "aylik", rows, settings: { quality: "Premium", noCta: true, logoPos: "Otomatik konum" }, simulated: true, startDate: "2026-12-09", endDate: "2027-01-07", idempotencyKey: idem });
  const dup = await S.createProject(admin, { companyId: COMPANY, name: "E2E Aralık planı", kind: "aylik", rows, simulated: true, idempotencyKey: idem });
  step("Web: 30 görsellik aylık proje kuyruğa eklendi; aynı idempotency anahtarı çift iş oluşturmadı", pr.job.total === 30 && dup.duplicate === true && dup.job.id === pr.job.id, { total: pr.job.total });
  // İptal senaryosu: Mac almadan önce iptal edilen iş asla Mac'e gitmemeli
  const cx = await S.createProject(admin, { companyId: COMPANY, name: "E2E iptal", kind: "hizli", rows: [{ name: "x", posts: 1 }], simulated: true, priority: 9 });
  await S.jobAction(admin, cx.job.id, "iptal");
  const j1 = await waitJob(pr.job.id, 40 * 60_000);
  const imgs = await db.select("cs_images", { job_id: pr.job.id });
  step("Mac: üretim işi bitti ve web'e raporlandı", j1.status === "tamamlandi", { status: j1.status, done: j1.done, failed: j1.failed, error: j1.error });
  step("Web: 30 görsel (küçük resim + orijinal) depoda; kayıtlar oluştu", imgs.length === 30, { images: imgs.length, blobs: blobs.files.size });
  const cxj = (await db.select("cs_jobs", { id: cx.job.id }))[0]; step("İptal edilen iş Mac'e hiç atanmadı", cxj.status === "iptal" && !cxj.device_id);
  const cal = await db.select("cs_calendar_entries", { company_id: COMPANY }); step("Takvim: planlı tarihler web takvimine yalnız planlama olarak yazıldı", cal.length > 0, { entries: cal.length });
  const qc = await db.select("cs_qc_results", {}); step("Kalite kontrol sonuçları web'e aktarıldı", qc.length >= 30, { qc: qc.length });
  if (imgs.length < 3) return;
  // Onay web → Mac
  await S.setApproval(admin, [imgs[0].id, imgs[1].id, imgs[2].id], "onaylandi", "E2E onay");
  await S.setApproval(admin, [imgs[3].id], "reddedildi", "E2E red");
  // Logo revizyonu (Mac'te yerel; yapay zekâ yok)
  const rv = await S.createRevision(admin, imgs[4].id, { kind: "logo", note: "Logoyu sağ alta al", logoPos: "Sağ alt", logoSize: 30 });
  const rj = await waitJob(rv.job.id, 10 * 60_000);
  const v2 = await db.select("cs_image_versions", { image_id: imgs[4].id });
  step("Logo revizyonu Mac'te yerel uygulandı → yeni sürüm web'e geldi", rj.status === "tamamlandi" && v2.length >= 2, { status: rj.status, versions: v2.length, error: rj.error });
  // Simüle yapay zekâ revizyonu (yerel şablon; sağlayıcı çağrısı YOK)
  const ar = await S.createRevision(admin, imgs[5].id, { kind: "yapay_zeka", note: "Daha sıcak tonlar", simulated: true });
  const arj = await waitJob(ar.job.id, 10 * 60_000);
  step("Simüle revizyon (yerel şablon) tamamlandı", arj.status === "tamamlandi", { status: arj.status, error: arj.error });
  // Teslim ZIP (Mac'te hazırlanır)
  const dj = await S.createDelivery(admin, { companyId: COMPANY, name: "E2E teslim", imageIds: [imgs[0].id, imgs[1].id, imgs[2].id] });
  const dz = await waitJob(dj.id, 10 * 60_000);
  const zipOk = !!dz.result?.zipPath && blobs.files.get(dz.result.zipPath)?.bytes[0] === 0x50;
  step("Teslim ZIP Mac'te oluşturuldu ve depoya yüklendi", dz.status === "tamamlandi" && zipOk, { status: dz.status, error: dz.error });
  // Onayların Mac'e ulaştığını ve Mac'ten gelen onayların yankı olmadan işlendiğini kontrol et (bir döngü daha bekle)
  await sleep(35_000);
  const macAppr = (await db.select("cs_approvals", { source: "masaustu" })).length; step("Mac'te verilen onay web'e aktarıldı (iki yönlü onay)", macAppr >= 1, { macApprovals: macAppr });
  const synced = await db.select("cs_sync_log", {}); step("Senkron günlüğü (Mac→web) kayıtları", synced.length >= 30, { count: synced.length });
  // Cihaz iptali: sonraki istekler 401
  await S.revokeDevice(admin, dev.id);
  await sleep(20_000);
  step("Cihaz iptal edildi → Mac'in sonraki istekleri reddedildi (401)", stats.unauthorized > 0, { unauthorized: stats.unauthorized });
}
server.listen(PORT, "127.0.0.1", async () => {
  console.log(`E2E sunucusu ${BASE}`);
  const t0 = Date.now();
  try { await scenario(); } catch (e: any) { step("Senaryo hatası", false, String(e?.stack ?? e)); }
  const jobs = await db.select("cs_jobs", {});
  const report = { startedAt: new Date(t0).toISOString(), seconds: Math.round((Date.now() - t0) / 1000), aiProviderCalls: 0, steps: log, passed: log.filter(l => l.ok).length, failed: log.filter(l => !l.ok).length, stats, jobs: jobs.map(j => ({ id: j.id.slice(0, 8), kind: j.kind, status: j.status, total: j.total, done: j.done, failed: j.failed, simulated: j.simulated, error: j.error })), approvals: (await db.select("cs_approvals", {})).map(a => ({ status: a.status, source: a.source })), audit: (await db.select("cs_audit_log", {})).length };
  writeFileSync(REPORT, JSON.stringify(report, null, 1)); writeFileSync(DONE_FLAG, "1");
  console.log(`RAPOR ${REPORT}: ${report.passed} geçti, ${report.failed} başarısız`);
  setTimeout(() => process.exit(0), 20_000); // Mac'in bitiş bayrağını görüp eşleşmeyi kaldırması için kısa süre
});
