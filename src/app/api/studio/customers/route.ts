import { NextResponse } from "next/server";
import { authorizeStudio } from "@/lib/studio-auth";
import { supabaseRest, getSafeSupabaseError } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const join = (...v: unknown[]) => v.map(s).filter(Boolean).join(" · ") || null;

// Salt okunur müşteri listesi. Hiçbir kayıt değiştirilmez; yalnızca üretim için gerekli marka/iletişim alanları döner.
export async function GET(request: Request) {
  const auth = await authorizeStudio(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  try {
    const companies = await supabaseRest<Row[]>("companies?select=*&order=name.asc&limit=1000");
    const branding = await supabaseRest<Row[]>("customer_branding?select=*&limit=2000").catch(() => [] as Row[]);
    const byCompany = new Map(branding.map(b => [String(b.company_id), b]));
    const customers = companies.map(c => {
      const b = byCompany.get(String(c.id));
      return {
        id: String(c.id), name: s(c.name) ?? "(adsız)", sector: s(c.custom_sector) ?? s(c.sector), subsector: null,
        contact_person: s(c.contact_person), phone: s(c.contact_phone) ?? s(c.phone), whatsapp: s(c.contact_whatsapp) ?? s(c.whatsapp), email: s(c.email), website: s(c.website),
        instagram: s(c.instagram_url) ?? s(c.instagram), facebook: null, google_maps_url: s(c.google_maps_url), city: s(c.city), district: s(c.district), address: s(c.address),
        slogan: null, services: s(c.included_services), products: null, target_audience: s(c.targeting_summary), description: null, active_package: null, notes: null, status: s(c.status),
        brand: b ? {
          logo_url: s(b.logo_url), logo_light_url: s(b.logo_light_url), logo_dark_url: s(b.logo_dark_url),
          primary_color: s(b.primary_color), secondary_color: s(b.secondary_color), accent_color: s(b.brand_accent_color),
          font_heading: s(b.brand_font_heading), font_body: s(b.brand_font_body), notes: s(b.brand_notes)
        } : null,
        content_info: join(c.included_services, c.targeting_summary)
      };
    });
    return NextResponse.json({ ok: true, count: customers.length, customers });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getSafeSupabaseError(error) }, { status: 502 });
  }
}
