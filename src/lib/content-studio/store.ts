// AI İçerik Stüdyosu — veri erişim soyutlaması. Üretimde Supabase REST (service_role, yalnız sunucu);
// testlerde bellek içi uygulama (aynı filtre anlamı) → servis katmanı gerçek veritabanı olmadan uçtan uca test edilir.
import { randomUUID } from "node:crypto";

export type Filter = string | number | boolean | null | { in: (string | number)[] } | { neq: string | number | boolean } | { gte: string | number } | { lt: string | number } | { lte: string | number } | { is: null } | { not_null: true };
export type Where = Record<string, Filter>;
export interface Query { order?: { col: string; asc?: boolean }[]; limit?: number; offset?: number; select?: string }
export type Row = Record<string, any>;
export interface Db {
  select<T extends Row = Row>(table: string, where?: Where, q?: Query): Promise<T[]>;
  insert<T extends Row = Row>(table: string, row: Row | Row[]): Promise<T[]>;
  update<T extends Row = Row>(table: string, where: Where, patch: Row): Promise<T[]>;
  count(table: string, where?: Where): Promise<number>;
  rpc<T = unknown>(fn: string, args: Row): Promise<T>;
}
export interface BlobStore {
  put(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  signDownload(path: string, seconds: number): Promise<string>;
  signUpload(path: string): Promise<{ url: string; token: string }>;
  exists(path: string): Promise<{ bytes: number } | null>;
}

// ── Supabase REST (PostgREST) ─────────────────────────────────────────────────────
const enc = (v: string | number | boolean) => encodeURIComponent(String(v));
export function toPostgrest(where: Where = {}, q: Query = {}) {
  const p: string[] = [`select=${q.select ?? "*"}`];
  for (const [k, f] of Object.entries(where)) {
    if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new Error("Geçersiz sütun"); // enjeksiyon koruması
    if (f === null || (typeof f === "object" && f && "is" in f)) p.push(`${k}=is.null`);
    else if (typeof f !== "object") p.push(`${k}=eq.${enc(f)}`);
    else if ("in" in f) p.push(`${k}=in.(${f.in.map(x => `"${String(x).replace(/["\\]/g, "")}"`).map(encodeURIComponent).join(",")})`);
    else if ("neq" in f) p.push(`${k}=neq.${enc(f.neq)}`);
    else if ("gte" in f) p.push(`${k}=gte.${enc(f.gte)}`);
    else if ("lte" in f) p.push(`${k}=lte.${enc(f.lte)}`);
    else if ("lt" in f) p.push(`${k}=lt.${enc(f.lt)}`);
    else if ("not_null" in f) p.push(`${k}=not.is.null`);
  }
  if (q.order?.length) p.push(`order=${q.order.map(o => `${o.col}.${o.asc ? "asc" : "desc"}`).join(",")}`);
  if (q.limit) p.push(`limit=${q.limit}`);
  if (q.offset) p.push(`offset=${q.offset}`);
  return p.join("&");
}
export function restDb(rest: <T>(path: string, init?: RequestInit) => Promise<T>): Db {
  return {
    select: (t, w, q) => rest(`${t}?${toPostgrest(w, q)}`),
    insert: (t, row) => rest(t, { method: "POST", body: JSON.stringify(row), headers: { Prefer: "return=representation" } }),
    update: (t, w, patch) => { const qs = toPostgrest(w).replace(/^select=\*&?/, ""); if (!qs) throw new Error("Filtresiz güncelleme reddedildi"); return rest(`${t}?${qs}`, { method: "PATCH", body: JSON.stringify(patch), headers: { Prefer: "return=representation" } }); },
    count: async (t, w) => (await rest<Row[]>(`${t}?${toPostgrest(w, { select: "id", limit: 10000 })}`)).length,
    rpc: (fn, args) => rest(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) }),
  };
}
export function supabaseBlobStore(bucket = "content-studio"): BlobStore {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const h = { apikey: key || "", Authorization: `Bearer ${key || ""}` };
  const ep = (p: string) => p.split("/").map(encodeURIComponent).join("/");
  return {
    async put(path, bytes, mime) {
      const r = await fetch(`${base}/storage/v1/object/${bucket}/${ep(path)}`, { method: "POST", headers: { ...h, "Content-Type": mime, "x-upsert": "false" }, body: Buffer.from(bytes) });
      if (!r.ok && r.status !== 409) throw new Error(`Depolama yüklemesi başarısız (${r.status})`);
    },
    async signDownload(path, seconds) {
      const r = await fetch(`${base}/storage/v1/object/sign/${bucket}/${ep(path)}`, { method: "POST", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: seconds }) });
      if (!r.ok) throw new Error(`İmzalı URL üretilemedi (${r.status})`);
      const j = await r.json() as { signedURL?: string; signedUrl?: string };
      return `${base}/storage/v1${j.signedURL ?? j.signedUrl}`;
    },
    async signUpload(path) {
      const r = await fetch(`${base}/storage/v1/object/upload/sign/${bucket}/${ep(path)}`, { method: "POST", headers: h });
      if (!r.ok) throw new Error(`Yükleme URL'si üretilemedi (${r.status})`);
      const j = await r.json() as { url: string; token: string };
      return { url: `${base}/storage/v1${j.url}`, token: j.token };
    },
    async exists(path) {
      const dir = path.split("/").slice(0, -1).join("/"), name = path.split("/").pop();
      const r = await fetch(`${base}/storage/v1/object/list/${bucket}`, { method: "POST", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify({ prefix: dir, search: name, limit: 5 }) });
      if (!r.ok) return null;
      const list = await r.json() as { name: string; metadata?: { size?: number } }[];
      const f = list.find(x => x.name === name); return f ? { bytes: f.metadata?.size ?? 0 } : null;
    },
  };
}

// ── Bellek içi uygulama (testler ve simülasyon) ───────────────────────────────────
const UNIQUE: Record<string, string[][]> = {
  cs_devices: [["token_hash"]], cs_pairing_codes: [["code_hash"]], cs_jobs: [["idempotency_key"]], cs_image_versions: [["sync_id"], ["image_id", "version"]],
  cs_images: [["company_id", "local_asset_id"]], cs_approvals: [["sync_id"]], cs_sync_log: [["sync_id"]], cs_brand_profiles: [["company_id"]], cs_brand_profile_history: [["company_id", "version"]], cs_settings: [["key"]], cs_files: [["storage_path"]],
};
/** Veritabanı DEFAULT değerlerinin bellek karşılığı (migration ile aynı). */
const DEFAULTS: Record<string, Row> = {
  cs_jobs: { cancel_requested: false, attempt_count: 0, done: 0, failed: 0, total: 0, priority: 5, simulated: false, status: "beklemede", device_id: null, lease_until: null, provider_sent_at: null, result: null },
  cs_images: { approval: "bekliyor", approval_version: 0, current_version: 1 }, cs_files: { deleted_at: null }, cs_devices: { revoked_at: null, status: "cevrimdisi", capabilities: {} },
  cs_pairing_codes: { used_at: null, attempts: 0 }, cs_notifications: { read_at: null }, cs_qc_results: { manual_review: false }, cs_revisions: { status: "beklemede", params: {} },
  cs_job_attempts: { ended_at: null }, cs_calendar_entries: { status: "planlandi" },
};
const match = (r: Row, w: Where) => Object.entries(w).every(([k, f]) => {
  const v = r[k];
  if (f === null || (typeof f === "object" && f && "is" in f)) return v == null;
  if (typeof f !== "object") return v === f;
  if ("in" in f) return f.in.includes(v);
  if ("neq" in f) return v !== f.neq;
  if ("gte" in f) return v != null && v >= f.gte;
  if ("lte" in f) return v != null && v <= f.lte;
  if ("lt" in f) return v != null && v < f.lt;
  if ("not_null" in f) return v != null;
  return false;
});
export class MemoryDb implements Db {
  tables: Record<string, Row[]> = {};
  now = () => new Date().toISOString();
  private t(n: string) { return (this.tables[n] ??= []); }
  async select<T extends Row>(table: string, w: Where = {}, q: Query = {}) {
    let rows = this.t(table).filter(r => match(r, w));
    for (const o of [...(q.order ?? [])].reverse()) rows = [...rows].sort((a, b) => (a[o.col] < b[o.col] ? -1 : a[o.col] > b[o.col] ? 1 : 0) * (o.asc ? 1 : -1));
    rows = rows.slice(q.offset ?? 0, q.limit ? (q.offset ?? 0) + q.limit : undefined);
    return structuredClone(rows) as T[];
  }
  async insert<T extends Row>(table: string, row: Row | Row[]) {
    const out: Row[] = [];
    for (const r0 of Array.isArray(row) ? row : [row]) {
      const r = { id: randomUUID(), created_at: this.now(), ...(DEFAULTS[table] ?? {}), ...structuredClone(r0) };
      for (const cols of UNIQUE[table] ?? []) if (this.t(table).some(x => cols.every(c => x[c] === r[c] && r[c] != null))) throw new Error(`duplicate key value violates unique constraint (${table}.${cols.join(",")})`);
      this.t(table).push(r); out.push(r);
    }
    return structuredClone(out) as T[];
  }
  async update<T extends Row>(table: string, w: Where, patch: Row) {
    if (!Object.keys(w).length) throw new Error("Filtresiz güncelleme reddedildi");
    const rows = this.t(table).filter(r => match(r, w)); for (const r of rows) Object.assign(r, structuredClone(patch));
    return structuredClone(rows) as T[];
  }
  async count(table: string, w: Where = {}) { return this.t(table).filter(r => match(r, w)).length; }
  async rpc<T>(fn: string, args: Row): Promise<T> {
    if (fn !== "cs_claim_job") throw new Error("Bilinmeyen rpc");
    const now = this.now();
    const c = this.t("cs_jobs").filter(j => !j.cancel_requested && (j.status === "beklemede" || (j.status === "atandi" && j.lease_until < now)))
      .sort((a, b) => a.priority - b.priority || (a.created_at < b.created_at ? -1 : 1))[0];
    if (!c) return [] as T;
    Object.assign(c, { status: "atandi", device_id: args.p_device, lease_until: new Date(Date.now() + (args.p_lease_seconds ?? 300) * 1000).toISOString(), attempt_count: (c.attempt_count ?? 0) + 1, updated_at: now });
    this.t("cs_job_attempts").push({ id: randomUUID(), job_id: c.id, device_id: args.p_device, started_at: now, ended_at: null });
    return [structuredClone(c)] as T;
  }
}
export class MemoryBlobs implements BlobStore {
  files = new Map<string, { bytes: Uint8Array; mime: string }>();
  pendingUploads = new Map<string, string>();
  async put(path: string, bytes: Uint8Array, mime: string) { if (!this.files.has(path)) this.files.set(path, { bytes, mime }); }
  async signDownload(path: string, seconds: number) { return `memory://dl/${encodeURIComponent(path)}?exp=${seconds}`; }
  async signUpload(path: string) { const token = randomUUID(); this.pendingUploads.set(token, path); return { url: `memory://ul/${encodeURIComponent(path)}`, token }; }
  async exists(path: string) { const f = this.files.get(path); return f ? { bytes: f.bytes.length } : null; }
  /** Test: imzalı URL'ye yüklemeyi taklit eder. */
  simulateSignedUpload(token: string, bytes: Uint8Array, mime: string) { const p = this.pendingUploads.get(token); if (!p) throw new Error("geçersiz yükleme belirteci"); this.files.set(p, { bytes, mime }); this.pendingUploads.delete(token); }
}
