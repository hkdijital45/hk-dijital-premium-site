import assert from "node:assert/strict";
import test from "node:test";
import { MemoryBlobs, MemoryDb, toPostgrest } from "../../src/lib/content-studio/store.ts";
import * as S from "../../src/lib/content-studio/service.ts";
import { canTransition, cancelPlan, costCheck, mergeBrand, normalizeRows, retryAllowed, sanitizeSettings, sniffFile, storagePath, trTime, validateUpload, DEFAULT_LIMITS, deviceState } from "../../src/lib/content-studio/core.ts";

// ── Küçük gerçek görsel baytları ─────────────────────────────────────────────────
function png(w: number, h: number, colorType = 6) {
  const b = Buffer.alloc(64); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = colorType; return new Uint8Array(b);
}
function jpeg(w: number, h: number) { return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 0x01, 0x22, 0x00, 0, 0, 0, 0]); }
function webpX(w: number, h: number, alpha: boolean) {
  const b = Buffer.alloc(40); b.write("RIFF", 0, "latin1"); b.write("WEBP", 8, "latin1"); b.write("VP8X", 12, "latin1"); b[20] = alpha ? 0x10 : 0;
  b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return new Uint8Array(b);
}
const COMPANY = "2be3f453-a31e-422e-aa6c-7ddbacd0500e", OTHER = "6f1c2b3a-1111-4222-8333-944455556666";
function setup() {
  const db = new MemoryDb(); const blobs = new MemoryBlobs();
  db.tables.companies = [{ id: COMPANY, name: "NK KİDS STORE", sector: "Çocuk giyim" }, { id: OTHER, name: "Diğer", sector: null }];
  const admin: S.Ctx = { db, blobs, actor: { type: "admin", id: "admin-1" } };
  return { db, blobs, admin };
}
async function pair(env: ReturnType<typeof setup>, label = "Stüdyo Mac") {
  const { code } = await S.createPairingCode(env.admin, label);
  const r = await S.pairDevice(env.admin, { code: code.toLowerCase(), label, platform: "macOS", appVersion: "0.3.0", integrationVersion: "1.0", capabilities: { localTemplate: true } });
  const device = await S.authDevice(env.db, `Bearer ${r.token}`);
  return { token: r.token, device, dctx: { ...env.admin, actor: { type: "cihaz" as const, id: device.id } } };
}
const row = (name: string, posts = 0, stories = 0) => ({ name, posts, stories, squares: 0, carousels: 0, reels: 0, ads: 0, variations: 1 });

test("dosya içerik doğrulama: PNG/JPEG/WEBP baytlardan tanınır, alfa korunur, sahte uzantı reddedilir", () => {
  assert.deepEqual([sniffFile(png(512, 256))?.mime, sniffFile(png(512, 256))?.width, sniffFile(png(512, 256))?.hasAlpha], ["image/png", 512, true]);
  assert.equal(sniffFile(png(64, 64, 2))?.hasAlpha, false);
  assert.deepEqual([sniffFile(jpeg(1080, 1350))?.width, sniffFile(jpeg(1080, 1350))?.height], [1080, 1350]);
  assert.deepEqual([sniffFile(webpX(300, 200, true))?.width, sniffFile(webpX(300, 200, true))?.hasAlpha], [300, true]);
  assert.equal(sniffFile(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.throws(() => validateUpload("logo", new TextEncoder().encode("<?php echo 1; ?>"), "image/png"), /Yalnız PNG/);
  assert.throws(() => validateUpload("logo", png(64, 64), "image/jpeg"), /uyuşmuyor/);
  assert.throws(() => validateUpload("logo", new Uint8Array(5 * 1024 * 1024).fill(1)), /çok büyük/);
  assert.throws(() => validateUpload("calistir", png(64, 64)), /Geçersiz dosya türü/);
});

test("depolama yolu path traversal'a kapalı; PostgREST filtresi sütun adı enjeksiyonunu reddeder", () => {
  assert.equal(storagePath(COMPANY, "logo", "abc.png"), `${COMPANY}/logo/abc.png`);
  assert.throws(() => storagePath(COMPANY, "logo", "../../x.png"));
  assert.throws(() => storagePath("../etc", "logo", "a.png"));
  assert.throws(() => storagePath(COMPANY, "../x", "a.png"));
  assert.throws(() => toPostgrest({ "id;drop": 1 } as any));
  assert.match(toPostgrest({ company_id: "a&b=c" }), /company_id=eq\.a%26b%3Dc/);
});

test("durum makinesi: sağlayıcıya gönderilmiş iş otomatik yeniden kuyruğa dönmez; iptal bekleyen/aktif ayrımı", () => {
  assert.equal(canTransition("saglayiciya_gonderildi", "beklemede"), false);
  assert.equal(canTransition("tamamlandi", "beklemede"), false);
  assert.equal(canTransition("beklemede", "atandi"), true);
  assert.equal(cancelPlan("beklemede"), "hemen"); assert.equal(cancelPlan("calisiyor"), "istek"); assert.equal(cancelPlan("tamamlandi"), "yok");
  assert.equal(retryAllowed({ status: "basarisiz", provider_sent_at: "2026-12-08T00:00:00Z" }, false).ok, false);
  assert.equal(retryAllowed({ status: "basarisiz", provider_sent_at: "2026-12-08T00:00:00Z" }, true).ok, true);
  assert.equal(retryAllowed({ status: "basarisiz", provider_sent_at: "2026-12-08T00:00:00Z", simulated: true }, false).ok, true);
});

test("ayarlar beyaz listeden geçer; CTA kapalıyken CTA metni gönderilmez", () => {
  const s = sanitizeSettings({ noCta: true, cta: "Hemen ara", logoSize: 400, quality: "Maksimum kalite", diversity: "uydurma", __proto__x: 1, shell: "rm -rf /" });
  assert.deepEqual(s, { noCta: true, logoSize: 60, quality: "Maksimum kalite" });
});

test("plan satırları: kategori × format adetleri, limitler", () => {
  const r = normalizeRows([row("Günaydın", 18), { ...row("Hafta sonu", 2, 2) }, row("", 3), row("Boş")]);
  assert.equal(r.length, 2); assert.equal(r[0].posts, 18);
  assert.throws(() => normalizeRows([{ ...row("Çok", 60), stories: 60, reels: 60, squares: 60 }]), /en fazla 200/);
});

test("marka hafızası: boş kayıt dolu veriyi ezmez; aynı alanda eşzamanlı değişiklik çakışma döner; farklı alan birleşir", () => {
  const server = { version: 3, data: { slogan: "Neşeli çocuklar", primary_color: "#107C73" } };
  const a = mergeBrand(server, { slogan: "", primary_color: "" }, 3);
  assert.ok(a.ok && a.changed.length === 0 && (a as any).data.slogan === "Neşeli çocuklar");
  const b = mergeBrand(server, { slogan: "Yeni" }, 2, [], ["slogan"]);
  assert.equal(b.ok, false);
  const c = mergeBrand(server, { tone: "samimi" }, 2, [], ["slogan"]);
  assert.ok(c.ok && c.version === 4 && (c as any).data.slogan === "Neşeli çocuklar" && (c as any).data.tone === "samimi");
  const d = mergeBrand(server, { primary_color: "#23D9CE javascript:alert(1)" }, 3);
  assert.ok(d.ok && (d as any).data.primary_color === "#23D9CE");
});

test("maliyet korumaları: yerel şablon maliyetsiz; onay yoksa yapay zekâ reddedilir; revizyon sınırı", () => {
  assert.equal(costCheck({ aiItems: 0, usedToday: 999, limits: DEFAULT_LIMITS, kind: "uretim" }).ok, true);
  assert.equal(costCheck({ aiItems: 1, usedToday: 0, limits: DEFAULT_LIMITS, kind: "uretim" }).ok, false);
  const L = { ...DEFAULT_LIMITS, costAck: true };
  assert.equal(costCheck({ aiItems: 1, usedToday: 0, limits: L, kind: "revizyon", revisionsForImage: 3 }).ok, false);
  assert.equal(costCheck({ aiItems: 61, usedToday: 0, limits: L, kind: "uretim" }).ok, false);
});

test("zaman: UTC saklanır, Europe/Istanbul gösterilir", () => {
  assert.match(trTime("2026-12-07T21:30:00.000Z"), /08\.12\.2026.*00:30/);
});

test("cihaz eşleştirme: kod tek kullanımlık, belirteç yalnız özet olarak saklanır, iptal sonrası erişim yok", async () => {
  const env = setup();
  const { token, device } = await pair(env);
  assert.match(token, /^hkd_/);
  assert.ok(!JSON.stringify(env.db.tables.cs_devices).includes(token));
  assert.ok(!JSON.stringify(env.db.tables.cs_pairing_codes).includes(token));
  await assert.rejects(S.authDevice(env.db, "Bearer hkd_" + "x".repeat(43)), /Geçersiz/);
  await assert.rejects(S.authDevice(env.db, null), /gerekli/);
  const { code } = await S.createPairingCode(env.admin, "Mac 2");
  await S.pairDevice(env.admin, { code });
  await assert.rejects(S.pairDevice(env.admin, { code }), /kullanılmış|kullanıldı/);
  await S.revokeDevice(env.admin, device.id);
  await assert.rejects(S.authDevice(env.db, `Bearer ${token}`), /iptal/);
});

test("uçtan uca simülasyon: web üretim → Mac claim → ilerleme → yükleme → görsel+sürüm+QC → onay iki yönlü → teslim", async () => {
  const env = setup();
  const up = await S.uploadFile(env.admin, { companyId: COMPANY, kind: "logo", bytes: png(800, 400), declaredMime: "image/png", variant: "seffaf" });
  const dup = await S.uploadFile(env.admin, { companyId: COMPANY, kind: "logo", bytes: png(800, 400) });
  assert.equal(dup.duplicate, true); assert.equal(up.file.has_alpha, true);
  await S.putBrand(env.admin, COMPANY, { data: { slogan: "Renkli dünyalar", defaults: { logoSize: 40, noCta: true } }, baseVersion: 0 });
  const { job, project } = await S.createProject(env.admin, { companyId: COMPANY, kind: "ozel", rows: [row("Günaydın", 2)], settings: { quality: "Maksimum kalite", model: "local_template" }, simulated: true, idempotencyKey: "k-1" });
  const again = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("Günaydın", 2)], idempotencyKey: "k-1", simulated: true });
  assert.equal(again.duplicate, true); assert.equal(env.db.tables.cs_jobs.length, 1);
  assert.equal(job.settings_snapshot.settings.logoSize, 40); assert.equal(job.settings_snapshot.settings.noCta, true);
  // Marka sonradan değişse de işin anlık kopyası değişmez
  await S.putBrand(env.admin, COMPANY, { data: { defaults: { logoSize: 30 } }, baseVersion: 1 });
  assert.equal(env.db.tables.cs_jobs[0].settings_snapshot.settings.logoSize, 40);

  const { device, dctx } = await pair(env);
  const hb = await S.heartbeat(dctx, device, { status: "cevrimici", appVersion: "0.3.0" });
  assert.equal(hb.pending, 1);
  const cl = await S.claimJob(dctx, device);
  assert.equal(cl.job?.id, job.id); assert.equal(cl.files.length, 1); assert.equal(cl.company?.name, "NK KİDS STORE");
  assert.equal((await S.claimJob(dctx, device)).job, null); // eşzamanlılık 1
  // Dosya erişimi: atanmış işi olan cihaz alabilir, başka cihaz alamaz
  assert.match((await S.deviceFileUrl(dctx, device, up.file.id)).url, /^memory:\/\/dl\//);
  const other = await pair(env, "İkinci Mac");
  await assert.rejects(S.deviceFileUrl(other.dctx, other.device, up.file.id), /aktif iş yok/);
  await assert.rejects(S.jobProgress(other.dctx, other.device, job.id, { status: "calisiyor" }), /atanmamış/);

  await S.jobProgress(dctx, device, job.id, { status: "calisiyor", text: "1/2", promptText: "PROMPT" });
  for (let i = 1; i <= 2; i++) {
    const s = await S.signResultUpload(dctx, device, job.id, { ext: "png" });
    env.blobs.simulateSignedUpload(s.token, png(1080, 1350, 2), "image/png");
    const t = await S.signResultUpload(dctx, device, job.id, { ext: "jpg", thumb: true });
    env.blobs.simulateSignedUpload(t.token, jpeg(480, 600), "image/jpeg");
    const body = { localAssetId: `asset-${i}`, code: `NK-00${i}`, format: "ig_post_dikey", category: "Günaydın", title: `Günaydın ${i}`, plannedDate: "2026-12-1" + i, version: 1, syncId: `mac:ver-asset-${i}-1`, path: s.path, thumbPath: t.path, sha256: "a".repeat(64), width: 1080, height: 1350, provider: "local_template", qc: { checks: [{ name: "Çözünürlük", result: "gecti", detail: "1080×1350" }], summary: "Teknik QC geçti", manualReview: false } };
    const r1 = await S.reportImage(dctx, device, job.id, body);
    const r2 = await S.reportImage(dctx, device, job.id, body); // ağ tekrarı → çift kayıt yok
    assert.equal(r2.duplicate, true); assert.equal(r1.imageId, r2.imageId);
  }
  // Başka işin yolunu kullanma girişimi reddedilir
  await assert.rejects(S.reportImage(dctx, device, job.id, { localAssetId: "x", syncId: "mac:evil-000001", path: `${OTHER}/sonuc/${job.id.slice(0, 8)}-x.png`, sha256: "b".repeat(64) }), /bu işe ait değil/);
  await S.finishJob(dctx, device, job.id, { outcome: "tamamlandi", done: 2 });
  assert.equal(env.db.tables.cs_images.length, 2); assert.equal(env.db.tables.cs_image_versions.length, 2); assert.equal(env.db.tables.cs_qc_results.length, 2);
  assert.equal(env.db.tables.cs_calendar_entries.length, 2);
  assert.equal((await S.jobDetail(env.admin, job.id)).job.prompt_text, "PROMPT");
  assert.equal(env.db.tables.cs_projects.find(p => p.id === project.id)?.status, "tamamlandi");

  // Onay: web → Mac (çekme) ve Mac → web (itme), idempotent
  const imgs = await S.listImages(env.admin, { companyId: COMPANY });
  assert.ok(imgs.every(i => i.thumbUrl));
  await S.setApproval(env.admin, [imgs[0].id], "onaylandi");
  const s1 = await S.syncApprovals(dctx, device, { since: null, push: [{ syncId: "mac:appr-asset-2-x1", localAssetId: imgs[1].local_asset_id, status: "reddedildi" }] });
  assert.equal(s1.pull.length, 1); assert.equal(s1.pull[0].status, "onaylandi");
  const s2 = await S.syncApprovals(dctx, device, { since: s1.cursor, push: [{ syncId: "mac:appr-asset-2-x1", localAssetId: imgs[1].local_asset_id, status: "reddedildi" }] });
  assert.equal(s2.pushed[0].duplicate, true);
  assert.equal(env.db.tables.cs_images.find(i => i.id === imgs[1].id)?.approval, "reddedildi");

  // Logo revizyonu: yapay zekâ yok, maliyet onayı gerekmez, eski sürüm korunur
  const rv = await S.createRevision(env.admin, imgs[1].id, { kind: "logo", note: "Logoyu sol üste al", logoPos: "Sol üst", logoSize: 35 });
  assert.equal(rv.job.kind, "logo_revizyon"); assert.equal(rv.job.simulated, true);
  const cl2 = await S.claimJob(dctx, device);
  assert.equal(cl2.job?.kind, "logo_revizyon"); assert.equal(cl2.sourceImage?.local_asset_id, imgs[1].local_asset_id);
  assert.match((await S.deviceImageUrl(dctx, device, imgs[1].id)).url, /memory/);
  await S.jobProgress(dctx, device, cl2.job!.id, { status: "calisiyor" });
  const s3 = await S.signResultUpload(dctx, device, cl2.job!.id, { ext: "png" }); env.blobs.simulateSignedUpload(s3.token, png(1080, 1350), "image/png");
  await S.reportImage(dctx, device, cl2.job!.id, { localAssetId: imgs[1].local_asset_id, version: 2, syncId: `mac:ver-${imgs[1].local_asset_id}-2`, path: s3.path, sha256: "c".repeat(64) });
  await S.finishJob(dctx, device, cl2.job!.id, { outcome: "tamamlandi", done: 1 });
  const det = await S.imageDetail(env.admin, imgs[1].id);
  assert.deepEqual(det.versions.map(v => v.version), [2, 1]); assert.equal(det.image.approval, "bekliyor"); assert.equal(det.revisions[0].status, "tamamlandi");

  // Yapay zekâ revizyonu: maliyet onayı yoksa reddedilir
  await assert.rejects(S.createRevision(env.admin, imgs[0].id, { kind: "yapay_zeka", note: "Arka planı değiştir" }), /maliyet|onay/);

  // Teslim paketi: ZIP Mac'te; yüklenmeden tamamlanamaz
  const zj = await S.createDelivery(env.admin, { companyId: COMPANY, name: "Aralık teslim" });
  const cl3 = await S.claimJob(dctx, device); assert.equal(cl3.job?.id, zj.id);
  await S.jobProgress(dctx, device, zj.id, { status: "calisiyor" });
  await assert.rejects(S.finishJob(dctx, device, zj.id, { outcome: "tamamlandi", zipPath: `${COMPANY}/teslim/${zj.id.slice(0, 8)}-yok.zip` }), /ZIP/);
  const z = await S.signResultUpload(dctx, device, zj.id, { ext: "zip" }); env.blobs.simulateSignedUpload(z.token, new Uint8Array([0x50, 0x4b, 3, 4]), "application/zip");
  await S.finishJob(dctx, device, zj.id, { outcome: "tamamlandi", zipPath: z.path });
  const dl = await S.listDeliveries(env.admin, COMPANY);
  assert.ok(dl[0].url); assert.equal(dl[0].name, "Aralık teslim");
  assert.ok(env.db.tables.cs_audit_log.length > 8);
});

test("kuyruk işlemleri: duraklat/devam, bekleyen iptal hemen, aktif iptal istek; Mac heartbeat iptal isteğini alır; yeniden deneme maliyet onayı ister", async () => {
  const env = setup();
  const a = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("A", 1)], simulated: true });
  await S.jobAction(env.admin, a.job.id, "duraklat");
  await assert.rejects(S.jobAction(env.admin, a.job.id, "duraklat"), /Geçersiz durum/);
  await S.jobAction(env.admin, a.job.id, "devam");
  await S.jobAction(env.admin, a.job.id, "oncelik", { priority: 1 });
  const b = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("B", 1)], simulated: true });
  const cb = await S.jobAction(env.admin, b.job.id, "iptal"); assert.equal(cb.status, "iptal");
  const { device, dctx } = await pair(env);
  const cl = await S.claimJob(dctx, device); assert.equal(cl.job?.id, a.job.id);
  await S.jobProgress(dctx, device, a.job.id, { status: "calisiyor", providerSent: true });
  const ca = await S.jobAction(env.admin, a.job.id, "iptal"); assert.equal(ca.status, "calisiyor"); assert.equal(ca.cancel_requested, true);
  const hb = await S.heartbeat(dctx, device, {}); assert.deepEqual(hb.cancel, [a.job.id]);
  await S.finishJob(dctx, device, a.job.id, { outcome: "iptal", error: "Kullanıcı iptal etti" });
  // simüle iş: sağlayıcı maliyeti yok → yeniden denenebilir
  const r = await S.jobAction(env.admin, a.job.id, "yeniden_dene"); assert.equal(r.status, "beklemede");
});

test("yeniden başlatma/çökme: süresi dolmuş lease'li atanmış iş başka cihaza geçer; sağlayıcıya gönderilmiş iş geçmez; iptal edilen cihazın gönderilmiş işi manuel incelemeye düşer", async () => {
  const env = setup();
  const p1 = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("A", 1)], simulated: true });
  const p2 = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("B", 1)], simulated: true });
  const m1 = await pair(env, "Mac 1"), m2 = await pair(env, "Mac 2");
  const c1 = await S.claimJob(m1.dctx, m1.device); assert.equal(c1.job?.id, p1.job.id);
  env.db.tables.cs_jobs.find(j => j.id === p1.job.id)!.lease_until = "2000-01-01T00:00:00.000Z";
  const c2 = await S.claimJob(m2.dctx, m2.device); assert.equal(c2.job?.id, p1.job.id); // lease bitti → devralındı
  await S.jobProgress(m2.dctx, m2.device, p1.job.id, { status: "calisiyor", providerSent: true });
  await assert.rejects(S.jobProgress(m1.dctx, m1.device, p1.job.id, { status: "calisiyor" }), /atanmamış/); // eski sahibin gecikmiş isteği reddedilir (replay)
  const c3 = await S.claimJob(m1.dctx, m1.device); assert.equal(c3.job?.id, p2.job.id);
  await S.revokeDevice(env.admin, m2.device.id);
  const j1 = env.db.tables.cs_jobs.find(j => j.id === p1.job.id)!;
  assert.equal(j1.status, "manuel_inceleme");
});

test("30 görevlik simülasyon (18 Günaydın, 4 Yeni hafta, 4 Hafta sonu, 4 Pazar): tek iş, 30 görsel, çift kayıt yok", async () => {
  const env = setup();
  const rows = [row("Günaydın", 18), row("Yeni hafta", 4), row("Hafta sonu", 4), row("Pazar", 4)];
  const { job } = await S.createProject(env.admin, { companyId: COMPANY, kind: "aylik", rows, simulated: true, settings: { model: "local_template", diversity: "Maksimum yaratıcı çeşitlilik" }, startDate: "2026-12-01", endDate: "2026-12-31" });
  assert.equal(job.total, 30);
  const { device, dctx } = await pair(env);
  await S.claimJob(dctx, device); await S.jobProgress(dctx, device, job.id, { status: "calisiyor" });
  for (let i = 0; i < 30; i++) {
    const s = await S.signResultUpload(dctx, device, job.id, { ext: "png" }); env.blobs.simulateSignedUpload(s.token, png(1080, 1350), "image/png");
    const body = { localAssetId: `a${i}`, version: 1, syncId: `mac:ver-a${i}-1`, path: s.path, sha256: (i.toString(16).padStart(2, "0")).repeat(32), plannedDate: `2026-12-${String(1 + i).padStart(2, "0")}` };
    await S.reportImage(dctx, device, job.id, body);
    if (i % 7 === 0) await S.reportImage(dctx, device, job.id, body); // tekrar gönderim
    await S.jobProgress(dctx, device, job.id, { done: i + 1, text: `${i + 1}/30` });
  }
  await S.finishJob(dctx, device, job.id, { outcome: "tamamlandi", done: 30 });
  assert.equal(env.db.tables.cs_images.length, 30); assert.equal(env.db.tables.cs_image_versions.length, 30);
  assert.equal(new Set(env.db.tables.cs_image_versions.map(v => v.sync_id)).size, 30);
  const cal = await S.listCalendar(env.admin, { from: "2026-12-01", to: "2026-12-31", companyId: COMPANY });
  assert.equal(cal.length, 30);
  const ov = await S.overview(env.admin); assert.equal(ov.jobsByStatus.tamamlandi, 1); assert.equal(ov.totalImages, 30);
});

test("maliyet: yapay zekâ işi onaysız oluşturulamaz; onayla günlük sınır aşılırsa uyarılı kabul; cihaz çevrimdışı zaman aşımı", async () => {
  const env = setup();
  await assert.rejects(S.createProject(env.admin, { companyId: COMPANY, rows: [row("A", 2)], settings: { model: "chatgpt_codex" } }), /onay/);
  await S.putSettings(env.admin, { limits: { costAck: true, dailyMax: 3, projectMax: 10 } });
  const r = await S.createProject(env.admin, { companyId: COMPANY, rows: [row("A", 2)], settings: { model: "chatgpt_codex" } });
  assert.equal(r.job.simulated, false);
  await assert.rejects(S.createProject(env.admin, { companyId: COMPANY, rows: [row("A", 11)], settings: { model: "chatgpt_codex" } }), /Proje sınırı/);
  await assert.rejects(S.createProject(env.admin, { companyId: "00000000-0000-4000-8000-000000000000", rows: [row("A", 1)], simulated: true }), /Müşteri bulunamadı/);
  assert.equal(deviceState({ status: "cevrimici", last_seen_at: new Date(Date.now() - 200_000).toISOString(), revoked_at: null }), "cevrimdisi");
  assert.equal(deviceState({ status: "calisiyor", last_seen_at: new Date().toISOString(), revoked_at: null }), "calisiyor");
});

test("migration yoksa özellik bayrağı kapalı", async () => {
  const broken = { select: async () => { throw new Error("relation does not exist"); } } as any;
  assert.equal(await S.schemaReady(broken), false);
  const env = setup(); assert.equal(await S.schemaReady(env.db), true);
});
