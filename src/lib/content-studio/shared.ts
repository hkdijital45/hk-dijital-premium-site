// AI İçerik Stüdyosu — istemci + sunucu ortak, saf yardımcılar (node:* içe aktarımı YOK; tarayıcıda da çalışır).
export const FORMAT_KEYS = ["posts", "squares", "carousels", "stories", "reels", "ads"] as const;
export const FORMAT_LABELS: Record<(typeof FORMAT_KEYS)[number], string> = { posts: "Gönderi (4:5)", squares: "Kare gönderi", carousels: "Carousel", stories: "Story", reels: "Reels kapağı", ads: "Reklam" };

// Değerler masaüstü DesignConfig/OPTIONS ile BİREBİR aynıdır (çeviri katmanı yok → masaüstü talimat oluşturucu aynen kullanır).
export const ENUMS: Record<string, string[]> = {
  quality: ["Standart", "Premium", "Maksimum kalite"],
  diversity: ["Tutarlı", "Dengeli", "Yüksek çeşitlilik", "Maksimum yaratıcı çeşitlilik"],
  logoPos: ["Otomatik konum", "Orta üst", "Sol üst", "Sağ üst", "Orta", "Sol alt", "Sağ alt", "Orta alt"],
  colorMode: ["Marka renkleri", "Otomatik uyumlu palet", "Mevsimsel palet", "Pastel", "Canlı renkler", "Koyu tonlar", "Açık tonlar", "Monokrom"],
  textMode: ["Metinsiz", "Sadece başlık", "Başlık ve kısa destekleyici mesaj", "Başlık ve alt başlık", "Başlık ve CTA", "Başlık, açıklama ve CTA", "Yapay zekâ karar versin"],
  composition: ["Serbest düzen", "Merkez odaklı", "Asimetrik", "Editoryal", "Ürün odaklı", "Tipografi odaklı", "Tam ekran fotoğraf", "Bölünmüş düzen", "Kolaj", "Katmanlı"],
  designMode: ["Akıllı otomatik tasarım", "Profesyonel tasarım kontrolü"],
  effects: ["Kapalı", "Az", "Orta", "Yüksek", "Maksimum"],
  model: ["auto", "chatgpt_codex", "local_template", "manual_package"],
};

// ── Saat dilimi: UTC saklanır, Europe/Istanbul gösterilir ────────────────────────────
export function trTime(iso: string | null | undefined, withDate = true) {
  if (!iso) return "—";
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", ...(withDate ? { day: "2-digit", month: "2-digit", year: "numeric" } : {}), hour: "2-digit", minute: "2-digit" }).format(d);
}

// ── Etiketler ────────────────────────────────────────────────────────────────────
export const JOB_STATUS_LABEL: Record<string, string> = { beklemede: "Sırada", atandi: "Mac'e atandı", calisiyor: "Üretiliyor", saglayiciya_gonderildi: "Sağlayıcıya gönderildi", yukleniyor: "Yükleniyor", tamamlandi: "Tamamlandı", basarisiz: "Başarısız", iptal: "İptal", duraklatildi: "Duraklatıldı", manuel_inceleme: "Manuel inceleme" };
export const JOB_KIND_LABEL: Record<string, string> = { uretim: "Üretim", revizyon: "Yapay zekâ revizyonu", logo_revizyon: "Logo revizyonu (yerel, yapay zekâ yok)", teslim_zip: "Teslim paketi (ZIP, Mac)" };
export const APPROVAL_LABEL: Record<string, string> = { bekliyor: "Onay bekliyor", onaylandi: "Onaylandı", reddedildi: "Reddedildi", revizyon: "Revizyon istendi" };

// ── Web modülü alt menüleri (navigasyon + sayfa + bileşen tek kaynaktan) ───────────────
export const CS_SECTIONS = [
  { key: "panel", label: "İçerik Kontrol Paneli", slug: "icerik-studyosu", description: "Kuyruk, onay, cihaz ve günlük kullanım özeti." },
  { key: "yeni", label: "Yeni Üretim", slug: "icerik-studyosu/yeni-uretim", description: "Kategori × format adetli üretim sihirbazı (Creative Engine 2.1 ayarları)." },
  { key: "hizli", label: "Hızlı Görsel Üretimi", slug: "icerik-studyosu/hizli-gorsel", description: "Tek görsel için hızlı iş oluşturma." },
  { key: "aylik", label: "Aylık İçerik Planı", slug: "icerik-studyosu/aylik-plan", description: "Ay boyunca dağıtılan içerik planı ve üretimi." },
  { key: "projeler", label: "İçerik Projeleri", slug: "icerik-studyosu/projeler", description: "Tüm üretim projeleri ve durumları." },
  { key: "marka", label: "Marka Hafızası", slug: "icerik-studyosu/marka-hafizasi", description: "Sürümlü marka hafızası ve üretim varsayılanları (Mac ile çift yönlü)." },
  { key: "logo", label: "Logo Kütüphanesi", slug: "icerik-studyosu/logo-kutuphanesi", description: "Müşteri logoları (PNG/JPG/WEBP, alfa korunur)." },
  { key: "referans", label: "Referans Kütüphanesi", slug: "icerik-studyosu/referans-kutuphanesi", description: "Tasarım ve mekân referansları." },
  { key: "urun", label: "Ürün Kütüphanesi", slug: "icerik-studyosu/urun-kutuphanesi", description: "Ürün görselleri." },
  { key: "kuyruk", label: "Üretim Kuyruğu", slug: "icerik-studyosu/uretim-kuyrugu", description: "Başlat, duraklat, iptal, yeniden dene, öncelik, ayrıntı." },
  { key: "galeri", label: "Görsel Galerisi", slug: "icerik-studyosu/gorsel-galerisi", description: "Filtre, görüntüleyici, çoklu seçim, onay/ret/revizyon, sürümler." },
  { key: "revizyon", label: "Revizyon Merkezi", slug: "icerik-studyosu/revizyon-merkezi", description: "Logo (yerel) ve yapay zekâ revizyonları." },
  { key: "qc", label: "Kalite Kontrol", slug: "icerik-studyosu/kalite-kontrol", description: "Mac'te yapılan teknik kalite kontrol sonuçları." },
  { key: "takvim", label: "İçerik Takvimi", slug: "icerik-studyosu/icerik-takvimi", description: "Gün / hafta / ay planlama görünümü (otomatik paylaşım YOK)." },
  { key: "onay", label: "Müşteri Onayları", slug: "icerik-studyosu/musteri-onaylari", description: "Onay durumları (Mac ile çift yönlü senkron)." },
  { key: "teslim", label: "Teslim Paketleri", slug: "icerik-studyosu/teslim-paketleri", description: "ZIP teslim paketleri (Mac'te hazırlanır)." },
  { key: "motor", label: "Üretim Motoru Durumu", slug: "icerik-studyosu/uretim-motoru", description: "Mac cihazları, eşleştirme, çevrimiçi durum, iptal." },
  { key: "ayarlar", label: "Stüdyo Ayarları", slug: "icerik-studyosu/ayarlar", description: "Maliyet sınırları, depolama politikası, worker ayarları." },
] as const;
export type CsSectionKey = (typeof CS_SECTIONS)[number]["key"];
export const CS_LABELS: string[] = CS_SECTIONS.map(s => s.label);
