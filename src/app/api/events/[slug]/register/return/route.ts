import { NextResponse } from "next/server";
import { settleEventPayment } from "@/lib/event-payments";
import { setRequestCookie } from "@/lib/payment-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

/**
 * Where Moyasar sends the guest back. The address proves nothing about the payment: it is checked
 * here with Moyasar, then the guest moves on to a page whose address carries no key.
 */
export async function GET(req: Request, context: RouteContext) {
  const { slug } = await Promise.resolve(context.params);
  const url = new URL(req.url);
  const id = url.searchParams.get("b") ?? "";
  const token = url.searchParams.get("k") ?? "";
  const page = new URL(`/events/${encodeURIComponent(slug)}`, url.origin);
  page.searchParams.set("payment", url.searchParams.get("r") === "done" ? "done" : "back");
  page.hash = "book";
  const res = NextResponse.redirect(page, 303);
  res.headers.set("Referrer-Policy", "no-referrer");
  if (!rateLimit(`events:return:${clientIp(req)}`, 200, 10 * 60 * 1000).ok) return res;
  try {
    if (await settleEventPayment(req, id, { slug, token })) setRequestCookie(res, slug, id, token);
  } catch (error) {
    console.error("[payments] return:", error);
    if (/^EVT-[A-Z0-9]{6}$/.test(id) && /^[a-f0-9-]{36}$/.test(token)) setRequestCookie(res, slug, id, token);
  }
  return res;
}
