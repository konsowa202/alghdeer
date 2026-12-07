import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import { isSameOriginRequest } from "@/lib/request-guard";
import {
  defaultPriceCatalog,
  getPriceCatalog,
  savePriceCatalog,
} from "@/lib/price-catalog-store";

export async function GET() {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const items = await getPriceCatalog(staff.accessToken);
    return NextResponse.json({ items });
  } catch (err) {
    console.error("[prices] get error:", err);
    return NextResponse.json({ error: "تعذر تحميل قائمة الأسعار." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: { items?: unknown; resetDefaults?: boolean };
  try {
    body = (await req.json()) as { items?: unknown; resetDefaults?: boolean };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const nextItems = body.resetDefaults ? defaultPriceCatalog() : body.items;
    const saved = await savePriceCatalog(nextItems, staff.accessToken);
    return NextResponse.json({ ok: true, items: saved });
  } catch (err) {
    console.error("[prices] save error:", err);
    return NextResponse.json({ error: "تعذر حفظ قائمة الأسعار." }, { status: 500 });
  }
}
