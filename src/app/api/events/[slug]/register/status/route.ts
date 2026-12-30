import { NextResponse } from "next/server";
import { settleEventPayment } from "@/lib/event-payments";
import { readRequestKey } from "@/lib/payment-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/request-guard";
import { isBookingQrActive } from "@/lib/bookings-types";
import { signTicketImage } from "@/lib/whatsapp-ticket";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

/** Checks the payment with Moyasar and returns the guest's own request as it stands now. */
export async function POST(req: Request, context: RouteContext) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rl = rateLimit(`events:status:${clientIp(req)}`, 600, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "محاولات كثيرة. انتظر قليلاً." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  }
  const key = await readRequestKey(req);
  if (!key) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { slug } = await Promise.resolve(context.params);
  try {
    const settled = await settleEventPayment(req, key.id, { slug, token: key.token });
    if (!settled) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { registration } = settled;
    return NextResponse.json({
      registration,
      ...(isBookingQrActive(registration.status) ? { image: `/api/tickets/${registration.id}/image?sig=${signTicketImage(registration.id)}` } : {}),
    });
  } catch (error) {
    console.error("[payments] status:", error);
    return NextResponse.json({ error: "تعذر التحقق من الدفع الآن. حاول بعد لحظات." }, { status: 502 });
  }
}
