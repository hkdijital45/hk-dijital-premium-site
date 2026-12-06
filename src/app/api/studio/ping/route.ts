import { NextResponse } from "next/server";
import { authorizeStudio } from "@/lib/studio-auth";

export const dynamic = "force-dynamic";

// Salt okunur bağlantı testi (HK Content Studio Pro).
export async function GET(request: Request) {
  const auth = await authorizeStudio(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  return NextResponse.json({ ok: true, readonly: true, version: 1 });
}
