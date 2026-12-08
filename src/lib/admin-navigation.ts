import type { AdminModule } from "@/lib/permissions";
import { CS_SECTIONS } from "./content-studio/shared.ts";

export type AdminNavigationItem = {
  label: string;
  slug: string;
  module: AdminModule;
  description: string;
};

export type AdminNavigationGroup = {
  label: string;
  description: string;
  icon: string;
  badge: string;
  accent: string;
  items: AdminNavigationItem[];
};

const adminNavigationSourceGroups: AdminNavigationGroup[] = [
  {
    label: "AI İçerik Stüdyosu",
    description: "HK Content Studio Pro ile hibrit üretim: plan web'de, üretim yetkili Mac'te.",
    icon: "Bot",
    badge: "Stüdyo",
    accent: "from-teal-500 via-cyan-400 to-amber-400",
    items: CS_SECTIONS.map((s) => ({ label: s.label, slug: s.slug, module: "icerik-studyosu" as AdminModule, description: s.description }))
  },
  {
    label: "Ana Merkez",
    description: "Günlük ajans özeti ve executive karar masası.",
    icon: "LayoutDashboard",
    badge: "OS",
    accent: "from-cyan-400 via-sky-500 to-blue-600",
    items: [
      { label: "Dashboard", slug: "", module: "dashboard", description: "Ajans KPI'ları, öncelikler ve günlük operasyon özeti." },
      { label: "HK Intelligence CEO", slug: "hk-intelligence-ceo", module: "hk-intelligence-ceo", description: "AI ajanlarını, riskleri, KPI'ları ve ajans operasyon kararlarını tek executive masadan yönetin." },
      { label: "HK Intelligence Kontrol Merkezi", slug: "hk-intelligence-kontrol-merkezi", module: "hk-intelligence-ceo", description: "Müşteri yaşam döngüsü, kârlılık sıralaması, teklif tahmini, risk ve öneri motoru — tek kontrol ekranında." }
    ]
  },
  {
    label: "Müşteri Merkezi",
    description: "Müşteri, firma, şube, kurulum ve müşteri notları.",
    icon: "UsersRound",
    badge: "Müşteri",
    accent: "from-emerald-400 via-teal-500 to-cyan-600",
    items: [
      { label: "Müşteriler", slug: "musteriler", module: "musteriler", description: "Aktif, pasif ve aday müşteri kayıtlarını yönet." },
      { label: "Onboarding", slug: "customers/onboarding", module: "musteriler", description: "Yeni müşteri kurulum ve başlangıç kontrol adımları." },
      { label: "Müşteri Entegrasyonları", slug: "musteri-entegrasyonlari", module: "api-ayarlari", description: "Müşteri bazlı manuel/OAuth hazırlık bağlantıları, Meta, Google, GA4, GTM ve web analitiği durumu." },
      { label: "Müşteri Paketleri", slug: "musteri-paketleri", module: "hk-intelligence-ceo", description: "Uygulanan paketler, planlar ve AI operasyon çıktıları." },
      { label: "Müşteri Markalama", slug: "musteri-markalama", module: "musteriler", description: "Müşteri paneli logo, renk ve karşılama ayarları." }
    ]
  },
  {
    label: "CRM Merkezi",
    description: "Lead, müşteri keşfi, satış hunisi ve teklif takibi.",
    icon: "UsersRound",
    badge: "CRM",
    accent: "from-blue-400 via-cyan-500 to-emerald-600",
    items: [
      { label: "Gelen Talepler", slug: "gelen-talepler", module: "gelen-talepler", description: "Web sitesi iletişim formundan gelen talepleri inceleyin ve uygun olanları Lead'e dönüştürün." },
      { label: "Ön İnceleme Merkezi", slug: "on-inceleme", module: "on-inceleme", description: "Potansiyel ve mevcut müşteriler için satış öncesi dijital ön inceleme raporları (dahili ve müşteriye sunulabilir)." },
      { label: "Lead Merkezi", slug: "leads", module: "leads", description: "Başvurular, iletişim bilgileri ve lead durumları." },
      { label: "Müşteri Keşfi", slug: "musteri-kesfi", module: "musteri-bulucu", description: "Yeni işletme adayları ve dijital fırsat sinyalleri." },
      { label: "Haritalar", slug: "haritalar", module: "haritalar", description: "Bölgesel işletme keşfi ve Google Maps sinyalleri." },
      { label: "Rakip İstihbarat Merkezi", slug: "rakip-analizi", module: "rakip-analizi", description: "Lead veya müşteri için gerçek rakip keşfi, skor ve sinyal takibi." },
      { label: "Satış Hunisi", slug: "satis-hunisi", module: "leads", description: "Lead aşamaları, fırsatlar ve satış ilerleme görünümü." },
      { label: "Teklif Oluştur", slug: "teklif-hazirlama", module: "teklifler", description: "Lead veya müşteri verisinden teklif hazırlama." },
      { label: "Teklif Merkezi", slug: "teklif-merkezi", module: "teklifler", description: "Tüm tekliflerin arama/filtre/durum takibi, revizyon geçmişi ve dışa aktarımı (Teklif Motoru)." },
      { label: "Teklif Takip Merkezi", slug: "teklif-takip-merkezi", module: "teklifler", description: "Teklif sonrası 3, 7, 14 ve 21 günlük takip akışları." },
      { label: "Kazanıldı / Kaybedildi Analizi", slug: "kazanildi-kaybedildi-analizi", module: "leads", description: "Kapanan fırsatlardan sektör, şehir, paket ve itiraz öğrenimi." }
    ]
  },
  {
    label: "Reklam & Performans",
    description: "Meta, Google, web analitiği, reklam doktoru ve rakip istihbaratı.",
    icon: "FileBarChart",
    badge: "Rapor",
    accent: "from-orange-400 via-pink-500 to-rose-600",
    items: [
      { label: "Kampanyalar", slug: "kampanyalar", module: "kampanyalar", description: "Tüm müşterilere ait reklam kampanyaları ve bütçeler." },
      { label: "Reklam Operasyon Merkezi", slug: "reklam-operasyon-merkezi", module: "reklam-operasyon-merkezi", description: "Müşteri reklam harcaması, kanal sağlığı, funnel, doktor kontrolleri ve yayın öncesi planı tek merkezde." },
      { label: "Reklam Hesabı Eşleştirme", slug: "reklam-hesabi-eslestirme", module: "kampanyalar", description: "Meta ve Google hesaplarını müşteri kayıtlarıyla bağlama." },
      { label: "Google Ads İstihbaratı", slug: "google-istihbarat", module: "google-analiz", description: "Google Ads arama ve dönüşüm performansı." },
      { label: "Meta Reklam İstihbaratı", slug: "meta-istihbarat", module: "meta-analiz", description: "Meta kampanya, kreatif ve dönüşüm performansı." },
      { label: "Web Analitiği", slug: "website-analytics", module: "website-analytics", description: "Pixel, GA4 ve web sitesi dönüşüm takibi." },
      { label: "Reklam Doktoru Pro", slug: "ad-insights", module: "ad-insights", description: "Reklam performansını teşhis eder, sorunları bulur ve aksiyon reçetesi oluşturur." },
      { label: "Rapor Merkezi", slug: "rapor-merkezi", module: "rapor-merkezi", description: "Lead veya müşteri seçerek tüm kayıtlı raporları (ön inceleme, Reklam Doktoru Pro, teklif, müşteri ve aylık raporlar) tek ekranda bul, görüntüle ve indir." },
      { label: "Büyüme Motoru", slug: "growth-engine", module: "growth-engine", description: "Müşteri satış yolculuğunu, funnel yapısını, kreatif ihtiyacını ve takip planını oluştur." },
      { label: "Funnel Planlayıcı", slug: "funnel-builder", module: "funnel-builder", description: "Müşteriye özel funnel amacı, kanal ve eksik adımları kart tabanlı planla." },
      { label: "Modül Pazarı", slug: "marketplace", module: "marketplace", description: "Paket ve modül kartlarından Büyüme Motoru planı başlat." },
    ]
  },
  {
    label: "Yapay Zekâ Merkezi",
    description: "Agent Hub, Yapay Zekâ Stüdyosu, workflow, prompt ve AI hafıza akışları.",
    icon: "Bot",
    badge: "YZ",
    accent: "from-blue-500 via-indigo-500 to-violet-600",
    items: [
      { label: "AI Workforce", slug: "ai-workforce", module: "ai-workforce", description: "Ajans genelinde AI ajanlarını, hazır iş akışlarını, onaylarını ve maliyetini tek yerden yönet." },
      { label: "Agent Hub", slug: "agent-hub", module: "agent-hub", description: "Agent, workflow, hafıza, öğrenme, benchmark ve sağlayıcı yönetimi." },
      { label: "Yapay Zekâ Stüdyosu", slug: "ai-studio", module: "ai-studio", description: "İçerik, analiz ve rapor üretim araçları." },
      { label: "Prompt Merkezi", slug: "prompt-uretimi", module: "prompt-kutuphanesi", description: "Tekrar kullanılabilir yapay zekâ komutları." },
      { label: "Yapay Zekâ Satış Koçu", slug: "ai-satis-kocu", module: "ai-studio", description: "Potansiyel müşteri ve fırsatlar için arama, WhatsApp, e-posta ve itiraz cevapları." },
      { label: "Otonom Operasyonlar", slug: "otonom-operasyonlar", module: "customer-risk", description: "Müşteri risk skorlaması, reklam optimizasyon onayları ve SEO gerileme tespiti — insan onaylı otomasyon." }
    ]
  },
  {
    label: "Ajans Operasyonu",
    description: "Görev, belge, takvim ve ajans operasyon takibi.",
    icon: "Gauge",
    badge: "Ajans",
    accent: "from-cyan-500 via-blue-600 to-indigo-700",
    items: [
      { label: "İletişim Merkezi", slug: "iletisim-merkezi", module: "iletisim-merkezi", description: "Müşteri talepleri, ekip yanıtları, atamalar ve ekip içi iletişim geçmişi." },
      { label: "Görevler", slug: "gorevler", module: "gorevler", description: "Ajans içi yapılacak işler ve müşteri görünür görevler." },
      { label: "Takvim", slug: "takvim", module: "gorevler", description: "Görev, kampanya, rapor ve tahsilat tarihleri." },
      { label: "Ajans Hedefleri", slug: "ajans-hedefleri", module: "karlilik", description: "Aylık gelir, müşteri, teklif, görüşme ve tahsilat hedefleri." },
      { label: "Belgeler", slug: "belgeler", module: "belgeler", description: "Müşteri belgeleri, sözleşmeler ve paylaşılabilir dosyalar." },
      { label: "Sözleşme Oluştur", slug: "sozlesme-olustur", module: "belgeler", description: "Müşteri ve hizmet paketinden sözleşme taslağı." },
      { label: "WhatsApp Hatırlatma Merkezi", slug: "whatsapp-hatirlatma", module: "teklifler", description: "Takip, ödeme ve rapor mesaj şablonları." },
      { label: "Sektör Sistemleri", slug: "sektor-sistemleri", module: "sektor-sistemleri", description: "Sektöre özel operasyon ve takip şablonları." }
    ]
  },
  {
    label: "Muhasebe",
    description: "Tahsilat, gelir/gider, kârlılık ve finans raporlarını tek merkezde yönet.",
    icon: "Gauge",
    badge: "Finans",
    accent: "from-emerald-500 via-teal-600 to-cyan-700",
    items: [
      { label: "Muhasebe Merkezi", slug: "muhasebe", module: "muhasebe", description: "Gelir, gider, tahsilat, tahmin ve finans karar paneli — tahsilat/gelir-gider/bekleyen/gelir tahmini/kârlılık sekmeleri dahil." },
      { label: "HK Ajans Zekası", slug: "ajans-zekasi", module: "karlilik", description: "GEO görünürlük gözlemleri, nakit akışı senaryo tahmini ve upsell fırsatları." }
    ]
  },
  {
    label: "Rapor Merkezi",
    description: "Müşteri raporları, çıktı formatları ve dışa aktarım.",
    icon: "FileBarChart",
    badge: "Rapor",
    accent: "from-violet-400 via-indigo-500 to-blue-600",
    items: [
      { label: "Analiz & Raporlama Merkezi", slug: "analiz-raporlama", module: "analiz-raporlama", description: "Instagram, Facebook, YouTube, Google Ads ve Google Business Profile analitiğini tek panelde birleştirir." },
      { label: "Aylık Raporlar", slug: "aylik-raporlar", module: "aylik-raporlar", description: "Aylık performans, çalışma ve öneri özetleri." },
      { label: "Müşteri Raporları", slug: "musteri-raporlari", module: "raporlar", description: "Meta, Google ve manuel performans raporları." },
      { label: "PDF Rapor Tasarım Merkezi", slug: "pdf-rapor-tasarim", module: "raporlar", description: "PDF rapor görünümü ve bölüm ayarları." },
      { label: "PDF Audit", slug: "pdf-audit", module: "sosyal-medya-denetimi", description: "Dijital denetim sonuçlarını PDF olarak hazırlama." }
    ]
  },
  {
    label: "İçerik & Medya",
    description: "İçerik planları, sosyal medya üretimi ve medya dosyaları.",
    icon: "Bot",
    badge: "İçerik",
    accent: "from-fuchsia-400 via-pink-500 to-rose-600",
    items: [
      { label: "Organik Büyüme Merkezi", slug: "organik-buyume-merkezi", module: "blog-seo", description: "Aylık strateji, içerik planı, konu kümeleri, yazılar, SEO & GEO kontrolü ve yayın — tek merkezden." },
      { label: "HK Growth Intelligence", slug: "growth-intelligence", module: "growth-intelligence", description: "Search Console fırsatları, GEO skorlama, otomasyon ayarları ve günlük SEO/GEO çalışma günlükleri." },
      { label: "İçerik Planları", slug: "icerik-fikirleri", module: "icerik-onerileri", description: "Kanal ve hedefe göre içerik fikirleri." },
      { label: "Sosyal Medya Planı", slug: "sosyal-medya-icerik-plani", module: "sosyal-medya-plani", description: "Müşteri bazlı sosyal medya içerik takvimi." },
      { label: "Social Autopilot", slug: "social-autopilot", module: "social-autopilot", description: "HK Dijital Instagram hesabı için otonom strateji, içerik üretimi, görsel render, yayın kuyruğu, analitik ve performans öğrenmesi." },
      { label: "Kreatif Stüdyo", slug: "kampanya-onerileri", module: "kampanya-hazirligi", description: "Kreatif öneriler, reklam metni, kampanya fikirleri ve içerik taslakları." },
      { label: "Medya", slug: "medya", module: "medya", description: "Görsel, video ve marka dosyaları." },
      { label: "Markalar", slug: "markalar", module: "markalar", description: "Web sitesinde gösterilen \"HK Dijital ile Çalışan Markalar\" bölümünü yönetin." }
    ]
  },
  {
    label: "Entegrasyonlar",
    description: "Reklam, ölçümleme ve dış servis bağlantıları.",
    icon: "Settings2",
    badge: "API",
    accent: "from-emerald-400 via-cyan-500 to-blue-600",
    items: [
      { label: "Entegrasyonlar", slug: "entegrasyonlar", module: "api-ayarlari", description: "Müşteri bazlı hesap bağlantıları, OAuth hazırlığı, Meta, Pixel, Dataset, Google, GA4, Search Console, Ads, GTM, Clarity, Hotjar, SMTP ve API durumu." },
      { label: "HK Connect", slug: "hk-connect", module: "social-autopilot", description: "Müşteri bazlı entegrasyon durumu ve uzaktan güvenli bağlantı linkleri — Meta ve Google hesaplarını müşteri kendi girişiyle bağlar." },
      { label: "Meta", slug: "meta-integrations", module: "api-ayarlari", description: "Meta işletme, reklam hesabı, Pixel ve Dataset bağlantıları." },
      { label: "Google", slug: "google-integrations", module: "api-ayarlari", description: "Google, GA4, Search Console ve Google Ads bağlantıları." },
      { label: "OAuth Kurulum Durumu", slug: "oauth-kurulum-durumu", module: "api-ayarlari", description: "Meta, Google, TikTok ve X otomatik bağlantı ENV ve callback durumunu denetler." },
      { label: "Web Analitiği Bağlantıları", slug: "web-analitik-entegrasyonlari", module: "website-analytics", description: "GTM, Clarity, Hotjar ve web analitiği kurulum durumu." },
      { label: "Discord", slug: "discord-entegrasyonu", module: "agent-hub", description: "Discord webhook bildirim hazırlığı." },
      { label: "API Durumu", slug: "api-durumu", module: "api-ayarlari", description: "Secret göstermeden genel API ve entegrasyon durumu." }
    ]
  },
  {
    label: "Sistem",
    description: "Web sitesi, kullanıcı, görünüm, kalite ve sistem ayarları.",
    icon: "Settings2",
    badge: "Admin",
    accent: "from-slate-500 via-slate-700 to-slate-900",
    items: [
      { label: "Web Sitesi Yönetimi", slug: "web-sitesi-yonetimi", module: "site-ayarlari", description: "Public site içerikleri, paketler ve marka alanları." },
      { label: "Kullanıcı Yönetimi", slug: "kullanici-yonetimi", module: "kullanicilar", description: "Yönetici, ekip ve müşteri kullanıcı yetkileri." },
      { label: "Roller", slug: "roller-yetkiler", module: "kullanicilar", description: "Rol ve modül yetkileri." },
      { label: "Tema / Logo", slug: "tema-logo", module: "tema-ayarlari", description: "Logo ve marka görselleri için merkezi ayarlar." },
      { label: "Sistem Ayarları", slug: "sistem-ayarlari", module: "site-ayarlari", description: "Genel uygulama davranışı ve sistem tercihleri." },
      { label: "Güvenlik", slug: "guvenlik", module: "kullanicilar", description: "Kullanıcı erişimi, rol güvenliği ve yönetim kontrolleri." },
      { label: "HK Asistan Ayarları", slug: "hk-asistan-ayarlari", module: "hk-asistan", description: "Müşteri bazlı HK Asistan izinleri, sağlayıcı modu ve günlük limitler." },
      { label: "Test Merkezi", slug: "operasyonel-kalite-merkezi", module: "operational-quality", description: "Canonical sistem tanılama merkezi: canlı read-only testler, QA bulguları, hata logları, otomasyon durumu ve AI bug özeti tek ekranda." },
      { label: "QA Merkezi", slug: "qa-center", module: "qa-center", description: "Admin aksiyonları, API uçları ve Supabase migration uyumunu denetler." },
      { label: "Sistem Sağlığı", slug: "sistem-sagligi", module: "sistem-sagligi", description: "API, veritabanı, ölçümleme ve servis bağlantı durumları." },
      { label: "Sistem Test Merkezi", slug: "sistem-test-merkezi", module: "sistem-test-merkezi", description: "Otomatik ve manuel sistem kalite kontrolleri." },
      { label: "Log Merkezi", slug: "log-aktivite-merkezi", module: "sistem-loglari", description: "Kullanıcı işlemleri, teknik olaylar ve denetim kayıtları." },
      { label: "Veri Yedekleme", slug: "veri-aktarma", module: "veri-aktarma", description: "Tam yedek, export, import önizleme ve veri aktarma işlemleri." },
      { label: "Veri Sıfırlama Merkezi", slug: "veri-sifirlama-merkezi", module: "veri-sifirlama", description: "Demo/test verilerini veya tüm müşteri operasyon verilerini önizleme, yedekleme ve çift onayla güvenli şekilde sıfırlayın." },
      { label: "Sistem Rehberi", slug: "sistem-rehberi", module: "sistem-rehberi", description: "Tüm modüllerin kullanım kılavuzu, eğitim içerikleri ve sorun giderme rehberleri." }
    ]
  }
];

const navigationGroupPlan = [
  {
    label: "Ana Merkez",
    description: "Günlük ajans özeti ve executive karar masası.",
    icon: "LayoutDashboard",
    badge: "OS",
    accent: "from-cyan-400 via-sky-500 to-blue-600",
    sources: ["Ana Merkez"]
  },
  {
    label: "Müşteri Yönetimi",
    description: "Müşteri, firma, şube, kurulum ve müşteri notları.",
    icon: "UsersRound",
    badge: "Müşteri",
    accent: "from-emerald-400 via-teal-500 to-cyan-600",
    sources: ["Müşteri Merkezi"]
  },
  {
    label: "Satış ve Keşif",
    description: "Lead, müşteri keşfi, satış hunisi ve teklif takibi.",
    icon: "UsersRound",
    badge: "CRM",
    accent: "from-blue-400 via-cyan-500 to-emerald-600",
    sources: ["CRM Merkezi"]
  },
  {
    label: "Operasyon",
    description: "Görev, takvim, iletişim ve ajans iş akışları.",
    icon: "Gauge",
    badge: "Ajans",
    accent: "from-cyan-500 via-blue-600 to-indigo-700",
    sources: ["Ajans Operasyonu"]
  },
  {
    label: "Reklam ve Performans",
    description: "Kampanyalar, reklam hesapları, performans ve raporlama.",
    icon: "FileBarChart",
    badge: "Ads",
    accent: "from-orange-400 via-pink-500 to-rose-600",
    sources: ["Reklam & Performans", "Rapor Merkezi"]
  },
  {
    label: "İçerik ve AI",
    description: "İçerik üretimi, kreatif, SEO ve yapay zekâ araçları.",
    icon: "Bot",
    badge: "AI",
    accent: "from-violet-500 via-purple-500 to-fuchsia-600",
    sources: ["Yapay Zekâ Merkezi", "İçerik & Medya"]
  },
  {
    label: "AI İçerik Stüdyosu",
    description: "Görsel üretim planı, kuyruk, galeri, onay ve teslim — üretim yetkili Mac'te.",
    icon: "Bot",
    badge: "Stüdyo",
    accent: "from-teal-500 via-cyan-400 to-amber-400",
    sources: ["AI İçerik Stüdyosu"]
  },
  {
    label: "Finans",
    description: "Tahsilat, ödeme, kârlılık ve finansal raporlar.",
    icon: "Gauge",
    badge: "Finans",
    accent: "from-emerald-500 via-teal-600 to-cyan-700",
    sources: ["Muhasebe"]
  },
  {
    label: "Entegrasyonlar",
    description: "Reklam, ölçümleme ve dış servis bağlantıları.",
    icon: "Settings2",
    badge: "API",
    accent: "from-emerald-400 via-cyan-500 to-blue-600",
    sources: ["Entegrasyonlar"]
  },
  {
    label: "Sistem",
    description: "Kullanıcılar, yetkiler, kalite ve sistem ayarları.",
    icon: "Settings2",
    badge: "Admin",
    accent: "from-slate-500 via-slate-700 to-slate-900",
    sources: ["Sistem"]
  }
] as const;

export const adminNavigationGroups: AdminNavigationGroup[] = navigationGroupPlan.map((plan) => {
  const seen = new Set<string>();
  const items = adminNavigationSourceGroups
    .filter((group) => plan.sources.some((source) => source === group.label))
    .flatMap((group) => group.items)
    .filter((item) => {
      const key = item.slug || item.label;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const orderedItems = plan.label === "Operasyon"
    ? items.slice().sort((a, b) => {
      const rank = (item: AdminNavigationItem) => item.slug === "" ? 0 : item.slug === "iletisim-merkezi" ? 1 : 2;
      return rank(a) - rank(b);
    })
    : items;

  return {
    label: plan.label,
    description: plan.description,
    icon: plan.icon,
    badge: plan.badge,
    accent: plan.accent,
    items: orderedItems
  };
});

export const adminNavigationItems = adminNavigationGroups.flatMap((group) => group.items);

const legacySlugRedirects: Record<string, string> = {
  destek: "iletisim-merkezi",
  "musteri-mesajlari": "iletisim-merkezi",
  kullanicilar: "kullanici-yonetimi",
  "roller-yetkiler": "kullanici-yonetimi",
  "kullanici-yonetimi": "kullanici-yonetimi",
  crm: "leads",
  "tum-basvurular": "leads",
  "pipeline": "satis-hunisi",
  "satis-pipeline": "satis-hunisi",
  "satis-hunisi": "satis-hunisi",
  "yeni-basvurular": "leads",
  "takipler": "leads",
  "lead-follow-up": "leads",
  // Takip Merkezi (lead follow-up center) was removed — its capability
  // (arama/WhatsApp/toplantı/teklif takipleri) lives in Lead Merkezi's own
  // data/views. Any bookmarked/old link to its own former slug redirects
  // there instead of 404ing.
  "takip-merkezi": "leads",
  "ai-audit": "qa-center",
  "ai-denetim-sistemi": "qa-center",
  "meta-analiz-leadleri": "leads",
  "google-ads-analiz-leadleri": "leads",
  "sosyal-istihbarat-leadleri": "leads",
  "musteri-bul": "musteri-kesfi",
  "musteri-bulucu": "musteri-kesfi",
  "isletme-kesfi": "musteri-kesfi",
  "customers": "musteriler",
  "firmalar": "musteriler",
  "aktif-musteriler": "musteriler",
  "pasif-musteriler": "musteriler",
  "musteri-yonetimi": "musteriler",
  reddedilenler: "leads",
  silinenler: "leads",
  "lead-yonetimi": "leads",
  "lead-analizi": "leads",
  "lead-analysis": "leads",
  "lead-workspace": "leads",
  "crm-lead-workspace": "leads",
  "teklif-takip": "teklif-takip-merkezi",
  "proposal-followups": "teklif-takip-merkezi",
  "won-lost-analysis": "kazanildi-kaybedildi-analizi",
  "ajans-hedef-panosu": "ajans-hedefleri",
  "agency-targets": "ajans-hedefleri",
  "ai-sales-coach": "ai-satis-kocu",
  "hk-agent-hub": "agent-hub",
  "ai-otomasyon": "agent-hub",
  "hk-ceo-masasi": "hk-intelligence-ceo",
  "executive-command-center": "hk-intelligence-ceo",
  "autonomous-agency": "hk-intelligence-ceo",
  "hk-intelligence-autonomous-agency": "hk-intelligence-ceo",
  "teklifler": "teklif-hazirlama",
  "teklif-motoru": "teklif-hazirlama",
  "teklif-listesi": "musteri-raporlari",
  "raporlar": "musteri-raporlari",
  "performans-raporlari": "musteri-raporlari",
  "rapor-yorumlari": "musteri-raporlari",
  "rapor-ciktilari": "musteri-raporlari",
  "rapor-disa-aktar": "veri-aktarma",
  "meta-raporlari": "meta-istihbarat",
  "google-ads-raporlari": "google-istihbarat",
  "web-site-analitigi": "website-analytics",
  "meta-pixel-dataset": "meta-integrations",
  "google-ga4-search-console": "google-integrations",
  "gtm": "google-integrations",
  "premium-pdf-report-design-center": "pdf-rapor-tasarim",
  "pdf-rapor-tasarim-merkezi": "pdf-rapor-tasarim",
  "campaign-mapping": "reklam-hesabi-eslestirme",
  "kampanya-eslestirme": "reklam-hesabi-eslestirme",
  "reklam-hesaplari": "reklam-hesabi-eslestirme",
  "disa-aktarma": "musteri-raporlari",
  "export-center": "veri-aktarma",
  "veri-aktarimi": "veri-aktarma",
  "tema-ayarlari": "tema-logo",
  "site-ayarlari": "web-sitesi-yonetimi",
  "sayfa-icerikleri": "web-sitesi-yonetimi",
  "api-ayarlari": "entegrasyonlar",
  "oauth-kurulum": "oauth-kurulum-durumu",
  "ai-saglayici-ayarlari": "entegrasyonlar",
  "hk-asistan-ayarlari": "hk-asistan-ayarlari",
  "sistem-durumu": "sistem-sagligi",
  "sistem-testleri": "sistem-test-merkezi",
  "system-test-center": "sistem-test-merkezi",
  "system-test": "sistem-test-merkezi",
  "test-center": "sistem-test-merkezi",
  "sistem-loglari": "log-aktivite-merkezi",
  "logs": "log-aktivite-merkezi",
  "log-merkezi": "log-aktivite-merkezi",
  "log-center": "log-aktivite-merkezi",
  "aktivite-akisi": "log-aktivite-merkezi",
  "activity-logs": "log-aktivite-merkezi",
  "backup": "veri-aktarma",
  "data-backup": "veri-aktarma",
  "veri-yedekleme": "veri-aktarma",
  "yedekleme": "veri-aktarma",
  "system-guide": "sistem-rehberi",
  "kullanim-kilavuzu": "sistem-rehberi",
  "guide": "sistem-rehberi",
  takvim: "takvim",
  "medya-logo": "medya",
  "medya-logo-yukleme": "medya",
  "30-gunluk-sosyal-medya-plani": "icerik-fikirleri",
  "icerik-onerileri": "icerik-fikirleri",
  "prompt-kutuphanesi": "prompt-uretimi",
  "kampanya-hazirligi": "kampanya-onerileri",
  "meta-integrations": "meta-istihbarat",
  "google-integrations": "google-istihbarat",
  "rakip-reklamlari": "rakip-analizi",
  "rakip-listesi": "rakip-analizi",
  "bolgesel-analiz": "musteri-kesfi",
  "kaydedilen-adaylar": "musteri-kesfi",
  "google-maps-isletme-sinyalleri": "haritalar",
  "sosyal-istihbarat-merkezi": "pdf-audit",
  "contract-generator": "sozlesme-olustur",
  "sozlesme-generator": "sozlesme-olustur",
  "whatsapp-reminder-center": "whatsapp-hatirlatma",
  "tahsilat": "muhasebe?tab=tahsilatlar",
  "tahsilatlar": "muhasebe?tab=tahsilatlar",
  "gelir-forecast": "muhasebe?tab=gelir-tahmini",
  "revenue-forecast": "muhasebe?tab=gelir-tahmini",
  "gelir-tahmini": "muhasebe?tab=gelir-tahmini",
  "bekleyen-odemeler": "muhasebe?tab=bekleyen",
  "gelir-gider": "muhasebe?tab=gelir-gider",
  "karlilik": "muhasebe?tab=karlilik",
  "musteri-finans-ozeti": "muhasebe?tab=musteri-finans",
  "finans-export": "muhasebe?tab=export",
  "export": "muhasebe?tab=export",
  "reklam-yorum-merkezi": "ad-insights",
  "ads-operating-system": "reklam-operasyon-merkezi",
  "agency-ads-operating-system": "reklam-operasyon-merkezi",
  "ads-command-center": "reklam-operasyon-merkezi",
  "campaign-command-center": "reklam-operasyon-merkezi",
  "reklam-operasyon": "reklam-operasyon-merkezi",
  "hk-reklam-zekasi": "ad-insights",
  "reklam-doktoru-pro": "ad-insights",
  "hk-reklam-doktoru-pro": "ad-insights",
  "buyume-motoru": "growth-engine",
  "growth-os": "growth-engine",
  "growth-engine": "growth-engine",
  "funnel-builder": "funnel-builder",
  "funnel-kur": "funnel-builder",
  "marketplace": "marketplace",
  "paket-pazari": "marketplace",
  "qa-merkezi": "qa-center"
};

export function getAdminSectionBySlug(slug = "") {
  const direct = adminNavigationItems.find((item) => item.slug === slug);
  if (direct) return direct;
  const normalizedSlug = legacySlugRedirects[slug] || slug;
  if (normalizedSlug === "musteri-bulucu") return adminNavigationItems.find((item) => item.module === "musteri-bulucu");
  if (normalizedSlug === "sosyal-medya-denetimi") return adminNavigationItems.find((item) => item.module === "sosyal-medya-denetimi");
  return adminNavigationItems.find((item) => item.slug === normalizedSlug);
}

export function getCanonicalAdminSlug(slug = "") {
  if (adminNavigationItems.some((item) => item.slug === slug)) return slug;
  return legacySlugRedirects[slug] || slug;
}

export function getAdminHref(slug: string) {
  if (slug === "proposal-builder") return "/proposal-builder";
  // AI Workforce is a standalone product outside /hk-admin/* (its own shell,
  // no shared mega-nav — see AIWorkforceApp.tsx) and is also reachable at
  // ai.hkdijital.com.tr, so it needs a real top-level route, not /hk-admin/ai-workforce.
  if (slug === "ai-workforce") return "/ai-workforce";
  return slug ? `/hk-admin/${slug}` : "/hk-admin";
}

// Looks up a fine-grained source group (e.g. "Rapor Merkezi") rather than one
// of the coarse 9-center display groups — used where the dashboard needs to
// present two source groups that share one sidebar group as separate cards.
export function getAdminSourceGroupItems(label: string): AdminNavigationItem[] {
  return adminNavigationSourceGroups.find((group) => group.label === label)?.items || [];
}
