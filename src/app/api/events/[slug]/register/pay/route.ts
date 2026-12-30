import { NextResponse } from "next/server";
import { startEventPayment } from "@/lib/event-payments";
import { onlinePaymentEnabled } from "@/lib/moyasar";
import { readRequestKey, setRequestCookie } from "@/lib/payment-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/request-guard";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

/** Returns the address of Moyasar's payment page for a saved request. The amount comes from the server's own record. */
export async function POST(req: Request, context: RouteContext) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rl = rateLimit(`events:pay:${clientIp(req)}`, 120, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ error: "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  }
  if (!onlinePaymentEnabled()) return NextResponse.json({ error: "الدفع الإلكتروني غير متاح حاليًا." }, { status: 503 });
  const key = await readRequestKey(req);
  if (!key) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  // Phones on one mobile network share an address, so the tight limit is per request.
  if (!rateLimit(`events:pay:${key.id}`, 15, 10 * 60 * 1000).ok) {
    return NextResponse.json({ error: "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة." }, { status: 429 });
  }
  const { slug } = await Promise.resolve(context.params);
  try {
    const result = await startEventPayment(req, slug, key.id, key.token, key.body.lang === "en" ? "en" : "ar");
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    const res = NextResponse.json({ url: result.url, form: result.form, registration: result.registration });
    setRequestCookie(res, slug, key.id, key.token);
    return res;
  } catch (error) {
    console.error("[payments] start:", error);
    return NextResponse.json({ error: "تعذر فتح صفحة الدفع. حاول مرة أخرى." }, { status: 502 });
  }
}
