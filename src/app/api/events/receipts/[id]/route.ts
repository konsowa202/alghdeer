import { NextResponse } from "next/server";
import { readReceipt } from "@/lib/receipts-store";
import { getStaffContext } from "@/lib/staff-session";

type RouteContext = { params: { id: string } | Promise<{ id: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "سجّل الدخول للداش بورد لفتح الإيصال." }, { status: 401 });
  const { id } = await Promise.resolve(context.params);
  try {
    const file = await readReceipt(id, staff.accessToken);
    if (!file) return NextResponse.json({ error: "الإيصال غير موجود." }, { status: 404 });
    return new Response(new Uint8Array(file.data), {
      headers: { "Content-Type": file.mime, "Content-Disposition": "inline", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[events] receipt read:", error);
    return NextResponse.json({ error: "تعذر فتح الإيصال." }, { status: 500 });
  }
}
