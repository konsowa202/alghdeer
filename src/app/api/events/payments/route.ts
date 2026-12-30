import { NextResponse } from "next/server";
import { reconcileEventPayments } from "@/lib/event-payments";
import { listEventRegistrations } from "@/lib/events-store";
import { onlinePaymentEnabled } from "@/lib/moyasar";
import { isSameOriginRequest } from "@/lib/request-guard";
import { getStaffContext } from "@/lib/staff-session";

export const maxDuration = 60;

/** Staff: re-checks every unfinished payment with Moyasar. The events page asks for this when it opens. */
export async function POST(req: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!onlinePaymentEnabled()) return NextResponse.json({ enabled: false, changed: 0 });
  try {
    const regs = await listEventRegistrations(undefined, staff.accessToken);
    return NextResponse.json({ enabled: true, changed: await reconcileEventPayments(req, regs) });
  } catch (error) {
    console.error("[payments] reconcile:", error);
    return NextResponse.json({ error: "تعذر التحقق من المدفوعات الآن." }, { status: 502 });
  }
}
