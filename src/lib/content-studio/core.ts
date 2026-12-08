// AI İçerik Stüdyosu — saf çekirdek (DB/Next bağımlılığı YOK → birim testiyle doğrulanır).
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ENUMS, FORMAT_KEYS } from "./shared.ts";
export * from "./shared.ts";

export const INTEGRATION_VERSION = "1.0";
export const API_VERSION = 1;

// ── İş durum makinesi ─────────────────────────────────────────────────────────────
export const JOB_STATUSES = ["beklemede", "atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor", "tamamlandi", "basarisiz", "iptal", "duraklatildi", "manuel_inceleme"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export const TERMINAL: JobStatus[] = ["tamamlandi", "basarisiz", "iptal"];
/** İzinli geçişler. Sağlayıcıya gönderilmiş iş ASLA kendiliğinden 'beklemede'ye dönmez (tekrar yapay zekâ maliyeti olmasın). */
const TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  beklemede: ["atandi", "duraklatildi", "iptal"],
  atandi: ["calisiyor", "beklemede", "iptal", "basarisiz", "duraklatildi"],
  calisiyor: ["saglayiciya_gonderildi", "yukleniyor", "tamamlandi", "basarisiz", "iptal", "manuel_inceleme", "duraklatildi"],
  saglayiciya_gonderildi: ["calisiyor", "yukleniyor", "tamamlandi", "basarisiz", "manuel_inceleme", "iptal"],
  yukleniyor: ["tamamlandi", "basarisiz", "manuel_inceleme", "yukleniyor"],
  duraklatildi: ["beklemede", "iptal"],
  manuel_inceleme: ["tamamlandi", "basarisiz", "iptal"],
  tamamlandi: [],
  basarisiz: ["beklemede"],   // yalnız açık "yeniden dene" ile (aşağıdaki retryAllowed)
  iptal: ["beklemede"],
};
export const canTransition = (from: JobStatus, to: JobStatus) => TRANSITIONS[from]?.includes(to) ?? false;
export function assertTransition(from: string, to: string) {
  if (!canTransition(from as JobStatus, to as JobStatus)) throw new CsError(409, "gecersiz_gecis", `Geçersiz durum geçişi: ${from} → ${to}`);
}
/** Yeniden deneme: sağlayıcıya gönderilmiş ama sonuçlanmamış iş, kullanıcı maliyeti açıkça kabul etmeden yeniden kuyruğa alınmaz. */
export function retryAllowed(job: { status: string; provider_sent_at?: string | null; simulated?: boolean }, costAck: boolean) {
  if (!["basarisiz", "iptal"].includes(job.status)) return { ok: false, reason: "Yalnız başarısız veya iptal edilmiş iş yeniden denenebilir." };
  if (job.provider_sent_at && !job.simulated && !costAck) return { ok: false, reason: "Bu iş daha önce yapay zekâ sağlayıcısına gönderildi. Yeniden denemek yeni bir üretim kullanımı demektir; maliyet onayını işaretleyin." };
  return { ok: true, reason: "" };
}
/** İptal: bekleyen iş hemen iptal olur; aktif iş için 'iptal isteği' işaretlenir, Mac güvenli noktada durdurur. */
export function cancelPlan(status: string): "hemen" | "istek" | "yok" {
  if (["beklemede", "duraklatildi"].includes(status)) return "hemen";
  if (["atandi", "calisiyor", "saglayiciya_gonderildi", "yukleniyor", "manuel_inceleme"].includes(status)) return "istek";
  return "yok";
}

export class CsError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

// ── Doğrulama ─────────────────────────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
export function uuidOrThrow(v: unknown, name = "kimlik"): string { if (!isUuid(v)) throw new CsError(400, "gecersiz_kimlik", `Geçersiz ${name}.`); return v; }
export const cleanText = (v: unknown, max = 500) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "");
export const clampInt = (v: unknown, min: number, max: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
export const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) ? v : null);

// ── Dosya içerik doğrulama (uzantıya değil BAYTLARA bakılır) ─────────────────────────
// Web yüklemeleri Vercel fonksiyon gövde sınırı (4,5 MB) nedeniyle 4 MB ile sınırlıdır; sunucu baytları görmeden depolamaya yazılmaz.
export const FILE_LIMITS = { logo: 4 * 1024 * 1024, referans: 4 * 1024 * 1024, urun: 4 * 1024 * 1024, teslim: 25 * 1024 * 1024, sonuc: 25 * 1024 * 1024 } as const;
export type FileKind = "logo" | "referans" | "urun" | "teslim";
export interface Sniffed { mime: "image/png" | "image/jpeg" | "image/webp" | "application/zip"; ext: string; width: number | null; height: number | null; hasAlpha: boolean | null }
export function sniffFile(b: Uint8Array): Sniffed | null {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const ct = b.length > 25 ? b[25] : -1; // IHDR renk tipi: 4/6 alfa; 3 (palet) tRNS olabilir
    const hasTrns = ct === 3 && Buffer.from(b.subarray(0, Math.min(b.length, 65536))).includes("tRNS");
    return { mime: "image/png", ext: "png", width: dv.getUint32(16), height: dv.getUint32(20), hasAlpha: ct === 4 || ct === 6 || hasTrns };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2; let w: number | null = null, h: number | null = null;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1]; const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { h = (b[i + 5] << 8) | b[i + 6]; w = (b[i + 7] << 8) | b[i + 8]; break; }
      if (len < 2) break; i += 2 + len;
    }
    return { mime: "image/jpeg", ext: "jpg", width: w, height: h, hasAlpha: false };
  }
  if (b.length >= 30 && Buffer.from(b.subarray(0, 4)).toString("latin1") === "RIFF" && Buffer.from(b.subarray(8, 12)).toString("latin1") === "WEBP") {
    const chunk = Buffer.from(b.subarray(12, 16)).toString("latin1");
    let w: number | null = null, h: number | null = null, a: boolean | null = null;
    if (chunk === "VP8X") { a = (b[20] & 0x10) !== 0; w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16)); h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16)); }
    else if (chunk === "VP8L") { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); w = 1 + (v & 0x3fff); h = 1 + ((v >>> 14) & 0x3fff); a = ((v >>> 28) & 1) === 1; }
    else if (chunk === "VP8 ") { w = (b[26] | (b[27] << 8)) & 0x3fff; h = (b[28] | (b[29] << 8)) & 0x3fff; a = false; }
    return { mime: "image/webp", ext: "webp", width: w, height: h, hasAlpha: a };
  }
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return { mime: "application/zip", ext: "zip", width: null, height: null, hasAlpha: null };
  return null;
}
export function validateUpload(kind: string, bytes: Uint8Array, declaredMime?: string) {
  if (!["logo", "referans", "urun"].includes(kind)) throw new CsError(400, "gecersiz_tur", "Geçersiz dosya türü.");
  const limit = FILE_LIMITS[kind as FileKind];
  if (!bytes.length) throw new CsError(400, "bos_dosya", "Dosya boş.");
  if (bytes.length > limit) throw new CsError(413, "dosya_buyuk", `Dosya çok büyük (en fazla ${Math.round(limit / 1048576)} MB).`);
  const s = sniffFile(bytes);
  if (!s || s.mime === "application/zip") throw new CsError(415, "gecersiz_icerik", "Yalnız PNG, JPG/JPEG veya WEBP kabul edilir (dosya içeriği doğrulandı).");
  if (declaredMime && declaredMime !== s.mime && !(declaredMime === "image/jpg" && s.mime === "image/jpeg")) throw new CsError(415, "tur_uyusmuyor", "Dosya uzantısı/türü içerikle uyuşmuyor.");
  if (s.width != null && s.height != null && (s.width < 16 || s.height < 16 || s.width > 12000 || s.height > 12000)) throw new CsError(400, "boyut", "Görsel boyutu desteklenmiyor (16–12000 px).");
  return { ...s, sha256: sha256Hex(bytes), bytes: bytes.length };
}
export const sha256Hex = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
/** Depolama yolu: yalnız sunucunun ürettiği güvenli parçalardan oluşur (path traversal imkânsız). */
export function storagePath(companyId: string, area: string, name: string) {
  uuidOrThrow(companyId, "müşteri");
  if (!/^[a-z_]{2,20}$/.test(area)) throw new CsError(400, "gecersiz_alan", "Geçersiz depolama alanı.");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(name) || name.includes("..")) throw new CsError(400, "gecersiz_ad", "Geçersiz dosya adı.");
  return `${companyId}/${area}/${name}`;
}

// ── Belirteç / eşleştirme ─────────────────────────────────────────────────────────
export const newDeviceToken = () => "hkd_" + randomBytes(32).toString("base64url");
export const DEVICE_TOKEN_RE = /^hkd_[A-Za-z0-9_-]{43}$/;
export function newPairingCode() { // 8 karakter, karışmayan alfabe (0/O, 1/I yok), ~40 bit; 10 dk geçerli, 5 deneme
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const r = randomBytes(8);
  return Array.from(r, x => A[x % A.length]).join("").replace(/^(.{4})/, "$1-");
}
export const normalizePairingCode = (c: unknown) => (typeof c === "string" ? c.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");
export const safeEqualHex = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

// ── Cihaz çevrimiçi durumu ────────────────────────────────────────────────────────
export const OFFLINE_AFTER_MS = 120_000;
export function deviceState(d: { status: string; last_seen_at: string | null; revoked_at: string | null }, now = Date.now()) {
  if (d.revoked_at) return "iptal";
  if (!d.last_seen_at || now - Date.parse(d.last_seen_at) > OFFLINE_AFTER_MS) return "cevrimdisi";
  return d.status === "cevrimdisi" ? "cevrimici" : d.status;
}

// ── Üretim planı (kategori × format adetleri) ──────────────────────────────────────
export interface PlanRow { name: string; categoryId?: string | null; posts: number; squares: number; carousels: number; stories: number; reels: number; ads: number; variations: number; instruction?: string; cta?: string; textPref?: string; style?: string; priority?: number; useLogo?: boolean; useProduct?: boolean; refIds?: string[] }
export const MAX_ITEMS_PER_PROJECT = 200;
export function normalizeRows(input: unknown): PlanRow[] {
  if (!Array.isArray(input)) throw new CsError(400, "satir_yok", "En az bir kategori satırı gerekli.");
  const rows = input.slice(0, 40).map((r: any) => ({
    name: cleanText(r?.name, 80), categoryId: cleanText(r?.categoryId, 80) || null,
    posts: clampInt(r?.posts, 0, 60, 0), squares: clampInt(r?.squares, 0, 60, 0), carousels: clampInt(r?.carousels, 0, 60, 0), stories: clampInt(r?.stories, 0, 60, 0), reels: clampInt(r?.reels, 0, 60, 0), ads: clampInt(r?.ads, 0, 60, 0),
    variations: clampInt(r?.variations, 1, 4, 1), instruction: cleanText(r?.instruction, 1500), cta: cleanText(r?.cta, 120), textPref: cleanText(r?.textPref, 60), style: cleanText(r?.style, 80),
    priority: clampInt(r?.priority, 1, 9, 5), useLogo: r?.useLogo !== false, useProduct: r?.useProduct !== false,
    refIds: Array.isArray(r?.refIds) ? r.refIds.filter(isUuid).slice(0, 8) : [],
  })).filter(r => r.name && rowTotal(r) > 0);
  if (!rows.length) throw new CsError(400, "satir_yok", "En az bir kategori ve bir format adedi girin.");
  const total = rows.reduce((s, r) => s + rowTotal(r), 0);
  if (total > MAX_ITEMS_PER_PROJECT) throw new CsError(400, "cok_fazla", `Bir projede en fazla ${MAX_ITEMS_PER_PROJECT} görsel planlanabilir (istenen ${total}).`);
  return rows;
}
export const rowTotal = (r: PlanRow) => FORMAT_KEYS.reduce((s, k) => s + r[k], 0) * Math.max(1, r.variations);

// ── Creative Engine 2.1 ayarları (masaüstü DesignConfig anahtarlarıyla birebir) ──────
export const BASIC_SETTINGS = ["style", "quality", "diversity", "textMode", "cta", "noCta", "useLogo", "logoPos", "logoSize"] as const;
export const ADVANCED_SETTINGS = ["colorMode", "logoOpacity", "designMode", "effects", "composition", "extra", "customText", "model"] as const;

/** Ayarları beyaz liste ile temizler. Bilinmeyen anahtar atılır → masaüstü talimat oluşturucusuna yalnız tanınan ayar gider. */
export function sanitizeSettings(input: unknown): Record<string, unknown> {
  const o: Record<string, unknown> = {}; const s = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  for (const k of [...BASIC_SETTINGS, ...ADVANCED_SETTINGS]) {
    const v = s[k]; if (v == null || v === "") continue;
    if (k === "noCta" || k === "useLogo") o[k] = v === true || v === "true";
    else if (k === "logoSize") o[k] = clampInt(v, 10, 60, 40);
    else if (k === "logoOpacity") o[k] = clampInt(v, 30, 100, 100);
    else if (ENUMS[k]) { if (ENUMS[k].includes(String(v))) o[k] = String(v); }
    else o[k] = cleanText(v, k === "extra" ? 2000 : 200); // style, extra, customText, cta: serbest metin (sanitize)
  }
  if (o.noCta === true) delete o.cta; // CTA kapalıysa CTA metni gönderilmez (çelişki yok)
  return o;
}
/** Marka varsayılanları + iş ayarları → DEĞİŞMEZ anlık kopya (iş oluşturulduktan sonra marka değişse de bu iş etkilenmez). */
export function settingsSnapshot(brand: Record<string, unknown> | null, settings: Record<string, unknown>, rows: PlanRow[], meta: Record<string, unknown>) {
  const defaults = sanitizeSettings((brand as any)?.defaults ?? {});
  return Object.freeze({ v: 1, engine: "Creative Engine 2.1", integration: INTEGRATION_VERSION, settings: { ...defaults, ...sanitizeSettings(settings) }, rows, brandVersion: (brand as any)?.__version ?? null, ...meta, frozenAt: new Date().toISOString() });
}

// ── Marka hafızası senkronu (sürümlü, çakışma denetimli) ────────────────────────────
export const BRAND_FIELDS = ["description", "slogan", "tone", "target_audience", "products_text", "services_text", "primary_color", "secondary_colors", "accent_colors", "palette", "heading_font", "body_font", "cta_preferences", "design_rules", "differentiators", "defaults"] as const;
const isEmptyVal = (v: unknown) => v == null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v as object).length);
export function sanitizeBrand(input: unknown) {
  const s = (input && typeof input === "object" ? input : {}) as Record<string, unknown>; const o: Record<string, unknown> = {};
  for (const k of BRAND_FIELDS) {
    const v = s[k]; if (v === undefined) continue;
    if (k === "defaults") o[k] = sanitizeSettings(v);
    else if (/color|palette/.test(k)) o[k] = cleanText(v, 200).split(/[,\s]+/).filter(c => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c)).join(", ");
    else o[k] = cleanText(v, 3000);
  }
  return o;
}
export type BrandMerge = { ok: true; data: Record<string, unknown>; version: number; changed: string[] } | { ok: false; conflict: true; serverVersion: number; server: Record<string, unknown>; fields: string[] };
/**
 * baseVersion: istemcinin en son gördüğü sürüm. Sunucu ilerlemişse ve aynı alanlar farklı değiştirilmişse ÇAKIŞMA döner (sessiz ezme yok).
 * Boş gelen alanlar sunucudaki dolu değeri SİLMEZ (boş kayıt yerel/uzak veriyi ezmez); silme için açık `clear` listesi gerekir.
 */
export function mergeBrand(server: { version: number; data: Record<string, unknown> } | null, incoming: Record<string, unknown>, baseVersion: number | null, clear: string[] = [], serverChangedSinceBase?: string[]): BrandMerge {
  const cur = server?.data ?? {}; const curV = server?.version ?? 0;
  const inc = sanitizeBrand(incoming);
  const changed = Object.keys(inc).filter(k => !isEmptyVal(inc[k]) && JSON.stringify(inc[k]) !== JSON.stringify(cur[k]));
  const clears = clear.filter(k => (BRAND_FIELDS as readonly string[]).includes(k) && !isEmptyVal(cur[k]));
  if (server && baseVersion != null && baseVersion < curV) {
    // İstemci eski sürümü görmüş: yalnız istemcinin değiştirdiği alanlar sunucuda da (taban sonrası) değiştiyse çakışma.
    const mine = [...changed, ...clears];
    const fields = serverChangedSinceBase ? mine.filter(k => serverChangedSinceBase.includes(k)) : mine;
    if (fields.length) return { ok: false, conflict: true, serverVersion: curV, server: cur, fields };
  }
  if (!changed.length && !clears.length) return { ok: true, data: cur, version: curV, changed: [] };
  const data = { ...cur }; for (const k of changed) data[k] = inc[k]; for (const k of clears) delete data[k];
  return { ok: true, data, version: curV + 1, changed: [...changed, ...clears] };
}

// ── Maliyet korumaları ────────────────────────────────────────────────────────────
export interface CostLimits { dailyMax: number; projectMax: number; revisionMax: number; costAck: boolean }
export const DEFAULT_LIMITS: CostLimits = { dailyMax: 20, projectMax: 60, revisionMax: 3, costAck: false };
export function sanitizeLimits(v: unknown): CostLimits {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { dailyMax: clampInt(s.dailyMax, 0, 500, DEFAULT_LIMITS.dailyMax), projectMax: clampInt(s.projectMax, 0, 500, DEFAULT_LIMITS.projectMax), revisionMax: clampInt(s.revisionMax, 0, 20, DEFAULT_LIMITS.revisionMax), costAck: s.costAck === true };
}
/** Yapay zekâ kullanan işler için ön denetim. Yerel şablon / simülasyon işleri maliyetsizdir ve sınırlanmaz. Kesin sayaç masaüstündedir. */
export function costCheck(o: { aiItems: number; usedToday: number; limits: CostLimits; kind: "uretim" | "revizyon"; revisionsForImage?: number }) {
  if (o.aiItems <= 0) return { ok: true, reason: "Yapay zekâ kullanılmıyor (yerel şablon) — maliyet yok." };
  if (!o.limits.costAck) return { ok: false, reason: "Yapay zekâ üretimi için Stüdyo Ayarları'nda maliyet/limit onayı verilmemiş." };
  if (o.kind === "revizyon" && (o.revisionsForImage ?? 0) >= o.limits.revisionMax) return { ok: false, reason: `Bu görsel için yapay zekâ revizyon sınırı (${o.limits.revisionMax}) doldu.` };
  if (o.aiItems > o.limits.projectMax) return { ok: false, reason: `Proje sınırı aşıldı: ${o.aiItems} > ${o.limits.projectMax}.` };
  if (o.usedToday + o.aiItems > o.limits.dailyMax) return { ok: false, reason: `Günlük sınır aşılır: bugün ${o.usedToday} + ${o.aiItems} > ${o.limits.dailyMax}. İş yine de kuyruğa alınabilir; Mac günlük sınırda otomatik durur.` , soft: true };
  return { ok: true, reason: "Sınırlar içinde. Not: ChatGPT aboneliğinizin kullanım limitinden düşer; ek kredi ayarlarını uygulama denetleyemez." };
}

