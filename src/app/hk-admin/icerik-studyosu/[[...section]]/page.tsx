import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { getAdminPageData } from "@/lib/admin-page-data";
import { requireModuleAccess } from "@/lib/permissions";
import { CS_SECTIONS } from "@/lib/content-studio/shared";

export const dynamic = "force-dynamic";

export default async function ContentStudioPage({ params }: { params: Promise<{ section?: string[] }> }) {
  if (!(await requireModuleAccess("icerik-studyosu"))) redirect("/hk-admin");
  const sub = (await params).section ?? [];
  const slug = ["icerik-studyosu", ...sub].join("/");
  const section = CS_SECTIONS.find((s) => s.slug === slug);
  if (!section) redirect("/hk-admin/icerik-studyosu");
  return <AdminDashboard {...await getAdminPageData()} initialActive={section.label} />;
}
