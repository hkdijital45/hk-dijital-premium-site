import { getSession, type AppSession } from "./auth";
import { canViewAccounting } from "./accounting-permissions";

export type CanonicalRole = "admin" | "owner" | "finance" | "yonetici" | "editor" | "musteri";

export const adminModules = [
  "dashboard", "genel-arama", "kullanim-kilavuzu", "crm", "leads", "musteriler",
  "takip-gorevleri", "notlar", "musteri-bulucu", "haritalar", "bolgesel-analiz",
  "rakip-listesi", "kaydedilen-adaylar", "meta-analiz", "google-analiz",
  "sosyal-medya-denetimi", "funnel-analizi", "reklam-firsatlari", "hazirlik", "ai-studio", "icerik-onerileri",
  "prompt-kutuphanesi", "kampanya-hazirligi", "kampanyalar", "teklifler", "teklif-listesi", "raporlar", "website-analytics", "ad-insights",
  "reklam-operasyon-merkezi",
  "rapor-yorumlari", "disa-aktarimlar", "kullanicilar", "roller-yetkiler",
  "site-ayarlari", "api-ayarlari", "tema-ayarlari", "medya", "sistem-loglari",
  "growth-engine", "funnel-builder", "marketplace",
  "gorevler", "belgeler", "tahsilat", "karlilik", "muhasebe", "muhasebe-export", "rakip-analizi",
  "sosyal-medya-plani", "aylik-raporlar", "hk-asistan", "agent-hub", "hk-intelligence-ceo", "sektor-sistemleri",
  "sistem-sagligi", "sistem-test-merkezi", "sistem-rehberi", "veri-aktarma", "veri-sifirlama", "qa-center", "iletisim-merkezi", "blog-seo",
  "growth-intelligence", "customer-risk", "ad-optimization", "seo-autopilot", "operational-quality", "ai-workforce", "social-autopilot",
  "analiz-raporlama", "on-inceleme", "gelen-talepler", "rapor-merkezi", "markalar", "icerik-studyosu"
] as const;

export type AdminModule = (typeof adminModules)[number];

const moduleAliases: Record<string, AdminModule> = {
  maps: "haritalar",
  business_discovery: "musteri-bulucu",
  "kullanici-yonetimi": "kullanicilar",
  "roller-yetkiler": "kullanicilar"
};

export function normalizeModule(module?: string | null): AdminModule | null {
  if (!module) return null;
  const normalized = moduleAliases[module] || module;
  return adminModules.includes(normalized as AdminModule) ? normalized as AdminModule : null;
}

export const roleTemplates: Record<CanonicalRole, AdminModule[]> = {
  admin: [...adminModules],
  owner: [...adminModules],
  finance: ["dashboard", "genel-arama", "tahsilat", "karlilik", "muhasebe", "muhasebe-export", "veri-aktarma", "sistem-rehberi"],
  yonetici: [
    "dashboard", "genel-arama", "kullanim-kilavuzu", "crm", "leads", "musteriler",
    "takip-gorevleri", "notlar", "musteri-bulucu", "haritalar", "bolgesel-analiz",
    "kaydedilen-adaylar", "meta-analiz", "google-analiz", "sosyal-medya-denetimi", "hazirlik", "ai-studio", "agent-hub", "hk-intelligence-ceo", "ai-workforce", "blog-seo", "growth-intelligence", "kampanyalar", "reklam-operasyon-merkezi", "teklifler", "teklif-listesi",
    "raporlar", "website-analytics", "ad-insights", "growth-engine", "funnel-builder", "marketplace", "rapor-yorumlari", "disa-aktarimlar", "gorevler", "belgeler",
    "rakip-analizi", "sosyal-medya-plani", "aylik-raporlar", "hk-asistan", "sektor-sistemleri", "sistem-sagligi", "sistem-rehberi", "veri-aktarma", "iletisim-merkezi",
    "customer-risk", "ad-optimization", "seo-autopilot", "operational-quality", "social-autopilot", "analiz-raporlama", "on-inceleme", "gelen-talepler", "rapor-merkezi", "markalar", "icerik-studyosu"
  ],
  editor: [
    "dashboard", "genel-arama", "kullanim-kilavuzu", "crm", "leads", "hazirlik",
    "ai-studio", "agent-hub", "blog-seo", "growth-intelligence", "seo-autopilot", "social-autopilot", "icerik-onerileri", "prompt-kutuphanesi", "kampanya-hazirligi",
    "teklifler", "teklif-listesi", "raporlar", "website-analytics", "reklam-operasyon-merkezi", "growth-engine", "funnel-builder", "marketplace", "rapor-yorumlari", "disa-aktarimlar", "medya", "sistem-rehberi", "iletisim-merkezi", "rapor-merkezi", "markalar"
  ],
  musteri: []
};

export function normalizeRole(role?: string | null): CanonicalRole {
  if (role === "sales") return "yonetici";
  if (role === "customer") return "musteri";
  if (role === "owner" || role === "finance") return role;
  if (role === "yonetici" || role === "editor" || role === "musteri") return role;
  return "admin";
}

export function getAllowedModules(session?: AppSession | null): AdminModule[] {
  if (!session) return [];
  const role = normalizeRole(session.role);
  if (role === "admin") return roleTemplates.admin;
  const configured = Array.isArray(session.allowedModules)
    ? session.allowedModules.map(normalizeModule).filter((module): module is AdminModule => Boolean(module))
    : [];
  if (role === "yonetici" && configured.length) return [...new Set([...configured, ...roleTemplates.yonetici])];
  return configured.length ? [...new Set(configured)] : roleTemplates[role];
}

export function canAccessModule(session: AppSession | null | undefined, module: string) {
  const normalized = normalizeModule(module);
  return normalized ? getAllowedModules(session).includes(normalized) : false;
}

export async function getCurrentUser() {
  return getSession();
}

export async function getCurrentUserRole() {
  return normalizeRole((await getSession())?.role);
}

export async function requireModuleAccess(module: string) {
  const session = await getSession();
  return canAccessModule(session, module) ? session : null;
}

export async function requireAdmin() {
  const session = await getSession();
  return normalizeRole(session?.role) === "admin" ? session : null;
}

export { canViewAccounting };
