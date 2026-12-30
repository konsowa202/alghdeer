import { NextResponse } from "next/server";
import { settleEventPayment } from "@/lib/event-payments";
import { onlinePaymentEnabled } from "@/lib/moyasar";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Moyasar calls this when an invoice is paid, even if the guest closed the page. Nothing in the
 * message is trusted: it only names the booking to check, and the check asks Moyasar directly.
 */
export async function POST(req: Request) {
  if (!onlinePaymentEnabled()) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { metadata?: { booking?: unknown }; data?: { metadata?: { booking?: unknown } } } | null;
  const id = String(new URL(req.url).searchParams.get("b") ?? body?.metadata?.booking ?? body?.data?.metadata?.booking ?? "");
  if (!/^EVT-[A-Z0-9]{6}$/.test(id)) return NextResponse.json({ ok: true });
  if (!rateLimit(`payments:callback:${id}`, 30, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Too many" }, { status: 429 });
  try {
    await settleEventPayment(req, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[payments] callback:", error);
    // Not 2xx, so the gateway knows to try again.
    return NextResponse.json({ error: "Try again" }, { status: 503 });
  }
}
